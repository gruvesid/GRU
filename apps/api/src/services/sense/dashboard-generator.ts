/**
 * Gruveon Sense — Auto Dashboard Generator.
 * Phase 5: Calls Python AI to generate a dashboard spec, then persists to DB.
 */
import { randomUUID } from 'crypto';
import { query } from '../database';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8001';
const isIdLike = (name?: string, label?: string): boolean => {
  const n = `${name || ''} ${label || ''}`.toLowerCase().trim();
  return (
    n === 'id' ||
    /\bid\b/.test(n) ||
    /(^|[_\s-])id$/.test(n) ||
    /(_id|id_|identifier|uuid|guid|pk|primary[_\s-]?key|foreign[_\s-]?key)/.test(n)
  );
};

export async function generateAutoDashboard(
  projectId: string,
  connectorId: string | null | undefined,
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
  const tablesSql = connectorId
    ? `SELECT st.id, st.name, st.display_name, st.description, st.record_count, st.date_col,
            json_group_array(json_object(
              'name', sc.name, 'display_name', sc.display_name,
              'data_type', sc.data_type, 'description', sc.description,
              'is_primary_key', sc.is_primary_key
            )) as columns_json
     FROM sense_tables st
     LEFT JOIN sense_columns sc ON sc.table_id = st.id
     WHERE st.connector_id = ? AND COALESCE(st.record_count, 0) > 0
     GROUP BY st.id`
    : `SELECT st.id, st.name, st.display_name, st.description, st.record_count, st.date_col,
            json_group_array(json_object(
              'name', sc.name, 'display_name', sc.display_name,
              'data_type', sc.data_type, 'description', sc.description,
              'is_primary_key', sc.is_primary_key
            )) as columns_json
     FROM sense_tables st
     LEFT JOIN sense_columns sc ON sc.table_id = st.id
     WHERE st.project_id = ? AND COALESCE(st.record_count, 0) > 0
     GROUP BY st.id`;
  const tablesRes = await query(tablesSql, [connectorId ?? projectId]);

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
    console.warn('[sense-dashboard] No synced tables with records found', { projectId, connectorId });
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

  const connectorRes = connectorId
    ? await query(`SELECT name FROM sense_connectors WHERE id = ?`, [connectorId])
    : await query(`SELECT GROUP_CONCAT(name, ', ') as name FROM sense_connectors WHERE project_id = ?`, [projectId]);
  const projectRes = await query(`SELECT name FROM sense_projects WHERE id = ?`, [projectId]);

  const connectorName = (connectorRes.rows as any[])[0]?.name ?? 'Synced Data Sources';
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

  // Ensure dashboard table supports persisted filters from AI generation
  try {
    const info = await query(`PRAGMA table_info(sense_dashboards)`, []);
    const has = (info.rows as any[]).some((r: any) => r.name === 'filters_json');
    if (!has) await query(`ALTER TABLE sense_dashboards ADD COLUMN filters_json TEXT`, []);
  } catch {}

  // Create components — merge AI prompt into config so it's visible in the edit modal
  const components: any[] = spec.components ?? [];
  const tableByName = new Map<string, any>(tables.map((t: any) => [t.name, t]));

  for (const comp of components) {
    const config = { ...(comp.config ?? {}) };
    const tableMeta = tableByName.get(String(config.table_name || ''));

    // Guardrail: avoid low-value ID-key charts/filters.
    if (isIdLike(String(config.group_by || ''))) {
      const candidate = (tableMeta?.columns ?? []).find((c: any) => {
        const dt = String(c?.data_type || '').toLowerCase();
        return !isIdLike(String(c?.name || ''), String(c?.display_name || '')) &&
          (dt.includes('text') || dt.includes('char') || dt.includes('string') || dt.includes('date'));
      });
      if (candidate?.name) config.group_by = candidate.name;
      else delete config.group_by;
    }
    if (isIdLike(String(config.column || '')) && String(config.aggregation || 'count') !== 'count') {
      // Numeric KPI on id is usually meaningless; fallback to count KPI
      delete config.column;
      config.aggregation = 'count';
    }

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

  // Persist AI-suggested filters when provided
  const suggestedFilters = (spec.suggested_filters as any[] | undefined) ?? [];
  let cleanedFilters = suggestedFilters
    .filter((f) => f && typeof f.table_name === 'string' && typeof f.column === 'string')
    .filter((f) => !isIdLike(String(f.column || ''), String(f.label || '')))
    .slice(0, 12)
    .map((f) => ({
      table_name: String(f.table_name),
      column: String(f.column),
      label: String(f.label || f.column),
    }));

  // If AI didn't provide sensible filters, derive from schema (non-ID categorical/date columns)
  if (cleanedFilters.length === 0) {
    const derived: Array<{ table_name: string; column: string; label: string }> = [];
    for (const t of tables.slice(0, 6)) {
      for (const c of (t.columns || [])) {
        const dt = String(c.data_type || '').toLowerCase();
        if (isIdLike(String(c.name || ''), String(c.display_name || ''))) continue;
        if (!(dt.includes('text') || dt.includes('char') || dt.includes('string') || dt.includes('date'))) continue;
        derived.push({ table_name: t.name, column: c.name, label: String(c.display_name || c.name) });
        if (derived.length >= 6) break;
      }
      if (derived.length >= 6) break;
    }
    cleanedFilters = derived;
  }

  if (cleanedFilters.length > 0) {
    await query(`UPDATE sense_dashboards SET filters_json = ? WHERE id = ?`, [JSON.stringify(cleanedFilters), dashId]);
  }

  console.log(`[sense-dashboard] Auto-generated dashboard ${dashId} with ${components.length} components`);
  return dashId;
}
