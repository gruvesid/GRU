'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';

// react-grid-layout uses `window` — must be loaded client-side only
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ResponsiveGridLayout = dynamic<any>(
  () => import('react-grid-layout').then((mod) => mod.Responsive ?? mod.default),
  { ssr: false }
);

import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  ArrowLeft,
  Loader2,
  Play,
  Save,
  RefreshCw,
  Trash2,
  TrendingUp,
  TrendingDown,
  Minus as TrendNeutral,
  BarChart2,
  Table as TableIcon,
  Type,
  Hash,
  GripVertical,
  Pencil,
  Zap,
  ChevronUp,
  ChevronDown,
  Minus,
  Maximize2,
  LayoutTemplate,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
} from 'recharts';

// ─── Types ────────────────────────────────────────────────────────────────────

type ComponentType = 'kpi' | 'text' | 'table' | 'chart' | 'divider';
type ChartType = 'bar' | 'line' | 'area' | 'pie' | 'donut' | 'horizontal_bar' | 'radar';

interface DashComponent {
  id: string;
  dashboard_id: string;
  project_id: string;
  type: ComponentType;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string | null;
  prompt: string | null;
  config: {
    chart_type?: ChartType;
    warn_threshold?: number;
    danger_threshold?: number;
    higher_is_better?: boolean;
  };
  lastResult: { type: string; data: KpiData | TextData | TableData | ChartData } | null;
  last_run_at: string | null;
}

interface KpiData { value: string | number; label: string; unit?: string; trend?: 'up' | 'down' | 'neutral'; }
interface TextData { content: string; }
interface TableData { columns: string[]; rows: (string | number)[][]; }
interface ChartData { chart_type: ChartType; labels: string[]; datasets: { label: string; data: number[] }[]; }

// ─── Palette ──────────────────────────────────────────────────────────────────

const TYPE_COLORS: Record<ComponentType, { border: string; header: string; badge: string; icon: string }> = {
  kpi:     { border: 'border-l-4 border-l-emerald-500',  header: 'bg-emerald-950/40',  badge: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', icon: 'text-emerald-400' },
  text:    { border: 'border-l-4 border-l-blue-500',     header: 'bg-blue-950/40',     badge: 'bg-blue-500/20 text-blue-400 border-blue-500/30',          icon: 'text-blue-400' },
  table:   { border: 'border-l-4 border-l-violet-500',   header: 'bg-violet-950/40',   badge: 'bg-violet-500/20 text-violet-400 border-violet-500/30',    icon: 'text-violet-400' },
  chart:   { border: 'border-l-4 border-l-amber-500',    header: 'bg-amber-950/40',    badge: 'bg-amber-500/20 text-amber-400 border-amber-500/30',       icon: 'text-amber-400' },
  divider: { border: '', header: '', badge: '', icon: 'text-muted-foreground' },
};

const PALETTE: { type: ComponentType; label: string; icon: React.ReactNode; defaultW: number; defaultH: number; defaultPrompt: string; pill: string }[] = [
  { type: 'kpi',     label: 'KPI Tile',    icon: <Hash className="h-3.5 w-3.5" />,      defaultW: 3,  defaultH: 2, defaultPrompt: 'Show the total escalation count as a KPI.',                                                          pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25' },
  { type: 'text',    label: 'Insight Text', icon: <Type className="h-3.5 w-3.5" />,      defaultW: 6,  defaultH: 3, defaultPrompt: 'Provide a 2-paragraph executive insight on project health and client sentiment.',                   pill: 'bg-blue-500/15 text-blue-300 border-blue-500/30 hover:bg-blue-500/25' },
  { type: 'table',   label: 'Table',        icon: <TableIcon className="h-3.5 w-3.5" />, defaultW: 6,  defaultH: 4, defaultPrompt: 'Show a table of all signal types and their counts.',                                               pill: 'bg-violet-500/15 text-violet-300 border-violet-500/30 hover:bg-violet-500/25' },
  { type: 'chart',   label: 'Chart',        icon: <BarChart2 className="h-3.5 w-3.5" />, defaultW: 6,  defaultH: 4, defaultPrompt: 'Show a bar chart of escalation, appreciation, and risk signal counts.',                           pill: 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25' },
  { type: 'divider', label: 'Divider',      icon: <Minus className="h-3.5 w-3.5" />,     defaultW: 12, defaultH: 1, defaultPrompt: '',                                                                                                  pill: 'bg-muted/30 text-muted-foreground border-border hover:bg-muted/50' },
];

const CHART_TYPES: { value: ChartType; label: string }[] = [
  { value: 'bar',            label: 'Bar (Vertical)' },
  { value: 'horizontal_bar', label: 'Bar (Horizontal)' },
  { value: 'line',           label: 'Line' },
  { value: 'area',           label: 'Area' },
  { value: 'pie',            label: 'Pie' },
  { value: 'donut',          label: 'Donut' },
  { value: 'radar',          label: 'Radar' },
];

const PROMPT_IDEAS: Record<ComponentType, string[]> = {
  kpi:     ['Escalation count this week', 'Client satisfaction score (0-100)', 'Total emails processed', 'Average sentiment score'],
  text:    ['Executive summary of project health', 'What risks should I be aware of?', 'Suggestions to keep project on track', 'Client sentiment analysis'],
  table:   ['Signal types with counts', 'Health factors breakdown', 'Top risk keywords found'],
  chart:   ['Signal counts over time (line)', 'Escalation vs appreciation (bar/donut)', 'Sentiment trend (area)', 'Risk distribution (pie)'],
  divider: [],
};

const CHART_COLORS = ['#22c55e', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#14b8a6'];

// ─── Dashboard Templates ──────────────────────────────────────────────────────

interface TemplateComponent { type: ComponentType; title: string; prompt: string; x: number; y: number; w: number; h: number; config?: DashComponent['config']; }
interface DashTemplate { id: string; name: string; description: string; icon: React.ReactNode; components: TemplateComponent[]; }

const DASH_TEMPLATES: DashTemplate[] = [
  {
    id: 'project-health',
    name: 'Project Health',
    description: '4 KPI tiles + executive insight + signal distribution chart',
    icon: <Zap className="h-5 w-5 text-emerald-400" />,
    components: [
      { type: 'kpi',   title: 'Health Score',       prompt: 'What is the current health score (0-100)?',                             x: 0, y: 0, w: 3, h: 2, config: { warn_threshold: 70, danger_threshold: 50, higher_is_better: true } },
      { type: 'kpi',   title: 'Escalations',         prompt: 'How many escalation emails in the last 30 days? Return a number.',       x: 3, y: 0, w: 3, h: 2, config: { warn_threshold: 3, danger_threshold: 6, higher_is_better: false } },
      { type: 'kpi',   title: 'Appreciation Emails', prompt: 'How many appreciation emails received? Return a number.',               x: 6, y: 0, w: 3, h: 2, config: { warn_threshold: 1, danger_threshold: 0, higher_is_better: true } },
      { type: 'kpi',   title: 'Avg Sentiment',       prompt: 'What is the average sentiment score (-1 to 1)? Return a decimal.',      x: 9, y: 0, w: 3, h: 2, config: { warn_threshold: 0, danger_threshold: -0.3, higher_is_better: true } },
      { type: 'text',  title: 'Executive Insight',   prompt: 'Give a 2-paragraph executive summary of the project health, key risks, and recommended actions.', x: 0, y: 2, w: 6, h: 4 },
      { type: 'chart', title: 'Signal Distribution', prompt: 'Show a donut chart of escalation, appreciation, and risk email counts.', x: 6, y: 2, w: 6, h: 4, config: { chart_type: 'donut' } },
    ],
  },
  {
    id: 'client-overview',
    name: 'Client Overview',
    description: 'Sentiment KPI + satisfaction insight + signal table + trend chart',
    icon: <Hash className="h-5 w-5 text-blue-400" />,
    components: [
      { type: 'kpi',   title: 'Avg Sentiment',        prompt: 'Average sentiment score across all emails (-1 to 1)?',                       x: 0, y: 0, w: 4, h: 2, config: { warn_threshold: 0, danger_threshold: -0.3, higher_is_better: true } },
      { type: 'kpi',   title: 'Total Emails',         prompt: 'Total number of emails ingested for this project? Return a number.',         x: 4, y: 0, w: 4, h: 2 },
      { type: 'kpi',   title: 'Client Satisfaction',  prompt: 'Estimate client satisfaction as a score from 0-100 based on signal data.',   x: 8, y: 0, w: 4, h: 2, config: { warn_threshold: 60, danger_threshold: 40, higher_is_better: true } },
      { type: 'text',  title: 'Client Sentiment',     prompt: 'Analyse client sentiment from emails. Is the client happy, concerned, or at risk? Provide specific examples.', x: 0, y: 2, w: 6, h: 4 },
      { type: 'table', title: 'Signal Breakdown',     prompt: 'Show a table with columns: Signal Type, Subtype, Count, Trend.',             x: 6, y: 2, w: 6, h: 4 },
      { type: 'chart', title: 'Signal Trend (30d)',   prompt: 'Show a line chart of escalation and appreciation email counts per week over 30 days.', x: 0, y: 6, w: 12, h: 4, config: { chart_type: 'line' } },
    ],
  },
  {
    id: 'risk-report',
    name: 'Risk Report',
    description: 'Risk KPIs + risk analysis text + blocker table + priority chart',
    icon: <AlertTriangle className="h-5 w-5 text-amber-400" />,
    components: [
      { type: 'kpi',   title: 'Risk Emails',         prompt: 'How many emails contain risk signals? Return a number.',                     x: 0, y: 0, w: 3, h: 2, config: { warn_threshold: 2, danger_threshold: 5, higher_is_better: false } },
      { type: 'kpi',   title: 'Open Escalations',    prompt: 'How many unresolved escalation emails are there? Return a number.',          x: 3, y: 0, w: 3, h: 2, config: { warn_threshold: 2, danger_threshold: 5, higher_is_better: false } },
      { type: 'kpi',   title: 'Delay Signals',       prompt: 'How many emails mention delays, blockers, or timeline issues? Return a number.', x: 6, y: 0, w: 3, h: 2, config: { warn_threshold: 1, danger_threshold: 3, higher_is_better: false } },
      { type: 'kpi',   title: 'Health Score',        prompt: 'Current project health score (0-100)?',                                     x: 9, y: 0, w: 3, h: 2, config: { warn_threshold: 70, danger_threshold: 50, higher_is_better: true } },
      { type: 'text',  title: 'Risk Analysis',       prompt: 'What are the top 3 risks this project faces? For each risk describe the issue, root cause, and recommended mitigation.', x: 0, y: 2, w: 6, h: 5 },
      { type: 'table', title: 'Blockers & Issues',   prompt: 'List all blockers and issues mentioned in emails. Columns: Issue, Severity (High/Med/Low), Source Email Count.', x: 6, y: 2, w: 6, h: 5 },
    ],
  },
];

// ─── Renderers ────────────────────────────────────────────────────────────────

function KpiRenderer({ data, config }: { data: KpiData; config?: DashComponent['config'] }) {
  const TrendIcon = data.trend === 'up' ? TrendingUp : data.trend === 'down' ? TrendingDown : TrendNeutral;
  const trendColor = data.trend === 'up' ? 'text-emerald-500' : data.trend === 'down' ? 'text-orange-400' : 'text-muted-foreground';

  // Threshold coloring
  let valueColor = 'text-foreground';
  let statusDot: React.ReactNode = null;
  if (config?.warn_threshold !== undefined && config?.danger_threshold !== undefined) {
    const num = parseFloat(String(data.value));
    if (!isNaN(num)) {
      const hib = config.higher_is_better !== false; // default true
      const isDanger = hib ? num <= config.danger_threshold : num >= config.danger_threshold;
      const isWarn   = hib ? num <= config.warn_threshold  : num >= config.warn_threshold;
      if (isDanger) {
        valueColor = 'text-red-400';
        statusDot = <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" title="Critical" />;
      } else if (isWarn) {
        valueColor = 'text-amber-400';
        statusDot = <span className="w-2.5 h-2.5 rounded-full bg-amber-500" title="Warning" />;
      } else {
        valueColor = 'text-emerald-400';
        statusDot = <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" title="Good" />;
      }
    }
  }

  return (
    <div className="flex flex-col items-center justify-center h-full gap-2 px-4 py-3 text-center">
      {/* Status dot */}
      {statusDot && (
        <div className="flex justify-center">{statusDot}</div>
      )}
      {/* Primary value */}
      <div className="flex items-center gap-2">
        <span className={`text-5xl font-bold tabular-nums leading-none ${valueColor}`}>
          {data.value}
        </span>
        {data.unit && (
          <span className="text-xl font-normal text-muted-foreground self-end pb-1">{data.unit}</span>
        )}
      </div>
      {/* Trend + label row */}
      <div className="flex items-center justify-center gap-1.5">
        {data.trend && data.trend !== 'neutral' && (
          <TrendIcon className={`h-4 w-4 ${trendColor}`} />
        )}
        <p className="text-sm text-muted-foreground">{data.label}</p>
      </div>
    </div>
  );
}

function TextRenderer({ data }: { data: TextData }) {
  return (
    <div className="h-full overflow-auto p-3">
      <p className="text-sm leading-relaxed whitespace-pre-wrap">{data.content}</p>
    </div>
  );
}

function TableRenderer({ data }: { data: TableData }) {
  return (
    <div className="h-full overflow-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b">
            {data.columns.map((col, i) => (
              <th key={i} className="text-left px-3 py-2 font-medium text-muted-foreground sticky top-0 bg-background">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, ri) => (
            <tr key={ri} className="border-b border-muted/30 hover:bg-muted/30">
              {row.map((cell, ci) => <td key={ci} className="px-3 py-2">{String(cell)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ChartRenderer({ data, configChartType }: { data: ChartData; configChartType?: ChartType }) {
  const chartType = configChartType || data.chart_type || 'bar';

  if (chartType === 'pie' || chartType === 'donut') {
    const pieData = data.labels.map((label, i) => ({ name: label, value: data.datasets[0]?.data[i] ?? 0 }));
    const innerRadius = chartType === 'donut' ? '55%' : 0;
    return (
      <div className="h-full w-full px-2 py-2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius="75%" innerRadius={innerRadius} paddingAngle={2} label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`} labelLine={false}>
              {pieData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
            </Pie>
            <Tooltip contentStyle={{ fontSize: 11 }} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartType === 'radar') {
    const radarData = data.labels.map((label, i) => {
      const point: Record<string, unknown> = { subject: label };
      data.datasets.forEach((ds) => { point[ds.label] = ds.data[i] ?? 0; });
      return point;
    });
    return (
      <div className="h-full w-full px-2 py-2">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={radarData}>
            <PolarGrid />
            <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10 }} />
            {data.datasets.map((ds, i) => (
              <Radar key={ds.label} name={ds.label} dataKey={ds.label} stroke={CHART_COLORS[i % CHART_COLORS.length]} fill={CHART_COLORS[i % CHART_COLORS.length]} fillOpacity={0.2} />
            ))}
            <Legend wrapperStyle={{ fontSize: 10 }} />
            <Tooltip contentStyle={{ fontSize: 11 }} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartType === 'horizontal_bar') {
    const chartData = data.labels.map((label, i) => {
      const point: Record<string, unknown> = { label };
      data.datasets.forEach((ds) => { point[ds.label] = ds.data[i] ?? 0; });
      return point;
    });
    return (
      <div className="h-full w-full px-2 py-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" className="opacity-30" horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 10 }} />
            <YAxis type="category" dataKey="label" tick={{ fontSize: 10 }} width={80} />
            <Tooltip contentStyle={{ fontSize: 11 }} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            {data.datasets.map((ds, i) => (
              <Bar key={ds.label} dataKey={ds.label} fill={CHART_COLORS[i % CHART_COLORS.length]} radius={[0, 3, 3, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  const chartData = data.labels.map((label, i) => {
    const point: Record<string, unknown> = { label };
    data.datasets.forEach((ds) => { point[ds.label] = ds.data[i] ?? 0; });
    return point;
  });
  const ChartComp = chartType === 'line' ? LineChart : chartType === 'area' ? AreaChart : BarChart;

  return (
    <div className="h-full w-full px-2 py-2">
      <ResponsiveContainer width="100%" height="100%">
        <ChartComp data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip contentStyle={{ fontSize: 11 }} />
          <Legend wrapperStyle={{ fontSize: 10 }} />
          {data.datasets.map((ds, i) => {
            const color = CHART_COLORS[i % CHART_COLORS.length];
            if (chartType === 'line') return <Line key={ds.label} type="monotone" dataKey={ds.label} stroke={color} strokeWidth={2} dot={false} />;
            if (chartType === 'area') return <Area key={ds.label} type="monotone" dataKey={ds.label} stroke={color} fill={`${color}33`} strokeWidth={2} />;
            return <Bar key={ds.label} dataKey={ds.label} fill={color} radius={[3, 3, 0, 0]} />;
          })}
        </ChartComp>
      </ResponsiveContainer>
    </div>
  );
}

function ComponentRenderer({ comp, running }: { comp: DashComponent; running: boolean }) {
  if (comp.type === 'divider') {
    const label = comp.title?.trim();
    return (
      <div className="flex items-center gap-3 w-full h-full px-2">
        {label ? (
          <>
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground whitespace-nowrap">{label}</span>
            <div className="h-px flex-1 bg-border" />
          </>
        ) : (
          <div className="h-px w-full bg-border" />
        )}
      </div>
    );
  }
  if (running) return <div className="flex items-center justify-center h-full"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (!comp.lastResult) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-4">
        <Zap className="h-6 w-6 text-muted-foreground/50 mb-2" />
        <p className="text-xs text-muted-foreground">No data yet — click Edit to set a prompt</p>
      </div>
    );
  }
  const { type, data } = comp.lastResult;
  if (type === 'kpi') return <KpiRenderer data={data as KpiData} config={comp.config} />;
  if (type === 'text') return <TextRenderer data={data as TextData} />;
  if (type === 'table') return <TableRenderer data={data as TableData} />;
  if (type === 'chart') return <ChartRenderer data={data as ChartData} configChartType={comp.config?.chart_type} />;
  return <div className="p-3 text-xs text-muted-foreground">{JSON.stringify(data)}</div>;
}

// ─── Stepper (unused — resize via canvas drag handles) ────────────────────────
function _Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-1">
        <button className="p-1 rounded border hover:bg-muted disabled:opacity-30" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min}><ChevronDown className="h-3 w-3" /></button>
        <span className="w-8 text-center text-sm font-medium tabular-nums">{value}</span>
        <button className="p-1 rounded border hover:bg-muted disabled:opacity-30" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max}><ChevronUp className="h-3 w-3" /></button>
      </div>
    </div>
  );
}

// ─── Edit Modal ───────────────────────────────────────────────────────────────
interface EditForm { title: string; prompt: string; chart_type: ChartType; warn_threshold: string; danger_threshold: string; higher_is_better: boolean; }

function ComponentEditModal({
  open,
  comp,
  onClose,
  onSave,
  onSaveAndRun,
  saving,
  saveRunning,
}: {
  open: boolean;
  comp: DashComponent | null;
  onClose: () => void;
  onSave: (form: EditForm) => Promise<void>;
  onSaveAndRun: (form: EditForm) => Promise<void>;
  saving: boolean;
  saveRunning: boolean;
}) {
  const [form, setForm] = useState<EditForm>({ title: '', prompt: '', chart_type: 'bar', warn_threshold: '', danger_threshold: '', higher_is_better: true });

  useEffect(() => {
    if (comp) {
      setForm({
        title: comp.title ?? '',
        prompt: comp.prompt ?? '',
        chart_type: (comp.config?.chart_type as ChartType) ?? 'bar',
        warn_threshold: comp.config?.warn_threshold !== undefined ? String(comp.config.warn_threshold) : '',
        danger_threshold: comp.config?.danger_threshold !== undefined ? String(comp.config.danger_threshold) : '',
        higher_is_better: comp.config?.higher_is_better !== false,
      });
    }
  }, [comp]);

  if (!comp) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-4 w-4" />
            Edit Component
            <Badge variant="outline" className="text-xs ml-1">{comp.type}</Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label className="text-xs">Title</Label>
            <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Component title" className="h-9" />
          </div>

          {comp.type !== 'divider' && (
            <div className="space-y-1.5">
              <Label className="text-xs">Prompt</Label>
              <Textarea
                value={form.prompt}
                onChange={(e) => setForm((f) => ({ ...f, prompt: e.target.value }))}
                placeholder="Describe what to show in plain English. E.g. 'Show escalation count as a big number'"
                rows={5}
                className="resize-none text-sm"
              />
              <p className="text-xs text-muted-foreground">The AI will query your email signal data to answer this.</p>
              {PROMPT_IDEAS[comp.type]?.length > 0 && (
                <Card className="bg-muted/30 mt-1">
                  <CardContent className="p-2.5">
                    <p className="text-xs font-medium text-muted-foreground mb-1.5">Prompt ideas</p>
                    <div className="flex flex-wrap gap-1.5">
                      {PROMPT_IDEAS[comp.type].map((idea) => (
                        <button
                          key={idea}
                          className="text-xs px-2 py-0.5 rounded-full border hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                          onClick={() => setForm((f) => ({ ...f, prompt: idea }))}
                        >
                          {idea}
                        </button>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {comp.type === 'chart' && (
            <div className="space-y-1.5">
              <Label className="text-xs">Chart type</Label>
              <Select value={form.chart_type} onValueChange={(v) => setForm((f) => ({ ...f, chart_type: v as ChartType }))}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CHART_TYPES.map((ct) => <SelectItem key={ct.value} value={ct.value}>{ct.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}

          {comp.type === 'kpi' && (
            <div className="space-y-2 rounded-lg border border-border/60 p-3 bg-muted/20">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Threshold Coloring</p>
              <p className="text-xs text-muted-foreground">Value turns 🟢 green / 🟡 amber / 🔴 red automatically.</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, higher_is_better: !f.higher_is_better }))}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors ${form.higher_is_better ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-red-500/20 text-red-400 border-red-500/30'}`}
                >
                  {form.higher_is_better ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                  {form.higher_is_better ? 'Higher is better' : 'Lower is better'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs text-amber-400">⚠ Warn threshold</Label>
                  <Input
                    type="number" step="any"
                    value={form.warn_threshold}
                    onChange={(e) => setForm((f) => ({ ...f, warn_threshold: e.target.value }))}
                    placeholder="e.g. 3"
                    className="h-8 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-red-400">🔴 Danger threshold</Label>
                  <Input
                    type="number" step="any"
                    value={form.danger_threshold}
                    onChange={(e) => setForm((f) => ({ ...f, danger_threshold: e.target.value }))}
                    placeholder="e.g. 6"
                    className="h-8 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving || saveRunning}>Cancel</Button>
          <Button variant="outline" onClick={() => onSave(form)} disabled={saving || saveRunning}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <Save className="h-3.5 w-3.5 mr-1" />}
            Save
          </Button>
          {comp.type !== 'divider' && (
            <Button onClick={() => onSaveAndRun(form)} disabled={saving || saveRunning || !form.prompt.trim()}>
              {saveRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <Play className="h-3.5 w-3.5 mr-1" />}
              Save & Run
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function PulseDashboardEditorPage() {
  const params = useParams();
  const api = useApi();
  const projectId = params.id as string;
  const dashId = params.dashId as string;

  const [dashName, setDashName] = useState('');
  const [components, setComponents] = useState<DashComponent[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveRunning, setSaveRunning] = useState(false);
  const [savingLayout, setSavingLayout] = useState(false);
  const [layoutDirty, setLayoutDirty] = useState(false);
  const [runningAll, setRunningAll] = useState(false);
  const [runningComp, setRunningComp] = useState<string | null>(null);
  const [editingComp, setEditingComp] = useState<DashComponent | null>(null);
  const [expandedComp, setExpandedComp] = useState<DashComponent | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [currentBreakpoint, setCurrentBreakpoint] = useState<string>('lg');

  // Measure canvas width reliably:
  // - getBoundingClientRect() after a rAF ensures flexbox layout is complete
  // - ResizeObserver handles sidebar collapse, window resize, etc.
  useEffect(() => {
    if (loading) return; // canvas not mounted yet
    const el = canvasRef.current;
    if (!el) return;

    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 50) setCanvasWidth(w);
    };

    // rAF defers until after the browser's next paint — layout is guaranteed done
    const raf = requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [loading]);

  // Palette drag-to-canvas state
  const dragPaletteRef = useRef<typeof PALETTE[0] | null>(null);
  const [dropPreview, setDropPreview] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  // Convert pixel position relative to canvas into grid col/row
  const pixelToGrid = useCallback((clientX: number, clientY: number) => {
    const el = canvasRef.current;
    if (!el) return { col: 0, row: 0 };
    const rect = el.getBoundingClientRect();
    const elW = rect.width;
    const scrollTop = el.scrollTop;
    const padding = 12;
    const cols = 12;
    const rowH = Math.max(64, Math.min(96, Math.round(elW / 18))) + 10;
    const colW = (elW - padding * 2) / cols;
    const relX = clientX - rect.left - padding;
    const relY = clientY - rect.top + scrollTop - padding;
    return {
      col: Math.max(0, Math.min(cols - 1, Math.floor(relX / colW))),
      row: Math.max(0, Math.floor(relY / rowH)),
    };
  }, []);


  const fetchDashboard = useCallback(async () => {
    if (!api.isReady || !dashId) return;
    try {
      const res = await api.get(`/v1/pulse/projects/${projectId}/dashboards/${dashId}`);
      const data = await res.json();
      if (!res.ok) return;
      setDashName(data.dashboard?.name ?? 'Dashboard');
      const comps: DashComponent[] = data.components ?? [];

      // Auto-repair: detect sm-breakpoint corruption
      // Dividers keep w=12 even when corrupted — exclude them from the check
      const nonDividers = comps.filter((c) => c.type !== 'divider');
      const smCorrupted =
        nonDividers.length > 0 &&
        nonDividers.every((c) => c.x === 0 && c.w <= 4) &&
        // Also check total used width — if all non-dividers are narrow, layout is broken
        nonDividers.reduce((sum, c) => sum + c.w, 0) < nonDividers.length * 5;

      if (smCorrupted) {
        // Reassign sensible lg positions: pack left-to-right by type width
        const TYPE_W: Record<string, number> = { kpi: 3, text: 6, table: 6, chart: 6, divider: 12 };
        const TYPE_H: Record<string, number> = { kpi: 3, text: 4, table: 4, chart: 4, divider: 1 };
        let curX = 0; let curY = 0; let rowH = 0;
        // Sort: non-dividers first (in original order), dividers at end
        const sorted = [
          ...comps.filter((c) => c.type !== 'divider'),
          ...comps.filter((c) => c.type === 'divider'),
        ];
        const fixed = sorted.map((c) => {
          const w = TYPE_W[c.type] ?? 6;
          const h = TYPE_H[c.type] ?? Math.max(c.h, 2); // normalize heights per type
          if (curX + w > 12) { curX = 0; curY += rowH; rowH = 0; }
          const item = { ...c, x: curX, y: curY, w, h };
          curX += w; rowH = Math.max(rowH, h);
          return item;
        });
        setComponents(fixed);
        fixed.forEach((c) => {
          api.patch(`/v1/pulse/projects/${projectId}/dashboards/${dashId}/components/${c.id}`, {
            x: c.x, y: c.y, w: c.w, h: c.h,
          }).catch(() => {});
        });
      } else {
        setComponents(comps);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [api.isReady, dashId, projectId]);

  useEffect(() => { fetchDashboard(); }, [fetchDashboard]);

  useEffect(() => {
    if (refreshTimerRef.current) clearInterval(refreshTimerRef.current);
    refreshTimerRef.current = setInterval(() => { handleRunAll(true); }, 10 * 60 * 1000);
    return () => { if (refreshTimerRef.current) clearInterval(refreshTimerRef.current); };
  }, [dashId]);

  const handleAddComponent = async (paletteDef: typeof PALETTE[0], atX?: number, atY?: number) => {
    const x = atX ?? 0;
    const y = atY ?? components.reduce((m, c) => Math.max(m, c.y + c.h), 0);
    // Clamp width so it doesn't exceed 12 cols from drop position
    const w = Math.min(paletteDef.defaultW, 12 - x);
    try {
      const res = await api.post(`/v1/pulse/projects/${projectId}/dashboards/${dashId}/components`, {
        type: paletteDef.type,
        x, y, w, h: paletteDef.defaultH,
        title: paletteDef.label,
        prompt: paletteDef.defaultPrompt,
        config: paletteDef.type === 'chart' ? { chart_type: 'bar' } : {},
      });
      const data = await res.json();
      await fetchDashboard();
      if (data.component) {
        setEditingComp(data.component);
      }
    } catch (e) { console.error(e); }
  };

  // Canvas drop handlers for palette drag
  const handleCanvasDragOver = useCallback((e: React.DragEvent) => {
    if (!dragPaletteRef.current) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const { col, row } = pixelToGrid(e.clientX, e.clientY);
    const p = dragPaletteRef.current;
    setDropPreview({ x: col, y: row, w: Math.min(p.defaultW, 12 - col), h: p.defaultH });
  }, [pixelToGrid]);

  const handleCanvasDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    const p = dragPaletteRef.current;
    if (!p) return;
    const { col, row } = pixelToGrid(e.clientX, e.clientY);
    setDropPreview(null);
    dragPaletteRef.current = null;
    await handleAddComponent(p, col, row);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixelToGrid, components]);

  const buildConfig = (form: EditForm, type: ComponentType) => {
    const cfg: DashComponent['config'] = {};
    if (type === 'chart') cfg.chart_type = form.chart_type;
    if (type === 'kpi') {
      if (form.warn_threshold !== '')    cfg.warn_threshold    = parseFloat(form.warn_threshold);
      if (form.danger_threshold !== '')  cfg.danger_threshold  = parseFloat(form.danger_threshold);
      cfg.higher_is_better = form.higher_is_better;
    }
    return cfg;
  };

  const handleSaveComponent = async (form: EditForm) => {
    if (!editingComp) return;
    setSaving(true);
    try {
      await api.patch(`/v1/pulse/projects/${projectId}/dashboards/${dashId}/components/${editingComp.id}`, {
        title: form.title,
        prompt: form.prompt,
        config: buildConfig(form, editingComp.type),
      });
      await fetchDashboard();
      setEditingComp(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndRun = async (form: EditForm) => {
    if (!editingComp) return;
    setSaveRunning(true);
    try {
      await api.patch(`/v1/pulse/projects/${projectId}/dashboards/${dashId}/components/${editingComp.id}`, {
        title: form.title,
        prompt: form.prompt,
        config: buildConfig(form, editingComp.type),
      });
      await api.post(`/v1/pulse/projects/${projectId}/dashboards/${dashId}/components/${editingComp.id}/run`);
      await fetchDashboard();
      setEditingComp(null);
    } catch (e) {
      alert((e as Error).message || 'Save & Run failed.');
    } finally {
      setSaveRunning(false);
    }
  };

  const handleRunComponent = async (compId: string) => {
    setRunningComp(compId);
    try {
      await api.post(`/v1/pulse/projects/${projectId}/dashboards/${dashId}/components/${compId}/run`);
      await fetchDashboard();
    } catch (e) {
      alert((e as Error).message || 'Run failed.');
    } finally {
      setRunningComp(null);
    }
  };

  const handleRunAll = async (silent = false) => {
    if (!silent) setRunningAll(true);
    try {
      await api.post(`/v1/pulse/projects/${projectId}/dashboards/${dashId}/run-all`);
      await fetchDashboard();
    } catch (e) {
      if (!silent) alert((e as Error).message || 'Run all failed.');
    } finally {
      if (!silent) setRunningAll(false);
    }
  };

  const handleDeleteComponent = async (compId: string) => {
    try {
      await api.delete(`/v1/pulse/projects/${projectId}/dashboards/${dashId}/components/${compId}`);
      if (editingComp?.id === compId) setEditingComp(null);
      await fetchDashboard();
    } catch (e) { console.error(e); }
  };

  const handleSaveName = async () => {
    await api.patch(`/v1/pulse/projects/${projectId}/dashboards/${dashId}`, { name: dashName });
  };

  const handleApplyTemplate = async (tpl: DashTemplate) => {
    setShowTemplates(false);
    for (const tc of tpl.components) {
      await api.post(`/v1/pulse/projects/${projectId}/dashboards/${dashId}/components`, {
        type: tc.type, x: tc.x, y: tc.y, w: tc.w, h: tc.h,
        title: tc.title, prompt: tc.prompt, config: tc.config ?? {},
      });
    }
    await fetchDashboard();
  };

  // handleLayoutChange: only updates local state — does NOT auto-save to DB.
  // The user must click "Save Layout" to persist. This prevents screen-resize from corrupting saved positions.
  const handleLayoutChange = (layout: { i: string; x: number; y: number; w: number; h: number }[]) => {
    if (currentBreakpoint !== 'lg') return; // sm/md are derived views, never touch lg source of truth
    const clamped = layout.map((item) => {
      const w = Math.min(item.w, 12);
      const x = Math.min(item.x, 12 - w);
      return { ...item, x, w };
    });
    let changed = false;
    const next = components.map((c) => {
      const item = clamped.find((l) => l.i === c.id);
      if (!item) return c;
      if (c.x === item.x && c.y === item.y && c.w === item.w && c.h === item.h) return c;
      changed = true;
      return { ...c, x: item.x, y: item.y, w: item.w, h: item.h };
    });
    if (changed) { setComponents(next); setLayoutDirty(true); }
  };

  // Explicitly save current lg layout positions to DB
  const handleSaveLayout = async () => {
    setSavingLayout(true);
    try {
      await Promise.all(
        components.map((c) =>
          api.patch(`/v1/pulse/projects/${projectId}/dashboards/${dashId}/components/${c.id}`, {
            x: c.x, y: c.y, w: c.w, h: c.h,
          }).catch(() => {})
        )
      );
      setLayoutDirty(false);
    } finally {
      setSavingLayout(false);
    }
  };

  // lg (12 cols): stored positions as-is
  const lgLayout = components.map((c) => ({ i: c.id, x: c.x, y: c.y, w: c.w, h: c.h, minW: 1, minH: 1 }));

  // md (8 cols): scale x/w proportionally from 12 → 8, clamp to [1,8]
  const mdLayout = components.map((c) => {
    const w = Math.max(1, Math.min(8, Math.round(c.w * 8 / 12)));
    const x = Math.min(8 - w, Math.round(c.x * 8 / 12));
    return { i: c.id, x, y: c.y, w, h: c.h, minW: 1, minH: 1 };
  });

  // sm (4 cols): everything full-width, stacked in order
  let smY = 0;
  const smLayout = [...components]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((c) => {
      const item = { i: c.id, x: 0, y: smY, w: 4, h: Math.max(c.h, 2), minW: 1, minH: 1 };
      smY += item.h;
      return item;
    });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full py-24">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background">

      {/* ─── Top bar (two-row responsive) ───────────────────────────────── */}
      <div className="flex flex-col border-b border-border/60 bg-background/95 backdrop-blur z-10 flex-shrink-0 shadow-sm">

        {/* Row 1: back + title | actions */}
        <div className="flex items-center justify-between px-3 py-2 gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Link href={`/pulse/projects/${projectId}?tab=dashboards`}>
              <Button variant="ghost" size="icon" className="h-8 w-8 flex-shrink-0">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <Zap className="h-4 w-4 text-primary flex-shrink-0" />
            <input
              className="text-sm font-semibold bg-transparent border-none outline-none focus:ring-0 truncate min-w-0 w-full max-w-[200px] sm:max-w-xs"
              value={dashName}
              onChange={(e) => setDashName(e.target.value)}
              onBlur={handleSaveName}
            />
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <Button size="sm" variant="outline" className="h-8 px-2.5 gap-1.5" onClick={() => setShowTemplates(true)}>
              <LayoutTemplate className="h-3.5 w-3.5" />
              <span className="hidden sm:inline text-xs">Templates</span>
            </Button>
            <Button
              size="sm"
              variant={layoutDirty ? 'default' : 'outline'}
              className={`h-8 px-2.5 gap-1.5 ${layoutDirty ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
              onClick={handleSaveLayout}
              disabled={savingLayout || !layoutDirty}
              title="Save current tile layout to database"
            >
              {savingLayout ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline text-xs">Save Layout</span>
            </Button>
            <Button size="sm" className="h-8 px-2.5 gap-1.5 font-semibold" onClick={() => handleRunAll()} disabled={runningAll}>
              {runningAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline text-xs">Run All</span>
            </Button>
          </div>
        </div>

        {/* Row 2: palette pills — horizontally scrollable */}
        <div className="flex items-center gap-1.5 px-3 pb-2 overflow-x-auto scrollbar-none border-t border-border/30 pt-2">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest flex-shrink-0 mr-0.5">Add</span>
          {PALETTE.map((p) => (
            <button
              key={p.type}
              draggable
              onDragStart={(e) => {
                dragPaletteRef.current = p;
                e.dataTransfer.effectAllowed = 'copy';
                e.dataTransfer.setData('text/plain', p.type);
              }}
              onDragEnd={() => { dragPaletteRef.current = null; setDropPreview(null); }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-all cursor-grab active:cursor-grabbing select-none flex-shrink-0 ${p.pill}`}
              onClick={() => handleAddComponent(p)}
              title={`Drag or click to add ${p.label}`}
            >
              {p.icon}
              <span>{p.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ─── Canvas (full width) ─────────────────────────────────────────── */}
      <div
        ref={canvasRef}
        className="flex-1 overflow-y-auto overflow-x-hidden bg-muted/10 relative"
        onDragOver={handleCanvasDragOver}
        onDragLeave={(e) => { if (!canvasRef.current?.contains(e.relatedTarget as Node)) setDropPreview(null); }}
        onDrop={handleCanvasDrop}
      >
        {/* Drop preview ghost */}
        {dropPreview && (() => {
          const el = canvasRef.current;
          const elW = el?.getBoundingClientRect().width ?? 800;
          const cols = 12;
          const padding = 12;
          const colW = (elW - padding * 2) / cols;
          const rowH = Math.max(64, Math.min(96, Math.round(elW / 18))) + 10;
          const left = padding + dropPreview.x * colW;
          const top = padding + dropPreview.y * rowH;
          const width = dropPreview.w * colW - 8;
          const height = dropPreview.h * rowH - 8;
          return (
            <div
              className="absolute pointer-events-none z-20 rounded-xl border-2 border-dashed border-primary/60 bg-primary/10"
              style={{ left, top, width, height }}
            />
          );
        })()}

        {components.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <BarChart2 className="h-10 w-10 text-muted-foreground/40 mb-3" />
            <p className="text-muted-foreground font-medium">Canvas is empty</p>
            <p className="text-sm text-muted-foreground/60 mt-1">Drag a component from the top bar or click to add it.</p>
          </div>
        ) : canvasWidth > 0 ? (
          <ResponsiveGridLayout
            className="layout"
            width={canvasWidth}
            layouts={{ lg: lgLayout, md: mdLayout, sm: smLayout }}
            breakpoints={{ lg: 960, md: 600, sm: 0 }}
            cols={{ lg: 12, md: 8, sm: 4 }}
            rowHeight={Math.max(60, Math.min(100, Math.round(canvasWidth / 16)))}
            margin={[10, 10]}
            containerPadding={[12, 12]}
            compactType="vertical"
            onLayoutChange={handleLayoutChange}
            onBreakpointChange={(bp: string) => setCurrentBreakpoint(bp)}
            draggableHandle=".drag-handle"
            resizeHandles={['se']}
            isDraggable
            isResizable
          >
            {components.map((comp) => {
              const isRunning = runningComp === comp.id;
              const tc = TYPE_COLORS[comp.type];
              return (
                <div
                  key={comp.id}
                  className={`group relative rounded-xl border bg-background overflow-hidden transition-all hover:shadow-md
                    ${comp.type === 'divider' ? 'bg-transparent border-transparent hover:border-muted' : `border-border hover:border-primary/30 ${tc.border}`}`}
                >
                  {comp.type === 'divider' ? (
                    <div className="absolute top-0 right-1 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                      <button
                        className="p-1 hover:bg-muted rounded"
                        onClick={(e) => { e.stopPropagation(); setEditingComp(comp); }}
                        title="Edit section label"
                      >
                        <Pencil className="h-3 w-3 text-muted-foreground" />
                      </button>
                      <button
                        className="p-1 hover:bg-red-500/20 rounded"
                        onClick={(e) => { e.stopPropagation(); handleDeleteComponent(comp.id); }}
                        title="Remove divider"
                      >
                        <Trash2 className="h-3 w-3 text-red-400" />
                      </button>
                    </div>
                  ) : (
                    <div className={`flex items-center justify-between px-3 py-1.5 border-b select-none ${tc.header}`}>
                      <div className="flex items-center gap-1.5 overflow-hidden">
                        <GripVertical className={`drag-handle h-3 w-3 cursor-grab active:cursor-grabbing flex-shrink-0 ${tc.icon}`} />
                        <span className="text-xs font-semibold truncate">{comp.title || comp.type}</span>
                        <span className={`text-[10px] px-1.5 py-0 rounded-full border font-medium flex-shrink-0 ${tc.badge}`}>{comp.type}</span>
                      </div>
                      <div className="flex items-center gap-0.5 flex-shrink-0">
                        <button
                          className="p-1 hover:bg-white/10 rounded opacity-50 hover:opacity-100 transition-opacity"
                          onClick={(e) => { e.stopPropagation(); setExpandedComp(comp); }}
                          title="Expand"
                        >
                          <Maximize2 className={`h-3 w-3 ${tc.icon}`} />
                        </button>
                        <button
                          className="p-1 hover:bg-white/10 rounded opacity-50 hover:opacity-100 transition-opacity"
                          onClick={(e) => { e.stopPropagation(); setEditingComp(comp); }}
                          title="Edit"
                        >
                          <Pencil className={`h-3 w-3 ${tc.icon}`} />
                        </button>
                        <button
                          className="p-1 hover:bg-white/10 rounded opacity-50 hover:opacity-100 transition-opacity"
                          onClick={(e) => { e.stopPropagation(); handleRunComponent(comp.id); }}
                          title="Run"
                        >
                          <Play className={`h-3 w-3 ${tc.icon}`} />
                        </button>
                        <button
                          className="p-1 hover:bg-red-500/20 rounded opacity-50 hover:opacity-100 transition-opacity"
                          onClick={(e) => { e.stopPropagation(); handleDeleteComponent(comp.id); }}
                          title="Delete"
                        >
                          <Trash2 className="h-3 w-3 text-red-400" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="absolute inset-0 top-[33px] bottom-0" style={comp.type === 'divider' ? { top: 0 } : {}}>
                    <ComponentRenderer comp={comp} running={isRunning} />
                  </div>

                  {comp.last_run_at && comp.type !== 'divider' && (
                    <div className="absolute bottom-1 right-2 text-[10px] text-muted-foreground/40 pointer-events-none">
                      {new Date(comp.last_run_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  )}
                </div>
              );
            })}
          </ResponsiveGridLayout>
        ) : null}
      </div>

      {/* ─── Edit Modal ──────────────────────────────────────────────────── */}
      <ComponentEditModal
        open={!!editingComp}
        comp={editingComp}
        onClose={() => setEditingComp(null)}
        onSave={handleSaveComponent}
        onSaveAndRun={handleSaveAndRun}
        saving={saving}
        saveRunning={saveRunning}
      />

      {/* ─── Fullscreen Modal ────────────────────────────────────────────── */}
      {expandedComp && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6" onClick={() => setExpandedComp(null)}>
          <div
            className="relative w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-background overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className={`flex items-center justify-between px-5 py-3 border-b ${TYPE_COLORS[expandedComp.type].header}`}>
              <div className="flex items-center gap-2">
                <span className="font-semibold">{expandedComp.title || expandedComp.type}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${TYPE_COLORS[expandedComp.type].badge}`}>{expandedComp.type}</span>
              </div>
              <button className="p-1.5 hover:bg-white/10 rounded-lg transition-colors" onClick={() => setExpandedComp(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* Content — fixed height so ResponsiveContainer can measure */}
            <div className="relative overflow-auto" style={{ height: '70vh' }}>
              <div className="absolute inset-0">
                <ComponentRenderer comp={expandedComp} running={false} />
              </div>
            </div>
            {expandedComp.last_run_at && (
              <div className="px-5 py-2 border-t text-xs text-muted-foreground/50 text-right">
                Last run: {new Date(expandedComp.last_run_at).toLocaleString()}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── Template Picker Modal ───────────────────────────────────────── */}
      {showTemplates && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6" onClick={() => setShowTemplates(false)}>
          <div
            className="relative w-full max-w-2xl rounded-2xl border border-border bg-background overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <div>
                <h2 className="font-semibold text-lg flex items-center gap-2"><LayoutTemplate className="h-5 w-5 text-primary" /> Dashboard Templates</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Pick a template to auto-populate your dashboard with components.</p>
              </div>
              <button className="p-1.5 hover:bg-muted rounded-lg" onClick={() => setShowTemplates(false)}><X className="h-4 w-4" /></button>
            </div>
            <div className="p-6 grid gap-4">
              {DASH_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  className="text-left flex items-start gap-4 p-4 rounded-xl border border-border hover:border-primary/50 hover:bg-muted/30 transition-all group"
                  onClick={() => handleApplyTemplate(tpl)}
                >
                  <div className="p-2.5 rounded-lg bg-muted/50 group-hover:bg-muted flex-shrink-0">{tpl.icon}</div>
                  <div>
                    <p className="font-semibold">{tpl.name}</p>
                    <p className="text-sm text-muted-foreground mt-0.5">{tpl.description}</p>
                    <p className="text-xs text-primary mt-1.5">{tpl.components.length} components · click to apply →</p>
                  </div>
                </button>
              ))}
            </div>
            <div className="px-6 pb-4 text-xs text-muted-foreground">
              Templates add components to your canvas — existing components are kept. Run All after applying to populate with data.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
