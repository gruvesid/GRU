'use client';

import { useState, useEffect, useCallback } from 'react';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Plus, RefreshCw, Loader2, Mail, Activity, BarChart2,
  Building2, Tag, Bell, Filter, ChevronLeft, ChevronRight, CheckCircle2, AlertCircle,
  Search, TrendingUp, TrendingDown, Minus, AlertTriangle, ArrowUpRight, Sparkles, Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

// ── Types ───────────────────────────────────────────────────────────────────

interface AccountCard {
  id: string;
  name: string;
  clientName: string | null;
  priority: string;
  connectorId: string;
  status: string;
  lastIngestedAt: string | null;
  lastSyncStatus: string | null;
  nextSyncAt: string | null;
  health: { score: 'green' | 'amber' | 'red'; scoreNumeric: number; computedAt: string } | null;
  signals: { escalation: number; risk: number; appreciation: number };
  openActions: number;
  trend: 'improving' | 'worsening' | 'stable';
}

interface CommandCenterData {
  summary: { red: number; amber: number; green: number; noData: number; total: number };
  accounts: AccountCard[];
}

interface EmailConnector {
  id: string;
  name: string;
  connectorId: string;
}

// ── Constants ────────────────────────────────────────────────────────────────

const CONNECTOR_TYPES = [
  { value: 'gmail', label: 'Gmail', queryDefault: 'is:inbox' },
  { value: 'outlook', label: 'Outlook', queryDefault: '' },
];

const PRIORITY_OPTIONS = [
  { value: 'tier1', label: 'Tier 1 — Critical', color: 'text-red-600' },
  { value: 'tier2', label: 'Tier 2 — Standard', color: 'text-amber-600' },
  { value: 'tier3', label: 'Tier 3 — Low', color: 'text-muted-foreground' },
];

const STEPS = [
  { id: 1, label: 'Account Details', icon: Building2 },
  { id: 2, label: 'Email Source', icon: Filter },
  { id: 3, label: 'Alerts & Signals', icon: Bell },
];

const PRIORITY_LABEL: Record<string, string> = {
  tier1: 'Tier 1',
  tier2: 'Tier 2',
  tier3: 'Tier 3',
};

const PRIORITY_ORDER: Record<string, number> = { tier1: 0, tier2: 1, tier3: 2 };

const AUTO_REFRESH_MS = 5 * 60 * 1000; // 5 minutes

// ── Helper components ─────────────────────────────────────────────────────────

function HealthDot({ score, animated }: { score: 'green' | 'amber' | 'red'; animated?: boolean }) {
  const base = 'inline-block w-2.5 h-2.5 rounded-full flex-shrink-0';
  const color = score === 'green' ? 'bg-emerald-500' : score === 'amber' ? 'bg-amber-500' : 'bg-red-500';
  return <span className={`${base} ${color} ${animated && score === 'red' ? 'animate-pulse' : ''}`} />;
}

function TrendIcon({ trend }: { trend: 'improving' | 'worsening' | 'stable' }) {
  if (trend === 'improving') return <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />;
  if (trend === 'worsening') return <TrendingDown className="h-3.5 w-3.5 text-red-500" />;
  return <Minus className="h-3.5 w-3.5 text-muted-foreground" />;
}

function formatRelative(s?: string | null) {
  if (!s) return 'Never';
  const diff = Date.now() - new Date(s).getTime();
  const h = Math.floor(diff / 3600000);
  if (h < 1) return 'Just now';
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(s).toLocaleDateString();
}

function buildSearchQuery(connectorType: string, fromEmail: string, subjectFilter: string, manual: string): string {
  if (manual.trim()) return manual.trim();
  const parts: string[] = [];
  if (connectorType === 'gmail') parts.push('is:inbox');
  if (fromEmail.trim()) parts.push(`from:${fromEmail.trim()}`);
  if (subjectFilter.trim()) parts.push(`subject:${subjectFilter.trim()}`);
  return parts.join(' ') || (connectorType === 'gmail' ? 'is:inbox' : '');
}

// ── Account Card ─────────────────────────────────────────────────────────────

const INGEST_STEPS = ['emails', 'signals', 'health', 'notifications'] as const;
type IngestStep = typeof INGEST_STEPS[number];

const INGEST_STEP_LABEL: Record<IngestStep, string> = {
  emails: 'Ingesting emails',
  signals: 'Running signal analysis',
  health: 'Calculating health score',
  notifications: 'Sending notifications',
};

function AccountCardComponent({
  account,
  ingestingId,
  ingestStep,
  generatingId,
  onIngest,
  onGenerateSummary,
  onDelete,
}: {
  account: AccountCard;
  ingestingId: string | null;
  ingestStep: IngestStep | null;
  generatingId: string | null;
  onIngest: (id: string, e: React.MouseEvent) => void;
  onGenerateSummary: (id: string, e: React.MouseEvent) => void;
  onDelete: (id: string, name: string, e: React.MouseEvent) => void;
}) {
  const health = account.health;
  const borderColor = !health
    ? 'border-border'
    : health.score === 'red'
      ? 'border-red-400/70'
      : health.score === 'amber'
        ? 'border-amber-400/70'
        : 'border-emerald-400/40';

  const PRIORITY_COLORS: Record<string, string> = {
    tier1: 'text-red-600 border-red-400',
    tier2: 'text-amber-600 border-amber-400',
    tier3: 'text-muted-foreground border-border',
  };

  return (
    <Link href={`/pulse/projects/${account.id}`} className="block group">
      <div className={`rounded-xl border-2 p-4 bg-card hover:shadow-md transition-all duration-200 h-full flex flex-col gap-3 ${borderColor}`}>

        {/* Top row: health + trend + priority */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {health ? (
              <HealthDot score={health.score} animated />
            ) : (
              <span className="w-2.5 h-2.5 rounded-full bg-muted flex-shrink-0" />
            )}
            <span className={`text-xs font-semibold uppercase tracking-wide ${health?.score === 'red' ? 'text-red-500' : health?.score === 'amber' ? 'text-amber-500' : health?.score === 'green' ? 'text-emerald-500' : 'text-muted-foreground'}`}>
              {health?.score ?? 'No data'}
            </span>
            {health?.scoreNumeric !== undefined && (
              <span className="text-xs font-bold tabular-nums text-foreground/70">
                {health.scoreNumeric.toFixed(0)}<span className="font-normal text-muted-foreground">/100</span>
              </span>
            )}
            <TrendIcon trend={account.trend} />
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <Badge variant="outline" className={`text-xs ${PRIORITY_COLORS[account.priority] ?? ''}`}>
              {PRIORITY_LABEL[account.priority] ?? account.priority}
            </Badge>
            {account.status === 'paused' && (
              <Badge variant="outline" className="text-xs text-muted-foreground">Paused</Badge>
            )}
          </div>
        </div>

        {/* Account name */}
        <div className="min-w-0">
          <p className="font-semibold text-base leading-tight truncate group-hover:text-primary transition-colors">
            {account.clientName || account.name}
          </p>
          {account.clientName && (
            <p className="text-xs text-muted-foreground truncate">{account.name}</p>
          )}
        </div>

        {/* Signal counts */}
        <div className="flex gap-3 text-sm">
          <div className="flex items-center gap-1">
            <AlertTriangle className="h-3.5 w-3.5 text-red-500" />
            <span className="font-medium text-red-600">{account.signals.escalation}</span>
            <span className="text-xs text-muted-foreground">escalations</span>
          </div>
          <div className="flex items-center gap-1">
            <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
            <span className="font-medium text-amber-600">{account.signals.risk}</span>
            <span className="text-xs text-muted-foreground">risks</span>
          </div>
          <div className="flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            <span className="font-medium text-emerald-600">{account.signals.appreciation}</span>
          </div>
        </div>

        {/* Bottom row: last sync + next sync + quick actions */}
        <div className="flex items-center justify-between mt-auto pt-2 border-t border-border/50">
          <div className="text-xs text-muted-foreground space-y-0.5">
            <p className="flex items-center gap-1">
              {account.lastSyncStatus === 'success' ? (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 flex-shrink-0" />
              ) : account.lastSyncStatus === 'error' ? (
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 flex-shrink-0" />
              ) : (
                <Mail className="h-3 w-3" />
              )}
              <span className={account.lastSyncStatus === 'error' ? 'text-red-400' : ''}>
                {account.lastSyncStatus === 'error' ? 'Sync failed · ' : 'Synced · '}
                {formatRelative(account.lastIngestedAt)}
              </span>
            </p>
            {account.nextSyncAt && (
              <p className="flex items-center gap-1 text-muted-foreground/70">
                <span>Next · {formatRelative(account.nextSyncAt)}</span>
              </p>
            )}
            {account.openActions > 0 && (
              <p className="text-amber-600 font-medium">{account.openActions} open actions</p>
            )}
          </div>
          <div className="flex items-center gap-1.5" onClick={(e) => e.preventDefault()}>
            {ingestingId === account.id && ingestStep ? (
              <div className="flex items-center gap-1.5 mr-1">
                <Loader2 className="h-3 w-3 animate-spin text-amber-500 flex-shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="text-[10px] text-amber-500 font-medium leading-tight">
                    {INGEST_STEP_LABEL[ingestStep]}
                  </span>
                  <span className="text-[9px] text-muted-foreground leading-tight">
                    Step {INGEST_STEPS.indexOf(ingestStep) + 1} of {INGEST_STEPS.length}
                  </span>
                </div>
              </div>
            ) : (
              <button
                onClick={(e) => onIngest(account.id, e)}
                disabled={ingestingId === account.id}
                className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                title="Run full sync: ingest → signals → health → notifications"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              onClick={(e) => onGenerateSummary(account.id, e)}
              disabled={generatingId === account.id}
              className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
              title="Generate summary"
            >
              {generatingId === account.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              onClick={(e) => onDelete(account.id, account.name, e)}
              className="p-1.5 rounded-md hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors"
              title="Delete project"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <span className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors" title="View account">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function PulsePage() {
  const { get, post, isReady, delete: del } = useApi();

  // Command center state
  const [data, setData] = useState<CommandCenterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [ingestingId, setIngestingId] = useState<string | null>(null);
  const [ingestStep, setIngestStep] = useState<IngestStep | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [healthFilter, setHealthFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // New project dialog state
  const [allConnectors, setAllConnectors] = useState<EmailConnector[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [step, setStep] = useState(1);

  // Step 1: Account Details
  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('tier2');

  // Step 2: Email Source
  const [connectorType, setConnectorType] = useState<'gmail' | 'outlook'>('gmail');
  const [connectorInstanceId, setConnectorInstanceId] = useState('');
  const [fromEmail, setFromEmail] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [manualQuery, setManualQuery] = useState('');
  const [showManualQuery, setShowManualQuery] = useState(false);
  const [maxEmails, setMaxEmails] = useState(100);

  // Step 3: Alerts & Signals
  const [alertEmails, setAlertEmails] = useState('');
  const [amberThreshold, setAmberThreshold] = useState(3);
  const [redThreshold, setRedThreshold] = useState(5);
  const [windowDays, setWindowDays] = useState(7);

  const filteredConnectors = allConnectors.filter((c) => c.connectorId === connectorType);
  const builtQuery = buildSearchQuery(connectorType, fromEmail, subjectFilter, manualQuery);

  // ── Data fetching ─────────────────────────────────────────────────────────

  const fetchData = useCallback(async () => {
    try {
      const res = await get('/v1/pulse/command-center');
      if (res.ok) {
        const d = await res.json();
        setData(d);
        setLastUpdated(new Date());
      }
    } catch (e) {
      console.error('Command center fetch failed:', e);
    } finally {
      setLoading(false);
    }
  }, [get]);

  const fetchConnectors = useCallback(async () => {
    try {
      const res = await get('/v1/pulse/connectors/all');
      const d = await res.json();
      setAllConnectors(d.connectors ?? []);
    } catch (e) {
      console.error('Failed to fetch connectors:', e);
      setAllConnectors([]);
    }
  }, [get]);

  useEffect(() => {
    if (!isReady) return;
    setLoading(true);
    fetchData();
    fetchConnectors();
    const timer = setInterval(fetchData, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [isReady, fetchData, fetchConnectors]);

  useEffect(() => {
    setConnectorInstanceId('');
    setManualQuery('');
  }, [connectorType]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleIngest = async (accountId: string, e: React.MouseEvent) => {
    e.preventDefault();
    setIngestingId(accountId);
    try {
      setIngestStep('emails');
      await post(`/v1/pulse/projects/${accountId}/ingest`, { sync: true });
      setIngestStep('signals');
      await post(`/v1/pulse/projects/${accountId}/signals/reextract`, {});
      setIngestStep('health');
      const healthRes = await post(`/v1/pulse/projects/${accountId}/health/recompute?force=true`, {});
      // Show notifications step briefly (health/recompute now triggers notifications internally)
      setIngestStep('notifications');
      await new Promise((r) => setTimeout(r, 800));
      await fetchData();
    } catch (err) {
      console.error('Ingest pipeline failed:', err);
    } finally {
      setIngestingId(null);
      setIngestStep(null);
    }
  };

  const handleGenerateSummary = async (accountId: string, e: React.MouseEvent) => {
    e.preventDefault();
    setGeneratingId(accountId);
    try {
      await post(`/v1/pulse/projects/${accountId}/summaries/generate`, { periodDays: 7 });
    } catch {}
    finally { setGeneratingId(null); }
  };

  const handleDelete = (id: string, name: string, e: React.MouseEvent) => {
    e.preventDefault();
    setDeleteTarget({ id, name });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await del(`/v1/pulse/projects/${deleteTarget.id}`);
      setData((prev) => prev ? { ...prev, accounts: prev.accounts.filter((a) => a.id !== deleteTarget.id) } : prev);
      setDeleteTarget(null);
    } catch {}
    finally { setDeleting(false); }
  };

  const resetForm = () => {
    setStep(1);
    setName(''); setClientName(''); setDescription(''); setPriority('tier2');
    setConnectorType('gmail'); setConnectorInstanceId('');
    setFromEmail(''); setSubjectFilter(''); setManualQuery(''); setShowManualQuery(false); setMaxEmails(100);
    setAlertEmails(''); setAmberThreshold(3); setRedThreshold(5); setWindowDays(7);
  };

  const handleCreate = async () => {
    if (!name.trim() || !connectorInstanceId) return;
    setCreating(true);
    try {
      await post('/v1/pulse/projects', {
        name: name.trim(),
        connectorId: connectorType,
        connectorInstanceId,
        config: {
          client_name: clientName.trim() || undefined,
          description: description.trim() || undefined,
          priority,
          search_query: builtQuery || (connectorType === 'gmail' ? 'is:inbox' : ''),
          monitoring_email: fromEmail.trim() || undefined,
          max_emails_per_poll: maxEmails,
          alert_emails: alertEmails.trim() || undefined,
          escalation_amber_threshold: amberThreshold,
          escalation_red_threshold: redThreshold,
          health_window_days: windowDays,
        },
      });
      setShowCreate(false);
      resetForm();
      fetchData();
    } catch (e) {
      console.error('Create failed:', e);
      alert((e as Error).message || 'Failed to create project');
    } finally {
      setCreating(false);
    }
  };

  // ── Filtering ─────────────────────────────────────────────────────────────

  const filtered = (data?.accounts ?? []).filter((a) => {
    const term = search.toLowerCase();
    const matchSearch = !term ||
      a.name.toLowerCase().includes(term) ||
      (a.clientName ?? '').toLowerCase().includes(term);
    const matchHealth = healthFilter === 'all' || (a.health?.score ?? 'none') === healthFilter || (healthFilter === 'none' && !a.health);
    const matchPriority = priorityFilter === 'all' || a.priority === priorityFilter;
    return matchSearch && matchHealth && matchPriority;
  });

  const canProceedStep1 = name.trim().length > 0;
  const canProceedStep2 = !!connectorInstanceId;
  const isLastStep = step === 3;
  const s = data?.summary;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-6 px-4 sm:px-6 lg:px-8 py-6">

      {/* ── Header ── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Activity className="h-6 w-6 text-emerald-500" />
            Pulse
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            All accounts at a glance — sorted by risk.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {lastUpdated && (
            <span className="text-xs text-muted-foreground hidden sm:block">
              Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          <Button variant="outline" size="sm" onClick={() => { setLoading(true); void fetchData(); }}>
            <RefreshCw className="h-4 w-4 mr-1" />Refresh
          </Button>
          <Link href="/pulse/compare">
            <Button variant="outline">
              <BarChart2 className="h-4 w-4 mr-2" />
              Compare
            </Button>
          </Link>
          <Button onClick={() => { resetForm(); setShowCreate(true); }}>
            <Plus className="h-4 w-4 mr-2" />
            New Project
          </Button>
        </div>
      </div>

      {/* ── Loading ── */}
      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          {/* ── Summary Bar ── */}
          {s && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div
                onClick={() => setHealthFilter(healthFilter === 'red' ? 'all' : 'red')}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 cursor-pointer transition-colors ${healthFilter === 'red' ? 'bg-red-50 border-red-300 dark:bg-red-950/40 dark:border-red-700' : 'hover:bg-muted/50'}`}
              >
                <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse flex-shrink-0" />
                <div>
                  <p className="text-2xl font-bold text-red-600">{s.red}</p>
                  <p className="text-xs text-muted-foreground">RED</p>
                </div>
              </div>
              <div
                onClick={() => setHealthFilter(healthFilter === 'amber' ? 'all' : 'amber')}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 cursor-pointer transition-colors ${healthFilter === 'amber' ? 'bg-amber-50 border-amber-300 dark:bg-amber-950/40 dark:border-amber-700' : 'hover:bg-muted/50'}`}
              >
                <span className="w-3 h-3 rounded-full bg-amber-500 flex-shrink-0" />
                <div>
                  <p className="text-2xl font-bold text-amber-600">{s.amber}</p>
                  <p className="text-xs text-muted-foreground">AMBER</p>
                </div>
              </div>
              <div
                onClick={() => setHealthFilter(healthFilter === 'green' ? 'all' : 'green')}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 cursor-pointer transition-colors ${healthFilter === 'green' ? 'bg-emerald-50 border-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-700' : 'hover:bg-muted/50'}`}
              >
                <span className="w-3 h-3 rounded-full bg-emerald-500 flex-shrink-0" />
                <div>
                  <p className="text-2xl font-bold text-emerald-600">{s.green}</p>
                  <p className="text-xs text-muted-foreground">GREEN</p>
                </div>
              </div>
              {s.noData > 0 && (
                <div className="flex items-center gap-3 rounded-xl border px-4 py-3">
                  <span className="w-3 h-3 rounded-full bg-muted flex-shrink-0" />
                  <div>
                    <p className="text-2xl font-bold text-muted-foreground">{s.noData}</p>
                    <p className="text-xs text-muted-foreground">No data</p>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-3 rounded-xl border px-4 py-3 bg-muted/20">
                <Building2 className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                <div>
                  <p className="text-2xl font-bold">{s.total}</p>
                  <p className="text-xs text-muted-foreground">Total</p>
                </div>
              </div>
            </div>
          )}

          {/* ── Filters ── */}
          {(data?.accounts.length ?? 0) > 0 && (
            <div className="flex gap-3 flex-wrap items-center">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search accounts..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <div className="flex items-center gap-1">
                <Filter className="h-4 w-4 text-muted-foreground" />
                {(['all', 'tier1', 'tier2', 'tier3'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setPriorityFilter(t)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${priorityFilter === t ? 'bg-primary text-primary-foreground border-primary' : 'border-border hover:bg-muted'}`}
                  >
                    {t === 'all' ? 'All tiers' : PRIORITY_LABEL[t]}
                  </button>
                ))}
              </div>
              {(healthFilter !== 'all' || priorityFilter !== 'all' || search) && (
                <Button variant="ghost" size="sm" onClick={() => { setHealthFilter('all'); setPriorityFilter('all'); setSearch(''); }}>
                  Clear filters
                </Button>
              )}
            </div>
          )}

          {/* ── Account Grid / Empty State ── */}
          {filtered.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              {(data?.accounts.length ?? 0) === 0 ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-16 text-center">
                    <Mail className="h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="text-lg font-medium">No projects yet</h3>
                    <p className="text-muted-foreground text-sm mt-1 max-w-sm">
                      Create a project to monitor a client Gmail or Outlook inbox for escalation signals, sentiment trends, and health indicators.
                    </p>
                    <Button className="mt-4" onClick={() => { resetForm(); setShowCreate(true); }}>
                      <Plus className="h-4 w-4 mr-2" />
                      Create First Project
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <p>No accounts match your filters.</p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map((account) => (
                <AccountCardComponent
                  key={account.id}
                  account={account}
                  ingestingId={ingestingId}
                  ingestStep={ingestStep}
                  generatingId={generatingId}
                  onIngest={handleIngest}
                  onGenerateSummary={handleGenerateSummary}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* ── Create Project Dialog — Multi-Step Wizard ── */}
      <Dialog open={showCreate} onOpenChange={(o) => { if (!o) { setShowCreate(false); resetForm(); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>New Pulse Project</DialogTitle>
          </DialogHeader>

          {/* Step Indicator */}
          <div className="flex items-center gap-0 mb-2">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              const done = step > s.id;
              const active = step === s.id;
              return (
                <div key={s.id} className="flex items-center flex-1 min-w-0">
                  <div className={cn(
                    'flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium transition-colors flex-1 min-w-0',
                    active ? 'bg-primary text-primary-foreground' : done ? 'text-emerald-600' : 'text-muted-foreground'
                  )}>
                    {done ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <Icon className="h-3.5 w-3.5 shrink-0" />}
                    <span className="truncate hidden sm:block">{s.label}</span>
                  </div>
                  {i < STEPS.length - 1 && <div className="w-4 h-px bg-border shrink-0 mx-1" />}
                </div>
              );
            })}
          </div>

          {/* ── Step 1: Account Details ── */}
          {step === 1 && (
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label>Project name <span className="text-red-500">*</span></Label>
                <Input
                  placeholder="e.g. Project Alpha — Q2 2026"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                />
                <p className="text-xs text-muted-foreground">Internal name for this monitoring project.</p>
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" />Client / Account name</Label>
                <Input
                  placeholder="e.g. Acme Corp"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">Who is this project for? Shown on the project list.</p>
              </div>

              <div className="space-y-1.5">
                <Label>Description</Label>
                <Input
                  placeholder="e.g. Monitor delivery status & client escalations"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5"><Tag className="h-3.5 w-3.5" />Account priority</Label>
                <div className="grid grid-cols-3 gap-2">
                  {PRIORITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setPriority(opt.value)}
                      className={cn(
                        'border rounded-lg px-3 py-2.5 text-xs font-medium text-left transition-all',
                        priority === opt.value
                          ? 'border-primary bg-primary/5 text-foreground'
                          : 'border-border text-muted-foreground hover:border-muted-foreground/50'
                      )}
                    >
                      <span className={cn('block font-bold mb-0.5', opt.color)}>{opt.value.toUpperCase()}</span>
                      <span>{opt.label.split('—')[1]?.trim()}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── Step 2: Email Source ── */}
          {step === 2 && (
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label>Email provider</Label>
                <div className="grid grid-cols-2 gap-2">
                  {CONNECTOR_TYPES.map((t) => (
                    <button
                      key={t.value}
                      onClick={() => setConnectorType(t.value as 'gmail' | 'outlook')}
                      className={cn(
                        'border rounded-lg px-4 py-2.5 text-sm font-medium transition-all',
                        connectorType === t.value
                          ? 'border-primary bg-primary/5'
                          : 'border-border text-muted-foreground hover:border-muted-foreground/50'
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>{connectorType === 'gmail' ? 'Gmail' : 'Outlook'} connector <span className="text-red-500">*</span></Label>
                <Select value={connectorInstanceId} onValueChange={setConnectorInstanceId}>
                  <SelectTrigger>
                    <SelectValue placeholder={`Select ${connectorType === 'gmail' ? 'Gmail' : 'Outlook'} account`} />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredConnectors.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {filteredConnectors.length === 0 && (
                  <p className="text-xs text-amber-600 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    No {connectorType === 'gmail' ? 'Gmail' : 'Outlook'} connectors found. Add one in Connectors first.
                  </p>
                )}
              </div>

              {/* Email Filter Builder */}
              <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Email filter</p>

                <div className="space-y-1.5">
                  <Label className="text-xs">Monitor emails from (sender)</Label>
                  <Input
                    type="email"
                    placeholder="e.g. client@acmecorp.com"
                    value={fromEmail}
                    onChange={(e) => setFromEmail(e.target.value)}
                    className="h-8 text-sm"
                  />
                  <p className="text-xs text-muted-foreground">Filter to emails from a specific person or domain.</p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Subject contains keyword</Label>
                  <Input
                    placeholder="e.g. Project Alpha, Delivery, Support"
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    className="h-8 text-sm"
                  />
                  <p className="text-xs text-muted-foreground">Only pick up emails with this keyword in the subject line.</p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Max emails per sync</Label>
                  <Input
                    type="number"
                    min={10}
                    max={200}
                    value={maxEmails}
                    onChange={(e) => setMaxEmails(Math.max(10, Math.min(200, parseInt(e.target.value) || 100)))}
                    className="h-8 text-sm w-24"
                  />
                </div>

                <button
                  onClick={() => setShowManualQuery(!showManualQuery)}
                  className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
                >
                  {showManualQuery ? 'Hide' : 'Advanced: override with manual query'}
                </button>
                {showManualQuery && (
                  <div className="space-y-1">
                    <Input
                      placeholder={connectorType === 'gmail' ? 'e.g. is:inbox from:client@example.com label:project' : 'Leave blank for inbox'}
                      value={manualQuery}
                      onChange={(e) => setManualQuery(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                )}

                {/* Query preview */}
                <div className="rounded bg-background border px-3 py-2">
                  <p className="text-[10px] text-muted-foreground mb-0.5">Query preview</p>
                  <p className="text-xs font-mono text-foreground">{builtQuery || <span className="text-muted-foreground italic">all inbox emails</span>}</p>
                </div>
              </div>
            </div>
          )}

          {/* ── Step 3: Alerts & Signals ── */}
          {step === 3 && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Health thresholds</p>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Window (days)</Label>
                    <Input type="number" min={1} max={90} value={windowDays}
                      onChange={(e) => setWindowDays(Math.max(1, Math.min(90, parseInt(e.target.value) || 7)))}
                      className="h-8 text-sm" />
                    <p className="text-[10px] text-muted-foreground">Days of data</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-amber-600">Amber at</Label>
                    <Input type="number" min={1} max={20} value={amberThreshold}
                      onChange={(e) => setAmberThreshold(Math.max(1, Math.min(20, parseInt(e.target.value) || 3)))}
                      className="h-8 text-sm" />
                    <p className="text-[10px] text-muted-foreground">escalations</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-red-600">Red at</Label>
                    <Input type="number" min={1} max={50} value={redThreshold}
                      onChange={(e) => setRedThreshold(Math.max(1, Math.min(50, parseInt(e.target.value) || 5)))}
                      className="h-8 text-sm" />
                    <p className="text-[10px] text-muted-foreground">escalations</p>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5"><Bell className="h-3.5 w-3.5" />Alert recipients</Label>
                <Input
                  type="text"
                  placeholder="e.g. manager@company.com, team@company.com"
                  value={alertEmails}
                  onChange={(e) => setAlertEmails(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Comma-separated emails to notify when health turns RED. Leave blank to notify only yourself.
                </p>
              </div>

              {/* Summary */}
              <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5 text-xs">
                <p className="font-semibold text-muted-foreground uppercase tracking-wide text-[10px] mb-2">Project summary</p>
                <div className="grid grid-cols-2 gap-1">
                  <span className="text-muted-foreground">Project</span><span className="font-medium truncate">{name}</span>
                  {clientName && <><span className="text-muted-foreground">Client</span><span className="font-medium">{clientName}</span></>}
                  <span className="text-muted-foreground">Priority</span><span className="font-medium">{PRIORITY_OPTIONS.find(o => o.value === priority)?.label?.split('—')[1]?.trim() || priority}</span>
                  <span className="text-muted-foreground">Provider</span><span className="font-medium capitalize">{connectorType}</span>
                  <span className="text-muted-foreground">Query</span><span className="font-mono truncate">{builtQuery || 'inbox'}</span>
                  <span className="text-muted-foreground">Amber at</span><span className="font-medium text-amber-600">{amberThreshold} escalations</span>
                  <span className="text-muted-foreground">Red at</span><span className="font-medium text-red-600">{redThreshold} escalations</span>
                </div>
              </div>
            </div>
          )}

          {/* Navigation */}
          <div className="flex items-center justify-between pt-2 border-t">
            <Button variant="outline" size="sm" onClick={() => step > 1 ? setStep(step - 1) : (setShowCreate(false), resetForm())}>
              <ChevronLeft className="h-4 w-4 mr-1" />
              {step === 1 ? 'Cancel' : 'Back'}
            </Button>
            <span className="text-xs text-muted-foreground">Step {step} of {STEPS.length}</span>
            {isLastStep ? (
              <Button size="sm" onClick={handleCreate} disabled={creating || !name.trim() || !connectorInstanceId}>
                {creating ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <CheckCircle2 className="h-4 w-4 mr-1" />}
                Create project
              </Button>
            ) : (
              <Button size="sm"
                onClick={() => setStep(step + 1)}
                disabled={step === 1 ? !canProceedStep1 : step === 2 ? !canProceedStep2 : false}
              >
                Next <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirm Dialog ── */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Project</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete{' '}
            <span className="font-semibold text-foreground">{deleteTarget?.name}</span>?
            This will permanently remove all emails, signals, and history.
          </p>
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1" />
              ) : (
                <Trash2 className="h-4 w-4 mr-1" />
              )}
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
