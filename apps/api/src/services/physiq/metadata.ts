/**
 * PhysIQ Phase 4.5 — standard tag / reading metadata keys for connectors (MQTT, REST, edge).
 * See docs/Gruveon/PhysIQ/11-CONNECTOR-METADATA.md
 */

export const PHYSIQ_STANDARD_TAG_KEYS = ['modality', 'edge_tier', 'uplink_policy', 'source_bridge'] as const;
export type PhysiqStandardTagKey = (typeof PHYSIQ_STANDARD_TAG_KEYS)[number];

export function mergeTagMetadata(existingJson: string | null | undefined, patch: Record<string, unknown>): string {
  let base: Record<string, unknown> = {};
  try {
    base = JSON.parse(existingJson || '{}') as Record<string, unknown>;
  } catch {
    base = {};
  }
  const next: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined) {
      delete next[k];
    } else {
      next[k] = v;
    }
  }
  return JSON.stringify(next);
}

/** Subset of tag metadata for API responses (connector-facing fields). */
export function extractPhysiqTagFacet(metadataJson: string | null | undefined): Record<string, unknown> {
  let o: Record<string, unknown> = {};
  try {
    o = JSON.parse(metadataJson || '{}') as Record<string, unknown>;
  } catch {
    o = {};
  }
  const out: Record<string, unknown> = {};
  for (const k of PHYSIQ_STANDARD_TAG_KEYS) {
    if (o[k] !== undefined) out[k] = o[k];
  }
  return out;
}

/** Multimodal / edge hints stored on sense_asset_readings.raw_json */
export function parseReadingRawFacet(rawJson: string | null | undefined): {
  blob_uri?: string;
  origin?: string;
  modality?: string;
} {
  if (!rawJson?.trim()) return {};
  try {
    const r = JSON.parse(rawJson) as Record<string, unknown>;
    return {
      blob_uri: typeof r.blob_uri === 'string' ? r.blob_uri : undefined,
      origin: typeof r.origin === 'string' ? r.origin : undefined,
      modality: typeof r.modality === 'string' ? r.modality : undefined,
    };
  } catch {
    return {};
  }
}
