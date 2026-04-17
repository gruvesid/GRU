'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { formatCellValue } from '@/lib/format-cell';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  ArrowLeft, Download, Share2, Loader2, Sparkles, BarChart2, Copy, Check, AlertCircle, RefreshCw,
  FileText, Pencil, Trash2, Play, GripVertical, Plus, Save, Eye, EyeOff, Hash, TrendingUp,
  PieChartIcon, AreaChartIcon, Table2, Type, Minus,
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, AreaChart, Area, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';

const ResponsiveGridLayout = dynamic<any>(
  () => import('react-grid-layout').then((mod) => (mod as any).Responsive ?? (mod as any).default),
  { ssr: false }
);

// ─── Constants ───────────────────────────────────────────────────────────────
const CHART_COLORS = ['#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#84cc16'];
const TABLE_PAGE_SIZE = 10;

const tooltipStyle = {
  fontSize: 12,
  background: 'hsl(var(--card, 0 0% 100%))',
  border: '1px solid hsl(var(--border, 0 0% 89.8%))',
  borderRadius: 6,
};

// ─── Types ───────────────────────────────────────────────────────────────────
interface Comp {
  id: string;
  dashboard_id: string;
  component_type: string;
  title: string;
  config: string;
  position_x: number;
  position_y: number;
  width: number;
  height: number;
}

interface SenseTable {
  id: string;
  name: string;
  display_name: string | null;
  columns: { id: string; name: string; display_name: string | null; data_type: string }[];
}

interface ChartMeta { aggregation?: string; column?: string; group_by?: string; date_col?: string }

// ─── Palette ─────────────────────────────────────────────────────────────────
const PALETTE = [
  { type: 'kpi',        label: 'KPI',        icon: <Hash className="h-3 w-3" />,           defaultW: 3,  defaultH: 2, color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25' },
  { type: 'chart_bar',  label: 'Bar Chart',  icon: <BarChart2 className="h-3 w-3" />,      defaultW: 6,  defaultH: 4, color: 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25' },
  { type: 'chart_line', label: 'Line Chart', icon: <TrendingUp className="h-3 w-3" />,     defaultW: 6,  defaultH: 4, color: 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25' },
  { type: 'chart_area', label: 'Area Chart', icon: <AreaChartIcon className="h-3 w-3" />,  defaultW: 6,  defaultH: 4, color: 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25' },
  { type: 'chart_pie',  label: 'Pie Chart',  icon: <PieChartIcon className="h-3 w-3" />,   defaultW: 6,  defaultH: 4, color: 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25' },
  { type: 'table',      label: 'Table',      icon: <Table2 className="h-3 w-3" />,         defaultW: 12, defaultH: 5, color: 'bg-violet-500/15 text-violet-300 border-violet-500/30 hover:bg-violet-500/25' },
  { type: 'insight',    label: 'Insight',    icon: <Sparkles className="h-3 w-3" />,        defaultW: 12, defaultH: 3, color: 'bg-blue-500/15 text-blue-300 border-blue-500/30 hover:bg-blue-500/25' },
  { type: 'summary',    label: 'Summary',    icon: <FileText className="h-3 w-3" />,        defaultW: 12, defaultH: 2, color: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/25' },
  { type: 'divider',    label: 'Divider',    icon: <Minus className="h-3 w-3" />,           defaultW: 12, defaultH: 1, color: 'bg-gray-500/15 text-gray-300 border-gray-500/30 hover:bg-gray-500/25' },
];

const TYPE_COLORS: Record<string, { border: string; badge: string }> = {
  kpi:        { border: 'border-l-4 border-l-emerald-500', badge: 'bg-emerald-500/20 text-emerald-400' },
  chart_line: { border: 'border-l-4 border-l-amber-500',   badge: 'bg-amber-500/20 text-amber-400' },
  chart_bar:  { border: 'border-l-4 border-l-amber-500',   badge: 'bg-amber-500/20 text-amber-400' },
  chart_area: { border: 'border-l-4 border-l-amber-500',   badge: 'bg-amber-500/20 text-amber-400' },
  chart_pie:  { border: 'border-l-4 border-l-amber-500',   badge: 'bg-amber-500/20 text-amber-400' },
  table:      { border: 'border-l-4 border-l-violet-500',  badge: 'bg-violet-500/20 text-violet-400' },
  insight:    { border: 'border-l-4 border-l-blue-500',    badge: 'bg-blue-500/20 text-blue-400' },
  summary:    { border: 'border-l-4 border-l-indigo-500',  badge: 'bg-indigo-500/20 text-indigo-400' },
  divider:    { border: '',                                  badge: '' },
};

const AGG_LABELS: Record<string, { label: string; color: string }> = {
  count: { label: 'COUNT', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  sum:   { label: 'SUM',   color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
  avg:   { label: 'AVG',   color: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300' },
  max:   { label: 'MAX',   color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
  min:   { label: 'MIN',   color: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' },
};

// ─── Chart helpers ───────────────────────────────────────────────────────────
function ChartSubtitle({ meta }: { meta?: ChartMeta }) {
  if (!meta) return null;
  const parts: string[] = [];
  if (meta.date_col) parts.push(`date: ${meta.date_col}`);
  if (meta.group_by) parts.push(`group: ${meta.group_by}`);
  if (meta.column) parts.push(`${meta.aggregation ?? 'count'}(${meta.column})`);
  if (!parts.length) return null;
  return <p className="text-[10px] text-muted-foreground/60 mt-0.5 truncate">{parts.join(' · ')}</p>;
}

// ─── Component renderers ─────────────────────────────────────────────────────
function KpiTile({ data, title }: { data: any; title: string }) {
  const agg = data?.aggregation ?? 'count';
  const aggMeta = AGG_LABELS[agg] ?? AGG_LABELS.count;
  return (
    <div className="h-full rounded-lg border bg-card p-4 flex flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-2 shrink-0">
        <p className="text-xs text-muted-foreground leading-snug truncate">{title}</p>
        <span className={`shrink-0 text-[9px] font-semibold px-1 py-0 rounded uppercase ${aggMeta.color}`}>{aggMeta.label}</span>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center text-center px-1">
        <p className="font-black tabular-nums leading-none text-4xl sm:text-5xl lg:text-6xl">
          {data?.prefix ?? ''}{data?.formatted ?? (data?.value != null ? String(data.value) : '—')}{data?.suffix ?? ''}
        </p>
      </div>

      {data?.column && (
        <p className="text-[10px] text-muted-foreground/70 truncate text-center shrink-0">
          {data.column}
        </p>
      )}
    </div>
  );
}

function EmptyChart({ title }: { title: string }) {
  return (
    <div className="h-full rounded-lg border bg-card p-4 flex flex-col">
      <p className="text-sm font-medium mb-2">{title}</p>
      <div className="flex-1 flex items-center justify-center"><p className="text-xs text-muted-foreground">No data</p></div>
    </div>
  );
}

function LineChartCard({ data, title, meta }: { data: any; title: string; meta?: ChartMeta }) {
  const rows: any[] = data?.data ?? [];
  if (!rows.length) return <EmptyChart title={title} />;
  return (
    <div className="h-full rounded-lg border bg-card p-3 flex flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-1 mb-1"><div><p className="text-xs font-medium">{title}</p><ChartSubtitle meta={meta} /></div></div>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="date" tick={{ fontSize: 9 }} /><YAxis tick={{ fontSize: 9 }} /><Tooltip contentStyle={tooltipStyle} /><Line type="monotone" dataKey="value" stroke={CHART_COLORS[0]} strokeWidth={2} dot={false} /></LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function BarChartCard({ data, title, meta }: { data: any; title: string; meta?: ChartMeta }) {
  const rows: any[] = data?.data ?? [];
  if (!rows.length) return <EmptyChart title={title} />;
  return (
    <div className="h-full rounded-lg border bg-card p-3 flex flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-1 mb-1"><div><p className="text-xs font-medium">{title}</p><ChartSubtitle meta={meta} /></div></div>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="label" tick={{ fontSize: 9 }} /><YAxis tick={{ fontSize: 9 }} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="value" fill={CHART_COLORS[0]} radius={[3, 3, 0, 0]} /></BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function AreaChartCard({ data, title, meta }: { data: any; title: string; meta?: ChartMeta }) {
  const rows: any[] = data?.data ?? [];
  if (!rows.length) return <EmptyChart title={title} />;
  return (
    <div className="h-full rounded-lg border bg-card p-3 flex flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-1 mb-1"><div><p className="text-xs font-medium">{title}</p><ChartSubtitle meta={meta} /></div></div>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}><defs><linearGradient id="aG" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={CHART_COLORS[0]} stopOpacity={0.3} /><stop offset="95%" stopColor={CHART_COLORS[0]} stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="date" tick={{ fontSize: 9 }} /><YAxis tick={{ fontSize: 9 }} /><Tooltip contentStyle={tooltipStyle} /><Area type="monotone" dataKey="value" stroke={CHART_COLORS[0]} strokeWidth={2} fill="url(#aG)" /></AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function PieChartCard({ data, title }: { data: any; title: string }) {
  const rows: any[] = data?.data ?? [];
  if (!rows.length) return <EmptyChart title={title} />;
  return (
    <div className="h-full rounded-lg border bg-card p-3 flex flex-col overflow-hidden">
      <p className="text-xs font-medium mb-1">{title}</p>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart><Pie data={rows} dataKey="value" nameKey="label" cx="50%" cy="50%" outerRadius="70%" label={({ name, percent }: { name: string; percent?: number }) => `${String(name).slice(0, 10)} ${((percent ?? 0) * 100).toFixed(0)}%`} labelLine={false}>{rows.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}</Pie><Tooltip contentStyle={tooltipStyle} /><Legend iconSize={8} wrapperStyle={{ fontSize: 10 }} /></PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function InsightCard({ data, title, type = 'insight', prompt }: { data: any; title: string; type?: string; prompt?: string }) {
  const isSummary = type === 'summary';
  const bg = isSummary ? 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800' : 'bg-violet-50/50 dark:bg-violet-950/20 border-violet-200 dark:border-violet-800';
  return (
    <div className={`h-full rounded-lg border p-3 flex flex-col gap-1 ${bg}`}>
      <div className="flex items-center gap-2">
        {isSummary ? <FileText className="h-3.5 w-3.5 text-indigo-500" /> : <Sparkles className="h-3.5 w-3.5 text-violet-500" />}
        <p className="text-xs font-semibold truncate">{title}</p>
        <span className={`text-[9px] font-semibold px-1 py-0 rounded uppercase ${isSummary ? 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40' : 'bg-violet-100 text-violet-600 dark:bg-violet-900/40'}`}>{isSummary ? 'SUMMARY' : 'INSIGHT'}</span>
      </div>
      {prompt && <p className="text-[9px] text-muted-foreground/50 italic truncate">Prompt: {prompt}</p>}
      <div className="text-xs text-foreground leading-relaxed flex-1 overflow-y-auto min-h-0">
        <p>{data?.text ?? <span className="text-muted-foreground italic">No insight yet.</span>}</p>
      </div>
    </div>
  );
}

type TablePageData = { rows: Record<string, unknown>[]; total: number };
function TableCard({ title, fetchPage, ready = true }: { title: string; fetchPage: (p: number) => Promise<TablePageData>; ready?: boolean }) {
  const [page, setPage] = useState(0);
  const [td, setTd] = useState<TablePageData | null>(null);
  const [pl, setPl] = useState(true);
  useEffect(() => { if (!ready) return; setPl(true); fetchPage(page).then(setTd).catch(() => setTd({ rows: [], total: 0 })).finally(() => setPl(false)); }, [page, ready]);
  const rows = td?.rows ?? []; const total = td?.total ?? 0; const tp = Math.max(Math.ceil(total / TABLE_PAGE_SIZE), 1);
  const cols = rows.length ? Object.keys(rows[0]).filter(k => !k.startsWith('_')).slice(0, 8) : [];
  return (
    <div className="h-full rounded-lg border bg-card flex flex-col overflow-hidden">
      <div className="px-3 py-2 border-b bg-muted/20 shrink-0 flex items-center justify-between">
        <div><p className="text-xs font-medium truncate">{title}</p><p className="text-[10px] text-muted-foreground">{total === 0 ? 'No records' : `${page * TABLE_PAGE_SIZE + 1}–${Math.min((page + 1) * TABLE_PAGE_SIZE, total)} of ${total}`}</p></div>
        <div className="flex items-center gap-1"><button disabled={page === 0 || pl} onClick={() => setPage(p => p - 1)} className="h-5 w-5 rounded text-sm text-muted-foreground hover:bg-muted disabled:opacity-30">‹</button><span className="text-[10px] text-muted-foreground w-10 text-center">{page + 1}/{tp}</span><button disabled={page >= tp - 1 || pl} onClick={() => setPage(p => p + 1)} className="h-5 w-5 rounded text-sm text-muted-foreground hover:bg-muted disabled:opacity-30">›</button></div>
      </div>
      {pl ? <div className="flex-1 flex items-center justify-center"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground/50" /></div> : rows.length === 0 ? <div className="flex-1 flex items-center justify-center"><p className="text-xs text-muted-foreground">No data</p></div> : (
        <div className="overflow-auto flex-1">
          <table className="w-full text-[11px]"><thead className="bg-muted/20 sticky top-0"><tr>{cols.map(c => <th key={c} className="text-left px-2 py-1 font-medium text-muted-foreground whitespace-nowrap border-b">{c}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-t hover:bg-muted/10">{cols.map(c => <td key={c} className="px-2 py-1 max-w-[140px] truncate text-muted-foreground">{formatCellValue(r[c])}</td>)}</tr>)}</tbody></table>
        </div>
      )}
    </div>
  );
}

// ─── DashboardComponent with data fetching ───────────────────────────────────
function DashboardComponent({
  comp,
  projectId,
  dashId,
  filters,
  onRefetch,
}: {
  comp: Comp;
  projectId: string;
  dashId: string;
  filters?: Record<string, Record<string, string>>;
  onRefetch?: () => void;
}) {
  const api = useApi();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(comp.component_type !== 'table' && comp.component_type !== 'divider');
  const [error, setError] = useState(false);
  const cfg: Record<string, unknown> = (() => { try { return JSON.parse(comp.config || '{}'); } catch { return {}; } })();
  const meta: ChartMeta = { aggregation: cfg.aggregation as string, column: cfg.column as string, group_by: cfg.group_by as string, date_col: cfg.date_col as string };
  const filtersParam = filters && Object.keys(filters).length ? `?filters=${encodeURIComponent(JSON.stringify(filters))}` : '';

  const fetchData = useCallback(() =>
    api.get(`/v1/sense/projects/${projectId}/dashboards/${dashId}/components/${comp.id}/data${filtersParam}`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => { setData(d.data); setError(false); })
      .catch(() => setError(true)),
    [comp.id, projectId, dashId, api.isReady, filtersParam]
  );

  useEffect(() => {
    if (!api.isReady || comp.component_type === 'divider' || comp.component_type === 'table') return;
    fetchData().finally(() => setLoading(false));
  }, [comp.id, api.isReady, filtersParam]);

  if (comp.component_type === 'table') {
    return <TableCard title={comp.title} ready={api.isReady} fetchPage={(p) => {
      const base = `/v1/sense/projects/${projectId}/dashboards/${dashId}/components/${comp.id}/data?limit=${TABLE_PAGE_SIZE}&offset=${p * TABLE_PAGE_SIZE}`;
      const withFilters = filters && Object.keys(filters).length ? `${base}&filters=${encodeURIComponent(JSON.stringify(filters))}` : base;
      return api.get(withFilters).then(r => r.ok ? r.json() : Promise.reject()).then(d => d.data as TablePageData);
    }} />;
  }
  if (comp.component_type === 'divider') return <div className="h-full flex items-center gap-3"><div className="flex-1 h-px bg-border" />{comp.title && <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">{comp.title}</span>}<div className="flex-1 h-px bg-border" /></div>;
  if (loading) return <div className="h-full rounded-lg bg-muted animate-pulse" />;
  if (error) return <div className="h-full rounded-lg border bg-card p-4 flex items-center justify-center gap-2 text-muted-foreground"><AlertCircle className="h-4 w-4 text-destructive/70" /><span className="text-xs">Failed to load</span></div>;

  switch (comp.component_type) {
    case 'kpi':        return <KpiTile data={data} title={comp.title} />;
    case 'chart_line': return <LineChartCard data={data} title={comp.title} meta={meta} />;
    case 'chart_bar':  return <BarChartCard data={data} title={comp.title} meta={meta} />;
    case 'chart_area': return <AreaChartCard data={data} title={comp.title} meta={meta} />;
    case 'chart_pie':  return <PieChartCard data={data} title={comp.title} />;
    case 'insight':
    case 'summary':    return <InsightCard data={data} title={comp.title} type={comp.component_type} prompt={cfg.prompt as string} />;
    default: return null;
  }
}

// ─── Edit Modal ──────────────────────────────────────────────────────────────
function ComponentEditModal({ comp, tables, projectId, open, onClose, onSave, onSaveAndUpdateType }: {
  comp: Comp | null; tables: SenseTable[]; projectId: string; open: boolean;
  onClose: () => void;
  onSave: (updates: Record<string, unknown>) => Promise<void>;
  onSaveAndUpdateType: (updates: Record<string, unknown>) => Promise<void>;
}) {
  const api = useApi();
  const [mode, setMode] = useState<'prompt' | 'manual'>('prompt');
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [genSuggestions, setGenSuggestions] = useState<string[]>([]);

  // Manual mode fields
  const [title, setTitle] = useState('');
  const [tableName, setTableName] = useState('');
  const [column, setColumn] = useState('');
  const [aggregation, setAggregation] = useState('count');
  const [groupBy, setGroupBy] = useState('');
  const [dateCol, setDateCol] = useState('');
  const [insightPrompt, setInsightPrompt] = useState('');
  const [text, setText] = useState('');
  const [limit, setLimit] = useState('10');
  const [prefix, setPrefix] = useState('');
  const [saving, setSaving] = useState(false);

  // Generated preview
  const [preview, setPreview] = useState<{ component_type: string; title: string; config: Record<string, unknown> } | null>(null);

  useEffect(() => {
    if (!comp) return;
    const cfg = (() => { try { return JSON.parse(comp.config || '{}'); } catch { return {}; } })() as Record<string, any>;
    setTitle(comp.title || '');
    setTableName(cfg.table_name || '');
    setColumn(cfg.column || '');
    setAggregation(cfg.aggregation || 'count');
    setGroupBy(cfg.group_by || '');
    setDateCol(cfg.date_col || '');
    setInsightPrompt(cfg.prompt || '');
    setText(cfg.text || '');
    setLimit(String(cfg.limit ?? 10));
    setPrefix(cfg.prefix || '');
    // Pre-fill AI prompt from stored _ai_prompt (set by AI dashboard generator)
    setPrompt(cfg._ai_prompt || '');
    setPreview(null);
    setGenError('');
    setGenSuggestions([]);
    // Always default to prompt mode — show the AI prompt that created this component
    setMode('prompt');
  }, [comp]);

  if (!comp) return null;
  const type = comp.component_type;
  const selectedTable = tables.find(t => t.name === tableName);
  const cols = selectedTable?.columns ?? [];
  const isChart = type.startsWith('chart_');
  const isTimeSeries = type === 'chart_line' || type === 'chart_area';
  const isGrouped = type === 'chart_bar' || type === 'chart_pie';

  // ─── AI Generate from prompt ───
  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setGenerating(true);
    setGenError('');
    setGenSuggestions([]);
    setPreview(null);
    try {
      const res = await api.post(`/v1/sense/projects/${projectId}/generate-component-config`, {
        prompt: prompt.trim(),
        component_type: type === 'divider' ? '' : type,
      });
      const isTextType = ['insight', 'summary', 'divider'].includes(type);
      let data: any;

      if (!res.ok) {
        // AI failed — for text types, build config locally (no AI needed)
        if (isTextType) {
          data = {
            component_type: type,
            title: prompt.trim().slice(0, 60),
            config: type === 'divider' ? {} : { table_name: tables[0]?.name || '', prompt: prompt.trim() },
          };
        } else {
          setGenError('AI generation failed — check that the AI service is running.');
          return;
        }
      } else {
        data = await res.json();
      }

      // If AI returned error — for text types, override locally
      if (data.error) {
        if (isTextType) {
          data = {
            component_type: type,
            title: prompt.trim().slice(0, 60),
            config: type === 'divider' ? {} : { table_name: tables[0]?.name || '', prompt: prompt.trim() },
          };
        } else {
          setGenError(data.error);
          if (Array.isArray(data.suggestions)) setGenSuggestions(data.suggestions);
          return;
        }
      }
      setPreview(data);
      // Pre-fill manual fields from generated config
      if (data.title) setTitle(data.title);
      if (data.config) {
        const cfg = data.config;
        if (cfg.table_name) setTableName(cfg.table_name);
        if (cfg.column) setColumn(cfg.column);
        if (cfg.aggregation) setAggregation(cfg.aggregation);
        if (cfg.group_by) setGroupBy(cfg.group_by);
        if (cfg.date_col) setDateCol(cfg.date_col);
        if (cfg.prompt) setInsightPrompt(cfg.prompt);
        if (cfg.text) setText(cfg.text);
        if (cfg.prefix) setPrefix(cfg.prefix);
        if (cfg.limit) setLimit(String(cfg.limit));
      }
    } catch (e) {
      setGenError((e as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  // ─── Apply generated config ───
  const handleApplyGenerated = async () => {
    if (!preview) return;
    setSaving(true);
    const updates: Record<string, unknown> = {
      title: preview.title || title,
      config: preview.config || {},
    };
    // If AI suggested a different component type, update that too
    if (preview.component_type && preview.component_type !== type) {
      updates.component_type = preview.component_type;
      await onSaveAndUpdateType(updates);
    } else {
      await onSave(updates);
    }
    setSaving(false);
    onClose();
  };

  // ─── Manual save ───
  const handleManualSave = async () => {
    setSaving(true);
    const config: Record<string, unknown> = {};
    if (tableName) config.table_name = tableName;
    if (type === 'kpi' || isChart) {
      if (column) config.column = column;
      config.aggregation = aggregation;
      if (prefix) config.prefix = prefix;
    }
    if (isTimeSeries && dateCol) config.date_col = dateCol;
    if (isGrouped && groupBy) config.group_by = groupBy;
    if (type === 'table') config.limit = parseInt(limit) || 10;
    if ((type === 'insight' || type === 'summary') && insightPrompt) config.prompt = insightPrompt;
    if (type === 'summary' && text && !tableName) config.text = text;
    await onSave({ title, config });
    setSaving(false);
    onClose();
  };

  const PROMPT_IDEAS: Record<string, string[]> = {
    kpi: ['Show total number of orders', 'Display total revenue from unit_price', 'Show average order value'],
    chart_bar: ['Show orders grouped by product', 'Orders by status as a bar chart', 'Top 5 customers by order count'],
    chart_line: ['Show orders over time by order_date', 'Revenue trend over time'],
    chart_area: ['Cumulative revenue over time', 'Order volume trend by date'],
    chart_pie: ['Distribution of orders by status', 'Product mix by order count'],
    table: ['Show all orders sorted by date', 'Display top 10 most recent orders'],
    insight: ['Summarize the key trends in order data', 'Identify top revenue drivers and anomalies'],
    summary: ['Write an executive summary of the sales data', 'Overview of order patterns'],
    divider: [],
  };
  const ideas = PROMPT_IDEAS[type] ?? [];

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>Edit {type.replace('chart_', '').replace('_', ' ')}</span>
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${TYPE_COLORS[type]?.badge ?? ''}`}>{type.replace('chart_', '')}</span>
          </DialogTitle>
        </DialogHeader>

        {/* Mode tabs */}
        {type !== 'divider' && (
          <div className="flex items-center gap-1 border-b pb-2">
            <button onClick={() => setMode('prompt')} className={`px-3 py-1 text-xs rounded-md font-medium transition-colors ${mode === 'prompt' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>
              <Sparkles className="h-3 w-3 inline mr-1" />AI Prompt
            </button>
            <button onClick={() => setMode('manual')} className={`px-3 py-1 text-xs rounded-md font-medium transition-colors ${mode === 'manual' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>
              Manual Config
            </button>
          </div>
        )}

        <div className="space-y-3 py-1 text-sm max-h-[55vh] overflow-y-auto">
          {/* ═══ AI Prompt Mode ═══ */}
          {mode === 'prompt' && type !== 'divider' && (
            <>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Describe what you want to see</label>
                <textarea
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm min-h-[80px] focus:outline-none focus:ring-2 focus:ring-primary/30"
                  value={prompt}
                  onChange={e => setPrompt(e.target.value)}
                  placeholder="e.g., Show me a bar chart of orders grouped by product category..."
                  onKeyDown={e => { if (e.key === 'Enter' && e.metaKey) handleGenerate(); }}
                />
                <p className="text-[10px] text-muted-foreground mt-1">Press Cmd+Enter or click Generate. AI will pick the right table, columns, and chart type.</p>
              </div>

              {/* Quick prompt ideas */}
              {ideas.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {ideas.map((idea, i) => (
                    <button key={i} onClick={() => { setPrompt(idea); }} className="text-[10px] px-2 py-0.5 rounded-full border border-border/50 text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">
                      {idea}
                    </button>
                  ))}
                </div>
              )}

              {/* Generate button */}
              <Button onClick={handleGenerate} disabled={generating || !prompt.trim()} className="w-full">
                {generating ? <><Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />Generating...</> : <><Sparkles className="h-3.5 w-3.5 mr-1.5" />Generate Config</>}
              </Button>

              {genError && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                    <p className="text-xs text-destructive">{genError}</p>
                  </div>
                  {genSuggestions.length > 0 && (
                    <div className="space-y-1.5 pl-6">
                      <p className="text-[10px] font-medium text-muted-foreground uppercase">Try instead:</p>
                      {genSuggestions.map((s, i) => (
                        <button
                          key={i}
                          onClick={() => { if (s.startsWith('Example:') || s.startsWith('Try:') || s.startsWith('Try ')) { setPrompt(s.replace(/^(Example:|Try:|Try )\s*/i, '')); } }}
                          className={`block text-xs text-left w-full rounded px-2 py-1 transition-colors ${
                            s.startsWith('Example:') || s.startsWith('Try:') || s.startsWith('Try ')
                              ? 'text-primary hover:bg-primary/10 cursor-pointer'
                              : 'text-muted-foreground cursor-default'
                          }`}
                        >
                          {s.startsWith('Example:') || s.startsWith('Try:') || s.startsWith('Try ')
                            ? <><Sparkles className="h-3 w-3 inline mr-1 text-primary/60" />{s}</>
                            : <><span className="text-muted-foreground/60 mr-1">•</span>{s}</>
                          }
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Preview generated config */}
              {preview && (
                <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-green-500" />
                    <span className="text-xs font-medium">AI Generated Config</span>
                  </div>
                  <div className="text-[11px] space-y-1">
                    {preview.component_type && preview.component_type !== type && (
                      <p><span className="text-muted-foreground">Type:</span> <span className="font-medium">{preview.component_type}</span></p>
                    )}
                    <p><span className="text-muted-foreground">Title:</span> <span className="font-medium">{preview.title}</span></p>
                    {preview.config && Object.entries(preview.config).map(([k, v]) => (
                      <p key={k}><span className="text-muted-foreground">{k}:</span> <span className="font-mono">{formatCellValue(v)}</span></p>
                    ))}
                  </div>
                  <Button onClick={handleApplyGenerated} disabled={saving} size="sm" className="w-full mt-2">
                    {saving ? 'Applying...' : 'Apply & Save'}
                  </Button>
                </div>
              )}
            </>
          )}

          {/* ═══ Manual Mode ═══ */}
          {(mode === 'manual' || type === 'divider') && (
            <>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Title</label>
                <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Component title" />
              </div>

              {type !== 'divider' && (
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Table</label>
                  <Select value={tableName} onValueChange={v => { setTableName(v); setColumn(''); setGroupBy(''); setDateCol(''); }}>
                    <SelectTrigger><SelectValue placeholder="Select table..." /></SelectTrigger>
                    <SelectContent>{tables.map(t => <SelectItem key={t.id} value={t.name}>{t.display_name || t.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}

              {(type === 'kpi' || isChart) && selectedTable && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Column</label>
                    <Select value={column} onValueChange={setColumn}>
                      <SelectTrigger><SelectValue placeholder="Column..." /></SelectTrigger>
                      <SelectContent>{cols.map(c => <SelectItem key={c.id} value={c.name}>{c.display_name || c.name} ({c.data_type})</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Aggregation</label>
                    <Select value={aggregation} onValueChange={setAggregation}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{['count', 'sum', 'avg', 'max', 'min'].map(a => <SelectItem key={a} value={a}>{a.toUpperCase()}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {type === 'kpi' && <div><label className="text-xs text-muted-foreground block mb-1">Prefix</label><Input value={prefix} onChange={e => setPrefix(e.target.value)} placeholder="$" className="w-20" /></div>}

              {isTimeSeries && selectedTable && (
                <div><label className="text-xs text-muted-foreground block mb-1">Date Column</label>
                  <Select value={dateCol} onValueChange={setDateCol}><SelectTrigger><SelectValue placeholder="Date column..." /></SelectTrigger>
                    <SelectContent>{cols.filter(c => c.data_type === 'date' || c.data_type === 'string').map(c => <SelectItem key={c.id} value={c.name}>{c.display_name || c.name}</SelectItem>)}</SelectContent></Select></div>
              )}

              {isGrouped && selectedTable && (
                <div><label className="text-xs text-muted-foreground block mb-1">Group By</label>
                  <Select value={groupBy} onValueChange={setGroupBy}><SelectTrigger><SelectValue placeholder="Group column..." /></SelectTrigger>
                    <SelectContent>{cols.map(c => <SelectItem key={c.id} value={c.name}>{c.display_name || c.name}</SelectItem>)}</SelectContent></Select></div>
              )}

              {type === 'table' && <div><label className="text-xs text-muted-foreground block mb-1">Rows per page</label><Input type="number" value={limit} onChange={e => setLimit(e.target.value)} className="w-20" /></div>}

              {(type === 'insight' || type === 'summary') && (
                <div><label className="text-xs text-muted-foreground block mb-1">AI Prompt</label>
                  <textarea className="w-full rounded-md border bg-background px-3 py-2 text-sm min-h-[60px]" value={insightPrompt} onChange={e => setInsightPrompt(e.target.value)} placeholder="Describe what insight..." /></div>
              )}

              {type === 'summary' && !tableName && (
                <div><label className="text-xs text-muted-foreground block mb-1">Static Text</label>
                  <textarea className="w-full rounded-md border bg-background px-3 py-2 text-sm min-h-[60px]" value={text} onChange={e => setText(e.target.value)} placeholder="Static text..." /></div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {(mode === 'manual' || type === 'divider') && (
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={handleManualSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────
export default function SenseDashboardPage() {
  const params = useParams();
  const router = useRouter();
  const api = useApi();
  const projectId = params.id as string;
  const dashId = params.dashId as string;

  const [dashboard, setDashboard] = useState<any>(null);
  const [components, setComponents] = useState<Comp[]>([]);
  const [tables, setTables] = useState<SenseTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [editMode, setEditMode] = useState(false);
  const [editingComp, setEditingComp] = useState<Comp | null>(null);
  const [layoutDirty, setLayoutDirty] = useState(false);
  const [savingLayout, setSavingLayout] = useState(false);
  const [runningAll, setRunningAll] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [filterDefs, setFilterDefs] = useState<Array<{ table_name: string; column: string; label: string; options: Array<{ value: string; label: string }> }>>([]);
  const [activeFilters, setActiveFilters] = useState<Record<string, Record<string, string>>>({});
  const [manageFiltersOpen, setManageFiltersOpen] = useState(false);
  const [addingFilter, setAddingFilter] = useState(false);
  const [newFilterTable, setNewFilterTable] = useState<string>('');
  const [newFilterColumn, setNewFilterColumn] = useState<string>('');
  const [newFilterLabel, setNewFilterLabel] = useState<string>('');
  const [availableFilterColumns, setAvailableFilterColumns] = useState<Array<{ name: string; label: string }>>([]);
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragPaletteRef = useRef<typeof PALETTE[0] | null>(null);

  // Fetch dashboard + components
  const fetchDashboard = useCallback(async () => {
    if (!api.isReady) return;
    setLoading(true);
    try {
      const res = await api.get(`/v1/sense/projects/${projectId}/dashboards/${dashId}`);
      if (!res.ok) { router.push(`/sense/projects/${projectId}`); return; }
      const data = await res.json();
      setDashboard(data.dashboard);
      setComponents(data.components ?? []);
      if (data.dashboard?.share_token && data.dashboard?.share_enabled) {
        setShareUrl(`${window.location.origin}/sense/share/${data.dashboard.share_token}`);
      }
    } finally { setLoading(false); }
  }, [projectId, dashId, api.isReady]);

  // Fetch tables for edit modal
  const fetchTables = useCallback(async () => {
    if (!api.isReady) return;
    const res = await api.get(`/v1/sense/projects/${projectId}/tables`);
    if (res.ok) { const d = await res.json(); setTables(d.tables ?? []); }
  }, [projectId, api.isReady]);

  useEffect(() => { fetchDashboard(); }, [fetchDashboard]);
  useEffect(() => { if (editMode) fetchTables(); }, [editMode, fetchTables]);
  useEffect(() => {
    if (!api.isReady) return;
    api.get(`/v1/sense/projects/${projectId}/dashboards/${dashId}/filters`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setFilterDefs((d?.filters as any[]) ?? []))
      .catch(() => setFilterDefs([]));
  }, [api.isReady, projectId, dashId]);

  const saveFilterDefs = async (next: Array<{ table_name: string; column: string; label: string; options: Array<{ value: string; label: string }> }>) => {
    setFilterDefs(next);
    // Persist only the definition (table/column/label) — options are rehydrated by API
    await api.patch(`/v1/sense/projects/${projectId}/dashboards/${dashId}/filters`, {
      filters: next.map((f) => ({ table_name: f.table_name, column: f.column, label: f.label })),
    }).catch(() => {});
  };

  const filterTableOptions = Array.from(new Set(components.map((c) => {
    try { return (JSON.parse(c.config || '{}') as any).table_name as string; } catch { return ''; }
  }).filter(Boolean)));

  useEffect(() => {
    if (!newFilterTable || !api.isReady) {
      setAvailableFilterColumns([]);
      return;
    }
    api.get(`/v1/sense/projects/${projectId}/dashboards/${dashId}/filter-columns?table_name=${encodeURIComponent(newFilterTable)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setAvailableFilterColumns((d?.columns ?? []).map((c: any) => ({ name: c.name, label: c.label || c.name }))))
      .catch(() => setAvailableFilterColumns([]));
  }, [newFilterTable, api.isReady, projectId, dashId]);

  useEffect(() => {
    if (!newFilterColumn) return;
    const selected = availableFilterColumns.find((c) => c.name === newFilterColumn);
    if (selected) setNewFilterLabel(selected.label);
  }, [newFilterColumn, availableFilterColumns]);

  // Canvas width measurement
  useEffect(() => {
    if (loading) return;
    const el = canvasRef.current;
    if (!el) return;
    const measure = () => { const w = el.clientWidth; if (w > 50) setCanvasWidth(w); };
    const raf = requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [loading, editMode]);

  // ─── Handlers ────────────────────────────────────────────────────────────
  const handleAddComponent = async (p: typeof PALETTE[0]) => {
    const maxY = components.reduce((m, c) => Math.max(m, c.position_y + c.height), 0);
    const res = await api.post(`/v1/sense/projects/${projectId}/dashboards/${dashId}/components`, {
      component_type: p.type, title: p.label, config: {},
      position_x: 0, position_y: maxY, width: p.defaultW, height: p.defaultH,
    });
    if (res.ok) {
      await fetchDashboard();
      const data = await res.json();
      if (data.component) setEditingComp(data.component);
    }
  };

  const handleDeleteComponent = async (compId: string) => {
    await api.delete(`/v1/sense/projects/${projectId}/dashboards/${dashId}/components/${compId}`);
    setComponents(prev => prev.filter(c => c.id !== compId));
  };

  const handleSaveComponent = async (updates: Record<string, unknown>) => {
    if (!editingComp) return;
    await api.patch(`/v1/sense/projects/${projectId}/dashboards/${dashId}/components/${editingComp.id}`, updates);
    await fetchDashboard();
  };

  const handleLayoutChange = (layout: any[], allLayouts: any) => {
    const lgLayout = allLayouts?.lg ?? layout;
    setComponents(prev => prev.map(c => {
      const item = lgLayout.find((l: any) => l.i === c.id);
      if (!item) return c;
      return { ...c, position_x: item.x, position_y: item.y, width: item.w, height: item.h };
    }));
    setLayoutDirty(true);
  };

  const handleSaveLayout = async () => {
    setSavingLayout(true);
    await Promise.all(components.map(c =>
      api.patch(`/v1/sense/projects/${projectId}/dashboards/${dashId}/components/${c.id}`, {
        position_x: c.position_x, position_y: c.position_y, width: c.width, height: c.height,
      })
    ));
    setLayoutDirty(false);
    setSavingLayout(false);
  };

  const handleRunAll = async () => {
    setRunningAll(true);
    await fetchDashboard();
    setRunningAll(false);
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const res = await api.post(`/v1/sense/projects/${projectId}/dashboards/${dashId}/export/pdf`, {});
      if (res.ok) {
        const blob = await (res as any).blob?.() ?? new Blob([await res.text()]);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `${dashboard?.name ?? 'dashboard'}.pdf`; a.click();
        URL.revokeObjectURL(url);
      }
    } finally { setExporting(false); }
  };

  const handleShare = async () => {
    const res = await api.post(`/v1/sense/projects/${projectId}/dashboards/${dashId}/share`, {});
    if (res.ok) { const d = await res.json(); setShareUrl(d.shareUrl); }
  };

  const handleRevokeShare = async () => {
    await api.delete(`/v1/sense/projects/${projectId}/dashboards/${dashId}/share`);
    setShareUrl(null);
  };

  // ─── Grid layouts ────────────────────────────────────────────────────────
  const lgLayout = components.map(c => ({ i: c.id, x: c.position_x, y: c.position_y, w: c.width, h: c.height, minW: 1, minH: 1 }));
  const mdLayout = components.map(c => ({ i: c.id, x: Math.min(7, Math.round(c.position_x * 8 / 12)), y: c.position_y, w: Math.max(1, Math.min(8, Math.round(c.width * 8 / 12))), h: c.height, minW: 1, minH: 1 }));
  let smY = 0;
  const smLayout = [...components].sort((a, b) => a.position_y - b.position_y || a.position_x - b.position_x).map(c => {
    const item = { i: c.id, x: 0, y: smY, w: 4, h: Math.max(c.height, 2), minW: 1, minH: 1 };
    smY += item.h;
    return item;
  });
  const rowH = canvasWidth > 0 ? Math.max(60, Math.min(100, Math.round(canvasWidth / 16))) : 80;

  // ─── Loading ─────────────────────────────────────────────────────────────
  if (loading) return (
    <div className="p-6 space-y-4 animate-pulse">
      <div className="h-6 w-48 bg-muted rounded" />
      <div className="grid grid-cols-4 gap-4">{[1,2,3,4].map(i => <div key={i} className="h-24 bg-muted rounded-lg" />)}</div>
      <div className="h-64 bg-muted rounded-lg" />
    </div>
  );
  if (!dashboard) return null;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* ── Header Row 1: Navigation + Actions ── */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
          <Link href={`/sense/projects/${projectId}`} className="hover:text-foreground flex items-center gap-1"><ArrowLeft className="h-3 w-3" />Project</Link>
          <span>/</span>
          <span className="text-foreground font-medium truncate">{dashboard.name}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold truncate">{dashboard.name}</h1>
            {dashboard.is_default ? <Badge variant="secondary" className="text-[10px]"><Sparkles className="h-2.5 w-2.5 mr-0.5 text-violet-500" />AI</Badge> : null}
          </div>
          <div className="flex items-center gap-1.5">
            {/* Edit toggle */}
            <Button variant={editMode ? 'default' : 'outline'} size="sm" className="h-7 text-xs" onClick={() => setEditMode(!editMode)}>
              {editMode ? <><EyeOff className="h-3 w-3 mr-1" />Exit Edit</> : <><Pencil className="h-3 w-3 mr-1" />Edit</>}
            </Button>
            {editMode && (
              <>
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={handleSaveLayout} disabled={!layoutDirty || savingLayout}>
                  {savingLayout ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Save className="h-3 w-3 mr-1" />}
                  Save Layout
                </Button>
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setManageFiltersOpen(true)}>
                  <Type className="h-3 w-3 mr-1" />
                  Filters
                </Button>
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={handleRunAll} disabled={runningAll}>
                  {runningAll ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Play className="h-3 w-3 mr-1" />}
                  Run All
                </Button>
              </>
            )}
            {!editMode && (
              <>
                {shareUrl ? (
                  <div className="flex items-center gap-1 border rounded px-2 py-1">
                    <input readOnly value={shareUrl} className="text-[10px] bg-transparent w-40 truncate focus:outline-none" />
                    <Button size="icon" variant="ghost" className="h-5 w-5" onClick={async () => { await navigator.clipboard.writeText(shareUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
                      {copied ? <Check className="h-2.5 w-2.5 text-green-500" /> : <Copy className="h-2.5 w-2.5" />}
                    </Button>
                    <Button size="sm" variant="ghost" className="h-5 text-[10px] text-destructive" onClick={handleRevokeShare}>Revoke</Button>
                  </div>
                ) : (
                  <Button variant="outline" size="sm" className="h-7 text-xs" onClick={handleShare}><Share2 className="h-3 w-3 mr-1" />Share</Button>
                )}
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={handleExportPdf} disabled={exporting}>
                  {exporting ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Download className="h-3 w-3 mr-1" />}PDF
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Header Row 2: Palette (edit mode only) ── */}
      {editMode && (
        <div className="border-b bg-muted/30 px-4 py-1.5 shrink-0 flex items-center gap-2 overflow-x-auto">
          <span className="text-[10px] font-medium text-muted-foreground uppercase shrink-0">Add</span>
          {PALETTE.map(p => (
            <button
              key={p.type}
              draggable
              onDragStart={(e) => { dragPaletteRef.current = p; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', p.type); }}
              onClick={() => handleAddComponent(p)}
              className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-grab active:cursor-grabbing transition-colors ${p.color}`}
            >
              {p.icon}{p.label}
            </button>
          ))}
        </div>
      )}

      {/* ── Dashboard Canvas ── */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-4" ref={canvasRef}>
        {filterDefs.length > 0 && (
          <div className="mb-3 rounded-lg border bg-card p-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Filters</p>
              {Object.values(activeFilters).some((x) => Object.keys(x).length > 0) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 text-xs"
                  onClick={() => setActiveFilters({})}
                >
                  Clear filters
                </Button>
              )}
            </div>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filterDefs.map((f) => {
                const curr = activeFilters[f.table_name]?.[f.column] ?? '__all__';
                return (
                  <div key={`${f.table_name}.${f.column}`} className="space-y-1">
                    <label className="text-[11px] text-muted-foreground">{f.label}</label>
                    <Select
                      value={curr}
                      onValueChange={(v) => {
                        setActiveFilters((prev) => {
                          const next = { ...prev };
                          next[f.table_name] = { ...(next[f.table_name] ?? {}) };
                          if (v === '__all__') delete next[f.table_name][f.column];
                          else next[f.table_name][f.column] = v;
                          if (Object.keys(next[f.table_name]).length === 0) delete next[f.table_name];
                          return next;
                        });
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder={`All ${f.label}`} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__all__">All</SelectItem>
                        {f.options.map((o) => (
                          <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {components.length === 0 && !editMode ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <BarChart2 className="h-10 w-10 text-muted-foreground/50 mb-3" />
            <p className="font-medium">No components yet</p>
            <p className="text-sm text-muted-foreground mt-1">Click <strong>Edit</strong> to start building your dashboard.</p>
          </div>
        ) : canvasWidth > 0 ? (
          <ResponsiveGridLayout
            className="layout max-w-full"
            width={canvasWidth}
            layouts={{ lg: lgLayout, md: mdLayout, sm: smLayout }}
            breakpoints={{ lg: 960, md: 600, sm: 0 }}
            cols={{ lg: 12, md: 8, sm: 4 }}
            rowHeight={rowH}
            margin={[10, 10]}
            containerPadding={[0, 0]}
            compactType="vertical"
            onLayoutChange={handleLayoutChange}
            draggableHandle=".drag-handle"
            resizeHandles={editMode ? ['se'] : []}
            isDraggable={editMode}
            isResizable={editMode}
          >
            {components.map(comp => (
              <div key={comp.id} className={`${editMode ? 'group' : ''} overflow-hidden`}>
                <div
                  className={`h-full w-full flex flex-col overflow-hidden rounded-lg ${
                    (TYPE_COLORS[comp.component_type]?.border ?? '') + (editMode ? ' border bg-card' : '')
                  }`}
                >
                  {/* Edit overlay header */}
                  {editMode && comp.component_type !== 'divider' && (
                    <div className="flex items-center gap-1 px-2 py-1 bg-muted/30 border-b shrink-0">
                      <GripVertical className="h-3.5 w-3.5 text-muted-foreground/50 drag-handle cursor-grab" />
                      <span className="text-[10px] font-medium truncate flex-1">{comp.title}</span>
                      <span className={`text-[8px] font-bold px-1 py-0 rounded uppercase ${TYPE_COLORS[comp.component_type]?.badge ?? ''}`}>
                        {comp.component_type.replace('chart_', '')}
                      </span>
                      <button onClick={() => setEditingComp(comp)} className="h-5 w-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted"><Pencil className="h-3 w-3" /></button>
                      <button onClick={() => handleDeleteComponent(comp.id)} className="h-5 w-5 rounded flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-muted"><Trash2 className="h-3 w-3" /></button>
                    </div>
                  )}
                  {editMode && comp.component_type === 'divider' && (
                    <div className="h-full flex items-center gap-2 px-2 group">
                      <GripVertical className="h-3 w-3 text-muted-foreground/30 drag-handle cursor-grab" />
                      <div className="flex-1 h-px bg-border" />
                      {comp.title && <span className="text-[9px] text-muted-foreground uppercase">{comp.title}</span>}
                      <div className="flex-1 h-px bg-border" />
                      <button onClick={() => setEditingComp(comp)} className="opacity-0 group-hover:opacity-100 h-4 w-4 text-muted-foreground hover:text-foreground"><Pencil className="h-3 w-3" /></button>
                      <button onClick={() => handleDeleteComponent(comp.id)} className="opacity-0 group-hover:opacity-100 h-4 w-4 text-muted-foreground hover:text-destructive"><Trash2 className="h-3 w-3" /></button>
                    </div>
                  )}
                  {/* Component content */}
                  {(!editMode || comp.component_type !== 'divider') && (
                    <div className="flex-1 min-h-0">
                      <DashboardComponent comp={comp} projectId={projectId} dashId={dashId} filters={activeFilters} />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </ResponsiveGridLayout>
        ) : null}
      </div>

      {/* Manage Filters dialog (edit mode) */}
      <Dialog open={manageFiltersOpen} onOpenChange={setManageFiltersOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Manage dashboard filters</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Add filter</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Table</label>
                  <Select value={newFilterTable} onValueChange={(v) => { setNewFilterTable(v); setNewFilterColumn(''); setNewFilterLabel(''); }}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select table" /></SelectTrigger>
                    <SelectContent>
                      {filterTableOptions.map((t) => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Column</label>
                  <Select value={newFilterColumn} onValueChange={(v) => { setNewFilterColumn(v); if (!newFilterLabel) setNewFilterLabel(v); }}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select column" /></SelectTrigger>
                    <SelectContent>
                      {availableFilterColumns.map((c) => (
                        <SelectItem key={c.name} value={c.name}>{c.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Label</label>
                  <Input value={newFilterLabel} onChange={(e) => setNewFilterLabel(e.target.value)} placeholder="e.g. Department" className="h-8 text-xs" />
                </div>
              </div>
              <div className="flex items-center justify-end">
                <Button
                  size="sm"
                  onClick={async () => {
                    if (!newFilterTable || !newFilterColumn) return;
                    setAddingFilter(true);
                    try {
                      const res = await api.get(`/v1/sense/projects/${projectId}/dashboards/${dashId}/filter-options?table_name=${encodeURIComponent(newFilterTable)}&column=${encodeURIComponent(newFilterColumn)}`);
                      const d = res.ok ? await res.json() : { options: [] };
                      const exists = filterDefs.some((f) => f.table_name === newFilterTable && f.column === newFilterColumn);
                      const next = exists
                        ? filterDefs.map((f) => (
                            f.table_name === newFilterTable && f.column === newFilterColumn
                              ? { ...f, label: newFilterLabel || f.label || newFilterColumn, options: (d.options ?? f.options) as any[] }
                              : f
                          ))
                        : [
                            ...filterDefs,
                            { table_name: newFilterTable, column: newFilterColumn, label: newFilterLabel || newFilterColumn, options: (d.options ?? []) as any[] },
                          ];
                      await saveFilterDefs(next);
                      setNewFilterTable(''); setNewFilterColumn(''); setNewFilterLabel('');
                    } finally { setAddingFilter(false); }
                  }}
                  disabled={addingFilter || !newFilterTable || !newFilterColumn}
                >
                  {addingFilter ? <><Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />Adding…</> : <><Plus className="h-3.5 w-3.5 mr-1" />Add filter</>}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Current filters</p>
              {filterDefs.length === 0 ? (
                <p className="text-sm text-muted-foreground">No filters yet.</p>
              ) : (
                <div className="rounded-lg border divide-y">
                  {filterDefs.map((f) => (
                    <div key={`${f.table_name}.${f.column}`} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{f.label}</p>
                        <p className="text-xs text-muted-foreground truncate">{f.table_name}.{f.column}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={async () => {
                          const next = filterDefs.filter((x) => !(x.table_name === f.table_name && x.column === f.column));
                          // Clear active value if removed
                          setActiveFilters((prev) => {
                            const n = { ...prev };
                            if (n[f.table_name]) {
                              const inner = { ...n[f.table_name] };
                              delete inner[f.column];
                              if (Object.keys(inner).length === 0) delete n[f.table_name];
                              else n[f.table_name] = inner;
                            }
                            return n;
                          });
                          await saveFilterDefs(next);
                        }}
                        title="Remove filter"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManageFiltersOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit Modal ── */}
      <ComponentEditModal
        comp={editingComp}
        tables={tables}
        projectId={projectId}
        open={!!editingComp}
        onClose={() => setEditingComp(null)}
        onSave={handleSaveComponent}
        onSaveAndUpdateType={async (updates) => {
          if (!editingComp) return;
          await api.patch(`/v1/sense/projects/${projectId}/dashboards/${dashId}/components/${editingComp.id}`, updates);
          await fetchDashboard();
        }}
      />
    </div>
  );
}
