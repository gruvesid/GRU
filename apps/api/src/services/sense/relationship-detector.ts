/**
 * Gruveon Sense — Relationship Detector.
 * Phase 1: Heuristic detection (_id suffix matching, self-referencing, JSON FK probing).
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

// Convert camelCase to snake_case: "jobTitle" → "job_title", "reportsTo" → "reports_to"
function camelToSnake(name: string): string {
  return name.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Build a comprehensive lookup map: various name forms → tableId */
function buildTableMap(tables: { id: string; name: string }[]): Map<string, string> {
  const tableMap = new Map<string, string>();
  for (const t of tables) {
    const n = t.name.toLowerCase();
    tableMap.set(n, t.id);
    tableMap.set(singularize(n), t.id);
    tableMap.set(pluralize(n), t.id);
    // Also index each underscore-separated suffix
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
  return tableMap;
}

/** Try to resolve a base name to a table ID using exact, plural, singular, and snake_case variants */
function resolveTable(base: string, tableMap: Map<string, string>): string | undefined {
  const snake = camelToSnake(base);
  return (
    tableMap.get(base) ||
    tableMap.get(pluralize(base)) ||
    tableMap.get(singularize(base)) ||
    tableMap.get(snake) ||
    tableMap.get(pluralize(snake)) ||
    tableMap.get(singularize(snake))
  );
}

/** Insert a relationship if it doesn't already exist. Returns true if inserted. */
async function insertRelationship(
  projectId: string,
  fromTableId: string,
  fromColId: string,
  toTableId: string,
  toColId: string,
  confidence: number,
  source: string
): Promise<boolean> {
  const existing = await query(
    `SELECT id FROM sense_relationships WHERE from_column_id = ? AND to_table_id = ?`,
    [fromColId, toTableId]
  );
  if ((existing.rows as any[]).length > 0) return false;

  await query(
    `INSERT INTO sense_relationships
       (id, project_id, from_table_id, from_column_id, to_table_id, to_column_id, confidence, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [randomUUID(), projectId, fromTableId, fromColId, toTableId, toColId, confidence, source]
  );
  await query(`UPDATE sense_columns SET is_foreign_key = 1 WHERE id = ?`, [fromColId]);
  return true;
}

// ─── Heuristic Relationship Detection ────────────────────────────────────────

export async function detectRelationshipsHeuristic(projectId: string): Promise<number> {
  // Load all tables for this project
  const tablesRes = await query(
    `SELECT id, name FROM sense_tables WHERE project_id = ?`,
    [projectId]
  );
  const tables = tablesRes.rows as { id: string; name: string }[];
  if (tables.length < 1) return 0;

  const tableMap = buildTableMap(tables);

  // Load all columns with their table context
  const colsRes = await query(
    `SELECT sc.id, sc.name, sc.data_type, sc.table_id, sc.is_primary_key, sc.is_foreign_key
     FROM sense_columns sc
     WHERE sc.project_id = ?`,
    [projectId]
  );
  const columns = colsRes.rows as {
    id: string; name: string; data_type: string; table_id: string;
    is_primary_key: number; is_foreign_key: number;
  }[];

  // Build primary key map: tableId → colId
  const pkMap = new Map<string, string>();
  for (const col of columns) {
    if (col.is_primary_key) pkMap.set(col.table_id, col.id);
  }

  // Build table name lookup by ID
  const tableById = new Map<string, string>();
  for (const t of tables) tableById.set(t.id, t.name);

  let detected = 0;

  // ── Strategy 1: Classic _id / Id suffix matching ──────────────────────────
  for (const col of columns) {
    if (col.is_primary_key) continue;
    const colName = col.name;
    const colNameLower = colName.toLowerCase();

    let base: string | null = null;
    let allowSelfRef = false;

    if (colNameLower.endsWith('_id') && colNameLower !== 'id') {
      base = colNameLower.replace(/_id$/, '');
    } else if (colName.endsWith('Id') && colName.length > 2 && colName !== 'Id') {
      base = colName.slice(0, -2).toLowerCase();
      // parentId → allow self-referencing
      if (colNameLower === 'parentid') allowSelfRef = true;
    } else if (colNameLower === 'foreign_id') {
      base = 'foreign';
    }

    if (!base) continue;

    const candidateTableId = resolveTable(base, tableMap);
    if (!candidateTableId) continue;
    // Block self-ref unless explicitly allowed (parentId)
    if (candidateTableId === col.table_id && !allowSelfRef) continue;

    // Find target column: prefer the PK, fall back to same-name column
    let targetColId = pkMap.get(candidateTableId);
    if (!targetColId) {
      const sameNameCol = columns.find(
        (c) => c.table_id === candidateTableId && c.name.toLowerCase() === col.name.toLowerCase()
      );
      if (sameNameCol) {
        targetColId = sameNameCol.id;
        await query(`UPDATE sense_columns SET is_primary_key = 1 WHERE id = ?`, [sameNameCol.id]);
        pkMap.set(candidateTableId, sameNameCol.id);
      }
    }
    if (!targetColId) continue;

    if (await insertRelationship(projectId, col.table_id, col.id, candidateTableId, targetColId, 0.9, 'heuristic')) {
      detected++;
    }
  }

  // ── Strategy 2: Column name matches a table name (JSON/object embedded FK) ─
  // e.g. column "jobTitle" (type json) → table "job_titles"
  // e.g. column "reportsTo" (type json with id inside) → table "employees"
  for (const col of columns) {
    if (col.is_primary_key || col.is_foreign_key) continue;
    const dt = col.data_type.toLowerCase();
    // Only consider json/object/unknown columns (likely nested objects)
    if (dt !== 'json' && dt !== 'object' && dt !== 'unknown') continue;

    const colNameLower = col.name.toLowerCase();
    const snakeName = camelToSnake(col.name);

    // Try: column name directly, snake_case version, plural/singular variants
    const candidates = new Set([
      colNameLower,
      singularize(colNameLower),
      pluralize(colNameLower),
      snakeName,
      singularize(snakeName),
      pluralize(snakeName),
    ]);

    let candidateTableId: string | undefined;
    for (const c of candidates) {
      candidateTableId = tableMap.get(c);
      if (candidateTableId && candidateTableId !== col.table_id) break;
      candidateTableId = undefined;
    }
    if (!candidateTableId) continue;

    const targetColId = pkMap.get(candidateTableId);
    if (!targetColId) continue;

    if (await insertRelationship(projectId, col.table_id, col.id, candidateTableId, targetColId, 0.8, 'heuristic')) {
      detected++;
    }
  }

  // ── Strategy 3: JSON value probing — sample records for embedded UUIDs ─────
  // For JSON/object columns, look inside the data for { identifier: "uuid" } or { id: "uuid" }
  // that match PK values in other tables
  try {
    // Collect all PK values from small tables (≤500 rows) for matching
    const smallTables = tables.filter(t => {
      const rc = columns.find(c => c.table_id === t.id);
      return rc !== undefined; // has columns
    });

    // Build a set of (tableId → Set<pkValue>) for tables with < 500 records
    const pkValueSets = new Map<string, Set<string>>();
    for (const t of smallTables) {
      const pk = pkMap.get(t.id);
      if (!pk) continue;
      const pkCol = columns.find(c => c.id === pk);
      if (!pkCol) continue;

      const countRes = await query(
        `SELECT COUNT(*) as cnt FROM sense_records WHERE table_id = ?`,
        [t.id]
      );
      const cnt = (countRes.rows as any[])[0]?.cnt ?? 0;
      if (cnt > 500 || cnt === 0) continue;

      const valRes = await query(
        `SELECT json_extract(data, '$.' || ?) as pk_val FROM sense_records WHERE table_id = ? AND json_extract(data, '$.' || ?) IS NOT NULL LIMIT 500`,
        [pkCol.name, t.id, pkCol.name]
      );
      const vals = new Set<string>();
      for (const r of valRes.rows as any[]) {
        if (r.pk_val) vals.add(String(r.pk_val));
      }
      if (vals.size > 0) pkValueSets.set(t.id, vals);
    }

    // For each JSON/object column, sample 5 records and check if nested id/identifier matches any PK set
    // NOTE: A single column (e.g. "groups" array) can contain IDs from MULTIPLE tables
    // (departments + locations). We allow multiple relationships from the same column.
    for (const col of columns) {
      if (col.is_primary_key) continue;
      const dt = col.data_type.toLowerCase();
      if (dt !== 'json' && dt !== 'object' && dt !== 'unknown') continue;

      // Sample 5 records
      const sampleRes = await query(
        `SELECT json_extract(data, '$.' || ?) as val FROM sense_records WHERE table_id = ? AND json_extract(data, '$.' || ?) IS NOT NULL LIMIT 5`,
        [col.name, col.table_id, col.name]
      );
      const samples = (sampleRes.rows as any[]).map(r => r.val).filter(Boolean);
      if (samples.length === 0) continue;

      // Parse each sample — extract ALL ids from objects and arrays
      const extractedIds: string[] = [];
      for (const raw of samples) {
        try {
          const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            const embeddedId = parsed.identifier || parsed.id;
            if (embeddedId && typeof embeddedId === 'string' && embeddedId.length > 5) {
              extractedIds.push(embeddedId);
            }
          } else if (Array.isArray(parsed)) {
            // Extract ALL ids from array items (not just the first)
            for (const item of parsed) {
              if (item && typeof item === 'object') {
                const embeddedId = item.identifier || item.id;
                if (embeddedId && typeof embeddedId === 'string' && embeddedId.length > 5) {
                  extractedIds.push(embeddedId);
                }
              }
            }
          }
        } catch {
          // not parseable JSON — skip
        }
      }
      if (extractedIds.length === 0) continue;

      // Check ALL tables for matching IDs (don't break after first — arrays can reference multiple tables)
      for (const [targetTableId, pkVals] of pkValueSets) {
        if (targetTableId === col.table_id) continue; // skip self
        const matchCount = extractedIds.filter(id => pkVals.has(id)).length;
        if (matchCount >= 1) {
          const targetColId = pkMap.get(targetTableId);
          if (!targetColId) continue;

          // Check if this specific column → target table relationship already exists
          const existingCheck = await query(
            `SELECT id FROM sense_relationships WHERE from_column_id = ? AND to_table_id = ?`,
            [col.id, targetTableId]
          );
          if ((existingCheck.rows as any[]).length > 0) continue;

          const confidence = Math.min(0.85, 0.7 + (matchCount / extractedIds.length) * 0.15);
          if (await insertRelationship(projectId, col.table_id, col.id, targetTableId, targetColId, confidence, 'heuristic')) {
            const targetName = tableById.get(targetTableId) ?? targetTableId;
            console.log(`[Sense] JSON probe: ${col.name} → ${targetName} (${matchCount}/${extractedIds.length} matches)`);
            detected++;
          }
          // DON'T break — continue checking other tables (e.g. groups → departments AND groups → locations)
        }
      }
    }
  } catch (err) {
    console.error('[Sense] JSON probe strategy failed (non-fatal):', (err as Error).message);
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

    if (await insertRelationship(projectId, fromTableId, fromColId, toTableId, toColId, rel.confidence, 'ai')) {
      detected++;
    }
  }

  return detected;
}

// ─── Run full relationship detection (heuristic → AI) ────────────────────────

export async function detectAllRelationships(projectId: string): Promise<void> {
  const heuristicCount = await detectRelationshipsHeuristic(projectId);
  const aiCount = await detectRelationshipsAI(projectId);
  console.log(`[Sense] Relationships detected: ${heuristicCount} heuristic + ${aiCount} AI for project ${projectId}`);
}
