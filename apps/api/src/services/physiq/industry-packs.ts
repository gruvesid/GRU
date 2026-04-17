/**
 * PhysIQ Phase 4 — industry pack presets merged into sense_projects.config.physiq_pack
 */

export type PhysiqTerminology = {
  site: string;
  asset: string;
  line: string;
  batch_unit: string;
};

export type PhysiqKpiLabels = {
  health: string;
  anomalies: string;
  readings: string;
};

export type PhysiqIndustryPack = {
  pack_id: string;
  label: string;
  terminology: PhysiqTerminology;
  kpi_labels: PhysiqKpiLabels;
  /** Which A-model stages to emphasize in copy (informational) */
  a_model_stages: string[];
};

const BASE = (t: Partial<PhysiqTerminology>, k: Partial<PhysiqKpiLabels>, stages: string[]): PhysiqIndustryPack => ({
  pack_id: 'custom',
  label: 'Custom',
  terminology: {
    site: t.site ?? 'Site',
    asset: t.asset ?? 'Asset',
    line: t.line ?? 'Line',
    batch_unit: t.batch_unit ?? 'Batch',
  },
  kpi_labels: {
    health: k.health ?? 'Health',
    anomalies: k.anomalies ?? 'Anomalies',
    readings: k.readings ?? 'Readings',
  },
  a_model_stages: stages,
});

export const INDUSTRY_PACK_PRESETS: Record<string, PhysiqIndustryPack> = {
  manufacturing: {
    ...BASE(
      { site: 'Plant', asset: 'Machine', line: 'Line', batch_unit: 'Batch' },
      { health: 'Asset health', anomalies: 'Process faults', readings: 'Sensor readings' },
      ['perceive', 'predict', 'act']
    ),
    pack_id: 'manufacturing',
    label: 'Manufacturing',
  },
  logistics: {
    ...BASE(
      { site: 'Warehouse', asset: 'System', line: 'Zone', batch_unit: 'Shipment' },
      { health: 'Reliability', anomalies: 'Exceptions', readings: 'Telemetry' },
      ['perceive', 'predict']
    ),
    pack_id: 'logistics',
    label: 'Logistics & Warehousing',
  },
  buildings: {
    ...BASE(
      { site: 'Campus', asset: 'Device', line: 'Floor', batch_unit: 'Interval' },
      { health: 'Comfort & efficiency', anomalies: 'Alerts', readings: 'Meter data' },
      ['perceive', 'predict']
    ),
    pack_id: 'buildings',
    label: 'Smart Buildings & Campuses',
  },
  healthcare: {
    ...BASE(
      { site: 'Facility', asset: 'Equipment', line: 'Ward', batch_unit: 'Session' },
      { health: 'Equipment health', anomalies: 'Deviations', readings: 'Monitor data' },
      ['perceive', 'predict', 'act']
    ),
    pack_id: 'healthcare',
    label: 'Healthcare & Labs',
  },
  energy: {
    ...BASE(
      { site: 'Station', asset: 'Unit', line: 'Feeder', batch_unit: 'Interval' },
      { health: 'Asset health', anomalies: 'Events', readings: 'SCADA / IoT' },
      ['perceive', 'predict', 'act']
    ),
    pack_id: 'energy',
    label: 'Energy & Utilities',
  },
};

export function getPreset(packId: string): PhysiqIndustryPack | null {
  return INDUSTRY_PACK_PRESETS[packId] ?? null;
}

export function mergePhysiqPack(
  projectConfigStr: string | null | undefined,
  patch: Partial<PhysiqIndustryPack> & { pack_id?: string }
): { config: Record<string, unknown>; pack: PhysiqIndustryPack } {
  let cfg: Record<string, unknown> = {};
  try {
    cfg = JSON.parse(projectConfigStr || '{}') as Record<string, unknown>;
  } catch {
    cfg = {};
  }
  const existing = cfg.physiq_pack as PhysiqIndustryPack | undefined;
  const targetId = patch.pack_id ?? existing?.pack_id ?? 'manufacturing';
  const preset = getPreset(targetId) ?? INDUSTRY_PACK_PRESETS.manufacturing;
  const samePack = !!(existing && existing.pack_id === targetId);

  const merged: PhysiqIndustryPack = {
    ...preset,
    ...(samePack ? existing : {}),
    pack_id: targetId,
    label: patch.label ?? (samePack && existing ? existing.label : preset.label),
    terminology: {
      ...preset.terminology,
      ...(samePack && existing ? existing.terminology : {}),
      ...patch.terminology,
    },
    kpi_labels: {
      ...preset.kpi_labels,
      ...(samePack && existing ? existing.kpi_labels : {}),
      ...patch.kpi_labels,
    },
    a_model_stages: patch.a_model_stages ?? (samePack && existing ? existing.a_model_stages : preset.a_model_stages),
  };

  cfg.physiq_pack = merged;
  return { config: cfg, pack: merged };
}

export function readPhysiqPackFromProjectConfig(projectConfigStr: string | null | undefined): PhysiqIndustryPack {
  let cfg: Record<string, unknown> = {};
  try {
    cfg = JSON.parse(projectConfigStr || '{}') as Record<string, unknown>;
  } catch {
    cfg = {};
  }
  const p = cfg.physiq_pack as PhysiqIndustryPack | undefined;
  if (p?.pack_id && getPreset(p.pack_id)) {
    const preset = getPreset(p.pack_id)!;
    return {
      ...preset,
      ...p,
      terminology: { ...preset.terminology, ...p.terminology },
      kpi_labels: { ...preset.kpi_labels, ...p.kpi_labels },
    };
  }
  return INDUSTRY_PACK_PRESETS.manufacturing;
}
