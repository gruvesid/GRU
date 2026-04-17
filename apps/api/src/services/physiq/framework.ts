/**
 * PhysIQ framework version and schema readiness (tables from initPhysiqSchema).
 */
import { query } from '../database';
import { MODEL_FEATURE_AGGREGATE, MODEL_HEURISTIC } from './health-scoring';

/** Bump when breaking API or schema expectations change. */
export const PHYSIQ_FRAMEWORK_VERSION = '1.0.0';

/** Tables created by initPhysiqSchema — used for readiness checks. */
export const PHYSIQ_SCHEMA_TABLES = [
  'sense_sites',
  'sense_lines',
  'sense_assets',
  'sense_asset_tags',
  'sense_asset_readings',
  'sense_asset_predictions',
  'sense_asset_anomalies',
  'physiq_timeline_entries',
] as const;

export type PhysiqFrameworkStatus = {
  ok: boolean;
  framework_version: string;
  schema: {
    expected_tables: readonly string[];
    present: string[];
    ready: boolean;
  };
  models: { heuristic: string; feature_aggregate: string };
  capabilities: {
    deterministic_agent: boolean;
    cosmos_apis: boolean;
    mqtt_opcua_bridges: boolean;
    workflow_templates: boolean;
    dual_health_scoring: boolean;
    edge_origin_anomalies: boolean;
    industry_packs: boolean;
  };
};

export async function getPhysiqFrameworkStatus(): Promise<PhysiqFrameworkStatus> {
  const expected = [...PHYSIQ_SCHEMA_TABLES];
  const placeholders = expected.map(() => '?').join(',');
  const res = await query(
    `SELECT name FROM sqlite_master WHERE type='table' AND name IN (${placeholders})`,
    expected
  );
  const present = (res.rows as { name: string }[]).map((r) => r.name);
  const ready = expected.every((e) => present.includes(e));

  return {
    ok: ready,
    framework_version: PHYSIQ_FRAMEWORK_VERSION,
    schema: { expected_tables: PHYSIQ_SCHEMA_TABLES, present, ready },
    models: { heuristic: MODEL_HEURISTIC, feature_aggregate: MODEL_FEATURE_AGGREGATE },
    capabilities: {
      deterministic_agent: true,
      cosmos_apis: true,
      mqtt_opcua_bridges: true,
      workflow_templates: true,
      dual_health_scoring: true,
      edge_origin_anomalies: true,
      industry_packs: true,
    },
  };
}
