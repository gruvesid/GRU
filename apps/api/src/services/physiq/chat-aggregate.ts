/**
 * Deterministic PhysIQ agent answers (same SQL as POST /v1/physiq/agent/chat fallback).
 * Used by the route and by scripts/physiq-accuracy.ts for regression checks.
 */

import { query } from '../database';

export async function tryAnswerPhysiqDeterministic(
  userId: string,
  question: string,
  siteId?: string
): Promise<{ answer: string; queryType: string; sqlResult?: unknown }> {
  const q = question.toLowerCase().trim();
  const ownedSiteClause = siteId ? ` AND ss.id = ?` : '';
  const paramsBase: unknown[] = [userId];
  if (siteId) paramsBase.push(siteId);

  if (q.includes('how many') && q.includes('site')) {
    const res = await query(
      `SELECT COUNT(*) as n
         FROM sense_sites ss
         JOIN sense_projects sp ON sp.id = ss.project_id
        WHERE sp.user_id = ?${ownedSiteClause}`,
      paramsBase
    );
    const n = Number((res.rows as any[])[0]?.n ?? 0);
    return { answer: `You currently have ${n} PhysIQ site(s).`, queryType: 'aggregate', sqlResult: res.rows };
  }

  if (
    (q.includes('anomal') || q.includes('issue')) &&
    (q.includes('how many') || q.includes('count') || q.includes('open'))
  ) {
    const res = await query(
      `SELECT COUNT(*) as n
         FROM sense_asset_anomalies saa
         JOIN sense_sites ss ON ss.id = saa.site_id
         JOIN sense_projects sp ON sp.id = ss.project_id
        WHERE sp.user_id = ? AND saa.status = 'open'${ownedSiteClause}`,
      paramsBase
    );
    const n = Number((res.rows as any[])[0]?.n ?? 0);
    return { answer: `There are ${n} open anomaly record(s).`, queryType: 'aggregate', sqlResult: res.rows };
  }

  if (q.includes('top') && (q.includes('risk') || q.includes('risky') || q.includes('health'))) {
    // Pick a single prediction per asset: prefer feature_aggregate_v1, fall back to heuristic_v1,
    // then any other model. Prevents duplicate rows when both models write predictions.
    const res = await query(
      `SELECT sa.name, p.health_score, p.failure_risk_bucket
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
          ${siteId ? 'AND ss.id = ?' : ''}
        ORDER BY p.health_score ASC
        LIMIT 5`,
      paramsBase
    );
    const rows = res.rows as Array<{ name: string; health_score: number | null; failure_risk_bucket: string | null }>;
    if (!rows.length) {
      return {
        answer: 'No asset predictions are available yet. Run anomaly detection and health scoring first.',
        queryType: 'explore',
        sqlResult: [],
      };
    }
    const lines = rows.map(
      (r, i) =>
        `${i + 1}. ${r.name}: health ${r.health_score != null ? Math.round(Number(r.health_score)) : '—'} (${r.failure_risk_bucket || 'unknown'})`
    );
    return {
      answer: `Top risky assets by lowest health score:\n${lines.join('\n')}`,
      queryType: 'aggregate',
      sqlResult: rows,
    };
  }

  if ((q.includes('average') || q.includes('avg')) && q.includes('health')) {
    // Same single-prediction-per-asset selection as "top risky" to avoid double-counting
    // when multiple models (heuristic_v1 + feature_aggregate_v1) score the same asset.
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
    if (avg == null) {
      return {
        answer: 'Average health is not available yet. Run scoring for assets first.',
        queryType: 'explore',
        sqlResult: res.rows,
      };
    }
    return {
      answer: `Average asset health is ${Number(avg).toFixed(1)}.`,
      queryType: 'aggregate',
      sqlResult: res.rows,
    };
  }

  return {
    answer: `I can currently answer: site counts, open anomaly counts, average health, and top risky assets. Try: "How many open anomalies?" or "Show top risky assets".`,
    queryType: 'explore',
    sqlResult: [],
  };
}
