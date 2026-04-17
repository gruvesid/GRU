/**
 * Simulates a plant gateway: MQTT bridge defaults + edge-origin readings, then cloud z-score detection.
 * Run: pnpm physiq:edge-smoke (from apps/api)
 */

import { randomUUID } from 'crypto';
import { initDb, query } from '../src/services/database';
import { initSensePhase8Schema, initSenseSchema } from '../src/routes/sense';
import { detectAssetAnomalies, initPhysiqSchema } from '../src/routes/physiq';
import { applyPhysiqReadingsBatch, PHYSIQ_BRIDGE_MQTT } from '../src/services/physiq/readings-ingest';

const SITE_ID = 'site-edge-runtime-demo';
const ASSET_ID = 'asset-edge-runtime-demo';
const TAG_KEY = 'temp';

async function ensureSenseProject(): Promise<{ projectId: string; userId: string }> {
  const proj = await query(`SELECT id, user_id FROM sense_projects ORDER BY created_at ASC LIMIT 1`, []);
  const row = (proj.rows as any[])[0] as { id: string; user_id: string } | undefined;
  if (row) return { projectId: row.id, userId: row.user_id };

  const userId = randomUUID();
  const projectId = randomUUID();
  await query(`INSERT INTO users (id, email, name, approval_status) VALUES (?, ?, ?, ?)`, [
    userId,
    `physiq-edge+${userId.slice(0, 8)}@local.test`,
    'PhysIQ edge smoke',
    'approved',
  ]);
  await query(`INSERT INTO sense_projects (id, user_id, name, description) VALUES (?, ?, ?, ?)`, [
    projectId,
    userId,
    'PhysIQ edge smoke',
    'Auto-created for physiq:edge-smoke',
  ]);
  return { projectId, userId };
}

async function cleanup() {
  await query(`DELETE FROM sense_asset_anomalies WHERE asset_id = ?`, [ASSET_ID]);
  await query(`DELETE FROM sense_asset_readings WHERE asset_id = ?`, [ASSET_ID]);
  await query(`DELETE FROM sense_asset_tags WHERE asset_id = ?`, [ASSET_ID]);
  await query(`DELETE FROM sense_assets WHERE id = ?`, [ASSET_ID]);
  await query(`DELETE FROM sense_sites WHERE id = ?`, [SITE_ID]);
}

async function main() {
  await initDb();
  await initSenseSchema();
  await initSensePhase8Schema();
  await initPhysiqSchema();

  const { projectId, userId } = await ensureSenseProject();
  await cleanup();

  await query(
    `INSERT INTO sense_sites (id, project_id, name, industry, location)
     VALUES (?, ?, 'Edge gateway demo site', 'manufacturing', 'Local')`,
    [SITE_ID, projectId]
  );
  await query(
    `INSERT INTO sense_assets (id, site_id, external_id, name, asset_type, criticality)
     VALUES (?, ?, 'EDGE-1', 'Gateway demo asset', 'line', 'high')`,
    [ASSET_ID, SITE_ID]
  );

  const now = Date.now();
  const iso = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();

  const rows: Array<{ asset_external_id: string; tag_key: string; ts: string; value: number }> = [];
  for (let i = 30; i >= 2; i--) {
    const v = 40 + Math.sin(i / 6) * 0.4;
    rows.push({ asset_external_id: 'EDGE-1', tag_key: TAG_KEY, ts: iso(i), value: Number(v.toFixed(3)) });
  }
  rows.push({ asset_external_id: 'EDGE-1', tag_key: TAG_KEY, ts: iso(1), value: 56.0 });

  const ingest = await applyPhysiqReadingsBatch(SITE_ID, userId, rows, PHYSIQ_BRIDGE_MQTT);
  if (!ingest.ok) {
    console.error(JSON.stringify({ ok: false, ingest }, null, 2));
    process.exit(1);
  }

  const det = await detectAssetAnomalies(ASSET_ID);

  const anom = await query(
    `SELECT id, details_json, status FROM sense_asset_anomalies WHERE asset_id = ? AND status = 'open' ORDER BY ts_start DESC LIMIT 1`,
    [ASSET_ID]
  );
  const row = (anom.rows as any[])[0];
  let details: Record<string, unknown> = {};
  try {
    details = row?.details_json ? JSON.parse(String(row.details_json)) : {};
  } catch {
    /* ignore */
  }

  const sample = await query(
    `SELECT raw_json FROM sense_asset_readings WHERE asset_id = ? ORDER BY ts DESC LIMIT 1`,
    [ASSET_ID]
  );
  let raw: Record<string, unknown> = {};
  try {
    const rj = (sample.rows as any[])[0]?.raw_json;
    raw = rj ? JSON.parse(String(rj)) : {};
  } catch {
    /* ignore */
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        ingest_written: ingest.written,
        detection: det,
        latest_reading_raw_json_origin: raw.origin ?? null,
        open_anomaly_details_origin: details.origin ?? null,
        open_anomaly_cloud_rescore: details.cloud_rescore ?? null,
      },
      null,
      2
    )
  );

  if (!row) {
    console.error('Expected at least one open anomaly after spike; check thresholds / reading count.');
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: e?.message || String(e) }, null, 2));
  process.exit(1);
});
