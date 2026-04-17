/**
 * Phase 1 — Sense → PhysIQ bridge.
 *
 * A bridge maps one Sense table's columns onto a PhysIQ asset's tags:
 *   - asset_id_col:  column in sense_records.data whose value identifies the asset
 *                    (matches sense_assets.external_id). Optional — if omitted,
 *                    all rows write to a single asset specified on the bridge.
 *   - ts_col:        column holding the timestamp (ISO string or epoch).
 *   - value_col:     column holding the numeric reading value.
 *   - tag_key:       which PhysIQ tag to write to. Can be a literal key OR a
 *                    column name via { from_col: 'sensor_name' } — so one
 *                    Sense table can feed many tags.
 *   - unit:          optional unit label stored on auto-created tag rows.
 *   - ts_format:     'iso' (default) | 'epoch_ms' | 'epoch_s'
 *
 * Sync reads new rows from sense_records (since last_synced_cursor), resolves
 * asset + tag, and upserts sense_asset_readings. Idempotent per (asset_id, tag_id, ts).
 */

import { randomUUID } from 'crypto';
import { query } from '../database';

export type BridgeMapping = {
  asset_id_col?: string | null;
  ts_col: string;
  value_col: string;
  tag_key: string | { from_col: string };
  unit?: string | null;
  ts_format?: 'iso' | 'epoch_ms' | 'epoch_s';
  /** How to match asset_id_col values to sense_assets.external_id. Default: exact match. */
  asset_match?: 'external_id' | 'id';
};

export type BridgeRow = {
  id: string;
  project_id: string;
  sense_table_id: string;
  site_id: string;
  asset_id: string | null;
  mapping_json: string;
  status: string;
  last_synced_at: string | null;
  last_synced_cursor: string | null;
  last_error: string | null;
  rows_ingested_total: number;
  created_at: string;
  updated_at: string;
};

export function parseMapping(s: string): BridgeMapping {
  const m = JSON.parse(s) as BridgeMapping;
  if (!m.ts_col || !m.value_col || !m.tag_key) {
    throw new Error('Invalid bridge mapping: ts_col, value_col, tag_key are required');
  }
  return m;
}

function normaliseTimestamp(raw: unknown, fmt: BridgeMapping['ts_format']): string | null {
  if (raw == null) return null;
  try {
    if (fmt === 'epoch_ms') {
      const n = Number(raw);
      if (!Number.isFinite(n)) return null;
      return new Date(n).toISOString();
    }
    if (fmt === 'epoch_s') {
      const n = Number(raw);
      if (!Number.isFinite(n)) return null;
      return new Date(n * 1000).toISOString();
    }
    // default: iso-ish
    const s = String(raw);
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString();
  } catch {
    return null;
  }
}

function parseNumeric(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function resolveTagKey(mapping: BridgeMapping, rowData: Record<string, unknown>): string | null {
  if (typeof mapping.tag_key === 'string') return mapping.tag_key;
  if (mapping.tag_key && typeof mapping.tag_key === 'object' && 'from_col' in mapping.tag_key) {
    const v = rowData[mapping.tag_key.from_col];
    if (v == null || v === '') return null;
    return String(v);
  }
  return null;
}

async function ensureTag(
  assetId: string,
  tagKey: string,
  displayName: string,
  unit: string | null
): Promise<string> {
  const existing = await query(
    `SELECT id FROM sense_asset_tags WHERE asset_id = ? AND tag_key = ? LIMIT 1`,
    [assetId, tagKey]
  );
  const row = (existing.rows as any[])[0];
  if (row?.id) return String(row.id);
  const id = randomUUID();
  await query(
    `INSERT INTO sense_asset_tags (id, asset_id, tag_key, display_name, unit, data_type)
     VALUES (?, ?, ?, ?, ?, 'number')`,
    [id, assetId, tagKey, displayName, unit]
  );
  return id;
}

async function resolveAssetForRow(
  mapping: BridgeMapping,
  rowData: Record<string, unknown>,
  siteId: string,
  fixedAssetId: string | null
): Promise<string | null> {
  if (fixedAssetId) return fixedAssetId;
  if (!mapping.asset_id_col) return null;
  const external = rowData[mapping.asset_id_col];
  if (external == null || external === '') return null;
  const col = mapping.asset_match === 'id' ? 'id' : 'external_id';
  const r = await query(
    `SELECT id FROM sense_assets WHERE site_id = ? AND ${col} = ? LIMIT 1`,
    [siteId, String(external)]
  );
  return (r.rows as any[])[0]?.id ?? null;
}

export type SyncResult = {
  ok: true;
  bridge_id: string;
  rows_scanned: number;
  readings_written: number;
  rows_skipped_invalid: number;
  rows_skipped_no_asset: number;
  last_cursor: string | null;
};

/**
 * Run one sync pass for a bridge.
 *
 * Incremental by `sense_records.synced_at` (the timestamp Sense records when it
 * imported the row). We track the highest `synced_at` processed in
 * `last_synced_cursor` and only process newer rows on subsequent runs.
 *
 * Idempotence: we use a deterministic reading id derived from
 * (bridge_id, sense_record_id, tag_id) so re-processing the same source row
 * replaces the same reading row rather than duplicating.
 */
export async function syncBridge(bridgeId: string): Promise<SyncResult> {
  const br = await query(`SELECT * FROM physiq_sense_bridges WHERE id = ? LIMIT 1`, [bridgeId]);
  const bridge = (br.rows as any[])[0] as BridgeRow | undefined;
  if (!bridge) throw new Error(`Bridge not found: ${bridgeId}`);
  if (bridge.status !== 'active') throw new Error(`Bridge is not active (status=${bridge.status})`);

  const mapping = parseMapping(bridge.mapping_json);

  // Pull new rows from sense_records. We read id + data; cursor on synced_at ASC.
  const cursor = bridge.last_synced_cursor;
  const rowsRes = await query(
    `SELECT id, data, synced_at
       FROM sense_records
      WHERE table_id = ?
        ${cursor ? 'AND synced_at > ?' : ''}
      ORDER BY synced_at ASC
      LIMIT 5000`,
    cursor ? [bridge.sense_table_id, cursor] : [bridge.sense_table_id]
  );
  const rows = rowsRes.rows as Array<{ id: string; data: string; synced_at: string }>;

  let written = 0;
  let skippedInvalid = 0;
  let skippedNoAsset = 0;
  let maxCursor: string | null = cursor;

  for (const row of rows) {
    maxCursor = row.synced_at && (!maxCursor || row.synced_at > maxCursor) ? row.synced_at : maxCursor;
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(row.data) as Record<string, unknown>;
    } catch {
      skippedInvalid++;
      continue;
    }

    const tsIso = normaliseTimestamp(data[mapping.ts_col], mapping.ts_format ?? 'iso');
    const value = parseNumeric(data[mapping.value_col]);
    const tagKey = resolveTagKey(mapping, data);
    if (!tsIso || value == null || !tagKey) {
      skippedInvalid++;
      continue;
    }

    const assetId = await resolveAssetForRow(mapping, data, bridge.site_id, bridge.asset_id);
    if (!assetId) {
      skippedNoAsset++;
      continue;
    }

    const tagDisplay = tagKey.replace(/_/g, ' ');
    const tagId = await ensureTag(assetId, tagKey, tagDisplay, mapping.unit ?? null);

    // Deterministic id so re-processing the same source record is idempotent.
    const readingId = `br_${bridge.id.slice(0, 8)}_${row.id.slice(0, 8)}_${tagId.slice(0, 8)}`;
    // SQLite upsert via REPLACE semantics.
    await query(
      `INSERT OR REPLACE INTO sense_asset_readings (id, asset_id, tag_id, ts, value, raw_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        readingId,
        assetId,
        tagId,
        tsIso,
        value,
        JSON.stringify({ origin: 'cloud', source: 'sense_bridge', bridge_id: bridge.id, sense_record_id: row.id }),
      ]
    );
    written++;
  }

  await query(
    `UPDATE physiq_sense_bridges
        SET last_synced_at = datetime('now'),
            last_synced_cursor = COALESCE(?, last_synced_cursor),
            rows_ingested_total = rows_ingested_total + ?,
            last_error = NULL,
            updated_at = datetime('now')
      WHERE id = ?`,
    [maxCursor, written, bridge.id]
  );

  return {
    ok: true,
    bridge_id: bridge.id,
    rows_scanned: rows.length,
    readings_written: written,
    rows_skipped_invalid: skippedInvalid,
    rows_skipped_no_asset: skippedNoAsset,
    last_cursor: maxCursor,
  };
}

export async function recordBridgeError(bridgeId: string, message: string): Promise<void> {
  await query(
    `UPDATE physiq_sense_bridges
        SET last_error = ?,
            updated_at = datetime('now')
      WHERE id = ?`,
    [message.slice(0, 2000), bridgeId]
  );
}
