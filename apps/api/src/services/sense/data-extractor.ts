/**
 * Gruveon Sense — Data Extraction Service.
 * Extracts records from connectors and upserts into sense_records.
 */
import { randomUUID } from 'crypto';
import { query } from '../database';
import { getConnectorInstance } from './connectors/index';

const BATCH_SIZE = 500;

interface SenseTable {
  id: string;
  name: string;
  last_sync_cursor: string | null;
}

/**
 * Extract all tables for a connector and upsert into sense_records.
 * Updates sync log on completion.
 */
export async function extractAllTables(
  projectId: string,
  connectorId: string,
  connectorType: string,
  config: Record<string, unknown>,
  logId: string
): Promise<{ totalAdded: number; totalUpdated: number; tablesSynced: number }> {
  const connector = getConnectorInstance(connectorType);

  const tablesRes = await query(
    `SELECT id, name, last_sync_cursor FROM sense_tables WHERE connector_id = ?`,
    [connectorId]
  );
  const tables = tablesRes.rows as SenseTable[];

  let totalAdded = 0;
  let totalUpdated = 0;
  let tablesSynced = 0;

  for (const table of tables) {
    let cursor = table.last_sync_cursor ?? undefined;
    let hasMore = true;
    let tableAdded = 0;
    let tableUpdated = 0;

    while (hasMore) {
      let result;
      try {
        result = await connector.extractRecords(config, table.name, { limit: BATCH_SIZE, cursor });
      } catch (e) {
        // Log error per table but continue to next table
        console.error(`[Sense] Extract error for table ${table.name}:`, e);
        break;
      }

      for (const record of result.records) {
        // Determine external ID — try common patterns
        const externalId =
          String(record['id'] ?? record['Id'] ?? record['_id'] ?? record['ID'] ?? '').trim();

        const dataStr = JSON.stringify(record);

        if (externalId) {
          // Upsert by external_id within this table
          const existing = await query(
            `SELECT id, data FROM sense_records WHERE table_id = ? AND external_id = ?`,
            [table.id, externalId]
          );

          if ((existing.rows as any[]).length > 0) {
            const existingRecord = (existing.rows as any[])[0];
            if (existingRecord.data !== dataStr) {
              // Data changed — update and reset vector_indexed flag
              await query(
                `UPDATE sense_records SET data = ?, vector_indexed = 0, synced_at = datetime('now') WHERE id = ?`,
                [dataStr, existingRecord.id]
              );
              tableUpdated++;
            }
          } else {
            await query(
              `INSERT INTO sense_records (id, project_id, connector_id, table_id, external_id, data)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [randomUUID(), projectId, connectorId, table.id, externalId, dataStr]
            );
            tableAdded++;
          }
        } else {
          // No ID (e.g. CSV rows) — always insert
          await query(
            `INSERT INTO sense_records (id, project_id, connector_id, table_id, external_id, data)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [randomUUID(), projectId, connectorId, table.id, randomUUID(), dataStr]
          );
          tableAdded++;
        }
      }

      cursor = result.cursor;
      hasMore = result.hasMore;

      // Update table cursor + record count estimate
      const countRes = await query(
        `SELECT COUNT(*) AS cnt FROM sense_records WHERE table_id = ?`,
        [table.id]
      );
      const cnt = (countRes.rows as any[])[0]?.cnt ?? 0;
      await query(
        `UPDATE sense_tables SET last_sync_cursor = ?, record_count = ?, last_synced_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`,
        [cursor ?? null, cnt, table.id]
      );

      // Safety: if no cursor returned, stop to avoid infinite loop
      if (!result.cursor && !result.hasMore) break;
    }

    totalAdded += tableAdded;
    totalUpdated += tableUpdated;
    tablesSynced++;
  }

  // Finalize sync log
  await query(
    `UPDATE sense_sync_log
       SET status = 'success', records_synced = ?, records_added = ?, records_updated = ?,
           finished_at = datetime('now')
     WHERE id = ?`,
    [totalAdded + totalUpdated, totalAdded, totalUpdated, logId]
  );

  // Update connector stats
  const totalRecords = await query(
    `SELECT COUNT(*) AS cnt FROM sense_records WHERE connector_id = ?`,
    [connectorId]
  );
  await query(
    `UPDATE sense_connectors
       SET last_synced_at = datetime('now'),
           record_count = ?,
           status = 'connected',
           error_message = NULL,
           updated_at = datetime('now')
     WHERE id = ?`,
    [(totalRecords.rows as any[])[0]?.cnt ?? 0, connectorId]
  );

  return { totalAdded, totalUpdated, tablesSynced };
}

/**
 * Run a full sync: schema discovery → data extraction.
 * Called from the sync route (async, after responding 202).
 */
export async function runFullSync(
  projectId: string,
  connectorId: string,
  connectorType: string,
  config: Record<string, unknown>,
  logId: string
): Promise<void> {
  await query(`UPDATE sense_connectors SET status = 'syncing', updated_at = datetime('now') WHERE id = ?`, [connectorId]);

  const { runSchemaDiscovery } = await import('./schema-discovery');
  await runSchemaDiscovery(projectId, connectorId, connectorType, config);
  await extractAllTables(projectId, connectorId, connectorType, config, logId);

  // Phase 3: Relationship detection (fire and forget — non-blocking)
  import('./relationship-detector').then(({ detectAllRelationships }) => {
    detectAllRelationships(projectId).catch(() => {});
  });

  // Phase 3: Vector indexing (fire and forget — non-blocking, may skip if no Qdrant config)
  import('./vector-indexer').then(({ indexProjectRecords }) => {
    indexProjectRecords(projectId, connectorId).catch(() => {});
  });

  // Phase 7: Compute and persist data quality scores per column (fire and forget)
  (async () => {
    try {
      const { query: q } = await import('../database');
      const tables = await q(`SELECT id FROM sense_tables WHERE project_id = ?`, [projectId]);
      for (const t of tables.rows as { id: string }[]) {
        const totalRes = await q(`SELECT COUNT(*) as n FROM sense_records WHERE table_id = ?`, [t.id]);
        const n = (totalRes.rows as any[])[0]?.n ?? 0;
        if (!n) continue;
        const cols = await q(`SELECT name FROM sense_columns WHERE table_id = ?`, [t.id]);
        for (const col of cols.rows as { name: string }[]) {
          const nullRes = await q(
            `SELECT COUNT(*) as n FROM sense_records WHERE table_id = ? AND (json_extract(data, '$.${col.name}') IS NULL OR json_extract(data, '$.${col.name}') = '')`,
            [t.id]
          );
          const pct = Math.round((1 - ((nullRes.rows as any[])[0]?.n ?? 0) / n) * 100);
          await q(`UPDATE sense_columns SET completeness_pct = ? WHERE table_id = ? AND name = ?`, [pct, t.id, col.name]);
        }
      }
    } catch { /* non-fatal */ }
  })();
}
