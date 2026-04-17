/**
 * PhysIQ Phase 5 — read-optimised payloads for Cosmos / 3D (see 08-COSMOS-INTEGRATION.md)
 */

import { query } from '../database';
import { INDUSTRY_PACK_PRESETS, readPhysiqPackFromProjectConfig } from './industry-packs';

const PLANET_VISUAL: Record<string, { color: string; emoji: string }> = {
  manufacturing: { color: '#eab308', emoji: '🏭' },
  logistics: { color: '#3b82f6', emoji: '📦' },
  buildings: { color: '#22c55e', emoji: '🏢' },
  healthcare: { color: '#ec4899', emoji: '🏥' },
  energy: { color: '#f97316', emoji: '⚡' },
};

export function hashLatLng(seed: string): { lat: number; lng: number } {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u = (h >>> 0) / 4294967296;
  const v = ((h >>> 8) & 0xffffff) / 16777216;
  return { lat: (v * 2 - 1) * 45, lng: (u * 2 - 1) * 90 };
}

export function hashPosition3(seed: string): { x: number; y: number; z: number } {
  const a = hashLatLng(seed);
  const b = hashLatLng(`${seed}:z`);
  return { x: a.lng / 90, y: a.lat / 45, z: (b.lat + 45) / 180 };
}

function parsePosition(posJson: string | null | undefined, seed: string): { x: number; y: number; z: number } {
  if (!posJson) return hashPosition3(seed);
  try {
    const p = JSON.parse(String(posJson)) as { x?: number; y?: number; z?: number };
    if (Number.isFinite(p?.x) && Number.isFinite(p?.y) && Number.isFinite(p?.z)) {
      return { x: Number(p.x), y: Number(p.y), z: Number(p.z) };
    }
  } catch {
    /* ignore malformed JSON */
  }
  return hashPosition3(seed);
}

async function avgHealthForSite(siteId: string): Promise<number | null> {
  const healthRes = await query(
    `SELECT AVG(p.health_score) as avg_health
       FROM sense_assets a
       LEFT JOIN sense_asset_predictions p ON p.asset_id = a.id
      WHERE a.site_id = ?
        AND p.ts = (
          SELECT MAX(p2.ts) FROM sense_asset_predictions p2 WHERE p2.asset_id = a.id
        )`,
    [siteId]
  );
  const raw = (healthRes.rows as any[])[0]?.avg_health;
  return raw != null ? Number(raw) : null;
}

async function siteRollup(siteId: string) {
  const [openAnomaliesRes, critRes, assetsRes] = await Promise.all([
    query(`SELECT COUNT(*) as n FROM sense_asset_anomalies WHERE site_id = ? AND status = 'open'`, [siteId]),
    query(
      `SELECT COUNT(*) as n FROM sense_assets sa WHERE sa.site_id = ? AND (
        LOWER(TRIM(COALESCE(sa.criticality,''))) IN ('critical','high','p1','p2')
        OR LOWER(COALESCE(sa.criticality,'')) LIKE '%critical%'
        OR LOWER(COALESCE(sa.criticality,'')) LIKE '%high%'
      )`,
      [siteId]
    ),
    query(`SELECT COUNT(*) as n FROM sense_assets WHERE site_id = ?`, [siteId]),
  ]);
  const health_score = await avgHealthForSite(siteId);
  return {
    health_score,
    open_anomalies: Number((openAnomaliesRes.rows as any[])[0]?.n ?? 0),
    critical_assets: Number((critRes.rows as any[])[0]?.n ?? 0),
    assets_count: Number((assetsRes.rows as any[])[0]?.n ?? 0),
  };
}

type SiteRow = {
  id: string;
  name: string;
  industry: string | null;
  project_id: string;
  pack_id: string;
};

/**
 * Resolve a site's cosmos planet. Prefer the site's own `industry` tag (the
 * physical-world classification set at seed/ingest time); fall back to the
 * project's selected pack only when the site has no industry tag. This keeps
 * planet grouping stable even if the user switches a project's terminology
 * pack via Scenario 29.
 */
function normalizePackId(industry: string | null, config: string | null): string {
  const tag = (industry ?? '').trim().toLowerCase();
  if (tag && INDUSTRY_PACK_PRESETS[tag]) return tag;
  const p = readPhysiqPackFromProjectConfig(config).pack_id;
  return INDUSTRY_PACK_PRESETS[p] ? p : 'manufacturing';
}

async function loadUserSites(userId: string): Promise<SiteRow[]> {
  const res = await query(
    `SELECT ss.id, ss.name, ss.industry, ss.project_id, sp.config
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE sp.user_id = ?
      ORDER BY ss.created_at DESC`,
    [userId]
  );
  return (res.rows as any[]).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    industry: (r.industry as string) ?? null,
    project_id: r.project_id as string,
    pack_id: normalizePackId(r.industry as string | null, r.config as string | null),
  }));
}

export async function getCosmosIndustries(userId: string) {
  const sites = await loadUserSites(userId);
  const byPack = new Map<string, SiteRow[]>();
  for (const s of sites) {
    if (!byPack.has(s.pack_id)) byPack.set(s.pack_id, []);
    byPack.get(s.pack_id)!.push(s);
  }
  const industries = [];
  for (const [packId, list] of byPack) {
    const preset = INDUSTRY_PACK_PRESETS[packId];
    if (!preset) continue;
    let assetCount = 0;
    for (const si of list) {
      const c = await query(`SELECT COUNT(*) as n FROM sense_assets WHERE site_id = ?`, [si.id]);
      assetCount += Number((c.rows as any[])[0]?.n ?? 0);
    }
    industries.push({
      pack_id: packId,
      label: preset.label,
      terminology: preset.terminology,
      site_count: list.length,
      asset_count: assetCount,
    });
  }
  return { industries };
}

export type CosmosPlanet = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  pack_id: string;
  sites_count: number;
  assets_count: number;
  open_anomalies: number;
  critical_assets: number;
  avg_health: number | null;
};

export async function getCosmosPlanets(userId: string): Promise<{ planets: CosmosPlanet[] }> {
  const sites = await loadUserSites(userId);
  const byPack = new Map<string, SiteRow[]>();
  for (const s of sites) {
    const pid = s.pack_id;
    if (!byPack.has(pid)) byPack.set(pid, []);
    byPack.get(pid)!.push(s);
  }

  const planets: CosmosPlanet[] = [];
  for (const packId of Object.keys(INDUSTRY_PACK_PRESETS)) {
    const preset = INDUSTRY_PACK_PRESETS[packId];
    const list = byPack.get(packId) ?? [];
    const vis = PLANET_VISUAL[packId] ?? { color: '#94a3b8', emoji: '🌍' };
    let assets_count = 0;
    let open_anomalies = 0;
    let critical_assets = 0;
    const healthSamples: number[] = [];
    for (const si of list) {
      const r = await siteRollup(si.id);
      assets_count += r.assets_count;
      open_anomalies += r.open_anomalies;
      critical_assets += r.critical_assets;
      if (r.health_score != null) healthSamples.push(r.health_score);
    }
    const avg_health =
      healthSamples.length > 0 ? healthSamples.reduce((a, b) => a + b, 0) / healthSamples.length : null;
    planets.push({
      id: packId,
      name: preset.label,
      emoji: vis.emoji,
      color: vis.color,
      pack_id: packId,
      sites_count: list.length,
      assets_count,
      open_anomalies,
      critical_assets,
      avg_health,
    });
  }
  return { planets };
}

export async function getCosmosPlanetSites(userId: string, planetId: string) {
  const sites = await loadUserSites(userId);
  const filtered = sites.filter((s) => s.pack_id === planetId);
  const out = [];
  for (const s of filtered) {
    const m = await siteRollup(s.id);
    const coord = hashLatLng(s.id);
    out.push({
      id: s.id,
      name: s.name,
      project_id: s.project_id,
      industry: s.industry,
      lat: coord.lat,
      lng: coord.lng,
      health_score: m.health_score,
      open_anomalies: m.open_anomalies,
      critical_assets: m.critical_assets,
      assets_count: m.assets_count,
    });
  }
  return { planet_id: planetId, sites: out };
}

export async function getCosmosSiteLayout(userId: string, siteId: string) {
  const ok = await query(
    `SELECT ss.id, ss.name, ss.industry
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [siteId, userId]
  );
  const site = (ok.rows as any[])[0];
  if (!site) return null;

  const linesRes = await query(
    `SELECT id, name, type, position_json FROM sense_lines WHERE site_id = ? ORDER BY created_at ASC`,
    [siteId]
  );
  const assetsRes = await query(
    `SELECT id, line_id, external_id, name, asset_type, criticality, position_json
       FROM sense_assets
      WHERE site_id = ?
      ORDER BY created_at ASC`,
    [siteId]
  );

  const lines = (linesRes.rows as any[]).map((l) => ({
    id: l.id as string,
    name: l.name as string,
    type: (l.type as string) ?? null,
    position: parsePosition(l.position_json as string | null, l.id as string),
  }));

  const assets = [];
  for (const a of assetsRes.rows as any[]) {
    const p = await query(
      `SELECT health_score, failure_risk_bucket
         FROM sense_asset_predictions
        WHERE asset_id = ?
        ORDER BY ts DESC
        LIMIT 1`,
      [a.id]
    );
    const pr = (p.rows as any[])[0];
    assets.push({
      id: a.id as string,
      line_id: (a.line_id as string) ?? null,
      external_id: (a.external_id as string) ?? null,
      name: a.name as string,
      asset_type: (a.asset_type as string) ?? null,
      criticality: (a.criticality as string) ?? null,
      position: parsePosition(a.position_json as string | null, a.id as string),
      health_score: pr?.health_score != null ? Number(pr.health_score) : null,
      risk_bucket: pr?.failure_risk_bucket ?? null,
    });
  }

  return {
    site: {
      id: site.id as string,
      name: site.name as string,
      industry: (site.industry as string) ?? null,
    },
    lines,
    assets,
  };
}

export async function getCosmosSiteState(userId: string, siteId: string, sinceIso: string | undefined) {
  const ok = await query(
    `SELECT 1 FROM sense_sites ss JOIN sense_projects sp ON sp.id = ss.project_id WHERE ss.id = ? AND sp.user_id = ?`,
    [siteId, userId]
  );
  if (!(ok.rows as any[]).length) return null;

  const assetsRes = await query(`SELECT id FROM sense_assets WHERE site_id = ?`, [siteId]);
  const assetStates = [];
  for (const row of assetsRes.rows as any[]) {
    const aid = row.id as string;
    const p = await query(
      `SELECT health_score, failure_risk_bucket, ts
         FROM sense_asset_predictions
        WHERE asset_id = ?
        ORDER BY ts DESC
        LIMIT 1`,
      [aid]
    );
    const pr = (p.rows as any[])[0];
    assetStates.push({
      asset_id: aid,
      health_score: pr?.health_score != null ? Number(pr.health_score) : null,
      risk_bucket: pr?.failure_risk_bucket ?? null,
      prediction_ts: pr?.ts ?? null,
    });
  }

  let anomSql = `SELECT id, asset_id, ts_start, ts_end, severity, status, anomaly_type, created_at, updated_at
       FROM sense_asset_anomalies
      WHERE site_id = ?`;
  const params: unknown[] = [siteId];
  if (sinceIso?.trim()) {
    anomSql += ` AND (datetime(COALESCE(updated_at, created_at)) > datetime(?) OR datetime(created_at) > datetime(?))`;
    params.push(sinceIso, sinceIso);
  }
  anomSql += ` ORDER BY datetime(COALESCE(updated_at, created_at)) DESC LIMIT 200`;
  const anomRes = await query(anomSql, params);

  return {
    site_id: siteId,
    ts: new Date().toISOString(),
    assets: assetStates,
    anomalies: (anomRes.rows as any[]).map((r) => ({
      id: r.id as string,
      asset_id: (r.asset_id as string) ?? null,
      ts_start: r.ts_start as string,
      ts_end: (r.ts_end as string) ?? null,
      severity: r.severity as string,
      status: r.status as string,
      anomaly_type: (r.anomaly_type as string) ?? null,
      created_at: r.created_at as string,
      updated_at: r.updated_at as string,
    })),
  };
}
