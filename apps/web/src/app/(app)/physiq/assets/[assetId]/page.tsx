'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useApi } from '@/hooks/useApi';
import { ArrowLeft, HardDrive, Thermometer, Activity, History } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from 'recharts';

type AssetDetail = {
  asset: {
    id: string;
    site_id: string;
    line_id: string | null;
    external_id: string | null;
    name: string;
    asset_type: string | null;
    criticality: string | null;
    manufacturer: string | null;
    model: string | null;
    design_throughput?: number | null;
    design_throughput_unit?: string | null;
  };
  stats: {
    tags: number;
    readings: number;
    open_anomalies: number;
  };
  latest_prediction: {
    ts: string;
    model_name: string;
    health_score: number | null;
    failure_risk_bucket: string | null;
  } | null;
  predictions_by_model?: Array<{
    ts: string;
    model_name: string;
    health_score: number | null;
    failure_risk_bucket: string | null;
    features_json?: Record<string, unknown>;
    explanation_json?: Record<string, unknown>;
  }>;
  tags: Array<{
    id: string;
    tag_key: string;
    display_name: string | null;
    unit: string | null;
    data_type: string | null;
    physiq_meta?: Record<string, unknown>;
    latest: {
      tag_id: string;
      ts: string | null;
      value: number | null;
    };
  }>;
  anomalies: Array<{
    id: string;
    ts_start: string;
    ts_end: string | null;
    severity: string;
    score: number | null;
    anomaly_type: string | null;
    details_json: string;
    status: string;
  }>;
};

type ReadingSeries = {
  tag_id: string;
  tag_key: string;
  display_name: string | null;
  unit: string | null;
  points: Array<{ ts: string; value: number | null }>;
};

function physiqModelLabel(modelName: string): string {
  if (modelName === 'heuristic_v1') return 'Heuristic';
  if (modelName === 'feature_aggregate_v1') return 'Feature aggregate';
  return modelName;
}

type TimelineEntry = {
  id: string;
  entry_type: string;
  title: string;
  detail: {
    anomaly_id?: string;
    severity?: string;
    health_score?: number;
    risk_bucket?: string;
    workflow_runs?: Array<{ workflowId: string; runId: string; status: string }>;
  };
  created_at: string;
};

type UtilizationPayload = {
  asset_id: string;
  range_hours: number;
  current_state: string;
  buckets: Array<{
    bucket_start: string;
    bucket_size: string;
    running_sec: number;
    idle_sec: number;
    fault_sec: number;
    offline_sec: number;
    maintenance_sec: number;
  }>;
};

type OeePayload = {
  asset_id: string;
  range_days: number;
  availability_pct: number | null;
  performance_pct: number | null;
  quality_pct: number | null;
  oee_pct: number | null;
  notes: string[];
};

export default function PhysiqAssetPage() {
  const { get, post, apiStream, isReady } = useApi();
  const params = useParams<{ assetId: string }>();
  const [data, setData] = useState<AssetDetail | null>(null);
  const [series, setSeries] = useState<ReadingSeries[]>([]);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [utilization, setUtilization] = useState<UtilizationPayload | null>(null);
  const [oee, setOee] = useState<OeePayload | null>(null);
  const [liveHint, setLiveHint] = useState<string | null>(null);

  const loadOps = useCallback(async () => {
    if (!isReady || !params?.assetId) return;
    try {
      const ur = await get(`/v1/physiq/assets/${params.assetId}/utilization?range_hours=24`);
      if (ur.ok) setUtilization((await ur.json()) as UtilizationPayload);
      const or = await get(`/v1/physiq/assets/${params.assetId}/oee?range_days=7`);
      if (or.ok) setOee((await or.json()) as OeePayload);
    } catch {
      setUtilization(null);
      setOee(null);
    }
  }, [isReady, params?.assetId, get]);

  const fetchAsset = useCallback(async () => {
    if (!isReady || !params?.assetId) return;
    setLoading(true);
    try {
      const res = await get(`/v1/physiq/assets/${params.assetId}`);
      if (res.ok) setData(await res.json());
      const seriesRes = await get(`/v1/physiq/assets/${params.assetId}/readings?limit=40`);
      if (seriesRes.ok) {
        const s = await seriesRes.json();
        setSeries(s.series ?? []);
      }
      const tlRes = await get(`/v1/physiq/assets/${params.assetId}/timeline?limit=40`);
      if (tlRes.ok) {
        const t = await tlRes.json();
        setTimeline(t.entries ?? []);
      }
      await loadOps();
    } finally {
      setLoading(false);
    }
  }, [isReady, params?.assetId, get, loadOps]);

  useEffect(() => {
    void fetchAsset();
  }, [fetchAsset]);

  useEffect(() => {
    const siteId = data?.asset?.site_id;
    const assetId = params?.assetId;
    if (!isReady || !siteId || !assetId) return undefined;
    const ac = new AbortController();
    void (async () => {
      try {
        for await (const ev of apiStream(`/v1/physiq/sites/${siteId}/stream`, { signal: ac.signal })) {
          if (!ev || typeof ev !== 'object') continue;
          const e = ev as Record<string, unknown>;
          if (e.type === 'ping' || e.type === 'connected') continue;
          setLiveHint(`${String(e.type)} · ${new Date().toLocaleTimeString()}`);
          const ids = e.asset_ids as string[] | undefined;
          if (e.type === 'reading' && Array.isArray(ids) && ids.includes(assetId)) {
            void fetchAsset();
          }
          if (e.type === 'anomaly' && e.asset_id === assetId) void fetchAsset();
          if (e.type === 'health_changed' && e.asset_id === assetId) void fetchAsset();
          if (e.type === 'state_changed' && e.asset_id === assetId) void loadOps();
        }
      } catch {
        /* aborted */
      }
    })();
    return () => ac.abort();
  }, [isReady, data?.asset?.site_id, params?.assetId, apiStream, fetchAsset, loadOps]);

  if (loading) return <div className="p-6 text-muted-foreground">Loading asset...</div>;

  if (!data) {
    return (
      <div className="p-6">
        <p className="text-sm text-muted-foreground mb-3">Asset not found.</p>
        <Link href="/physiq">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back to PhysIQ
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div>
        <Link href={`/physiq/sites/${data.asset.site_id}`} className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1 mb-2">
          <ArrowLeft className="h-3 w-3" />
          Back to Site
        </Link>
        <div className="flex items-center gap-2">
          <HardDrive className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">{data.asset.name}</h1>
        </div>
        <p className="text-muted-foreground text-sm mt-0.5">
          {data.asset.asset_type || 'asset'} • external id: {data.asset.external_id || 'n/a'} • criticality: {data.asset.criticality || 'normal'}
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          Latest row (newest):{' '}
          {data.latest_prediction?.health_score != null ? Math.round(data.latest_prediction.health_score) : '—'} health •{' '}
          {data.latest_prediction?.failure_risk_bucket || 'unknown'} risk • {physiqModelLabel(data.latest_prediction?.model_name || '')}
        </p>
        {liveHint && (
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
            Site stream: {liveHint}
          </p>
        )}
      </div>

      {!loading && (
        <div className="rounded-lg border bg-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            <h2 className="font-semibold">Utilisation &amp; OEE</h2>
          </div>
          {utilization && (
            <div className="text-sm space-y-1">
              <p>
                <span className="text-muted-foreground">Derived state:</span>{' '}
                <span className="font-medium capitalize">{utilization.current_state}</span>
                <span className="text-muted-foreground text-xs ml-2">({utilization.range_hours}h window)</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Hourly buckets approximate running / idle / fault time from readings and open high-severity anomalies.
              </p>
            </div>
          )}
          {oee && (
            <div className="text-sm grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-md border p-2">
                <p className="text-[10px] text-muted-foreground uppercase">Availability</p>
                <p className="font-semibold">{oee.availability_pct != null ? `${oee.availability_pct.toFixed(1)}%` : '—'}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[10px] text-muted-foreground uppercase">Performance</p>
                <p className="font-semibold">{oee.performance_pct != null ? `${oee.performance_pct.toFixed(1)}%` : '—'}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[10px] text-muted-foreground uppercase">Quality</p>
                <p className="font-semibold">{oee.quality_pct != null ? `${oee.quality_pct.toFixed(1)}%` : '—'}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[10px] text-muted-foreground uppercase">OEE</p>
                <p className="font-semibold">{oee.oee_pct != null ? `${oee.oee_pct.toFixed(1)}%` : '—'}</p>
              </div>
            </div>
          )}
          {oee?.notes && oee.notes.length > 0 && (
            <ul className="text-[11px] text-muted-foreground list-disc pl-4 space-y-0.5">
              {oee.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
          {data.asset.design_throughput != null && (
            <p className="text-xs text-muted-foreground">
              Design throughput: {data.asset.design_throughput}{' '}
              {data.asset.design_throughput_unit || ''}
            </p>
          )}
          {!utilization && !oee && (
            <p className="text-xs text-muted-foreground">Load utilisation metrics after the asset is saved.</p>
          )}
        </div>
      )}

      {data.predictions_by_model && data.predictions_by_model.length > 0 && (
        <div className="rounded-lg border bg-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            <h2 className="font-semibold">Health models</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Alerts and degradation events use the feature aggregate score when enough telemetry exists (≥20 readings per tag); otherwise
            the heuristic score only.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.predictions_by_model.map((p) => (
              <div key={p.model_name} className="rounded-md border bg-background/40 p-3 space-y-1">
                <p className="text-sm font-medium">{physiqModelLabel(p.model_name)}</p>
                <p className="text-xs text-muted-foreground font-mono">{p.model_name}</p>
                <p className="text-lg font-semibold mt-2">
                  {p.health_score != null ? Math.round(p.health_score) : '—'}{' '}
                  <span className="text-sm font-normal text-muted-foreground">/ 100</span>
                </p>
                <p className="text-xs">
                  Risk: <span className="font-medium capitalize">{p.failure_risk_bucket || '—'}</span>
                </p>
                <p className="text-[11px] text-muted-foreground">{p.ts ? new Date(p.ts).toLocaleString() : '—'}</p>
                {p.model_name === 'feature_aggregate_v1' && p.features_json && typeof p.features_json.max_z === 'number' && (
                  <p className="text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                    max z: {Number(p.features_json.max_z).toFixed(2)} · mean CV:{' '}
                    {typeof p.features_json.mean_cv === 'number' ? Number(p.features_json.mean_cv).toFixed(4) : '—'}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wide">Tags</p>
          <p className="text-2xl font-bold mt-1">{data.stats.tags}</p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wide">Readings</p>
          <p className="text-2xl font-bold mt-1">{data.stats.readings}</p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wide">Open Anomalies</p>
          <p className="text-2xl font-bold mt-1">{data.stats.open_anomalies}</p>
        </div>
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">Latest tag values</h2>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              if (!params?.assetId) return;
              setRunning(true);
              try {
                await post(`/v1/physiq/assets/${params.assetId}/detect-anomalies`, {});
                await post(`/v1/physiq/assets/${params.assetId}/score-health`, {});
                await fetchAsset();
              } finally {
                setRunning(false);
              }
            }}
            disabled={running}
          >
            {running ? 'Detecting...' : 'Run anomaly detection'}
          </Button>
        </div>
        {data.tags.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tags for this asset yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.tags.map((t) => (
              <div key={t.id} className="rounded-md border p-3">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-sm">{t.display_name || t.tag_key}</p>
                  <span className="text-[10px] text-muted-foreground">{t.data_type || 'number'}</span>
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                  key: <span className="font-mono">{t.tag_key}</span>
                </div>
                {t.physiq_meta && Object.keys(t.physiq_meta).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {Object.entries(t.physiq_meta).map(([k, v]) => (
                      <span
                        key={k}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-muted font-mono text-muted-foreground"
                      >
                        {k}: {String(v)}
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-2 flex items-center gap-2">
                  <Thermometer className="h-3 w-3 text-muted-foreground" />
                  <span className="text-sm font-semibold">
                    {t.latest?.value != null ? String(t.latest.value) : '—'} {t.unit || ''}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {t.latest?.ts ? new Date(t.latest.ts).toLocaleString() : 'No readings yet'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <History className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">Activity and automations</h2>
        </div>
        {timeline.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No PhysIQ events yet. Configure Gruveon workflow IDs on the site, then run anomaly detection to trigger automations.
          </p>
        ) : (
          <ul className="space-y-3">
            {timeline.map((e) => (
              <li key={e.id} className="rounded-md border p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">{e.title}</p>
                  <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                    {e.created_at ? new Date(e.created_at).toLocaleString() : ''}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1 font-mono">{e.entry_type}</p>
                {e.detail?.workflow_runs && e.detail.workflow_runs.length > 0 && (
                  <div className="mt-2 text-xs space-y-1">
                    <p className="text-muted-foreground">Workflow runs:</p>
                    {e.detail.workflow_runs.map((w) => (
                      <div key={w.runId} className="flex flex-wrap items-center gap-2">
                        <Link href={`/workflows/${w.workflowId}`} className="text-primary hover:underline font-mono text-[11px]">
                          {w.workflowId.slice(0, 8)}…
                        </Link>
                        <span className="text-muted-foreground">run {w.runId.slice(0, 8)}…</span>
                        <span className="text-[10px] uppercase">{w.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Activity className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">Recent trend (mini charts)</h2>
        </div>
        {series.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reading series available yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {series.map((s) => (
              <div key={s.tag_id} className="rounded-lg border bg-background/50 p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full bg-primary" />
                    <p className="text-sm font-semibold">{s.display_name || s.tag_key}</p>
                  </div>
                  {s.unit && <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{s.unit}</span>}
                </div>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={s.points} margin={{ top: 8, right: 12, bottom: 4, left: -8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                      <XAxis
                        dataKey="ts"
                        tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                        tickFormatter={(v) => {
                          const d = new Date(v);
                          const hh = d.getHours().toString().padStart(2, '0');
                          const mm = d.getMinutes().toString().padStart(2, '0');
                          return `${hh}:${mm}`;
                        }}
                        interval="preserveStartEnd"
                        minTickGap={40}
                        axisLine={{ stroke: 'hsl(var(--border))' }}
                        tickLine={{ stroke: 'hsl(var(--border))' }}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                        axisLine={false}
                        tickLine={false}
                        width={48}
                        domain={['auto', 'auto']}
                        tickFormatter={(v) => typeof v === 'number' ? (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : Number(v.toFixed(1)).toString()) : v}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--popover))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px',
                          padding: '8px 12px',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                        }}
                        labelStyle={{ color: 'hsl(var(--muted-foreground))', fontSize: 11, marginBottom: 4 }}
                        itemStyle={{ color: 'hsl(var(--foreground))', fontSize: 13, fontWeight: 600 }}
                        formatter={(value) => [typeof value === 'number' ? value.toFixed(2) : String(value ?? ''), s.display_name || s.tag_key]}
                        labelFormatter={(label) => new Date(String(label)).toLocaleString()}
                      />
                      <Line
                        type="monotone"
                        dataKey="value"
                        stroke="hsl(var(--primary))"
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4, strokeWidth: 2, fill: 'hsl(var(--primary))' }}
                        connectNulls
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Activity className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">Anomalies</h2>
        </div>
        {data.anomalies.length === 0 ? (
          <p className="text-sm text-muted-foreground">No anomalies detected yet.</p>
        ) : (
          <div className="space-y-2">
            {data.anomalies.map((a) => (
              <div key={a.id} className="rounded-md border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">{a.anomaly_type || 'anomaly'}</p>
                  <span className="text-xs text-muted-foreground">{a.severity}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Score: {a.score != null ? a.score : '—'} • {a.status}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {a.ts_start ? new Date(a.ts_start).toLocaleString() : '—'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

