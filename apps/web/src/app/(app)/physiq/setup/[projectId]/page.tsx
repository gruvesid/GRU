'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import PhysIqReadinessPanel from '@/components/physiq/ReadinessPanel';
import { ArrowLeft, CheckCircle2, Circle, Sparkles } from 'lucide-react';

type WizardStepId =
  | 'industry'
  | 'sense_data'
  | 'physiq_sites'
  | 'bridge_mapping'
  | 'preview'
  | 'sync'
  | 'done';

type StepRow = { id: WizardStepId; label: string; done: boolean; hint?: string };

type SetupState = {
  project_id: string;
  steps: StepRow[];
  current_step: WizardStepId;
  recommended_step: WizardStepId;
  next_step: WizardStepId | null;
  blocking_error: string | null;
  physiq_setup: { manual_step?: string | null; completed_at?: string | null } | null;
  readiness_ready: boolean;
  derived_from: 'manual' | 'readiness';
};

type SetupPreview = {
  project_id: string;
  table_id: string | null;
  table_name: string | null;
  mapping: { asset_id_col: string | null; ts_col: string | null; value_col: string | null; unit: string | null } | null;
  sampled_rows: Array<Record<string, unknown>>;
  sampled_count: number;
  valid_points: number;
  invalid_points: number;
};

type PackPreset = { pack_id: string; label: string };

export default function PhysiqSetupWizardPage() {
  const params = useParams();
  const projectId = typeof params.projectId === 'string' ? params.projectId : '';
  const api = useApi();
  const { isReady } = api;

  const [setup, setSetup] = useState<SetupState | null>(null);
  const [projectName, setProjectName] = useState('');
  const [packPresets, setPackPresets] = useState<PackPreset[]>([]);
  const [currentPackId, setCurrentPackId] = useState<string>('manufacturing');
  const [sites, setSites] = useState<Array<{ id: string; name: string; project_id?: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<SetupPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const loadSetup = useCallback(async () => {
    if (!projectId) return;
    const r = await api.get(`/v1/physiq/projects/${projectId}/setup-state`);
    if (r.ok) setSetup((await r.json()) as SetupState);
  }, [api, projectId]);

  const fetchSites = useCallback(async () => {
    const r = await api.get('/v1/physiq/sites');
    if (r.ok) {
      const d = await r.json();
      const list = (d.sites ?? []) as Array<{ id: string; name: string; project_id?: string }>;
      setSites(list);
    }
  }, [api]);

  useEffect(() => {
    if (!isReady || !projectId) return;
    (async () => {
      setLoading(true);
      try {
        const [pr, ip, pk, st] = await Promise.all([
          api.get('/v1/sense/projects'),
          api.get('/v1/physiq/industry-packs'),
          api.get(`/v1/physiq/projects/${projectId}/industry-pack`),
          loadSetup(),
        ]);
        if (pr.ok) {
          const d = await pr.json();
          const list = (d.projects ?? []) as Array<{ id: string; name: string }>;
          const p = list.find((x) => x.id === projectId);
          setProjectName(p?.name ?? projectId);
        }
        if (ip.ok) {
          const d = await ip.json();
          setPackPresets(d.packs ?? []);
        }
        if (pk.ok) {
          const d = await pk.json();
          setCurrentPackId(d.pack?.pack_id ?? 'manufacturing');
        }
        await fetchSites();
      } finally {
        setLoading(false);
      }
    })();
  }, [isReady, projectId, api, loadSetup, fetchSites]);

  useEffect(() => {
    if (!isReady || !projectId || setup?.current_step !== 'preview') return;
    (async () => {
      setPreviewLoading(true);
      try {
        const r = await api.get(`/v1/physiq/projects/${projectId}/setup-preview`);
        if (r.ok) setPreview((await r.json()) as SetupPreview);
      } finally {
        setPreviewLoading(false);
      }
    })();
  }, [isReady, projectId, setup?.current_step, api]);

  const applyPack = async (packId: string) => {
    if (!projectId) return;
    setSaving(true);
    try {
      const r = await api.patch(`/v1/physiq/projects/${projectId}/industry-pack`, { pack_id: packId });
      if (r.ok) {
        const d = await r.json();
        setCurrentPackId(d.pack?.pack_id ?? packId);
        await loadSetup();
      }
    } finally {
      setSaving(false);
    }
  };

  const goToStep = async (step: WizardStepId) => {
    if (!projectId) return;
    setSaving(true);
    try {
      const r = await api.patch(`/v1/physiq/projects/${projectId}/setup-state`, { manual_step: step });
      if (r.ok) setSetup((await r.json()) as SetupState);
    } finally {
      setSaving(false);
    }
  };

  const followRecommended = async () => {
    if (!projectId || !setup) return;
    setSaving(true);
    try {
      const r = await api.patch(`/v1/physiq/projects/${projectId}/setup-state`, { clear_manual_step: true });
      if (r.ok) setSetup((await r.json()) as SetupState);
    } finally {
      setSaving(false);
    }
  };

  const markComplete = async () => {
    if (!projectId) return;
    setSaving(true);
    try {
      const r = await api.patch(`/v1/physiq/projects/${projectId}/setup-state`, {
        completed_at: new Date().toISOString(),
      });
      if (r.ok) setSetup((await r.json()) as SetupState);
    } finally {
      setSaving(false);
    }
  };

  if (!projectId) {
    return (
      <div className="p-6">
        <p className="text-sm text-muted-foreground">Invalid project.</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/physiq">
          <Button variant="ghost" size="sm" className="gap-1">
            <ArrowLeft className="h-4 w-4" />
            Back to PhysIQ
          </Button>
        </Link>
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-semibold">PhysIQ setup wizard</h1>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        Project: <span className="font-medium text-foreground">{projectName || projectId}</span>
        {setup?.readiness_ready ? (
          <span className="ml-2 text-green-600 dark:text-green-400">· Readiness complete</span>
        ) : null}
      </p>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading wizard state…</p>
      ) : setup?.blocking_error ? (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">{setup.blocking_error}</div>
      ) : null}

      {setup && (
        <>
          {setup.derived_from === 'manual' && setup.recommended_step !== setup.current_step && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 p-3 text-sm">
              <span>
                You are viewing a step manually. Recommended: <strong>{setup.recommended_step}</strong>
              </span>
              <Button size="sm" variant="secondary" disabled={saving} onClick={() => void followRecommended()}>
                Jump to recommended
              </Button>
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-7">
            {setup.steps.map((s, i) => {
              const active = setup.current_step === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={saving}
                  onClick={() => void goToStep(s.id)}
                  className={`rounded-lg border p-2 text-left text-xs transition-colors ${
                    active ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-border hover:bg-muted/50'
                  }`}
                >
                  <div className="flex items-center gap-1 font-medium text-[10px] uppercase tracking-wide text-muted-foreground">
                    <span>{i + 1}</span>
                    {s.done ? <CheckCircle2 className="h-3 w-3 text-green-600" /> : <Circle className="h-3 w-3" />}
                  </div>
                  <div className="mt-1 leading-tight">{s.label}</div>
                </button>
              );
            })}
          </div>

          <div className="rounded-lg border bg-card p-4 space-y-3">
            <h2 className="font-semibold text-sm">Current step: {setup.steps.find((x) => x.id === setup.current_step)?.label}</h2>
            {setup.steps.find((x) => x.id === setup.current_step)?.hint ? (
              <p className="text-sm text-muted-foreground">{setup.steps.find((x) => x.id === setup.current_step)?.hint}</p>
            ) : null}

            {setup.current_step === 'industry' && (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">Choose terminology and KPI labels for this project.</p>
                <select
                  className="px-3 py-2 rounded-md border bg-background text-sm max-w-xs"
                  value={currentPackId}
                  disabled={saving}
                  onChange={(e) => void applyPack(e.target.value)}
                >
                  {(packPresets.length ? packPresets : [{ pack_id: 'manufacturing', label: 'Manufacturing' }]).map((p) => (
                    <option key={p.pack_id} value={p.pack_id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {setup.current_step === 'sense_data' && (
              <div className="text-sm space-y-2">
                <p>Upload or sync data in Sense so this project has at least one table with timestamp + numeric columns.</p>
                <Link href="/sense" className="text-primary underline">
                  Open Sense →
                </Link>
              </div>
            )}

            {setup.current_step === 'physiq_sites' && (
              <div className="text-sm space-y-2">
                <p>
                  Create a PhysIQ site and assets for this project. Set each asset&apos;s <code className="text-xs bg-muted px-1 rounded">external_id</code>{' '}
                  to match the device column in your CSV (e.g. freezer-01).
                </p>
                <p className="text-muted-foreground">
                  Use <code className="text-xs">POST /v1/physiq/sites/batch</code> and{' '}
                  <code className="text-xs">POST /v1/physiq/assets/batch</code>, or seed demos from the control tower for a quick test.
                </p>
                <Link href="/physiq" className="text-primary underline">
                  Open control tower →
                </Link>
              </div>
            )}

            {(setup.current_step === 'bridge_mapping' ||
              setup.current_step === 'sync' ||
              setup.current_step === 'done') && (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  Use the Sense → PhysIQ panel below: create a bridge, then <strong>Sync now</strong>. Refresh this page after sync to advance steps.
                </p>
                <PhysIqReadinessPanel
                  projectId={projectId}
                  sites={sites}
                  onDataChanged={() => {
                    void fetchSites();
                    void loadSetup();
                  }}
                />
              </div>
            )}

            {setup.current_step === 'preview' && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Preview up to 100 recent Sense rows before sync. This checks timestamp/value parse quality.
                </p>
                {previewLoading ? (
                  <p className="text-sm text-muted-foreground">Loading preview…</p>
                ) : preview?.table_id ? (
                  <div className="rounded-md border p-3 space-y-2">
                    <p className="text-sm">
                      Candidate table: <strong>{preview.table_name ?? preview.table_id}</strong>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      mapping: ts=<code>{preview.mapping?.ts_col ?? '-'}</code>, value=
                      <code>{preview.mapping?.value_col ?? '-'}</code>, asset=
                      <code>{preview.mapping?.asset_id_col ?? '-'}</code>, unit=
                      <code>{preview.mapping?.unit ?? '-'}</code>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      sampled={preview.sampled_count}, valid_points={preview.valid_points}, invalid_points={preview.invalid_points}
                    </p>
                    {preview.sampled_rows.length > 0 && (
                      <pre className="text-[11px] rounded bg-muted p-2 max-h-48 overflow-auto whitespace-pre-wrap break-all">
                        {JSON.stringify(preview.sampled_rows.slice(0, 5), null, 2)}
                      </pre>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No candidate table found yet. Upload data in Sense first.</p>
                )}
              </div>
            )}

            {setup.current_step === 'done' && setup.readiness_ready && (
              <div className="flex flex-wrap gap-2 pt-2">
                <Link href="/physiq">
                  <Button>Open control tower</Button>
                </Link>
                <Button variant="outline" disabled={saving} onClick={() => void markComplete()}>
                  Mark wizard finished (hide from checklist)
                </Button>
              </div>
            )}
          </div>
        </>
      )}

      {setup?.physiq_setup?.completed_at && (
        <p className="text-sm text-muted-foreground">
          Wizard marked complete at {new Date(setup.physiq_setup.completed_at).toLocaleString()}.{' '}
          <Link href="/physiq" className="text-primary underline">
            Go to PhysIQ
          </Link>
        </p>
      )}
    </div>
  );
}
