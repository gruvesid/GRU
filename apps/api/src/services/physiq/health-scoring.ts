/**
 * PhysIQ health / risk scoring: heuristic baseline + feature-aggregate model (no external training step).
 */

import { query } from '../database';

export const MODEL_HEURISTIC = 'heuristic_v1';
export const MODEL_FEATURE_AGGREGATE = 'feature_aggregate_v1';
export const FEATURE_AGGREGATE_VERSION = '1.0.0';

async function openAnomalyPenalty(assetId: string): Promise<{ penalty: number; count: number }> {
  const openAnomsRes = await query(
    `SELECT severity, score
       FROM sense_asset_anomalies
      WHERE asset_id = ? AND status = 'open'`,
    [assetId]
  );
  const openAnoms = openAnomsRes.rows as Array<{ severity: string; score: number | null }>;
  let penalty = 0;
  for (const a of openAnoms) {
    const sev = String(a.severity || 'medium').toLowerCase();
    const sevPenalty = sev === 'critical' ? 25 : sev === 'high' ? 15 : sev === 'medium' ? 8 : 4;
    const zPenalty = a.score != null ? Math.min(10, Number(a.score) / 2) : 0;
    penalty += sevPenalty + zPenalty;
  }
  return { penalty, count: openAnoms.length };
}

/** Deterministic heuristic: anomaly burden + per-tag variability (coefficient of variation). */
export async function computeHeuristicHealth(assetId: string): Promise<{
  health_score: number;
  risk_bucket: string;
  features_json: Record<string, unknown>;
  explanation_json: Record<string, unknown>;
}> {
  const { penalty: anomalyPenalty, count: anomalyCount } = await openAnomalyPenalty(assetId);

  const tagsRes = await query(`SELECT id FROM sense_asset_tags WHERE asset_id = ?`, [assetId]);
  const tags = tagsRes.rows as Array<{ id: string }>;
  let variabilityPenalty = 0;
  for (const t of tags.slice(0, 8)) {
    const valsRes = await query(
      `SELECT value
         FROM sense_asset_readings
        WHERE asset_id = ? AND tag_id = ? AND value IS NOT NULL
        ORDER BY ts DESC
        LIMIT 40`,
      [assetId, t.id]
    );
    const vals = (valsRes.rows as Array<{ value: number }>).map((r) => Number(r.value)).filter((v) => Number.isFinite(v));
    if (vals.length < 8) continue;
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    if (!Number.isFinite(mean) || mean === 0) continue;
    const variance = vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / vals.length;
    const std = Math.sqrt(variance);
    const cv = Math.abs(std / mean);
    variabilityPenalty += Math.min(8, cv * 100 * 0.15);
  }

  const raw = 100 - anomalyPenalty - variabilityPenalty;
  const health_score = Math.max(0, Math.min(100, Number(raw.toFixed(1))));
  const risk_bucket = health_score >= 80 ? 'low' : health_score >= 60 ? 'medium' : health_score >= 40 ? 'high' : 'critical';

  return {
    health_score,
    risk_bucket,
    features_json: {
      open_anomalies: anomalyCount,
      anomaly_penalty: Number(anomalyPenalty.toFixed(3)),
      variability_penalty: Number(variabilityPenalty.toFixed(3)),
    },
    explanation_json: {
      note: 'Deterministic heuristic from open anomalies + short-window variability (CV).',
    },
  };
}

type TagFeat = { tag_id: string; z: number; cv: number; window_n: number };

/**
 * Interpretable feature model: rolling-window z on latest point, mean CV, combined with anomaly penalty.
 * Returns null if not enough telemetry (needs ≥1 tag with ≥20 readings).
 */
export async function computeFeatureAggregateHealth(assetId: string): Promise<null | {
  health_score: number;
  risk_bucket: string;
  features_json: Record<string, unknown>;
  explanation_json: Record<string, unknown>;
}> {
  const { penalty: anomalyPenalty, count: anomalyCount } = await openAnomalyPenalty(assetId);

  const tagsRes = await query(`SELECT id FROM sense_asset_tags WHERE asset_id = ?`, [assetId]);
  const tags = tagsRes.rows as Array<{ id: string }>;
  const perTag: TagFeat[] = [];

  for (const t of tags.slice(0, 8)) {
    const valsRes = await query(
      `SELECT value
         FROM sense_asset_readings
        WHERE asset_id = ? AND tag_id = ? AND value IS NOT NULL
        ORDER BY ts DESC
        LIMIT 80`,
      [assetId, t.id]
    );
    const vals = (valsRes.rows as Array<{ value: number }>).map((r) => Number(r.value)).filter((v) => Number.isFinite(v));
    if (vals.length < 20) continue;

    const latest = vals[0];
    const hist = vals.slice(1, 61);
    const mean = hist.reduce((s, v) => s + v, 0) / hist.length;
    const variance = hist.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / hist.length;
    const std = Math.sqrt(variance);
    const z = !Number.isFinite(std) || std < 1e-9 ? 0 : Math.abs((latest - mean) / std);
    const cv = !Number.isFinite(mean) || Math.abs(mean) < 1e-9 ? 0 : Math.abs(std / mean);
    perTag.push({ tag_id: t.id, z, cv, window_n: hist.length });
  }

  if (perTag.length === 0) return null;

  const maxZ = Math.max(...perTag.map((p) => p.z));
  const meanCv = perTag.reduce((s, p) => s + p.cv, 0) / perTag.length;
  const signalPenalty = Math.min(45, maxZ * 7 + meanCv * 22);
  const raw = 100 - anomalyPenalty - signalPenalty;
  const health_score = Math.max(0, Math.min(100, Number(raw.toFixed(1))));
  const risk_bucket = health_score >= 80 ? 'low' : health_score >= 60 ? 'medium' : health_score >= 40 ? 'high' : 'critical';

  return {
    health_score,
    risk_bucket,
    features_json: {
      model: MODEL_FEATURE_AGGREGATE,
      model_version: FEATURE_AGGREGATE_VERSION,
      open_anomalies: anomalyCount,
      anomaly_penalty: Number(anomalyPenalty.toFixed(3)),
      max_z: Number(maxZ.toFixed(4)),
      mean_cv: Number(meanCv.toFixed(6)),
      tags_scored: perTag.length,
      per_tag: perTag.map((p) => ({
        tag_id: p.tag_id,
        z: Number(p.z.toFixed(4)),
        cv: Number(p.cv.toFixed(6)),
        window_n: p.window_n,
      })),
      signal_penalty: Number(signalPenalty.toFixed(3)),
    },
    explanation_json: {
      summary:
        'Feature-aggregate score: combines open-anomaly penalty with max z-score vs 60-point history and mean coefficient of variation across tags. No external model training.',
    },
  };
}
