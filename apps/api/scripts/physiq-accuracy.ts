/**
 * Regression checks for tryAnswerPhysiqDeterministic (PhysIQ agent fallback).
 * Seeds minimal rows under fixed IDs, then asserts answers match parallel SQL.
 */

import { randomUUID } from 'crypto';
import { initDb, query } from '../src/services/database';
import { initSensePhase8Schema, initSenseSchema } from '../src/routes/sense';
import { initPhysiqSchema } from '../src/routes/physiq';
import { tryAnswerPhysiqDeterministic } from '../src/services/physiq/chat-aggregate';
import { getCosmosPlanets } from '../src/services/physiq/cosmos-view';
import { applyPhysiqReadingsBatch } from '../src/services/physiq/readings-ingest';

const SITE_ID = 'site-acc-test';
const ASSET_ID = 'asset-acc-1';
const TAG_ID = 'tag-acc-1';
const ANOM_ID = 'anom-acc-1';
const PRED_ID = 'pred-acc-1';

function extractFirstNumber(input: string): number | null {
  const m = input.match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

async function sqlSiteCount(userId: string, siteId?: string): Promise<number> {
  const ownedSiteClause = siteId ? ` AND ss.id = ?` : '';
  const paramsBase: unknown[] = [userId];
  if (siteId) paramsBase.push(siteId);
  const res = await query(
    `SELECT COUNT(*) as n
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sp.user_id = ?${ownedSiteClause}`,
    paramsBase
  );
  return Number((res.rows as any[])[0]?.n ?? 0);
}

async function sqlOpenAnomalyCount(userId: string, siteId?: string): Promise<number> {
  const ownedSiteClause = siteId ? ` AND ss.id = ?` : '';
  const paramsBase: unknown[] = [userId];
  if (siteId) paramsBase.push(siteId);
  const res = await query(
    `SELECT COUNT(*) as n
       FROM sense_asset_anomalies saa
       JOIN sense_sites ss ON ss.id = saa.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sp.user_id = ? AND saa.status = 'open'${ownedSiteClause}`,
    paramsBase
  );
  return Number((res.rows as any[])[0]?.n ?? 0);
}

async function sqlAvgHealth(userId: string, siteId?: string): Promise<number | null> {
  const paramsBase: unknown[] = [userId];
  if (siteId) paramsBase.push(siteId);
  // Mirrors tryAnswerPhysiqDeterministic: one prediction per asset, preferring feature_aggregate_v1.
  const res = await query(
    `SELECT AVG(p.health_score) as avg_health
       FROM sense_assets sa
       JOIN sense_sites ss ON ss.id = sa.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
       JOIN sense_asset_predictions p ON p.id = (
         SELECT p2.id FROM sense_asset_predictions p2
          WHERE p2.asset_id = sa.id
          ORDER BY (CASE p2.model_name
                     WHEN 'feature_aggregate_v1' THEN 0
                     WHEN 'heuristic_v1' THEN 1
                     ELSE 2 END) ASC,
                   p2.ts DESC
          LIMIT 1
       )
      WHERE sp.user_id = ?
        ${siteId ? 'AND ss.id = ?' : ''}`,
    paramsBase
  );
  const avg = (res.rows as any[])[0]?.avg_health;
  return avg == null ? null : Number(avg);
}

async function cleanupAccRows() {
  await query(`DELETE FROM sense_asset_anomalies WHERE id = ? OR site_id = ?`, [ANOM_ID, SITE_ID]);
  await query(`DELETE FROM sense_asset_predictions WHERE id = ? OR asset_id = ?`, [PRED_ID, ASSET_ID]);
  await query(`DELETE FROM sense_asset_readings WHERE asset_id = ?`, [ASSET_ID]);
  await query(`DELETE FROM sense_asset_tags WHERE id = ? OR asset_id = ?`, [TAG_ID, ASSET_ID]);
  await query(`DELETE FROM sense_assets WHERE id = ?`, [ASSET_ID]);
  await query(`DELETE FROM sense_sites WHERE id = ?`, [SITE_ID]);
}

async function seedAccFixture(projectId: string) {
  await cleanupAccRows();

  await query(
    `INSERT INTO sense_sites (id, project_id, name, industry, location)
     VALUES (?, ?, 'Accuracy Test Site', 'manufacturing', 'Test')`,
    [SITE_ID, projectId]
  );
  await query(
    `INSERT INTO sense_assets (id, site_id, external_id, name, asset_type, criticality)
     VALUES (?, ?, 'ACC-1', 'Accuracy Pump', 'pump', 'high')`,
    [ASSET_ID, SITE_ID]
  );
  await query(
    `INSERT INTO sense_asset_tags (id, asset_id, tag_key, display_name, unit, data_type)
     VALUES (?, ?, 'pressure', 'Pressure', 'bar', 'number')`,
    [TAG_ID, ASSET_ID]
  );

  const ts = new Date().toISOString();
  await query(
    `INSERT INTO sense_asset_anomalies (id, asset_id, site_id, ts_start, severity, score, anomaly_type, status)
     VALUES (?, ?, ?, ?, 'high', 0.9, 'spike', 'open')`,
    [ANOM_ID, ASSET_ID, SITE_ID, ts]
  );
  await query(
    `INSERT INTO sense_asset_predictions (id, asset_id, ts, model_name, health_score, failure_risk_bucket)
     VALUES (?, ?, ?, 'acc-test', 44.5, 'high')`,
    [PRED_ID, ASSET_ID, ts]
  );
}

/** Prefer any existing Sense project; on empty DB (e.g. CI) create a minimal user + project. */
async function ensureSenseProject(): Promise<{ projectId: string; userId: string }> {
  const proj = await query(`SELECT id, user_id FROM sense_projects ORDER BY created_at ASC LIMIT 1`, []);
  const row = (proj.rows as any[])[0] as { id: string; user_id: string } | undefined;
  if (row) return { projectId: row.id, userId: row.user_id };

  const userId = randomUUID();
  const projectId = randomUUID();
  await query(
    `INSERT INTO users (id, email, name, approval_status) VALUES (?, ?, ?, ?)`,
    [userId, `physiq-accuracy+${userId.slice(0, 8)}@local.test`, 'PhysIQ accuracy seed', 'approved']
  );
  await query(
    `INSERT INTO sense_projects (id, user_id, name, description) VALUES (?, ?, ?, ?)`,
    [projectId, userId, 'PhysIQ accuracy seed', 'Auto-created for physiq:accuracy']
  );
  return { projectId, userId };
}

async function main() {
  await initDb();
  await initSenseSchema();
  await initSensePhase8Schema();
  await initPhysiqSchema();

  const { projectId, userId } = await ensureSenseProject();
  await seedAccFixture(projectId);

  const cases: Array<{
    name: string;
    question: string;
    siteId?: string;
    check: (
      got: Awaited<ReturnType<typeof tryAnswerPhysiqDeterministic>>
    ) => Promise<{ pass: boolean; detail: string }> | { pass: boolean; detail: string };
  }> = [
    {
      name: 'site_count_global',
      question: 'How many sites do I have?',
      check: async (got) => {
        const exp = await sqlSiteCount(userId);
        const num = extractFirstNumber(got.answer || '');
        return { pass: num === exp, detail: `expected ${exp}, parsed ${num}` };
      },
    },
    {
      name: 'open_anomalies_global',
      question: 'How many open anomalies are there?',
      check: async (got) => {
        const exp = await sqlOpenAnomalyCount(userId);
        const num = extractFirstNumber(got.answer || '');
        return { pass: num === exp, detail: `expected ${exp}, parsed ${num}` };
      },
    },
    {
      name: 'top_risky_scoped',
      question: 'Show top risky assets by health',
      siteId: SITE_ID,
      check: (got) => {
        const rows = (got.sqlResult ?? []) as Array<{ name?: string }>;
        const pass = rows.length >= 1 && rows[0]?.name === 'Accuracy Pump';
        return { pass, detail: `first row name ${rows[0]?.name}` };
      },
    },
    {
      name: 'avg_health_scoped',
      question: 'What is the average health?',
      siteId: SITE_ID,
      check: async (got) => {
        const exp = await sqlAvgHealth(userId, SITE_ID);
        const num = extractFirstNumber(got.answer || '');
        const pass = exp != null && num != null && Math.abs(num - exp) < 0.05;
        return { pass, detail: `expected ~${exp}, parsed ${num}` };
      },
    },
    {
      name: 'fallback_help',
      question: 'What is the meaning of life?',
      check: (got) => {
        const pass = got.queryType === 'explore' && (got.answer || '').includes('open anomalies');
        return { pass, detail: `queryType=${got.queryType}` };
      },
    },
  ];

  const results: Array<{
    name: string;
    question: string;
    pass: boolean;
    detail: string;
    answer: string;
  }> = [];

  for (const c of cases) {
    const got = await tryAnswerPhysiqDeterministic(userId, c.question, c.siteId);
    const { pass, detail } = await c.check(got);
    results.push({
      name: c.name,
      question: c.question,
      pass,
      detail,
      answer: got.answer,
    });
  }

  const cosmos = await getCosmosPlanets(userId);
  const ingest = await applyPhysiqReadingsBatch(
    SITE_ID,
    userId,
    [
      {
        asset_external_id: 'ACC-1',
        tag_key: 'pressure',
        ts: new Date().toISOString(),
        value: 3.14,
      },
    ]
  );

  const passed = results.filter((r) => r.pass).length;
  const total = results.length;

  console.log(
    JSON.stringify(
      {
        ok: passed === total,
        totals: { passed, total },
        cosmos_planets: cosmos.planets.length,
        ingest_smoke: ingest,
        results,
      },
      null,
      2
    )
  );

  if (passed !== total) {
    process.exit(1);
  }
  if (!('ok' in ingest) || !ingest.ok) {
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: e?.message || String(e) }, null, 2));
  process.exit(1);
});
