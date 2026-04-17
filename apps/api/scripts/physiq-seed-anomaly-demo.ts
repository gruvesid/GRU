import { initDb, query } from '../src/services/database';
import { initPhysiqSchema, detectAssetAnomalies, computeAssetHealthScore } from '../src/routes/physiq';

function isoMinutesAgo(minsAgo: number): string {
  return new Date(Date.now() - minsAgo * 60_000).toISOString();
}

async function main() {
  await initDb();
  await initPhysiqSchema();

  const proj = await query(`SELECT id FROM sense_projects LIMIT 1`, []);
  const projectId = (proj.rows as any[])[0]?.id as string | undefined;
  if (!projectId) {
    console.log('No sense_projects found. Create a Sense project first.');
    return;
  }

  // Clean previous demo rows
  await query(`DELETE FROM sense_asset_anomalies WHERE asset_id = 'asset-demo'`, []);
  await query(`DELETE FROM sense_asset_readings WHERE asset_id = 'asset-demo'`, []);
  await query(`DELETE FROM sense_asset_tags WHERE asset_id = 'asset-demo'`, []);
  await query(`DELETE FROM sense_assets WHERE id = 'asset-demo'`, []);
  await query(`DELETE FROM sense_sites WHERE id = 'site-demo'`, []);

  await query(
    `INSERT INTO sense_sites (id, project_id, name, industry, location)
     VALUES ('site-demo', ?, 'Demo Plant', 'manufacturing', 'Pune')`,
    [projectId]
  );
  await query(
    `INSERT INTO sense_assets (id, site_id, external_id, name, asset_type, criticality)
     VALUES ('asset-demo', 'site-demo', 'A-1', 'Demo Conveyor', 'conveyor', 'high')`,
    []
  );
  await query(
    `INSERT INTO sense_asset_tags (id, asset_id, tag_key, display_name, unit, data_type)
     VALUES ('tag-temp', 'asset-demo', 'temp', 'Temperature', 'C', 'number')`,
    []
  );

  // Insert mostly stable temperature values near 40C
  for (let i = 60; i >= 2; i--) {
    const baseline = 40 + Math.sin(i / 8) * 0.5;
    await query(
      `INSERT INTO sense_asset_readings (id, asset_id, tag_id, ts, value)
       VALUES (?, 'asset-demo', 'tag-temp', ?, ?)`,
      [`reading-${i}`, isoMinutesAgo(i), Number(baseline.toFixed(3))]
    );
  }

  // Latest point as a clear outlier
  await query(
    `INSERT INTO sense_asset_readings (id, asset_id, tag_id, ts, value)
     VALUES ('reading-latest', 'asset-demo', 'tag-temp', ?, 55.0)`,
    [isoMinutesAgo(1)]
  );

  const res = await detectAssetAnomalies('asset-demo');
  const health = await computeAssetHealthScore('asset-demo');
  const anomalies = await query(
    `SELECT id, severity, score, anomaly_type, ts_start, status, details_json
       FROM sense_asset_anomalies
      WHERE asset_id = 'asset-demo'
      ORDER BY ts_start DESC`,
    []
  );

  console.log(JSON.stringify({ ok: true, detection: res, health, anomalies: anomalies.rows }, null, 2));
}

main().catch((e) => {
  console.error('PHYSIQ_SEED_DEMO_ERROR', e);
  process.exit(1);
});

