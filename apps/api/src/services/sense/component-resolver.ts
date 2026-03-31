/**
 * Gruveon Sense — Component Data Resolver.
 * Phase 5: Fetches real data from sense_records for each dashboard component type.
 */
import { query } from '../database';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8001';

/** Strip everything that isn't alphanumeric, underscore, or dot to prevent json_extract injection. */
function sanitizeCol(name: string): string {
  return String(name).replace(/[^a-zA-Z0-9_.]/g, '');
}

async function getTableIdByName(projectId: string, tableName: string): Promise<string | null> {
  if (!tableName) return null;
  const res = await query(
    `SELECT id FROM sense_tables WHERE project_id = ? AND name = ? LIMIT 1`,
    [projectId, tableName]
  );
  return (res.rows as any[])[0]?.id ?? null;
}

function aggFn(agg: string): string {
  const map: Record<string, string> = { sum: 'SUM', avg: 'AVG', max: 'MAX', min: 'MIN', count: 'COUNT' };
  return map[agg] ?? 'COUNT';
}

function formatValue(value: number, agg: string, prefix?: string, suffix?: string): string {
  if (value == null) return '—';
  let core: string;
  if (agg === 'avg' || agg === 'sum') {
    if (Math.abs(value) >= 1_000_000) core = `${(value / 1_000_000).toFixed(1)}M`;
    else if (Math.abs(value) >= 1_000) core = `${(value / 1_000).toFixed(1)}K`;
    else core = value.toFixed(2);
  } else {
    core = value.toLocaleString();
  }
  return core;
}

async function resolveKpi(tableId: string, cfg: Record<string, unknown>) {
  const col = cfg.column as string;
  const agg = (cfg.aggregation as string) || 'count';
  const prefix = cfg.prefix as string | undefined;
  const suffix = cfg.suffix as string | undefined;

  let sql: string;
  let params: unknown[] = [tableId];

  if (agg === 'count' || !col) {
    sql = `SELECT COUNT(*) as value FROM sense_records WHERE table_id = ?`;
  } else {
    const safeCol = sanitizeCol(col);
    sql = `SELECT ${aggFn(agg)}(CAST(json_extract(data, '$.${safeCol}') AS REAL)) as value FROM sense_records WHERE table_id = ?`;
  }

  if (cfg.filter && typeof cfg.filter === 'object') {
    for (const [key, val] of Object.entries(cfg.filter as Record<string, unknown>)) {
      const safeKey = sanitizeCol(key);
      sql += ` AND json_extract(data, '$.${safeKey}') = ?`;
      params.push(val);
    }
  }

  const result = await query(sql, params);
  const value = (result.rows[0] as any)?.value ?? 0;
  return {
    value: Number(value) || 0,
    formatted: formatValue(Number(value) || 0, agg, prefix, suffix),
    aggregation: agg,
    column: col || null,
    prefix: prefix ?? null,
    suffix: suffix ?? null,
  };
}

async function resolveTimeSeries(tableId: string, cfg: Record<string, unknown>) {
  const dateCol = cfg.date_col as string;
  const valueCol = cfg.column as string;
  const agg = (cfg.aggregation as string) || 'count';

  if (!dateCol) return { data: [] };

  const safeDateCol = sanitizeCol(dateCol);
  const safeValueCol = valueCol ? sanitizeCol(valueCol) : '';
  const valuePart = agg === 'count' || !safeValueCol
    ? 'COUNT(*) as value'
    : `${aggFn(agg)}(CAST(json_extract(data, '$.${safeValueCol}') AS REAL)) as value`;

  const sql = `
    SELECT
      substr(json_extract(data, '$.${safeDateCol}'), 1, 10) as date,
      ${valuePart}
    FROM sense_records
    WHERE table_id = ? AND json_extract(data, '$.${safeDateCol}') IS NOT NULL
    GROUP BY substr(json_extract(data, '$.${safeDateCol}'), 1, 10)
    ORDER BY date ASC
    LIMIT 90
  `;
  const result = await query(sql, [tableId]);
  return { data: result.rows };
}

async function resolveGroupedBar(tableId: string, cfg: Record<string, unknown>) {
  const groupBy = cfg.group_by as string;
  const valueCol = cfg.column as string;
  const agg = (cfg.aggregation as string) || 'count';
  const limit = (cfg.limit as number) || 10;

  if (!groupBy) return { data: [] };

  const safeGroupBy = sanitizeCol(groupBy);
  const safeValueCol2 = valueCol ? sanitizeCol(valueCol) : '';
  const valuePart = agg === 'count' || !safeValueCol2
    ? 'COUNT(*) as value'
    : `${aggFn(agg)}(CAST(json_extract(data, '$.${safeValueCol2}') AS REAL)) as value`;

  const sql = `
    SELECT
      json_extract(data, '$.${safeGroupBy}') as label,
      ${valuePart}
    FROM sense_records
    WHERE table_id = ? AND json_extract(data, '$.${safeGroupBy}') IS NOT NULL
    GROUP BY json_extract(data, '$.${safeGroupBy}')
    ORDER BY value DESC
    LIMIT ?
  `;
  const result = await query(sql, [tableId, limit]);
  return { data: result.rows };
}

async function resolvePieDistribution(tableId: string, cfg: Record<string, unknown>) {
  return resolveGroupedBar(tableId, cfg);
}

async function resolveTable(tableId: string, cfg: Record<string, unknown>) {
  const limit = (cfg.limit as number) || 20;
  const offset = (cfg.offset as number) || 0;
  const columns = cfg.columns as string[] | undefined;

  const result = await query(
    `SELECT id, data FROM sense_records WHERE table_id = ? LIMIT ? OFFSET ?`,
    [tableId, limit, offset]
  );

  const rows = (result.rows as any[]).map((r: any) => {
    let row: Record<string, unknown>;
    try { row = JSON.parse(r.data); } catch { row = {}; }
    row['_record_id'] = r.id;
    if (columns?.length) {
      return Object.fromEntries([...columns.map((c) => [c, row[c]]), ['_record_id', r.id]]);
    }
    return row;
  });

  const count = await query(`SELECT COUNT(*) as n FROM sense_records WHERE table_id = ?`, [tableId]);
  return { rows, total: (count.rows[0] as any).n ?? 0 };
}

async function resolveAIInsight(tableId: string, cfg: Record<string, unknown>, projectId: string) {
  const count = await query(`SELECT COUNT(*) as n FROM sense_records WHERE table_id = ?`, [tableId]);
  const sample = await query(`SELECT data FROM sense_records WHERE table_id = ? LIMIT 5`, [tableId]);
  const sampleRows = (sample.rows as any[]).map((r: any) => {
    try { return JSON.parse(r.data); } catch { return {}; }
  });

  try {
    const res = await fetch(`${AI_SERVICE_URL}/sense/generate-insight`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: cfg.prompt ?? 'Summarize this data',
        record_count: (count.rows[0] as any).n ?? 0,
        sample_records: sampleRows,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const data = await res.json();
    return { text: data.insight ?? 'Unable to generate insight at this time.' };
  } catch {
    return { text: 'AI insight generation is temporarily unavailable.' };
  }
}

export async function resolveComponentData(
  component: { component_type?: string; type?: string; config: string | Record<string, unknown> },
  projectId: string
): Promise<unknown> {
  const type = component.component_type ?? (component as any).type ?? '';
  let cfg: Record<string, unknown>;
  if (typeof component.config === 'string') {
    try { cfg = JSON.parse(component.config); } catch { cfg = {}; }
  } else {
    cfg = component.config;
  }

  const tableName = cfg.table_name as string;
  if (!tableName && type !== 'divider' && type !== 'insight' && type !== 'summary') return null;

  const tableId = tableName ? await getTableIdByName(projectId, tableName) : null;
  if (!tableId && type !== 'divider' && type !== 'insight' && type !== 'summary') return null;

  switch (type) {
    case 'kpi':
      return tableId ? resolveKpi(tableId, cfg) : null;
    case 'chart_line':
    case 'chart_area':
      return tableId ? resolveTimeSeries(tableId, cfg) : null;
    case 'chart_bar':
      return tableId ? resolveGroupedBar(tableId, cfg) : null;
    case 'chart_pie':
      return tableId ? resolvePieDistribution(tableId, cfg) : null;
    case 'table':
      return tableId ? resolveTable(tableId, cfg) : null;
    case 'insight':
    case 'summary':
      return tableId ? resolveAIInsight(tableId, cfg, projectId) : { text: cfg.text ?? '' };
    case 'divider':
      return { title: (component as any).title ?? '' };
    default:
      return null;
  }
}
