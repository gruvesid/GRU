import { initDb, query } from '../src/services/database';
import { initPhysiqSchema } from '../src/routes/physiq';

async function main() {
  await initDb();
  await initPhysiqSchema();

  // Clear any previous demo data (safe for local dev)
  await query('DELETE FROM sense_asset_readings', []).catch(() => {});
  await query('DELETE FROM sense_asset_tags', []).catch(() => {});
  await query('DELETE FROM sense_assets', []).catch(() => {});
  await query('DELETE FROM sense_lines', []).catch(() => {});
  await query('DELETE FROM sense_sites', []).catch(() => {});

  const proj = await query('SELECT id, user_id FROM sense_projects LIMIT 1', []);
  console.log('projects', proj.rows);
  if (!(proj.rows as any[]).length) {
    console.log('NO_SENSE_PROJECT');
    return;
  }

  const { id: project_id } = proj.rows[0] as { id: string; user_id: string };

  await query(
    `INSERT INTO sense_sites (id, project_id, name, industry)
     VALUES ('site-demo', ?, 'Demo Plant', 'manufacturing')
     ON CONFLICT(id) DO UPDATE SET name = excluded.name`,
    [project_id]
  );

  await query(
    `INSERT INTO sense_assets (id, site_id, external_id, name, asset_type)
     VALUES ('asset-demo', 'site-demo', 'A-1', 'Demo Conveyor', 'conveyor')`,
    []
  );

  await query(
    `INSERT INTO sense_asset_tags (id, asset_id, tag_key, display_name, data_type)
     VALUES ('tag-demo', 'asset-demo', 'temp', 'Temperature', 'number')`,
    []
  );

  await query(
    `INSERT INTO sense_asset_readings (id, asset_id, tag_id, ts, value)
     VALUES ('reading-demo', 'asset-demo', 'tag-demo', '2026-04-03T00:00:00Z', 42.5)`,
    []
  );

  const [sites, assets, tags, readings] = await Promise.all([
    query('SELECT COUNT(*) as n FROM sense_sites', []),
    query('SELECT COUNT(*) as n FROM sense_assets', []),
    query('SELECT COUNT(*) as n FROM sense_asset_tags', []),
    query('SELECT COUNT(*) as n FROM sense_asset_readings', []),
  ]);

  console.log('counts', {
    sites: (sites.rows as any[])[0],
    assets: (assets.rows as any[])[0],
    tags: (tags.rows as any[])[0],
    readings: (readings.rows as any[])[0],
  });
}

main().catch((e) => {
  console.error('PHYSIQ_SMOKE_TEST_ERROR', e);
  process.exit(1);
});

