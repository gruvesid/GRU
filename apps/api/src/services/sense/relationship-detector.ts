/**
 * Gruveon Sense — Relationship Detector.
 * Phase 1: Heuristic detection (_id suffix matching).
 * Phase 2: AI-assisted detection for non-standard FK columns.
 */
import { randomUUID } from 'crypto';
import { query } from '../database';
import { AI_SERVICE_URL } from '../ai';

// Naïve singularize: strip trailing 's' or 'es'
function singularize(name: string): string {
  if (name.endsWith('ies')) return name.slice(0, -3) + 'y';
  if (name.endsWith('ses') || name.endsWith('xes') || name.endsWith('zes')) return name.slice(0, -2);
  if (name.endsWith('s') && name.length > 3) return name.slice(0, -1);
  return name;
}

// Naïve pluralize: add 's'
function pluralize(name: string): string {
  if (name.endsWith('y')) return name.slice(0, -1) + 'ies';
  if (name.endsWith('s') || name.endsWith('x') || name.endsWith('z')) return name + 'es';
  return name + 's';
}

// ─── Heuristic Relationship Detection ────────────────────────────────────────

export async function detectRelationshipsHeuristic(projectId: string): Promise<number> {
  // Load all tables for this project
  const tablesRes = await query(
    `SELECT id, name FROM sense_tables WHERE project_id = ?`,
    [projectId]
  );
  const tables = tablesRes.rows as { id: string; name: string }[];

  // Build lookup maps: various name forms → tableId
  // Also index by suffix parts (e.g. "test_customers" → "customers", "customer")
  const tableMap = new Map<string, string>();
  for (const t of tables) {
    const n = t.name.toLowerCase();
    tableMap.set(n, t.id);
    tableMap.set(singularize(n), t.id);
    tableMap.set(pluralize(n), t.id);
    // Also index each underscore-separated part suffix
    const parts = n.split('_');
    for (let i = 1; i < parts.length; i++) {
      const suffix = parts.slice(i).join('_');
      if (suffix.length > 2) {
        tableMap.set(suffix, t.id);
        tableMap.set(singularize(suffix), t.id);
        tableMap.set(pluralize(suffix), t.id);
      }
    }
  }

  // Load all columns with their table context
  const colsRes = await query(
    `SELECT sc.id, sc.name, sc.table_id, sc.is_primary_key, sc.is_foreign_key
     FROM sense_columns sc
     WHERE sc.project_id = ?`,
    [projectId]
  );
  const columns = colsRes.rows as {
    id: string; name: string; table_id: string;
    is_primary_key: number; is_foreign_key: number;
  }[];

  // Build primary key map: tableId → colId
  const pkMap = new Map<string, string>();
  for (const col of columns) {
    if (col.is_primary_key) pkMap.set(col.table_id, col.id);
  }

  let detected = 0;

  for (const col of columns) {
    if (col.is_primary_key) continue;
    const colName = col.name;
    const colNameLower = colName.toLowerCase();

    // Determine base name from column name patterns:
    //   1. snake_case: account_id → account
    //   2. camelCase (Salesforce): AccountId → Account, WhoId → Who, MasterRecordId → MasterRecord
    //   3. known FK literal
    let base: string;

    if (colNameLower.endsWith('_id') && colNameLower !== 'id') {
      // snake_case FK: strip _id
      base = colNameLower.replace(/_id$/, '');
    } else if (colName.endsWith('Id') && colName.length > 2 && colName !== 'Id') {
      // camelCase FK (Salesforce style): strip trailing 'Id' and lowercase
      base = colName.slice(0, -2).toLowerCase();
    } else if (colNameLower === 'foreign_id') {
      base = 'foreign';
    } else {
      continue;
    }

    if (!base) continue;

    // Try to find a matching table
    const candidateTableId =
      tableMap.get(base) ||
      tableMap.get(pluralize(base)) ||
      tableMap.get(singularize(base));

    if (!candidateTableId || candidateTableId === col.table_id) continue;

    // Find target column: prefer the PK, fall back to a column with the same name as the FK
    let targetColId = pkMap.get(candidateTableId);
    if (!targetColId) {
      // Fallback: find a column in the target table with the same name as the FK column
      const sameNameCol = columns.find(
        (c) => c.table_id === candidateTableId && c.name.toLowerCase() === col.name.toLowerCase()
      );
      if (sameNameCol) {
        targetColId = sameNameCol.id;
        // Mark it as PK now that we've confirmed it's a target
        await query(`UPDATE sense_columns SET is_primary_key = 1 WHERE id = ?`, [sameNameCol.id]);
        pkMap.set(candidateTableId, sameNameCol.id);
      }
    }
    if (!targetColId) continue;
    const targetPkId = targetColId;

    // Check if relationship already exists
    const existing = await query(
      `SELECT id FROM sense_relationships WHERE from_column_id = ? AND to_table_id = ?`,
      [col.id, candidateTableId]
    );
    if ((existing.rows as any[]).length > 0) continue;

    await query(
      `INSERT INTO sense_relationships
         (id, project_id, from_table_id, from_column_id, to_table_id, to_column_id, confidence, source)
       VALUES (?, ?, ?, ?, ?, ?, 0.9, 'heuristic')`,
      [randomUUID(), projectId, col.table_id, col.id, candidateTableId, targetPkId]
    );

    // Mark column as FK
    await query(`UPDATE sense_columns SET is_foreign_key = 1 WHERE id = ?`, [col.id]);
    detected++;
  }

  return detected;
}

// ─── AI-Assisted Relationship Detection ──────────────────────────────────────

export async function detectRelationshipsAI(projectId: string): Promise<number> {
  // Build schema payload
  const tablesRes = await query(
    `SELECT id, name, display_name FROM sense_tables WHERE project_id = ?`,
    [projectId]
  );
  const tables = tablesRes.rows as any[];
  if (!tables.length) return 0;

  const schema: any[] = [];
  for (const table of tables) {
    const cols = await query(
      `SELECT id, name, data_type, is_primary_key, is_foreign_key FROM sense_columns WHERE table_id = ?`,
      [table.id]
    );
    schema.push({
      table_id: table.id,
      name: table.name,
      display_name: table.display_name,
      columns: (cols.rows as any[]).map((c: any) => ({
        id: c.id,
        name: c.name,
        data_type: c.data_type,
        is_pk: c.is_primary_key === 1,
        is_fk: c.is_foreign_key === 1,
      })),
    });
  }

  // Get existing relationships so AI can skip them
  const existingRes = await query(
    `SELECT r.*, ft.name as from_table, fc.name as from_col, tt.name as to_table, tc.name as to_col
     FROM sense_relationships r
     JOIN sense_tables ft ON ft.id = r.from_table_id
     JOIN sense_columns fc ON fc.id = r.from_column_id
     JOIN sense_tables tt ON tt.id = r.to_table_id
     JOIN sense_columns tc ON tc.id = r.to_column_id
     WHERE r.project_id = ?`,
    [projectId]
  );
  const existing = (existingRes.rows as any[]).map((r: any) => ({
    from: `${r.from_table}.${r.from_col}`,
    to: `${r.to_table}.${r.to_col}`,
  }));

  // Call Python AI service
  let res: Response;
  try {
    res = await fetch(`${AI_SERVICE_URL}/sense/detect-relationships`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schema, existing_relationships: existing }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return 0; // AI service not available — skip
  }

  if (!res.ok) return 0;
  const data = await res.json();
  const suggestions = data.relationships as any[] ?? [];

  // Build lookup maps for table/column name → id
  const tableByName = new Map<string, string>();
  const colByTableAndName = new Map<string, string>(); // `${tableId}:${colName}` → colId

  for (const t of schema) {
    tableByName.set(t.name.toLowerCase(), t.table_id);
    for (const c of t.columns) {
      colByTableAndName.set(`${t.table_id}:${c.name.toLowerCase()}`, c.id);
    }
  }

  let detected = 0;
  for (const rel of suggestions) {
    if ((rel.confidence ?? 0) < 0.7) continue;
    const fromTableId = tableByName.get(rel.from_table?.toLowerCase());
    const toTableId = tableByName.get(rel.to_table?.toLowerCase());
    if (!fromTableId || !toTableId || fromTableId === toTableId) continue;
    const fromColId = colByTableAndName.get(`${fromTableId}:${rel.from_column?.toLowerCase()}`);
    const toColId = colByTableAndName.get(`${toTableId}:${rel.to_column?.toLowerCase()}`);
    if (!fromColId || !toColId) continue;

    const existingCheck = await query(
      `SELECT id FROM sense_relationships WHERE from_column_id = ? AND to_table_id = ?`,
      [fromColId, toTableId]
    );
    if ((existingCheck.rows as any[]).length > 0) continue;

    await query(
      `INSERT INTO sense_relationships
         (id, project_id, from_table_id, from_column_id, to_table_id, to_column_id, confidence, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ai')`,
      [randomUUID(), projectId, fromTableId, fromColId, toTableId, toColId, rel.confidence]
    );
    await query(`UPDATE sense_columns SET is_foreign_key = 1 WHERE id = ?`, [fromColId]);
    detected++;
  }

  return detected;
}

// ─── Run full relationship detection (heuristic → AI) ────────────────────────

export async function detectAllRelationships(projectId: string): Promise<void> {
  const heuristicCount = await detectRelationshipsHeuristic(projectId);
  const aiCount = await detectRelationshipsAI(projectId);
  console.log(`[Sense] Relationships detected: ${heuristicCount} heuristic + ${aiCount} AI for project ${projectId}`);
}
