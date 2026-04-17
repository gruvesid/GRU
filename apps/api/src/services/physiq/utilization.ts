import { query } from '../database';
import { randomUUID } from 'crypto';

export type AssetOperationalState = 'running' | 'idle' | 'fault' | 'maintenance' | 'offline';

function parseTs(ts: string): number {
  const n = Date.parse(ts);
  return Number.isFinite(n) ? n : 0;
}

export async function deriveAssetOperationalState(assetId: string, nowMs = Date.now()): Promise<AssetOperationalState> {
  const faultRes = await query(
    `SELECT COUNT(*) as n
       FROM sense_asset_anomalies
      WHERE asset_id = ? AND status = 'open' AND severity IN ('high','critical')`,
    [assetId]
  );
  const faultN = Number((faultRes.rows as any[])[0]?.n ?? 0);
  if (faultN > 0) return 'fault';

  const lastRes = await query(
    `SELECT MAX(ts) as last_ts FROM sense_asset_readings WHERE asset_id = ?`,
    [assetId]
  );
  const lastTs = (lastRes.rows as any[])[0]?.last_ts as string | null | undefined;
  if (!lastTs) return 'offline';

  const ageMin = (nowMs - parseTs(lastTs)) / 60_000;
  if (ageMin > 30) return 'offline';
  if (ageMin > 12) return 'idle';
  return 'running';
}

async function closeOpenStateRow(assetId: string, tsEndIso: string): Promise<void> {
  await query(
    `UPDATE sense_asset_states
        SET ts_end = ?
      WHERE asset_id = ? AND ts_end IS NULL`,
    [tsEndIso, assetId]
  ).catch(() => {});
}

/** Append a state transition when the derived state changes vs open row. */
export async function syncAssetStateIfChanged(
  assetId: string,
  siteId: string,
  nowIso: string
): Promise<{ state: AssetOperationalState; changed: boolean }> {
  const next = await deriveAssetOperationalState(assetId);
  const openRes = await query(
    `SELECT id, state FROM sense_asset_states WHERE asset_id = ? AND ts_end IS NULL ORDER BY ts_start DESC LIMIT 1`,
    [assetId]
  );
  const open = (openRes.rows as any[])[0] as { id: string; state: string } | undefined;
  if (open && open.state === next) return { state: next, changed: false };

  await closeOpenStateRow(assetId, nowIso);
  await query(
    `INSERT INTO sense_asset_states (id, asset_id, state, ts_start, ts_end, source, details_json)
     VALUES (?, ?, ?, ?, NULL, 'derivation_rule', ?)`,
    [randomUUID(), assetId, next, nowIso, JSON.stringify({ site_id: siteId })]
  );
  return { state: next, changed: true };
}

export type UtilizationBucket = {
  bucket_start: string;
  bucket_size: '1h';
  running_sec: number;
  idle_sec: number;
  fault_sec: number;
  offline_sec: number;
  maintenance_sec: number;
};

/**
 * Roll last N hours into 1h buckets (SQLite-friendly). Coarse but fast for UI.
 */
export async function computeUtilizationBuckets(assetId: string, rangeHours: number): Promise<UtilizationBucket[]> {
  const h = Math.max(1, Math.min(168, rangeHours));
  const buckets: UtilizationBucket[] = [];

  const readingsRes = await query(
    `SELECT ts FROM sense_asset_readings
      WHERE asset_id = ? AND ts >= datetime('now', ?)
      ORDER BY ts ASC`,
    [assetId, `-${h} hours`]
  );
  const readings = (readingsRes.rows as any[]).map((r) => String(r.ts));

  const anomaliesRes = await query(
    `SELECT ts_start, ts_end, severity, status
       FROM sense_asset_anomalies
      WHERE asset_id = ? AND ts_start >= datetime('now', ?)`,
    [assetId, `-${h} hours`]
  );
  const anomalies = anomaliesRes.rows as Array<{ ts_start: string; ts_end: string | null; severity: string; status: string }>;

  const windowStart = Date.now() - h * 3600_000;

  for (let i = 0; i < h; i++) {
    const start = windowStart + i * 3600_000;
    const end = start + 3600_000;
    const isoStart = new Date(start).toISOString();

    const readsIn = readings.filter((ts) => {
      const t = parseTs(ts);
      return t >= start && t < end;
    });
    const faultIn = anomalies.some((a) => {
      if (String(a.status || '') !== 'open') return false;
      const sev = String(a.severity || '');
      if (!['high', 'critical'].includes(sev)) return false;
      const a0 = parseTs(a.ts_start);
      const a1 = a.ts_end ? parseTs(a.ts_end) : Date.now();
      return a0 < end && a1 > start;
    });

    let running_sec = 0;
    let idle_sec = 0;
    let fault_sec = 0;
    let offline_sec = 3600;
    let maintenance_sec = 0;

    if (faultIn) {
      fault_sec = Math.min(3600, 900);
      offline_sec = 3600 - fault_sec;
    } else if (readsIn.length > 0) {
      running_sec = Math.min(3600, readsIn.length * 120);
      idle_sec = Math.max(0, 1800 - running_sec);
      offline_sec = 3600 - running_sec - idle_sec;
    }

    buckets.push({
      bucket_start: isoStart,
      bucket_size: '1h',
      running_sec,
      idle_sec,
      fault_sec,
      offline_sec,
      maintenance_sec,
    });
  }

  return buckets;
}

export async function persistUtilizationBuckets(assetId: string, buckets: UtilizationBucket[]): Promise<void> {
  for (const b of buckets) {
    await query(
      `INSERT INTO sense_asset_utilization (asset_id, bucket_start, bucket_size, running_sec, idle_sec, fault_sec, maintenance_sec, offline_sec)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(asset_id, bucket_size, bucket_start) DO UPDATE SET
         running_sec = excluded.running_sec,
         idle_sec = excluded.idle_sec,
         fault_sec = excluded.fault_sec,
         maintenance_sec = excluded.maintenance_sec,
         offline_sec = excluded.offline_sec`,
      [
        assetId,
        b.bucket_start,
        b.bucket_size,
        b.running_sec,
        b.idle_sec,
        b.fault_sec,
        b.maintenance_sec,
        b.offline_sec,
      ]
    );
  }
}

export type OeeResult = {
  range_days: number;
  availability_pct: number | null;
  performance_pct: number | null;
  quality_pct: number | null;
  oee_pct: number | null;
  notes: string[];
};

export async function computeOeeForAsset(assetId: string, rangeDays: number): Promise<OeeResult> {
  const notes: string[] = [];
  const d = Math.max(1, Math.min(30, rangeDays));

  const assetRes = await query(
    `SELECT design_throughput, design_throughput_unit FROM sense_assets WHERE id = ? LIMIT 1`,
    [assetId]
  );
  const asset = (assetRes.rows as any[])[0] as { design_throughput: number | null; design_throughput_unit: string | null } | undefined;
  const designTp = asset?.design_throughput != null ? Number(asset.design_throughput) : null;

  const hours = Math.min(d * 24, 168);
  const buckets = await computeUtilizationBuckets(assetId, hours);
  const total = buckets.reduce(
    (acc, b) => ({
      run: acc.run + b.running_sec,
      fault: acc.fault + b.fault_sec,
      off: acc.off + b.offline_sec,
      idle: acc.idle + b.idle_sec,
    }),
    { run: 0, fault: 0, off: 0, idle: 0 }
  );
  const denom = total.run + total.fault + total.off + total.idle + 1;
  const availability_pct = ((total.run + total.idle * 0.5) / denom) * 100;

  let performance_pct: number | null = null;
  if (designTp && designTp > 0) {
    const readingsRes = await query(
      `SELECT COUNT(*) as n FROM sense_asset_readings
        WHERE asset_id = ? AND ts >= datetime('now', ?) AND value IS NOT NULL`,
      [assetId, `-${d} days`]
    );
    const n = Number((readingsRes.rows as any[])[0]?.n ?? 0);
    const expected = designTp * d;
    performance_pct = Math.min(100, (n / Math.max(expected, 1)) * 100);
    notes.push('Performance uses reading count vs design_throughput × days (proxy).');
  } else {
    notes.push('Set design_throughput on the asset for performance / OEE.');
  }

  const quality_pct: number | null = null;
  notes.push('Quality term needs a mapped good_units signal — omitted for v1.');

  let oee_pct: number | null = null;
  if (performance_pct != null && quality_pct != null) {
    oee_pct = (availability_pct / 100) * (performance_pct / 100) * (quality_pct / 100) * 100;
  } else if (performance_pct != null) {
    oee_pct = (availability_pct / 100) * (performance_pct / 100) * 100;
    notes.push('OEE = A × P (quality omitted).');
  } else {
    notes.push('OEE not computed without performance inputs.');
  }

  return {
    range_days: d,
    availability_pct: Number(availability_pct.toFixed(2)),
    performance_pct: performance_pct != null ? Number(performance_pct.toFixed(2)) : null,
    quality_pct,
    oee_pct: oee_pct != null ? Number(oee_pct.toFixed(2)) : null,
    notes,
  };
}
