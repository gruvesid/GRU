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

function normalizeFilters(cfg: Record<string, unknown>): Array<[string, unknown]> {
  const f = cfg.filter;
  if (!f || typeof f !== 'object') return [];
  return Object.entries(f as Record<string, unknown>).filter(([k, v]) => k && v !== undefined && v !== null && String(v) !== '');
}

function normalizeFilterIn(cfg: Record<string, unknown>): Array<[string, unknown[]]> {
  const f = cfg.filter_in;
  if (!f || typeof f !== 'object') return [];
  return Object.entries(f as Record<string, unknown>)
    .filter(([k, v]) => k && Array.isArray(v) && v.length > 0)
    .map(([k, v]) => [k, (v as unknown[]).filter((x) => x !== undefined && x !== null && String(x) !== '')]);
}

function appendFilterClauses(
  baseSql: string,
  params: unknown[],
  cfg: Record<string, unknown>
): { sql: string; params: unknown[] } {
  let sql = baseSql;
  const nextParams = [...params];

  for (const [key, val] of normalizeFilters(cfg)) {
    const safeKey = sanitizeCol(key);
    sql += ` AND json_extract(data, '$.${safeKey}') = ?`;
    nextParams.push(val);
  }

  for (const [key, vals] of normalizeFilterIn(cfg)) {
    if (!vals.length) continue;
    const safeKey = sanitizeCol(key);
    const placeholders = vals.map(() => '?').join(', ');
    sql += ` AND json_extract(data, '$.${safeKey}') IN (${placeholders})`;
    nextParams.push(...vals);
  }

  return { sql, params: nextParams };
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

  ({ sql, params } = appendFilterClauses(sql, params, cfg));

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

  let sql = `
    SELECT
      substr(json_extract(data, '$.${safeDateCol}'), 1, 10) as date,
      ${valuePart}
    FROM sense_records
    WHERE table_id = ? AND json_extract(data, '$.${safeDateCol}') IS NOT NULL
  `;
  let params: unknown[] = [tableId];
  ({ sql, params } = appendFilterClauses(sql, params, cfg));
  sql += `
    GROUP BY substr(json_extract(data, '$.${safeDateCol}'), 1, 10)
    ORDER BY date ASC
    LIMIT 90
  `;
  const result = await query(sql, params);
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

  let sql = `
    SELECT
      json_extract(data, '$.${safeGroupBy}') as label,
      ${valuePart}
    FROM sense_records
    WHERE table_id = ? AND json_extract(data, '$.${safeGroupBy}') IS NOT NULL
  `;
  let params: unknown[] = [tableId];
  ({ sql, params } = appendFilterClauses(sql, params, cfg));
  sql += `
    GROUP BY json_extract(data, '$.${safeGroupBy}')
    ORDER BY value DESC
    LIMIT ?
  `;
  params.push(limit);
  const result = await query(sql, params);
  return { data: result.rows };
}

async function resolvePieDistribution(tableId: string, cfg: Record<string, unknown>) {
  return resolveGroupedBar(tableId, cfg);
}

async function resolveTable(tableId: string, cfg: Record<string, unknown>) {
  const limit = (cfg.limit as number) || 20;
  const offset = (cfg.offset as number) || 0;
  const columns = cfg.columns as string[] | undefined;

  let sql = `SELECT id, data FROM sense_records WHERE table_id = ?`;
  let params: unknown[] = [tableId];
  ({ sql, params } = appendFilterClauses(sql, params, cfg));
  sql += ` LIMIT ? OFFSET ?`;
  params.push(limit, offset);
  const result = await query(sql, params);

  const rows = (result.rows as any[]).map((r: any) => {
    let row: Record<string, unknown>;
    try { row = JSON.parse(r.data); } catch { row = {}; }
    row['_record_id'] = r.id;
    if (columns?.length) {
      return Object.fromEntries([...columns.map((c) => [c, row[c]]), ['_record_id', r.id]]);
    }
    return row;
  });

  let countSql = `SELECT COUNT(*) as n FROM sense_records WHERE table_id = ?`;
  let countParams: unknown[] = [tableId];
  ({ sql: countSql, params: countParams } = appendFilterClauses(countSql, countParams, cfg));
  const count = await query(countSql, countParams);
  return { rows, total: (count.rows[0] as any).n ?? 0 };
}

async function resolveAIInsight(tableId: string, cfg: Record<string, unknown>, projectId: string) {
  let countSql = `SELECT COUNT(*) as n FROM sense_records WHERE table_id = ?`;
  let countParams: unknown[] = [tableId];
  ({ sql: countSql, params: countParams } = appendFilterClauses(countSql, countParams, cfg));
  const count = await query(countSql, countParams);

  let sampleSql = `SELECT data FROM sense_records WHERE table_id = ?`;
  let sampleParams: unknown[] = [tableId];
  ({ sql: sampleSql, params: sampleParams } = appendFilterClauses(sampleSql, sampleParams, cfg));
  sampleSql += ` LIMIT 5`;
  const sample = await query(sampleSql, sampleParams);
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
    const data = await res.json() as Record<string, unknown>;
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
