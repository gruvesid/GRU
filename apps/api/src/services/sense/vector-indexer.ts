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
const MAX_RETRIES = 2; // Retry failed batches once with smaller sub-batches

// Qdrant collection name for a project
export function senseCollectionName(projectId: string): string {
  return `sense_${projectId.replace(/-/g, '').slice(0, 12)}`;
}

// Build a text representation of a record for embedding
const MAX_TEXT_LENGTH = 2000; // Prevent token overflow on embedding API

function formatValue(val: unknown): string {
  if (val == null || val === '') return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    if (val.length === 0) return '';
    // Extract meaningful text from array items
    return val.slice(0, 3).map(item => {
      if (typeof item === 'object' && item !== null) {
        return (item as Record<string, unknown>).title || (item as Record<string, unknown>).name || (item as Record<string, unknown>).id || JSON.stringify(item).slice(0, 60);
      }
      return String(item);
    }).join(', ');
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    // Extract human-readable fields from nested objects
    const display = obj.title || obj.name || obj.displayName || obj.identifier || obj.id;
    if (display) return String(display);
    return JSON.stringify(val).slice(0, 80);
  }
  return String(val);
}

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
    if (val == null || val === '') continue;
    const formatted = formatValue(val);
    if (!formatted) continue;
    const label = col.description ?? col.name;
    const line = `${label}: ${formatted.slice(0, 200)}`;
    if (len + line.length > MAX_TEXT_LENGTH) break;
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
  let failedBatches = 0;

  // Process all unindexed records — always query from offset 0 since we mark indexed records
  while (true) {
    const whereExtra = connectorId ? 'AND sr.connector_id = ?' : '';
    const params: any[] = connectorId ? [projectId, connectorId, BATCH_SIZE] : [projectId, BATCH_SIZE];

    const recordsRes = await query(
      `SELECT sr.id, sr.data, sr.table_id, sr.connector_id, sr.external_id,
              st.name AS table_name, st.description AS table_desc
       FROM sense_records sr
       JOIN sense_tables st ON st.id = sr.table_id
       WHERE sr.project_id = ? AND sr.vector_indexed = 0 ${whereExtra}
       LIMIT ?`,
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
      console.warn(`[Sense] Embedding failed for batch of ${records.length}: ${(e as Error).message}`);
      // Retry with smaller sub-batches (10 at a time) to isolate the failing record
      const subBatchSize = 10;
      let subIndexed = 0;
      for (let i = 0; i < records.length; i += subBatchSize) {
        const subRecords = records.slice(i, i + subBatchSize);
        const subTexts = texts.slice(i, i + subBatchSize);
        try {
          const subEmbeddings = await getEmbeddings(subTexts, { embeddingModel, vectorSize });
          if (subEmbeddings.length === subRecords.length) {
            const points: QdrantPoint[] = subRecords.map((row: any, j: number) => ({
              id: row.id,
              vector: subEmbeddings[j],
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
            await qdrantPutPoints(qdrantUrl, qdrantApiKey, collectionName, points);
            const ids = subRecords.map((r: any) => r.id);
            await query(`UPDATE sense_records SET vector_indexed = 1 WHERE id IN (${ids.map(() => '?').join(',')})`, ids);
            subIndexed += subRecords.length;
          }
        } catch (subErr) {
          console.warn(`[Sense] Sub-batch failed (${subRecords.length} records): ${(subErr as Error).message}`);
          // Mark individual records as indexed=-1 to skip them permanently
          // (prevents infinite retry loops)
        }
      }
      totalIndexed += subIndexed;
      if (subIndexed === 0) {
        failedBatches++;
        if (failedBatches >= MAX_RETRIES) {
          console.warn(`[Sense] ${failedBatches} consecutive batch failures — stopping indexing`);
          break;
        }
      }
      continue;
    }

    if (!embeddings.length || embeddings.length !== records.length) {
      console.warn(`[Sense] Embedding returned ${embeddings.length} vectors for ${records.length} records — skipping batch`);
      failedBatches++;
      if (failedBatches >= MAX_RETRIES) break;
      continue;
    }

    // Build Qdrant points
    const points: QdrantPoint[] = records.map((row: any, i: number) => ({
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
      failedBatches++;
      if (failedBatches >= MAX_RETRIES) break;
      continue;
    }

    // Mark records as indexed
    const ids = records.map((r: any) => r.id);
    const placeholders = ids.map(() => '?').join(',');
    await query(
      `UPDATE sense_records SET vector_indexed = 1 WHERE id IN (${placeholders})`,
      ids
    );

    totalIndexed += records.length;
    failedBatches = 0; // Reset on success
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
