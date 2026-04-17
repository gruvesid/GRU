'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Download, Plus, Save, Trash2 } from 'lucide-react';

type VisionConfig = {
  id: string;
  name: string;
  diagram_type: string;
  description?: string | null;
  is_builtin?: number;
  is_template?: number;
  confidence_threshold?: number;
};

type VisionRule = {
  id: string;
  name: string;
  description?: string | null;
  rule_type: string;
  priority: number;
  enabled: number;
  condition: Record<string, unknown>;
  action: Record<string, unknown>;
};

export default function VisionConfigsPage() {
  const api = useApi();
  const { isReady } = api;
  const [loading, setLoading] = useState(true);
  const [configs, setConfigs] = useState<VisionConfig[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState<any>(null);
  const [rules, setRules] = useState<VisionRule[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const selected = useMemo(() => configs.find((c) => c.id === selectedId) || null, [configs, selectedId]);
  void selected;

  const loadConfigs = async () => {
    setLoading(true);
    try {
      const res = await api.get('/v1/vision/configs');
      if (res.ok) {
        const d = await res.json();
        const rows = (d.configs ?? []) as VisionConfig[];
        setConfigs(rows);
        if (!selectedId && rows.length) setSelectedId(rows[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  const loadDetail = async (configId: string) => {
    if (!configId) return;
    const [cRes, rRes] = await Promise.all([
      api.get(`/v1/vision/configs/${configId}`),
      api.get(`/v1/vision/configs/${configId}/rules`),
    ]);
    if (cRes.ok) {
      const d = await cRes.json();
      setDetail(d.config ?? null);
    }
    if (rRes.ok) {
      const d = await rRes.json();
      setRules((d.rules ?? []) as VisionRule[]);
    } else {
      setRules([]);
    }
  };

  useEffect(() => {
    if (isReady) void loadConfigs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady]);

  useEffect(() => {
    if (isReady && selectedId) void loadDetail(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, selectedId]);

  if (loading) return <div className="p-6 text-muted-foreground">Loading config library...</div>;

  return (
    <div className="p-6 space-y-4 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link href="/vision">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <h1 className="text-xl font-semibold">Vision Config Library</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              const r = await api.post('/v1/vision/configs', {
                name: `Custom Config ${new Date().toLocaleTimeString()}`,
                diagram_type: 'general',
                is_template: 1,
              });
              if (r.ok) {
                const d = await r.json();
                await loadConfigs();
                setSelectedId(String(d.config_id));
              }
            }}
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            New config
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!selectedId}
            onClick={async () => {
              if (!selectedId) return;
              const r = await api.get(`/v1/vision/configs/${selectedId}/export`);
              const data = await r.json();
              if (r.ok) {
                const text = JSON.stringify(data, null, 2);
                await navigator.clipboard.writeText(text);
                setMsg('Export JSON copied to clipboard.');
              }
            }}
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Export
          </Button>
        </div>
      </div>

      {msg ? <p className="text-xs text-muted-foreground">{msg}</p> : null}

      <div className="grid gap-4 md:grid-cols-[300px,1fr]">
        <div className="rounded-lg border bg-card p-3 space-y-2 max-h-[70vh] overflow-auto">
          {configs.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedId(c.id)}
              className={`w-full rounded border p-2 text-left ${selectedId === c.id ? 'border-primary bg-primary/5' : 'border-border'}`}
            >
              <p className="text-sm font-medium">{c.name}</p>
              <p className="text-[11px] text-muted-foreground">
                {c.diagram_type} · {c.is_builtin ? 'builtin' : 'custom'}
              </p>
            </button>
          ))}
          {configs.length === 0 ? <p className="text-xs text-muted-foreground">No configs.</p> : null}
        </div>

        <div className="rounded-lg border bg-card p-4 space-y-4">
          {!detail ? (
            <p className="text-sm text-muted-foreground">Select a config to edit.</p>
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs text-muted-foreground">Name</span>
                  <input
                    className="w-full rounded border bg-background px-2 py-1.5 text-sm"
                    value={detail.name || ''}
                    onChange={(e) => setDetail((d: any) => ({ ...d, name: e.target.value }))}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-muted-foreground">Diagram type</span>
                  <input
                    className="w-full rounded border bg-background px-2 py-1.5 text-sm"
                    value={detail.diagram_type || 'general'}
                    onChange={(e) => setDetail((d: any) => ({ ...d, diagram_type: e.target.value }))}
                  />
                </label>
              </div>
              <label className="space-y-1 block">
                <span className="text-xs text-muted-foreground">Description</span>
                <textarea
                  className="w-full rounded border bg-background px-2 py-1.5 text-sm min-h-[80px]"
                  value={detail.description || ''}
                  onChange={(e) => setDetail((d: any) => ({ ...d, description: e.target.value }))}
                />
              </label>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs text-muted-foreground">Detection model</span>
                  <input
                    className="w-full rounded border bg-background px-2 py-1.5 text-sm"
                    value={detail.detection_model || 'llm_vision_v1'}
                    onChange={(e) => setDetail((d: any) => ({ ...d, detection_model: e.target.value }))}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-muted-foreground">Confidence threshold</span>
                  <input
                    className="w-full rounded border bg-background px-2 py-1.5 text-sm"
                    value={detail.confidence_threshold ?? 0.5}
                    onChange={(e) =>
                      setDetail((d: any) => ({ ...d, confidence_threshold: Number(e.target.value) }))
                    }
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Rules ({rules.length})</p>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!selectedId || Number(detail?.is_builtin || 0) === 1}
                    onClick={async () => {
                      if (!selectedId) return;
                      const r = await api.post(`/v1/vision/configs/${selectedId}/rules`, {
                        name: `Rule ${rules.length + 1}`,
                        rule_type: 'composite',
                        condition: { operator: 'AND', conditions: [] },
                        action: { classify_as: 'unknown_component' },
                        priority: 0,
                        enabled: true,
                      });
                      if (r.ok) await loadDetail(selectedId);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1.5" />
                    Add rule
                  </Button>
                </div>
                <div className="space-y-2 max-h-[260px] overflow-auto rounded border p-2">
                  {rules.map((r) => (
                    <div key={r.id} className="rounded border p-2">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          className="flex-1 rounded border bg-background px-2 py-1 text-xs"
                          value={r.name}
                          onChange={(e) =>
                            setRules((prev) => prev.map((x) => (x.id === r.id ? { ...x, name: e.target.value } : x)))
                          }
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            await api.delete(`/v1/vision/configs/${selectedId}/rules/${r.id}`);
                            await loadDetail(selectedId);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">type: {r.rule_type} · priority: {r.priority}</p>
                    </div>
                  ))}
                  {rules.length === 0 ? <p className="text-xs text-muted-foreground">No rules yet.</p> : null}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  disabled={saving || Number(detail?.is_builtin || 0) === 1}
                  onClick={async () => {
                    if (!selectedId) return;
                    setSaving(true);
                    try {
                      const r = await api.patch(`/v1/vision/configs/${selectedId}`, {
                        name: detail.name,
                        diagram_type: detail.diagram_type,
                        description: detail.description,
                        detection_model: detail.detection_model,
                        confidence_threshold: detail.confidence_threshold,
                      });
                      if (r.ok) {
                        for (const rule of rules) {
                          await api.patch(`/v1/vision/configs/${selectedId}/rules/${rule.id}`, {
                            name: rule.name,
                            rule_type: rule.rule_type,
                            priority: rule.priority,
                            enabled: rule.enabled === 1,
                            condition: rule.condition,
                            action: rule.action,
                          });
                        }
                        await loadConfigs();
                        await loadDetail(selectedId);
                        setMsg('Saved config and rules.');
                      }
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  <Save className="h-3.5 w-3.5 mr-1.5" />
                  {saving ? 'Saving…' : 'Save changes'}
                </Button>
                {Number(detail?.is_builtin || 0) === 0 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await api.delete(`/v1/vision/configs/${selectedId}`);
                      setSelectedId('');
                      setDetail(null);
                      setRules([]);
                      await loadConfigs();
                    }}
                  >
                    Delete config
                  </Button>
                ) : (
                  <p className="text-xs text-muted-foreground">Built-in templates are read-only.</p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

