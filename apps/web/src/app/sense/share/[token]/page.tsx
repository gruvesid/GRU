'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import {
  LineChart, Line,
  BarChart, Bar,
  AreaChart, Area,
  PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { Sparkles, BarChart2, AlertCircle, Layers } from 'lucide-react';
import { formatCellValue } from '@/lib/format-cell';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';
const CHART_COLORS = ['#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#84cc16'];
const tooltipStyle = { fontSize: 12, borderRadius: 6 };

// ─── Chart Components ─────────────────────────────────────────────────────────
function EmptyChart({ title }: { title: string }) {
  return (
    <div className="h-full rounded-lg border bg-white p-4 flex flex-col">
      <p className="text-sm font-medium mb-2">{title}</p>
      <div className="flex-1 flex items-center justify-center">
        <p className="text-xs text-gray-400">No data available</p>
      </div>
    </div>
  );
}

function LineChartCard({ data, title }: { data: any; title: string }) {
  const rows = data?.data ?? [];
  if (!rows.length) return <EmptyChart title={title} />;
  return (
    <div className="h-full rounded-lg border bg-white p-4 flex flex-col">
      <p className="text-sm font-medium mb-2">{title}</p>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 4, right: 12, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
            <XAxis dataKey="date" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Line type="monotone" dataKey="value" stroke={CHART_COLORS[0]} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function BarChartCard({ data, title }: { data: any; title: string }) {
  const rows = data?.data ?? [];
  if (!rows.length) return <EmptyChart title={title} />;
  return (
    <div className="h-full rounded-lg border bg-white p-4 flex flex-col">
      <p className="text-sm font-medium mb-2">{title}</p>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 12, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
            <XAxis dataKey="label" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="value" fill={CHART_COLORS[0]} radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function AreaChartCard({ data, title }: { data: any; title: string }) {
  const rows = data?.data ?? [];
  if (!rows.length) return <EmptyChart title={title} />;
  return (
    <div className="h-full rounded-lg border bg-white p-4 flex flex-col">
      <p className="text-sm font-medium mb-2">{title}</p>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 4, right: 12, left: -16, bottom: 0 }}>
            <defs>
              <linearGradient id="shareAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={CHART_COLORS[0]} stopOpacity={0.3} />
                <stop offset="95%" stopColor={CHART_COLORS[0]} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
            <XAxis dataKey="date" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Area type="monotone" dataKey="value" stroke={CHART_COLORS[0]} strokeWidth={2} fill="url(#shareAreaGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function PieChartCard({ data, title }: { data: any; title: string }) {
  const rows = data?.data ?? [];
  if (!rows.length) return <EmptyChart title={title} />;
  return (
    <div className="h-full rounded-lg border bg-white p-4 flex flex-col">
      <p className="text-sm font-medium mb-2">{title}</p>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="label" cx="50%" cy="50%" outerRadius="70%"
              label={({ name, percent }) => `${String(name).slice(0, 12)} ${(percent * 100).toFixed(0)}%`}
              labelLine={false}>
              {rows.map((_: any, i: number) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
            <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function KpiTile({ data, title }: { data: any; title: string }) {
  return (
    <div className="h-full rounded-lg border bg-white p-4 flex flex-col overflow-hidden">
      <p className="text-sm text-gray-500 shrink-0 truncate">{title}</p>
      <div className="flex-1 min-h-0 flex items-center justify-center text-center px-1">
        <p className="font-black tabular-nums leading-none text-gray-900 text-4xl sm:text-5xl lg:text-6xl">
          {data?.formatted ?? (data?.value != null ? String(data.value) : '—')}
        </p>
      </div>
    </div>
  );
}

function TableCard({ data, title }: { data: any; title: string }) {
  const rows: Record<string, unknown>[] = data?.rows ?? [];
  if (!rows.length) return <EmptyChart title={title} />;
  const cols = Object.keys(rows[0]).filter((k) => !k.startsWith('_')).slice(0, 8);
  return (
    <div className="h-full rounded-lg border bg-white flex flex-col overflow-hidden">
      <div className="px-4 py-2.5 border-b bg-gray-50 shrink-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-gray-500">{data.total ?? rows.length} total records</p>
      </div>
      <div className="overflow-auto flex-1">
        <table className="w-full text-xs">
          <thead className="bg-gray-50 sticky top-0">
            <tr>{cols.map((c) => <th key={c} className="text-left px-3 py-2 font-medium text-gray-500 whitespace-nowrap">{c}</th>)}</tr>
          </thead>
          <tbody>
            {rows.slice(0, 20).map((row, i) => (
              <tr key={i} className="border-t hover:bg-gray-50">
                {cols.map((c) => (
                  <td key={c} className="px-3 py-1.5 max-w-[140px] truncate text-gray-600">
                    {formatCellValue(row[c])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function InsightCard({ data, title }: { data: any; title: string }) {
  return (
    <div className="h-full rounded-lg border bg-violet-50 border-violet-200 p-4">
      <div className="flex items-center gap-2 mb-2">
        <Sparkles className="h-4 w-4 text-violet-500" />
        <p className="text-sm font-semibold text-violet-700">{title}</p>
      </div>
      <p className="text-sm text-gray-700 leading-relaxed">{data?.text ?? 'No insight available.'}</p>
    </div>
  );
}

function DividerCard({ title }: { title: string }) {
  return (
    <div className="h-full flex items-center gap-3">
      <div className="flex-1 h-px bg-gray-200" />
      {title && <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider shrink-0">{title}</span>}
      <div className="flex-1 h-px bg-gray-200" />
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
interface Component {
  id: string;
  component_type: string;
  title: string;
  config: string;
  position_x: number;
  position_y: number;
  width: number;
  height: number;
}

export default function PublicSharePage() {
  const params = useParams();
  const token = params.token as string;

  const [dashboard, setDashboard] = useState<any>(null);
  const [components, setComponents] = useState<Component[]>([]);
  const [componentData, setComponentData] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        // Fetch dashboard metadata + components
        const metaRes = await fetch(`${API_URL}/api/sense-share/${token}`);
        if (!metaRes.ok) { setNotFound(true); setLoading(false); return; }
        const meta = await metaRes.json();
        setDashboard(meta.dashboard);
        setComponents(meta.components ?? []);

        // Fetch all component data in one call
        const dataRes = await fetch(`${API_URL}/api/sense-share/${token}/data`);
        if (dataRes.ok) {
          const dataJson = await dataRes.json();
          const map: Record<string, any> = {};
          for (const item of dataJson.componentData ?? []) {
            map[item.id] = item.data;
          }
          setComponentData(map);
        }
      } catch {
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-pulse space-y-4 w-full max-w-4xl px-6">
          <div className="h-8 w-48 bg-gray-200 rounded" />
          <div className="grid grid-cols-3 gap-4">
            {[1, 2, 3].map(i => <div key={i} className="h-24 bg-gray-200 rounded-lg" />)}
          </div>
          <div className="h-72 bg-gray-200 rounded-lg" />
        </div>
      </div>
    );
  }

  if (notFound || !dashboard) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center text-center p-6">
        <AlertCircle className="h-12 w-12 text-red-400 mb-4" />
        <h1 className="text-xl font-bold text-gray-800 mb-2">Dashboard not found</h1>
        <p className="text-gray-500 text-sm max-w-sm">
          This shared dashboard link is invalid or has been revoked by the owner.
        </p>
      </div>
    );
  }

  const sorted = [...components].sort((a, b) => a.position_y - b.position_y || a.position_x - b.position_x);
  const kpis = sorted.filter(c => c.component_type === 'kpi');
  const nonKpis = sorted.filter(c => c.component_type !== 'kpi');

  function renderComponent(comp: Component) {
    const data = componentData[comp.id];
    switch (comp.component_type) {
      case 'kpi':        return <KpiTile data={data} title={comp.title} />;
      case 'chart_line': return <LineChartCard data={data} title={comp.title} />;
      case 'chart_bar':  return <BarChartCard data={data} title={comp.title} />;
      case 'chart_area': return <AreaChartCard data={data} title={comp.title} />;
      case 'chart_pie':  return <PieChartCard data={data} title={comp.title} />;
      case 'table':      return <TableCard data={data} title={comp.title} />;
      case 'insight':
      case 'summary':    return <InsightCard data={data} title={comp.title} />;
      case 'divider':    return <DividerCard title={comp.title} />;
      default:           return null;
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b px-6 py-4 shadow-sm">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <Layers className="h-4 w-4 text-indigo-500" />
              <span className="text-xs text-gray-400">Shared via Gruveon Sense</span>
            </div>
            <h1 className="text-xl font-bold text-gray-900">{dashboard.name}</h1>
            {dashboard.description && (
              <p className="text-sm text-gray-500 mt-0.5">{dashboard.description}</p>
            )}
          </div>
          {dashboard.is_default && (
            <span className="flex items-center gap-1 text-xs text-violet-600 bg-violet-50 border border-violet-200 rounded-full px-2.5 py-1">
              <Sparkles className="h-3 w-3" />
              AI Generated
            </span>
          )}
        </div>
      </div>

      {/* Dashboard grid */}
      <div className="max-w-5xl mx-auto p-6 space-y-4">
        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <BarChart2 className="h-10 w-10 text-gray-300 mb-3" />
            <p className="text-gray-500">This dashboard has no components.</p>
          </div>
        ) : (
          <>
            {kpis.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(kpis.length, 4)}, minmax(0, 1fr))`, gap: 16 }}>
                {kpis.map(comp => (
                  <div key={comp.id} style={{ height: 100 }}>{renderComponent(comp)}</div>
                ))}
              </div>
            )}
            {nonKpis.map(comp => {
              const heightPx = comp.component_type === 'divider' ? 32
                : comp.component_type === 'insight' || comp.component_type === 'summary' ? 100
                : comp.component_type === 'table' ? 340
                : 280;
              return (
                <div key={comp.id} style={{ height: heightPx }}>{renderComponent(comp)}</div>
              );
            })}
          </>
        )}

        <p className="text-center text-xs text-gray-300 pt-4">
          Powered by Gruveon Sense
        </p>
      </div>
    </div>
  );
}
