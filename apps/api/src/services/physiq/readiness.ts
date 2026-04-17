/**
 * Phase 2 — PhysIQ project readiness & auto-detection.
 *
 * Inspects a Sense project and returns:
 *   - whether the project is PhysIQ-ready (has active bridges + enough data)
 *   - an ordered checklist of onboarding steps with status
 *   - per-table scores + suggested column mapping for time-series use
 *   - suggested industry pack based on column/table name tokens
 *
 * This is read-only and cheap — safe to poll from the UI on every page load.
 */

import { query } from '../database';
import { INDUSTRY_PACK_PRESETS, readPhysiqPackFromProjectConfig } from './industry-packs';

export type ReadinessStep = {
  step: string;
  status: 'done' | 'pending' | 'blocked';
  detail?: string;
};

export type ColumnMetaLite = {
  name: string;
  data_type: string | null;
  completeness_pct: number | null;
};

export type TableCandidate = {
  table_id: string;
  table_name: string;
  display_name: string | null;
  row_count: number;
  score: number;
  candidate_mapping: {
    asset_id_col: string | null;
    ts_col: string | null;
    value_col: string | null;
    unit: string | null;
  };
  columns: ColumnMetaLite[];
};

export type IndustrySuggestion = {
  pack_id: string | null;
  label: string | null;
  confidence: number;
  reason: string;
};

export type ReadinessReport = {
  project_id: string;
  ready: boolean;
  current_pack_id: string | null;
  industry_suggestion: IndustrySuggestion;
  steps: ReadinessStep[];
  tables: TableCandidate[];
  active_bridges: number;
  sites_count: number;
  readings_count: number;
};

/**
 * Token bags per industry pack — used for auto-suggesting the industry from
 * column + table names. Tokens are lowercase substrings; a column name is said
 * to "hit" a pack if it contains any of the pack's tokens. Highest hit count
 * (normalised by number of columns scanned) wins.
 */
const PACK_TOKENS: Record<string, string[]> = {
  manufacturing: ['spindle', 'vibration', 'rpm', 'cnc', 'press', 'welder', 'filler', 'conveyor', 'packer', 'coolant', 'tool_wear'],
  logistics: ['sorter', 'conveyor', 'throughput', 'package', 'shipment', 'warehouse', 'dock', 'cold_chain', 'freezer', 'chiller'],
  buildings: ['hvac', 'ahu', 'chiller', 'boiler', 'co2', 'occupancy', 'floor', 'supply_temp', 'return_temp', 'vav'],
  healthcare: ['ward', 'vaccine', 'freezer', 'incubator', 'icu', 'mri', 'pulse', 'spo2', 'ventilator', 'lab_temp'],
  energy: ['transformer', 'feeder', 'voltage', 'current_amp', 'kv', 'kwh', 'solar', 'inverter', 'breaker', 'substation'],
};

const TS_NAME_RE = /(^|_)(ts|time|timestamp|datetime|recorded_at|observed_at|event_time|created_at|updated_at|date)(_|$)/i;
const VALUE_NAME_RE = /(temp|pressure|vibration|flow|power|voltage|current|rpm|humidity|throughput|level|speed|co2|spo2|reading|measurement|value)/i;
const ASSET_NAME_RE = /(^|_)(asset_id|device_id|machine_id|sensor_id|tag_id|equipment_id|unit_id|meter_id|station_id)(_|$)/i;

function scoreColumn(col: ColumnMetaLite, role: 'ts' | 'value' | 'asset'): number {
  const name = (col.name || '').toLowerCase();
  const type = (col.data_type || '').toLowerCase();
  const complete = col.completeness_pct == null ? 0.9 : Number(col.completeness_pct);

  if (role === 'ts') {
    let s = 0;
    if (TS_NAME_RE.test(name)) s += 0.5;
    if (type === 'date' || type === 'datetime') s += 0.4;
    if (type === 'number' && /epoch|unix/.test(name)) s += 0.3;
    return s * complete;
  }
  if (role === 'value') {
    let s = 0;
    if (type === 'number') s += 0.5;
    if (VALUE_NAME_RE.test(name)) s += 0.4;
    if (name === 'value' || name === 'reading') s += 0.2;
    return s * complete;
  }
  // asset
  let s = 0;
  if (ASSET_NAME_RE.test(name)) s += 0.6;
  if (type === 'string' && /id$/.test(name)) s += 0.2;
  return s * complete;
}

function pickBest(cols: ColumnMetaLite[], role: 'ts' | 'value' | 'asset'): { col: ColumnMetaLite; score: number } | null {
  let best: { col: ColumnMetaLite; score: number } | null = null;
  for (const c of cols) {
    const s = scoreColumn(c, role);
    if (s > 0 && (!best || s > best.score)) best = { col: c, score: s };
  }
  return best;
}

function guessUnit(colName: string): string | null {
  const n = colName.toLowerCase();
  if (/_c$/.test(n) || /temp/.test(n)) return '°C';
  if (/_f$/.test(n)) return '°F';
  if (/humidity/.test(n)) return '%';
  if (/pressure/.test(n)) return 'bar';
  if (/rpm/.test(n)) return 'rpm';
  if (/voltage/.test(n)) return 'V';
  if (/current/.test(n)) return 'A';
  if (/kwh/.test(n)) return 'kWh';
  if (/flow/.test(n)) return 'L/min';
  if (/throughput/.test(n)) return 'units/min';
  return null;
}

function classifyIndustry(allTokens: string[]): IndustrySuggestion {
  const scores: Record<string, { hits: number; matched: string[] }> = {};
  for (const [packId, tokens] of Object.entries(PACK_TOKENS)) {
    const matched: string[] = [];
    for (const t of tokens) {
      if (allTokens.some((at) => at.includes(t))) matched.push(t);
    }
    scores[packId] = { hits: matched.length, matched };
  }
  let bestPack: string | null = null;
  let bestHits = 0;
  for (const [packId, s] of Object.entries(scores)) {
    if (s.hits > bestHits) {
      bestHits = s.hits;
      bestPack = packId;
    }
  }
  if (!bestPack || bestHits < 2) {
    return { pack_id: null, label: null, confidence: 0, reason: 'No strong token match; defaulting to manufacturing.' };
  }
  const confidence = Math.min(1, bestHits / 4);
  const pack = INDUSTRY_PACK_PRESETS[bestPack];
  return {
    pack_id: bestPack,
    label: pack?.label ?? bestPack,
    confidence,
    reason: `matched tokens: ${scores[bestPack].matched.join(', ')}`,
  };
}

export async function getProjectReadiness(userId: string, projectId: string): Promise<ReadinessReport | null> {
  const p = await query(
    `SELECT id, config FROM sense_projects WHERE id = ? AND user_id = ? LIMIT 1`,
    [projectId, userId]
  );
  const projectRow = (p.rows as any[])[0];
  if (!projectRow) return null;

  const currentPack = readPhysiqPackFromProjectConfig(projectRow.config as string | null);

  // Tables + columns
  const tablesRes = await query(
    `SELECT id, name, display_name, record_count FROM sense_tables WHERE project_id = ? ORDER BY name ASC`,
    [projectId]
  );
  const tableRows = tablesRes.rows as Array<{ id: string; name: string; display_name: string | null; record_count: number | null }>;

  const allTokens: string[] = [];
  const tables: TableCandidate[] = [];

  for (const t of tableRows) {
    const colsRes = await query(
      `SELECT name, data_type, completeness_pct FROM sense_columns WHERE table_id = ?`,
      [t.id]
    );
    const cols = (colsRes.rows as any[]).map((r) => ({
      name: String(r.name),
      data_type: r.data_type ? String(r.data_type) : null,
      completeness_pct: r.completeness_pct != null ? Number(r.completeness_pct) : null,
    })) as ColumnMetaLite[];

    allTokens.push(t.name.toLowerCase(), ...cols.map((c) => c.name.toLowerCase()));

    const ts = pickBest(cols, 'ts');
    const value = pickBest(cols, 'value');
    const asset = pickBest(cols, 'asset');

    const score =
      (ts ? 0.4 : 0) +
      (value ? 0.4 : 0) +
      (asset ? 0.15 : 0) +
      (t.record_count && t.record_count >= 20 ? 0.05 : 0);

    tables.push({
      table_id: t.id,
      table_name: t.name,
      display_name: t.display_name,
      row_count: Number(t.record_count ?? 0),
      score: Number(score.toFixed(2)),
      candidate_mapping: {
        asset_id_col: asset?.col.name ?? null,
        ts_col: ts?.col.name ?? null,
        value_col: value?.col.name ?? null,
        unit: value ? guessUnit(value.col.name) : null,
      },
      columns: cols,
    });
  }

  tables.sort((a, b) => b.score - a.score);

  // Existing bridges
  const bridgesRes = await query(
    `SELECT COUNT(*) as n FROM physiq_sense_bridges WHERE project_id = ? AND status = 'active'`,
    [projectId]
  );
  const activeBridges = Number((bridgesRes.rows as any[])[0]?.n ?? 0);

  // Sites + readings rollup (scope to this project)
  const sitesRes = await query(
    `SELECT COUNT(*) as n FROM sense_sites WHERE project_id = ?`,
    [projectId]
  );
  const sitesCount = Number((sitesRes.rows as any[])[0]?.n ?? 0);

  const readingsRes = await query(
    `SELECT COUNT(*) as n
       FROM sense_asset_readings r
       JOIN sense_assets a ON a.id = r.asset_id
       JOIN sense_sites ss ON ss.id = a.site_id
      WHERE ss.project_id = ?`,
    [projectId]
  );
  const readingsCount = Number((readingsRes.rows as any[])[0]?.n ?? 0);

  const industrySuggestion = classifyIndustry(allTokens);

  const steps: ReadinessStep[] = [
    { step: 'sense_project_exists', status: 'done' },
    {
      step: 'has_tables_with_timeseries_shape',
      status: tables.some((t) => t.score >= 0.6) ? 'done' : 'pending',
      detail: `${tables.filter((t) => t.score >= 0.6).length} of ${tables.length} tables look time-series-shaped (need ts + numeric value columns)`,
    },
    {
      step: 'industry_selected',
      status: currentPack?.pack_id ? 'done' : 'pending',
      detail: currentPack?.pack_id ? `current: ${currentPack.label}` : 'no pack selected',
    },
    {
      step: 'at_least_one_bridge_active',
      status: activeBridges > 0 ? 'done' : 'pending',
      detail: `${activeBridges} active bridge(s)`,
    },
    {
      step: 'first_sync_completed',
      status: readingsCount > 0 ? 'done' : 'pending',
      detail: `${readingsCount.toLocaleString()} readings ingested`,
    },
    {
      step: 'readings_threshold_met',
      status: readingsCount >= 20 ? 'done' : 'pending',
      detail: 'need ≥20 readings per tag for feature-aggregate scoring',
    },
  ];

  const ready = steps.every((s) => s.status === 'done');

  return {
    project_id: projectId,
    ready,
    current_pack_id: currentPack?.pack_id ?? null,
    industry_suggestion: industrySuggestion,
    steps,
    tables,
    active_bridges: activeBridges,
    sites_count: sitesCount,
    readings_count: readingsCount,
  };
}
