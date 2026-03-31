/**
 * Gruveon Sense — Schema Discovery Service.
 * Orchestrates schema discovery for any connector type and persists to DB.
 */
import { randomUUID } from 'crypto';
import { query } from '../database';
import { DiscoveredTable } from './connector-interface';
import { getConnectorInstance } from './connectors/index';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8001';

/**
 * Discover schema for a connector and persist tables + columns to DB.
 * Calls Python AI service to enrich descriptions asynchronously.
 */
export async function runSchemaDiscovery(
  projectId: string,
  connectorId: string,
  connectorType: string,
  config: Record<string, unknown>
): Promise<void> {
  const connector = getConnectorInstance(connectorType);
  const tables = await connector.discoverSchema(config);
  await persistDiscoveredSchema(projectId, connectorId, tables);
  // AI enrichment — fire and forget
  enrichSchemaWithAI(projectId, connectorId).catch(() => {});
}

/**
 * Persist discovered schema (tables + columns) into sense_tables + sense_columns.
 * Upserts: existing tables/columns are updated, new ones are inserted.
 */
export async function persistDiscoveredSchema(
  projectId: string,
  connectorId: string,
  tables: DiscoveredTable[]
): Promise<void> {
  for (const table of tables) {
    // Upsert sense_table
    const existing = await query(
      `SELECT id FROM sense_tables WHERE connector_id = ? AND name = ?`,
      [connectorId, table.name]
    );

    let tableId: string;
    if ((existing.rows as any[]).length > 0) {
      tableId = (existing.rows as any[])[0].id;
      await query(
        `UPDATE sense_tables SET
           display_name = ?, description = ?, date_col = ?,
           record_count = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [table.displayName ?? table.name, table.description ?? null,
         table.dateCol ?? null, table.rowCountEstimate ?? 0, tableId]
      );
    } else {
      tableId = randomUUID();
      await query(
        `INSERT INTO sense_tables
           (id, project_id, connector_id, name, display_name, description, date_col, record_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [tableId, projectId, connectorId, table.name,
         table.displayName ?? table.name, table.description ?? null,
         table.dateCol ?? null, table.rowCountEstimate ?? 0]
      );
    }

    // Upsert columns
    for (const col of table.columns) {
      const existingCol = await query(
        `SELECT id FROM sense_columns WHERE table_id = ? AND name = ?`,
        [tableId, col.name]
      );

      if ((existingCol.rows as any[]).length > 0) {
        await query(
          `UPDATE sense_columns SET
             display_name = ?, data_type = ?, is_nullable = ?,
             is_primary_key = ?, is_foreign_key = ?,
             sample_values = ?
           WHERE id = ?`,
          [col.displayName ?? col.name, col.dataType, col.isNullable ? 1 : 0,
           col.isPrimaryKey ? 1 : 0, col.isForeignKey ? 1 : 0,
           JSON.stringify(col.sampleValues), (existingCol.rows as any[])[0].id]
        );
      } else {
        await query(
          `INSERT INTO sense_columns
             (id, table_id, project_id, name, display_name, data_type,
              is_nullable, is_primary_key, is_foreign_key, sample_values)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [randomUUID(), tableId, projectId, col.name, col.displayName ?? col.name,
           col.dataType, col.isNullable ? 1 : 0, col.isPrimaryKey ? 1 : 0,
           col.isForeignKey ? 1 : 0, JSON.stringify(col.sampleValues)]
        );
      }
    }
  }
}

/**
 * Call Python AI service to enrich table/column descriptions.
 * Updates sense_tables.description and sense_columns.description in DB.
 */
export async function enrichSchemaWithAI(projectId: string, connectorId: string): Promise<void> {
  // Fetch tables + columns for this connector
  const tables = await query(
    `SELECT t.id, t.name, t.display_name FROM sense_tables t WHERE t.connector_id = ?`,
    [connectorId]
  );

  if (!(tables.rows as any[]).length) return;

  const schemaPayload: any[] = [];
  for (const table of tables.rows as any[]) {
    const cols = await query(
      `SELECT name, display_name, data_type, sample_values FROM sense_columns WHERE table_id = ?`,
      [table.id]
    );
    schemaPayload.push({
      name: table.name,
      display_name: table.display_name,
      columns: (cols.rows as any[]).map((c: any) => ({
        name: c.name,
        display_name: c.display_name,
        data_type: c.data_type,
        sample_values: JSON.parse(c.sample_values || '[]').slice(0, 3),
      })),
    });
  }

  const res = await fetch(`${AI_SERVICE_URL}/sense/analyze-schema`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ schema: schemaPayload, project_id: projectId }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) return; // AI enrichment is optional, don't fail if AI service is down

  const data = await res.json();
  const enriched = data.tables as any[];
  if (!Array.isArray(enriched)) return;

  for (const enrichedTable of enriched) {
    // Update table description + date_col
    await query(
      `UPDATE sense_tables SET description = ?, date_col = COALESCE(?, date_col) WHERE connector_id = ? AND name = ?`,
      [enrichedTable.description ?? null, enrichedTable.date_col ?? null, connectorId, enrichedTable.name]
    );

    // Update column descriptions
    for (const col of enrichedTable.columns ?? []) {
      await query(
        `UPDATE sense_columns SET description = ? WHERE table_id = (
           SELECT id FROM sense_tables WHERE connector_id = ? AND name = ?
         ) AND name = ?`,
        [col.description ?? null, connectorId, enrichedTable.name, col.name]
      );
    }
  }
}
