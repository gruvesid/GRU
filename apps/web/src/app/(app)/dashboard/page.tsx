'use client';

import { useSession } from 'next-auth/react';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Cloud, MessageSquare, ArrowRight, Plus, Trash2, ExternalLink, Database, Loader2, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useApi } from '@/hooks/useApi';
import { OrbitLoader } from '@/components/orbit-loader';

const TARGET_CRM_LABELS: Record<string, string> = {
  dynamics365: 'Dynamics 365',
  hubspot: 'HubSpot',
  zoho: 'Zoho CRM',
  pipedrive: 'Pipedrive',
  freshsales: 'Freshsales',
};

interface OrgSummary {
  id: string;
  orgName: string | null;
  orgId: string;
  instanceUrl: string;
  connectionStatus: string;
  metadataStatus: string;
  lastSyncAt: string | null;
  targetCrmId: string | null;
  targetConnectionStatus: string | null;
  createdAt: string;
}

export default function DashboardPage() {
  const { data: session } = useSession();
  const { apiFetch, isReady } = useApi();
  const router = useRouter();
  const [orgs, setOrgs] = useState<OrgSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchOrgs = useCallback(async () => {
    try {
      const data = await apiFetch('/api/orgs');
      setOrgs(data.orgs || []);
    } catch (error) {
      console.error('Failed to fetch orgs:', error);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (!isReady) return;
    fetchOrgs();
  }, [isReady, fetchOrgs]);

  const handleDelete = async (orgId: string, orgName: string) => {
    if (!confirm(`Delete "${orgName}"? This will remove all metadata and chat history for this org.`)) {
      return;
    }
    setDeletingId(orgId);
    try {
      await apiFetch(`/api/orgs/${orgId}`, { method: 'DELETE' });
      setOrgs((prev) => prev.filter((o) => o.id !== orgId));
    } catch (error) {
      console.error('Failed to delete org:', error);
      alert('Failed to delete org. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const statusColor = (status: string): 'default' | 'secondary' | 'destructive' | 'outline' => {
    switch (status) {
      case 'connected':
      case 'completed':
        return 'default';
      case 'pending':
      case 'extracting':
        return 'secondary';
      case 'error':
        return 'destructive';
      default:
        return 'outline';
    }
  };

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground mt-1">
            Welcome back, {session?.user?.name || 'User'}
          </p>
        </div>
        <Button asChild>
          <Link href="/orgs/connect">
            <Plus className="mr-2 h-4 w-4" />
            Connect Org
          </Link>
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-3 mb-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Connected Orgs</CardTitle>
            <Cloud className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {orgs.filter((o) => o.connectionStatus === 'connected').length}
            </div>
            <p className="text-xs text-muted-foreground">Salesforce organizations</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Metadata Extracted</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {orgs.filter((o) => o.metadataStatus === 'completed').length}
            </div>
            <p className="text-xs text-muted-foreground">Orgs with extracted metadata</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Chat Sessions</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">0</div>
            <p className="text-xs text-muted-foreground">Migration conversations</p>
          </CardContent>
        </Card>
      </div>

      {/* Orgs List */}
      <Card>
        <CardHeader>
          <CardTitle>Your Salesforce Orgs</CardTitle>
          <CardDescription>Manage your connected Salesforce organizations</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8">
              <OrbitLoader size="md" />
            </div>
          ) : orgs.length === 0 ? (
            <div className="text-center py-12">
              <Cloud className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No orgs connected</h3>
              <p className="text-muted-foreground mb-4">
                Connect your first Salesforce org to get started
              </p>
              <Button asChild>
                <Link href="/orgs/connect">Connect Salesforce Org</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {orgs.map((org) => (
                <div
                  key={org.id}
                  className={`flex items-center justify-between p-4 rounded-lg border hover:bg-muted/50 transition-colors ${
                    org.connectionStatus !== 'connected'
                      ? 'border-amber-300 bg-amber-50/30'
                      : ''
                  }`}
                >
                  <Link href={`/orgs/${org.id}`} className="flex-1 min-w-0">
                    <h4 className="font-medium truncate">
                      {org.orgName
                        ? `${org.orgName} (${org.orgId})`
                        : org.orgId}
                    </h4>
                    {org.connectionStatus !== 'connected' && (
                      <div className="flex items-center gap-1.5 text-xs text-amber-600 mt-1">
                        <AlertCircle className="h-3 w-3 flex-shrink-0" />
                        <span>Salesforce connection not established — click to configure</span>
                      </div>
                    )}
                    <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                      <span className="flex items-center gap-1">
                        <Cloud className="h-3 w-3 flex-shrink-0" />
                        Salesforce
                        {org.connectionStatus === 'connected' && (
                          <span className="text-green-600">●</span>
                        )}
                      </span>
                      {org.targetCrmId && (
                        <>
                          <ArrowRight className="h-3 w-3 flex-shrink-0" />
                          <span>{TARGET_CRM_LABELS[org.targetCrmId] || org.targetCrmId}</span>
                          {org.targetConnectionStatus === 'connected' ? (
                            <span className="text-green-600">●</span>
                          ) : org.targetConnectionStatus === 'error' ? (
                            <span className="text-red-500">●</span>
                          ) : (
                            <span className="text-amber-500">●</span>
                          )}
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                      <ExternalLink className="h-3 w-3 flex-shrink-0" />
                      <span className="truncate">{org.instanceUrl}</span>
                    </div>
                  </Link>
                  <div className="flex items-center gap-2 ml-4 flex-shrink-0">
                    <Badge variant={statusColor(org.connectionStatus)}>
                      {org.connectionStatus}
                    </Badge>
                    <Badge variant={statusColor(org.metadataStatus)}>
                      {org.metadataStatus === 'extracting' ? (
                        <span className="flex items-center gap-1">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          extracting
                        </span>
                      ) : (
                        org.metadataStatus
                      )}
                    </Badge>
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/orgs/${org.id}/chat`}>
                        <MessageSquare className="mr-1 h-4 w-4" />
                        Chat
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={(e) => {
                        e.preventDefault();
                        handleDelete(org.id, org.orgName || org.orgId);
                      }}
                      disabled={deletingId === org.id}
                    >
                      {deletingId === org.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
