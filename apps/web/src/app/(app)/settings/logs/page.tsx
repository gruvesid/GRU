'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { ArrowLeft, RefreshCw, Trash2, Loader2, Activity, AlertCircle, AlertTriangle, Info, Zap, Clock, Search, Filter } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useApi } from '@/hooks/useApi';

interface LogEntry {
  id: number;
  level: 'debug' | 'info' | 'warn' | 'error';
  source: string;
  event: string;
  message: string | null;
  duration_ms: number | null;
  status_code: number | null;
  method: string | null;
  path: string | null;
  user_id: string | null;
  metadata: string | null;
  created_at: string;
}

interface LogStats {
  byLevel: Record<string, number>;
  total: number;
  slowRequests: number;
  p95Ms: number;
  topErrors: { event: string; path: string | null; cnt: number }[];
  topSlow: { path: string; method: string; max_ms: number; avg_ms: number; cnt: number }[];
}

const LEVEL_STYLES: Record<string, { bg: string; text: string; badge: string }> = {
  error: { bg: 'bg-red-500/8 hover:bg-red-500/12', text: 'text-red-400', badge: 'bg-red-500/20 text-red-400 border-red-500/30' },
  warn:  { bg: 'bg-amber-500/8 hover:bg-amber-500/12', text: 'text-amber-400', badge: 'bg-amber-500/20 text-amber-400 border-amber-500/30' },
  info:  { bg: 'hover:bg-muted/30', text: 'text-blue-400', badge: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
  debug: { bg: 'hover:bg-muted/20', text: 'text-muted-foreground', badge: 'bg-muted text-muted-foreground' },
};

export default function LogsPage() {
  const { apiFetch, isReady } = useApi();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [stats, setStats] = useState<LogStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [level, setLevel] = useState('all');
  const [source, setSource] = useState('all');
  const [search, setSearch] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [clearing, setClearing] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchLogs = useCallback(async () => {
    if (!isReady) return;
    try {
      const params = new URLSearchParams({ limit: '200' });
      if (level !== 'all') params.set('level', level);
      if (source !== 'all') params.set('source', source);
      if (search) params.set('search', search);
      const [logsData, statsData] = await Promise.all([
        apiFetch(`/v1/logs?${params}`),
        apiFetch('/v1/logs/stats?since=24h'),
      ]);
      setLogs(logsData.logs || []);
      setStats(statsData);
    } catch {}
    finally { setLoading(false); }
  }, [apiFetch, isReady, level, source, search]);

  useEffect(() => {
    if (!isReady) return;
    setLoading(true);
    fetchLogs();
  }, [isReady, level, source, search]);

  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(fetchLogs, 5000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [autoRefresh, fetchLogs]);

  const handleClear = async () => {
    if (!confirm('Clear all logs? This cannot be undone.')) return;
    setClearing(true);
    try {
      await apiFetch('/v1/logs', { method: 'DELETE' });
      setLogs([]);
      setStats(null);
    } finally { setClearing(false); }
  };

  const formatDuration = (ms: number | null) => {
    if (!ms) return '—';
    if (ms > 1000) return `${(ms / 1000).toFixed(1)}s`;
    return `${ms}ms`;
  };

  const formatTime = (ts: string) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  return (
    <div className="min-h-full overflow-y-auto p-4 sm:p-6 lg:p-8">
      <div className="w-full space-y-4">
        {/* Header */}
        <header className="mb-2">
          <div className="flex items-center gap-2 mb-1">
            <Button variant="ghost" size="sm" asChild className="h-8 px-2">
              <Link href="/settings"><ArrowLeft className="h-4 w-4" /></Link>
            </Button>
            <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
              <Activity className="h-5 w-5 text-muted-foreground" />
              Runtime Logs
            </h1>
          </div>
          <p className="text-sm text-muted-foreground pl-10">
            Live API logs — requests, errors, slow queries, background workers. Auto-refreshes every 5s when enabled.
          </p>
        </header>

        {/* Stats row */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="border-red-500/20">
              <CardContent className="pt-4 pb-3 px-4">
                <p className="text-2xl font-bold text-red-500">{stats.byLevel.error ?? 0}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5"><AlertCircle className="h-3 w-3" />Errors (24h)</p>
              </CardContent>
            </Card>
            <Card className="border-amber-500/20">
              <CardContent className="pt-4 pb-3 px-4">
                <p className="text-2xl font-bold text-amber-500">{stats.byLevel.warn ?? 0}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5"><AlertTriangle className="h-3 w-3" />Warnings (24h)</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-3 px-4">
                <p className="text-2xl font-bold">{stats.slowRequests}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5"><Zap className="h-3 w-3" />Slow (&gt;500ms)</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-3 px-4">
                <p className="text-2xl font-bold">{stats.p95Ms > 1000 ? `${(stats.p95Ms/1000).toFixed(1)}s` : `${stats.p95Ms}ms`}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5"><Clock className="h-3 w-3" />p95 Latency</p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Top errors + slow paths */}
        {stats && (stats.topErrors.length > 0 || stats.topSlow.length > 0) && (
          <div className="grid md:grid-cols-2 gap-3">
            {stats.topErrors.length > 0 && (
              <Card className="border-red-500/20">
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm text-red-500 flex items-center gap-1.5"><AlertCircle className="h-4 w-4" />Top Errors</CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 space-y-1.5">
                  {stats.topErrors.slice(0, 5).map((e, i) => (
                    <div key={i} className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground truncate max-w-[200px]">{e.path || e.event}</span>
                      <Badge variant="destructive" className="text-[10px]">{e.cnt}x</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
            {stats.topSlow.length > 0 && (
              <Card className="border-amber-500/20">
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm text-amber-500 flex items-center gap-1.5"><Zap className="h-4 w-4" />Slowest Endpoints</CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 space-y-1.5">
                  {stats.topSlow.slice(0, 5).map((s, i) => (
                    <div key={i} className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground truncate max-w-[180px]">{s.method} {s.path}</span>
                      <span className="text-amber-500 font-medium">{Math.round(s.avg_ms)}ms avg</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* Filters + actions */}
        <Card>
          <CardHeader className="py-3 px-4 flex flex-row items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap flex-1">
              <Select value={level} onValueChange={setLevel}>
                <SelectTrigger className="w-[110px] h-8 text-xs">
                  <SelectValue placeholder="Level" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All levels</SelectItem>
                  <SelectItem value="error">Error</SelectItem>
                  <SelectItem value="warn">Warning</SelectItem>
                  <SelectItem value="info">Info</SelectItem>
                  <SelectItem value="debug">Debug</SelectItem>
                </SelectContent>
              </Select>
              <Select value={source} onValueChange={setSource}>
                <SelectTrigger className="w-[110px] h-8 text-xs">
                  <SelectValue placeholder="Source" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All sources</SelectItem>
                  <SelectItem value="http">HTTP</SelectItem>
                  <SelectItem value="pulse">Pulse</SelectItem>
                  <SelectItem value="orbit">Orbit</SelectItem>
                  <SelectItem value="api">API</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                <Input
                  placeholder="Search event, path..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-7 h-8 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm" variant={autoRefresh ? 'default' : 'outline'}
                className="h-8 text-xs"
                onClick={() => setAutoRefresh((v) => !v)}
              >
                <RefreshCw className={`h-3 w-3 mr-1 ${autoRefresh ? 'animate-spin' : ''}`} />
                {autoRefresh ? 'Live' : 'Auto-refresh'}
              </Button>
              <Button size="sm" variant="outline" className="h-8" onClick={fetchLogs}>
                <RefreshCw className="h-3 w-3" />
              </Button>
              <Button size="sm" variant="ghost" className="h-8 text-destructive hover:text-destructive" onClick={handleClear} disabled={clearing}>
                {clearing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="flex items-center justify-center py-16 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin mr-2" />Loading logs...
              </div>
            ) : logs.length === 0 ? (
              <div className="py-16 text-center text-sm text-muted-foreground">
                <Activity className="h-8 w-8 mx-auto mb-3 opacity-30" />
                No logs yet. Make some API calls to see entries here.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/60 bg-muted/30">
                      <th className="text-left font-medium py-2 px-3 w-[80px]">Time</th>
                      <th className="text-left font-medium py-2 px-3 w-[64px]">Level</th>
                      <th className="text-left font-medium py-2 px-3 w-[70px]">Source</th>
                      <th className="text-left font-medium py-2 px-3">Event / Path</th>
                      <th className="text-left font-medium py-2 px-3 w-[60px]">Status</th>
                      <th className="text-left font-medium py-2 px-3 w-[70px]">Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => {
                      const styles = LEVEL_STYLES[log.level] ?? LEVEL_STYLES.info;
                      return (
                        <tr key={log.id} className={`border-b border-border/30 ${styles.bg} transition-colors`}>
                          <td className="py-1.5 px-3 font-mono text-muted-foreground whitespace-nowrap">{formatTime(log.created_at)}</td>
                          <td className="py-1.5 px-3">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase border ${styles.badge}`}>
                              {log.level}
                            </span>
                          </td>
                          <td className="py-1.5 px-3 text-muted-foreground">{log.source}</td>
                          <td className="py-1.5 px-3">
                            <span className="font-medium">{log.method ? `${log.method} ` : ''}</span>
                            <span className={log.path ? 'font-mono' : ''}>{log.path || log.event}</span>
                            {log.message && <span className="text-muted-foreground ml-1.5">— {log.message}</span>}
                          </td>
                          <td className="py-1.5 px-3">
                            {log.status_code ? (
                              <span className={log.status_code >= 500 ? 'text-red-400 font-medium' : log.status_code >= 400 ? 'text-amber-400' : 'text-muted-foreground'}>
                                {log.status_code}
                              </span>
                            ) : '—'}
                          </td>
                          <td className="py-1.5 px-3 font-mono">
                            {log.duration_ms ? (
                              <span className={log.duration_ms > 2000 ? 'text-red-400' : log.duration_ms > 500 ? 'text-amber-400' : 'text-muted-foreground'}>
                                {formatDuration(log.duration_ms)}
                              </span>
                            ) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
