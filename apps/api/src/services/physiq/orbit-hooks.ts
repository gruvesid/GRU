/**
 * PhysIQ → platform events, Gruveon workflow triggers, and timeline entries (Phase 3).
 */
import { randomUUID } from 'crypto';
import { query } from '../database';
import { emit, EventTypes } from '../events';
import { executeWorkflow, parseWorkflowDefinition, validateWorkflowDefinition } from '../workflow-executor';
import type { WorkflowDefinition } from '../workflow-nodes/types';

const RISK_RANK: Record<string, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export async function getAssetPhysiqContext(assetId: string): Promise<{
  userId: string;
  siteId: string;
  assetName: string;
  siteName: string;
  siteMetadata: Record<string, unknown>;
} | null> {
  const r = await query(
    `SELECT sp.user_id, ss.id as site_id, ss.metadata_json, ss.name as site_name, sa.name as asset_name
       FROM sense_assets sa
       JOIN sense_sites ss ON ss.id = sa.site_id
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sa.id = ?
      LIMIT 1`,
    [assetId]
  );
  const row = (r.rows as any[])[0];
  if (!row) return null;
  const meta = (() => {
    try {
      return JSON.parse(row.metadata_json || '{}');
    } catch {
      return {};
    }
  })() as Record<string, unknown>;
  return {
    userId: row.user_id as string,
    siteId: row.site_id as string,
    assetName: String(row.asset_name || ''),
    siteName: String(row.site_name || ''),
    siteMetadata: meta,
  };
}

async function runGruveonWorkflows(
  userId: string,
  idsCsv: string | undefined,
  input: Record<string, unknown>
): Promise<Array<{ workflowId: string; runId: string; status: string }>> {
  const out: Array<{ workflowId: string; runId: string; status: string }> = [];
  if (!idsCsv?.trim()) return out;
  const ids = idsCsv.split(',').map((s) => s.trim()).filter(Boolean);
  for (const wfId of ids) {
    const wfRes = await query(`SELECT * FROM gruveon_workflows WHERE id = ? AND user_id = ? AND is_active = 1`, [
      wfId,
      userId,
    ]);
    const row = (wfRes.rows as any[])[0];
    if (!row) continue;
    let def: WorkflowDefinition;
    try {
      def = parseWorkflowDefinition(row.id, row.name, JSON.parse(row.definition || '{}'));
    } catch {
      continue;
    }
    const validation = validateWorkflowDefinition(def);
    if (!validation.valid) continue;
    try {
      const run = await executeWorkflow(def, { ...input, trigger_source: 'physiq' }, userId);
      out.push({ workflowId: wfId, runId: run.id, status: run.status });
    } catch {
      /* non-fatal */
    }
  }
  return out;
}

export async function appendPhysiqTimeline(params: {
  userId: string;
  siteId: string;
  assetId: string | null;
  entryType: string;
  title: string;
  detailJson: Record<string, unknown>;
}): Promise<string> {
  const id = randomUUID();
  await query(
    `INSERT INTO physiq_timeline_entries (id, user_id, site_id, asset_id, entry_type, title, detail_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    [
      id,
      params.userId,
      params.siteId,
      params.assetId,
      params.entryType,
      params.title,
      JSON.stringify(params.detailJson),
    ]
  );
  return id;
}

export async function onPhysiqAnomalyCreated(params: {
  assetId: string;
  anomalyId: string;
  severity: string;
  score: number;
  details: Record<string, unknown>;
}): Promise<void> {
  const ctx = await getAssetPhysiqContext(params.assetId);
  if (!ctx) return;

  const meta = ctx.siteMetadata;
  const wfCsv =
    (typeof meta.orbit_workflow_ids_on_anomaly === 'string' && meta.orbit_workflow_ids_on_anomaly) ||
    (typeof meta.orbit_workflow_ids_physiq === 'string' && meta.orbit_workflow_ids_physiq) ||
    '';

  emit({
    type: EventTypes.PHYSIQ_ASSET_ANOMALY_DETECTED,
    source_app: 'physiq',
    org_id: '',
    user_id: ctx.userId,
    payload: {
      siteId: ctx.siteId,
      siteName: ctx.siteName,
      assetId: params.assetId,
      assetName: ctx.assetName,
      anomalyId: params.anomalyId,
      severity: params.severity,
      score: params.score,
      details: params.details,
    },
  }).catch(() => {});

  const runs = await runGruveonWorkflows(ctx.userId, wfCsv, {
    physiq_event: 'physiq.asset_anomaly_detected',
    siteId: ctx.siteId,
    siteName: ctx.siteName,
    assetId: params.assetId,
    assetName: ctx.assetName,
    anomalyId: params.anomalyId,
    severity: params.severity,
    score: params.score,
  });

  await appendPhysiqTimeline({
    userId: ctx.userId,
    siteId: ctx.siteId,
    assetId: params.assetId,
    entryType: 'physiq.asset_anomaly_detected',
    title: `Anomaly detected on ${ctx.assetName}`,
    detailJson: {
      anomaly_id: params.anomalyId,
      severity: params.severity,
      workflow_runs: runs,
    },
  });
}

export async function onPhysiqHealthChanged(params: {
  assetId: string;
  healthScore: number;
  riskBucket: string;
  previousHealth: number | null;
  previousRisk: string | null;
}): Promise<void> {
  const ctx = await getAssetPhysiqContext(params.assetId);
  if (!ctx) return;

  const prevR = params.previousRisk ? RISK_RANK[params.previousRisk] ?? 0 : 0;
  const newR = RISK_RANK[params.riskBucket] ?? 0;
  const scoreDrop =
    params.previousHealth != null ? params.previousHealth - params.healthScore : 0;
  const degraded = params.previousHealth != null && (newR > prevR || scoreDrop >= 10);

  if (!degraded) return;

  const meta = ctx.siteMetadata;
  const wfCsv =
    (typeof meta.orbit_workflow_ids_on_health_degraded === 'string' && meta.orbit_workflow_ids_on_health_degraded) ||
    (typeof meta.orbit_workflow_ids_physiq === 'string' && meta.orbit_workflow_ids_physiq) ||
    '';

  emit({
    type: EventTypes.PHYSIQ_ASSET_HEALTH_DEGRADED,
    source_app: 'physiq',
    org_id: '',
    user_id: ctx.userId,
    payload: {
      siteId: ctx.siteId,
      siteName: ctx.siteName,
      assetId: params.assetId,
      assetName: ctx.assetName,
      healthScore: params.healthScore,
      riskBucket: params.riskBucket,
      previousHealth: params.previousHealth,
      previousRisk: params.previousRisk,
    },
  }).catch(() => {});

  const runs = await runGruveonWorkflows(ctx.userId, wfCsv, {
    physiq_event: 'physiq.asset_health_degraded',
    siteId: ctx.siteId,
    siteName: ctx.siteName,
    assetId: params.assetId,
    assetName: ctx.assetName,
    healthScore: params.healthScore,
    riskBucket: params.riskBucket,
    previousHealth: params.previousHealth,
    previousRisk: params.previousRisk,
  });

  await appendPhysiqTimeline({
    userId: ctx.userId,
    siteId: ctx.siteId,
    assetId: params.assetId,
    entryType: 'physiq.asset_health_degraded',
    title: `Health degraded on ${ctx.assetName}`,
    detailJson: {
      health_score: params.healthScore,
      risk_bucket: params.riskBucket,
      previous_health: params.previousHealth,
      previous_risk: params.previousRisk,
      workflow_runs: runs,
    },
  });
}
