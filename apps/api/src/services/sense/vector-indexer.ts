/**
 * Gruveon Sense — Vector Indexer.
 * Embeds sense_records and upserts into Qdrant.
 * Reuses qdrant-index.ts (raw HTTP) + ai.ts (getEmbeddings).
 */
import { query } from '../database';
import { getEmbeddings } from '../ai';
import { qdrantEnsureCollection, qdrantPutPoints, QdrantPoint } from '../qdrant-index';
import { getDefaultOrFirstVectorConfig } from '../vector-config';

const BATCH_SIZE = 50; // Smaller batches for reliability with large records

// Qdrant collection name for a project
export function senseCollectionName(projectId: string): string {
  return `sense_${projectId.replace(/-/g, '').slice(0, 12)}`;
}

// Build a text representation of a record for embedding
const MAX_TEXT_LENGTH = 2000; // Prevent token overflow on embedding API

function buildRecordText(
  tableName: string,
  tableDescription: string | null,
  columns: { name: string; description: string | null; data_type: string }[],
  record: Record<string, unknown>
): string {
  const parts: string[] = [`Table: ${tableName}${tableDescription ? ` — ${tableDescription}` : ''}`];
  let len = parts[0].length;
  for (const col of columns) {
    const val = record[col.name];
    if (val == null || val === '' || typeof val === 'object') continue;
    const label = col.description ?? col.name;
    const line = `${label}: ${String(val).slice(0, 200)}`;
    if (len + line.length > MAX_TEXT_LENGTH) break; // Stop adding fields once we hit the limit
    parts.push(line);
    len += line.length + 1;
  }
  return parts.join('\n');
}

/**
 * Index all un-indexed records for a project into Qdrant.
 * Skips gracefully if no vector config is set up.
 */
export async function indexProjectRecords(
  projectId: string,
  connectorId?: string
): Promise<{ indexed: number; skipped: string | null }> {
  // Get project owner to look up their vector config
  const projRes = await query(`SELECT user_id FROM sense_projects WHERE id = ?`, [projectId]);
  const proj = (projRes.rows as any[])[0];
  if (!proj) return { indexed: 0, skipped: 'Project not found' };

  const vectorConfig = await getDefaultOrFirstVectorConfig(proj.user_id);
  if (!vectorConfig) return { indexed: 0, skipped: 'No vector connector configured' };

  const qdrantUrl = vectorConfig.url || 'http://localhost:6333';
  const qdrantApiKey = vectorConfig.apiKey || null;
  const embeddingModel = vectorConfig.embeddingModel || null;
  const vectorSize = vectorConfig.vectorSize || 1536;

  const collectionName = senseCollectionName(projectId);

  // Ensure collection exists
  try {
    await qdrantEnsureCollection(qdrantUrl, qdrantApiKey, collectionName, vectorSize);
  } catch (e) {
    return { indexed: 0, skipped: `Qdrant not reachable: ${(e as Error).message}` };
  }

  // Load column metadata for text building
  const colsRes = await query(
    `SELECT sc.table_id, sc.name, sc.description, sc.data_type
     FROM sense_columns sc WHERE sc.project_id = ?`,
    [projectId]
  );
  const colsByTable = new Map<string, any[]>();
  for (const col of colsRes.rows as any[]) {
    if (!colsByTable.has(col.table_id)) colsByTable.set(col.table_id, []);
    colsByTable.get(col.table_id)!.push(col);
  }

  let totalIndexed = 0;
  let offset = 0;

  while (true) {
    const whereExtra = connectorId ? 'AND sr.connector_id = ?' : '';
    const params: any[] = connectorId ? [projectId, connectorId, BATCH_SIZE, offset] : [projectId, BATCH_SIZE, offset];

    const recordsRes = await query(
      `SELECT sr.id, sr.data, sr.table_id, sr.connector_id, sr.external_id,
              st.name AS table_name, st.description AS table_desc
       FROM sense_records sr
       JOIN sense_tables st ON st.id = sr.table_id
       WHERE sr.project_id = ? AND sr.vector_indexed = 0 ${whereExtra}
       LIMIT ? OFFSET ?`,
      params
    );

    const records = recordsRes.rows as any[];
    if (!records.length) break;

    // Build texts for this batch
    const texts = records.map((row: any) => {
      const recordData = JSON.parse(row.data || '{}');
      const cols = colsByTable.get(row.table_id) ?? [];
      return buildRecordText(row.table_name, row.table_desc, cols, recordData);
    });

    // Get embeddings from AI service
    let embeddings: number[][];
    try {
      embeddings = await getEmbeddings(texts, { embeddingModel, vectorSize });
    } catch (e) {
      console.warn(`[Sense] Embedding failed for batch at offset ${offset} (${records.length} records): ${(e as Error).message}`);
      // Skip this batch — increment offset so we don't retry the same records forever
      offset += records.length;
      continue;
    }

    if (!embeddings.length || embeddings.length !== records.length) {
      console.warn(`[Sense] Embedding returned ${embeddings.length} vectors for ${records.length} records — skipping batch`);
      offset += records.length;
      continue;
    }

    // Build Qdrant points
    const points: QdrantPoint[] = records.map((row: any, i: number) => ({
      // Use a deterministic UUID-like ID from the record's DB id
      id: row.id,
      vector: embeddings[i],
      payload: {
        project_id: projectId,
        connector_id: row.connector_id,
        table_id: row.table_id,
        table_name: row.table_name,
        external_id: row.external_id ?? '',
        record_data: JSON.parse(row.data || '{}'),
        indexed_at: new Date().toISOString(),
      },
    }));

    // Upsert to Qdrant
    try {
      await qdrantPutPoints(qdrantUrl, qdrantApiKey, collectionName, points);
    } catch (e) {
      console.warn(`[Sense] Qdrant upsert failed: ${(e as Error).message}`);
      break;
    }

    // Mark records as indexed
    const ids = records.map((r: any) => r.id);
    const placeholders = ids.map(() => '?').join(',');
    await query(
      `UPDATE sense_records SET vector_indexed = 1 WHERE id IN (${placeholders})`,
      ids
    );

    // Log to vector index log
    const now = new Date().toISOString();
    for (const row of records) {
      await query(
        `INSERT OR IGNORE INTO sense_vector_index_log (id, project_id, record_id, indexed_at) VALUES (?, ?, ?, ?)`,
        [row.id, projectId, row.id, now]
      );
    }

    totalIndexed += records.length;
    offset += records.length;

    // Stop if last batch was smaller than BATCH_SIZE (no more records)
    if (records.length < BATCH_SIZE) break;
  }

  return { indexed: totalIndexed, skipped: null };
}

/**
 * Get indexing status for a project.
 */
export async function getIndexStatus(projectId: string): Promise<{
  total: number;
  indexed: number;
  pending: number;
  collectionName: string;
}> {
  const totalRes = await query(`SELECT COUNT(*) AS cnt FROM sense_records WHERE project_id = ?`, [projectId]);
  const indexedRes = await query(`SELECT COUNT(*) AS cnt FROM sense_records WHERE project_id = ? AND vector_indexed = 1`, [projectId]);
  const total = (totalRes.rows as any[])[0]?.cnt ?? 0;
  const indexed = (indexedRes.rows as any[])[0]?.cnt ?? 0;
  return { total, indexed, pending: total - indexed, collectionName: senseCollectionName(projectId) };
}
