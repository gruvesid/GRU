/**
 * Validates floor-plan / diagram extraction rows against live Sense assets (and optional readings),
 * before applying positions to drive the 3D layout.
 */

export type PlanValidationIssue = {
  severity: 'error' | 'warn';
  code: string;
  message: string;
  asset_id?: string;
};

export type PlanValidationResult = {
  valid: boolean;
  score: number;
  issues: PlanValidationIssue[];
  approved_count: number;
  checked_count: number;
};

export type SiteAssetForPlanValidation = {
  id: string;
  name: string;
  external_id: string | null;
};

function normalizeText(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function nameMatchScore(
  matchedText: string | null,
  assetName: string,
  externalId: string | null
): number {
  const mt = normalizeText(matchedText || '');
  const an = normalizeText(assetName || '');
  const ex = normalizeText(externalId || '');
  if (!mt) {
    return an ? 0.25 : 0;
  }
  if (mt === an) return 1;
  if (mt.includes(an) || an.includes(mt)) return 0.88;
  if (ex && (mt.includes(ex) || ex.includes(mt))) return 0.85;
  const parts = an.split(/\s+/).filter((p) => p.length > 2);
  if (!parts.length) return 0.2;
  const hits = parts.filter((p) => mt.includes(p)).length;
  return hits / parts.length;
}

export function validatePlanVsSystem(
  matches: Array<{
    asset_id: string;
    matched_text?: string | null;
    confidence?: number;
    approved?: boolean;
  }>,
  siteAssets: SiteAssetForPlanValidation[],
  opts?: { require_recent_readings?: boolean; assets_with_recent_readings?: Set<string> }
): PlanValidationResult {
  const assetMap = new Map(siteAssets.map((a) => [a.id, a]));
  const requireReadings = opts?.require_recent_readings === true;
  const recent = opts?.assets_with_recent_readings ?? new Set<string>();

  const issues: PlanValidationIssue[] = [];
  let checked = 0;
  let sum = 0;

  const approved = matches.filter((m) => m.approved !== false);
  for (const m of approved) {
    checked += 1;
    const aid = String(m.asset_id || '').trim();
    if (!aid) {
      issues.push({
        severity: 'error',
        code: 'missing_asset_id',
        message: 'Approved row is missing asset_id.',
      });
      continue;
    }
    const row = assetMap.get(aid);
    if (!row) {
      issues.push({
        severity: 'error',
        code: 'asset_not_on_site',
        message: `Asset ${aid} is not part of this site.`,
        asset_id: aid,
      });
      continue;
    }

    const conf = Number.isFinite(Number(m.confidence)) ? Number(m.confidence) : 0;
    const nm = nameMatchScore(m.matched_text ?? null, row.name, row.external_id);
    const aligned = nm >= 0.4 || conf >= 0.65;
    if (!aligned) {
      issues.push({
        severity: 'error',
        code: 'plan_system_name_mismatch',
        message: `Plan label does not align with system asset "${row.name}" (match score ${nm.toFixed(2)}).`,
        asset_id: aid,
      });
    } else if (nm < 0.55 && conf < 0.75) {
      issues.push({
        severity: 'warn',
        code: 'weak_name_match',
        message: `Weak match for "${row.name}" — confirm plan label "${m.matched_text || '—'}".`,
        asset_id: aid,
      });
    }

    if (requireReadings && !recent.has(aid)) {
      issues.push({
        severity: 'error',
        code: 'no_recent_readings',
        message: `No readings in the last 48h for "${row.name}".`,
        asset_id: aid,
      });
    }

    sum += Math.min(1, (nm + conf) / 2);
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const valid = checked > 0 && errors.length === 0;
  const score = checked ? Number((sum / checked).toFixed(3)) : 0;

  return {
    valid,
    score,
    issues,
    approved_count: approved.length,
    checked_count: checked,
  };
}
