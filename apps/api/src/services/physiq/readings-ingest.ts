/**
 * Shared PhysIQ time-series ingest (batch readings + optional bridge defaults).
 * See docs/Gruveon/PhysIQ/11-CONNECTOR-METADATA.md
 */

import { randomUUID } from 'crypto';
import { query } from '../database';
import { mergeTagMetadata } from './metadata';
import { publishPhysiqSite } from './site-stream-bus';

export type PhysiqReadingRow = {
  asset_external_id: string;
  tag_key: string;
  ts: string;
  value: number | null;
  raw_json?: unknown;
  tag_metadata?: Record<string, unknown>;
};

export type PhysiqReadingsBatchOpts = {
  defaultsTagMetadata?: Record<string, unknown>;
  defaultsRawJson?: Record<string, unknown>;
};

/** Defaults for MQTT gateway normalizer (11-CONNECTOR-METADATA.md) */
export const PHYSIQ_BRIDGE_MQTT: PhysiqReadingsBatchOpts = {
  defaultsTagMetadata: { source_bridge: 'mqtt', edge_tier: 'gateway' },
  defaultsRawJson: { origin: 'edge' },
};

/** Defaults for OPC-UA gateway normalizer */
export const PHYSIQ_BRIDGE_OPCUA: PhysiqReadingsBatchOpts = {
  defaultsTagMetadata: { source_bridge: 'opcua', edge_tier: 'gateway' },
  defaultsRawJson: { origin: 'edge' },
};

export type PhysiqReadingsBatchResult =
  | { ok: true; written: number; affected_asset_ids: string[] }
  | { ok: false; error: string; status: number };

export async function applyPhysiqReadingsBatch(
  siteId: string,
  userId: string,
  rows: PhysiqReadingRow[],
  opts?: PhysiqReadingsBatchOpts
): Promise<PhysiqReadingsBatchResult> {
  const site = await query(
    `SELECT ss.id, sp.user_id
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ? LIMIT 1`,
    [siteId, userId]
  );
  if (!(site.rows as any[]).length) {
    return { ok: false, error: 'Site not found', status: 404 };
  }

  const defTag = opts?.defaultsTagMetadata ?? {};
  const defRaw = opts?.defaultsRawJson ?? {};

  let written = 0;
  const affectedAssetIds = new Set<string>();
  for (const r of rows) {
    if (!r.asset_external_id || !r.tag_key || !r.ts) continue;

    const assetRes = await query(
      `SELECT id FROM sense_assets WHERE site_id = ? AND external_id = ? LIMIT 1`,
      [siteId, r.asset_external_id]
    );
    const assetId = (assetRes.rows as any[])[0]?.id as string | undefined;
    if (!assetId) continue;

    const tagPatch = { ...defTag, ...(r.tag_metadata ?? {}) };

    const tagRes = await query(
      `SELECT id FROM sense_asset_tags WHERE asset_id = ? AND tag_key = ? LIMIT 1`,
      [assetId, r.tag_key]
    );
    let tagId = (tagRes.rows as any[])[0]?.id as string | undefined;
    if (!tagId) {
      tagId = randomUUID();
      const metaInit = Object.keys(tagPatch).length ? mergeTagMetadata('{}', tagPatch) : '{}';
      await query(
        `INSERT INTO sense_asset_tags (id, asset_id, tag_key, display_name, data_type, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [tagId, assetId, r.tag_key, r.tag_key, 'number', metaInit]
      );
    } else if (Object.keys(tagPatch).length > 0) {
      const cur = await query(`SELECT metadata_json FROM sense_asset_tags WHERE id = ? LIMIT 1`, [tagId]);
      const row = (cur.rows as any[])[0];
      const merged = mergeTagMetadata(row?.metadata_json, tagPatch);
      await query(`UPDATE sense_asset_tags SET metadata_json = ?, updated_at = datetime('now') WHERE id = ?`, [
        merged,
        tagId,
      ]);
    }

    let rawStr: string | null = null;
    if (r.raw_json !== undefined && r.raw_json !== null) {
      if (typeof r.raw_json === 'object' && !Array.isArray(r.raw_json)) {
        const mergedRaw = { ...defRaw, ...(r.raw_json as Record<string, unknown>) };
        rawStr = Object.keys(mergedRaw).length ? JSON.stringify(mergedRaw) : null;
      } else {
        rawStr = JSON.stringify(r.raw_json);
      }
    } else if (Object.keys(defRaw).length > 0) {
      rawStr = JSON.stringify(defRaw);
    }

    const id = randomUUID();
    await query(
      `INSERT INTO sense_asset_readings (id, asset_id, tag_id, ts, value, raw_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, assetId, tagId, r.ts, r.value != null ? Number(r.value) : null, rawStr]
    );
    written++;
    affectedAssetIds.add(assetId);
  }

  if (written > 0 && affectedAssetIds.size > 0) {
    publishPhysiqSite(siteId, {
      type: 'reading',
      site_id: siteId,
      written,
      asset_ids: [...affectedAssetIds],
    });
  }

  return { ok: true, written, affected_asset_ids: [...affectedAssetIds] };
}
