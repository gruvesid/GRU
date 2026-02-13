'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  MessageSquare,
  Database,
  Trash2,
  Loader2,
  Play,
  ExternalLink,
  ArrowRightLeft,
  Cloud,
  ArrowRight,
  FileDown,
  Eraser,
  Rocket,
  CheckCircle2,
  Clock,
  AlertCircle,
  Zap,
  FileCode,
  GitBranch,
  Workflow,
  ShieldCheck,
  Component,
  Flame,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useApi } from '@/hooks/useApi';
import { useApiToken } from '@/hooks/useApiToken';
import { OrbitLoader } from '@/components/orbit-loader';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

const TARGET_CRM_LABELS: Record<string, string> = {
  dynamics365: 'Microsoft Dynamics 365',
  hubspot: 'HubSpot CRM',
  zoho: 'Zoho CRM',
  pipedrive: 'Pipedrive',
  freshsales: 'Freshsales',
};

interface OrgDetails {
  id: string;
  orgName: string;
  orgId: string;
  instanceUrl: string;
  connectionStatus: string;
  metadataStatus: string;
  lastSyncAt: string | null;
  targetCrmId: string | null;
  targetConnectionStatus: string | null;
  metadata?: {
    objectCount: number;
    fieldCount: number;
    apexClassCount: number;
    triggerCount: number;
    flowCount: number;
    validationRuleCount?: number;
    lwcCount?: number;
    auraCount?: number;
  };
}

// Metadata stat card config
const STAT_CONFIG = [
  { key: 'objectCount', label: 'Objects', icon: Database, color: 'text-blue-500', bg: 'bg-blue-500/10' },
  { key: 'fieldCount', label: 'Fields', icon: GitBranch, color: 'text-violet-500', bg: 'bg-violet-500/10' },
  { key: 'apexClassCount', label: 'Apex Classes', icon: FileCode, color: 'text-sky-500', bg: 'bg-sky-500/10' },
  { key: 'triggerCount', label: 'Triggers', icon: Zap, color: 'text-amber-500', bg: 'bg-amber-500/10' },
  { key: 'flowCount', label: 'Flows', icon: Workflow, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  { key: 'validationRuleCount', label: 'Validation Rules', icon: ShieldCheck, color: 'text-rose-500', bg: 'bg-rose-500/10' },
  { key: 'lwcCount', label: 'LWC', icon: Component, color: 'text-purple-500', bg: 'bg-purple-500/10' },
  { key: 'auraCount', label: 'Aura', icon: Flame, color: 'text-orange-500', bg: 'bg-orange-500/10' },
] as const;

export default function OrgDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const { apiFetch, isReady } = useApi();
  const apiToken = useApiToken();
  const [org, setOrg] = useState<OrgDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [clearing, setClearing] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchOrg = useCallback(async () => {
    try {
      const data = await apiFetch(`/api/orgs/${orgId}`);
      setOrg(data);
      return data;
    } catch (error) {
      console.error('Failed to fetch org:', error);
      return null;
    }
  }, [apiFetch, orgId]);

  useEffect(() => {
    if (!isReady) return;
    fetchOrg().then((data) => {
      setLoading(false);
      if (data && data.metadataStatus === 'extracting') {
        startPolling();
      }
    });
    return () => stopPolling();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, fetchOrg]);

  const startPolling = () => {
    if (pollRef.current) return;
    pollRef.current = setInterval(async () => {
      try {
        const statusData = await apiFetch(`/api/orgs/${orgId}/status`);
        if (statusData.status !== 'extracting') {
          stopPolling();
          setExtracting(false);
          fetchOrg();
        }
      } catch {
        stopPolling();
      }
    }, 3000);
  };

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const handleExtract = async () => {
    setExtracting(true);
    try {
      await apiFetch(`/api/orgs/${orgId}/extract`, { method: 'POST' });
      setOrg((prev) => prev ? { ...prev, metadataStatus: 'extracting' } : prev);
      startPolling();
    } catch (error) {
      console.error('Failed to start extraction:', error);
      setExtracting(false);
      alert('Failed to start metadata extraction. Please try again.');
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Delete "${org?.orgName || org?.orgId}"? This will remove all metadata and chat history.`)) {
      return;
    }
    setDeleting(true);
    try {
      await apiFetch(`/api/orgs/${orgId}`, { method: 'DELETE' });
      router.push('/dashboard');
    } catch (error) {
      console.error('Failed to delete org:', error);
      alert('Failed to delete org.');
      setDeleting(false);
    }
  };

  const handleGenerateReport = async () => {
    setGeneratingReport(true);
    try {
      const res = await fetch(`${API_URL}/api/orgs/${orgId}/report`, {
        headers: {
          Authorization: `Bearer ${apiToken}`,
        },
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Failed to generate report' }));
        throw new Error(err.error || 'Failed to generate report');
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Migration_Assessment_${(org?.orgName || org?.orgId || 'report').replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error: any) {
      console.error('Failed to generate report:', error);
      alert(error.message || 'Failed to generate report');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleClearMetadata = async () => {
    if (!confirm('Clear all extracted metadata? You will need to re-extract afterwards.')) return;
    setClearing(true);
    try {
      await apiFetch(`/api/orgs/${orgId}/metadata`, { method: 'DELETE' });
      await fetchOrg();
    } catch (error: any) {
      console.error('Failed to clear metadata:', error);
      alert(error.message || 'Failed to clear metadata');
    } finally {
      setClearing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <OrbitLoader size="md" text="Loading org..." />
      </div>
    );
  }

  if (!org) {
    return (
      <div className="p-8 text-center">
        <p>Org not found</p>
      </div>
    );
  }

  const isExtracting = extracting || org.metadataStatus === 'extracting';
  const statusIcon = (status: string) => {
    switch (status) {
      case 'connected':
      case 'completed':
        return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
      case 'extracting':
        return <Loader2 className="h-4 w-4 text-blue-500 animate-spin" />;
      case 'error':
        return <AlertCircle className="h-4 w-4 text-destructive" />;
      default:
        return <Clock className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const statusLabel = (status: string) => {
    switch (status) {
      case 'connected': return 'Connected';
      case 'completed': return 'Completed';
      case 'extracting': return 'Extracting...';
      case 'pending': return 'Pending';
      case 'error': return 'Error';
      default: return status;
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-6">
      {/* Back Link */}
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-5"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Dashboard
      </Link>

      {/* ─── Header ─── */}
      <div className="flex items-start justify-between mb-6">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{org.orgName || org.orgId}</h1>
          <div className="flex items-center gap-3 mt-1.5 text-sm text-muted-foreground">
            {org.orgName && <span className="font-mono text-xs">{org.orgId}</span>}
            <span className="text-border">|</span>
            <a
              href={org.instanceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            >
              <ExternalLink className="h-3 w-3" />
              {org.instanceUrl.replace(/^https?:\/\//, '')}
            </a>
          </div>
          {/* Migration Flow */}
          {org.targetCrmId && (
            <div className="flex items-center gap-2 mt-3">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-medium">
                <Cloud className="h-3 w-3" />
                Salesforce
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-medium">
                <Zap className="h-3 w-3" />
                {TARGET_CRM_LABELS[org.targetCrmId] || org.targetCrmId}
              </div>
            </div>
          )}
        </div>

        {/* Danger Zone */}
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive hover:bg-destructive/10"
          onClick={handleDelete}
          disabled={deleting}
        >
          {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
        </Button>
      </div>

      {/* ─── Status Cards ─── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {/* Connection */}
        <Card className="border-border/60">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Connection</span>
              {statusIcon(org.connectionStatus)}
            </div>
            <p className="text-sm font-semibold mt-2">{statusLabel(org.connectionStatus)}</p>
          </CardContent>
        </Card>

        {/* Metadata */}
        <Card className="border-border/60">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Metadata</span>
              {statusIcon(isExtracting ? 'extracting' : org.metadataStatus)}
            </div>
            <p className="text-sm font-semibold mt-2">{statusLabel(isExtracting ? 'extracting' : org.metadataStatus)}</p>
          </CardContent>
        </Card>

        {/* Target CRM */}
        <Card className="border-border/60">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Target CRM</span>
              {org.targetConnectionStatus ? statusIcon(org.targetConnectionStatus) : <Clock className="h-4 w-4 text-muted-foreground" />}
            </div>
            <p className="text-sm font-semibold mt-2 truncate">
              {org.targetCrmId ? (TARGET_CRM_LABELS[org.targetCrmId] || org.targetCrmId) : 'Not configured'}
            </p>
          </CardContent>
        </Card>

        {/* Last Sync */}
        <Card className="border-border/60">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Last Sync</span>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="text-sm font-semibold mt-2">
              {org.lastSyncAt ? new Date(org.lastSyncAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* ─── Actions ─── */}
      <Card className="mb-6 border-border/60">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={org.metadataStatus === 'completed' ? 'outline' : 'default'}
              onClick={handleExtract}
              disabled={isExtracting || org.connectionStatus !== 'connected'}
            >
              {isExtracting ? (
                <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Extracting...</>
              ) : (
                <><Play className="mr-1.5 h-3.5 w-3.5" /> {org.metadataStatus === 'completed' ? 'Re-Extract' : 'Extract Metadata'}</>
              )}
            </Button>

            <div className="h-6 w-px bg-border" />

            <Button size="sm" variant="outline" asChild>
              <Link href={`/orgs/${orgId}/chat`}>
                <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
                Chat
              </Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href={`/orgs/${orgId}/convert`}>
                <ArrowRightLeft className="mr-1.5 h-3.5 w-3.5" />
                Code Converter
              </Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href={`/orgs/${orgId}/deployments`}>
                <Rocket className="mr-1.5 h-3.5 w-3.5" />
                Deployment Plans
              </Link>
            </Button>

            <div className="h-6 w-px bg-border" />

            <Button
              size="sm"
              variant="outline"
              onClick={handleGenerateReport}
              disabled={generatingReport || org.metadataStatus !== 'completed'}
            >
              {generatingReport ? (
                <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Generating...</>
              ) : (
                <><FileDown className="mr-1.5 h-3.5 w-3.5" /> Report</>
              )}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleClearMetadata}
              disabled={clearing || org.metadataStatus !== 'completed'}
            >
              {clearing ? (
                <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Clearing...</>
              ) : (
                <><Eraser className="mr-1.5 h-3.5 w-3.5" /> Clear Metadata</>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ─── Metadata Summary ─── */}
      {org.metadata && (
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold mb-3">
            <Database className="h-4 w-4 text-muted-foreground" />
            Metadata Summary
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-3">
            {STAT_CONFIG.map((stat) => {
              const Icon = stat.icon;
              const value = (org.metadata as any)?.[stat.key] ?? 0;
              return (
                <Card key={stat.key} className="border-border/60 overflow-hidden">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                      <div className={cn("flex items-center justify-center h-9 w-9 rounded-lg shrink-0", stat.bg)}>
                        <Icon className={cn("h-4 w-4", stat.color)} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xl font-bold tabular-nums leading-none">{value}</p>
                        <p className="text-[11px] text-muted-foreground mt-1 truncate">{stat.label}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
