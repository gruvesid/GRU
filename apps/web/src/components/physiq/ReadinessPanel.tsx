'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { CheckCircle2, Circle, AlertCircle, RefreshCw, Plus, Trash2, Play, Pause } from 'lucide-react';

type ReadinessStep = { step: string; status: 'done' | 'pending' | 'blocked'; detail?: string };
type ColumnMeta = { name: string; data_type: string | null; completeness_pct: number | null };
type TableCandidate = {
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
  columns: ColumnMeta[];
};
type ReadinessReport = {
  project_id: string;
  ready: boolean;
  current_pack_id: string | null;
  industry_suggestion: { pack_id: string | null; label: string | null; confidence: number; reason: string };
  steps: ReadinessStep[];
  tables: TableCandidate[];
  active_bridges: number;
  sites_count: number;
  readings_count: number;
};
type BridgeRow = {
  id: string;
  project_id: string;
  sense_table_id: string;
  sense_table_name?: string;
  site_id: string;
  site_name?: string;
  asset_id: string | null;
  asset_name?: string | null;
  status: string;
  last_synced_at: string | null;
  rows_ingested_total: number;
  last_error: string | null;
  mapping: {
    asset_id_col?: string | null;
    ts_col: string;
    value_col: string;
    tag_key: string | { from_col: string };
    unit?: string | null;
    ts_format?: string;
  } | null;
};
type SiteLite = { id: string; name: string; project_id?: string };

const STEP_LABELS: Record<string, string> = {
  sense_project_exists: 'Sense project exists',
  has_tables_with_timeseries_shape: 'Tables look time-series-shaped',
  industry_selected: 'Industry pack selected',
  at_least_one_bridge_active: 'At least one active bridge',
  first_sync_completed: 'First sync completed',
  readings_threshold_met: 'Readings threshold met (≥20 per tag)',
};

export default function PhysIqReadinessPanel({
  projectId,
  sites,
  onDataChanged,
}: {
  projectId: string;
  sites: SiteLite[];
  onDataChanged?: () => void;
}) {
  const api = useApi();
  const { isReady } = api;
  const [report, setReport] = useState<ReadinessReport | null>(null);
  const [bridges, setBridges] = useState<BridgeRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [lastSyncResult, setLastSyncResult] = useState<string | null>(null);

  // Create-bridge form state
  const [selTableId, setSelTableId] = useState('');
  const [selSiteId, setSelSiteId] = useState('');
  const [selAssetIdCol, setSelAssetIdCol] = useState('');
  const [selTsCol, setSelTsCol] = useState('');
  const [selValueCol, setSelValueCol] = useState('');
  const [selTagKey, setSelTagKey] = useState('');
  const [selUnit, setSelUnit] = useState('');
  const [selTsFormat, setSelTsFormat] = useState<'iso' | 'epoch_ms' | 'epoch_s'>('iso');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const projectSites = useMemo(() => sites.filter((s) => !s.project_id || s.project_id === projectId), [sites, projectId]);

  const fetchAll = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const [r, b] = await Promise.all([
        api.get(`/v1/physiq/projects/${projectId}/readiness`),
        api.get(`/v1/physiq/projects/${projectId}/bridges`),
      ]);
      if (r.ok) setReport((await r.json()) as ReadinessReport);
      if (b.ok) {
        const d = (await b.json()) as { bridges: BridgeRow[] };
        setBridges(d.bridges ?? []);
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, projectId]);

  useEffect(() => {
    if (isReady && projectId) void fetchAll();
  }, [isReady, projectId, fetchAll]);

  const selectedTable = useMemo(
    () => report?.tables.find((t) => t.table_id === selTableId) ?? null,
    [report, selTableId]
  );

  // Autofill form when table is picked, based on candidate_mapping
  useEffect(() => {
    if (!selectedTable) return;
    const m = selectedTable.candidate_mapping;
    if (m.asset_id_col && !selAssetIdCol) setSelAssetIdCol(m.asset_id_col);
    if (m.ts_col && !selTsCol) setSelTsCol(m.ts_col);
    if (m.value_col && !selValueCol) setSelValueCol(m.value_col);
    if (m.value_col && !selTagKey) setSelTagKey(m.value_col);
    if (m.unit && !selUnit) setSelUnit(m.unit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selTableId]);

  const createBridge = async () => {
    setFormError(null);
    if (!selTableId || !selSiteId || !selTsCol || !selValueCol || !selTagKey) {
      setFormError('Pick a table, site, ts column, value column, and tag key.');
      return;
    }
    setCreating(true);
    try {
      const body = {
        sense_table_id: selTableId,
        site_id: selSiteId,
        mapping: {
          asset_id_col: selAssetIdCol || null,
          ts_col: selTsCol,
          value_col: selValueCol,
          tag_key: selTagKey,
          unit: selUnit || null,
          ts_format: selTsFormat,
        },
      };
      const r = await api.post(`/v1/physiq/projects/${projectId}/bridges`, body);
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setFormError((d as any).error || `Create failed (${r.status})`);
        return;
      }
      setShowForm(false);
      setSelTableId('');
      setSelSiteId('');
      setSelAssetIdCol('');
      setSelTsCol('');
      setSelValueCol('');
      setSelTagKey('');
      setSelUnit('');
      await fetchAll();
    } finally {
      setCreating(false);
    }
  };

  const runSync = async (bridgeId: string) => {
    setSyncingId(bridgeId);
    setLastSyncResult(null);
    try {
      const r = await api.post(`/v1/physiq/bridges/${bridgeId}/sync`, {});
      const d = (await r.json()) as any;
      if (r.ok) {
        setLastSyncResult(
          `Sync complete: ${d.readings_written} reading(s) written, ${d.rows_skipped_invalid} invalid row(s) skipped, ${d.rows_skipped_no_asset} unmatched asset(s).`
        );
      } else {
        setLastSyncResult(`Sync failed: ${d.error ?? 'unknown error'}`);
      }
      await fetchAll();
      onDataChanged?.();
    } finally {
      setSyncingId(null);
    }
  };

  const toggleStatus = async (bridgeId: string, current: string) => {
    const newStatus = current === 'active' ? 'paused' : 'active';
    await api.patch(`/v1/physiq/bridges/${bridgeId}`, { status: newStatus });
    await fetchAll();
  };

  const deleteBridge = async (bridgeId: string) => {
    if (!confirm('Delete this bridge? Already-ingested readings will stay.')) return;
    await api.delete(`/v1/physiq/bridges/${bridgeId}`);
    await fetchAll();
  };

  if (!projectId) return null;

  return (
    <div className="rounded-lg border bg-card p-4 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h2 className="font-semibold flex items-center gap-2">
            <Activity /> Sense → PhysIQ Setup
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Turn your Sense tables into live PhysIQ readings. Each bridge maps one table to one PhysIQ site.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchAll} disabled={loading}>
          <RefreshCw className="h-3.5 w-3.5 mr-1" />
          Refresh
        </Button>
      </div>

      {report && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border bg-background/50 p-3 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Readiness</p>
            <ul className="space-y-1">
              {report.steps.map((s) => (
                <li key={s.step} className="flex items-start gap-2 text-xs">
                  {s.status === 'done' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-green-500 mt-0.5 shrink-0" />
                  ) : s.status === 'blocked' ? (
                    <AlertCircle className="h-3.5 w-3.5 text-red-500 mt-0.5 shrink-0" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                  )}
                  <div>
                    <span className={s.status === 'done' ? 'text-foreground' : 'text-muted-foreground'}>
                      {STEP_LABELS[s.step] ?? s.step}
                    </span>
                    {s.detail && <span className="text-muted-foreground ml-1">— {s.detail}</span>}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-md border bg-background/50 p-3 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Candidate tables ({report.tables.length})
            </p>
            {report.tables.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">
                No Sense tables in this project. Go to <a href="/sense" className="text-primary underline">Sense</a> and upload a CSV first.
              </p>
            ) : (
              <div className="space-y-1">
                {report.tables.slice(0, 4).map((t) => (
                  <div key={t.table_id} className="text-xs flex items-center justify-between gap-2">
                    <span className="truncate">
                      <span className="font-medium">{t.table_name}</span>
                      <span className="text-muted-foreground"> · {t.row_count} rows</span>
                    </span>
                    <span
                      className={
                        'px-1.5 py-0.5 rounded text-[10px] ' +
                        (t.score >= 0.8
                          ? 'bg-green-500/20 text-green-700 dark:text-green-400'
                          : t.score >= 0.5
                          ? 'bg-yellow-500/20 text-yellow-700 dark:text-yellow-400'
                          : 'bg-muted text-muted-foreground')
                      }
                    >
                      score {t.score.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {report.industry_suggestion.pack_id && (
              <p className="text-[11px] text-muted-foreground pt-2 border-t">
                Suggested industry: <span className="font-medium text-foreground">{report.industry_suggestion.label}</span>
                <span> ({Math.round(report.industry_suggestion.confidence * 100)}% confidence)</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Existing bridges */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Bridges ({bridges.length})
          </p>
          <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => setShowForm((v) => !v)}>
            <Plus className="h-3 w-3 mr-1" />
            {showForm ? 'Cancel' : 'New bridge'}
          </Button>
        </div>
        {bridges.length === 0 && !showForm && (
          <p className="text-xs text-muted-foreground italic">
            No bridges yet. Click "New bridge" to map a Sense table to a PhysIQ site.
          </p>
        )}
        {bridges.length > 0 && (
          <div className="space-y-2">
            {bridges.map((b) => (
              <div key={b.id} className="rounded-md border p-3 text-xs space-y-1 bg-background/30">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-medium">
                    {b.sense_table_name ?? b.sense_table_id.slice(0, 8)}
                    <span className="text-muted-foreground"> → </span>
                    {b.site_name ?? b.site_id}
                    {b.asset_name && <span className="text-muted-foreground"> / {b.asset_name}</span>}
                  </div>
                  <span
                    className={
                      'px-1.5 py-0.5 rounded text-[10px] ' +
                      (b.status === 'active'
                        ? 'bg-green-500/20 text-green-700 dark:text-green-400'
                        : 'bg-muted text-muted-foreground')
                    }
                  >
                    {b.status}
                  </span>
                </div>
                {b.mapping && (
                  <div className="text-[11px] text-muted-foreground font-mono">
                    {typeof b.mapping.tag_key === 'string' ? b.mapping.tag_key : `from ${b.mapping.tag_key.from_col}`}
                    {b.mapping.unit ? ` (${b.mapping.unit})` : ''} = {b.mapping.value_col} @ {b.mapping.ts_col}
                    {b.mapping.asset_id_col ? ` · asset via ${b.mapping.asset_id_col}` : ''}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <div className="text-[11px] text-muted-foreground">
                    {b.rows_ingested_total} readings ingested
                    {b.last_synced_at && ` · last sync ${b.last_synced_at}`}
                    {b.last_error && <span className="text-red-500"> · error: {b.last_error.slice(0, 60)}</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      disabled={syncingId === b.id || b.status !== 'active'}
                      onClick={() => runSync(b.id)}
                    >
                      {syncingId === b.id ? 'Syncing…' : 'Sync now'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2"
                      title={b.status === 'active' ? 'Pause' : 'Resume'}
                      onClick={() => toggleStatus(b.id, b.status)}
                    >
                      {b.status === 'active' ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-red-500 hover:text-red-600"
                      title="Delete"
                      onClick={() => deleteBridge(b.id)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        {lastSyncResult && (
          <p className="text-[11px] text-muted-foreground mt-2 border-l-2 border-primary pl-2">{lastSyncResult}</p>
        )}
      </div>

      {/* New-bridge form */}
      {showForm && (
        <div className="rounded-md border border-dashed p-3 space-y-2 bg-muted/20">
          <p className="text-xs font-semibold">Map a Sense table to a PhysIQ site</p>

          <div className="grid sm:grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] text-muted-foreground">Sense table</label>
              <select
                className="w-full px-2 py-1.5 rounded-md border bg-background text-xs"
                value={selTableId}
                onChange={(e) => setSelTableId(e.target.value)}
              >
                <option value="">— pick one —</option>
                {report?.tables.map((t) => (
                  <option key={t.table_id} value={t.table_id}>
                    {t.table_name} ({t.row_count} rows, score {t.score.toFixed(2)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">PhysIQ site</label>
              <select
                className="w-full px-2 py-1.5 rounded-md border bg-background text-xs"
                value={selSiteId}
                onChange={(e) => setSelSiteId(e.target.value)}
              >
                <option value="">— pick one —</option>
                {projectSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedTable && (
            <p className="text-[10px] text-muted-foreground">
              Columns in <span className="font-mono">{selectedTable.table_name}</span>:{' '}
              {selectedTable.columns.map((c) => `${c.name}(${c.data_type ?? '?'})`).join(', ')}
            </p>
          )}

          <div className="grid sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-muted-foreground">asset_id_col (optional)</label>
              <input
                className="w-full px-2 py-1.5 rounded-md border bg-background text-xs font-mono"
                placeholder="e.g. device_id"
                value={selAssetIdCol}
                onChange={(e) => setSelAssetIdCol(e.target.value)}
              />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">ts_col *</label>
              <input
                className="w-full px-2 py-1.5 rounded-md border bg-background text-xs font-mono"
                placeholder="e.g. recorded_at"
                value={selTsCol}
                onChange={(e) => setSelTsCol(e.target.value)}
              />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">value_col *</label>
              <input
                className="w-full px-2 py-1.5 rounded-md border bg-background text-xs font-mono"
                placeholder="e.g. temperature_c"
                value={selValueCol}
                onChange={(e) => setSelValueCol(e.target.value)}
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-muted-foreground">tag_key *</label>
              <input
                className="w-full px-2 py-1.5 rounded-md border bg-background text-xs font-mono"
                placeholder="e.g. temperature"
                value={selTagKey}
                onChange={(e) => setSelTagKey(e.target.value)}
              />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">unit</label>
              <input
                className="w-full px-2 py-1.5 rounded-md border bg-background text-xs font-mono"
                placeholder="e.g. °C"
                value={selUnit}
                onChange={(e) => setSelUnit(e.target.value)}
              />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">ts_format</label>
              <select
                className="w-full px-2 py-1.5 rounded-md border bg-background text-xs"
                value={selTsFormat}
                onChange={(e) => setSelTsFormat(e.target.value as 'iso' | 'epoch_ms' | 'epoch_s')}
              >
                <option value="iso">ISO string</option>
                <option value="epoch_ms">Epoch milliseconds</option>
                <option value="epoch_s">Epoch seconds</option>
              </select>
            </div>
          </div>

          {formError && <p className="text-xs text-red-500">{formError}</p>}

          <div className="flex items-center gap-2">
            <Button size="sm" onClick={createBridge} disabled={creating}>
              {creating ? 'Creating…' : 'Create bridge'}
            </Button>
            <p className="text-[11px] text-muted-foreground">
              You'll be able to sync right after creation.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function Activity() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 text-primary"
    >
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
  );
}
