import { query } from '../database';

type TableRow = { id: string; name: string };
type ColumnRow = { table_id: string; name: string; data_type: string | null };

const AGG_HINTS = ['how many', 'count', 'total', 'number of', 'team size', 'headcount'];

function isAggregateQuestion(q: string): boolean {
  const n = q.toLowerCase();
  return AGG_HINTS.some((h) => n.includes(h));
}

function normalizeToken(v: string): string {
  return v.trim().replace(/^['"]|['"]$/g, '');
}

function extractFilterValue(question: string): string | null {
  const q = question.trim();
  const low = q.toLowerCase();
  if (/\b(how many|count|total|number of)\b/.test(low) && /\b(are there|in total)\b/.test(low)) return null;
  const m1 = q.match(/\b(?:in|at|of|for)\s+([A-Za-z][\w\s-]{1,60})$/i);
  if (m1?.[1]) return normalizeToken(m1[1]).replace(/\b(location|department|team|teams)\b$/i, '').trim();
  const m2 = q.match(/\b(?:in|at|of|for)\s+([A-Za-z][\w\s-]{1,60})\??$/i);
  if (m2?.[1]) return normalizeToken(m2[1]).replace(/\b(location|department|team|teams)\b$/i, '').trim();
  const qQuoted = q.match(/["']([^"']{2,80})["']/);
  if (qQuoted?.[1]) return normalizeToken(qQuoted[1]);
  return null;
}

function inferTargetTable(question: string, tables: TableRow[]): TableRow | null {
  const q = question.toLowerCase();
  for (const t of tables) {
    const n = t.name.toLowerCase();
    const singular = n.endsWith('s') ? n.slice(0, -1) : n;
    if (q.includes(n) || q.includes(singular)) return t;
  }
  if (q.includes('team') || q.includes('headcount') || q.includes('employee')) {
    return tables.find((t) => t.name.toLowerCase() === 'employees') ?? null;
  }
  return null;
}

async function countDirectMatch(tableId: string, value: string, cols: ColumnRow[]): Promise<number> {
  const stringCols = cols
    .filter((c) => c.table_id === tableId)
    .filter((c) => {
      const dt = String(c.data_type || '').toLowerCase();
      return dt.includes('string') || dt.includes('text') || dt.includes('char');
    })
    .map((c) => c.name)
    .slice(0, 15);

  for (const col of stringCols) {
    const safeCol = col.replace(/[^a-zA-Z0-9_.]/g, '');
    if (!safeCol) continue;
    const res = await query(
      `SELECT COUNT(*) as n
       FROM sense_records
       WHERE table_id = ?
         AND lower(trim(CAST(json_extract(data, '$.${safeCol}') AS TEXT))) = lower(trim(?))`,
      [tableId, value]
    );
    const n = Number((res.rows as any[])[0]?.n ?? 0);
    if (n > 0) return n;
  }

  // Common nested arrays for HR data: groups[*].title, groups[*].name
  for (const p of ['groups', 'departments', 'teams']) {
    const nested = await query(
      `SELECT COUNT(DISTINCT r.id) as n
       FROM sense_records r, json_each(json_extract(r.data, '$.${p}')) je
       WHERE r.table_id = ?
         AND (
           lower(trim(CAST(json_extract(je.value, '$.title') AS TEXT))) = lower(trim(?))
           OR lower(trim(CAST(json_extract(je.value, '$.name') AS TEXT))) = lower(trim(?))
         )`,
      [tableId, value, value]
    );
    const n = Number((nested.rows as any[])[0]?.n ?? 0);
    if (n > 0) return n;
  }

  return 0;
}

export async function tryAnswerSenseAggregate(projectId: string, question: string): Promise<{ answered: boolean; answer?: string; sqlResult?: unknown }> {
  if (!isAggregateQuestion(question)) return { answered: false };

  const tablesRes = await query(`SELECT id, name FROM sense_tables WHERE project_id = ?`, [projectId]);
  const tables = (tablesRes.rows as any[]).map((r: any) => ({ id: String(r.id), name: String(r.name) })) as TableRow[];
  if (!tables.length) return { answered: false };

  const colsRes = await query(`SELECT table_id, name, data_type FROM sense_columns WHERE table_id IN (${tables.map(() => '?').join(',')})`, tables.map((t) => t.id));
  const cols = (colsRes.rows as any[]).map((r: any) => ({
    table_id: String(r.table_id),
    name: String(r.name),
    data_type: r.data_type == null ? null : String(r.data_type),
  })) as ColumnRow[];

  const target = inferTargetTable(question, tables);
  const value = extractFilterValue(question);
  if (!target) return { answered: false };

  if (!value) {
    const totalRes = await query(`SELECT COUNT(*) as value FROM sense_records WHERE table_id = ?`, [target.id]);
    const valueNum = Number((totalRes.rows as any[])[0]?.value ?? 0);
    return {
      answered: true,
      answer: `There are currently ${valueNum} ${target.name}.`,
      sqlResult: totalRes.rows,
    };
  }

  const count = await countDirectMatch(target.id, value, cols);
  return {
    answered: true,
    answer: `The current ${target.name} count for ${value} is ${count}.`,
    sqlResult: [{ value: count, table: target.name, filter: value }],
  };
}

