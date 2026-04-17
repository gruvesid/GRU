import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { createHash, randomUUID } from 'crypto';
import { authMiddleware } from '../middleware/auth';
import { query } from '../services/database';
import { runOrbitAgent } from '../services/orbit-agent-run';
import { onPhysiqAnomalyCreated, onPhysiqHealthChanged } from '../services/physiq/orbit-hooks';
import { extractPhysiqTagFacet, mergeTagMetadata } from '../services/physiq/metadata';
import {
  INDUSTRY_PACK_PRESETS,
  mergePhysiqPack,
  readPhysiqPackFromProjectConfig,
  type PhysiqIndustryPack,
} from '../services/physiq/industry-packs';
import {
  getCosmosIndustries,
  getCosmosPlanets,
  getCosmosPlanetSites,
  getCosmosSiteLayout,
  getCosmosSiteState,
} from '../services/physiq/cosmos-view';
import {
  applyPhysiqReadingsBatch,
  PHYSIQ_BRIDGE_MQTT,
  PHYSIQ_BRIDGE_OPCUA,
  type PhysiqReadingRow,
} from '../services/physiq/readings-ingest';
import { tryAnswerPhysiqDeterministic } from '../services/physiq/chat-aggregate';
import {
  getPhysiqWorkflowTemplate,
  listPhysiqWorkflowTemplates,
} from '../services/physiq/workflow-templates';
import { parseWorkflowDefinition, validateWorkflowDefinition } from '../services/workflow-executor';
import {
  computeFeatureAggregateHealth,
  computeHeuristicHealth,
  MODEL_FEATURE_AGGREGATE,
  MODEL_HEURISTIC,
} from '../services/physiq/health-scoring';
import { getPhysiqFrameworkStatus } from '../services/physiq/framework';
import { getProjectReadiness } from '../services/physiq/readiness';
import {
  computePhysiqSetupState,
  getPhysiqSetupPreview,
  mergePhysiqSetupIntoConfig,
  WIZARD_STEP_IDS,
  type PhysiqSetupPersisted,
} from '../services/physiq/setup-state';
import { syncBridge, parseMapping, recordBridgeError, type BridgeMapping } from '../services/physiq/sense-bridge';
import { runSiteAutolayout } from '../services/physiq/autolayout';
import { extractLayoutFromOcrRich, extractLayoutFromOcrText } from '../services/physiq/layout-from-diagram';
import { validatePlanVsSystem } from '../services/physiq/layout-plan-validation';
import { publishPhysiqSite, subscribePhysiqSite } from '../services/physiq/site-stream-bus';
import { evaluateTagRules, parseDetectionRules } from '../services/physiq/rule-detectors';
import {
  computeOeeForAsset,
  computeUtilizationBuckets,
  persistUtilizationBuckets,
  syncAssetStateIfChanged,
} from '../services/physiq/utilization';

// ---------------------------------------------------------------------------
// PhysIQ — Physical & Predictive Operations Intelligence API
// ---------------------------------------------------------------------------

export async function initPhysiqSchema() {
  // Sites (plants, warehouses, hospitals, campuses, etc.)
  await query(`
    CREATE TABLE IF NOT EXISTS sense_sites (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      industry TEXT,
      time_zone TEXT,
      location TEXT,
      metadata_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES sense_projects(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_sites_project ON sense_sites(project_id)`);

  // Lines / areas within a site
  await query(`
    CREATE TABLE IF NOT EXISTS sense_lines (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT,
      metadata_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (site_id) REFERENCES sense_sites(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_lines_site ON sense_lines(site_id)`);
  await query(`ALTER TABLE sense_lines ADD COLUMN position_json TEXT`).catch(() => {});

  // Physical assets / equipment
  await query(`
    CREATE TABLE IF NOT EXISTS sense_assets (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      line_id TEXT,
      external_id TEXT,
      name TEXT NOT NULL,
      asset_type TEXT,
      criticality TEXT,
      manufacturer TEXT,
      model TEXT,
      metadata_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (site_id) REFERENCES sense_sites(id) ON DELETE CASCADE,
      FOREIGN KEY (line_id) REFERENCES sense_lines(id) ON DELETE SET NULL
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_assets_site ON sense_assets(site_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_assets_line ON sense_assets(line_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_assets_external ON sense_assets(external_id)`);
  await query(`ALTER TABLE sense_assets ADD COLUMN position_json TEXT`).catch(() => {});

  // Sensor / tag definitions for assets
  await query(`
    CREATE TABLE IF NOT EXISTS sense_asset_tags (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL,
      tag_key TEXT NOT NULL,
      display_name TEXT,
      unit TEXT,
      data_type TEXT,
      source_type TEXT,
      source_path TEXT,
      metadata_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (asset_id) REFERENCES sense_assets(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_asset_tags_asset ON sense_asset_tags(asset_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_asset_tags_key ON sense_asset_tags(tag_key)`);

  // Time-series readings per asset/tag
  await query(`
    CREATE TABLE IF NOT EXISTS sense_asset_readings (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      ts TEXT NOT NULL,
      value REAL,
      raw_json TEXT,
      FOREIGN KEY (asset_id) REFERENCES sense_assets(id) ON DELETE CASCADE,
      FOREIGN KEY (tag_id) REFERENCES sense_asset_tags(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_asset_readings_asset_ts ON sense_asset_readings(asset_id, ts)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_asset_readings_tag_ts ON sense_asset_readings(tag_id, ts)`);

  // Predictions per asset (health, failure risk, etc.)
  await query(`
    CREATE TABLE IF NOT EXISTS sense_asset_predictions (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL,
      ts TEXT NOT NULL,
      model_name TEXT NOT NULL,
      health_score REAL,
      failure_risk_bucket TEXT,
      features_json TEXT DEFAULT '{}',
      explanation_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (asset_id) REFERENCES sense_assets(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_asset_predictions_asset_ts ON sense_asset_predictions(asset_id, ts)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_asset_predictions_model ON sense_asset_predictions(model_name)`);

  // Detected anomalies (per asset / line / site)
  await query(`
    CREATE TABLE IF NOT EXISTS sense_asset_anomalies (
      id TEXT PRIMARY KEY,
      asset_id TEXT,
      line_id TEXT,
      site_id TEXT NOT NULL,
      ts_start TEXT NOT NULL,
      ts_end TEXT,
      severity TEXT NOT NULL,
      score REAL,
      anomaly_type TEXT,
      details_json TEXT DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (asset_id) REFERENCES sense_assets(id) ON DELETE SET NULL,
      FOREIGN KEY (line_id) REFERENCES sense_lines(id) ON DELETE SET NULL,
      FOREIGN KEY (site_id) REFERENCES sense_sites(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_asset_anomalies_site ON sense_asset_anomalies(site_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_asset_anomalies_asset ON sense_asset_anomalies(asset_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_asset_anomalies_status ON sense_asset_anomalies(status)`);

  await query(`
    CREATE TABLE IF NOT EXISTS physiq_timeline_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      site_id TEXT NOT NULL,
      asset_id TEXT,
      entry_type TEXT NOT NULL,
      title TEXT NOT NULL,
      detail_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (site_id) REFERENCES sense_sites(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_physiq_timeline_asset ON physiq_timeline_entries(asset_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_physiq_timeline_site ON physiq_timeline_entries(site_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_physiq_timeline_user ON physiq_timeline_entries(user_id)`);

  // Phase 1 — Sense → PhysIQ bridges: per-table column mappings that convert
  // Sense-imported rows (JSON blobs in sense_records.data) into time-series
  // readings in sense_asset_readings. See docs/Gruveon/PhysIQ/16-ROADMAP and 17-BRIDGE-DESIGN.
  await query(`
    CREATE TABLE IF NOT EXISTS physiq_sense_bridges (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      sense_table_id TEXT NOT NULL,
      site_id TEXT NOT NULL,
      asset_id TEXT,
      mapping_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      last_synced_at TEXT,
      last_synced_cursor TEXT,
      last_error TEXT,
      rows_ingested_total INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_physiq_bridges_project ON physiq_sense_bridges(project_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_physiq_bridges_table ON physiq_sense_bridges(sense_table_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_physiq_bridges_site ON physiq_sense_bridges(site_id)`);

  // Phase 5 foundation — Vision-assisted layout extraction records.
  await query(`
    CREATE TABLE IF NOT EXISTS physiq_layout_extractions (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      diagram_id TEXT NOT NULL,
      page_number INTEGER DEFAULT 1,
      extractions_json TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      reviewed_by TEXT,
      reviewed_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_physiq_layout_extractions_site ON physiq_layout_extractions(site_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_physiq_layout_extractions_diagram ON physiq_layout_extractions(diagram_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_physiq_layout_extractions_status ON physiq_layout_extractions(status)`);

  await query(`
    CREATE TABLE IF NOT EXISTS physiq_industry_packs (
      pack_id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      terminology_json TEXT NOT NULL,
      kpi_labels_json TEXT NOT NULL,
      a_model_stages_json TEXT,
      detection_rules_json TEXT,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS sense_asset_states (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL,
      state TEXT NOT NULL,
      ts_start TEXT NOT NULL,
      ts_end TEXT,
      source TEXT NOT NULL,
      details_json TEXT DEFAULT '{}',
      FOREIGN KEY (asset_id) REFERENCES sense_assets(id) ON DELETE CASCADE
    )
  `);
  await query(
    `CREATE INDEX IF NOT EXISTS idx_sense_asset_states_asset_start ON sense_asset_states(asset_id, ts_start DESC)`
  );

  await query(`
    CREATE TABLE IF NOT EXISTS sense_asset_utilization (
      asset_id TEXT NOT NULL,
      bucket_start TEXT NOT NULL,
      bucket_size TEXT NOT NULL,
      running_sec INTEGER DEFAULT 0,
      idle_sec INTEGER DEFAULT 0,
      fault_sec INTEGER DEFAULT 0,
      maintenance_sec INTEGER DEFAULT 0,
      offline_sec INTEGER DEFAULT 0,
      PRIMARY KEY (asset_id, bucket_size, bucket_start),
      FOREIGN KEY (asset_id) REFERENCES sense_assets(id) ON DELETE CASCADE
    )
  `);

  await query(`ALTER TABLE sense_asset_tags ADD COLUMN detection_rules_json TEXT`).catch(() => {});
  await query(`ALTER TABLE sense_assets ADD COLUMN design_throughput REAL`).catch(() => {});
  await query(`ALTER TABLE sense_assets ADD COLUMN design_throughput_unit TEXT`).catch(() => {});

  for (const pack of Object.values(INDUSTRY_PACK_PRESETS)) {
    await query(
      `INSERT OR IGNORE INTO physiq_industry_packs (pack_id, label, terminology_json, kpi_labels_json, a_model_stages_json, is_builtin)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [pack.pack_id, pack.label, JSON.stringify(pack.terminology), JSON.stringify(pack.kpi_labels), JSON.stringify(pack.a_model_stages)]
    );
  }

  console.log('[PhysIQ] Schema initialized');
}

/**
 * Resolve the target Sense project for a user-scoped operation.
 * If `preferredProjectId` is provided AND owned by the user, use it.
 * Otherwise fall back to the user's most-recently-created project.
 * Throws if the user has no projects at all.
 *
 * Phase 1 fix: demo seeders previously always picked ORDER BY created_at DESC,
 * ignoring the UI's selected project. Callers now pass body.project_id so the
 * control tower dropdown controls write scope.
 */
async function resolveProjectForUser(
  userId: string,
  preferredProjectId?: string | null
): Promise<{ id: string; config: string | null }> {
  if (preferredProjectId && typeof preferredProjectId === 'string' && preferredProjectId.length > 0) {
    const r = await query(
      `SELECT id, config FROM sense_projects WHERE id = ? AND user_id = ? LIMIT 1`,
      [preferredProjectId, userId]
    );
    const row = (r.rows as any[])[0] as { id: string; config: string | null } | undefined;
    if (row?.id) return { id: row.id, config: row.config ?? null };
    // preferred id didn't match an owned project — fall through to default
  }
  const r = await query(
    `SELECT id, config FROM sense_projects WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
    [userId]
  );
  const row = (r.rows as any[])[0] as { id: string; config: string | null } | undefined;
  if (!row?.id) {
    throw new Error('No Sense project found for this user. Create a Sense project first.');
  }
  return { id: row.id, config: row.config ?? null };
}

/** Create a new Orbit embed API key for a PhysIQ site agent; removes prior key row if present. */
async function issueOrbitAgentApiKeyForSite(
  siteId: string,
  agentId: string,
  meta: Record<string, unknown>
): Promise<{ rawKey: string; keyId: string }> {
  const prevKeyId = meta.orbit_api_key_id;
  if (typeof prevKeyId === 'string' && prevKeyId) {
    await query(`DELETE FROM orbit_agent_api_keys WHERE id = ?`, [prevKeyId]).catch(() => {});
  }
  const rawKey = `orbit_${randomUUID().replace(/-/g, '')}${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const keyHash = createHash('sha256').update(rawKey).digest('hex');
  const keyId = randomUUID();
  await query(`INSERT INTO orbit_agent_api_keys (id, agent_id, key_hash, name) VALUES (?, ?, ?, ?)`, [
    keyId,
    agentId,
    keyHash,
    `PhysIQ:${siteId}`,
  ]);
  return { rawKey, keyId };
}

function readingOriginFromRaw(rawJson: string | null | undefined): 'edge' | 'cloud' {
  if (!rawJson) return 'cloud';
  try {
    const o = JSON.parse(String(rawJson)) as Record<string, unknown>;
    if (o.origin === 'edge') return 'edge';
    if (o.origin === 'cloud') return 'cloud';
  } catch {
    /* ignore */
  }
  return 'cloud';
}

async function upsertRuleBasedAnomaly(args: {
  assetId: string;
  siteId: string;
  anomalyType: string;
  severity: string;
  score: number;
  details: Record<string, unknown>;
  tsStart: string;
}): Promise<boolean> {
  const tagId = String(args.details.tag_id || '');
  const openRes = await query(
    `SELECT id, details_json
       FROM sense_asset_anomalies
      WHERE asset_id = ? AND status = 'open' AND anomaly_type = ?
        AND json_extract(details_json, '$.tag_id') = ?
      ORDER BY datetime(ts_start) DESC
      LIMIT 1`,
    [args.assetId, args.anomalyType, tagId]
  );
  const existing = (openRes.rows as any[])[0];
  if (existing?.id) {
    let prev: Record<string, unknown> = {};
    try {
      prev = JSON.parse(String(existing.details_json || '{}')) as Record<string, unknown>;
    } catch {
      prev = {};
    }
    await query(
      `UPDATE sense_asset_anomalies
          SET score = ?, severity = ?, details_json = ?, updated_at = datetime('now'), ts_start = ?
        WHERE id = ?`,
      [args.score, args.severity, JSON.stringify({ ...prev, ...args.details }), args.tsStart, existing.id]
    );
    return false;
  }
  const newId = randomUUID();
  await query(
    `INSERT INTO sense_asset_anomalies
       (id, asset_id, site_id, ts_start, severity, score, anomaly_type, details_json, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
    [
      newId,
      args.assetId,
      args.siteId,
      args.tsStart,
      args.severity,
      args.score,
      args.anomalyType,
      JSON.stringify({ ...args.details, detector: 'rule_pack_v1' }),
    ]
  );
  void onPhysiqAnomalyCreated({
    assetId: args.assetId,
    anomalyId: newId,
    severity: args.severity,
    score: args.score,
    details: args.details,
  }).catch(() => {});
  publishPhysiqSite(args.siteId, {
    type: 'anomaly',
    site_id: args.siteId,
    asset_id: args.assetId,
    anomaly_id: newId,
    severity: args.severity,
    anomaly_type: args.anomalyType,
  });
  return true;
}

export async function detectAssetAnomalies(assetId: string): Promise<{ scanned_tags: number; anomalies_created: number }> {
  const tagsRes = await query(
    `SELECT id, tag_key, display_name, detection_rules_json
       FROM sense_asset_tags
      WHERE asset_id = ?`,
    [assetId]
  );
  const tags = tagsRes.rows as any[];
  let created = 0;
  let scanned = 0;

  const assetSiteRes = await query(`SELECT site_id FROM sense_assets WHERE id = ? LIMIT 1`, [assetId]);
  const siteId = (assetSiteRes.rows as any[])[0]?.site_id as string | undefined;
  if (!siteId) return { scanned_tags: 0, anomalies_created: 0 };

  for (const t of tags) {
    const valuesRes = await query(
      `SELECT ts, value, raw_json
         FROM sense_asset_readings
        WHERE asset_id = ? AND tag_id = ? AND value IS NOT NULL
        ORDER BY ts DESC
        LIMIT 120`,
      [assetId, t.id]
    );
    const rows = valuesRes.rows as Array<{ ts: string; value: number; raw_json?: string | null }>;

    const rules = parseDetectionRules((t as { detection_rules_json?: string | null }).detection_rules_json);
    const hits = rules.length
      ? evaluateTagRules(
          {
            tag_id: String(t.id),
            tag_key: String(t.tag_key),
            display_name: (t.display_name as string) ?? null,
            rows,
          },
          rules
        )
      : [];
    for (const hit of hits) {
      const tsStart = rows[0]?.ts || new Date().toISOString();
      const inserted = await upsertRuleBasedAnomaly({
        assetId,
        siteId,
        anomalyType: hit.anomaly_type,
        severity: hit.severity,
        score: hit.score,
        details: hit.details,
        tsStart,
      });
      if (inserted) created++;
    }

    if (rows.length < 8) {
      if (hits.length) scanned++;
      continue;
    }
    scanned++;

    const latest = Number(rows[0].value);
    const hist = rows.slice(1).map((r) => Number(r.value));
    const mean = hist.reduce((s, v) => s + v, 0) / hist.length;
    const variance = hist.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / hist.length;
    const std = Math.sqrt(variance);
    if (!Number.isFinite(std) || std === 0) continue;

    const z = Math.abs((latest - mean) / std);
    const isAnomaly = z >= 2.0;
    if (!isAnomaly) continue;

    const severity = z >= 4 ? 'critical' : z >= 3 ? 'high' : 'medium';
    const dataOrigin = readingOriginFromRaw(rows[0].raw_json);
    const cloudDetails = {
      tag_id: t.id,
      tag_key: t.tag_key,
      tag_label: t.display_name || t.tag_key,
      latest,
      mean,
      std,
      zscore: Number(z.toFixed(3)),
      rule: 'outside_mean_plus_minus_2std',
      origin: dataOrigin,
      detector: 'zscore_v1',
    };

    const openRes = await query(
      `SELECT id, details_json
         FROM sense_asset_anomalies
        WHERE asset_id = ? AND status = 'open' AND anomaly_type = 'zscore_outlier'
          AND json_extract(details_json, '$.tag_id') = ?
        ORDER BY ts_start DESC
        LIMIT 1`,
      [assetId, t.id]
    );
    const existing = (openRes.rows as any[])[0];
    if (existing?.id) {
      let mergedDetails: Record<string, unknown> = { ...cloudDetails };
      try {
        const prev = JSON.parse(String(existing.details_json || '{}')) as Record<string, unknown>;
        const prevOrigin = prev.origin === 'edge' ? 'edge' : 'cloud';
        const keepEdge = prevOrigin === 'edge' || dataOrigin === 'edge';
        if (keepEdge) {
          mergedDetails = {
            ...prev,
            ...cloudDetails,
            origin: 'edge',
            cloud_rescore: {
              z: Number(z.toFixed(3)),
              severity,
              at: rows[0].ts,
            },
          };
        } else {
          mergedDetails = { ...prev, ...cloudDetails };
        }
      } catch {
        mergedDetails = cloudDetails;
      }
      await query(
        `UPDATE sense_asset_anomalies
            SET score = ?, severity = ?, details_json = ?, updated_at = datetime('now')
          WHERE id = ?`,
        [Number(z.toFixed(3)), severity, JSON.stringify(mergedDetails), existing.id]
      );
      continue;
    }

    const newId = randomUUID();
    await query(
      `INSERT INTO sense_asset_anomalies
         (id, asset_id, site_id, ts_start, severity, score, anomaly_type, details_json, status)
       VALUES (?, ?, ?, ?, ?, ?, 'zscore_outlier', ?, 'open')`,
      [newId, assetId, siteId, rows[0].ts, severity, Number(z.toFixed(3)), JSON.stringify(cloudDetails)]
    );
    created++;
    void onPhysiqAnomalyCreated({
      assetId,
      anomalyId: newId,
      severity,
      score: Number(z.toFixed(3)),
      details: cloudDetails,
    }).catch(() => {});
    publishPhysiqSite(siteId, {
      type: 'anomaly',
      site_id: siteId,
      asset_id: assetId,
      anomaly_id: newId,
      severity,
      anomaly_type: 'zscore_outlier',
    });
  }

  return { scanned_tags: scanned, anomalies_created: created };
}

export async function computeAssetHealthScore(assetId: string): Promise<{
  health_score: number;
  risk_bucket: string;
  primary_model: typeof MODEL_HEURISTIC | typeof MODEL_FEATURE_AGGREGATE;
}> {
  const siteRow = await query(`SELECT site_id FROM sense_assets WHERE id = ? LIMIT 1`, [assetId]);
  const physiqSiteId = (siteRow.rows as any[])[0]?.site_id as string | undefined;

  const prevFeatRes = await query(
    `SELECT health_score, failure_risk_bucket
       FROM sense_asset_predictions
      WHERE asset_id = ? AND model_name = ?
      ORDER BY ts DESC
      LIMIT 1`,
    [assetId, MODEL_FEATURE_AGGREGATE]
  );
  const prevHeurRes = await query(
    `SELECT health_score, failure_risk_bucket
       FROM sense_asset_predictions
      WHERE asset_id = ? AND model_name = ?
      ORDER BY ts DESC
      LIMIT 1`,
    [assetId, MODEL_HEURISTIC]
  );
  const prevFeat = (prevFeatRes.rows as any[])[0];
  const prevHeur = (prevHeurRes.rows as any[])[0];

  const h = await computeHeuristicHealth(assetId);

  await query(
    `INSERT INTO sense_asset_predictions
       (id, asset_id, ts, model_name, health_score, failure_risk_bucket, features_json, explanation_json)
     VALUES (?, ?, datetime('now'), ?, ?, ?, ?, ?)`,
    [
      randomUUID(),
      assetId,
      MODEL_HEURISTIC,
      h.health_score,
      h.risk_bucket,
      JSON.stringify(h.features_json),
      JSON.stringify(h.explanation_json),
    ]
  );

  const v2 = await computeFeatureAggregateHealth(assetId);
  if (v2) {
    await query(
      `INSERT INTO sense_asset_predictions
         (id, asset_id, ts, model_name, health_score, failure_risk_bucket, features_json, explanation_json)
       VALUES (?, ?, datetime('now', '+0.02 seconds'), ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        assetId,
        MODEL_FEATURE_AGGREGATE,
        v2.health_score,
        v2.risk_bucket,
        JSON.stringify(v2.features_json),
        JSON.stringify(v2.explanation_json),
      ]
    );

    void onPhysiqHealthChanged({
      assetId,
      healthScore: v2.health_score,
      riskBucket: v2.risk_bucket,
      previousHealth: prevFeat?.health_score != null ? Number(prevFeat.health_score) : null,
      previousRisk: prevFeat?.failure_risk_bucket != null ? String(prevFeat.failure_risk_bucket) : null,
    }).catch(() => {});

    if (physiqSiteId) {
      publishPhysiqSite(physiqSiteId, {
        type: 'health_changed',
        site_id: physiqSiteId,
        asset_id: assetId,
        health_score: v2.health_score,
        risk_bucket: v2.risk_bucket,
      });
    }

    return {
      health_score: v2.health_score,
      risk_bucket: v2.risk_bucket,
      primary_model: MODEL_FEATURE_AGGREGATE,
    };
  }

  void onPhysiqHealthChanged({
    assetId,
    healthScore: h.health_score,
    riskBucket: h.risk_bucket,
    previousHealth: prevHeur?.health_score != null ? Number(prevHeur.health_score) : null,
    previousRisk: prevHeur?.failure_risk_bucket != null ? String(prevHeur.failure_risk_bucket) : null,
  }).catch(() => {});

  if (physiqSiteId) {
    publishPhysiqSite(physiqSiteId, {
      type: 'health_changed',
      site_id: physiqSiteId,
      asset_id: assetId,
      health_score: h.health_score,
      risk_bucket: h.risk_bucket,
    });
  }

  return { health_score: h.health_score, risk_bucket: h.risk_bucket, primary_model: MODEL_HEURISTIC };
}

async function seedAnomalyDemoForUser(userId: string, preferredProjectId?: string | null): Promise<{
  site_id: string;
  asset_id: string;
  anomalies_created: number;
  health_score: number;
  risk_bucket: string;
  project_id: string;
}> {
  const { id: projectId } = await resolveProjectForUser(userId, preferredProjectId);

  // Reset only demo IDs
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

  const now = Date.now();
  const isoMinutesAgo = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();

  for (let i = 60; i >= 2; i--) {
    const baseline = 40 + Math.sin(i / 8) * 0.5;
    await query(
      `INSERT INTO sense_asset_readings (id, asset_id, tag_id, ts, value)
       VALUES (?, 'asset-demo', 'tag-temp', ?, ?)`,
      [`reading-${i}`, isoMinutesAgo(i), Number(baseline.toFixed(3))]
    );
  }
  await query(
    `INSERT INTO sense_asset_readings (id, asset_id, tag_id, ts, value)
     VALUES ('reading-latest', 'asset-demo', 'tag-temp', ?, 55.0)`,
    [isoMinutesAgo(1)]
  );

  const detected = await detectAssetAnomalies('asset-demo');
  const health = await computeAssetHealthScore('asset-demo');
  return {
    site_id: 'site-demo',
    asset_id: 'asset-demo',
    anomalies_created: detected.anomalies_created,
    health_score: health.health_score,
    risk_bucket: health.risk_bucket,
    project_id: projectId,
  };
}

/** Second demo tenant (logistics or buildings): sets project industry pack, seeds site + asset + z-score outlier. */
async function seedSecondIndustryDemoForUser(
  userId: string,
  variant: 'logistics' | 'buildings',
  preferredProjectId?: string | null
): Promise<{
  site_id: string;
  asset_id: string;
  pack_id: string;
  anomalies_created: number;
  health_score: number;
  risk_bucket: string;
  project_id: string;
}> {
  const row = await resolveProjectForUser(userId, preferredProjectId);

  const packId = variant === 'logistics' ? 'logistics' : 'buildings';
  const { config } = mergePhysiqPack(row.config, { pack_id: packId });
  await query(`UPDATE sense_projects SET config = ?, updated_at = datetime('now') WHERE id = ?`, [
    JSON.stringify(config),
    row.id,
  ]);

  const siteId = variant === 'logistics' ? 'site-demo-logistics' : 'site-demo-buildings';
  const assetId = variant === 'logistics' ? 'asset-demo-logistics' : 'asset-demo-buildings';
  const tagId = variant === 'logistics' ? 'tag-demo-logistics' : 'tag-demo-buildings';

  await query(`DELETE FROM sense_asset_anomalies WHERE asset_id = ?`, [assetId]);
  await query(`DELETE FROM sense_asset_readings WHERE asset_id = ?`, [assetId]);
  await query(`DELETE FROM sense_asset_tags WHERE asset_id = ?`, [assetId]);
  await query(`DELETE FROM sense_assets WHERE id = ?`, [assetId]);
  await query(`DELETE FROM sense_sites WHERE id = ?`, [siteId]);

  const siteRow =
    variant === 'logistics'
      ? { name: 'Regional DC — West', industry: 'logistics', location: 'Mumbai' }
      : { name: 'HQ Tower A', industry: 'buildings', location: 'Bengaluru' };
  const assetRow =
    variant === 'logistics'
      ? { ext: 'SORT-2', name: 'Sortation line 2', type: 'sorter', crit: 'high' as const }
      : { ext: 'AHU-12', name: 'AHU — Floor 12', type: 'hvac', crit: 'medium' as const };
  const tagRow =
    variant === 'logistics'
      ? { key: 'throughput', label: 'Line throughput', unit: 'ppm' }
      : { key: 'supply_temp', label: 'Supply air temp', unit: 'C' };

  await query(
    `INSERT INTO sense_sites (id, project_id, name, industry, location)
     VALUES (?, ?, ?, ?, ?)`,
    [siteId, row.id, siteRow.name, siteRow.industry, siteRow.location]
  );
  await query(
    `INSERT INTO sense_assets (id, site_id, external_id, name, asset_type, criticality)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [assetId, siteId, assetRow.ext, assetRow.name, assetRow.type, assetRow.crit]
  );
  await query(
    `INSERT INTO sense_asset_tags (id, asset_id, tag_key, display_name, unit, data_type)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [tagId, assetId, tagRow.key, tagRow.label, tagRow.unit, 'number']
  );

  const now = Date.now();
  const isoMinutesAgo = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();
  const baseline = variant === 'logistics' ? 100 : 22;
  for (let i = 60; i >= 2; i--) {
    const v =
      variant === 'logistics'
        ? baseline + Math.sin(i / 8) * 2
        : baseline + Math.sin(i / 8) * 0.3;
    await query(
      `INSERT INTO sense_asset_readings (id, asset_id, tag_id, ts, value)
       VALUES (?, ?, ?, ?, ?)`,
      [`reading-log-${variant}-${i}`, assetId, tagId, isoMinutesAgo(i), Number(v.toFixed(3))]
    );
  }
  const spike = variant === 'logistics' ? baseline + 35 : baseline + 12;
  await query(
    `INSERT INTO sense_asset_readings (id, asset_id, tag_id, ts, value)
     VALUES (?, ?, ?, ?, ?)`,
    [`reading-log-${variant}-latest`, assetId, tagId, isoMinutesAgo(1), Number(spike.toFixed(3))]
  );

  const detected = await detectAssetAnomalies(assetId);
  const health = await computeAssetHealthScore(assetId);
  return {
    site_id: siteId,
    asset_id: assetId,
    pack_id: packId,
    anomalies_created: detected.anomalies_created,
    health_score: health.health_score,
    risk_bucket: health.risk_bucket,
    project_id: row.id,
  };
}

/** Scenario 1 — Factory AI co-pilot (`06-SCENARIOS.md`): two lines, Line 1 stressed assets vs healthy Line 2. */
const SCENARIO1_SITE_ID = 'site-scenario1-factory';
const SCENARIO1_LINE1 = 'line-s1-l1';
const SCENARIO1_LINE2 = 'line-s1-l2';

async function insertReadingSeries(
  assetId: string,
  tagId: string,
  opts: { baseline: number; wobble: number; spike: number | null }
) {
  const now = Date.now();
  const isoMinutesAgo = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();
  for (let i = 60; i >= 2; i--) {
    const v = opts.baseline + Math.sin(i / 7) * opts.wobble;
    await query(
      `INSERT INTO sense_asset_readings (id, asset_id, tag_id, ts, value) VALUES (?, ?, ?, ?, ?)`,
      [randomUUID(), assetId, tagId, isoMinutesAgo(i), Number(v.toFixed(3))]
    );
  }
  const lastV =
    opts.spike != null ? opts.spike : opts.baseline + Math.sin(1 / 7) * opts.wobble;
  await query(
    `INSERT INTO sense_asset_readings (id, asset_id, tag_id, ts, value) VALUES (?, ?, ?, ?, ?)`,
    [randomUUID(), assetId, tagId, isoMinutesAgo(1), Number(lastV.toFixed(3))]
  );
}

async function seedFactoryCopilotScenarioForUser(userId: string, preferredProjectId?: string | null): Promise<{
  scenario: 'factory_copilot_s1';
  site_id: string;
  site_name: string;
  pack_id: string;
  lines: Array<{
    id: string;
    name: string;
    avg_health_score: number | null;
    assets: Array<{ id: string; name: string; health_score: number | null; risk_bucket: string | null }>;
  }>;
  site_avg_health: number | null;
  total_open_anomalies: number;
  critical_assets: number;
  anomalies_detected_total: number;
  suggested_agent_questions: string[];
  project_id: string;
}> {
  const row = await resolveProjectForUser(userId, preferredProjectId);

  const { config } = mergePhysiqPack(row.config, { pack_id: 'manufacturing' });
  await query(`UPDATE sense_projects SET config = ?, updated_at = datetime('now') WHERE id = ?`, [
    JSON.stringify(config),
    row.id,
  ]);

  await query(`DELETE FROM sense_asset_anomalies WHERE site_id = ?`, [SCENARIO1_SITE_ID]);
  await query(`DELETE FROM sense_asset_readings WHERE asset_id IN (SELECT id FROM sense_assets WHERE site_id = ?)`, [
    SCENARIO1_SITE_ID,
  ]);
  await query(`DELETE FROM sense_asset_tags WHERE asset_id IN (SELECT id FROM sense_assets WHERE site_id = ?)`, [
    SCENARIO1_SITE_ID,
  ]);
  await query(`DELETE FROM sense_assets WHERE site_id = ?`, [SCENARIO1_SITE_ID]);
  await query(`DELETE FROM sense_lines WHERE site_id = ?`, [SCENARIO1_SITE_ID]);
  await query(`DELETE FROM sense_sites WHERE id = ?`, [SCENARIO1_SITE_ID]);

  await query(
    `INSERT INTO sense_sites (id, project_id, name, industry, time_zone, location)
     VALUES (?, ?, ?, 'manufacturing', 'Asia/Kolkata', 'Pune')`,
    [SCENARIO1_SITE_ID, row.id, 'Gruve Keka Plant']
  );

  await query(
    `INSERT INTO sense_lines (id, site_id, name, type, metadata_json) VALUES (?, ?, ?, 'production', '{}')`,
    [SCENARIO1_LINE1, SCENARIO1_SITE_ID, 'Line 1 — Filling & packaging']
  );
  await query(
    `INSERT INTO sense_lines (id, site_id, name, type, metadata_json) VALUES (?, ?, ?, 'production', '{}')`,
    [SCENARIO1_LINE2, SCENARIO1_SITE_ID, 'Line 2 — Assembly']
  );

  const line1Assets: Array<{
    id: string;
    ext: string;
    name: string;
    type: string;
    tempSpike: number;
    vibSpike: number;
  }> = [
    { id: 'asset-s1-filler', ext: 'FILL-01', name: 'Filler-01', type: 'filler', tempSpike: 58, vibSpike: 6.8 },
    { id: 'asset-s1-conveyor', ext: 'CV-03', name: 'Conveyor-03', type: 'conveyor', tempSpike: 62, vibSpike: 7.2 },
    { id: 'asset-s1-packer', ext: 'PACK-02', name: 'Packer-02', type: 'packer', tempSpike: 56, vibSpike: 6.5 },
  ];
  const line2Assets: Array<{ id: string; ext: string; name: string; type: string }> = [
    { id: 'asset-s1-press', ext: 'PRS-01', name: 'Press-01', type: 'press' },
    { id: 'asset-s1-weld', ext: 'WLD-01', name: 'Welder-01', type: 'welder' },
  ];

  for (const a of line1Assets) {
    await query(
      `INSERT INTO sense_assets (id, site_id, line_id, external_id, name, asset_type, criticality)
       VALUES (?, ?, ?, ?, ?, ?, 'critical')`,
      [a.id, SCENARIO1_SITE_ID, SCENARIO1_LINE1, a.ext, a.name, a.type]
    );
    const tid = `${a.id}-temp`;
    const vid = `${a.id}-vib`;
    await query(
      `INSERT INTO sense_asset_tags (id, asset_id, tag_key, display_name, unit, data_type)
       VALUES (?, ?, 'temp', 'Temperature', 'C', 'number')`,
      [tid, a.id]
    );
    await query(
      `INSERT INTO sense_asset_tags (id, asset_id, tag_key, display_name, unit, data_type)
       VALUES (?, ?, 'vibration', 'Vibration', 'mm/s', 'number')`,
      [vid, a.id]
    );
    await insertReadingSeries(a.id, tid, { baseline: 42, wobble: 0.35, spike: a.tempSpike });
    await insertReadingSeries(a.id, vid, { baseline: 1.1, wobble: 0.08, spike: a.vibSpike });
  }

  for (const a of line2Assets) {
    await query(
      `INSERT INTO sense_assets (id, site_id, line_id, external_id, name, asset_type, criticality)
       VALUES (?, ?, ?, ?, ?, ?, 'medium')`,
      [a.id, SCENARIO1_SITE_ID, SCENARIO1_LINE2, a.ext, a.name, a.type]
    );
    const tid = `${a.id}-temp`;
    const vid = `${a.id}-vib`;
    await query(
      `INSERT INTO sense_asset_tags (id, asset_id, tag_key, display_name, unit, data_type)
       VALUES (?, ?, 'temp', 'Temperature', 'C', 'number')`,
      [tid, a.id]
    );
    await query(
      `INSERT INTO sense_asset_tags (id, asset_id, tag_key, display_name, unit, data_type)
       VALUES (?, ?, 'vibration', 'Vibration', 'mm/s', 'number')`,
      [vid, a.id]
    );
    await insertReadingSeries(a.id, tid, { baseline: 23, wobble: 0.25, spike: null });
    await insertReadingSeries(a.id, vid, { baseline: 0.95, wobble: 0.06, spike: null });
  }

  const allAssetIds = [...line1Assets.map((x) => x.id), ...line2Assets.map((x) => x.id)];
  let anomaliesDetectedTotal = 0;
  for (const aid of allAssetIds) {
    const d = await detectAssetAnomalies(aid);
    anomaliesDetectedTotal += d.anomalies_created;
    await computeAssetHealthScore(aid);
  }

  async function latestHealth(assetId: string): Promise<{ health_score: number | null; risk_bucket: string | null }> {
    const p = await query(
      `SELECT health_score, failure_risk_bucket
         FROM sense_asset_predictions
        WHERE asset_id = ?
        ORDER BY ts DESC
        LIMIT 1`,
      [assetId]
    );
    const pr = (p.rows as any[])[0];
    return {
      health_score: pr?.health_score != null ? Number(pr.health_score) : null,
      risk_bucket: pr?.failure_risk_bucket != null ? String(pr.failure_risk_bucket) : null,
    };
  }

  const l1Rows = [];
  let sum1 = 0;
  let n1 = 0;
  for (const a of line1Assets) {
    const h = await latestHealth(a.id);
    l1Rows.push({ id: a.id, name: a.name, health_score: h.health_score, risk_bucket: h.risk_bucket });
    if (h.health_score != null) {
      sum1 += h.health_score;
      n1++;
    }
  }
  const l2Rows = [];
  let sum2 = 0;
  let n2 = 0;
  for (const a of line2Assets) {
    const h = await latestHealth(a.id);
    l2Rows.push({ id: a.id, name: a.name, health_score: h.health_score, risk_bucket: h.risk_bucket });
    if (h.health_score != null) {
      sum2 += h.health_score;
      n2++;
    }
  }

  const anomRes = await query(
    `SELECT COUNT(*) as n FROM sense_asset_anomalies WHERE site_id = ? AND status = 'open'`,
    [SCENARIO1_SITE_ID]
  );
  const totalOpen = Number((anomRes.rows as any[])[0]?.n ?? 0);

  const critRes = await query(
    `SELECT COUNT(*) as n FROM sense_assets WHERE site_id = ? AND LOWER(TRIM(COALESCE(criticality,''))) IN ('critical','high')`,
    [SCENARIO1_SITE_ID]
  );
  const criticalCount = Number((critRes.rows as any[])[0]?.n ?? 0);

  const siteHealthRes = await query(
    `SELECT AVG(p.health_score) as avg_health
       FROM sense_assets a
       JOIN sense_asset_predictions p ON p.asset_id = a.id AND p.ts = (
         SELECT MAX(p2.ts) FROM sense_asset_predictions p2 WHERE p2.asset_id = a.id
       )
      WHERE a.site_id = ?`,
    [SCENARIO1_SITE_ID]
  );
  const siteAvgRaw = (siteHealthRes.rows as any[])[0]?.avg_health;
  const siteAvg = siteAvgRaw != null ? Number(siteAvgRaw) : null;

  return {
    scenario: 'factory_copilot_s1',
    site_id: SCENARIO1_SITE_ID,
    site_name: 'Gruve Keka Plant',
    pack_id: 'manufacturing',
    lines: [
      {
        id: SCENARIO1_LINE1,
        name: 'Line 1 — Filling & packaging',
        avg_health_score: n1 > 0 ? Number((sum1 / n1).toFixed(1)) : null,
        assets: l1Rows,
      },
      {
        id: SCENARIO1_LINE2,
        name: 'Line 2 — Assembly',
        avg_health_score: n2 > 0 ? Number((sum2 / n2).toFixed(1)) : null,
        assets: l2Rows,
      },
    ],
    site_avg_health: siteAvg != null ? Number(siteAvg.toFixed(1)) : null,
    total_open_anomalies: totalOpen,
    critical_assets: criticalCount,
    anomalies_detected_total: anomaliesDetectedTotal,
    suggested_agent_questions: [
      'Why is Line 1 at risk this week?',
      'How many open anomalies?',
      'Show top risky assets',
      'What is average health?',
    ],
    project_id: row.id,
  };
}

const physiq = new Hono();

physiq.use('*', authMiddleware);

physiq.get('/physiq/health', async (c) => {
  const row = await query(`SELECT COUNT(*) as n FROM sense_sites`, []);
  const count = Number((row.rows as any[])[0]?.n ?? 0);
  const fw = await getPhysiqFrameworkStatus();
  return c.json({
    ok: fw.ok && fw.schema.ready,
    sites: count,
    framework_version: fw.framework_version,
    schema_ready: fw.schema.ready,
  });
});

/** Full framework readiness: schema tables, model ids, capability flags. */
physiq.get('/physiq/framework', async (c) => {
  const status = await getPhysiqFrameworkStatus();
  return c.json(status);
});

// Industry pack presets + custom packs (Phase 7)
physiq.get('/physiq/industry-packs', async (c) => {
  const user = c.get('user') as { id: string };
  const customRows = await query(
    `SELECT pack_id, label, terminology_json, kpi_labels_json, a_model_stages_json
       FROM physiq_industry_packs
      WHERE is_builtin = 0 AND created_by = ?`,
    [user.id]
  );
  const packs: PhysiqIndustryPack[] = Object.values(INDUSTRY_PACK_PRESETS).map((p) => ({ ...p }));
  for (const row of customRows.rows as any[]) {
    let terminology: PhysiqIndustryPack['terminology'];
    let kpi_labels: PhysiqIndustryPack['kpi_labels'];
    let stages: string[];
    try {
      terminology = { ...INDUSTRY_PACK_PRESETS.manufacturing.terminology, ...JSON.parse(String(row.terminology_json || '{}')) };
    } catch {
      terminology = INDUSTRY_PACK_PRESETS.manufacturing.terminology;
    }
    try {
      kpi_labels = { ...INDUSTRY_PACK_PRESETS.manufacturing.kpi_labels, ...JSON.parse(String(row.kpi_labels_json || '{}')) };
    } catch {
      kpi_labels = INDUSTRY_PACK_PRESETS.manufacturing.kpi_labels;
    }
    try {
      stages = JSON.parse(String(row.a_model_stages_json || '[]')) as string[];
    } catch {
      stages = ['perceive', 'predict'];
    }
    packs.push({
      pack_id: String(row.pack_id),
      label: String(row.label),
      terminology,
      kpi_labels,
      a_model_stages: stages.length ? stages : ['perceive', 'predict'],
    });
  }
  return c.json({ packs });
});

physiq.post('/physiq/industry-packs', async (c) => {
  const user = c.get('user') as { id: string };
  const body = (await c.req.json().catch(() => ({}))) as Partial<PhysiqIndustryPack> & {
    pack_id?: string;
    detection_rules_json?: unknown;
  };
  const rawId = String(body.pack_id || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
  if (!rawId) return c.json({ error: 'pack_id is required' }, 400);
  if (INDUSTRY_PACK_PRESETS[rawId]) {
    return c.json({ error: 'pack_id conflicts with a built-in preset' }, 409);
  }
  const label = String(body.label || rawId);
  const preset = INDUSTRY_PACK_PRESETS.manufacturing;
  const terminology = { ...preset.terminology, ...(body.terminology ?? {}) };
  const kpi_labels = { ...preset.kpi_labels, ...(body.kpi_labels ?? {}) };
  const stages = body.a_model_stages?.length ? body.a_model_stages : preset.a_model_stages;
  const detJson =
    body.detection_rules_json !== undefined ? JSON.stringify(body.detection_rules_json) : null;
  try {
    await query(
      `INSERT INTO physiq_industry_packs (pack_id, label, terminology_json, kpi_labels_json, a_model_stages_json, detection_rules_json, is_builtin, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      [rawId, label, JSON.stringify(terminology), JSON.stringify(kpi_labels), JSON.stringify(stages), detJson, user.id]
    );
  } catch {
    return c.json({ error: 'pack_id already exists' }, 409);
  }
  return c.json({ ok: true, pack_id: rawId });
});

physiq.get('/physiq/projects/:projectId/industry-pack', async (c) => {
  const user = c.get('user') as { id: string };
  const projectId = c.req.param('projectId');
  const res = await query(`SELECT config FROM sense_projects WHERE id = ? AND user_id = ? LIMIT 1`, [
    projectId,
    user.id,
  ]);
  const row = (res.rows as any[])[0];
  if (!row) return c.json({ error: 'Project not found' }, 404);
  const pack = readPhysiqPackFromProjectConfig(row.config as string | null);
  return c.json({ pack });
});

physiq.patch('/physiq/projects/:projectId/industry-pack', async (c) => {
  const user = c.get('user') as { id: string };
  const projectId = c.req.param('projectId');
  const res = await query(`SELECT config FROM sense_projects WHERE id = ? AND user_id = ? LIMIT 1`, [
    projectId,
    user.id,
  ]);
  const row = (res.rows as any[])[0];
  if (!row) return c.json({ error: 'Project not found' }, 404);
  const body = (await c.req.json().catch(() => ({}))) as Partial<PhysiqIndustryPack> & { pack_id?: string };
  const { config, pack } = mergePhysiqPack(row.config as string | null, body);
  await query(`UPDATE sense_projects SET config = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`, [
    JSON.stringify(config),
    projectId,
    user.id,
  ]);
  return c.json({ pack });
});

// ---------------------------------------------------------------------------
// Phase 2 — Project readiness & auto-detection
// ---------------------------------------------------------------------------

physiq.get('/physiq/projects/:projectId/readiness', async (c) => {
  const user = c.get('user') as { id: string };
  const projectId = c.req.param('projectId');
  const report = await getProjectReadiness(user.id, projectId);
  if (!report) return c.json({ error: 'Project not found' }, 404);
  return c.json(report);
});

// ---------------------------------------------------------------------------
// Phase 3 — Onboarding wizard (derived steps + optional persisted overrides)
// ---------------------------------------------------------------------------

physiq.get('/physiq/projects/:projectId/setup-state', async (c) => {
  const user = c.get('user') as { id: string };
  const projectId = c.req.param('projectId');
  const state = await computePhysiqSetupState(user.id, projectId);
  if (!state) return c.json({ error: 'Project not found' }, 404);
  return c.json(state);
});

physiq.get('/physiq/projects/:projectId/setup-preview', async (c) => {
  const user = c.get('user') as { id: string };
  const projectId = c.req.param('projectId');
  const tableId = c.req.query('table_id')?.trim() || null;
  const preview = await getPhysiqSetupPreview(user.id, projectId, tableId);
  if (!preview) return c.json({ error: 'Project not found' }, 404);
  return c.json(preview);
});

physiq.patch('/physiq/projects/:projectId/setup-state', async (c) => {
  const user = c.get('user') as { id: string };
  const projectId = c.req.param('projectId');
  const res = await query(`SELECT config FROM sense_projects WHERE id = ? AND user_id = ? LIMIT 1`, [
    projectId,
    user.id,
  ]);
  const row = (res.rows as any[])[0];
  if (!row) return c.json({ error: 'Project not found' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as {
    manual_step?: string | null;
    completed_at?: string | null;
    last_error?: string | null;
    bridge_ids?: string[];
    clear_manual_step?: boolean;
  };

  const patch: PhysiqSetupPersisted = {};
  if (body.clear_manual_step) patch.manual_step = null;
  else if (body.manual_step !== undefined) {
    if (body.manual_step !== null && !WIZARD_STEP_IDS.includes(body.manual_step as (typeof WIZARD_STEP_IDS)[number])) {
      return c.json({ error: 'invalid manual_step' }, 400);
    }
    patch.manual_step = body.manual_step;
  }
  if (body.completed_at !== undefined) patch.completed_at = body.completed_at;
  if (body.last_error !== undefined) patch.last_error = body.last_error;
  if (body.bridge_ids !== undefined) patch.bridge_ids = body.bridge_ids;

  const nextConfig = mergePhysiqSetupIntoConfig(row.config as string | null, patch);
  await query(`UPDATE sense_projects SET config = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`, [
    nextConfig,
    projectId,
    user.id,
  ]);

  const state = await computePhysiqSetupState(user.id, projectId);
  return c.json(state ?? { error: 'failed to compute state' });
});

// ---------------------------------------------------------------------------
// Phase 1 — Sense → PhysIQ bridges
// ---------------------------------------------------------------------------

/** List bridges for a project (owned by the user). */
physiq.get('/physiq/projects/:projectId/bridges', async (c) => {
  const user = c.get('user') as { id: string };
  const projectId = c.req.param('projectId');
  const own = await query(
    `SELECT 1 FROM sense_projects WHERE id = ? AND user_id = ? LIMIT 1`,
    [projectId, user.id]
  );
  if (!(own.rows as any[]).length) return c.json({ error: 'Project not found' }, 404);
  const r = await query(
    `SELECT b.*, st.name as sense_table_name, ss.name as site_name, sa.name as asset_name
       FROM physiq_sense_bridges b
       LEFT JOIN sense_tables st ON st.id = b.sense_table_id
       LEFT JOIN sense_sites ss ON ss.id = b.site_id
       LEFT JOIN sense_assets sa ON sa.id = b.asset_id
      WHERE b.project_id = ?
      ORDER BY b.created_at DESC`,
    [projectId]
  );
  return c.json({
    bridges: (r.rows as any[]).map((row) => ({
      ...row,
      mapping: (() => {
        try {
          return JSON.parse(row.mapping_json);
        } catch {
          return null;
        }
      })(),
    })),
  });
});

/** Create a bridge mapping a Sense table onto a PhysIQ site (+ optional fixed asset). */
physiq.post('/physiq/projects/:projectId/bridges', async (c) => {
  const user = c.get('user') as { id: string };
  const projectId = c.req.param('projectId');
  const own = await query(
    `SELECT 1 FROM sense_projects WHERE id = ? AND user_id = ? LIMIT 1`,
    [projectId, user.id]
  );
  if (!(own.rows as any[]).length) return c.json({ error: 'Project not found' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as {
    sense_table_id?: string;
    site_id?: string;
    asset_id?: string | null;
    mapping?: BridgeMapping;
  };
  if (!body.sense_table_id || !body.site_id || !body.mapping) {
    return c.json({ error: 'sense_table_id, site_id and mapping are required' }, 400);
  }

  // Validate the Sense table belongs to this project
  const tbl = await query(
    `SELECT id FROM sense_tables WHERE id = ? AND project_id = ? LIMIT 1`,
    [body.sense_table_id, projectId]
  );
  if (!(tbl.rows as any[]).length) {
    return c.json({ error: 'sense_table_id does not belong to this project' }, 400);
  }

  // Validate the site belongs to this project
  const ste = await query(
    `SELECT id FROM sense_sites WHERE id = ? AND project_id = ? LIMIT 1`,
    [body.site_id, projectId]
  );
  if (!(ste.rows as any[]).length) {
    return c.json({ error: 'site_id does not belong to this project' }, 400);
  }

  // If asset_id is provided, validate it belongs to the site
  if (body.asset_id) {
    const ast = await query(
      `SELECT id FROM sense_assets WHERE id = ? AND site_id = ? LIMIT 1`,
      [body.asset_id, body.site_id]
    );
    if (!(ast.rows as any[]).length) {
      return c.json({ error: 'asset_id does not belong to site_id' }, 400);
    }
  }

  // Validate mapping shape by round-tripping through parseMapping
  try {
    parseMapping(JSON.stringify(body.mapping));
  } catch (e) {
    return c.json({ error: (e as Error).message }, 400);
  }

  const id = randomUUID();
  await query(
    `INSERT INTO physiq_sense_bridges
       (id, project_id, sense_table_id, site_id, asset_id, mapping_json, status)
     VALUES (?, ?, ?, ?, ?, ?, 'active')`,
    [id, projectId, body.sense_table_id, body.site_id, body.asset_id ?? null, JSON.stringify(body.mapping)]
  );
  const r = await query(`SELECT * FROM physiq_sense_bridges WHERE id = ?`, [id]);
  return c.json({ bridge: (r.rows as any[])[0], ok: true });
});

/** Update mapping, asset target, or status of a bridge. */
physiq.patch('/physiq/bridges/:bridgeId', async (c) => {
  const user = c.get('user') as { id: string };
  const bridgeId = c.req.param('bridgeId');
  const own = await query(
    `SELECT b.id FROM physiq_sense_bridges b
       JOIN sense_projects sp ON sp.id = b.project_id
      WHERE b.id = ? AND sp.user_id = ? LIMIT 1`,
    [bridgeId, user.id]
  );
  if (!(own.rows as any[]).length) return c.json({ error: 'Bridge not found' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as {
    mapping?: BridgeMapping;
    asset_id?: string | null;
    status?: 'active' | 'paused';
  };
  if (body.mapping) {
    try {
      parseMapping(JSON.stringify(body.mapping));
    } catch (e) {
      return c.json({ error: (e as Error).message }, 400);
    }
    await query(
      `UPDATE physiq_sense_bridges SET mapping_json = ?, updated_at = datetime('now') WHERE id = ?`,
      [JSON.stringify(body.mapping), bridgeId]
    );
  }
  if (body.asset_id !== undefined) {
    await query(
      `UPDATE physiq_sense_bridges SET asset_id = ?, updated_at = datetime('now') WHERE id = ?`,
      [body.asset_id, bridgeId]
    );
  }
  if (body.status && (body.status === 'active' || body.status === 'paused')) {
    await query(
      `UPDATE physiq_sense_bridges SET status = ?, updated_at = datetime('now') WHERE id = ?`,
      [body.status, bridgeId]
    );
  }
  const r = await query(`SELECT * FROM physiq_sense_bridges WHERE id = ?`, [bridgeId]);
  return c.json({ bridge: (r.rows as any[])[0] });
});

/** Delete a bridge. Does NOT delete already-ingested readings. */
physiq.delete('/physiq/bridges/:bridgeId', async (c) => {
  const user = c.get('user') as { id: string };
  const bridgeId = c.req.param('bridgeId');
  const own = await query(
    `SELECT b.id FROM physiq_sense_bridges b
       JOIN sense_projects sp ON sp.id = b.project_id
      WHERE b.id = ? AND sp.user_id = ? LIMIT 1`,
    [bridgeId, user.id]
  );
  if (!(own.rows as any[]).length) return c.json({ error: 'Bridge not found' }, 404);
  await query(`DELETE FROM physiq_sense_bridges WHERE id = ?`, [bridgeId]);
  return c.json({ ok: true });
});

/** Trigger an on-demand sync for a bridge (blocking until complete). */
physiq.post('/physiq/bridges/:bridgeId/sync', async (c) => {
  const user = c.get('user') as { id: string };
  const bridgeId = c.req.param('bridgeId');
  const own = await query(
    `SELECT b.id FROM physiq_sense_bridges b
       JOIN sense_projects sp ON sp.id = b.project_id
      WHERE b.id = ? AND sp.user_id = ? LIMIT 1`,
    [bridgeId, user.id]
  );
  if (!(own.rows as any[]).length) return c.json({ error: 'Bridge not found' }, 404);
  try {
    const result = await syncBridge(bridgeId);
    return c.json(result);
  } catch (e) {
    const msg = (e as Error).message;
    await recordBridgeError(bridgeId, msg).catch(() => {});
    return c.json({ ok: false, error: msg }, 400);
  }
});

physiq.get('/physiq/workflow-templates', async (c) => {
  const include = c.req.query('include_definition') === '1';
  return c.json({ templates: listPhysiqWorkflowTemplates(include) });
});

physiq.post('/physiq/workflow-templates/:templateId/install', async (c) => {
  const user = c.get('user') as { id: string; orgId?: string };
  const templateId = c.req.param('templateId');
  const t = getPhysiqWorkflowTemplate(templateId);
  if (!t) return c.json({ error: 'Template not found' }, 404);

  const workflowId = randomUUID();
  const def = parseWorkflowDefinition(workflowId, t.workflow_name, {
    nodes: t.definition.nodes,
    edges: t.definition.edges,
    description: t.workflow_description,
  });
  const v = validateWorkflowDefinition(def);
  if (!v.valid) {
    return c.json({ error: 'Invalid template definition', details: v.errors }, 500);
  }

  const definitionPayload = {
    nodes: def.nodes,
    edges: def.edges,
    description: def.description,
    variables: def.variables ?? {},
    settings: def.settings ?? {},
  };

  await query(
    `INSERT INTO gruveon_workflows (id, user_id, org_id, name, description, definition, trigger_type, tags, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 'manual', ?, 1)`,
    [
      workflowId,
      user.id,
      user.orgId ?? null,
      t.workflow_name,
      t.workflow_description,
      JSON.stringify(definitionPayload),
      JSON.stringify(['physiq', 'template', t.id]),
    ]
  );

  const site_metadata_example: Record<string, string> = {};
  if (t.metadata_keys.anomaly) {
    site_metadata_example[t.metadata_keys.anomaly] = workflowId;
  }
  if (t.metadata_keys.health_degraded) {
    site_metadata_example[t.metadata_keys.health_degraded] = workflowId;
  }

  return c.json({
    ok: true,
    workflow_id: workflowId,
    template_id: t.id,
    triggers: t.triggers,
    metadata_keys: t.metadata_keys,
    site_metadata_example,
  });
});

// Cosmos / 3D — read-optimised views (Phase 5, see docs/Gruveon/PhysIQ/08-COSMOS-INTEGRATION.md)
physiq.get('/physiq/cosmos/industries', async (c) => {
  const user = c.get('user') as { id: string };
  return c.json(await getCosmosIndustries(user.id));
});

physiq.get('/physiq/cosmos/planets', async (c) => {
  const user = c.get('user') as { id: string };
  return c.json(await getCosmosPlanets(user.id));
});

physiq.get('/physiq/cosmos/planets/:planetId/sites', async (c) => {
  const user = c.get('user') as { id: string };
  const planetId = c.req.param('planetId');
  return c.json(await getCosmosPlanetSites(user.id, planetId));
});

physiq.get('/physiq/cosmos/sites/:siteId/layout', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');
  const layout = await getCosmosSiteLayout(user.id, siteId);
  if (!layout) return c.json({ error: 'Site not found' }, 404);
  return c.json(layout);
});

physiq.get('/physiq/cosmos/sites/:siteId/state', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');
  const since = c.req.query('since') ?? undefined;
  const state = await getCosmosSiteState(user.id, siteId, since);
  if (!state) return c.json({ error: 'Site not found' }, 404);
  return c.json(state);
});

/** Phase 4 — generate deterministic positions for lines/assets in a site. */
physiq.post('/physiq/sites/:siteId/autolayout', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');
  const body = (await c.req.json().catch(() => ({}))) as { mode?: 'grid_v1' | 'tree_v1' };
  const mode = body.mode === 'tree_v1' ? 'tree_v1' : 'grid_v1';
  const out = await runSiteAutolayout(user.id, siteId, mode);
  if (!out) return c.json({ error: 'Site not found' }, 404);
  return c.json({ ok: true, ...out });
});

// Phase 5 — helper list for UI to select recently uploaded Vision diagrams
physiq.get('/physiq/layout/vision-diagrams', async (c) => {
  const user = c.get('user') as { id: string };
  const limit = Math.min(Math.max(Number(c.req.query('limit') ?? 20), 1), 100);
  const rows = await query(
    `SELECT vd.id, vd.project_id, vd.original_filename, vd.file_type, vd.ocr_status, vd.processing_status, vd.created_at, vp.name as project_name
       FROM vision_diagrams vd
       JOIN vision_projects vp ON vp.id = vd.project_id
      WHERE vd.user_id = ?
      ORDER BY vd.created_at DESC
      LIMIT ?`,
    [user.id, limit]
  );
  return c.json({ diagrams: rows.rows });
});

// Phase 5 — apply layout hints from Vision OCR text to a PhysIQ site.
physiq.post('/physiq/sites/:siteId/layout/from-diagram', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');
  const body = await c.req.json().catch(() => ({} as Record<string, unknown>));
  const diagramId = typeof body.diagram_id === 'string' ? body.diagram_id.trim() : '';
  const apply = body.apply !== false;
  if (!diagramId) return c.json({ error: 'diagram_id is required' }, 400);

  const siteRes = await query(
    `SELECT ss.id
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [siteId, user.id]
  );
  if (!(siteRes.rows as any[]).length) return c.json({ error: 'Site not found' }, 404);

  const diagramRes = await query(
    `SELECT id, project_id, ocr_text, ocr_status, metadata, width, height
       FROM vision_diagrams
      WHERE id = ? AND user_id = ?
      LIMIT 1`,
    [diagramId, user.id]
  );
  const diagram = (diagramRes.rows as any[])[0] as {
    id: string;
    project_id: string;
    ocr_text?: string | null;
    ocr_status?: string;
    metadata?: string | null;
    width?: number | null;
    height?: number | null;
  } | undefined;
  if (!diagram) return c.json({ error: 'Diagram not found' }, 404);
  if ((diagram.ocr_status ?? 'pending') !== 'completed') {
    return c.json({ error: 'Diagram OCR is not completed yet' }, 400);
  }

  const assetsRes = await query(
    `SELECT id, name, line_id, position_json
       FROM sense_assets
      WHERE site_id = ?
      ORDER BY created_at ASC, name ASC`,
    [siteId]
  );
  const assets = (assetsRes.rows as any[]).map((a) => ({
    id: a.id as string,
    name: a.name as string,
    line_id: (a.line_id as string) ?? null,
    current_position: (() => {
      try { return a.position_json ? JSON.parse(String(a.position_json)) : null; } catch { return null; }
    })(),
  }));

  let ocrBlocks: Array<{ text: string; confidence: number; bbox: number[][] }> = [];
  try {
    const md = diagram.metadata ? (JSON.parse(String(diagram.metadata)) as Record<string, unknown>) : {};
    const blocks = md.ocr_blocks;
    if (Array.isArray(blocks)) {
      ocrBlocks = blocks
        .filter((b) => b && typeof b === 'object')
        .map((b) => b as { text?: string; confidence?: number; bbox?: number[][] })
        .map((b) => ({
          text: String(b.text ?? ''),
          confidence: Number(b.confidence ?? 0),
          bbox: Array.isArray(b.bbox) ? (b.bbox as number[][]) : [],
        }));
    }
  } catch {
    ocrBlocks = [];
  }

  const extracted =
    ocrBlocks.length > 0
      ? extractLayoutFromOcrRich(diagram.ocr_text ?? '', assets, ocrBlocks, {
          width: diagram.width ?? null,
          height: diagram.height ?? null,
        })
      : extractLayoutFromOcrText(diagram.ocr_text ?? '', assets);
  const extractionId = randomUUID();
  const reviewedMatches = extracted.matches.map((m) => ({
    ...m,
    approved: m.confidence >= 0.5,
    source: m.matched_text ? 'ocr_match' : 'fallback',
  }));
  await query(
    `INSERT INTO physiq_layout_extractions (id, site_id, diagram_id, page_number, extractions_json, status, reviewed_by, reviewed_at)
     VALUES (?, ?, ?, 1, ?, ?, ?, ?)`,
    [
      extractionId,
      siteId,
      diagramId,
      JSON.stringify(reviewedMatches),
      apply ? 'applied' : 'pending',
      apply ? user.id : null,
      apply ? new Date().toISOString() : null,
    ]
  );

  let applied = 0;
  if (apply) {
    for (const m of reviewedMatches.filter((x) => x.approved !== false)) {
      await query(
        `UPDATE sense_assets SET position_json = ?, updated_at = datetime('now') WHERE id = ?`,
        [JSON.stringify(m.position), m.asset_id]
      );
      applied += 1;
    }
  }

  return c.json({
    ok: true,
    extraction_id: extractionId,
    site_id: siteId,
    diagram_id: diagramId,
    project_id: diagram.project_id,
    ocr_status: diagram.ocr_status ?? null,
    confidence_avg: extracted.confidence_avg,
    assets_detected: reviewedMatches.filter((m) => m.confidence >= 0.5).length,
    assets_total: reviewedMatches.length,
    assets_applied: applied,
    matches: reviewedMatches,
    apply,
  });
});

physiq.get('/physiq/sites/:siteId/layout/extractions', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');
  const check = await query(
    `SELECT ss.id
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [siteId, user.id]
  );
  if (!(check.rows as any[]).length) return c.json({ error: 'Site not found' }, 404);
  const rows = await query(
    `SELECT ple.id, ple.site_id, ple.diagram_id, ple.status, ple.created_at,
            vd.project_id, vd.original_filename, vd.ocr_status
       FROM physiq_layout_extractions ple
       LEFT JOIN vision_diagrams vd ON vd.id = ple.diagram_id
      WHERE ple.site_id = ?
      ORDER BY ple.created_at DESC
      LIMIT 50`,
    [siteId]
  );
  return c.json({ extractions: rows.rows });
});

physiq.get('/physiq/layout/extractions/:extractionId', async (c) => {
  const user = c.get('user') as { id: string };
  const extractionId = c.req.param('extractionId');
  const rowRes = await query(
    `SELECT ple.id, ple.site_id, ple.diagram_id, ple.status, ple.created_at, ple.extractions_json,
            vd.project_id, vd.original_filename, vd.ocr_status
       FROM physiq_layout_extractions ple
       JOIN sense_sites ss ON ss.id = ple.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
       LEFT JOIN vision_diagrams vd ON vd.id = ple.diagram_id
      WHERE ple.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [extractionId, user.id]
  );
  const row = (rowRes.rows as any[])[0];
  if (!row) return c.json({ error: 'Extraction not found' }, 404);
  let matches: unknown[] = [];
  try {
    matches = JSON.parse(String(row.extractions_json || '[]')) as unknown[];
  } catch {
    matches = [];
  }
  return c.json({
    extraction: {
      id: row.id,
      site_id: row.site_id,
      diagram_id: row.diagram_id,
      project_id: row.project_id ?? null,
      status: row.status,
      created_at: row.created_at,
      original_filename: row.original_filename ?? null,
      ocr_status: row.ocr_status ?? null,
    },
    matches,
  });
});

physiq.patch('/physiq/layout/extractions/:extractionId', async (c) => {
  const user = c.get('user') as { id: string };
  const extractionId = c.req.param('extractionId');
  const body = (await c.req.json().catch(() => ({}))) as {
    matches?: Array<{
      asset_id: string;
      approved?: boolean;
      confidence?: number;
      matched_text?: string | null;
      position?: { x: number; y: number; z: number };
      bbox?: [number, number, number, number] | null;
    }>;
  };
  if (!Array.isArray(body.matches)) return c.json({ error: 'matches[] is required' }, 400);
  const rowRes = await query(
    `SELECT ple.id
       FROM physiq_layout_extractions ple
       JOIN sense_sites ss ON ss.id = ple.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ple.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [extractionId, user.id]
  );
  if (!(rowRes.rows as any[]).length) return c.json({ error: 'Extraction not found' }, 404);
  await query(
    `UPDATE physiq_layout_extractions
        SET extractions_json = ?, status = 'reviewed', reviewed_by = ?, reviewed_at = ?, created_at = created_at
      WHERE id = ?`,
    [JSON.stringify(body.matches), user.id, new Date().toISOString(), extractionId]
  );
  return c.json({ ok: true, updated: body.matches.length });
});

physiq.post('/physiq/layout/extractions/:extractionId/apply', async (c) => {
  const user = c.get('user') as { id: string };
  const extractionId = c.req.param('extractionId');
  const rowRes = await query(
    `SELECT ple.id, ple.site_id, ple.extractions_json
       FROM physiq_layout_extractions ple
       JOIN sense_sites ss ON ss.id = ple.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ple.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [extractionId, user.id]
  );
  const row = (rowRes.rows as any[])[0];
  if (!row) return c.json({ error: 'Extraction not found' }, 404);
  let matches: Array<{ asset_id: string; approved?: boolean; position?: { x: number; y: number; z: number } }> = [];
  try {
    matches = JSON.parse(String(row.extractions_json || '[]')) as Array<{
      asset_id: string;
      approved?: boolean;
      position?: { x: number; y: number; z: number };
    }>;
  } catch {
    matches = [];
  }
  let applied = 0;
  for (const m of matches) {
    if (m.approved === false) continue;
    if (!m.asset_id || !m.position) continue;
    await query(`UPDATE sense_assets SET position_json = ?, updated_at = datetime('now') WHERE id = ?`, [
      JSON.stringify(m.position),
      m.asset_id,
    ]);
    applied++;
  }
  await query(
    `UPDATE physiq_layout_extractions
        SET status = 'applied', reviewed_by = ?, reviewed_at = ?
      WHERE id = ?`,
    [user.id, new Date().toISOString(), extractionId]
  );
  return c.json({ ok: true, extraction_id: extractionId, assets_applied: applied, site_id: row.site_id });
});

physiq.post('/physiq/sites/:siteId/layout/extractions/:extractionId/validate', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');
  const extractionId = c.req.param('extractionId');
  const body = (await c.req.json().catch(() => ({}))) as { require_recent_readings?: boolean };
  const requireRecent = body.require_recent_readings === true;

  const rowRes = await query(
    `SELECT ple.id, ple.site_id, ple.extractions_json
       FROM physiq_layout_extractions ple
       JOIN sense_sites ss ON ss.id = ple.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ple.id = ? AND ple.site_id = ? AND sp.user_id = ?
      LIMIT 1`,
    [extractionId, siteId, user.id]
  );
  const row = (rowRes.rows as any[])[0];
  if (!row) return c.json({ error: 'Extraction not found' }, 404);

  let matches: Array<{
    asset_id: string;
    matched_text?: string | null;
    confidence?: number;
    approved?: boolean;
  }> = [];
  try {
    matches = JSON.parse(String(row.extractions_json || '[]')) as typeof matches;
  } catch {
    matches = [];
  }

  const approvedPreview = matches.filter((m) => m.approved !== false);
  if (approvedPreview.length === 0) {
    return c.json({ error: 'No approved rows to validate. Approve at least one match first.' }, 400);
  }

  const assetsRes = await query(
    `SELECT id, name, external_id FROM sense_assets WHERE site_id = ?`,
    [siteId]
  );
  const siteAssets = (assetsRes.rows as any[]).map((a) => ({
    id: a.id as string,
    name: a.name as string,
    external_id: (a.external_id as string) ?? null,
  }));

  let recent = new Set<string>();
  if (requireRecent && siteAssets.length) {
    const ids = siteAssets.map((a) => a.id);
    const ph = ids.map(() => '?').join(',');
    const rr = await query(
      `SELECT DISTINCT asset_id FROM sense_asset_readings
        WHERE asset_id IN (${ph}) AND datetime(ts) > datetime('now', '-2 days')`,
      ids
    );
    recent = new Set((rr.rows as any[]).map((r) => String(r.asset_id)));
  }

  const validation = validatePlanVsSystem(matches, siteAssets, {
    require_recent_readings: requireRecent,
    assets_with_recent_readings: recent,
  });

  return c.json({ ok: true, validation });
});

physiq.post('/physiq/sites/:siteId/layout/extractions/:extractionId/validate-and-build-3d', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');
  const extractionId = c.req.param('extractionId');
  const body = (await c.req.json().catch(() => ({}))) as { require_recent_readings?: boolean };
  const requireRecent = body.require_recent_readings === true;

  const rowRes = await query(
    `SELECT ple.id, ple.site_id, ple.extractions_json
       FROM physiq_layout_extractions ple
       JOIN sense_sites ss ON ss.id = ple.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ple.id = ? AND ple.site_id = ? AND sp.user_id = ?
      LIMIT 1`,
    [extractionId, siteId, user.id]
  );
  const row = (rowRes.rows as any[])[0];
  if (!row) return c.json({ error: 'Extraction not found' }, 404);

  let matches: Array<{
    asset_id: string;
    approved?: boolean;
    position?: { x: number; y: number; z: number };
    matched_text?: string | null;
    confidence?: number;
  }> = [];
  try {
    matches = JSON.parse(String(row.extractions_json || '[]')) as typeof matches;
  } catch {
    matches = [];
  }

  const approvedApply = matches.filter((m) => m.approved !== false);
  if (approvedApply.length === 0) {
    return c.json({ error: 'No approved rows to validate or apply. Approve at least one match first.' }, 400);
  }

  const assetsRes = await query(
    `SELECT id, name, external_id FROM sense_assets WHERE site_id = ?`,
    [siteId]
  );
  const siteAssets = (assetsRes.rows as any[]).map((a) => ({
    id: a.id as string,
    name: a.name as string,
    external_id: (a.external_id as string) ?? null,
  }));

  let recent = new Set<string>();
  if (requireRecent && siteAssets.length) {
    const ids = siteAssets.map((a) => a.id);
    const ph = ids.map(() => '?').join(',');
    const rr = await query(
      `SELECT DISTINCT asset_id FROM sense_asset_readings
        WHERE asset_id IN (${ph}) AND datetime(ts) > datetime('now', '-2 days')`,
      ids
    );
    recent = new Set((rr.rows as any[]).map((r) => String(r.asset_id)));
  }

  const validation = validatePlanVsSystem(matches, siteAssets, {
    require_recent_readings: requireRecent,
    assets_with_recent_readings: recent,
  });
  if (!validation.valid) {
    return c.json({ error: 'Plan vs system validation failed', validation }, 409);
  }

  let applied = 0;
  for (const m of matches) {
    if (m.approved === false) continue;
    if (!m.asset_id || !m.position) continue;
    await query(`UPDATE sense_assets SET position_json = ?, updated_at = datetime('now') WHERE id = ?`, [
      JSON.stringify(m.position),
      m.asset_id,
    ]);
    applied++;
  }
  await query(
    `UPDATE physiq_layout_extractions
        SET status = 'applied', reviewed_by = ?, reviewed_at = ?
      WHERE id = ?`,
    [user.id, new Date().toISOString(), extractionId]
  );

  const layout = await getCosmosSiteLayout(user.id, siteId);
  return c.json({
    ok: true,
    extraction_id: extractionId,
    site_id: siteId,
    assets_applied: applied,
    validation,
    layout,
  });
});

// List sites for current user (Phase 1 — basic fields; optional ?industry= for multi-site / packs)
physiq.get('/physiq/sites', async (c) => {
  const user = c.get('user') as { id: string };
  const industry = c.req.query('industry')?.trim();
  const params: unknown[] = [user.id];
  let sql = `SELECT ss.id, ss.name, ss.industry, ss.time_zone, ss.location, ss.project_id,
      (SELECT COUNT(*) FROM sense_asset_anomalies saa WHERE saa.site_id = ss.id AND saa.status = 'open') as open_anomalies,
      (SELECT COUNT(*) FROM sense_assets sa
        WHERE sa.site_id = ss.id AND (
          LOWER(TRIM(COALESCE(sa.criticality,''))) IN ('critical','high','p1','p2')
          OR LOWER(COALESCE(sa.criticality,'')) LIKE '%critical%'
          OR LOWER(COALESCE(sa.criticality,'')) LIKE '%high%'
        )) as critical_assets
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sp.user_id = ?`;
  if (industry) {
    sql += ` AND ss.industry = ?`;
    params.push(industry);
  }
  sql += ` ORDER BY ss.created_at DESC`;
  const rows = await query(sql, params);
  const sites = [];
  for (const r of (rows.rows as any[])) {
    const healthRes = await query(
      `SELECT AVG(p.health_score) as avg_health
         FROM sense_assets a
         LEFT JOIN sense_asset_predictions p ON p.asset_id = a.id
        WHERE a.site_id = ?
          AND p.ts = (
            SELECT MAX(p2.ts) FROM sense_asset_predictions p2 WHERE p2.asset_id = a.id
          )`,
      [r.id]
    );
    const avgHealthRaw = (healthRes.rows as any[])[0]?.avg_health;
    sites.push({
      id: r.id as string,
      project_id: r.project_id as string,
      name: r.name as string,
      industry: (r.industry as string) ?? null,
      time_zone: (r.time_zone as string) ?? null,
      location: (r.location as string) ?? null,
      health_score: avgHealthRaw != null ? Number(avgHealthRaw) : null,
      critical_assets: Number(r.critical_assets ?? 0),
      open_anomalies: Number(r.open_anomalies ?? 0),
    });
  }
  return c.json({ sites });
});

// List available Orbit agents for current user (same pattern as Sense)
physiq.get('/physiq/orbit-agents', async (c) => {
  const user = c.get('user') as { id: string };
  const result = await query(
    `SELECT id, name, description, status
       FROM orbit_agents
      WHERE user_id = ? AND status = 'active'
      ORDER BY created_at DESC`,
    [user.id]
  );
  return c.json({ agents: result.rows });
});

/** Phase 6 — live user-wide stream for control tower (all owned sites). */
physiq.get('/physiq/stream', async (c) => {
  const user = c.get('user') as { id: string };
  const rows = await query(
    `SELECT ss.id
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sp.user_id = ?`,
    [user.id]
  );
  const siteIds = (rows.rows as any[]).map((r) => String(r.id));
  c.header('X-Accel-Buffering', 'no');
  return streamSSE(c, async (stream) => {
    await stream.writeSSE({ data: JSON.stringify({ type: 'connected', scope: 'user', site_count: siteIds.length }) });
    const unsubs = siteIds.map((siteId) =>
      subscribePhysiqSite(siteId, (msg: { type: string }) => {
        void stream.writeSSE({ data: JSON.stringify(msg) }).catch(() => {});
      })
    );
    try {
      while (!c.req.raw.signal.aborted) {
        await new Promise<void>((resolve) => setTimeout(resolve, 25_000));
        if (c.req.raw.signal.aborted) break;
        await stream.writeSSE({ data: JSON.stringify({ type: 'ping', ts: new Date().toISOString(), scope: 'user' }) });
      }
    } finally {
      for (const u of unsubs) u();
    }
  });
});

/** Phase 6 — live site stream (readings, anomalies, health, state). */
physiq.get('/physiq/sites/:siteId/stream', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');
  const site = await query(
    `SELECT ss.id
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [siteId, user.id]
  );
  if (!(site.rows as any[]).length) return c.json({ error: 'Site not found' }, 404);

  c.header('X-Accel-Buffering', 'no');

  return streamSSE(c, async (stream) => {
    await stream.writeSSE({ data: JSON.stringify({ type: 'connected', site_id: siteId }) });
    const handler = (msg: { type: string }) => {
      void stream.writeSSE({ data: JSON.stringify(msg) }).catch(() => {});
    };
    const unsub = subscribePhysiqSite(siteId, handler);
    try {
      while (!c.req.raw.signal.aborted) {
        await new Promise<void>((resolve) => setTimeout(resolve, 25_000));
        if (c.req.raw.signal.aborted) break;
        await stream.writeSSE({ data: JSON.stringify({ type: 'ping', ts: new Date().toISOString() }) });
      }
    } finally {
      unsub();
    }
  });
});

// Site detail with basic asset counts/list for first drill-down page
physiq.get('/physiq/sites/:siteId', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');

  const siteRes = await query(
    `SELECT ss.id, ss.name, ss.industry, ss.time_zone, ss.location
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [siteId, user.id]
  );
  const site = (siteRes.rows as any[])[0];
  if (!site) return c.json({ error: 'Site not found' }, 404);

  const linesRes = await query(
    `SELECT id, name, type FROM sense_lines WHERE site_id = ? ORDER BY created_at ASC`,
    [siteId]
  );

  const assetsRes = await query(
    `SELECT id, line_id, external_id, name, asset_type, criticality, manufacturer, model
       FROM sense_assets
      WHERE site_id = ?
      ORDER BY created_at DESC`,
    [siteId]
  );

  const tagsCountRes = await query(
    `SELECT COUNT(*) as n
       FROM sense_asset_tags sat
       JOIN sense_assets sa ON sa.id = sat.asset_id
      WHERE sa.site_id = ?`,
    [siteId]
  );

  const readingsCountRes = await query(
    `SELECT COUNT(*) as n
       FROM sense_asset_readings sar
       JOIN sense_assets sa ON sa.id = sar.asset_id
      WHERE sa.site_id = ?`,
    [siteId]
  );
  const openAnomaliesRes = await query(
    `SELECT COUNT(*) as n
       FROM sense_asset_anomalies
      WHERE site_id = ? AND status = 'open'`,
    [siteId]
  );

  const assetsWithHealth = [];
  for (const a of (assetsRes.rows as any[])) {
    const p = await query(
      `SELECT health_score, failure_risk_bucket
         FROM sense_asset_predictions
        WHERE asset_id = ?
        ORDER BY ts DESC
        LIMIT 1`,
      [a.id]
    );
    const pr = (p.rows as any[])[0];
    assetsWithHealth.push({
      id: a.id as string,
      line_id: (a.line_id as string) ?? null,
      external_id: (a.external_id as string) ?? null,
      name: a.name as string,
      asset_type: (a.asset_type as string) ?? null,
      criticality: (a.criticality as string) ?? null,
      manufacturer: (a.manufacturer as string) ?? null,
      model: (a.model as string) ?? null,
      health_score: pr?.health_score != null ? Number(pr.health_score) : null,
      risk_bucket: pr?.failure_risk_bucket ?? null,
    });
  }

  return c.json({
    site: {
      id: site.id as string,
      name: site.name as string,
      industry: (site.industry as string) ?? null,
      time_zone: (site.time_zone as string) ?? null,
      location: (site.location as string) ?? null,
    },
    stats: {
      assets: (assetsRes.rows as any[]).length,
      tags: Number((tagsCountRes.rows as any[])[0]?.n ?? 0),
      readings: Number((readingsCountRes.rows as any[])[0]?.n ?? 0),
      open_anomalies: Number((openAnomaliesRes.rows as any[])[0]?.n ?? 0),
    },
    lines: (linesRes.rows as any[]).map((l: any) => ({
      id: l.id as string,
      name: l.name as string,
      type: (l.type as string) ?? null,
    })),
    assets: assetsWithHealth,
  });
});

// Get Orbit agent settings for a PhysIQ site
physiq.get('/physiq/sites/:siteId/agent-settings', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');
  const siteRes = await query(
    `SELECT ss.metadata_json
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [siteId, user.id]
  );
  const site = (siteRes.rows as any[])[0];
  if (!site) return c.json({ error: 'Site not found' }, 404);
  const meta = (() => { try { return JSON.parse(site.metadata_json || '{}'); } catch { return {}; } })();
  return c.json({
    orbit_agent_id: meta.orbit_agent_id ?? null,
    ask_button_label: meta.ask_button_label ?? 'Ask AI',
    ask_button_enabled: meta.ask_button_enabled !== false,
    orbit_api_key: meta.orbit_api_key ?? null,
    orbit_api_key_id: meta.orbit_api_key_id ?? null,
    orbit_workflow_ids_on_anomaly: meta.orbit_workflow_ids_on_anomaly ?? null,
    orbit_workflow_ids_on_health_degraded: meta.orbit_workflow_ids_on_health_degraded ?? null,
    orbit_workflow_ids_physiq: meta.orbit_workflow_ids_physiq ?? null,
  });
});

// Update Orbit agent settings for a PhysIQ site
physiq.patch('/physiq/sites/:siteId/agent-settings', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');
  const siteRes = await query(
    `SELECT ss.metadata_json
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [siteId, user.id]
  );
  const site = (siteRes.rows as any[])[0];
  if (!site) return c.json({ error: 'Site not found' }, 404);
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  const oldMeta = (() => { try { return JSON.parse(site.metadata_json || '{}'); } catch { return {}; } })();
  const newMeta = {
    ...oldMeta,
    ...(body.orbit_agent_id !== undefined && { orbit_agent_id: body.orbit_agent_id }),
    ...(body.ask_button_label !== undefined && { ask_button_label: body.ask_button_label }),
    ...(body.ask_button_enabled !== undefined && { ask_button_enabled: body.ask_button_enabled }),
    ...(body.orbit_api_key !== undefined && { orbit_api_key: body.orbit_api_key }),
    ...(body.orbit_api_key_id !== undefined && { orbit_api_key_id: body.orbit_api_key_id }),
    ...(body.orbit_workflow_ids_on_anomaly !== undefined && {
      orbit_workflow_ids_on_anomaly: body.orbit_workflow_ids_on_anomaly,
    }),
    ...(body.orbit_workflow_ids_on_health_degraded !== undefined && {
      orbit_workflow_ids_on_health_degraded: body.orbit_workflow_ids_on_health_degraded,
    }),
    ...(body.orbit_workflow_ids_physiq !== undefined && { orbit_workflow_ids_physiq: body.orbit_workflow_ids_physiq }),
  };
  await query(
    `UPDATE sense_sites SET metadata_json = ?, updated_at = datetime('now') WHERE id = ?`,
    [JSON.stringify(newMeta), siteId]
  );
  return c.json({ success: true });
});

// Generate / rotate Orbit API key for embed (same pattern as Sense/Pulse project keys)
physiq.post('/physiq/sites/:siteId/generate-agent-key', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');
  const siteRes = await query(
    `SELECT ss.metadata_json
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [siteId, user.id]
  );
  const site = (siteRes.rows as any[])[0];
  if (!site) return c.json({ error: 'Site not found' }, 404);
  const meta = (() => {
    try {
      return JSON.parse(site.metadata_json || '{}');
    } catch {
      return {};
    }
  })() as Record<string, unknown>;
  const agentId = typeof meta.orbit_agent_id === 'string' ? meta.orbit_agent_id : '';
  if (!agentId) return c.json({ error: 'No Orbit agent configured. Enable the Ask button first.' }, 400);

  const agentCheck = await query(`SELECT id FROM orbit_agents WHERE id = ? AND user_id = ?`, [agentId, user.id]);
  if (!(agentCheck.rows as any[]).length) return c.json({ error: 'Agent not found' }, 404);

  const { rawKey, keyId } = await issueOrbitAgentApiKeyForSite(siteId, agentId, meta);
  const newMeta = { ...meta, orbit_api_key: rawKey, orbit_api_key_id: keyId };
  await query(`UPDATE sense_sites SET metadata_json = ?, updated_at = datetime('now') WHERE id = ?`, [
    JSON.stringify(newMeta),
    siteId,
  ]);

  return c.json({ api_key: rawKey, key_id: keyId });
});

// One-click enable: bind/create Orbit agent and enable Ask Agent for this PhysIQ site
physiq.post('/physiq/sites/:siteId/enable-ask-agent', async (c) => {
  const user = c.get('user') as { id: string };
  const siteId = c.req.param('siteId');

  const siteRes = await query(
    `SELECT ss.id, ss.name, ss.metadata_json, sp.name as project_name
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [siteId, user.id]
  );
  const site = (siteRes.rows as any[])[0];
  if (!site) return c.json({ error: 'Site not found' }, 404);

  const meta = (() => { try { return JSON.parse(site.metadata_json || '{}'); } catch { return {}; } })() as Record<string, unknown>;
  let agentId = typeof meta.orbit_agent_id === 'string' ? meta.orbit_agent_id : '';

  if (agentId) {
    const check = await query(
      `SELECT id FROM orbit_agents WHERE id = ? AND user_id = ? AND status = 'active' LIMIT 1`,
      [agentId, user.id]
    );
    if (!(check.rows as any[]).length) agentId = '';
  }

  if (!agentId) {
    const newId = randomUUID();
    const siteName = String(site.name || 'PhysIQ Site');
    const projectName = String(site.project_name || 'Sense Project');
    const instructions = `You are an AI operations assistant for PhysIQ site "${siteName}" in project "${projectName}".
Answer with concise, factual guidance.
Prioritize: anomalies, health trends, and risky assets.
If data is missing, state what is missing and suggest next checks.`;
    await query(
      `INSERT INTO orbit_agents (id, user_id, name, description, instructions, status, source_ids, tools)
       VALUES (?, ?, ?, ?, ?, 'active', '[]', '[]')`,
      [
        newId,
        user.id,
        `PhysIQ • ${siteName}`,
        `Auto-created agent for PhysIQ site ${siteName}`,
        instructions,
      ]
    );
    agentId = newId;
  }

  const { rawKey, keyId } = await issueOrbitAgentApiKeyForSite(siteId, agentId, meta);
  const updatedMeta = {
    ...meta,
    orbit_agent_id: agentId,
    ask_button_enabled: true,
    ask_button_label: 'Ask AI',
    orbit_api_key: rawKey,
    orbit_api_key_id: keyId,
  };
  await query(
    `UPDATE sense_sites SET metadata_json = ?, updated_at = datetime('now') WHERE id = ?`,
    [JSON.stringify(updatedMeta), siteId]
  );

  return c.json({
    success: true,
    orbit_agent_id: agentId,
    ask_button_enabled: true,
    ask_button_label: 'Ask AI',
    api_key: rawKey,
    key_id: keyId,
  });
});

// Asset detail with tags and latest reading per tag
physiq.get('/physiq/assets/:assetId', async (c) => {
  const user = c.get('user') as { id: string };
  const assetId = c.req.param('assetId');

  const assetRes = await query(
    `SELECT sa.id, sa.site_id, sa.line_id, sa.external_id, sa.name, sa.asset_type, sa.criticality, sa.manufacturer, sa.model,
            sa.design_throughput, sa.design_throughput_unit
       FROM sense_assets sa
       JOIN sense_sites ss ON ss.id = sa.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sa.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [assetId, user.id]
  );
  const asset = (assetRes.rows as any[])[0];
  if (!asset) return c.json({ error: 'Asset not found' }, 404);

  const tagsRes = await query(
    `SELECT id, tag_key, display_name, unit, data_type, metadata_json, detection_rules_json
       FROM sense_asset_tags
      WHERE asset_id = ?
      ORDER BY created_at DESC`,
    [assetId]
  );
  const tags = tagsRes.rows as any[];

  const latestReadings: Array<{
    tag_id: string;
    ts: string | null;
    value: number | null;
  }> = [];
  for (const t of tags) {
    const r = await query(
      `SELECT ts, value
         FROM sense_asset_readings
        WHERE asset_id = ? AND tag_id = ?
        ORDER BY ts DESC
        LIMIT 1`,
      [assetId, t.id]
    );
    const row = (r.rows as any[])[0];
    latestReadings.push({
      tag_id: t.id as string,
      ts: (row?.ts as string) ?? null,
      value: row?.value != null ? Number(row.value) : null,
    });
  }

  const readingsCount = await query(
    `SELECT COUNT(*) as n
       FROM sense_asset_readings
      WHERE asset_id = ?`,
    [assetId]
  );
  const anomaliesRes = await query(
    `SELECT id, ts_start, ts_end, severity, score, anomaly_type, details_json, status
       FROM sense_asset_anomalies
      WHERE asset_id = ?
      ORDER BY ts_start DESC
      LIMIT 25`,
    [assetId]
  );
  const latestPredRes = await query(
    `SELECT ts, model_name, health_score, failure_risk_bucket
       FROM sense_asset_predictions
      WHERE asset_id = ?
      ORDER BY ts DESC
      LIMIT 1`,
    [assetId]
  );
  const latestPred = (latestPredRes.rows as any[])[0];

  const recentPredsRes = await query(
    `SELECT ts, model_name, health_score, failure_risk_bucket, features_json, explanation_json
       FROM sense_asset_predictions
      WHERE asset_id = ?
      ORDER BY ts DESC
      LIMIT 80`,
    [assetId]
  );
  const byModel = new Map<string, { ts: string; model_name: string; health_score: number | null; failure_risk_bucket: string | null; features_json?: unknown; explanation_json?: unknown }>();
  for (const row of recentPredsRes.rows as any[]) {
    const mn = String(row.model_name || '');
    if (!mn || byModel.has(mn)) continue;
    let features: unknown;
    let explanation: unknown;
    try {
      features = row.features_json ? JSON.parse(String(row.features_json)) : undefined;
    } catch {
      features = undefined;
    }
    try {
      explanation = row.explanation_json ? JSON.parse(String(row.explanation_json)) : undefined;
    } catch {
      explanation = undefined;
    }
    byModel.set(mn, {
      ts: String(row.ts),
      model_name: mn,
      health_score: row.health_score != null ? Number(row.health_score) : null,
      failure_risk_bucket: row.failure_risk_bucket ? String(row.failure_risk_bucket) : null,
      features_json: features,
      explanation_json: explanation,
    });
  }
  const predictions_by_model = Array.from(byModel.values()).sort((a, b) => a.model_name.localeCompare(b.model_name));

  return c.json({
    asset: {
      id: asset.id as string,
      site_id: asset.site_id as string,
      line_id: (asset.line_id as string) ?? null,
      external_id: (asset.external_id as string) ?? null,
      name: asset.name as string,
      asset_type: (asset.asset_type as string) ?? null,
      criticality: (asset.criticality as string) ?? null,
      manufacturer: (asset.manufacturer as string) ?? null,
      model: (asset.model as string) ?? null,
      design_throughput: asset.design_throughput != null ? Number(asset.design_throughput) : null,
      design_throughput_unit: (asset.design_throughput_unit as string) ?? null,
    },
    stats: {
      tags: tags.length,
      readings: Number((readingsCount.rows as any[])[0]?.n ?? 0),
      open_anomalies: (anomaliesRes.rows as any[]).filter((r: any) => r.status === 'open').length,
    },
    latest_prediction: latestPred
      ? {
          ts: String(latestPred.ts),
          model_name: String(latestPred.model_name),
          health_score: latestPred.health_score != null ? Number(latestPred.health_score) : null,
          failure_risk_bucket: latestPred.failure_risk_bucket ? String(latestPred.failure_risk_bucket) : null,
        }
      : null,
    /** Latest row per `model_name` (heuristic vs feature-aggregate, etc.) */
    predictions_by_model,
    tags: tags.map((t) => ({
      id: t.id as string,
      tag_key: t.tag_key as string,
      display_name: (t.display_name as string) ?? null,
      unit: (t.unit as string) ?? null,
      data_type: (t.data_type as string) ?? null,
      metadata_json: (t.metadata_json as string) ?? '{}',
      detection_rules_json: (t as { detection_rules_json?: string | null }).detection_rules_json ?? null,
      physiq_meta: extractPhysiqTagFacet((t.metadata_json as string) ?? null),
      latest: latestReadings.find((lr) => lr.tag_id === t.id) ?? { tag_id: t.id, ts: null, value: null },
    })),
    anomalies: (anomaliesRes.rows as any[]).map((a) => ({
      id: a.id as string,
      ts_start: a.ts_start as string,
      ts_end: (a.ts_end as string) ?? null,
      severity: a.severity as string,
      score: a.score != null ? Number(a.score) : null,
      anomaly_type: (a.anomaly_type as string) ?? null,
      details_json: a.details_json ? String(a.details_json) : '{}',
      status: a.status as string,
    })),
  });
});

/** Phase 8 — utilisation buckets + current derived state */
physiq.get('/physiq/assets/:assetId/utilization', async (c) => {
  const user = c.get('user') as { id: string };
  const assetId = c.req.param('assetId');
  const rangeHours = Math.max(1, Math.min(168, Number(c.req.query('range_hours') || 24)));

  const assetRes = await query(
    `SELECT sa.id, sa.site_id
       FROM sense_assets sa
       JOIN sense_sites ss ON ss.id = sa.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sa.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [assetId, user.id]
  );
  const row = (assetRes.rows as any[])[0] as { id: string; site_id: string } | undefined;
  if (!row) return c.json({ error: 'Asset not found' }, 404);

  const nowIso = new Date().toISOString();
  const { state, changed } = await syncAssetStateIfChanged(assetId, row.site_id, nowIso);
  if (changed) {
    publishPhysiqSite(row.site_id, {
      type: 'state_changed',
      site_id: row.site_id,
      asset_id: assetId,
      state,
    });
  }
  const buckets = await computeUtilizationBuckets(assetId, rangeHours);
  await persistUtilizationBuckets(assetId, buckets);

  return c.json({
    asset_id: assetId,
    range_hours: rangeHours,
    current_state: state,
    buckets,
  });
});

/** Phase 8 — OEE-style roll-up (A×P×Q when inputs exist) */
physiq.get('/physiq/assets/:assetId/oee', async (c) => {
  const user = c.get('user') as { id: string };
  const assetId = c.req.param('assetId');
  const rangeDays = Math.max(1, Math.min(30, Number(c.req.query('range_days') || 7)));

  const assetRes = await query(
    `SELECT sa.id
       FROM sense_assets sa
       JOIN sense_sites ss ON ss.id = sa.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sa.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [assetId, user.id]
  );
  if (!(assetRes.rows as any[]).length) return c.json({ error: 'Asset not found' }, 404);

  const oee = await computeOeeForAsset(assetId, rangeDays);
  return c.json({ asset_id: assetId, ...oee });
});

// Recent readings series for asset tags (for mini charts)
physiq.get('/physiq/assets/:assetId/readings', async (c) => {
  const user = c.get('user') as { id: string };
  const assetId = c.req.param('assetId');
  const limit = Math.max(10, Math.min(200, Number(c.req.query('limit') || 40)));

  const assetRes = await query(
    `SELECT sa.id
       FROM sense_assets sa
       JOIN sense_sites ss ON ss.id = sa.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sa.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [assetId, user.id]
  );
  if (!(assetRes.rows as any[]).length) return c.json({ error: 'Asset not found' }, 404);

  const tagsRes = await query(
    `SELECT id, tag_key, display_name, unit
       FROM sense_asset_tags
      WHERE asset_id = ?
      ORDER BY created_at DESC`,
    [assetId]
  );
  const tags = tagsRes.rows as any[];

  const series: Array<{
    tag_id: string;
    tag_key: string;
    display_name: string | null;
    unit: string | null;
    points: Array<{ ts: string; value: number | null }>;
  }> = [];

  for (const t of tags) {
    const rowsRes = await query(
      `SELECT ts, value
         FROM sense_asset_readings
        WHERE asset_id = ? AND tag_id = ?
        ORDER BY ts DESC
        LIMIT ?`,
      [assetId, t.id, limit]
    );
    const points = (rowsRes.rows as any[])
      .map((r) => ({ ts: String(r.ts), value: r.value != null ? Number(r.value) : null }))
      .reverse();
    series.push({
      tag_id: String(t.id),
      tag_key: String(t.tag_key),
      display_name: t.display_name ? String(t.display_name) : null,
      unit: t.unit ? String(t.unit) : null,
      points,
    });
  }

  return c.json({ series });
});

// Update tag metadata (Phase 4.5 — connector keys: modality, edge_tier, uplink_policy, source_bridge)
physiq.patch('/physiq/assets/:assetId/tags/:tagId', async (c) => {
  const user = c.get('user') as { id: string };
  const assetId = c.req.param('assetId');
  const tagId = c.req.param('tagId');
  const body = await c.req.json().catch(() => ({})) as {
    metadata_patch?: Record<string, unknown>;
    detection_rules_json?: unknown;
  };

  const assetRes = await query(
    `SELECT sa.id
       FROM sense_assets sa
       JOIN sense_sites ss ON ss.id = sa.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sa.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [assetId, user.id]
  );
  if (!(assetRes.rows as any[]).length) return c.json({ error: 'Asset not found' }, 404);

  const tagRes = await query(
    `SELECT id, metadata_json, detection_rules_json FROM sense_asset_tags WHERE id = ? AND asset_id = ? LIMIT 1`,
    [tagId, assetId]
  );
  const tag = (tagRes.rows as any[])[0];
  if (!tag) return c.json({ error: 'Tag not found' }, 404);
  if (
    (!body.metadata_patch || typeof body.metadata_patch !== 'object') &&
    body.detection_rules_json === undefined
  ) {
    return c.json({ error: 'metadata_patch and/or detection_rules_json is required' }, 400);
  }

  let merged = String(tag.metadata_json || '{}');
  if (body.metadata_patch && typeof body.metadata_patch === 'object') {
    merged = mergeTagMetadata(merged, body.metadata_patch);
  }

  let detStr: string | null = (tag as { detection_rules_json?: string | null }).detection_rules_json ?? null;
  if (body.detection_rules_json !== undefined) {
    detStr = JSON.stringify(body.detection_rules_json);
  }

  await query(
    `UPDATE sense_asset_tags SET metadata_json = ?, detection_rules_json = ?, updated_at = datetime('now') WHERE id = ?`,
    [merged, detStr, tagId]
  );
  return c.json({
    success: true,
    metadata_json: JSON.parse(merged) as Record<string, unknown>,
    physiq_meta: extractPhysiqTagFacet(merged),
    detection_rules_json: detStr ? (JSON.parse(detStr) as unknown) : null,
  });
});

// Timeline: PhysIQ events + linked Gruveon workflow runs (Phase 3)
physiq.get('/physiq/assets/:assetId/timeline', async (c) => {
  const user = c.get('user') as { id: string };
  const assetId = c.req.param('assetId');
  const lim = Math.max(1, Math.min(100, Number(c.req.query('limit') || 30)));

  const assetRes = await query(
    `SELECT sa.id
       FROM sense_assets sa
       JOIN sense_sites ss ON ss.id = sa.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sa.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [assetId, user.id]
  );
  if (!(assetRes.rows as any[]).length) return c.json({ error: 'Asset not found' }, 404);

  const rows = await query(
    `SELECT id, entry_type, title, detail_json, created_at
       FROM physiq_timeline_entries
      WHERE user_id = ? AND asset_id = ?
      ORDER BY datetime(created_at) DESC
      LIMIT ?`,
    [user.id, assetId, lim]
  );

  return c.json({
    entries: (rows.rows as any[]).map((r) => ({
      id: r.id as string,
      entry_type: r.entry_type as string,
      title: r.title as string,
      detail: (() => {
        try {
          return JSON.parse(String(r.detail_json || '{}'));
        } catch {
          return {};
        }
      })(),
      created_at: r.created_at as string,
    })),
  });
});

// Run simple anomaly detection on latest readings for an asset.
// Rule: if latest value is outside mean ± 2*stddev of recent history (same tag), create/update open anomaly.
physiq.post('/physiq/assets/:assetId/detect-anomalies', async (c) => {
  const user = c.get('user') as { id: string };
  const assetId = c.req.param('assetId');

  const assetRes = await query(
    `SELECT sa.id, sa.site_id
       FROM sense_assets sa
       JOIN sense_sites ss ON ss.id = sa.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sa.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [assetId, user.id]
  );
  const asset = (assetRes.rows as any[])[0];
  if (!asset) return c.json({ error: 'Asset not found' }, 404);

  const result = await detectAssetAnomalies(assetId);
  return c.json({ ok: true, ...result });
});

physiq.post('/physiq/assets/:assetId/score-health', async (c) => {
  const user = c.get('user') as { id: string };
  const assetId = c.req.param('assetId');
  const assetRes = await query(
    `SELECT sa.id
       FROM sense_assets sa
       JOIN sense_sites ss ON ss.id = sa.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sa.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [assetId, user.id]
  );
  if (!(assetRes.rows as any[]).length) return c.json({ error: 'Asset not found' }, 404);

  const score = await computeAssetHealthScore(assetId);
  return c.json({ ok: true, ...score });
});

// Demo helper (dev/local use): seeds a realistic outlier dataset and runs detection
physiq.post('/physiq/demo/seed-anomaly', async (c) => {
  const user = c.get('user') as { id: string };
  try {
    const body = (await c.req.json().catch(() => ({}))) as { project_id?: string };
    const seeded = await seedAnomalyDemoForUser(user.id, body.project_id ?? null);
    return c.json({ ok: true, ...seeded });
  } catch (e) {
    return c.json({ error: (e as Error).message }, 400);
  }
});

physiq.post('/physiq/demo/seed-logistics', async (c) => {
  const user = c.get('user') as { id: string };
  try {
    const body = (await c.req.json().catch(() => ({}))) as { project_id?: string };
    const seeded = await seedSecondIndustryDemoForUser(user.id, 'logistics', body.project_id ?? null);
    return c.json({ ok: true, ...seeded });
  } catch (e) {
    return c.json({ error: (e as Error).message }, 400);
  }
});

physiq.post('/physiq/demo/seed-buildings', async (c) => {
  const user = c.get('user') as { id: string };
  try {
    const body = (await c.req.json().catch(() => ({}))) as { project_id?: string };
    const seeded = await seedSecondIndustryDemoForUser(user.id, 'buildings', body.project_id ?? null);
    return c.json({ ok: true, ...seeded });
  } catch (e) {
    return c.json({ error: (e as Error).message }, 400);
  }
});

/** Scenario 1 — Factory AI co-pilot (`06-SCENARIOS.md`): Gruve Keka Plant, two lines, stressed vs healthy assets. */
physiq.post('/physiq/demo/seed-scenario-1-factory', async (c) => {
  const user = c.get('user') as { id: string };
  try {
    const body = (await c.req.json().catch(() => ({}))) as { project_id?: string };
    const seeded = await seedFactoryCopilotScenarioForUser(user.id, body.project_id ?? null);
    return c.json({ ok: true, ...seeded });
  } catch (e) {
    return c.json({ error: (e as Error).message }, 400);
  }
});

// ---------------------------------------------------------------------------
// PhysIQ Agent (Phase 2 starter)
// Deterministic, grounded answers over PhysIQ metrics.
// ---------------------------------------------------------------------------
physiq.post('/physiq/agent/chat', async (c) => {
  const user = c.get('user') as { id: string };
  const body = await c.req.json().catch(() => null) as {
    question?: string;
    site_id?: string;
    /** When true and a site API key exists, call the same public embed endpoint as external widgets (parity test). */
    use_embed_api_path?: boolean;
  } | null;
  const question = (body?.question || '').trim();
  if (!question) return c.json({ error: 'question is required' }, 400);

  // If site-scoped and Orbit agent is configured/enabled for the site, use that agent first.
  if (body?.site_id) {
    const settingsRes = await query(
      `SELECT ss.metadata_json
         FROM sense_sites ss
         JOIN sense_projects sp ON sp.id = ss.project_id
        WHERE ss.id = ? AND sp.user_id = ?
        LIMIT 1`,
      [body.site_id, user.id]
    );
    const row = (settingsRes.rows as any[])[0];
    if (row?.metadata_json) {
      const meta = (() => {
        try {
          return JSON.parse(String(row.metadata_json || '{}'));
        } catch {
          return {};
        }
      })() as Record<string, unknown>;
      const orbitAgentId = typeof meta.orbit_agent_id === 'string' ? meta.orbit_agent_id : '';
      const askEnabled = meta.ask_button_enabled !== false;
      const embedKey = typeof meta.orbit_api_key === 'string' ? meta.orbit_api_key.trim() : '';

      // Optional: same HTTP path as Orbit embed (`/api/public/orbit/chat` + X-Api-Key)
      if (body.use_embed_api_path && embedKey && orbitAgentId && askEnabled) {
        const base = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001').replace(
          /\/$/,
          ''
        );
        try {
          const pubRes = await fetch(`${base}/api/public/orbit/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Api-Key': embedKey },
            body: JSON.stringify({ message: question, history: [] }),
          });
          const pubData = (await pubRes.json().catch(() => ({}))) as {
            answer?: string;
            steps?: unknown[];
            sources?: string[];
            error?: string;
          };
          if (pubRes.ok && typeof pubData.answer === 'string') {
            return c.json({
              answer: pubData.answer,
              queryType: 'orbit_embed_api',
              sqlResult: [],
              steps: pubData.steps ?? [],
              sources: pubData.sources ?? [],
              orbit_agent_id: orbitAgentId,
            });
          }
        } catch {
          /* fall through to internal run */
        }
      }

      if (orbitAgentId && askEnabled) {
        const agentRes = await query(
          `SELECT * FROM orbit_agents WHERE id = ? AND user_id = ? AND status = 'active' LIMIT 1`,
          [orbitAgentId, user.id]
        );
        const agent = (agentRes.rows as any[])[0];
        if (agent) {
          const result = await runOrbitAgent(agent as Record<string, unknown>, user.id, {
            message: question,
            history: [],
          });
          if ('answer' in result) {
            return c.json({
              answer: result.answer,
              queryType: 'orbit_agent',
              sqlResult: [],
              steps: result.steps ?? [],
              sources: result.sources ?? [],
              orbit_agent_id: orbitAgentId,
            });
          }
          // If Orbit agent fails, continue with deterministic fallback so user always gets an answer.
        }
      }
    }
  }

  const det = await tryAnswerPhysiqDeterministic(user.id, question, body?.site_id);
  return c.json({
    answer: det.answer,
    queryType: det.queryType,
    sqlResult: det.sqlResult ?? [],
  });
});

// ---------------------------------------------------------------------------
// Batch ingestion endpoints (Phase 1 demo helpers)
// ---------------------------------------------------------------------------

physiq.post('/physiq/sites/batch', async (c) => {
  const user = c.get('user') as { id: string };
  const body = await c.req.json().catch(() => null) as {
    project_id: string;
    sites: Array<{ id?: string; name: string; industry?: string; time_zone?: string; location?: string; metadata_json?: unknown }>;
  } | null;
  if (!body?.project_id || !Array.isArray(body.sites)) {
    return c.json({ error: 'project_id and sites[] are required' }, 400);
  }
  const proj = await query(
    `SELECT id FROM sense_projects WHERE id = ? AND user_id = ? LIMIT 1`,
    [body.project_id, user.id]
  );
  if (!(proj.rows as any[]).length) {
    return c.json({ error: 'Project not found' }, 404);
  }

  for (const s of body.sites) {
    if (!s?.name?.trim()) continue;
    const id = s.id || randomUUID();
    await query(
      `INSERT INTO sense_sites (id, project_id, name, industry, time_zone, location, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         industry = excluded.industry,
         time_zone = excluded.time_zone,
         location = excluded.location,
         metadata_json = excluded.metadata_json,
         updated_at = datetime('now')`,
      [
        id,
        body.project_id,
        s.name,
        s.industry ?? null,
        s.time_zone ?? null,
        s.location ?? null,
        JSON.stringify(s.metadata_json ?? {}),
      ]
    );
  }

  return c.json({ ok: true });
});

physiq.post('/physiq/assets/batch', async (c) => {
  const user = c.get('user') as { id: string };
  const body = await c.req.json().catch(() => null) as {
    site_id: string;
    assets: Array<{
      id?: string;
      line_id?: string | null;
      external_id?: string | null;
      name: string;
      asset_type?: string | null;
      criticality?: string | null;
      manufacturer?: string | null;
      model?: string | null;
      metadata_json?: unknown;
    }>;
  } | null;
  if (!body?.site_id || !Array.isArray(body.assets)) {
    return c.json({ error: 'site_id and assets[] are required' }, 400);
  }
  const site = await query(
    `SELECT ss.id, sp.user_id
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ? LIMIT 1`,
    [body.site_id, user.id]
  );
  if (!(site.rows as any[]).length) {
    return c.json({ error: 'Site not found' }, 404);
  }

  for (const a of body.assets) {
    if (!a?.name?.trim()) continue;
    const id = a.id || randomUUID();
    await query(
      `INSERT INTO sense_assets (id, site_id, line_id, external_id, name, asset_type, criticality, manufacturer, model, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         line_id = excluded.line_id,
         external_id = excluded.external_id,
         name = excluded.name,
         asset_type = excluded.asset_type,
         criticality = excluded.criticality,
         manufacturer = excluded.manufacturer,
         model = excluded.model,
         metadata_json = excluded.metadata_json,
         updated_at = datetime('now')`,
      [
        id,
        body.site_id,
        a.line_id ?? null,
        a.external_id ?? null,
        a.name,
        a.asset_type ?? null,
        a.criticality ?? null,
        a.manufacturer ?? null,
        a.model ?? null,
        JSON.stringify(a.metadata_json ?? {}),
      ]
    );
  }

  return c.json({ ok: true });
});

physiq.post('/physiq/readings/batch', async (c) => {
  const user = c.get('user') as { id: string };
  const body = await c.req.json().catch(() => null) as {
    site_id: string;
    readings: PhysiqReadingRow[];
  } | null;
  if (!body?.site_id || !Array.isArray(body.readings)) {
    return c.json({ error: 'site_id and readings[] are required' }, 400);
  }

  const result = await applyPhysiqReadingsBatch(body.site_id, user.id, body.readings, {});
  if (!result.ok) {
    return c.json({ error: result.error }, { status: result.status as 400 | 401 | 403 | 404 | 500 });
  }
  const nowIso = new Date().toISOString();
  for (const aid of result.affected_asset_ids) {
    const { state, changed } = await syncAssetStateIfChanged(aid, body.site_id, nowIso);
    if (changed) {
      publishPhysiqSite(body.site_id, {
        type: 'state_changed',
        site_id: body.site_id,
        asset_id: aid,
        state,
      });
    }
  }
  return c.json({ ok: true, written: result.written, affected_asset_ids: result.affected_asset_ids });
});

/** MQTT / edge gateway normalizer — same rows as readings/batch, plus defaults from 11-CONNECTOR-METADATA.md */
physiq.post('/physiq/bridge/mqtt', async (c) => {
  const user = c.get('user') as { id: string };
  const body = await c.req.json().catch(() => null) as {
    site_id: string;
    messages?: PhysiqReadingRow[];
    readings?: PhysiqReadingRow[];
  } | null;
  const rows = body?.messages ?? body?.readings ?? [];
  if (!body?.site_id || !Array.isArray(rows)) {
    return c.json({ error: 'site_id and messages[] or readings[] are required' }, 400);
  }

  const result = await applyPhysiqReadingsBatch(body.site_id, user.id, rows, PHYSIQ_BRIDGE_MQTT);
  if (!result.ok) {
    return c.json({ error: result.error }, { status: result.status as 400 | 401 | 403 | 404 | 500 });
  }
  const nowIso = new Date().toISOString();
  for (const aid of result.affected_asset_ids) {
    const { state, changed } = await syncAssetStateIfChanged(aid, body.site_id, nowIso);
    if (changed) {
      publishPhysiqSite(body.site_id, { type: 'state_changed', site_id: body.site_id, asset_id: aid, state });
    }
  }
  return c.json({ ok: true, written: result.written, bridge: 'mqtt', affected_asset_ids: result.affected_asset_ids });
});

physiq.post('/physiq/bridge/opcua', async (c) => {
  const user = c.get('user') as { id: string };
  const body = await c.req.json().catch(() => null) as {
    site_id: string;
    messages?: PhysiqReadingRow[];
    readings?: PhysiqReadingRow[];
  } | null;
  const rows = body?.messages ?? body?.readings ?? [];
  if (!body?.site_id || !Array.isArray(rows)) {
    return c.json({ error: 'site_id and messages[] or readings[] are required' }, 400);
  }

  const result = await applyPhysiqReadingsBatch(body.site_id, user.id, rows, PHYSIQ_BRIDGE_OPCUA);
  if (!result.ok) {
    return c.json({ error: result.error }, { status: result.status as 400 | 401 | 403 | 404 | 500 });
  }
  const nowIso = new Date().toISOString();
  for (const aid of result.affected_asset_ids) {
    const { state, changed } = await syncAssetStateIfChanged(aid, body.site_id, nowIso);
    if (changed) {
      publishPhysiqSite(body.site_id, { type: 'state_changed', site_id: body.site_id, asset_id: aid, state });
    }
  }
  return c.json({ ok: true, written: result.written, bridge: 'opcua', affected_asset_ids: result.affected_asset_ids });
});

export default physiq;

