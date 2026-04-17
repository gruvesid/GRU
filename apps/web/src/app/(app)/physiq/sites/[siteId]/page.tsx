'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useApi } from '@/hooks/useApi';
import { Activity, ArrowLeft, Factory, Gauge, Globe, HardDrive, LayoutGrid, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SiteLayout3DView } from '@/components/physiq/SiteLayout3DView';
import { DiagramExtractionOverlay } from '@/components/physiq/DiagramExtractionOverlay';

type SiteLine = {
  id: string;
  name: string;
  type: string | null;
};

type SiteAsset = {
  id: string;
  line_id: string | null;
  external_id: string | null;
  name: string;
  asset_type: string | null;
  criticality: string | null;
  manufacturer: string | null;
  model: string | null;
  health_score: number | null;
  risk_bucket: string | null;
};

type SiteDetail = {
  site: {
    id: string;
    name: string;
    industry: string | null;
    time_zone: string | null;
    location: string | null;
  };
  stats: {
    assets: number;
    tags: number;
    readings: number;
    open_anomalies: number;
  };
  lines: SiteLine[];
  assets: SiteAsset[];
};

type OrbitAgent = {
  id: string;
  name: string;
  description?: string | null;
  status?: string;
};

type LayoutPos = { x: number; y: number; z: number };

type CosmosSiteLayout = {
  site: { id: string; name: string; industry: string | null };
  lines: Array<{ id: string; name: string; type: string | null; position: LayoutPos }>;
  assets: Array<{
    id: string;
    name: string;
    asset_type: string | null;
    line_id: string | null;
    health_score?: number | null;
    position: LayoutPos;
  }>;
};

type VisionDiagramLite = {
  id: string;
  project_name?: string | null;
  original_filename?: string | null;
  ocr_status?: string | null;
  created_at?: string | null;
};

type LayoutExtractionRow = {
  id: string;
  diagram_id: string;
  project_id?: string | null;
  status: string;
  created_at: string;
  original_filename?: string | null;
  ocr_status?: string | null;
};

type ExtractionMatch = {
  asset_id: string;
  asset_name: string;
  matched_text: string | null;
  confidence: number;
  approved?: boolean;
  source?: string;
  position: { x: number; y: number; z: number };
  bbox?: [number, number, number, number] | null;
};

export default function PhysiqSitePage() {
  const api = useApi();
  const { isReady } = api;
  const params = useParams<{ siteId: string }>();
  const [data, setData] = useState<SiteDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [agents, setAgents] = useState<OrbitAgent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>('');
  const [agentSettings, setAgentSettings] = useState({
    orbit_agent_id: '',
    orbit_api_key: '',
    orbit_api_key_id: '',
    ask_button_label: 'Ask AI',
    orbit_workflow_ids_on_anomaly: '',
    orbit_workflow_ids_on_health_degraded: '',
    orbit_workflow_ids_physiq: '',
  });
  const [savingAgent, setSavingAgent] = useState(false);
  const [enablingAsk, setEnablingAsk] = useState(false);
  const [autolayouting, setAutolayouting] = useState(false);
  const [autolayoutMsg, setAutolayoutMsg] = useState<string>('');
  const [cosmosLayout, setCosmosLayout] = useState<CosmosSiteLayout | null>(null);
  const [layoutLoading, setLayoutLoading] = useState(false);
  const [visionDiagrams, setVisionDiagrams] = useState<VisionDiagramLite[]>([]);
  const [selectedDiagramId, setSelectedDiagramId] = useState('');
  const [diagramApplying, setDiagramApplying] = useState(false);
  const [diagramMsg, setDiagramMsg] = useState('');
  const [layoutExtractions, setLayoutExtractions] = useState<LayoutExtractionRow[]>([]);
  const [selectedExtractionId, setSelectedExtractionId] = useState('');
  const [selectedExtractionMatches, setSelectedExtractionMatches] = useState<ExtractionMatch[]>([]);
  const [selectedExtractionProjectId, setSelectedExtractionProjectId] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);
  const [applySaving, setApplySaving] = useState(false);
  const [selectedMatchRow, setSelectedMatchRow] = useState(-1);
  const [requireRecentReadings, setRequireRecentReadings] = useState(false);
  const [planValidation, setPlanValidation] = useState<{
    valid: boolean;
    score: number;
    issues: Array<{ severity: string; code: string; message: string; asset_id?: string }>;
    approved_count: number;
    checked_count: number;
  } | null>(null);
  const [planValidating, setPlanValidating] = useState(false);
  const [build3dSaving, setBuild3dSaving] = useState(false);

  useEffect(() => {
    const run = async () => {
      if (!isReady || !params?.siteId) return;
      setLoading(true);
      try {
        const res = await api.get(`/v1/physiq/sites/${params.siteId}`);
        if (res.ok) setData(await res.json());
        const ares = await api.get('/v1/physiq/orbit-agents');
        if (ares.ok) {
          const ad = await ares.json();
          setAgents(ad.agents ?? []);
        }
        const sres = await api.get(`/v1/physiq/sites/${params.siteId}/agent-settings`);
        if (sres.ok) {
          const sd = await sres.json();
          setSelectedAgentId(sd.orbit_agent_id || '');
          setAgentSettings({
            orbit_agent_id: sd.orbit_agent_id || '',
            orbit_api_key: sd.orbit_api_key || '',
            orbit_api_key_id: sd.orbit_api_key_id || '',
            ask_button_label: sd.ask_button_label || 'Ask AI',
            orbit_workflow_ids_on_anomaly: (sd.orbit_workflow_ids_on_anomaly as string) || '',
            orbit_workflow_ids_on_health_degraded: (sd.orbit_workflow_ids_on_health_degraded as string) || '',
            orbit_workflow_ids_physiq: (sd.orbit_workflow_ids_physiq as string) || '',
          });
        }
      } finally {
        setLoading(false);
      }
    };
    run();
  }, [isReady, params?.siteId]);

  useEffect(() => {
    if (!isReady || !params?.siteId || !data) return;
    let cancelled = false;
    (async () => {
      setLayoutLoading(true);
      try {
        const res = await api.get(`/v1/physiq/cosmos/sites/${encodeURIComponent(params.siteId)}/layout`);
        if (!cancelled && res.ok) setCosmosLayout((await res.json()) as CosmosSiteLayout);
      } finally {
        if (!cancelled) setLayoutLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- api.get is stable; including `api` retriggers every render
  }, [isReady, params?.siteId, data?.site.id]);

  useEffect(() => {
    if (!isReady || !params?.siteId || !data) return;
    let cancelled = false;
    (async () => {
      const [dRes, xRes] = await Promise.all([
        api.get('/v1/physiq/layout/vision-diagrams?limit=20'),
        api.get(`/v1/physiq/sites/${params.siteId}/layout/extractions`),
      ]);
      if (!cancelled && dRes.ok) {
        const d = await dRes.json();
        const items = (d.diagrams ?? []) as VisionDiagramLite[];
        setVisionDiagrams(items);
        if (!selectedDiagramId && items.length > 0) setSelectedDiagramId(items[0].id);
      }
      if (!cancelled && xRes.ok) {
        const x = await xRes.json();
        const rows = (x.extractions ?? []) as LayoutExtractionRow[];
        setLayoutExtractions(rows);
        if (!selectedExtractionId && rows.length > 0) setSelectedExtractionId(rows[0].id);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, params?.siteId, data?.site.id]);

  useEffect(() => {
    if (!isReady || !selectedExtractionId) {
      setSelectedExtractionMatches([]);
      setSelectedExtractionProjectId('');
      return;
    }
    let cancelled = false;
    (async () => {
      const r = await api.get(`/v1/physiq/layout/extractions/${selectedExtractionId}`);
      if (!cancelled && r.ok) {
        const d = await r.json();
        setSelectedExtractionMatches((d.matches ?? []) as ExtractionMatch[]);
        setSelectedExtractionProjectId(String(d.extraction?.project_id ?? ''));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isReady, selectedExtractionId]);

  useEffect(() => {
    setPlanValidation(null);
    setSelectedMatchRow(-1);
  }, [selectedExtractionId]);

  if (loading) {
    return <div className="p-6 text-muted-foreground">Loading site...</div>;
  }

  if (!data) {
    return (
      <div className="p-6">
        <p className="text-sm text-muted-foreground mb-3">Site not found.</p>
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
      <div className="flex items-center justify-between">
        <div>
          <Link href="/physiq" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1 mb-2">
            <ArrowLeft className="h-3 w-3" />
            Back to PhysIQ
          </Link>
          <div className="flex items-center gap-2">
            <Factory className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">{data.site.name}</h1>
          </div>
          <p className="text-muted-foreground text-sm mt-0.5">
            {data.site.industry || 'Industry not specified'} • {data.site.location || 'Location not set'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={autolayouting}
            onClick={async () => {
              if (!params?.siteId) return;
              setAutolayouting(true);
              setAutolayoutMsg('');
              try {
                const r = await api.post(`/v1/physiq/sites/${params.siteId}/autolayout`, {});
                if (r.ok) {
                  const d = await r.json();
                  const linesU = d.lines_updated ?? 0;
                  const assetsU = d.assets_updated ?? 0;
                  setAutolayoutMsg(`Autolayout updated ${linesU} line(s), ${assetsU} asset(s). See coordinates below.`);
                  setLayoutLoading(true);
                  try {
                    const lr = await api.get(`/v1/physiq/cosmos/sites/${encodeURIComponent(params.siteId)}/layout`);
                    if (lr.ok) setCosmosLayout((await lr.json()) as CosmosSiteLayout);
                  } finally {
                    setLayoutLoading(false);
                  }
                } else {
                  setAutolayoutMsg('Autolayout failed.');
                }
              } finally {
                setAutolayouting(false);
              }
            }}
          >
            {autolayouting ? 'Auto-layout…' : 'Run auto-layout'}
          </Button>
          <Link
            href={`/cosmos?planet=physiq&site=${data.site.id}`}
            title="Cosmos industry map + bottom-right 3D site layout preview (same coordinates as tables below)"
          >
            <Button size="sm" variant="outline">
              <Globe className="h-4 w-4 mr-1" />
              Open in Cosmos
            </Button>
          </Link>
        </div>
      </div>
      {autolayoutMsg ? <p className="text-xs text-muted-foreground -mt-3">{autolayoutMsg}</p> : null}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wide">Assets</p>
          <p className="text-2xl font-bold mt-1">{data.stats.assets}</p>
        </div>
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

      <div className="rounded-lg border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-primary" />
            <div>
              <h2 className="font-semibold">3D layout (Phase 4)</h2>
              <p className="text-[11px] text-muted-foreground mt-0.5 max-w-xl">
                Coordinates are stored for Cosmos and integrations (<code className="text-[10px]">GET /v1/physiq/cosmos/sites/…/layout</code>). The Cosmos view still shows the industry planet map; use this table to confirm autolayout.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={layoutLoading}
            onClick={async () => {
              if (!params?.siteId) return;
              setLayoutLoading(true);
              try {
                const res = await api.get(`/v1/physiq/cosmos/sites/${encodeURIComponent(params.siteId)}/layout`);
                if (res.ok) setCosmosLayout((await res.json()) as CosmosSiteLayout);
              } finally {
                setLayoutLoading(false);
              }
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${layoutLoading ? 'animate-spin' : ''}`} />
            {layoutLoading ? 'Loading…' : 'Refresh layout'}
          </Button>
        </div>
        {!cosmosLayout && !layoutLoading ? (
          <p className="text-xs text-muted-foreground">No layout payload yet.</p>
        ) : layoutLoading && !cosmosLayout ? (
          <p className="text-xs text-muted-foreground">Loading layout…</p>
        ) : cosmosLayout ? (
          <div className="space-y-4 text-sm">
            {cosmosLayout.lines.length === 0 && cosmosLayout.assets.length === 0 ? (
              <p className="text-xs text-muted-foreground">This site has no lines or assets in the layout response.</p>
            ) : null}
            {cosmosLayout.lines.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Lines</p>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b bg-muted/40 text-left">
                        <th className="p-2 font-medium">Name</th>
                        <th className="p-2 font-medium">Type</th>
                        <th className="p-2 font-mono">x</th>
                        <th className="p-2 font-mono">y</th>
                        <th className="p-2 font-mono">z</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cosmosLayout.lines.map((l) => (
                        <tr key={l.id} className="border-b border-border/60 last:border-0">
                          <td className="p-2">{l.name}</td>
                          <td className="p-2 text-muted-foreground">{l.type ?? '—'}</td>
                          <td className="p-2 font-mono">{l.position.x}</td>
                          <td className="p-2 font-mono">{l.position.y}</td>
                          <td className="p-2 font-mono">{l.position.z}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {cosmosLayout.assets.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Assets</p>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b bg-muted/40 text-left">
                        <th className="p-2 font-medium">Name</th>
                        <th className="p-2 font-medium">Type</th>
                        <th className="p-2 font-mono">x</th>
                        <th className="p-2 font-mono">y</th>
                        <th className="p-2 font-mono">z</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cosmosLayout.assets.map((a) => (
                        <tr key={a.id} className="border-b border-border/60 last:border-0">
                          <td className="p-2">{a.name}</td>
                          <td className="p-2 text-muted-foreground">{a.asset_type ?? '—'}</td>
                          <td className="p-2 font-mono">{a.position.x}</td>
                          <td className="p-2 font-mono">{a.position.y}</td>
                          <td className="p-2 font-mono">{a.position.z}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {cosmosLayout.assets.length > 0 || cosmosLayout.lines.length > 0 ? (
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Full plant 3D diagram</p>
                <SiteLayout3DView layout={cosmosLayout} />
              </div>
            ) : null}
            <div className="rounded-md border p-3 space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Phase 5 — Apply from Vision diagram</p>
              <p className="text-[11px] text-muted-foreground">
                Pick a Vision diagram with completed OCR, create a review draft, validate it against site assets, then generate the
                3D layout from approved rows.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className="h-8 rounded-md border bg-background px-2 text-xs min-w-[280px]"
                  value={selectedDiagramId}
                  onChange={(e) => setSelectedDiagramId(e.target.value)}
                >
                  {visionDiagrams.length === 0 ? <option value="">No Vision diagrams found</option> : null}
                  {visionDiagrams.map((d) => (
                    <option key={d.id} value={d.id}>
                      {(d.original_filename || d.id)} ({d.ocr_status || 'pending'})
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!selectedDiagramId || diagramApplying}
                  onClick={async () => {
                    if (!params?.siteId || !selectedDiagramId) return;
                    setDiagramApplying(true);
                    setDiagramMsg('');
                    try {
                      const res = await api.post(`/v1/physiq/sites/${params.siteId}/layout/from-diagram`, {
                        diagram_id: selectedDiagramId,
                        apply: false,
                      });
                      const out = await res.json();
                      if (res.ok) {
                        setDiagramMsg(
                          `Draft extraction ready (${out.assets_total ?? 0} assets, avg confidence ${out.confidence_avg ?? 0}). Review and apply below.`
                        );
                        if (out.extraction_id) setSelectedExtractionId(String(out.extraction_id));
                        const x = await api.get(`/v1/physiq/sites/${params.siteId}/layout/extractions`);
                        if (x.ok) {
                          const rows = ((await x.json()).extractions ?? []) as LayoutExtractionRow[];
                          setLayoutExtractions(rows);
                        }
                      } else {
                        setDiagramMsg(out.error || 'Apply from diagram failed.');
                      }
                    } finally {
                      setDiagramApplying(false);
                    }
                  }}
                >
                  {diagramApplying ? 'Building draft…' : 'Create review draft'}
                </Button>
              </div>
              {diagramMsg ? <p className="text-xs text-muted-foreground">{diagramMsg}</p> : null}
              {layoutExtractions.length > 0 ? (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b bg-muted/40 text-left">
                        <th className="p-2 font-medium">When</th>
                        <th className="p-2 font-medium">Diagram</th>
                        <th className="p-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {layoutExtractions.slice(0, 6).map((x) => (
                        <tr key={x.id} className="border-b border-border/60 last:border-0">
                          <td className="p-2 text-muted-foreground">{new Date(x.created_at).toLocaleString()}</td>
                          <td className="p-2">{x.original_filename || x.diagram_id}</td>
                          <td className="p-2">{x.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {layoutExtractions.length > 0 && (
                <div className="space-y-2 rounded-md border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-xs text-muted-foreground">Review extraction</label>
                    <select
                      className="h-8 rounded-md border bg-background px-2 text-xs min-w-[260px]"
                      value={selectedExtractionId}
                      onChange={(e) => setSelectedExtractionId(e.target.value)}
                    >
                      {layoutExtractions.map((x) => (
                        <option key={x.id} value={x.id}>
                          {(x.original_filename || x.diagram_id)} · {x.status}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!selectedExtractionId || reviewSaving}
                      onClick={async () => {
                        if (!selectedExtractionId) return;
                        setReviewSaving(true);
                        try {
                          await api.patch(`/v1/physiq/layout/extractions/${selectedExtractionId}`, {
                            matches: selectedExtractionMatches,
                          });
                          setPlanValidation(null);
                          const x = await api.get(`/v1/physiq/sites/${params.siteId}/layout/extractions`);
                          if (x.ok) setLayoutExtractions(((await x.json()).extractions ?? []) as LayoutExtractionRow[]);
                        } finally {
                          setReviewSaving(false);
                        }
                      }}
                    >
                      {reviewSaving ? 'Saving…' : 'Save review'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!selectedExtractionId || planValidating}
                      onClick={async () => {
                        if (!selectedExtractionId || !params?.siteId) return;
                        setPlanValidating(true);
                        try {
                          const r = await api.post(
                            `/v1/physiq/sites/${params.siteId}/layout/extractions/${selectedExtractionId}/validate`,
                            { require_recent_readings: requireRecentReadings }
                          );
                          const out = await r.json();
                          if (r.ok) {
                            setPlanValidation(out.validation ?? null);
                            setDiagramMsg(
                              out.validation?.valid
                                ? 'Plan matches system checks — you can generate the 3D layout.'
                                : 'Plan vs system validation failed — fix issues below or adjust approvals.'
                            );
                          } else {
                            setPlanValidation(null);
                            setDiagramMsg(typeof out.error === 'string' ? out.error : 'Validation request failed.');
                          }
                        } finally {
                          setPlanValidating(false);
                        }
                      }}
                    >
                      {planValidating ? 'Validating…' : 'Validate vs system'}
                    </Button>
                    <Button
                      size="sm"
                      disabled={!selectedExtractionId || !planValidation?.valid || build3dSaving}
                      onClick={async () => {
                        if (!selectedExtractionId || !params?.siteId) return;
                        setBuild3dSaving(true);
                        try {
                          const r = await api.post(
                            `/v1/physiq/sites/${params.siteId}/layout/extractions/${selectedExtractionId}/validate-and-build-3d`,
                            { require_recent_readings: requireRecentReadings }
                          );
                          const out = await r.json();
                          if (r.ok) {
                            setPlanValidation(out.validation ?? null);
                            if (out.layout) setCosmosLayout(out.layout as CosmosSiteLayout);
                            setDiagramMsg(
                              `Validated and applied ${out.assets_applied ?? 0} asset positions — 3D layout updated.`
                            );
                            const x = await api.get(`/v1/physiq/sites/${params.siteId}/layout/extractions`);
                            if (x.ok) setLayoutExtractions(((await x.json()).extractions ?? []) as LayoutExtractionRow[]);
                          } else if (r.status === 409 && out.validation) {
                            setPlanValidation(out.validation);
                            setDiagramMsg(out.error || 'Validation failed before 3D build.');
                          } else {
                            setDiagramMsg(typeof out.error === 'string' ? out.error : 'Build failed.');
                          }
                        } finally {
                          setBuild3dSaving(false);
                        }
                      }}
                    >
                      {build3dSaving ? 'Building…' : 'Generate 3D (validated)'}
                    </Button>
                    <Button
                      size="sm"
                      disabled={!selectedExtractionId || applySaving}
                      onClick={async () => {
                        if (!selectedExtractionId || !params?.siteId) return;
                        setApplySaving(true);
                        try {
                          const r = await api.post(`/v1/physiq/layout/extractions/${selectedExtractionId}/apply`, {});
                          const out = await r.json();
                          if (r.ok) {
                            setDiagramMsg(`Applied ${out.assets_applied ?? 0} approved assets from review.`);
                            const lr = await api.get(`/v1/physiq/cosmos/sites/${encodeURIComponent(params.siteId)}/layout`);
                            if (lr.ok) setCosmosLayout((await lr.json()) as CosmosSiteLayout);
                            const x = await api.get(`/v1/physiq/sites/${params.siteId}/layout/extractions`);
                            if (x.ok) setLayoutExtractions(((await x.json()).extractions ?? []) as LayoutExtractionRow[]);
                          }
                        } finally {
                          setApplySaving(false);
                        }
                      }}
                    >
                      {applySaving ? 'Applying…' : 'Apply approved'}
                    </Button>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={requireRecentReadings}
                      onChange={(e) => {
                        setRequireRecentReadings(e.target.checked);
                        setPlanValidation(null);
                      }}
                    />
                    Require live readings (48h) for each approved asset
                  </label>
                  {planValidation ? (
                    <div
                      className={`rounded-md border px-3 py-2 text-xs ${
                        planValidation.valid ? 'border-emerald-600/50 bg-emerald-950/20' : 'border-amber-600/50 bg-amber-950/20'
                      }`}
                    >
                      <p className="font-medium">
                        Validation: {planValidation.valid ? 'passed' : 'failed'} · score {Number(planValidation.score ?? 0).toFixed(2)}{' '}
                        · {planValidation.checked_count}/{planValidation.approved_count} approved rows checked
                      </p>
                      {planValidation.issues?.length ? (
                        <ul className="mt-1 list-disc pl-4 text-muted-foreground space-y-0.5">
                          {planValidation.issues.map((it, i) => (
                            <li key={`${it.code}-${i}`}>
                              <span className={it.severity === 'error' ? 'text-amber-200' : ''}>[{it.severity}]</span> {it.message}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}
                  {selectedExtractionMatches.length > 0 ? (
                    <div className="space-y-2">
                      {selectedExtractionProjectId && selectedExtractionId ? (
                        <div className="rounded-md border bg-background/30 p-2">
                          <p className="text-[11px] text-muted-foreground mb-1">
                            Diagram overlay — click a box to highlight the row; drag to move it. Approved OCR boxes are matched
                            one time each and update x/z from the bbox center.
                          </p>
                          <div className="max-h-[340px] overflow-auto rounded border bg-black/30 p-1">
                            <DiagramExtractionOverlay
                              src={`/v1/vision/projects/${encodeURIComponent(selectedExtractionProjectId)}/diagrams/${encodeURIComponent(
                                layoutExtractions.find((x) => x.id === selectedExtractionId)?.diagram_id || ''
                              )}/image`}
                              alt="Diagram preview"
                              matches={selectedExtractionMatches}
                              selectedIndex={selectedMatchRow}
                              onSelectIndex={setSelectedMatchRow}
                              onMatchesChange={(next) => {
                                setSelectedExtractionMatches(next as ExtractionMatch[]);
                                setPlanValidation(null);
                              }}
                            />
                          </div>
                        </div>
                      ) : null}
                      <div className="overflow-x-auto rounded-md border">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b bg-muted/40 text-left">
                              <th className="p-2 font-medium">Use</th>
                              <th className="p-2 font-medium">Asset</th>
                              <th className="p-2 font-medium">Matched text</th>
                              <th className="p-2 font-medium">Conf.</th>
                              <th className="p-2 font-mono">x</th>
                              <th className="p-2 font-mono">y</th>
                              <th className="p-2 font-mono">z</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedExtractionMatches.map((m, idx) => (
                              <tr
                                key={`${m.asset_id}-${idx}`}
                                className={`border-b border-border/60 last:border-0 cursor-pointer ${
                                  idx === selectedMatchRow ? 'bg-muted/60' : ''
                                }`}
                                onClick={() => setSelectedMatchRow(idx)}
                              >
                                <td className="p-2" onClick={(e) => e.stopPropagation()}>
                                  <input
                                    type="checkbox"
                                    checked={m.approved !== false}
                                    onChange={(e) => {
                                      setPlanValidation(null);
                                      setSelectedExtractionMatches((prev) =>
                                        prev.map((p, i) => (i === idx ? { ...p, approved: e.target.checked } : p))
                                      );
                                    }}
                                  />
                                </td>
                                <td className="p-2">{m.asset_name}</td>
                                <td className="p-2 text-muted-foreground">{m.matched_text || '—'}</td>
                                <td className="p-2">{Number(m.confidence ?? 0).toFixed(2)}</td>
                                {(['x', 'y', 'z'] as const).map((axis) => (
                                  <td key={axis} className="p-2">
                                    <input
                                      className="w-16 rounded border bg-background px-1 py-0.5 font-mono"
                                      value={m.position?.[axis] ?? 0}
                                      onChange={(e) => {
                                        setPlanValidation(null);
                                        setSelectedExtractionMatches((prev) =>
                                          prev.map((p, i) =>
                                            i === idx
                                              ? {
                                                  ...p,
                                                  position: {
                                                    ...p.position,
                                                    [axis]: Number(e.target.value),
                                                  },
                                                }
                                              : p
                                          )
                                        );
                                      }}
                                    />
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">No matches loaded for this extraction.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <div className="rounded-lg border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Orbit Agent for this site</h2>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={enablingAsk}
              onClick={async () => {
                if (!params?.siteId) return;
                setEnablingAsk(true);
                try {
                  const res = await api.post(`/v1/physiq/sites/${params.siteId}/enable-ask-agent`, {});
                  if (res.ok) {
                    const d = await res.json();
                    setSelectedAgentId(d.orbit_agent_id || '');
                    setAgentSettings((s) => ({
                      ...s,
                      orbit_agent_id: d.orbit_agent_id || '',
                      orbit_api_key: d.api_key || '',
                      orbit_api_key_id: d.key_id || '',
                    }));
                    const ares = await api.get('/v1/physiq/orbit-agents');
                    if (ares.ok) {
                      const ad = await ares.json();
                      setAgents(ad.agents ?? []);
                    }
                  }
                } finally {
                  setEnablingAsk(false);
                }
              }}
            >
              {enablingAsk ? 'Enabling...' : 'Enable Ask Agent'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={savingAgent}
              onClick={async () => {
                if (!params?.siteId) return;
                setSavingAgent(true);
                try {
                  await api.patch(`/v1/physiq/sites/${params.siteId}/agent-settings`, {
                    orbit_agent_id: selectedAgentId || null,
                    orbit_workflow_ids_on_anomaly: agentSettings.orbit_workflow_ids_on_anomaly || null,
                    orbit_workflow_ids_on_health_degraded: agentSettings.orbit_workflow_ids_on_health_degraded || null,
                    orbit_workflow_ids_physiq: agentSettings.orbit_workflow_ids_physiq || null,
                  });
                  const sres = await api.get(`/v1/physiq/sites/${params.siteId}/agent-settings`);
                  if (sres.ok) {
                    const sd = await sres.json();
                    setAgentSettings({
                      orbit_agent_id: sd.orbit_agent_id || '',
                      orbit_api_key: sd.orbit_api_key || '',
                      orbit_api_key_id: sd.orbit_api_key_id || '',
                      ask_button_label: sd.ask_button_label || 'Ask AI',
                      orbit_workflow_ids_on_anomaly: (sd.orbit_workflow_ids_on_anomaly as string) || '',
                      orbit_workflow_ids_on_health_degraded: (sd.orbit_workflow_ids_on_health_degraded as string) || '',
                      orbit_workflow_ids_physiq: (sd.orbit_workflow_ids_physiq as string) || '',
                    });
                  }
                } finally {
                  setSavingAgent(false);
                }
              }}
            >
              {savingAgent ? 'Saving...' : 'Save agent'}
            </Button>
          </div>
        </div>
        <select
          className="w-full px-3 py-2 rounded-md border bg-background text-sm"
          value={selectedAgentId}
          onChange={(e) => setSelectedAgentId(e.target.value)}
        >
          <option value="">No agent selected</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">
          This follows the same Orbit-agent pattern used in Sense/Pulse and enables consistent agent reuse across apps.
        </p>

        <div className="rounded-lg border border-dashed p-3 space-y-2">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Gruveon workflows (automations)</p>
          <p className="text-[11px] text-muted-foreground">
            Comma-separated workflow IDs from <span className="font-mono">/workflows</span>. On new anomaly → first field; on health degradation → second; third is fallback when the others are empty.
          </p>
          <label className="block text-xs text-muted-foreground">On new anomaly</label>
          <input
            className="w-full px-3 py-2 rounded-md border bg-background text-sm font-mono"
            placeholder="wf-id-1, wf-id-2"
            value={agentSettings.orbit_workflow_ids_on_anomaly}
            onChange={(e) => setAgentSettings((s) => ({ ...s, orbit_workflow_ids_on_anomaly: e.target.value }))}
          />
          <label className="block text-xs text-muted-foreground">On health degraded</label>
          <input
            className="w-full px-3 py-2 rounded-md border bg-background text-sm font-mono"
            placeholder="wf-id-1"
            value={agentSettings.orbit_workflow_ids_on_health_degraded}
            onChange={(e) => setAgentSettings((s) => ({ ...s, orbit_workflow_ids_on_health_degraded: e.target.value }))}
          />
          <label className="block text-xs text-muted-foreground">Fallback (both events)</label>
          <input
            className="w-full px-3 py-2 rounded-md border bg-background text-sm font-mono"
            placeholder="optional"
            value={agentSettings.orbit_workflow_ids_physiq}
            onChange={(e) => setAgentSettings((s) => ({ ...s, orbit_workflow_ids_physiq: e.target.value }))}
          />
        </div>

        {agentSettings.orbit_agent_id && (
          <div className="space-y-3 border-t pt-4">
            <p className="text-sm font-medium flex items-center gap-2">
              <Globe className="h-4 w-4" />
              Embed script
            </p>
            {agentSettings.orbit_api_key ? (
              <>
                <div className="rounded-lg bg-muted/50 border p-3 space-y-1.5">
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">API key</p>
                  <code className="text-xs break-all select-all">{agentSettings.orbit_api_key}</code>
                </div>
                <div className="rounded-lg bg-muted/50 border p-3">
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-2">
                    Embed script — add to any page
                  </p>
                  <pre className="text-xs break-all whitespace-pre-wrap select-all leading-relaxed">{`<script
  src="${typeof window !== 'undefined' ? window.location.origin : ''}/orbit-embed.js"
  data-agent-id="${agentSettings.orbit_agent_id}"
  data-api-key="${agentSettings.orbit_api_key}"
  data-api-url="${typeof window !== 'undefined' ? window.location.origin : ''}"
  data-title="${agentSettings.ask_button_label}"
  data-button-label="${agentSettings.ask_button_label}">
</script>`}</pre>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    if (!params?.siteId) return;
                    try {
                      const res = await api.post(`/v1/physiq/sites/${params.siteId}/generate-agent-key`, {});
                      const data = await res.json();
                      if (res.ok && data.api_key) {
                        setAgentSettings((s) => ({
                          ...s,
                          orbit_api_key: data.api_key,
                          orbit_api_key_id: data.key_id,
                        }));
                      }
                    } catch {
                      /* ignore */
                    }
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-2" />
                  Rotate API key
                </Button>
              </>
            ) : (
              <div className="rounded-lg border border-dashed p-4 text-center space-y-2">
                <p className="text-xs text-muted-foreground">Generate an API key to get the embed script</p>
                <Button
                  size="sm"
                  onClick={async () => {
                    if (!params?.siteId) return;
                    try {
                      const res = await api.post(`/v1/physiq/sites/${params.siteId}/generate-agent-key`, {});
                      const data = await res.json();
                      if (res.ok && data.api_key) {
                        setAgentSettings((s) => ({
                          ...s,
                          orbit_api_key: data.api_key,
                          orbit_api_key_id: data.key_id,
                        }));
                      }
                    } catch {
                      /* ignore */
                    }
                  }}
                >
                  Generate API key
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Line Health Comparison ── */}
      {data.lines.length > 1 && (() => {
        const lineStats = data.lines.map((line) => {
          const lineAssets = data.assets.filter((a) => a.line_id === line.id);
          const scored = lineAssets.filter((a) => a.health_score != null);
          const avgHealth = scored.length > 0 ? scored.reduce((s, a) => s + a.health_score!, 0) / scored.length : null;
          return { ...line, assets: lineAssets, avgHealth, assetCount: lineAssets.length };
        });
        return (
          <div className="rounded-lg border bg-card p-4">
            <div className="flex items-center gap-2 mb-3">
              <Gauge className="h-4 w-4 text-primary" />
              <h2 className="font-semibold">Line Health Comparison</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {lineStats.map((ls) => {
                const healthColor = ls.avgHealth == null ? 'text-muted-foreground' : ls.avgHealth >= 80 ? 'text-green-500' : ls.avgHealth >= 60 ? 'text-yellow-500' : ls.avgHealth >= 40 ? 'text-orange-500' : 'text-red-500';
                const barWidth = ls.avgHealth != null ? `${Math.max(ls.avgHealth, 4)}%` : '0%';
                const barColor = ls.avgHealth == null ? 'bg-muted' : ls.avgHealth >= 80 ? 'bg-green-500' : ls.avgHealth >= 60 ? 'bg-yellow-500' : ls.avgHealth >= 40 ? 'bg-orange-500' : 'bg-red-500';
                return (
                  <div key={ls.id} className="rounded-lg border p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">{ls.name}</p>
                      <span className="text-xs text-muted-foreground">{ls.assetCount} assets</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-2xl font-bold ${healthColor}`}>
                        {ls.avgHealth != null ? Math.round(ls.avgHealth) : '—'}
                      </span>
                      <span className="text-xs text-muted-foreground">avg health</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: barWidth }} />
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {ls.assets.map((a) => {
                        const c = a.health_score == null ? 'bg-muted text-muted-foreground' : a.health_score >= 80 ? 'bg-green-500/15 text-green-500' : a.health_score >= 60 ? 'bg-yellow-500/15 text-yellow-500' : a.health_score >= 40 ? 'bg-orange-500/15 text-orange-500' : 'bg-red-500/15 text-red-500';
                        return (
                          <Link key={a.id} href={`/physiq/assets/${a.id}`} className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${c} hover:ring-1 ring-primary/50 transition-all`}>
                            {a.name} {a.health_score != null ? Math.round(a.health_score) : '—'}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* ── Assets grouped by Line ── */}
      <div className="rounded-lg border bg-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Activity className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">Assets</h2>
        </div>
        {data.assets.length === 0 ? (
          <p className="text-sm text-muted-foreground">No assets mapped to this site yet.</p>
        ) : (
          <div className="space-y-5">
            {(() => {
              const lineMap = new Map<string, SiteLine>();
              data.lines.forEach((l) => lineMap.set(l.id, l));
              // Group: lines first, then unassigned
              const groups: Array<{ label: string; lineId: string | null; assets: SiteAsset[] }> = [];
              data.lines.forEach((l) => {
                const lineAssets = data.assets.filter((a) => a.line_id === l.id);
                if (lineAssets.length > 0) groups.push({ label: l.name, lineId: l.id, assets: lineAssets });
              });
              const unassigned = data.assets.filter((a) => !a.line_id || !lineMap.has(a.line_id));
              if (unassigned.length > 0) groups.push({ label: data.lines.length > 0 ? 'Unassigned' : 'All Assets', lineId: null, assets: unassigned });
              return groups.map((g) => {
                const scored = g.assets.filter((a) => a.health_score != null);
                const avg = scored.length > 0 ? scored.reduce((s, a) => s + a.health_score!, 0) / scored.length : null;
                return (
                  <div key={g.lineId ?? 'unassigned'}>
                    <div className="flex items-center gap-2 mb-2">
                      <div className="h-px flex-1 bg-border" />
                      <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide px-2">
                        {g.label}
                        {avg != null && <span className="ml-2 normal-case tracking-normal text-foreground">avg health: {Math.round(avg)}</span>}
                      </span>
                      <div className="h-px flex-1 bg-border" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {g.assets.map((a) => {
                        const healthColor = a.health_score == null ? 'text-muted-foreground' : a.health_score >= 80 ? 'text-green-500' : a.health_score >= 60 ? 'text-yellow-500' : a.health_score >= 40 ? 'text-orange-500' : 'text-red-500';
                        return (
                          <Link key={a.id} href={`/physiq/assets/${a.id}`} className="rounded-lg border p-3 hover:border-primary/50 transition-colors block">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-medium text-sm">{a.name}</p>
                              <span className="text-[10px] text-muted-foreground">{a.asset_type || 'asset'}</span>
                            </div>
                            <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                              {a.external_id && (
                                <span className="inline-flex items-center gap-1">
                                  <HardDrive className="h-3 w-3" />
                                  {a.external_id}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1">
                                <Gauge className="h-3 w-3" />
                                {a.criticality || 'normal'}
                              </span>
                              <span className={`inline-flex items-center gap-1 font-semibold ${healthColor}`}>
                                <Activity className="h-3 w-3" />
                                {a.health_score != null ? Math.round(a.health_score) : '—'}
                              </span>
                              {a.risk_bucket && (
                                <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${a.risk_bucket === 'low' ? 'bg-green-500/15 text-green-500' : a.risk_bucket === 'medium' ? 'bg-yellow-500/15 text-yellow-500' : a.risk_bucket === 'high' ? 'bg-orange-500/15 text-orange-500' : 'bg-red-500/15 text-red-500'}`}>
                                  {a.risk_bucket}
                                </span>
                              )}
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        )}
      </div>
    </div>
  );
}

