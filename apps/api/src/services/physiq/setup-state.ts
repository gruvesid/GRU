/**
 * Phase 3 — PhysIQ onboarding wizard: derived step state + optional config persistence.
 * Step order matches roadmap 16 (industry → data → sites → bridge → preview → sync → done),
 * with sites before bridge (bridge API requires site_id).
 */

import { query } from '../database';
import { getProjectReadiness, type ReadinessReport } from './readiness';

export const WIZARD_STEP_IDS = [
  'industry',
  'sense_data',
  'physiq_sites',
  'bridge_mapping',
  'preview',
  'sync',
  'done',
] as const;

export type WizardStepId = (typeof WIZARD_STEP_IDS)[number];

const STEP_LABELS: Record<WizardStepId, string> = {
  industry: 'Confirm industry pack',
  sense_data: 'Time-series data in Sense',
  physiq_sites: 'PhysIQ site & assets',
  bridge_mapping: 'Bridge & column mapping',
  preview: 'Preview readings',
  sync: 'First sync',
  done: 'Control tower',
};

export type PhysiqSetupPersisted = {
  manual_step?: string | null;
  completed_at?: string | null;
  bridge_ids?: string[];
  last_error?: string | null;
};

export type WizardStepRow = {
  id: WizardStepId;
  label: string;
  done: boolean;
  hint?: string;
};

function parseConfig(configStr: string | null): Record<string, unknown> {
  if (!configStr) return {};
  try {
    return JSON.parse(configStr) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function getPhysiqSetup(cfg: Record<string, unknown>): PhysiqSetupPersisted | null {
  const raw = cfg.physiq_setup;
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  return {
    manual_step: typeof o.manual_step === 'string' ? o.manual_step : o.manual_step === null ? null : undefined,
    completed_at: typeof o.completed_at === 'string' ? o.completed_at : undefined,
    bridge_ids: Array.isArray(o.bridge_ids) ? (o.bridge_ids as string[]) : undefined,
    last_error: typeof o.last_error === 'string' ? o.last_error : undefined,
  };
}

function stepCompletion(report: ReadinessReport): Record<WizardStepId, boolean> {
  const hasCandidateTable = report.tables.some((t) => t.score >= 0.35);
  const hasStrongTable = report.tables.some((t) => t.score >= 0.6);
  const sitesOk = report.sites_count > 0;
  const bridgeOk = report.active_bridges > 0;
  const readingsOk = report.readings_count > 0;

  return {
    industry: true,
    sense_data: hasCandidateTable || hasStrongTable || report.tables.length > 0,
    physiq_sites: sitesOk,
    bridge_mapping: bridgeOk,
    preview: readingsOk,
    sync: readingsOk,
    done: readingsOk,
  };
}

function firstIncomplete(doneMap: Record<WizardStepId, boolean>): WizardStepId {
  for (const id of WIZARD_STEP_IDS) {
    if (!doneMap[id]) return id;
  }
  return 'done';
}

function nextAfter(step: WizardStepId): WizardStepId | null {
  const i = WIZARD_STEP_IDS.indexOf(step);
  if (i < 0 || i >= WIZARD_STEP_IDS.length - 1) return null;
  return WIZARD_STEP_IDS[i + 1]!;
}

export type PhysiqSetupStateResponse = {
  project_id: string;
  steps: WizardStepRow[];
  current_step: WizardStepId;
  recommended_step: WizardStepId;
  next_step: WizardStepId | null;
  blocking_error: string | null;
  physiq_setup: PhysiqSetupPersisted | null;
  readiness_ready: boolean;
  derived_from: 'manual' | 'readiness';
};

export type PhysiqSetupPreviewResponse = {
  project_id: string;
  table_id: string | null;
  table_name: string | null;
  mapping: { asset_id_col: string | null; ts_col: string | null; value_col: string | null; unit: string | null } | null;
  sampled_rows: Array<Record<string, unknown>>;
  sampled_count: number;
  valid_points: number;
  invalid_points: number;
};

export async function computePhysiqSetupState(
  userId: string,
  projectId: string
): Promise<PhysiqSetupStateResponse | null> {
  const report = await getProjectReadiness(userId, projectId);
  if (!report) return null;

  const proj = await query(`SELECT config FROM sense_projects WHERE id = ? AND user_id = ? LIMIT 1`, [
    projectId,
    userId,
  ]);
  const cfgRow = (proj.rows as any[])[0];
  const cfg = parseConfig(cfgRow?.config as string | null);
  const persisted = getPhysiqSetup(cfg);

  if (persisted?.completed_at) {
    const allDone: WizardStepRow[] = WIZARD_STEP_IDS.map((id) => ({
      id,
      label: STEP_LABELS[id],
      done: true,
    }));
    return {
      project_id: projectId,
      steps: allDone,
      current_step: 'done',
      recommended_step: 'done',
      next_step: null,
      blocking_error: null,
      physiq_setup: persisted,
      readiness_ready: report.ready,
      derived_from: 'manual',
    };
  }

  const doneMap = stepCompletion(report);

  const labelsWithHints: WizardStepRow[] = WIZARD_STEP_IDS.map((id) => {
    const done = doneMap[id];
    let hint: string | undefined;
    if (id === 'sense_data' && !done) {
      hint = 'Upload a CSV in Sense with a timestamp column and at least one numeric column.';
    } else if (id === 'physiq_sites' && !done) {
      hint = 'Create a site and assets; set external_id to match the device column in your CSV.';
    } else if (id === 'bridge_mapping' && !done) {
      hint = 'Add a Sense → PhysIQ bridge mapping your table columns to tags.';
    } else if (id === 'sync' && !done && report.active_bridges > 0) {
      hint = 'Click Sync now on the bridge to pull rows into readings.';
    } else if (id === 'preview' && !done && report.active_bridges > 0 && report.readings_count === 0) {
      hint = 'After sync, open an asset to see sparklines.';
    }
    return { id, label: STEP_LABELS[id], done, hint };
  });

  const recommended = firstIncomplete(doneMap);

  let manual = persisted?.manual_step as WizardStepId | undefined;
  if (manual && !WIZARD_STEP_IDS.includes(manual)) {
    manual = undefined;
  }

  const current_step = manual ?? recommended;
  const derived_from: 'manual' | 'readiness' = manual ? 'manual' : 'readiness';

  let blocking_error: string | null = null;
  if (report.tables.length === 0) {
    blocking_error = 'No Sense tables in this project yet — add a connector or CSV upload in Sense first.';
  }

  return {
    project_id: projectId,
    steps: labelsWithHints,
    current_step,
    recommended_step: recommended,
    next_step: nextAfter(current_step),
    blocking_error,
    physiq_setup: persisted,
    readiness_ready: report.ready,
    derived_from,
  };
}

export async function getPhysiqSetupPreview(
  userId: string,
  projectId: string,
  explicitTableId?: string | null
): Promise<PhysiqSetupPreviewResponse | null> {
  const report = await getProjectReadiness(userId, projectId);
  if (!report) return null;

  const target =
    (explicitTableId ? report.tables.find((t) => t.table_id === explicitTableId) : null) ??
    report.tables.find((t) => t.score >= 0.35) ??
    report.tables[0];

  if (!target) {
    return {
      project_id: projectId,
      table_id: null,
      table_name: null,
      mapping: null,
      sampled_rows: [],
      sampled_count: 0,
      valid_points: 0,
      invalid_points: 0,
    };
  }

  const rowsRes = await query(
    `SELECT data
       FROM sense_records
      WHERE project_id = ? AND table_id = ?
      ORDER BY synced_at DESC
      LIMIT 100`,
    [projectId, target.table_id]
  );

  const sampledRows: Array<Record<string, unknown>> = [];
  let valid = 0;
  let invalid = 0;
  for (const r of rowsRes.rows as Array<{ data: string }>) {
    try {
      const obj = JSON.parse(String(r.data || '{}')) as Record<string, unknown>;
      sampledRows.push(obj);
      const tsKey = target.candidate_mapping.ts_col;
      const valueKey = target.candidate_mapping.value_col;
      if (!tsKey || !valueKey) {
        invalid++;
        continue;
      }
      const tsRaw = obj[tsKey];
      const vRaw = obj[valueKey];
      const tsOk =
        tsRaw != null &&
        (typeof tsRaw === 'number' ||
          (typeof tsRaw === 'string' && Number.isFinite(new Date(tsRaw).getTime())));
      const v = Number(vRaw);
      const vOk = Number.isFinite(v);
      if (tsOk && vOk) valid++;
      else invalid++;
    } catch {
      invalid++;
    }
  }

  return {
    project_id: projectId,
    table_id: target.table_id,
    table_name: target.table_name,
    mapping: target.candidate_mapping,
    sampled_rows: sampledRows.slice(0, 20),
    sampled_count: sampledRows.length,
    valid_points: valid,
    invalid_points: invalid,
  };
}

export function mergePhysiqSetupIntoConfig(
  existingConfigStr: string | null,
  patch: PhysiqSetupPersisted
): string {
  const cfg = parseConfig(existingConfigStr);
  const prev = getPhysiqSetup(cfg) ?? {};
  const next: PhysiqSetupPersisted = { ...prev };
  if (patch.manual_step !== undefined) next.manual_step = patch.manual_step;
  if (patch.completed_at !== undefined) next.completed_at = patch.completed_at;
  if (patch.last_error !== undefined) next.last_error = patch.last_error;
  if (patch.bridge_ids !== undefined) next.bridge_ids = patch.bridge_ids;
  cfg.physiq_setup = { ...next };
  return JSON.stringify(cfg);
}
