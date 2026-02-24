'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Search,
  Sparkles,
  Bot,
  Webhook,
  Globe,
  Cloud,
  Zap,
  Plus,
  Play,
  Save,
  Loader2,
  Settings2,
  X,
  Clock,
  Copy,
  ChevronDown,
  IterationCw,
  GitBranch,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useApi } from '@/hooks/useApi';
import { ReactFlowProvider } from '@xyflow/react';
import { WorkflowFlowCanvas, type StepType } from '@/components/orbit/WorkflowFlowCanvas';

type CanvasStepType = StepType;

interface CanvasStep {
  id: string;
  type: CanvasStepType;
  label: string;
  config: Record<string, string>;
}

interface Workflow {
  id: string;
  name: string;
  description?: string;
  steps: string;
  webhook_enabled?: boolean;
  schedule_type?: string;
  schedule_time?: string;
}

const STEP_META: Record<CanvasStepType, { label: string; icon: typeof Search; color: string }> = {
  search: { label: 'Knowledge Search', icon: Search, color: 'bg-blue-500' },
  transform: { label: 'LLM Transform', icon: Sparkles, color: 'bg-violet-500' },
  agent: { label: 'Agent Step', icon: Bot, color: 'bg-emerald-500' },
  condition: { label: 'Condition (if/else)', icon: Zap, color: 'bg-orange-500' },
  loop: { label: 'Loop (for each)', icon: IterationCw, color: 'bg-pink-500' },
  workflow: { label: 'Run workflow', icon: GitBranch, color: 'bg-indigo-500' },
  webhook: { label: 'Webhook', icon: Webhook, color: 'bg-amber-500' },
  http: { label: 'HTTP Request', icon: Globe, color: 'bg-sky-500' },
  salesforce: { label: 'Salesforce', icon: Cloud, color: 'bg-cyan-500' },
};

const DEFAULT_CONFIG: Record<CanvasStepType, Record<string, string>> = {
  search: { query: '{{input}}', limit: '5' },
  transform: { prompt: 'Summarize:\n\n{{steps.0.output}}' },
  agent: { message: '{{input}}', instructions: '', agent_id: '' },
  condition: { expression: '{{steps.0.output}}', operator: 'not_empty', value: '' },
  loop: { array_expression: '{{steps.0.output}}', item_variable: 'item' },
  workflow: { workflow_id: '', trigger_input: '{{input}}' },
  webhook: { url: '', method: 'POST', payload: '{}' },
  http: { url: '', method: 'POST', payload: '{}', headers: '{}' },
  salesforce: { org_id: '', action: 'query', object: 'Account', soql: '', record_id: '', data: '{}' },
};

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default function OrbitCanvasPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { apiFetch, isReady } = useApi();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(
    searchParams.get('id')
  );
  const [workflowName, setWorkflowName] = useState('');
  const [workflowDesc, setWorkflowDesc] = useState('');
  const [nodes, setNodes] = useState<CanvasStep[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [runOutput, setRunOutput] = useState<string | null>(null);
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);
  const [wfScheduleType, setWfScheduleType] = useState<string>('none');
  const [wfScheduleTime, setWfScheduleTime] = useState<string>('09:00');
  const [wfWebhookEnabled, setWfWebhookEnabled] = useState(false);
  const [wfWebhookUrl, setWfWebhookUrl] = useState('');
  const [wfWebhookSecret, setWfWebhookSecret] = useState('');
  const [triggerExpanded, setTriggerExpanded] = useState(false);
  const [webhookLoading, setWebhookLoading] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) setTriggerExpanded(false);
    };
    if (triggerExpanded) document.addEventListener('click', onOutside);
    return () => document.removeEventListener('click', onOutside);
  }, [triggerExpanded]);

  const loadWorkflows = useCallback(async () => {
    if (!isReady) return;
    try {
      const data = await apiFetch('/api/orbit/workflows');
      setWorkflows(data.workflows || []);
    } catch (e) {
      console.error('Failed to load workflows', e);
    }
  }, [apiFetch, isReady]);

  const loadAgents = useCallback(async () => {
    if (!isReady) return;
    try {
      const data = await apiFetch('/api/orbit/agents');
      setAgents(data.agents || []);
    } catch (e) {
      console.error('Failed to load agents', e);
    }
  }, [apiFetch, isReady]);

  useEffect(() => {
    loadWorkflows();
  }, [loadWorkflows]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  useEffect(() => {
    const id = searchParams.get('id');
    if (id) setSelectedWorkflowId(id);
  }, [searchParams]);

  const selectedWorkflow = workflows.find((w) => w.id === selectedWorkflowId);

  useEffect(() => {
    if (selectedWorkflow) {
      setWorkflowName(selectedWorkflow.name);
      setWorkflowDesc(selectedWorkflow.description || '');
      setWfScheduleType(selectedWorkflow.schedule_type || 'none');
      setWfScheduleTime(selectedWorkflow.schedule_time || '09:00');
      setWfWebhookEnabled(!!selectedWorkflow.webhook_enabled);
      setWfWebhookUrl('');
      setWfWebhookSecret('');
      try {
        const steps = JSON.parse(selectedWorkflow.steps || '[]');
        setNodes(
          steps.map((s: any, i: number) => ({
            id: uuid(),
            type: (s.type || 'search') as CanvasStepType,
            label: s.label || STEP_META[s.type as StepType]?.label || `Step ${i + 1}`,
            config: { ...DEFAULT_CONFIG[(s.type || 'search') as CanvasStepType], ...(s.config || {}) },
          }))
        );
      } catch {
        setNodes([]);
      }
    } else {
      setWorkflowName('');
      setWorkflowDesc('');
      setNodes([]);
      setWfScheduleType('none');
      setWfScheduleTime('09:00');
      setWfWebhookEnabled(false);
    }
    setSelectedNodeId(null);
  }, [selectedWorkflowId, selectedWorkflow?.id]);

  const addNode = (type: CanvasStepType) => {
    const meta = STEP_META[type];
    setNodes((prev) => [
      ...prev,
      {
        id: uuid(),
        type,
        label: meta?.label ?? type,
        config: { ...DEFAULT_CONFIG[type] },
      },
    ]);
  };

  const updateNode = (id: string, updates: Partial<CanvasStep>) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...updates } : n))
    );
  };

  const removeNode = (id: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== id));
    if (selectedNodeId === id) setSelectedNodeId(null);
  };

  const moveNode = (id: string, dir: 'up' | 'down') => {
    setNodes((prev) => {
      const i = prev.findIndex((n) => n.id === id);
      if (i < 0) return prev;
      const j = dir === 'up' ? Math.max(0, i - 1) : Math.min(prev.length - 1, i + 1);
      const arr = [...prev];
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return arr;
    });
  };

  const handleWebhookToggle = async (enable: boolean) => {
    if (!selectedWorkflowId) return;
    setWebhookLoading(true);
    try {
      const data = await apiFetch(`/api/orbit/workflows/${selectedWorkflowId}/webhook`, {
        method: 'PATCH',
        body: JSON.stringify(enable ? { enable: true, regenerate: true } : { enable: false }),
      });
      setWfWebhookEnabled(!!data.webhook_enabled);
      if (data.webhook_enabled) {
        setWfWebhookUrl(data.webhook_url || '');
        setWfWebhookSecret(data.webhook_secret || '');
      } else {
        setWfWebhookUrl(''); setWfWebhookSecret('');
      }
      await loadWorkflows();
    } catch (e) { console.error('Webhook toggle failed', e); }
    finally { setWebhookLoading(false); }
  };

  const toApiSteps = () =>
    nodes.map((n) => ({
      type: n.type,
      label: n.label,
      config: n.config,
    }));

  const validateStepsForRun = (steps: { type: string; label: string; config: Record<string, string> }[]): string | null => {
    if (!steps.length) return 'Add at least one step.';
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const label = s.label || s.type || `Step ${i + 1}`;
      const cfg = s.config || {};
      if (s.type === 'search' && !String(cfg.query || '').trim()) return `${label}: enter a search query.`;
      if (s.type === 'transform' && !String(cfg.prompt || '').trim()) return `${label}: enter a prompt.`;
      if (s.type === 'agent' && !String(cfg.agent_id || '').trim() && !String(cfg.instructions || '').trim()) return `${label}: select an agent or add instructions.`;
      if (s.type === 'condition' && !String(cfg.expression || '').trim()) return `${label}: enter an expression.`;
      if (s.type === 'loop' && !String(cfg.array_expression || '').trim()) return `${label}: enter an array expression.`;
      if (s.type === 'workflow' && !String(cfg.workflow_id || '').trim()) return `${label}: select a workflow.`;
    }
    return null;
  };

  const handleSave = async () => {
    if (!workflowName.trim()) return;
    setSaving(true);
    try {
      if (selectedWorkflowId) {
        await apiFetch(`/api/orbit/workflows/${selectedWorkflowId}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: workflowName.trim(),
            description: workflowDesc.trim(),
            steps: toApiSteps(),
            schedule_type: wfScheduleType,
            schedule_time: wfScheduleType !== 'none' ? wfScheduleTime : undefined,
          }),
        });
      } else {
        const data = await apiFetch('/api/orbit/workflows', {
          method: 'POST',
          body: JSON.stringify({
            name: workflowName.trim(),
            description: workflowDesc.trim(),
            steps: toApiSteps(),
            trigger_type: 'manual',
          }),
        });
        setSelectedWorkflowId(data.workflow?.id);
      }
      await loadWorkflows();
    } catch (e: any) {
      console.error('Save failed', e);
    } finally {
      setSaving(false);
    }
  };

  const handleRun = async () => {
    if (nodes.length === 0) return;
    const steps = toApiSteps();
    const validationError = validateStepsForRun(steps);
    if (validationError) {
      setRunOutput(`Validation: ${validationError}`);
      return;
    }
    setRunning(true);
    setRunOutput(null);
    try {
      let wfId = selectedWorkflowId;
      if (!wfId) {
        if (!workflowName.trim()) {
          setRunOutput('Name the workflow first, then run.');
          setRunning(false);
          return;
        }
        const created = await apiFetch('/api/orbit/workflows', {
          method: 'POST',
          body: JSON.stringify({
            name: workflowName.trim(),
            description: workflowDesc.trim(),
            steps: toApiSteps(),
            trigger_type: 'manual',
          }),
        });
        wfId = created.workflow?.id;
        setSelectedWorkflowId(wfId);
        await loadWorkflows();
      } else {
        await apiFetch(`/api/orbit/workflows/${wfId}`, {
          method: 'PUT',
          body: JSON.stringify({ steps: toApiSteps() }),
        });
      }
      const data = await apiFetch(`/api/orbit/workflows/${wfId}/run`, {
        method: 'POST',
        body: JSON.stringify({ input: '' }),
      });
      const out = data.step_outputs?.slice(-1)?.[0]?.output ?? JSON.stringify(data, null, 2);
      setRunOutput(String(out));
    } catch (e: any) {
      setRunOutput(`Error: ${e?.message || 'Run failed'}`);
    } finally {
      setRunning(false);
    }
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  const orderedSteps = useMemo(() => {
    return nodes.map((n) => ({ id: n.id, type: n.type, label: n.label, config: n.config || {} }));
  }, [nodes]);

  const connectionHints = useMemo(() => {
    const hints: { nodeId: string; type: 'condition' | 'loop'; message: string; label: string }[] = [];
    for (let i = 0; i < orderedSteps.length; i++) {
      const step = orderedSteps[i];
      const cfg = step.config || {};
      if (step.type === 'condition') {
        const nextSteps = orderedSteps.slice(i + 1);
        const untilNextBranch = nextSteps.slice(0, nextSteps.findIndex((s) => s.type === 'condition' || s.type === 'loop'));
        const hasRunIf = untilNextBranch.some((s) => String((s as any).config?.run_if ?? '').trim());
        const hasFalseBranch = untilNextBranch.some((s) => String((s as any).config?.run_if_branch ?? '').toLowerCase() === 'false');
        if (nextSteps.length === 0) {
          hints.push({ nodeId: step.id, type: 'condition', label: step.label || 'Condition', message: 'Add steps below and set "Run if" to use the condition result (e.g. {{steps.N.output}}).' });
        } else if (!hasFalseBranch && untilNextBranch.length > 0) {
          hints.push({ nodeId: step.id, type: 'condition', label: step.label || 'Condition', message: 'Consider adding an else branch: add a step with "Run when false" so both True and False paths are defined.' });
        }
      }
      if (step.type === 'loop') {
        if (i === orderedSteps.length - 1) {
          hints.push({ nodeId: step.id, type: 'loop', label: step.label || 'Loop', message: 'Add at least one step after this loop — those steps form the loop body.' });
        }
      }
    }
    return hints;
  }, [orderedSteps]);

  const hintForSelectedNode = selectedNodeId ? connectionHints.find((h) => h.nodeId === selectedNodeId) : null;

  const conditionBranches = useMemo(() => {
    if (!selectedNodeId || selectedNode?.type !== 'condition') return null;
    const idx = orderedSteps.findIndex((s) => s.id === selectedNodeId);
    if (idx < 0) return null;
    const after = orderedSteps.slice(idx + 1);
    const untilNext = after.slice(0, after.findIndex((s) => s.type === 'condition' || s.type === 'loop'));
    const trueSteps: { label: string; type: string }[] = [];
    const falseSteps: { label: string; type: string }[] = [];
    const unassigned: { label: string; type: string }[] = [];
    untilNext.forEach((s) => {
      const step = s as { id: string; type: string; label: string; config: Record<string, string> };
      const runIf = String(step.config?.run_if ?? '').trim();
      const branch = String(step.config?.run_if_branch ?? 'true').toLowerCase();
      const item = { label: step.label || step.type || step.id.slice(0, 8), type: step.type };
      if (!runIf) {
        unassigned.push(item);
      } else if (branch === 'false') {
        falseSteps.push(item);
      } else {
        trueSteps.push(item);
      }
    });
    return { trueSteps, falseSteps, unassigned };
  }, [orderedSteps, selectedNodeId, selectedNode?.type]);

  const loopBodySteps = useMemo(() => {
    if (!selectedNodeId || selectedNode?.type !== 'loop') return null;
    const idx = orderedSteps.findIndex((s) => s.id === selectedNodeId);
    if (idx < 0) return null;
    const after = orderedSteps.slice(idx + 1);
    const nextLoopIdx = after.findIndex((s) => s.type === 'loop');
    const body = nextLoopIdx >= 0 ? after.slice(0, nextLoopIdx) : after;
    return body.map((s) => ({
      label: (s as any).label || (s as any).type || (s as any).id?.slice(0, 8),
      type: (s as any).type,
    }));
  }, [orderedSteps, selectedNodeId, selectedNode?.type]);

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-background">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-border/60 px-4 py-2 shrink-0">
        <div className="flex items-center gap-3">
          <Link href="/orbit" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-amber-500" />
            <h1 className="text-lg font-semibold">Workflow Canvas</h1>
          </div>
          <Select
            value={selectedWorkflowId || '__new__'}
            onValueChange={(v) => setSelectedWorkflowId(v === '__new__' ? null : v)}
          >
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Select workflow…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__new__">+ New workflow</SelectItem>
              {workflows.map((w) => (
                <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Input
            placeholder="Workflow name"
            value={workflowName}
            onChange={(e) => setWorkflowName(e.target.value)}
            className="w-48"
          />
          {selectedWorkflowId && (
            <div className="relative" ref={triggerRef}>
              <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); setTriggerExpanded(!triggerExpanded); }} className="gap-1">
                <Clock className="h-3.5 w-3.5" />
                Trigger
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${triggerExpanded ? 'rotate-180' : ''}`} />
              </Button>
              {triggerExpanded && (
                <div className="absolute top-full right-0 mt-1 z-50 w-72 rounded-lg border bg-background p-3 shadow-lg space-y-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Schedule</label>
                    <div className="flex gap-2 mt-1">
                      <Select value={wfScheduleType} onValueChange={setWfScheduleType}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Manual only</SelectItem>
                          <SelectItem value="hourly">Hourly</SelectItem>
                          <SelectItem value="daily">Daily</SelectItem>
                          <SelectItem value="weekly">Weekly</SelectItem>
                        </SelectContent>
                      </Select>
                      {wfScheduleType !== 'none' && (
                        <Input type="time" value={wfScheduleTime} onChange={(e) => setWfScheduleTime(e.target.value)} className="h-8 w-24 text-xs" />
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Webhook</label>
                    <div className="mt-1 flex gap-2">
                      {wfWebhookEnabled ? (
                        <>
                          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => handleWebhookToggle(false)} disabled={webhookLoading}>
                            Disable
                          </Button>
                          {wfWebhookUrl && (
                            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigator.clipboard?.writeText(wfWebhookUrl)}>
                              <Copy className="h-3 w-3 mr-1" />Copy URL
                            </Button>
                          )}
                        </>
                      ) : (
                        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => handleWebhookToggle(true)} disabled={webhookLoading}>
                          {webhookLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Webhook className="h-3 w-3 mr-1" />}
                          Enable webhook
                        </Button>
                      )}
                    </div>
                    {wfWebhookEnabled && wfWebhookSecret && (
                      <p className="mt-1 text-[10px] text-amber-600 dark:text-amber-500">Save the secret — it won&apos;t be shown again. Send as X-Webhook-Secret header.</p>
                    )}
                  </div>
                  <p className="text-[10px] text-muted-foreground">Save workflow to apply schedule.</p>
                </div>
              )}
            </div>
          )}
          <Button variant="outline" size="sm" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save
          </Button>
          <Button size="sm" onClick={handleRun} disabled={running || nodes.length === 0 || (!selectedWorkflowId && !workflowName.trim())}>
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Run
          </Button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Node palette */}
        <aside className="w-52 border-r border-border/60 p-3 shrink-0 overflow-y-auto">
          <p className="text-xs font-medium text-muted-foreground mb-2">Add step</p>
          <div className="space-y-1">
            {(Object.keys(STEP_META) as CanvasStepType[]).map((type) => {
              const meta = STEP_META[type];
              const Icon = meta.icon;
              return (
                <button
                  key={type}
                  onClick={() => addNode(type)}
                  className="w-full flex items-center gap-2 rounded-lg border border-border/60 px-3 py-2 text-left text-sm hover:bg-muted/50 transition-colors"
                >
                  <div className={`h-8 w-8 rounded flex items-center justify-center ${meta.color} text-white`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Canvas - React Flow */}
        <main className="flex-1 min-h-0 flex flex-col relative">
          <ReactFlowProvider>
            <WorkflowFlowCanvas
              steps={nodes}
              onStepsChange={(steps) =>
                setNodes(
                  steps.map((s) => ({
                    id: s.id ?? uuid(),
                    type: s.type,
                    label: s.label,
                    config: s.config,
                  }))
                )
              }
              onNodeSelect={setSelectedNodeId}
              selectedNodeId={selectedNodeId}
              readOnly={false}
            />
          </ReactFlowProvider>
          {nodes.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <p className="text-sm text-muted-foreground">Add steps from the left panel to build your workflow.</p>
            </div>
          )}
        </main>

        {/* Config panel */}
        <aside className="w-80 border-l border-border/60 shrink-0 overflow-y-auto">
          {connectionHints.length > 0 && !selectedNodeId && (
            <div className="p-3 border-b border-amber-500/30 bg-amber-500/5">
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />Connection hints
              </p>
              <ul className="mt-1.5 text-xs text-muted-foreground space-y-1">
                {connectionHints.slice(0, 3).map((h) => (
                  <li key={h.nodeId}>• {h.label}: {h.message.slice(0, 60)}{h.message.length > 60 ? '…' : ''}</li>
                ))}
              </ul>
              <p className="text-[10px] text-muted-foreground mt-1">Select a condition or loop node to see details.</p>
            </div>
          )}
          {selectedNode ? (
            <div className="p-4 space-y-4">
              {hintForSelectedNode && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs">
                  <p className="font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />Connection hint
                  </p>
                  <p className="text-muted-foreground mt-1">{hintForSelectedNode.message}</p>
                </div>
              )}
              <div className="flex items-center justify-between">
                <h3 className="font-medium flex items-center gap-2">
                  <Settings2 className="h-4 w-4" />
                  {selectedNode.label}
                </h3>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveNode(selectedNode.id, 'up')} title="Move up">
                    ↑
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveNode(selectedNode.id, 'down')} title="Move down">
                    ↓
                  </Button>
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Label</label>
                <Input
                  value={selectedNode.label}
                  onChange={(e) => updateNode(selectedNode.id, { label: e.target.value })}
                  className="mt-1 h-8"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Run if (optional)</label>
                <Input
                  value={selectedNode.config.run_if ?? ''}
                  onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, run_if: e.target.value } })}
                  placeholder="{{steps.0.output}} or leave empty"
                  className="mt-1 h-8 text-xs"
                />
                {(selectedNode.config.run_if ?? '').trim() && (
                  <Select
                    value={selectedNode.config.run_if_branch ?? 'true'}
                    onValueChange={(v) => updateNode(selectedNode.id, { config: { ...selectedNode.config, run_if_branch: v } })}
                  >
                    <SelectTrigger className="h-8 text-xs mt-1.5 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">Run when expression is true</SelectItem>
                      <SelectItem value="false">Run when expression is false (else branch)</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                <p className="text-[10px] text-muted-foreground mt-0.5">Use {"{{steps.N.output}}"} for condition steps. Set &quot;Run when false&quot; for else branch.</p>
              </div>
              {selectedNode.type === 'condition' && (
                <>
                  <div>
                    <label className="text-xs text-muted-foreground">Expression</label>
                    <Input
                      value={selectedNode.config.expression ?? ''}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, expression: e.target.value } })}
                      placeholder="{{steps.0.output}}"
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Operator</label>
                    <Select
                      value={selectedNode.config.operator ?? 'not_empty'}
                      onValueChange={(v) => updateNode(selectedNode.id, { config: { ...selectedNode.config, operator: v } })}
                    >
                      <SelectTrigger className="h-8 text-xs mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="not_empty">Not empty</SelectItem>
                        <SelectItem value="contains">Contains</SelectItem>
                        <SelectItem value="equals">Equals</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {(selectedNode.config.operator === 'contains' || selectedNode.config.operator === 'equals') && (
                    <div>
                      <label className="text-xs text-muted-foreground">Value</label>
                      <Input
                        value={selectedNode.config.value ?? ''}
                        onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, value: e.target.value } })}
                        placeholder="text to compare"
                        className="mt-1 h-8 text-xs"
                      />
                    </div>
                  )}
                  <p className="text-[10px] text-muted-foreground">Outputs "true" or "false". Use Run if on the next step: {"{{steps.N.output}}"}</p>
                  {conditionBranches && (
                    <div className="mt-3 pt-3 border-t border-border/60 space-y-3">
                      <p className="text-xs font-medium text-muted-foreground">Branch assignment</p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-2">
                          <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 mb-1">True branch</p>
                          {conditionBranches.trueSteps.length === 0 ? (
                            <p className="text-[10px] text-muted-foreground">No steps — add a step and set Run if + &quot;Run when true&quot;</p>
                          ) : (
                            <ul className="space-y-0.5">
                              {conditionBranches.trueSteps.map((s, i) => (
                                <li key={i} className="text-xs truncate flex items-center gap-1">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                                  {s.label}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div className="rounded-md border border-red-500/30 bg-red-500/5 p-2">
                          <p className="text-[10px] font-medium text-red-700 dark:text-red-400 mb-1">False branch</p>
                          {conditionBranches.falseSteps.length === 0 ? (
                            <p className="text-[10px] text-muted-foreground">No steps — set Run if + &quot;Run when false&quot;</p>
                          ) : (
                            <ul className="space-y-0.5">
                              {conditionBranches.falseSteps.map((s, i) => (
                                <li key={i} className="text-xs truncate flex items-center gap-1">
                                  <span className="h-1.5 w-1.5 rounded-full bg-red-500 shrink-0" />
                                  {s.label}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                      {conditionBranches.unassigned.length > 0 && (
                        <p className="text-[10px] text-amber-600 dark:text-amber-500">
                          {conditionBranches.unassigned.length} step(s) without Run if — they run in sequence; set Run if to assign to True/False.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
              {selectedNode.type === 'loop' && (
                <>
                  <div>
                    <label className="text-xs text-muted-foreground">Array expression</label>
                    <Input
                      value={selectedNode.config.array_expression ?? ''}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, array_expression: e.target.value } })}
                      placeholder="{{steps.0.output}}"
                      className="mt-1 h-8 text-xs"
                    />
                    <p className="text-[10px] text-muted-foreground mt-0.5">JSON array or expression that returns an array. Each item will be passed as {"{{item}}"}</p>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Item variable name</label>
                    <Input
                      value={selectedNode.config.item_variable ?? 'item'}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, item_variable: e.target.value } })}
                      placeholder="item"
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground">Loop steps run after this node. Output will be an array of results.</p>
                  {loopBodySteps && (
                    <div className="mt-3 pt-3 border-t border-border/60">
                      <p className="text-xs font-medium text-muted-foreground mb-2">Loop body (steps run per item)</p>
                      {loopBodySteps.length === 0 ? (
                        <p className="text-[10px] text-muted-foreground">No steps after this loop — add steps below; they will run once per item.</p>
                      ) : (
                        <ul className="space-y-1.5 rounded-md border border-pink-500/30 bg-pink-500/5 p-2">
                          {loopBodySteps.map((s, i) => (
                            <li key={i} className="text-xs flex items-center gap-2">
                              <span className="h-1.5 w-1.5 rounded-full bg-pink-500 shrink-0" />
                              <span className="truncate font-medium">{s.label}</span>
                              <Badge variant="outline" className="text-[9px] px-1 py-0 shrink-0">{s.type}</Badge>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </>
              )}
              {selectedNode.type === 'workflow' && (
                <>
                  <div>
                    <label className="text-xs text-muted-foreground">Workflow</label>
                    <Select
                      value={selectedNode.config.workflow_id ?? ''}
                      onValueChange={(v) => updateNode(selectedNode.id, { config: { ...selectedNode.config, workflow_id: v } })}
                    >
                      <SelectTrigger className="h-8 text-xs mt-1 w-full"><SelectValue placeholder="Select a workflow" /></SelectTrigger>
                      <SelectContent>
                        {workflows.filter((w) => w.id !== selectedWorkflowId).map((w) => (
                          <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>
                        ))}
                        {workflows.filter((w) => w.id !== selectedWorkflowId).length === 0 && (
                          <SelectItem value="" disabled>No other workflows</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Trigger input (optional)</label>
                    <Input
                      value={selectedNode.config.trigger_input ?? '{{input}}'}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, trigger_input: e.target.value } })}
                      placeholder="{{input}}"
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground">Runs the selected workflow. Use {"{{input}}"} or {"{{steps.N.output}}"} to pass data.</p>
                </>
              )}
              {selectedNode.type === 'search' && (
                <>
                  <div>
                    <label className="text-xs text-muted-foreground">Query</label>
                    <Input
                      value={selectedNode.config.query ?? ''}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, query: e.target.value } })}
                      placeholder="{{input}}"
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Limit</label>
                    <Input
                      type="number"
                      value={selectedNode.config.limit ?? '5'}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, limit: e.target.value } })}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                </>
              )}
              {selectedNode.type === 'agent' && (
                <>
                  <div>
                    <label className="text-xs text-muted-foreground">Agent</label>
                    <Select
                      value={selectedNode.config.agent_id ?? '__none__'}
                      onValueChange={(v) =>
                        updateNode(selectedNode.id, {
                          config: { ...selectedNode.config, agent_id: v === '__none__' ? '' : v },
                        })
                      }
                    >
                      <SelectTrigger className="h-8 text-xs mt-1">
                        <SelectValue placeholder="Use inline instructions" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">Inline instructions</SelectItem>
                        {agents.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Choose an agent to reuse its system instructions.
                    </p>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Message</label>
                    <Input
                      value={selectedNode.config.message ?? ''}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, message: e.target.value } })}
                      placeholder="{{input}}"
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Instructions</label>
                    <textarea
                      value={selectedNode.config.instructions ?? ''}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, instructions: e.target.value } })}
                      className="mt-1 w-full min-h-16 rounded border border-input bg-background px-2 py-1.5 text-xs"
                      placeholder="Optional system instructions"
                    />
                  </div>
                </>
              )}
              {selectedNode.type === 'transform' && (
                <div>
                  <label className="text-xs text-muted-foreground">Prompt</label>
                  <textarea
                    value={selectedNode.config.prompt ?? ''}
                    onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, prompt: e.target.value } })}
                    className="mt-1 w-full min-h-20 rounded border border-input bg-background px-2 py-1.5 text-xs"
                    placeholder="Summarize: {{steps.0.output}}"
                  />
                </div>
              )}
              {(selectedNode.type === 'webhook' || selectedNode.type === 'http') && (
                <>
                  <div>
                    <label className="text-xs text-muted-foreground">URL</label>
                    <Input
                      value={selectedNode.config.url ?? ''}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, url: e.target.value } })}
                      placeholder="https://api.example.com"
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Method</label>
                    <Select
                      value={selectedNode.config.method ?? 'POST'}
                      onValueChange={(v) => updateNode(selectedNode.id, { config: { ...selectedNode.config, method: v } })}
                    >
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="GET">GET</SelectItem>
                        <SelectItem value="POST">POST</SelectItem>
                        <SelectItem value="PUT">PUT</SelectItem>
                        <SelectItem value="PATCH">PATCH</SelectItem>
                        <SelectItem value="DELETE">DELETE</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Body (JSON)</label>
                    <textarea
                      value={selectedNode.config.payload ?? '{}'}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, payload: e.target.value } })}
                      className="mt-1 w-full min-h-16 rounded border border-input bg-background px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                </>
              )}
              {selectedNode.type === 'salesforce' && (
                <>
                  <div>
                    <label className="text-xs text-muted-foreground">Org ID</label>
                    <Input
                      value={selectedNode.config.org_id ?? ''}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, org_id: e.target.value } })}
                      placeholder="Salesforce org UUID"
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Action</label>
                    <Select
                      value={selectedNode.config.action ?? 'query'}
                      onValueChange={(v) => updateNode(selectedNode.id, { config: { ...selectedNode.config, action: v } })}
                    >
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="query">Query</SelectItem>
                        <SelectItem value="create">Create</SelectItem>
                        <SelectItem value="update">Update</SelectItem>
                        <SelectItem value="delete">Delete</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Object</label>
                    <Input
                      value={selectedNode.config.object ?? 'Account'}
                      onChange={(e) => updateNode(selectedNode.id, { config: { ...selectedNode.config, object: e.target.value } })}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="p-6 text-center text-sm text-muted-foreground">
              Select a node to configure
            </div>
          )}

          {runOutput !== null && (
            <div className="p-4 border-t border-border/60">
              <p className="text-xs font-medium text-muted-foreground mb-2">Last run output</p>
              <pre className="text-xs bg-muted/50 rounded p-2 overflow-auto max-h-40 whitespace-pre-wrap break-words">
                {runOutput}
              </pre>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
