/**
 * Gruveon Sense — Auto Dashboard Generator.
 * Phase 5: Calls Python AI to generate a dashboard spec, then persists to DB.
 */
import { randomUUID } from 'crypto';
import { query } from '../database';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8001';

export async function generateAutoDashboard(
  projectId: string,
  connectorId: string,
  userId: string
): Promise<string | null> {
  // Only generate one auto dashboard per project
  const existing = await query(
    `SELECT id FROM sense_dashboards WHERE project_id = ? AND is_default = 1`,
    [projectId]
  );
  if ((existing.rows as any[]).length > 0) {
    return (existing.rows as any[])[0].id as string;
  }

  // Load tables + columns
  const tablesRes = await query(
    `SELECT st.id, st.name, st.display_name, st.description, st.record_count, st.date_col,
            json_group_array(json_object(
              'name', sc.name, 'display_name', sc.display_name,
              'data_type', sc.data_type, 'description', sc.description,
              'is_primary_key', sc.is_primary_key
            )) as columns_json
     FROM sense_tables st
     LEFT JOIN sense_columns sc ON sc.table_id = st.id
     WHERE st.connector_id = ?
     GROUP BY st.id`,
    [connectorId]
  );

  const tables = (tablesRes.rows as any[]).map((t) => ({
    ...t,
    columns: (() => {
      try {
        const cols = JSON.parse(t.columns_json || '[]');
        // Filter out null entries from left join when no columns exist
        return cols.filter((c: any) => c && c.name);
      } catch {
        return [];
      }
    })(),
  }));

  if (!tables.length) {
    console.warn('[sense-dashboard] No tables found for connector', connectorId);
    return null;
  }

  const relationshipsRes = await query(
    `SELECT st1.name as from_table, sc1.name as from_col,
            st2.name as to_table, sc2.name as to_col
     FROM sense_relationships sr
     JOIN sense_tables st1 ON st1.id = sr.from_table_id
     JOIN sense_columns sc1 ON sc1.id = sr.from_column_id
     JOIN sense_tables st2 ON st2.id = sr.to_table_id
     JOIN sense_columns sc2 ON sc2.id = sr.to_column_id
     WHERE sr.project_id = ?`,
    [projectId]
  );

  // Sample data: up to 5 rows per table
  const sampleData: Record<string, unknown[]> = {};
  for (const t of tables) {
    const samples = await query(
      `SELECT data FROM sense_records WHERE table_id = ? LIMIT 5`,
      [t.id]
    );
    sampleData[t.name] = (samples.rows as any[]).map((r: any) => {
      try { return JSON.parse(r.data); } catch { return {}; }
    });
  }

  const connectorRes = await query(`SELECT name FROM sense_connectors WHERE id = ?`, [connectorId]);
  const projectRes = await query(`SELECT name FROM sense_projects WHERE id = ?`, [projectId]);

  const connectorName = (connectorRes.rows as any[])[0]?.name ?? 'Data Source';
  const projectName = (projectRes.rows as any[])[0]?.name ?? 'Project';

  let spec: any;
  try {
    const res = await fetch(`${AI_SERVICE_URL}/sense/generate-dashboard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_name: projectName,
        connector_name: connectorName,
        tables: tables.map((t) => ({
          name: t.name,
          display_name: t.display_name ?? t.name,
          description: t.description ?? '',
          row_count: t.record_count ?? 0,
          date_col: t.date_col ?? null,
          columns: t.columns,
        })),
        relationships: relationshipsRes.rows,
        sample_data: sampleData,
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!res.ok) {
      console.warn('[sense-dashboard] AI generation failed:', await res.text());
      return null;
    }
    spec = await res.json();
  } catch (e: any) {
    console.warn('[sense-dashboard] AI call failed:', e.message);
    return null;
  }

  // Create dashboard record
  const dashId = randomUUID();
  const dashName = spec.dashboard_name ?? `${projectName} Overview`;
  await query(
    `INSERT INTO sense_dashboards (id, project_id, user_id, name, description, is_default)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [dashId, projectId, userId, dashName, spec.description ?? '']
  );

  // Create components — merge AI prompt into config so it's visible in the edit modal
  const components: any[] = spec.components ?? [];
  for (const comp of components) {
    const config = { ...(comp.config ?? {}) };
    // Store the AI prompt that describes this component in human language
    if (comp.prompt) config._ai_prompt = comp.prompt;
    await query(
      `INSERT INTO sense_dashboard_components
         (id, dashboard_id, project_id, component_type, title, config, position_x, position_y, width, height)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(), dashId, projectId,
        comp.type ?? 'kpi',
        comp.title ?? '',
        JSON.stringify(config),
        comp.x ?? 0, comp.y ?? 0, comp.w ?? 4, comp.h ?? 3,
      ]
    );
  }

  console.log(`[sense-dashboard] Auto-generated dashboard ${dashId} with ${components.length} components`);
  return dashId;
}
