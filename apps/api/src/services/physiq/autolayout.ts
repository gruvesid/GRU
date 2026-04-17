/**
 * Phase 4 — data-driven autolayout for PhysIQ site/line/asset coordinates.
 */
import { query } from '../database';

type Pos3 = { x: number; y: number; z: number; rotation?: number; scale?: number };

function round3(n: number): number {
  return Number(n.toFixed(3));
}

function spread(index: number, count: number, gap: number): number {
  if (count <= 1) return 0;
  const start = -((count - 1) * gap) / 2;
  return round3(start + index * gap);
}

export type AutolayoutLineInput = { id: string };
export type AutolayoutAssetInput = { id: string; line_id: string | null };

/**
 * Pure grid_v1 layout — used by `runSiteAutolayout` and unit tests.
 * Lines on X-axis; assets under each line on Z; unassigned assets share an extra lane.
 */
export function computeGridV1Layout(
  lines: AutolayoutLineInput[],
  assets: AutolayoutAssetInput[],
  opts?: { lineGap?: number; assetGap?: number }
): { lines: Record<string, Pos3>; assets: Record<string, Pos3> } {
  const lineGap = opts?.lineGap ?? 8;
  const assetGap = opts?.assetGap ?? 3.2;
  const lineIndex = new Map<string, number>();
  for (let i = 0; i < lines.length; i++) lineIndex.set(lines[i].id, i);

  const linePositions: Record<string, Pos3> = {};
  for (let i = 0; i < lines.length; i++) {
    linePositions[lines[i].id] = { x: spread(i, lines.length, lineGap), y: 0, z: 0 };
  }

  const grouped = new Map<string, Array<{ id: string; line_id: string | null }>>();
  for (const a of assets) {
    const key = a.line_id && lineIndex.has(a.line_id) ? a.line_id : '__nolines__';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push({ id: a.id, line_id: a.line_id });
  }

  const laneCount = lines.length + (grouped.has('__nolines__') ? 1 : 0);
  const assetPositions: Record<string, Pos3> = {};

  for (const [key, list] of grouped.entries()) {
    const lx =
      key === '__nolines__'
        ? spread(lines.length, laneCount, lineGap)
        : spread(lineIndex.get(key) ?? 0, lines.length, lineGap);
    for (let i = 0; i < list.length; i++) {
      assetPositions[list[i].id] = { x: lx, y: 0, z: spread(i, list.length, assetGap) };
    }
  }

  return { lines: linePositions, assets: assetPositions };
}

/**
 * Tree / ring layout — lines on a circle, assets in a small arc around each line anchor.
 */
export function computeTreeV1Layout(
  lines: AutolayoutLineInput[],
  assets: AutolayoutAssetInput[],
  opts?: { ringRadius?: number; assetRadius?: number }
): { lines: Record<string, Pos3>; assets: Record<string, Pos3> } {
  const R = opts?.ringRadius ?? 10;
  const r = opts?.assetRadius ?? 2.8;
  const linePositions: Record<string, Pos3> = {};
  const n = Math.max(1, lines.length);
  for (let i = 0; i < lines.length; i++) {
    const ang = (i / n) * Math.PI * 2;
    linePositions[lines[i].id] = { x: round3(Math.cos(ang) * R), y: 0, z: round3(Math.sin(ang) * R) };
  }

  const grouped = new Map<string, Array<{ id: string; line_id: string | null }>>();
  for (const a of assets) {
    const key = a.line_id && linePositions[a.line_id] ? a.line_id : '__nolines__';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push({ id: a.id, line_id: a.line_id });
  }

  const assetPositions: Record<string, Pos3> = {};
  for (const l of lines) {
    const list = grouped.get(l.id) || [];
    const lp = linePositions[l.id];
    const m = Math.max(1, list.length);
    for (let j = 0; j < list.length; j++) {
      const ang = (j / m) * Math.PI + 0.4;
      assetPositions[list[j].id] = {
        x: round3(lp.x + Math.cos(ang) * r),
        y: 0,
        z: round3(lp.z + Math.sin(ang) * r),
      };
    }
  }

  const orphans = grouped.get('__nolines__') || [];
  if (orphans.length && lines.length === 0) {
    for (let j = 0; j < orphans.length; j++) {
      assetPositions[orphans[j].id] = { x: 0, y: 0, z: spread(j, orphans.length, 3.2) };
    }
  } else if (orphans.length) {
    const hub = linePositions[lines[0].id] ?? { x: 0, y: 0, z: 0 };
    for (let j = 0; j < orphans.length; j++) {
      const ang = Math.PI * 1.25 + (j / Math.max(1, orphans.length)) * 0.8;
      assetPositions[orphans[j].id] = {
        x: round3(hub.x + Math.cos(ang) * (r * 1.6)),
        y: 0,
        z: round3(hub.z + Math.sin(ang) * (r * 1.6)),
      };
    }
  }

  return { lines: linePositions, assets: assetPositions };
}

export async function runSiteAutolayout(
  userId: string,
  siteId: string,
  mode: 'grid_v1' | 'tree_v1' = 'grid_v1'
): Promise<{ site_id: string; lines_updated: number; assets_updated: number; mode: 'grid_v1' | 'tree_v1' } | null> {
  const siteRes = await query(
    `SELECT ss.id
       FROM sense_sites ss
       JOIN sense_projects sp ON sp.id = ss.project_id
      WHERE ss.id = ? AND sp.user_id = ?
      LIMIT 1`,
    [siteId, userId]
  );
  if (!(siteRes.rows as any[]).length) return null;

  const linesRes = await query(
    `SELECT id, name FROM sense_lines WHERE site_id = ? ORDER BY created_at ASC, name ASC`,
    [siteId]
  );
  const lines = linesRes.rows as Array<{ id: string; name: string }>;

  const assetsRes = await query(
    `SELECT id, line_id, name
       FROM sense_assets
      WHERE site_id = ?
      ORDER BY created_at ASC, name ASC`,
    [siteId]
  );
  const assets = assetsRes.rows as Array<{ id: string; line_id: string | null; name: string }>;

  const { lines: linePos, assets: assetPos } =
    mode === 'tree_v1' ? computeTreeV1Layout(lines, assets) : computeGridV1Layout(lines, assets);

  for (const l of lines) {
    const pos = linePos[l.id];
    await query(`UPDATE sense_lines SET position_json = ?, updated_at = datetime('now') WHERE id = ?`, [
      JSON.stringify(pos),
      l.id,
    ]);
  }

  for (const a of assets) {
    const pos = assetPos[a.id];
    await query(`UPDATE sense_assets SET position_json = ?, updated_at = datetime('now') WHERE id = ?`, [
      JSON.stringify(pos),
      a.id,
    ]);
  }

  return {
    site_id: siteId,
    lines_updated: lines.length,
    assets_updated: assets.length,
    mode,
  };
}
