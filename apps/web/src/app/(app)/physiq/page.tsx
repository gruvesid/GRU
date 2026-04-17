'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { Activity, ArrowDown, ArrowUp, Factory, Globe, MapPin, RefreshCw, ArrowRight, GitBranch } from 'lucide-react';
import PhysIqReadinessPanel from '@/components/physiq/ReadinessPanel';

type PhysiqSite = {
  id: string;
  project_id?: string;
  name: string;
  industry: string | null;
  time_zone: string | null;
  location: string | null;
  health_score?: number | null;
  critical_assets?: number | null;
  open_anomalies?: number | null;
};

type PhysiqIndustryPack = {
  pack_id: string;
  label: string;
  terminology: { site: string; asset: string; line: string; batch_unit: string };
  kpi_labels: { health: string; anomalies: string; readings: string };
  a_model_stages: string[];
};

type PhysiqWfTemplateRow = {
  id: string;
  title: string;
  description: string;
  triggers: string[];
  metadata_keys?: { anomaly?: string; health_degraded?: string };
  node_count?: number;
  edge_count?: number;
};

export default function PhysiqPage() {
  const { get, post, patch, isReady, apiStream } = useApi();
  const [sites, setSites] = useState<PhysiqSite[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [seededSiteId, setSeededSiteId] = useState<string | null>(null);
  const [seededAssetId, setSeededAssetId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);
  const [agentSiteId, setAgentSiteId] = useState<string>('');
  const [agentMode, setAgentMode] = useState<string>('');
  const [industryFilter, setIndustryFilter] = useState<string>('');
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [projectId, setProjectId] = useState('');
  const [pack, setPack] = useState<PhysiqIndustryPack | null>(null);
  const [packPresets, setPackPresets] = useState<PhysiqIndustryPack[]>([]);
  const [packSaving, setPackSaving] = useState(false);
  const [projectFilter, setProjectFilter] = useState('');
  const [sortKey, setSortKey] = useState<'name' | 'health' | 'anomalies' | 'critical' | 'industry' | 'project'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [wfTemplates, setWfTemplates] = useState<PhysiqWfTemplateRow[]>([]);
  const [wfInstalling, setWfInstalling] = useState<string | null>(null);
  const [wfLastInstall, setWfLastInstall] = useState<{
    workflow_id: string;
    template_id: string;
    site_metadata_example: Record<string, string>;
  } | null>(null);
  const [liveState, setLiveState] = useState<{ label: string; at: string } | null>(null);
  const refetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const quickQuestions = agentSiteId
    ? [
        'How many open anomalies?',
        'Show top risky assets',
        'What is average health?',
      ]
    : [
        'How many sites?',
        'How many open anomalies?',
        'Show top risky assets',
        'What is average health?',
      ];

  const askAgent = async (question: string) => {
    if (!question.trim()) return;
    setAsking(true);
    try {
      const res = await post('/v1/physiq/agent/chat', {
        question: question.trim(),
        site_id: agentSiteId || undefined,
      });
      if (res.ok) {
        const data = await res.json();
        setQ(question);
        setAnswer(String(data.answer || ''));
        setAgentMode(String(data.queryType || ''));
      }
    } finally {
      setAsking(false);
    }
  };

  const fetchSites = useCallback(
    async (opts?: { silent?: boolean }) => {
      const silent = opts?.silent === true;
      if (!silent) setLoading(true);
      try {
        const q = industryFilter.trim() ? `?industry=${encodeURIComponent(industryFilter.trim())}` : '';
        const res = await get(`/v1/physiq/sites${q}`);
        if (res.ok) {
          const data = await res.json();
          setSites(data.sites ?? []);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [get, industryFilter]
  );

  useEffect(() => {
    if (isReady) fetchSites();
  }, [isReady, fetchSites]);

  useEffect(() => {
    if (!isReady) return undefined;
    const ac = new AbortController();
    void (async () => {
      try {
        for await (const ev of apiStream('/v1/physiq/stream', { signal: ac.signal })) {
          if (!ev || typeof ev !== 'object') continue;
          const e = ev as Record<string, unknown>;
          const t = String(e.type || '');
          if (!t || t === 'ping' || t === 'connected') continue;
          setLiveState({ label: t, at: new Date().toLocaleTimeString() });
          if (refetchTimerRef.current) clearTimeout(refetchTimerRef.current);
          refetchTimerRef.current = setTimeout(() => {
            void fetchSites({ silent: true });
          }, 600);
        }
      } catch {
        // stream reconnect happens on next render or refresh
      }
    })();
    return () => {
      ac.abort();
      if (refetchTimerRef.current) {
        clearTimeout(refetchTimerRef.current);
        refetchTimerRef.current = null;
      }
    };
  }, [isReady, apiStream, fetchSites]);

  useEffect(() => {
    if (!isReady) return;
    (async () => {
      const [pr, ip, wt] = await Promise.all([
        get('/v1/sense/projects'),
        get('/v1/physiq/industry-packs'),
        get('/v1/physiq/workflow-templates'),
      ]);
      if (pr.ok) {
        const d = await pr.json();
        const list = (d.projects ?? []) as Array<{ id: string; name: string }>;
        setProjects(list.map((p) => ({ id: p.id, name: p.name })));
        setProjectId((prev) => prev || list[0]?.id || '');
      }
      if (ip.ok) {
        const d = await ip.json();
        setPackPresets(d.packs ?? []);
      }
      if (wt.ok) {
        const d = await wt.json();
        setWfTemplates((d.templates ?? []) as PhysiqWfTemplateRow[]);
      }
    })();
  }, [isReady, get]);

  useEffect(() => {
    if (!isReady || !projectId) return;
    (async () => {
      const r = await get(`/v1/physiq/projects/${projectId}/industry-pack`);
      if (r.ok) {
        const d = await r.json();
        setPack(d.pack ?? null);
      }
    })();
  }, [isReady, projectId, get]);

  const applyPackPreset = async (packId: string) => {
    if (!projectId) return;
    setPackSaving(true);
    try {
      const r = await patch(`/v1/physiq/projects/${projectId}/industry-pack`, { pack_id: packId });
      if (r.ok) {
        const d = await r.json();
        setPack(d.pack ?? null);
      }
    } finally {
      setPackSaving(false);
    }
  };

  const healthKpi = pack?.kpi_labels?.health ?? 'Health';
  const anomaliesKpi = pack?.kpi_labels?.anomalies ?? 'Anomalies';
  const siteLabel = pack?.terminology?.site ?? 'Site';

  const projectNameById = useMemo(() => {
    const m: Record<string, string> = {};
    for (const p of projects) m[p.id] = p.name;
    return m;
  }, [projects]);

  const filteredSortedSites = useMemo(() => {
    let list = sites.filter((s) => !projectFilter || s.project_id === projectFilter);
    const gh = (s: PhysiqSite) => (s.health_score != null ? Number(s.health_score) : -1);
    const ga = (s: PhysiqSite) => (s.open_anomalies != null ? Number(s.open_anomalies) : -1);
    const gc = (s: PhysiqSite) => (s.critical_assets != null ? Number(s.critical_assets) : -1);
    list = [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'name':
          cmp = a.name.localeCompare(b.name);
          break;
        case 'health':
          cmp = gh(a) - gh(b);
          break;
        case 'anomalies':
          cmp = ga(a) - ga(b);
          break;
        case 'critical':
          cmp = gc(a) - gc(b);
          break;
        case 'industry':
          cmp = (a.industry || '').localeCompare(b.industry || '');
          break;
        case 'project':
          cmp = (projectNameById[a.project_id || ''] || '').localeCompare(projectNameById[b.project_id || ''] || '');
          break;
        default:
          cmp = 0;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [sites, projectFilter, sortKey, sortDir, projectNameById]);

  const cycleSort = (key: typeof sortKey) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir('asc');
    } else {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    }
  };

  const SortHint = ({ column }: { column: typeof sortKey }) => {
    if (sortKey !== column) return <span className="inline-block w-3 opacity-0" aria-hidden />;
    return sortDir === 'asc' ? (
      <ArrowUp className="inline h-3 w-3 ml-0.5 opacity-70" aria-hidden />
    ) : (
      <ArrowDown className="inline h-3 w-3 ml-0.5 opacity-70" aria-hidden />
    );
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const compareSites = useMemo(
    () => compareIds.map((id) => sites.find((s) => s.id === id)).filter(Boolean) as PhysiqSite[],
    [compareIds, sites]
  );

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">PhysIQ</h1>
          </div>
          <p className="text-muted-foreground text-sm mt-0.5">
            Physical &amp; predictive AI for your plants, warehouses, buildings, and assets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              setSeeding(true);
              try {
                const res = await post('/v1/physiq/demo/seed-anomaly', {});
                if (res.ok) {
                  const data = await res.json();
                  setSeededSiteId(data.site_id ?? null);
                  setSeededAssetId(data.asset_id ?? null);
                  await fetchSites({ silent: true });
                }
              } finally {
                setSeeding(false);
              }
            }}
            disabled={loading || seeding}
          >
            {seeding ? 'Seeding...' : 'Manufacturing demo'}
          </Button>
          <Button
            variant="default"
            size="sm"
            title="Scenario 1 — Factory AI co-pilot: Gruve Keka Plant, Line 1 vs Line 2 (see docs/06-SCENARIOS.md)"
            onClick={async () => {
              setSeeding(true);
              try {
                const res = await post('/v1/physiq/demo/seed-scenario-1-factory', {});
                if (res.ok) {
                  const data = await res.json();
                  setSeededSiteId(data.site_id ?? null);
                  setSeededAssetId(data.lines?.[0]?.assets?.[0]?.id ?? null);
                  await fetchSites({ silent: true });
                  if (projectId) {
                    const pr = await get(`/v1/physiq/projects/${projectId}/industry-pack`);
                    if (pr.ok) {
                      const d = await pr.json();
                      setPack(d.pack ?? null);
                    }
                  }
                }
              } finally {
                setSeeding(false);
              }
            }}
            disabled={loading || seeding}
          >
            Scenario 1: Factory co-pilot
          </Button>
          <Button
            variant="outline"
            size="sm"
            title="Sets project pack to Logistics and seeds a warehouse site"
            onClick={async () => {
              setSeeding(true);
              try {
                const res = await post('/v1/physiq/demo/seed-logistics', {});
                if (res.ok) {
                  const data = await res.json();
                  setSeededSiteId(data.site_id ?? null);
                  setSeededAssetId(data.asset_id ?? null);
                  await fetchSites({ silent: true });
                  if (projectId) {
                    const pr = await get(`/v1/physiq/projects/${projectId}/industry-pack`);
                    if (pr.ok) {
                      const d = await pr.json();
                      setPack(d.pack ?? null);
                    }
                  }
                }
              } finally {
                setSeeding(false);
              }
            }}
            disabled={loading || seeding}
          >
            Logistics demo
          </Button>
          <Button
            variant="outline"
            size="sm"
            title="Sets project pack to Smart Buildings & Campuses and seeds a campus site"
            onClick={async () => {
              setSeeding(true);
              try {
                const res = await post('/v1/physiq/demo/seed-buildings', {});
                if (res.ok) {
                  const data = await res.json();
                  setSeededSiteId(data.site_id ?? null);
                  setSeededAssetId(data.asset_id ?? null);
                  await fetchSites({ silent: true });
                  if (projectId) {
                    const pr = await get(`/v1/physiq/projects/${projectId}/industry-pack`);
                    if (pr.ok) {
                      const d = await pr.json();
                      setPack(d.pack ?? null);
                    }
                  }
                }
              } finally {
                setSeeding(false);
              }
            }}
            disabled={loading || seeding}
          >
            Buildings demo
          </Button>
          <Button variant="outline" size="sm" onClick={() => void fetchSites()} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5 mr-1" />
            Refresh
          </Button>
          <Link href="/sense">
            <Button variant="outline" size="sm">
              <Factory className="h-3.5 w-3.5 mr-1" />
              Open Sense Data
            </Button>
          </Link>
        </div>
      </div>

      {projects.length > 0 && (
        <div className="rounded-lg border bg-card p-4 flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:items-end">
          <div className="flex flex-col gap-1 min-w-[180px]">
            <label className="text-xs text-muted-foreground">Sense project</label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="px-3 py-2 rounded-md border bg-background text-sm flex-1 min-w-[160px]"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {projectId ? (
                <Link href={`/physiq/setup/${projectId}`}>
                  <Button type="button" variant="secondary" size="sm" className="whitespace-nowrap">
                    Setup wizard
                  </Button>
                </Link>
              ) : null}
            </div>
          </div>
          <div className="flex flex-col gap-1 min-w-[200px]">
            <label className="text-xs text-muted-foreground">Industry pack (terminology)</label>
            <select
              className="px-3 py-2 rounded-md border bg-background text-sm"
              value={pack?.pack_id ?? 'manufacturing'}
              disabled={packSaving || !projectId}
              onChange={(e) => applyPackPreset(e.target.value)}
            >
              {(packPresets.length ? packPresets : [{ pack_id: 'manufacturing', label: 'Manufacturing' } as PhysiqIndustryPack]).map(
                (p) => (
                  <option key={p.pack_id} value={p.pack_id}>
                    {p.label}
                  </option>
                )
              )}
            </select>
          </div>
          {pack && (
            <p className="text-xs text-muted-foreground sm:flex-1 sm:min-w-[240px]">
              {siteLabel} · {pack.terminology.asset} · {pack.terminology.line}. {packSaving ? 'Saving…' : ''}
            </p>
          )}
        </div>
      )}

      {/* Phase 1+2 — Sense→PhysIQ bridge setup */}
      {projectId && (
        <PhysIqReadinessPanel
          projectId={projectId}
          sites={sites.map((s) => ({ id: s.id, name: s.name, project_id: s.project_id }))}
          onDataChanged={() => void fetchSites({ silent: true })}
        />
      )}

      {wfTemplates.length > 0 && (
        <div className="rounded-lg border bg-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-primary" />
            <h2 className="font-semibold">Gruveon workflow templates (PhysIQ)</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Install a starter workflow, then paste the workflow UUID into the site&apos;s metadata (site detail → agent / metadata) so
            anomalies and health events trigger it.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {wfTemplates.map((t) => (
              <div key={t.id} className="rounded-md border bg-background/50 p-3 flex flex-col gap-2">
                <p className="font-medium text-sm">{t.title}</p>
                <p className="text-xs text-muted-foreground flex-1">{t.description}</p>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Triggers: {t.triggers?.join(', ') ?? '—'}
                </p>
                <div className="flex flex-wrap gap-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="text-xs h-8"
                    disabled={!!wfInstalling}
                    onClick={async () => {
                      setWfInstalling(t.id);
                      setWfLastInstall(null);
                      try {
                        const r = await post(`/v1/physiq/workflow-templates/${encodeURIComponent(t.id)}/install`, {});
                        if (r.ok) {
                          const d = await r.json();
                          setWfLastInstall({
                            workflow_id: d.workflow_id,
                            template_id: d.template_id,
                            site_metadata_example: d.site_metadata_example ?? {},
                          });
                        }
                      } finally {
                        setWfInstalling(null);
                      }
                    }}
                  >
                    {wfInstalling === t.id ? 'Installing…' : 'Install'}
                  </Button>
                  {wfLastInstall?.workflow_id && wfLastInstall.template_id === t.id && (
                    <Link href={`/workflows/${wfLastInstall.workflow_id}`}>
                      <Button size="sm" variant="outline" className="text-xs h-8">
                        Open workflow
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
          {wfLastInstall && (
            <div className="rounded-md border border-dashed p-3 bg-muted/30">
              <p className="text-xs font-medium mb-1">Site metadata snippet (merge into sense_sites.metadata_json)</p>
              <pre className="text-[11px] overflow-x-auto whitespace-pre-wrap break-all">
                {JSON.stringify(wfLastInstall.site_metadata_example, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {(seededSiteId || seededAssetId) && (
        <div className="rounded-lg border bg-card p-4 flex flex-wrap items-center gap-2">
          <p className="text-sm text-muted-foreground mr-2">Demo data ready:</p>
          {seededSiteId && (
            <Link href={`/physiq/sites/${seededSiteId}`}>
              <Button size="sm" variant="outline">
                Open Demo Site
                <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </Link>
          )}
          {seededAssetId && (
            <Link href={`/physiq/assets/${seededAssetId}`}>
              <Button size="sm" variant="outline">
                Open Demo Asset
                <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </Link>
          )}
        </div>
      )}

      <div className="rounded-lg border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">PhysIQ Agent (starter)</h2>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-muted-foreground">Scope</label>
          <select
            className="px-2 py-1 rounded-md border bg-background text-xs"
            value={agentSiteId}
            onChange={(e) => setAgentSiteId(e.target.value)}
          >
            <option value="">All sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col md:flex-row gap-2">
          <input
            className="flex-1 px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            placeholder='Try: "How many open anomalies?" or "Show top risky assets"'
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Button
            onClick={() => askAgent(q)}
            disabled={asking}
          >
            {asking ? 'Asking...' : 'Ask'}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {quickQuestions.map((qq) => (
            <button
              key={qq}
              type="button"
              className="text-xs px-2.5 py-1 rounded-full border bg-background hover:bg-muted transition-colors"
              onClick={() => askAgent(qq)}
              disabled={asking}
            >
              {qq}
            </button>
          ))}
        </div>
        {answer && (
          <div className="space-y-2">
            {agentMode && (
              <p className="text-xs text-muted-foreground">
                Mode: {agentMode === 'orbit_agent' ? 'Orbit agent' : 'Deterministic PhysIQ'}
              </p>
            )}
            <pre className="whitespace-pre-wrap text-sm rounded-md border bg-muted/30 p-3">{answer}</pre>
          </div>
        )}
      </div>

      {/* Empty state for now */}
      {loading ? (
        <div className="flex items-center justify-center py-24 text-muted-foreground">
          Loading PhysIQ...
        </div>
      ) : sites.length === 0 ? (
        industryFilter.trim() ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No sites match industry <span className="font-mono text-foreground">{industryFilter.trim()}</span>. Clear the
            filter to see all sites.
          </div>
        ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="text-5xl mb-4">🏭</div>
          <h3 className="text-lg font-semibold mb-1">No PhysIQ sites yet</h3>
          <p className="text-muted-foreground text-sm max-w-sm">
            Once you map your real plants, warehouses, or buildings into PhysIQ, they will appear here as live sites.
          </p>
          <p className="text-muted-foreground text-xs mt-4 flex items-center gap-1">
            <MapPin className="h-3 w-3" />
            Start by creating a Sense project, loading OT data, then run the setup wizard.
          </p>
          {projectId ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Link href={`/physiq/setup/${projectId}`}>
                <Button size="sm">Set up PhysIQ</Button>
              </Link>
              <Link href="/sense">
                <Button size="sm" variant="outline">Open Sense</Button>
              </Link>
            </div>
          ) : null}
        </div>
        )
      ) : (
        <>
          <div className="rounded-lg border bg-card overflow-hidden">
            <div className="border-b bg-muted/30 px-4 py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold">Control tower</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Compare {siteLabel.toLowerCase()}s, sort by KPIs, open Cosmos or drill into a {siteLabel.toLowerCase()}.
                </p>
                {liveState && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                    Live stream: {liveState.label} at {liveState.at}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-muted-foreground" htmlFor="physiq-industry">
                    Industry (API)
                  </label>
                  <input
                    id="physiq-industry"
                    className="px-2 py-1.5 rounded-md border bg-background text-xs w-[160px]"
                    placeholder="All segments"
                    value={industryFilter}
                    onChange={(e) => setIndustryFilter(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-muted-foreground" htmlFor="physiq-project-filter">
                    Project
                  </label>
                  <select
                    id="physiq-project-filter"
                    className="px-2 py-1.5 rounded-md border bg-background text-xs min-w-[140px]"
                    value={projectFilter}
                    onChange={(e) => setProjectFilter(e.target.value)}
                  >
                    <option value="">All projects</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2 font-medium w-10">Compare</th>
                    <th className="px-3 py-2 font-medium">
                      <button
                        type="button"
                        className="inline-flex items-center hover:text-foreground"
                        onClick={() => cycleSort('name')}
                      >
                        {siteLabel}
                        <SortHint column="name" />
                      </button>
                    </th>
                    <th className="px-3 py-2 font-medium hidden md:table-cell">
                      <button
                        type="button"
                        className="inline-flex items-center hover:text-foreground"
                        onClick={() => cycleSort('project')}
                      >
                        Project
                        <SortHint column="project" />
                      </button>
                    </th>
                    <th className="px-3 py-2 font-medium">
                      <button
                        type="button"
                        className="inline-flex items-center hover:text-foreground"
                        onClick={() => cycleSort('industry')}
                      >
                        Industry
                        <SortHint column="industry" />
                      </button>
                    </th>
                    <th className="px-3 py-2 font-medium text-right">
                      <button
                        type="button"
                        className="inline-flex items-center ml-auto hover:text-foreground"
                        onClick={() => cycleSort('health')}
                      >
                        {healthKpi}
                        <SortHint column="health" />
                      </button>
                    </th>
                    <th className="px-3 py-2 font-medium text-right">
                      <button
                        type="button"
                        className="inline-flex items-center ml-auto hover:text-foreground"
                        onClick={() => cycleSort('anomalies')}
                      >
                        {anomaliesKpi}
                        <SortHint column="anomalies" />
                      </button>
                    </th>
                    <th className="px-3 py-2 font-medium text-right hidden sm:table-cell">
                      <button
                        type="button"
                        className="inline-flex items-center ml-auto hover:text-foreground"
                        onClick={() => cycleSort('critical')}
                      >
                        Critical
                        <SortHint column="critical" />
                      </button>
                    </th>
                    <th className="px-3 py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSortedSites.map((site) => (
                    <tr key={site.id} className="border-b border-border/60 hover:bg-muted/20">
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          className="rounded border-input"
                          checked={compareIds.includes(site.id)}
                          onChange={() => toggleCompare(site.id)}
                          aria-label={`Compare ${site.name}`}
                        />
                      </td>
                      <td className="px-3 py-2 font-medium">
                        <Link href={`/physiq/sites/${site.id}`} className="text-primary hover:underline">
                          {site.name}
                        </Link>
                        <div className="text-xs text-muted-foreground md:hidden mt-0.5">
                          {site.project_id ? projectNameById[site.project_id] || '—' : '—'}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground hidden md:table-cell">
                        {site.project_id ? projectNameById[site.project_id] || site.project_id.slice(0, 8) + '…' : '—'}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{site.industry || '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {site.health_score != null ? Math.round(site.health_score) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{site.open_anomalies ?? '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums hidden sm:table-cell">
                        {site.critical_assets ?? '—'}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Link href={`/physiq/sites/${site.id}`}>
                            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">
                              Open
                            </Button>
                          </Link>
                          <Link
                            href={`/cosmos?planet=physiq&site=${encodeURIComponent(site.id)}`}
                            title="Cosmos — this site highlighted"
                          >
                            <Button variant="outline" size="sm" className="h-7 px-2">
                              <Globe className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {compareSites.length >= 2 && (
            <div className="rounded-lg border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Side-by-side ({compareSites.length})</h3>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setCompareIds([])}>
                  Clear selection
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {compareSites.map((site) => (
                  <div
                    key={site.id}
                    className="rounded-md border bg-background/50 p-3 space-y-2 text-sm"
                  >
                    <div className="font-medium leading-tight">
                      <Link href={`/physiq/sites/${site.id}`} className="text-primary hover:underline">
                        {site.name}
                      </Link>
                    </div>
                    <div className="text-xs text-muted-foreground space-y-0.5">
                      <div>{site.industry || '— industry'}</div>
                      <div className="tabular-nums">
                        {healthKpi}: {site.health_score != null ? Math.round(site.health_score) : '—'}
                      </div>
                      <div className="tabular-nums">
                        {anomaliesKpi}: {site.open_anomalies ?? '—'}
                      </div>
                      <div className="tabular-nums">Critical: {site.critical_assets ?? '—'}</div>
                    </div>
                    <div className="flex gap-1 pt-1">
                      <Link href={`/physiq/sites/${site.id}`} className="flex-1">
                        <Button variant="secondary" size="sm" className="w-full h-7 text-xs">
                          {siteLabel}
                        </Button>
                      </Link>
                      <Link
                        href={`/cosmos?planet=physiq&site=${encodeURIComponent(site.id)}`}
                        title="Cosmos — this site highlighted"
                      >
                        <Button variant="outline" size="sm" className="h-7 px-2">
                          <Globe className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

