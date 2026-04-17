export type DetectionRule =
  | { type: 'threshold_breach'; min?: number; max?: number }
  | { type: 'rate_of_change'; max_per_minute: number }
  | { type: 'no_data'; minutes: number }
  | { type: 'z_score'; sigma?: number };

export type RuleHit = {
  anomaly_type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  score: number;
  details: Record<string, unknown>;
};

export function parseDetectionRules(raw: string | null | undefined): DetectionRule[] {
  if (!raw || !String(raw).trim()) return [];
  try {
    const j = JSON.parse(String(raw)) as unknown;
    if (Array.isArray(j)) return j.filter((x) => x && typeof x === 'object' && typeof (x as { type?: string }).type === 'string') as DetectionRule[];
    if (j && typeof j === 'object' && Array.isArray((j as { rules?: unknown }).rules)) {
      return (j as { rules: DetectionRule[] }).rules.filter((x) => x?.type);
    }
  } catch {
    /* ignore */
  }
  return [];
}

function minutesSince(tsIso: string, nowMs: number): number {
  const t = Date.parse(tsIso);
  if (!Number.isFinite(t)) return Number.POSITIVE_INFINITY;
  return (nowMs - t) / 60_000;
}

/**
 * Evaluate pack-style rules for one tag using recent readings (newest first).
 */
export function evaluateTagRules(
  ctx: {
    tag_id: string;
    tag_key: string;
    display_name: string | null;
    rows: Array<{ ts: string; value: number; raw_json?: string | null }>;
  },
  rules: DetectionRule[],
  nowMs = Date.now()
): RuleHit[] {
  const hits: RuleHit[] = [];
  if (!rules.length) return hits;

  const latest = ctx.rows[0];
  const prev = ctx.rows[1];

  for (const rule of rules) {
    if (rule.type === 'no_data') {
      const m = Math.max(1, Number(rule.minutes) || 30);
      if (!latest?.ts) {
        hits.push({
          anomaly_type: 'no_data',
          severity: 'medium',
          score: m,
          details: {
            tag_id: ctx.tag_id,
            tag_key: ctx.tag_key,
            rule: 'no_data',
            minutes_without_data: m,
            reason: 'no_readings',
          },
        });
        continue;
      }
      const gap = minutesSince(latest.ts, nowMs);
      if (gap > m) {
        hits.push({
          anomaly_type: 'no_data',
          severity: gap > m * 2 ? 'high' : 'medium',
          score: Number(gap.toFixed(2)),
          details: {
            tag_id: ctx.tag_id,
            tag_key: ctx.tag_key,
            rule: 'no_data',
            minutes_since_last_reading: Number(gap.toFixed(2)),
            threshold_minutes: m,
            last_ts: latest.ts,
          },
        });
      }
      continue;
    }

    if (rule.type === 'threshold_breach') {
      if (!latest || latest.value == null || !Number.isFinite(Number(latest.value))) continue;
      const v = Number(latest.value);
      const min = rule.min != null && Number.isFinite(rule.min) ? Number(rule.min) : undefined;
      const max = rule.max != null && Number.isFinite(rule.max) ? Number(rule.max) : undefined;
      let breach = false;
      let detail = '';
      if (max != null && v > max) {
        breach = true;
        detail = `value ${v} > max ${max}`;
      }
      if (min != null && v < min) {
        breach = true;
        detail = `value ${v} < min ${min}`;
      }
      if (!breach) continue;
      const over = max != null && v > max ? v - max : min != null && v < min ? min - v : 0;
      hits.push({
        anomaly_type: 'threshold_breach',
        severity: over > 10 ? 'critical' : over > 3 ? 'high' : 'medium',
        score: Number(over.toFixed(3)),
        details: {
          tag_id: ctx.tag_id,
          tag_key: ctx.tag_key,
          tag_label: ctx.display_name || ctx.tag_key,
          latest: v,
          min: min ?? null,
          max: max ?? null,
          rule: 'threshold_breach',
          detail,
        },
      });
      continue;
    }

    if (rule.type === 'rate_of_change') {
      if (!latest || !prev || latest.value == null || prev.value == null) continue;
      const dtMs = Date.parse(latest.ts) - Date.parse(prev.ts);
      if (!Number.isFinite(dtMs) || dtMs <= 0) continue;
      const dv = Math.abs(Number(latest.value) - Number(prev.value));
      const perMin = (dv / dtMs) * 60_000;
      const cap = Number(rule.max_per_minute);
      if (!Number.isFinite(cap) || cap <= 0) continue;
      if (perMin > cap) {
        hits.push({
          anomaly_type: 'rate_of_change',
          severity: perMin > cap * 3 ? 'high' : 'medium',
          score: Number(perMin.toFixed(4)),
          details: {
            tag_id: ctx.tag_id,
            tag_key: ctx.tag_key,
            rule: 'rate_of_change',
            per_minute: Number(perMin.toFixed(4)),
            max_per_minute: cap,
            from_ts: prev.ts,
            to_ts: latest.ts,
          },
        });
      }
    }
  }

  return hits;
}
