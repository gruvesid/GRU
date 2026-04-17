'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useApi } from '@/hooks/useApi';
import { toast } from 'sonner';
import { formatCellValue } from '@/lib/format-cell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  ArrowLeft,
  Plus,
  Database,
  BarChart3,
  Settings,
  RefreshCw,
  Layers,
  Table2,
  AlertCircle,
  CheckCircle2,
  Clock,
  Trash2,
  Edit2,
  ExternalLink,
  FileText,
  Globe,
  Cloud,
  Upload,
  HardDrive,
  Play,
  ArrowRight,
  GitMerge,
  Zap,
  Sparkles,
  List,
  Search,
  Download,
  Share2,
  History,
} from 'lucide-react';
import { SenseChatPanel } from '@/components/sense/SenseChatPanel';
import { ERDiagram } from '@/components/sense/ERDiagram';
import { RecordDrawer } from '@/components/sense/RecordDrawer';

// ─── Types ────────────────────────────────────────────────────────────────────
interface SenseProject {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  status: string;
  created_at: string;
}

interface SenseConnector {
  id: string;
  name: string;
  connector_type: string;
  status: string;
  sync_frequency: string;
  last_synced_at: string | null;
  next_sync_at: string | null;
  record_count: number;
  table_count: number;
  error_message: string | null;
}

interface SenseTable {
  id: string;
  name: string;
  display_name: string | null;
  description: string | null;
  record_count: number;
  connector_id: string;
  connector_name: string;
  connector_type: string;
  columns: SenseColumn[];
}

interface SenseColumn {
  id: string;
  name: string;
  display_name: string | null;
  description: string | null;
  data_type: string;
  is_nullable: number;
  is_primary_key: number;
  is_foreign_key: number;
  sample_values: string;
  completeness_pct: number;
}

interface SenseDashboard {
  id: string;
  name: string;
  description: string | null;
  is_default: number;
  component_count: number;
  created_at: string;
}

interface ProjectStats {
  connectors: number;
  active_connectors: number;
  tables: number;
  records: number;
  dashboards: number;
}

// ─── Connector type icon map ───────────────────────────────────────────────────
const connectorIcon = (type: string) => {
  switch (type) {
    case 'csv': return <FileText className="h-4 w-4" />;
    case 'rest_api': return <Globe className="h-4 w-4" />;
    case 'salesforce': return <Cloud className="h-4 w-4" />;
    case 'google_sheets': return <Table2 className="h-4 w-4" />;
    case 'postgresql':
    case 'mysql': return <HardDrive className="h-4 w-4" />;
    default: return <Database className="h-4 w-4" />;
  }
};

const CONNECTOR_TYPES = [
  { id: 'csv', label: 'CSV File', icon: '📄' },
  { id: 'rest_api', label: 'REST API', icon: '🌐' },
  { id: 'salesforce', label: 'Salesforce', icon: '☁️' },
  { id: 'google_sheets', label: 'Google Sheets', icon: '📊' },
  { id: 'postgresql', label: 'PostgreSQL', icon: '🐘' },
  { id: 'mysql', label: 'MySQL', icon: '🐬' },
  { id: 'mongodb', label: 'MongoDB', icon: '🍃' },
  { id: 'airtable', label: 'Airtable', icon: '🗃️' },
];

const SYNC_FREQUENCIES = [
  { id: 'manual', label: 'Manual only' },
  { id: '15min', label: 'Every 15 minutes' },
  { id: 'hourly', label: 'Hourly' },
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
];

// ─── Main Component ────────────────────────────────────────────────────────────
export default function SenseProjectPage() {
  const params = useParams();
  const router = useRouter();
  const api = useApi();
  const id = params.id as string;

  const [project, setProject] = useState<SenseProject | null>(null);
  const [stats, setStats] = useState<ProjectStats | null>(null);
  const [connectors, setConnectors] = useState<SenseConnector[]>([]);
  const [tables, setTables] = useState<SenseTable[]>([]);
  const [dashboards, setDashboards] = useState<SenseDashboard[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'data' | 'dashboards' | 'settings'>('overview');

  // Connector add dialog
  const [showAddConnector, setShowAddConnector] = useState(false);
  const [addConnTab, setAddConnTab] = useState<'connections' | 'csv'>('connections');
  const [availableConnections, setAvailableConnections] = useState<any[]>([]);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);
  const [newConnType, setNewConnType] = useState('csv');
  const [newConnName, setNewConnName] = useState('');
  const [newConnFreq, setNewConnFreq] = useState('manual');
  const [addingConn, setAddingConn] = useState(false);

  // Dashboard add dialog
  const [showAddDash, setShowAddDash] = useState(false);
  const [newDashName, setNewDashName] = useState('');
  const [newDashDesc, setNewDashDesc] = useState('');
  const [addingDash, setAddingDash] = useState(false);

  // Settings
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState('');

  // REST API config modal
  const [showRestConfig, setShowRestConfig] = useState(false);
  const [restConfigConnId, setRestConfigConnId] = useState<string | null>(null);
  const [restBaseUrl, setRestBaseUrl] = useState('');
  const [restAuthType, setRestAuthType] = useState<'none' | 'bearer' | 'api_key' | 'basic'>('none');
  const [restAuthHeader, setRestAuthHeader] = useState('X-API-Key');
  const [restAuthValue, setRestAuthValue] = useState('');
  const [restEndpoints, setRestEndpoints] = useState<{ name: string; path: string; dataKey: string }[]>([
    { name: '', path: '', dataKey: '' },
  ]);
  const [savingRestConfig, setSavingRestConfig] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; status?: number; error?: string; url?: string; recordsSample?: any[] } | null>(null);

  // Salesforce config modal
  const [showSfConfig, setShowSfConfig] = useState(false);
  const [sfConfigConnId, setSfConfigConnId] = useState<string | null>(null);
  const [sfOrgs, setSfOrgs] = useState<{ id: string; name: string; source: string }[]>([]);
  const [sfSelectedOrg, setSfSelectedOrg] = useState('');
  const [sfObjects, setSfObjects] = useState('Account,Contact,Opportunity,Lead,Case');
  const [savingSfConfig, setSavingSfConfig] = useState(false);
  const [testingSfConn, setTestingSfConn] = useState(false);
  const [sfTestResult, setSfTestResult] = useState<{ ok: boolean; error?: string; accountFields?: number } | null>(null);

  // Keka config modal
  const [showKekaConfig, setShowKekaConfig] = useState(false);
  const [kekaConfigConnId, setKekaConfigConnId] = useState<string | null>(null);
  const [testingKeka, setTestingKeka] = useState(false);
  const [kekaTestResult, setKekaTestResult] = useState<{ ok: boolean; message?: string; objectCounts?: Record<string, number>; error?: string } | null>(null);
  const [discoveringKeka, setDiscoveringKeka] = useState(false);
  const [kekaEndpoints, setKekaEndpoints] = useState<{ key: string; path: string; category: string; description: string; accessible: boolean; recordCount: number; error?: string }[]>([]);
  const [kekaSelectedObjects, setKekaSelectedObjects] = useState<string[]>([]);
  const [savingKekaConfig, setSavingKekaConfig] = useState(false);

  // Schema AI enrichment
  const [enrichingConnId, setEnrichingConnId] = useState<string | null>(null);

  // Vector indexing
  const [indexingNow, setIndexingNow] = useState(false);

  // Relationship detection
  const [detectingRel, setDetectingRel] = useState(false);

  // Manual relationship add dialog
  const [showAddRel, setShowAddRel] = useState(false);
  const [addRelFromTableId, setAddRelFromTableId] = useState('');
  const [addRelFromColId, setAddRelFromColId] = useState('');
  const [addRelToTableId, setAddRelToTableId] = useState('');
  const [addRelToColId, setAddRelToColId] = useState('');
  const [addingRel, setAddingRel] = useState(false);

  // Selected table for data preview
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [records, setRecords] = useState<any[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);

  // Relationships + index
  const [relationships, setRelationships] = useState<any[]>([]);
  const [indexStatus, setIndexStatus] = useState<{ total: number; indexed: number; pending: number; collectionName: string } | null>(null);

  // Phase 4: Sync log + BullMQ queue status
  const [syncLog, setSyncLog] = useState<any[]>([]);
  const [syncLogFilter, setSyncLogFilter] = useState<string>('all'); // 'all' | connector id
  const [syncLogExpanded, setSyncLogExpanded] = useState<string | null>(null); // entry id with open error
  const [syncLogShowAll, setSyncLogShowAll] = useState(false);
  const [refreshingSyncLog, setRefreshingSyncLog] = useState(false);
  const [queueStatus, setQueueStatus] = useState<{ redisConnected: boolean; queueDepth: number; mode: string } | null>(null);

  // Phase 6: Chat + Agent settings
  const [chatOpen, setChatOpen] = useState(false);
  const [agentSettings, setAgentSettings] = useState({ orbit_agent_id: '', ask_button_label: 'Ask AI', ask_button_enabled: true, orbit_api_key: '', orbit_api_key_id: '' });
  const [enablingAgent, setEnablingAgent] = useState(false);
  const [agentSettingsLoaded, setAgentSettingsLoaded] = useState(false);
  const [orbitAgents, setOrbitAgents] = useState<{ id: string; name: string }[]>([]);
  const [agentIndexStatus, setAgentIndexStatus] = useState<{ total: number; indexed: number; pending: number } | null>(null);
  const [reindexing, setReindexing] = useState(false);
  const [savingAgentSettings, setSavingAgentSettings] = useState(false);

  // Phase 7: ER diagram toggle, record drawer, search
  const [dataViewMode, setDataViewMode] = useState<'list' | 'er'>('list');
  const [erNodes, setErNodes] = useState<any[]>([]);
  const [erEdges, setErEdges] = useState<any[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [schemaSearch, setSchemaSearch] = useState('');
  const [recordSearch, setRecordSearch] = useState('');
  const [detailTab, setDetailTab] = useState<'records' | 'schema'>('records');

  // Phase 5/8: Generating auto dashboard
  const [generatingDash, setGeneratingDash] = useState(false);
  const [generateResult, setGenerateResult] = useState<{ dashboardId: string; componentCount: number; name: string } | null>(null);

  // Sync state
  const [syncingConnId, setSyncingConnId] = useState<string | null>(null);
  const [uploadingConnId, setUploadingConnId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [csvConnectorId, setCsvConnectorId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [overviewRes, connectorsRes, relsRes, indexRes, syncLogRes, queueRes, agentRes, orbitAgentsRes, agentIdxRes] = await Promise.all([
        api.get(`/v1/sense/projects/${id}/overview`),
        api.get(`/v1/sense/projects/${id}/connectors`),
        api.get(`/v1/sense/projects/${id}/relationships`),
        api.get(`/v1/sense/projects/${id}/index/status`),
        api.get(`/v1/sense/projects/${id}/sync-log?limit=10`),
        api.get(`/v1/sense/system/queue-status`),
        agentSettingsLoaded ? null : api.get(`/v1/sense/projects/${id}/agent-settings`),
        agentSettingsLoaded ? null : api.get('/v1/sense/orbit-agents'),
        agentSettingsLoaded ? null : api.get(`/v1/sense/projects/${id}/agent-index-status`),
      ]);
      if (overviewRes.ok) {
        const data = await overviewRes.json();
        setProject(data.project);
        setStats(data.stats);
        setEditName(data.project.name);
        setEditDesc(data.project.description || '');
      } else {
        router.push('/sense');
        return;
      }
      if (connectorsRes.ok) {
        const data = await connectorsRes.json();
        setConnectors(data.connectors ?? []);
      }
      if (relsRes.ok) {
        const data = await relsRes.json();
        setRelationships(data.relationships ?? []);
      }
      if (indexRes.ok) {
        const data = await indexRes.json();
        setIndexStatus(data);
      }
      if (syncLogRes.ok) {
        const data = await syncLogRes.json();
        setSyncLog(data.logs ?? []);
      }
      if (queueRes?.ok) {
        const data = await queueRes.json();
        setQueueStatus(data);
      }
      if (agentRes?.ok) {
        const d = await agentRes.json();
        setAgentSettings({
          orbit_agent_id: d.orbit_agent_id || '',
          ask_button_label: d.ask_button_label || 'Ask AI',
          ask_button_enabled: d.ask_button_enabled !== false,
          orbit_api_key: d.orbit_api_key || '',
          orbit_api_key_id: d.orbit_api_key_id || '',
        });
        setAgentSettingsLoaded(true);
      }
      if (orbitAgentsRes?.ok) {
        const d = await orbitAgentsRes.json();
        setOrbitAgents((d.agents as any[]) || []);
      }
      if (agentIdxRes?.ok) {
        const d = await agentIdxRes.json();
        setAgentIndexStatus({ total: d.total ?? 0, indexed: d.indexed ?? 0, pending: d.pending ?? 0 });
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  const fetchErDiagram = useCallback(async () => {
    const res = await api.get(`/v1/sense/projects/${id}/er-diagram`);
    if (res.ok) {
      const data = await res.json();
      setErNodes(data.nodes ?? []);
      setErEdges(data.edges ?? []);
    }
  }, [id]);

  const fetchTables = useCallback(async () => {
    const res = await api.get(`/v1/sense/projects/${id}/tables`);
    if (res.ok) {
      const data = await res.json();
      setTables(data.tables ?? []);
      if (data.tables?.length && !selectedTable) setSelectedTable(data.tables[0].id);
    }
  }, [id, selectedTable]);

  const fetchDashboards = useCallback(async () => {
    const res = await api.get(`/v1/sense/projects/${id}/dashboards`);
    if (res.ok) {
      const data = await res.json();
      setDashboards(data.dashboards ?? []);
    }
  }, [id]);

  const { isReady } = api;
  useEffect(() => { if (isReady) fetchData(); }, [fetchData, isReady]);

  useEffect(() => {
    if (!isReady) return;
    if (tab === 'overview' || tab === 'data') fetchTables();
    if (tab === 'data') fetchErDiagram();
    if (tab === 'dashboards') fetchDashboards();
  }, [tab, isReady]);

  const fetchRecords = useCallback(async (tableId: string) => {
    setRecordsLoading(true);
    try {
      const res = await api.get(`/v1/sense/projects/${id}/records?table_id=${tableId}&limit=20`);
      if (res.ok) {
        const data = await res.json();
        setRecords(data.records ?? []);
      }
    } finally {
      setRecordsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (selectedTable) fetchRecords(selectedTable);
  }, [selectedTable]);

  // Re-fetch sync log when connector filter changes
  useEffect(() => {
    if (!api.isReady) return;
    const connParam = syncLogFilter !== 'all' ? `&connector_id=${syncLogFilter}` : '';
    api.get(`/v1/sense/projects/${id}/sync-log?limit=20${connParam}`)
      .then((res) => res.ok ? res.json() : null)
      .then((data) => { if (data) setSyncLog(data.logs ?? []); })
      .catch(() => {});
  }, [syncLogFilter, id, api.isReady]);

  // ─── Handlers ───────────────────────────────────────────────────────────────
  const openAddConnector = async () => {
    setShowAddConnector(true);
    setAddConnTab('connections');
    setSelectedInstanceId(null);
    setNewConnName('');
    setNewConnFreq('manual');
    // Fetch existing connections from Connectors module
    const res = await api.get('/v1/sense/available-connections');
    if (res.ok) {
      const data = await res.json();
      setAvailableConnections(data.connections ?? []);
      if (!data.connections?.length) setAddConnTab('csv'); // no connections → show CSV tab
    }
  };

  const handleAddConnector = async () => {
    if (!newConnName.trim()) return;
    setAddingConn(true);
    try {
      const body: Record<string, unknown> = {
        name: newConnName.trim(),
        sync_frequency: newConnFreq,
      };
      if (addConnTab === 'connections' && selectedInstanceId) {
        body.source_connector_instance_id = selectedInstanceId;
      } else {
        body.connector_type = newConnType;
        body.config = {};
      }
      const res = await api.post(`/v1/sense/projects/${id}/connectors`, body);
      if (res.ok) {
        const data = await res.json();
        setConnectors((prev) => [data.connector, ...prev]);
        setShowAddConnector(false);
        setNewConnName('');
        setNewConnType('csv');
        setNewConnFreq('manual');
        setSelectedInstanceId(null);
        setStats((prev) => prev ? { ...prev, connectors: prev.connectors + 1 } : prev);
      }
    } finally {
      setAddingConn(false);
    }
  };

  const handleDeleteConnector = async (connId: string) => {
    if (!confirm('Delete this connector? All synced records from it will also be removed.')) return;
    await api.delete(`/v1/sense/projects/${id}/connectors/${connId}`);
    setConnectors((prev) => prev.filter((c) => c.id !== connId));
  };

  const handleFrequencyChange = async (connId: string, freq: string) => {
    // Optimistically update UI
    setConnectors((prev) =>
      prev.map((c) => c.id === connId ? { ...c, sync_frequency: freq } : c)
    );
    try {
      const res = await api.patch(`/v1/sense/projects/${id}/connectors/${connId}/frequency`, { sync_frequency: freq });
      if (res.ok) {
        const data = await res.json();
        setConnectors((prev) =>
          prev.map((c) => c.id === connId ? { ...c, sync_frequency: data.sync_frequency, next_sync_at: data.next_sync_at } : c)
        );
      }
    } catch {
      // Revert on error
      fetchData();
    }
  };

  const handleSyncConnector = async (connId: string) => {
    setSyncingConnId(connId);
    // Optimistically mark as syncing/queued
    setConnectors((prev) => prev.map((c) => c.id === connId ? { ...c, status: 'syncing' } : c));
    try {
      // Use the queue route — it dispatches via BullMQ when Redis is up, falls back to direct when not
      const res = await api.post(`/v1/sense/projects/${id}/connectors/${connId}/sync/queue`, {});
      if (res.ok) {
        const { logId, queued } = await res.json();
        // Update queue status badge if mode changed
        setQueueStatus((prev) => prev ? { ...prev, mode: queued ? 'bullmq' : 'direct' } : prev);
        // Poll sync log until no longer pending/running
        let attempts = 0;
        const poll = setInterval(async () => {
          attempts++;
          const statusRes = await api.get(`/v1/sense/projects/${id}/connectors/${connId}/sync/${logId}`);
          if (statusRes.ok) {
            const { log } = await statusRes.json();
            if (log && log.status !== 'pending' && log.status !== 'running') {
              clearInterval(poll);
              setSyncingConnId(null);
              // Refresh connectors list + sync log
              const [connRes, logRes] = await Promise.all([
                api.get(`/v1/sense/projects/${id}/connectors`),
                api.get(`/v1/sense/projects/${id}/sync-log?limit=10`),
              ]);
              if (connRes.ok) { const d = await connRes.json(); setConnectors(d.connectors ?? []); }
              if (logRes.ok) { const d = await logRes.json(); setSyncLog(d.logs ?? []); }
              if (tab === 'data') fetchTables();
              // Show toast based on sync result
              if (log.status === 'success') {
                const count = log.records_synced ?? 0;
                toast.success(`Synced ${count} record${count === 1 ? '' : 's'}`);
              } else if (log.status === 'error') {
                toast.error(`Sync failed: ${log.error_message || 'Unknown error'}`);
              } else {
                toast.success('Sync completed');
              }
            }
          }
          if (attempts > 120) { clearInterval(poll); setSyncingConnId(null); }
        }, 2500);
      } else {
        setSyncingConnId(null);
        setConnectors((prev) => prev.map((c) => c.id === connId ? { ...c, status: 'error' } : c));
        toast.error('Sync failed — could not start sync job');
      }
    } catch (err) {
      setSyncingConnId(null);
      toast.error(`Sync failed: ${err instanceof Error ? err.message : 'Network error'}`);
    }
  };

  const handleCsvUpload = async (file: File, connId: string) => {
    setUploadingConnId(connId);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const authHeaders: Record<string, string> = {};
      if (api.token) authHeaders['Authorization'] = `Bearer ${api.token}`;
      const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';
      const res = await fetch(
        `${apiBase}/v1/sense/projects/${id}/connectors/${connId}/upload`,
        {
          method: 'POST',
          body: formData,
          headers: authHeaders,
        }
      );
      if (res.ok) {
        const data = await res.json();
        alert(`✅ Uploaded: ${data.records} records, ${data.columns} columns from "${data.tableName}"`);
        // Refresh
        const [connRes] = await Promise.all([api.get(`/v1/sense/projects/${id}/connectors`)]);
        if (connRes.ok) { const d = await connRes.json(); setConnectors(d.connectors ?? []); }
        if (tab === 'data') fetchTables();
        setTab('data');
      } else {
        const err = await res.json();
        alert(`Upload failed: ${err.error}`);
      }
    } finally {
      setUploadingConnId(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleTestRestConn = async () => {
    if (!restConfigConnId || !restBaseUrl.trim()) return;
    setTestingConn(true);
    setTestResult(null);
    const validEndpoints = restEndpoints.filter((e) => e.name.trim() && e.path.trim());
    const config = {
      baseUrl: restBaseUrl.trim(),
      authType: restAuthType,
      ...(restAuthType !== 'none' && { authValue: restAuthValue.trim() }),
      ...(restAuthType === 'api_key' && { authHeader: restAuthHeader.trim() }),
      endpoints: validEndpoints.map((e) => ({ name: e.name.trim(), path: e.path.trim(), ...(e.dataKey.trim() && { dataKey: e.dataKey.trim() }) })),
    };
    try {
      const res = await api.post(`/v1/sense/projects/${id}/connectors/${restConfigConnId}/test`, { config });
      const data = await res.json();
      setTestResult(data);
    } catch {
      setTestResult({ ok: false, error: 'Request failed' });
    } finally {
      setTestingConn(false);
    }
  };

  const openRestConfig = (conn: any) => {
    setRestConfigConnId(conn.id);
    setTestResult(null);
    const cfg = typeof conn.config === 'string' ? JSON.parse(conn.config || '{}') : (conn.config ?? {});
    setRestBaseUrl(cfg.baseUrl ?? '');
    setRestAuthType(cfg.authType ?? 'none');
    setRestAuthHeader(cfg.authHeader ?? 'X-API-Key');
    setRestAuthValue(cfg.authValue ?? '');
    setRestEndpoints(
      (cfg.endpoints ?? [{ name: '', path: '', dataKey: '' }]).map((e: any) => ({
        name: e.name ?? '',
        path: e.path ?? '',
        dataKey: e.dataKey ?? '',
      }))
    );
    setShowRestConfig(true);
  };

  const handleSaveRestConfig = async () => {
    if (!restConfigConnId || !restBaseUrl.trim()) return;
    setSavingRestConfig(true);
    const validEndpoints = restEndpoints.filter((e) => e.name.trim() && e.path.trim());
    const config = {
      baseUrl: restBaseUrl.trim(),
      authType: restAuthType,
      ...(restAuthType !== 'none' && { authValue: restAuthValue.trim() }),
      ...(restAuthType === 'api_key' && { authHeader: restAuthHeader.trim() }),
      endpoints: validEndpoints.map((e) => ({
        name: e.name.trim(),
        path: e.path.trim(),
        ...(e.dataKey.trim() && { dataKey: e.dataKey.trim() }),
      })),
    };
    try {
      const res = await api.put(`/v1/sense/projects/${id}/connectors/${restConfigConnId}/config`, { config });
      if (res.ok) {
        setShowRestConfig(false);
        setConnectors((prev) =>
          prev.map((c) => (c.id === restConfigConnId ? { ...c, config: JSON.stringify(config), status: 'idle' } : c))
        );
      }
    } finally {
      setSavingRestConfig(false);
    }
  };

  const openSfConfig = async (conn: any) => {
    setSfConfigConnId(conn.id);
    setSfTestResult(null);
    const cfg = typeof conn.config === 'string' ? JSON.parse(conn.config || '{}') : (conn.config ?? {});
    setSfObjects((cfg.objects as string[])?.join(',') ?? 'Account,Contact,Opportunity,Lead,Case');
    setSfSelectedOrg(cfg.connectorInstanceId ?? cfg.orgId ?? '');
    setShowSfConfig(true);
    // Fetch available SF orgs
    const res = await api.get('/v1/sense/salesforce/orgs');
    if (res.ok) {
      const data = await res.json();
      setSfOrgs(data.orgs ?? []);
    }
  };

  const handleTestSfConn = async () => {
    if (!sfSelectedOrg) return;
    setTestingSfConn(true);
    setSfTestResult(null);
    try {
      const res = await api.post('/v1/sense/salesforce/test-connection', { connectorInstanceId: sfSelectedOrg });
      const data = await res.json();
      setSfTestResult(data);
    } catch {
      setSfTestResult({ ok: false, error: 'Request failed' });
    } finally {
      setTestingSfConn(false);
    }
  };

  const handleSaveSfConfig = async () => {
    if (!sfConfigConnId || !sfSelectedOrg) return;
    setSavingSfConfig(true);
    const objects = sfObjects.split(',').map((s) => s.trim()).filter(Boolean);
    const config = { connectorInstanceId: sfSelectedOrg, objects };
    try {
      const res = await api.put(`/v1/sense/projects/${id}/connectors/${sfConfigConnId}/config`, { config });
      if (res.ok) {
        setShowSfConfig(false);
        setConnectors((prev) =>
          prev.map((c) => (c.id === sfConfigConnId ? { ...c, config: JSON.stringify(config), status: 'idle' } : c))
        );
      }
    } finally {
      setSavingSfConfig(false);
    }
  };

  const openKekaConfig = (conn: any) => {
    setKekaConfigConnId(conn.id);
    setKekaTestResult(null);
    setKekaEndpoints([]);
    const cfg = typeof conn.config === 'string' ? JSON.parse(conn.config || '{}') : (conn.config ?? {});
    setKekaSelectedObjects(cfg.objects ?? ['employees', 'departments', 'locations', 'job_titles']);
    setShowKekaConfig(true);
  };

  const handleTestKeka = async () => {
    if (!kekaConfigConnId) return;
    setTestingKeka(true);
    setKekaTestResult(null);
    try {
      const conn = connectors.find((c) => c.id === kekaConfigConnId);
      const cfg = typeof conn?.config === 'string' ? JSON.parse(conn.config || '{}') : (conn?.config ?? {});
      const res = await api.post('/v1/sense/keka/test-connection', {
        base_url: cfg.base_url,
        client_id: cfg.client_id,
        client_secret: cfg.client_secret,
        api_key: cfg.api_key,
      });
      const data = await res.json();
      setKekaTestResult(data);
    } catch {
      setKekaTestResult({ ok: false, error: 'Request failed' });
    } finally {
      setTestingKeka(false);
    }
  };

  const handleDiscoverKeka = async () => {
    if (!kekaConfigConnId) return;
    setDiscoveringKeka(true);
    try {
      const conn = connectors.find((c) => c.id === kekaConfigConnId);
      const cfg = typeof conn?.config === 'string' ? JSON.parse(conn.config || '{}') : (conn?.config ?? {});
      const res = await api.post('/v1/sense/keka/discover-endpoints', {
        base_url: cfg.base_url,
        client_id: cfg.client_id,
        client_secret: cfg.client_secret,
        api_key: cfg.api_key,
      });
      const data = await res.json();
      if (data.ok && data.endpoints) {
        setKekaEndpoints(data.endpoints);
        // Auto-select accessible endpoints
        const accessible = data.endpoints.filter((e: any) => e.accessible).map((e: any) => e.key);
        setKekaSelectedObjects(accessible);
      }
    } catch {
      // ignore
    } finally {
      setDiscoveringKeka(false);
    }
  };

  const handleSaveKekaConfig = async () => {
    if (!kekaConfigConnId || kekaSelectedObjects.length === 0) return;
    setSavingKekaConfig(true);
    try {
      const res = await api.patch(`/v1/sense/projects/${id}/connectors/${kekaConfigConnId}/keka-objects`, { objects: kekaSelectedObjects });
      if (res.ok) {
        setShowKekaConfig(false);
        setConnectors((prev) =>
          prev.map((c) => {
            if (c.id !== kekaConfigConnId) return c;
            const cfg = typeof c.config === 'string' ? JSON.parse(c.config || '{}') : (c.config ?? {});
            return { ...c, config: JSON.stringify({ ...cfg, objects: kekaSelectedObjects }) };
          })
        );
      }
    } finally {
      setSavingKekaConfig(false);
    }
  };

  const handleEnrichSchema = async (connId: string) => {
    setEnrichingConnId(connId);
    try {
      await api.post(`/v1/sense/projects/${id}/connectors/${connId}/enrich-schema`, {});
      // Refresh tables to pick up newly generated descriptions
      const res = await api.get(`/v1/sense/projects/${id}/tables`);
      if (res.ok) {
        const data = await res.json();
        setTables(data.tables ?? []);
      }
    } finally {
      setEnrichingConnId(null);
    }
  };

  const handleIndexNow = async () => {
    setIndexingNow(true);
    try {
      await api.post(`/v1/sense/projects/${id}/index`, {});
      // Poll status every 2 s until pending reaches 0 (max 60 attempts = 2 min)
      for (let attempt = 0; attempt < 60; attempt++) {
        await new Promise((r) => setTimeout(r, 2000));
        const res = await api.get(`/v1/sense/projects/${id}/index/status`);
        if (res.ok) {
          const data = await res.json();
          setIndexStatus(data);
          if (data.pending === 0) break;
        }
      }
    } finally {
      setIndexingNow(false);
    }
  };

  const handleAddRelationship = async () => {
    if (!addRelFromTableId || !addRelFromColId || !addRelToTableId || !addRelToColId) return;
    setAddingRel(true);
    try {
      const res = await api.post(`/v1/sense/projects/${id}/relationships`, {
        from_table_id: addRelFromTableId,
        from_column_id: addRelFromColId,
        to_table_id: addRelToTableId,
        to_column_id: addRelToColId,
        confidence: 1.0,
      });
      if (res.ok) {
        const data = await res.json();
        setRelationships((prev) => [...prev, data.relationship]);
        // Refresh tables so FK badge updates in Data tab
        const tablesRes = await api.get(`/v1/sense/projects/${id}/tables`);
        if (tablesRes.ok) { const td = await tablesRes.json(); setTables(td.tables ?? []); }
        setShowAddRel(false);
        setAddRelFromTableId(''); setAddRelFromColId('');
        setAddRelToTableId(''); setAddRelToColId('');
      }
    } finally {
      setAddingRel(false);
    }
  };

  const handleDeleteRelationship = async (relId: string) => {
    await api.delete(`/v1/sense/projects/${id}/relationships/${relId}`);
    setRelationships((prev) => prev.filter((r: any) => r.id !== relId));
    // Refresh tables to clear FK badge if no more relationships on that column
    const tablesRes = await api.get(`/v1/sense/projects/${id}/tables`);
    if (tablesRes.ok) { const td = await tablesRes.json(); setTables(td.tables ?? []); }
  };

  const handleAddDashboard = async () => {
    if (!newDashName.trim()) return;
    setAddingDash(true);
    try {
      const res = await api.post(`/v1/sense/projects/${id}/dashboards`, {
        name: newDashName.trim(),
        description: newDashDesc.trim() || null,
        is_default: dashboards.length === 0,
      });
      if (res.ok) {
        const data = await res.json();
        setDashboards((prev) => [data.dashboard, ...prev]);
        setShowAddDash(false);
        setNewDashName('');
        setNewDashDesc('');
      }
    } finally {
      setAddingDash(false);
    }
  };

  const handleEnableAskAgent = async () => {
    setEnablingAgent(true);
    try {
      const res = await api.post(`/v1/sense/projects/${id}/enable-ask-agent`, {});
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Agent setup failed — check that Qdrant and AI service are running');
        return;
      }
      setAgentSettings(s => ({
        ...s,
        ask_button_enabled: true,
        orbit_agent_id: data.agent_id || '',
        ask_button_label: data.ask_button_label || s.ask_button_label,
        orbit_api_key: data.api_key || '',
        orbit_api_key_id: data.key_id || '',
      }));
      toast.success(`Agent ready! Indexed ${data.indexed ?? 0} records.`);
    } catch (e) {
      toast.error('Agent setup failed — check that Qdrant and AI service are running');
    } finally { setEnablingAgent(false); }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await api.patch(`/v1/sense/projects/${id}`, {
        name: editName.trim() || project?.name,
        description: editDesc.trim() || null,
      });
      if (res.ok) {
        const data = await res.json();
        setProject(data.project);
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleGlobalSearch = async (q: string) => {
    setGlobalSearch(q);
    if (!q.trim()) { setSearchResults([]); return; }
    if (!api.isReady) return;
    try {
      const res = await api.get(`/v1/sense/projects/${id}/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data.results ?? []);
      }
    } catch {}
  };

  const handleRefreshSyncLog = async () => {
    setRefreshingSyncLog(true);
    try {
      const connParam = syncLogFilter !== 'all' ? `&connector_id=${syncLogFilter}` : '';
      const res = await api.get(`/v1/sense/projects/${id}/sync-log?limit=20${connParam}`);
      if (res.ok) { const data = await res.json(); setSyncLog(data.logs ?? []); }
    } finally {
      setRefreshingSyncLog(false);
    }
  };

  const handleGenerateDashboard = async (connectorId?: string) => {
    setGeneratingDash(true);
    setGenerateResult(null);
    try {
      const body = connectorId ? { connector_id: connectorId } : {};
      const res = await api.post(`/v1/sense/projects/${id}/dashboards/generate`, body);
      if (res.ok) {
        const data = await res.json();
        // Refresh dashboards list + project stats
        await Promise.all([fetchDashboards(), fetchData()]);
        setGenerateResult({
          dashboardId: data.dashboardId,
          componentCount: data.componentCount ?? 0,
          name: data.dashboard?.name ?? 'Dashboard',
        });
        setTab('dashboards');
      } else {
        const err = await res.json().catch(() => ({ error: 'Generation failed' }));
        alert(`Dashboard generation failed: ${err.error}`);
      }
    } finally {
      setGeneratingDash(false);
    }
  };

  const handleDeleteProject = async () => {
    if (confirmDelete !== project?.name) return;
    setDeletingProject(true);
    try {
      await api.delete(`/v1/sense/projects/${id}`);
      router.push('/sense');
    } finally {
      setDeletingProject(false);
    }
  };

  // Auto-refresh agent index status when switching to Settings tab
  useEffect(() => {
    if (tab !== 'settings' || !api.isReady || !agentSettings.orbit_agent_id) return;
    api.get(`/v1/sense/projects/${id}/agent-index-status`).then(async r => {
      if (r.ok) { const d = await r.json(); setAgentIndexStatus({ total: d.total, indexed: d.indexed, pending: d.pending }); }
    }).catch(() => {});
  }, [tab, api.isReady, agentSettings.orbit_agent_id]);

  // ─── Loading skeleton ────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="p-6 space-y-4 max-w-6xl mx-auto animate-pulse">
        <div className="h-6 w-48 bg-muted rounded" />
        <div className="h-8 w-64 bg-muted rounded" />
        <div className="grid grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-20 bg-muted rounded-lg" />)}
        </div>
      </div>
    );
  }

  if (!project) return null;

  const currentTable = tables.find((t) => t.id === selectedTable);
  const totalRecords = stats?.records ?? 0;
  const nextSyncAt = connectors
    .map((c) => c.next_sync_at)
    .filter((v): v is string => !!v)
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())[0] ?? null;
  const lastSyncedAt = connectors
    .map((c) => c.last_synced_at)
    .filter((v): v is string => !!v)
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] ?? null;

  // ─── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Top bar */}
      <div className="border-b bg-card px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
          <Link href="/sense" className="hover:text-foreground flex items-center gap-1">
            <ArrowLeft className="h-3.5 w-3.5" />
            Sense
          </Link>
          <span>/</span>
          <span className="text-foreground font-medium">{project.name}</span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{project.icon}</span>
            <div>
              <h1 className="text-xl font-bold">{project.name}</h1>
              {project.description && (
                <p className="text-sm text-muted-foreground">{project.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
          </div>
        </div>
      </div>

      {/* Status bar (Pulse-style, always visible across tabs) */}
      <div className="px-4 sm:px-6 lg:px-8 pt-4">
        <div className="flex items-center gap-0 rounded-lg border bg-card overflow-hidden divide-x divide-border">
          <div className="flex items-center gap-2.5 px-4 py-3 min-w-0">
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${stats && stats.connectors > 0 ? 'bg-emerald-500' : 'bg-muted-foreground'}`} />
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Connectors</p>
              <p className="text-sm font-bold">{stats?.connectors ?? 0} <span className="text-xs font-normal text-muted-foreground">connected</span></p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-3 min-w-0">
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${stats && stats.tables > 0 ? 'bg-emerald-500' : 'bg-muted-foreground'}`} />
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Tables</p>
              <p className="text-sm font-bold tabular-nums">{stats?.tables ?? 0}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-3 min-w-0">
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${totalRecords > 0 ? 'bg-emerald-500' : 'bg-muted-foreground'}`} />
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Records</p>
              <p className="text-sm font-bold tabular-nums">{totalRecords.toLocaleString()}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-3 min-w-0">
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${stats && stats.dashboards > 0 ? 'bg-emerald-500' : 'bg-muted-foreground'}`} />
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Dashboards</p>
              <p className="text-sm font-bold tabular-nums">{stats?.dashboards ?? 0}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-3 min-w-0 flex-1">
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${lastSyncedAt ? 'bg-emerald-500' : 'bg-muted-foreground'}`} />
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Last Sync</p>
              <p className="text-sm font-semibold truncate">
                {lastSyncedAt
                  ? `${new Date(lastSyncedAt).toLocaleDateString()} ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : 'Never'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-3 min-w-0">
            <div className="w-2 h-2 rounded-full flex-shrink-0 bg-blue-500" />
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Next Sync</p>
              <p className="text-sm font-semibold truncate text-blue-400">
                {nextSyncAt
                  ? `${new Date(nextSyncAt).toLocaleDateString()} ${new Date(nextSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : 'Not scheduled'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b bg-background px-4 sm:px-6 lg:px-8">
        <nav className="flex flex-wrap gap-1">
          {(['overview', 'data', 'dashboards', 'settings'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 sm:px-4 py-2.5 text-sm font-medium border-b-2 transition-colors capitalize whitespace-nowrap ${
                tab === t
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {t === 'overview' && <Layers className="h-3.5 w-3.5 inline mr-1.5 -mt-0.5" />}
              {t === 'data' && <Table2 className="h-3.5 w-3.5 inline mr-1.5 -mt-0.5" />}
              {t === 'dashboards' && <BarChart3 className="h-3.5 w-3.5 inline mr-1.5 -mt-0.5" />}
              {t === 'settings' && <Settings className="h-3.5 w-3.5 inline mr-1.5 -mt-0.5" />}
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8">

        {/* ── Overview Tab ── */}
        {tab === 'overview' && (
          <div className="space-y-6 w-full">
            {/* Connectors overview */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <h2 className="font-semibold">Data Connectors</h2>
                  {queueStatus && (
                    <span
                      title={queueStatus.redisConnected ? `BullMQ ready — ${queueStatus.queueDepth} jobs in queue` : 'Redis offline — syncs run directly'}
                      className={`inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full border ${
                        queueStatus.redisConnected
                          ? 'border-emerald-400 text-emerald-600 dark:text-emerald-400'
                          : 'border-amber-400 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${queueStatus.redisConnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                      {queueStatus.redisConnected ? `Queue${queueStatus.queueDepth > 0 ? ` (${queueStatus.queueDepth})` : ''}` : 'Direct'}
                    </span>
                  )}
                </div>
                <Button size="sm" onClick={() => openAddConnector()}>
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Connector
                </Button>
              </div>
              {connectors.length === 0 ? (
                <div className="rounded-lg border-2 border-dashed p-8 text-center text-muted-foreground">
                  <Database className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm font-medium">No connectors yet</p>
                  <p className="text-xs mt-1">Add a data source to start extracting and analyzing data</p>
                  <Button size="sm" className="mt-4" onClick={() => openAddConnector()}>
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Add Connector
                  </Button>
                </div>
              ) : (
                <>
                {/* Hidden file input for CSV upload */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.tsv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file && csvConnectorId) handleCsvUpload(file, csvConnectorId);
                  }}
                />
                <div className="space-y-3">
                  {connectors.map((conn) => {
                    const isSyncing = syncingConnId === conn.id || conn.status === 'syncing';
                    const isUploading = uploadingConnId === conn.id;
                    return (
                    <div key={conn.id} className="rounded-lg border bg-card p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                            {connectorIcon(conn.connector_type)}
                          </div>
                          <div>
                            <p className="font-medium text-sm">{conn.name}</p>
                            <p className="text-xs text-muted-foreground capitalize">{conn.connector_type.replace('_', ' ')}</p>
                            {conn.next_sync_at && conn.sync_frequency !== 'manual' && (
                              <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                Next: {new Date(conn.next_sync_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                          {conn.last_synced_at ? (
                            <span className="flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3 text-green-500" />
                              {new Date(conn.last_synced_at).toLocaleDateString()}
                            </span>
                          ) : (
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              Never synced
                            </span>
                          )}
                          {conn.error_message && (
                            <span className="flex items-center gap-1 text-destructive" title={conn.error_message}>
                              <AlertCircle className="h-3 w-3" />
                              Error
                            </span>
                          )}
                          <select
                            value={conn.sync_frequency}
                            onChange={(e) => handleFrequencyChange(conn.id, e.target.value)}
                            className="text-xs border rounded px-1.5 py-0.5 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring cursor-pointer"
                            title="Sync frequency"
                          >
                            {SYNC_FREQUENCIES.map((f) => (
                              <option key={f.id} value={f.id}>{f.label}</option>
                            ))}
                          </select>
                          <span>{(conn.record_count ?? 0).toLocaleString()} records</span>
                          {/* Configure button for REST API */}
                          {conn.connector_type === 'rest_api' && (
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openRestConfig(conn)}>
                              <Settings className="h-3 w-3 mr-1" />Configure
                            </Button>
                          )}
                          {/* Configure button for Salesforce */}
                          {conn.connector_type === 'salesforce' && (
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openSfConfig(conn)}>
                              <Settings className="h-3 w-3 mr-1" />Configure
                            </Button>
                          )}
                          {/* Configure button for Keka */}
                          {conn.connector_type === 'keka' && (
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openKekaConfig(conn)}>
                              <Settings className="h-3 w-3 mr-1" />Configure
                            </Button>
                          )}
                          {/* Sync / Upload button */}
                          {conn.connector_type === 'csv' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              disabled={isUploading}
                              onClick={() => {
                                setCsvConnectorId(conn.id);
                                fileInputRef.current?.click();
                              }}
                            >
                              {isUploading ? (
                                <RefreshCw className="h-3 w-3 animate-spin mr-1" />
                              ) : (
                                <Upload className="h-3 w-3 mr-1" />
                              )}
                              {isUploading ? 'Uploading…' : 'Upload CSV'}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              disabled={isSyncing}
                              onClick={() => handleSyncConnector(conn.id)}
                            >
                              {isSyncing ? (
                                <RefreshCw className="h-3 w-3 animate-spin mr-1" />
                              ) : (
                                <Play className="h-3 w-3 mr-1" />
                              )}
                              {isSyncing
                                ? (conn.status === 'syncing' ? 'Running…' : 'Queued…')
                                : (queueStatus?.redisConnected ? 'Queue Sync' : 'Sync Now')
                              }
                            </Button>
                          )}
                          <button
                            onClick={() => handleDeleteConnector(conn.id)}
                            className="text-muted-foreground hover:text-destructive transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      {/* Error detail */}
                      {conn.error_message && (
                        <p className="mt-2 text-xs text-destructive bg-destructive/5 rounded px-2 py-1">
                          {conn.error_message}
                        </p>
                      )}
                    </div>
                    );
                  })}
                </div>
                </>
              )}
            </div>

            {/* Relationships card */}
            {(relationships.length > 0 || (stats?.tables ?? 0) > 1) && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-semibold flex items-center gap-2">
                    <GitMerge className="h-4 w-4 text-violet-500" />
                    Detected Relationships
                    <Badge variant="outline" className="text-xs">{relationships.length}</Badge>
                  </h2>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs h-7"
                      onClick={() => setShowAddRel(true)}
                    >
                      <Plus className="h-3 w-3 mr-1" />
                      Add
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs h-7"
                      disabled={detectingRel}
                      onClick={async () => {
                        setDetectingRel(true);
                        try {
                          const res = await api.post(`/v1/sense/projects/${id}/detect-relationships`, {});
                          if (res.ok) {
                            const data = await res.json();
                            if (Array.isArray(data.relationships)) setRelationships(data.relationships);
                            const tablesRes = await api.get(`/v1/sense/projects/${id}/tables`);
                            if (tablesRes.ok) { const td = await tablesRes.json(); setTables(td.tables ?? []); }
                          }
                        } finally {
                          setDetectingRel(false);
                        }
                      }}
                    >
                      <RefreshCw className={`h-3 w-3 mr-1 ${detectingRel ? 'animate-spin' : ''}`} />
                      {detectingRel ? 'Detecting…' : 'Re-detect'}
                    </Button>
                  </div>
                </div>
                {relationships.length === 0 ? (
                  <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
                    No relationships detected yet. Click <strong>Re-detect</strong> or <strong>Add</strong> one manually.
                  </div>
                ) : (
                  <div className="rounded-lg border bg-card divide-y">
                    {relationships.slice(0, 10).map((rel: any) => (
                      <div key={rel.id} className="flex items-center gap-2 px-4 py-2.5 text-sm group">
                        <span className="font-medium text-foreground">{rel.from_table_name}</span>
                        <span className="text-muted-foreground font-mono text-xs">.{rel.from_column_name}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="font-medium text-foreground">{rel.to_table_name}</span>
                        <span className="text-muted-foreground font-mono text-xs">.{rel.to_column_name}</span>
                        <Badge
                          variant="outline"
                          className={`text-xs ml-auto shrink-0 ${rel.confidence >= 0.9 ? 'border-emerald-400 text-emerald-600' : 'border-amber-400 text-amber-600'}`}
                        >
                          {Math.round(rel.confidence * 100)}% · {rel.source}
                        </Badge>
                        <button
                          className="opacity-0 group-hover:opacity-100 ml-1 text-muted-foreground hover:text-destructive transition-opacity"
                          title="Delete relationship"
                          onClick={() => handleDeleteRelationship(rel.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    {relationships.length > 10 && (
                      <div className="px-4 py-2 text-xs text-muted-foreground">+{relationships.length - 10} more relationships</div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Vector index status */}
            {indexStatus && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-semibold flex items-center gap-2">
                    <Zap className="h-4 w-4 text-amber-500" />
                    Vector Index
                    {indexingNow && (
                      <span className="text-xs font-normal text-amber-500 animate-pulse">indexing…</span>
                    )}
                  </h2>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs h-7"
                    disabled={indexingNow}
                    onClick={handleIndexNow}
                  >
                    <RefreshCw className={`h-3 w-3 mr-1 ${indexingNow ? 'animate-spin' : ''}`} />
                    {indexingNow ? 'Indexing…' : 'Index Now'}
                  </Button>
                </div>
                <div className="rounded-lg border bg-card p-4 space-y-2">
                  {indexStatus.total === 0 ? (
                    <p className="text-sm text-muted-foreground">No records to index yet. Sync a connector first, then click Index Now.</p>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Indexed</span>
                        <span className="font-medium">
                          {indexStatus.indexed.toLocaleString()} / {indexStatus.total.toLocaleString()}
                          {indexStatus.total > 0 && (
                            <span className="ml-2 text-muted-foreground text-xs">
                              ({Math.round((indexStatus.indexed / indexStatus.total) * 100)}%)
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-1.5 rounded-full transition-all duration-500 ${indexingNow ? 'bg-amber-500' : 'bg-primary'}`}
                          style={{ width: `${Math.round((indexStatus.indexed / indexStatus.total) * 100)}%` }}
                        />
                      </div>
                      {indexStatus.pending > 0 && !indexingNow && (
                        <p className="text-xs text-amber-600 dark:text-amber-400">
                          ⚠ {indexStatus.pending.toLocaleString()} records pending — click Index Now to embed them
                        </p>
                      )}
                      {indexStatus.pending > 0 && indexingNow && (
                        <p className="text-xs text-muted-foreground animate-pulse">
                          Embedding {indexStatus.pending.toLocaleString()} records into Qdrant…
                        </p>
                      )}
                      {indexStatus.pending === 0 && indexStatus.total > 0 && (
                        <p className="text-xs text-emerald-600 dark:text-emerald-400">✓ All records indexed</p>
                      )}
                      {indexStatus.collectionName && (
                        <p className="text-xs text-muted-foreground font-mono">
                          Collection: {indexStatus.collectionName}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Quick actions */}
            {connectors.length > 0 && (
              <div>
                <h2 className="font-semibold mb-3">Quick Actions</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <button
                    onClick={() => setTab('data')}
                    className="rounded-lg border bg-card p-4 text-left hover:border-primary/50 transition-all group"
                  >
                    <Table2 className="h-5 w-5 text-primary mb-2" />
                    <p className="text-sm font-medium">Explore Data</p>
                    <p className="text-xs text-muted-foreground">Browse tables and records</p>
                  </button>
                  <button
                    onClick={() => setTab('dashboards')}
                    className="rounded-lg border bg-card p-4 text-left hover:border-primary/50 transition-all group"
                  >
                    <BarChart3 className="h-5 w-5 text-primary mb-2" />
                    <p className="text-sm font-medium">View Dashboards</p>
                    <p className="text-xs text-muted-foreground">{stats?.dashboards ?? 0} dashboard{stats?.dashboards !== 1 ? 's' : ''} created</p>
                  </button>
                  <button
                    onClick={() => setChatOpen(true)}
                    className="rounded-lg border bg-card p-4 text-left hover:border-primary/50 transition-all group"
                  >
                    <Sparkles className="h-5 w-5 text-violet-500 mb-2" />
                    <p className="text-sm font-medium">Ask Your Data</p>
                    <p className="text-xs text-muted-foreground">AI chat over your records</p>
                  </button>
                  <button
                    onClick={() => openAddConnector()}
                    className="rounded-lg border bg-card p-4 text-left hover:border-primary/50 transition-all group"
                  >
                    <Plus className="h-5 w-5 text-primary mb-2" />
                    <p className="text-sm font-medium">Add Data Source</p>
                    <p className="text-xs text-muted-foreground">Connect another data source</p>
                  </button>
                </div>
              </div>
            )}

            {/* Sync History Timeline */}
            {(syncLog.length > 0 || connectors.length > 0) && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-semibold flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Sync History
                    {syncLog.length > 0 && (
                      <Badge variant="outline" className="text-xs">{syncLog.length}</Badge>
                    )}
                  </h2>
                  <div className="flex items-center gap-2">
                    {/* Per-connector filter */}
                    {connectors.length > 1 && (
                      <select
                        value={syncLogFilter}
                        onChange={(e) => { setSyncLogFilter(e.target.value); setSyncLogShowAll(false); }}
                        className="text-xs border rounded px-1.5 py-0.5 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                      >
                        <option value="all">All connectors</option>
                        {connectors.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    )}
                    <button
                      onClick={handleRefreshSyncLog}
                      disabled={refreshingSyncLog}
                      title="Refresh sync history"
                      className="text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${refreshingSyncLog ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>
                {syncLog.length === 0 ? (
                  <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
                    No syncs yet. Click <strong>Queue Sync</strong> on a connector to start.
                  </div>
                ) : (
                  <>
                  <div className="rounded-lg border bg-card divide-y">
                    {(syncLogShowAll
                      ? syncLog.filter((e: any) => syncLogFilter === 'all' || e.connector_id === syncLogFilter)
                      : syncLog.filter((e: any) => syncLogFilter === 'all' || e.connector_id === syncLogFilter).slice(0, 5)
                    ).map((entry: any) => (
                      <div key={entry.id}>
                        <div
                          className="flex items-center gap-3 px-4 py-2.5 text-sm cursor-pointer hover:bg-muted/30"
                          onClick={() => setSyncLogExpanded(syncLogExpanded === entry.id ? null : entry.id)}
                        >
                          {/* Status icon */}
                          {entry.status === 'success' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          ) : entry.status === 'running' ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin text-blue-500 shrink-0" />
                          ) : entry.status === 'pending' ? (
                            <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          ) : (
                            <AlertCircle className="h-3.5 w-3.5 text-destructive shrink-0" />
                          )}
                          {/* Timestamp */}
                          <span className="text-xs text-muted-foreground w-28 shrink-0">
                            {new Date(entry.started_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {/* Connector name */}
                          <span className="font-medium truncate flex-1">{entry.connector_name}</span>
                          {/* Right: records + duration */}
                          <span className="text-xs text-muted-foreground shrink-0 flex items-center gap-2">
                            {entry.status === 'success' && (
                              <>
                                <span className="text-emerald-600 dark:text-emerald-400">+{(entry.records_added ?? 0).toLocaleString()}</span>
                                {entry.duration_secs != null && (
                                  <span className="text-muted-foreground">{entry.duration_secs}s</span>
                                )}
                              </>
                            )}
                            {entry.status === 'running' && <span className="animate-pulse">Running…</span>}
                            {entry.status === 'pending' && <span className="text-amber-500">Queued</span>}
                            {entry.status === 'error' && (
                              <span className="text-destructive">Failed {entry.duration_secs != null ? `(${entry.duration_secs}s)` : ''}</span>
                            )}
                          </span>
                          {/* Expand chevron for errors */}
                          {entry.status === 'error' && entry.error_message && (
                            <span className="text-xs text-muted-foreground ml-1">{syncLogExpanded === entry.id ? '▲' : '▼'}</span>
                          )}
                        </div>
                        {/* Expanded error detail */}
                        {syncLogExpanded === entry.id && entry.error_message && (
                          <div className="px-4 pb-3 pt-0">
                            <p className="text-xs text-destructive bg-destructive/5 rounded px-3 py-2 font-mono break-all">
                              {entry.error_message}
                            </p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  {/* Show more / less */}
                  {syncLog.filter((e: any) => syncLogFilter === 'all' || e.connector_id === syncLogFilter).length > 5 && (
                    <button
                      onClick={() => setSyncLogShowAll((v) => !v)}
                      className="mt-2 text-xs text-muted-foreground hover:text-foreground transition-colors w-full text-center py-1"
                    >
                      {syncLogShowAll
                        ? '▲ Show fewer'
                        : `▼ Show ${syncLog.filter((e: any) => syncLogFilter === 'all' || e.connector_id === syncLogFilter).length - 5} more`
                      }
                    </button>
                  )}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Data Tab ── */}
        {tab === 'data' && (
          <div className="space-y-4 w-full">
            {tables.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <Table2 className="h-10 w-10 text-muted-foreground mb-3 opacity-50" />
                <p className="font-medium">No tables discovered yet</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Add a connector and run a sync to discover and extract data tables.
                </p>
                <Button className="mt-4" onClick={() => setTab('overview')}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add Connector
                </Button>
              </div>
            ) : (
              <>
              {/* View mode + search toolbar */}
              <div className="flex items-center gap-3">
                <div className="flex gap-1">
                  <Button size="sm" variant={dataViewMode === 'list' ? 'default' : 'outline'} onClick={() => setDataViewMode('list')}>
                    <List className="h-3.5 w-3.5 mr-1" />Tables
                  </Button>
                  <Button size="sm" variant={dataViewMode === 'er' ? 'default' : 'outline'} onClick={() => setDataViewMode('er')}>
                    <GitMerge className="h-3.5 w-3.5 mr-1" />ER Diagram
                  </Button>
                </div>
                {dataViewMode === 'list' && (
                  <div className="relative flex-1 max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      placeholder="Search across all tables…"
                      value={globalSearch}
                      onChange={(e) => handleGlobalSearch(e.target.value)}
                      className="pl-8 pr-4 py-1.5 w-full rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                )}
              </div>

              {/* Search results */}
              {dataViewMode === 'list' && searchResults.length > 0 && (
                <div className="rounded-xl border bg-card shadow-sm p-3 space-y-3">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Search Results</p>
                  {searchResults.map((group: any) => (
                    <div key={group.tableName}>
                      <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">{group.tableName}</p>
                      {group.records.map((r: any, i: number) => (
                        <div
                          key={i}
                          className="text-sm py-1.5 px-2 hover:bg-muted/50 rounded-md cursor-pointer"
                          onClick={() => { if (r._record_id) setSelectedRecordId(r._record_id); }}
                        >
                          {Object.entries(r).filter(([k]) => !k.startsWith('_')).slice(0, 3).map(([, v]) => formatCellValue(v)).filter(Boolean).join(' · ')}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* ER Diagram view */}
              {dataViewMode === 'er' && (
                <ERDiagram tables={erNodes} relationships={erEdges} />
              )}

              {/* List view */}
              {dataViewMode === 'list' && (
              <div className="flex gap-4 h-[calc(100vh-280px)]">
                {/* Table sidebar */}
                <div className="w-56 shrink-0 space-y-1 overflow-y-auto">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide px-2 mb-2">
                    Tables ({tables.length})
                  </p>
                  {tables.map((table) => (
                    <button
                      key={table.id}
                      onClick={() => { setSelectedTable(table.id); setSchemaSearch(''); setRecordSearch(''); }}
                      className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                        selectedTable === table.id
                          ? 'bg-primary text-primary-foreground'
                          : 'hover:bg-muted text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <div className="font-medium truncate">{table.display_name || table.name}</div>
                      <div className={`text-xs ${selectedTable === table.id ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                        {table.record_count.toLocaleString()} records · {table.columns.length} cols
                      </div>
                    </button>
                  ))}
                </div>

                {/* Table detail */}
                <div className="flex-1 overflow-hidden flex flex-col rounded-lg border bg-card">
                  {currentTable && (() => {
                    const schemaQ = schemaSearch.toLowerCase();
                    const filteredCols = schemaQ
                      ? currentTable.columns.filter((c) =>
                          (c.display_name || c.name).toLowerCase().includes(schemaQ) ||
                          c.data_type?.toLowerCase().includes(schemaQ) ||
                          c.description?.toLowerCase().includes(schemaQ)
                        )
                      : currentTable.columns;

                    const recordKeys = records.length
                      ? Object.keys(JSON.parse(records[0]?.data || '{}'))
                      : [];
                    const recordQ = recordSearch.toLowerCase();
                    const filteredRecords = recordQ
                      ? records.filter((rec) => {
                          try {
                            return Object.values(JSON.parse(rec.data || '{}')).some(
                              (v: any) => v != null && (typeof v === 'object' ? JSON.stringify(v) : String(v)).toLowerCase().includes(recordQ)
                            );
                          } catch { return false; }
                        })
                      : records;

                    return (
                    <>
                      {/* ── Header: table name + tabs + search + AI describe ── */}
                      <div className="px-3 py-1.5 border-b bg-muted/20 flex items-center gap-2 shrink-0">
                        <h3 className="font-semibold text-sm shrink-0">{currentTable.display_name || currentTable.name}</h3>
                        <Badge variant="outline" className="text-[10px] py-0 font-normal shrink-0">{currentTable.columns.length} cols</Badge>
                        <Badge variant="outline" className="text-[10px] py-0 font-normal shrink-0">{currentTable.record_count ?? 0} rows</Badge>

                        {/* Tab switcher */}
                        <div className="ml-4 flex items-center rounded-md border border-border/50 overflow-hidden shrink-0">
                          <button
                            onClick={() => setDetailTab('records')}
                            className={`px-3 py-0.5 text-[11px] font-medium transition-colors ${
                              detailTab === 'records' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
                            }`}
                          >
                            Records
                          </button>
                          <button
                            onClick={() => setDetailTab('schema')}
                            className={`px-3 py-0.5 text-[11px] font-medium border-l border-border/50 transition-colors ${
                              detailTab === 'schema' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
                            }`}
                          >
                            Schema
                          </button>
                        </div>

                        <div className="flex-1" />

                        {/* Search — contextual */}
                        <div className="relative max-w-[220px]">
                          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                          <input
                            type="text"
                            placeholder={detailTab === 'records' ? 'Search records...' : 'Filter columns...'}
                            value={detailTab === 'records' ? recordSearch : schemaSearch}
                            onChange={(e) => detailTab === 'records' ? setRecordSearch(e.target.value) : setSchemaSearch(e.target.value)}
                            className="w-full h-6 pl-7 pr-2 text-[11px] rounded border border-border/50 bg-background/50 focus:outline-none focus:ring-1 focus:ring-primary/30"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {detailTab === 'records'
                            ? (recordQ ? `${filteredRecords.length} found` : `${records.length} rows`)
                            : `${filteredCols.length} of ${currentTable.columns.length}`
                          }
                        </span>

                        {detailTab === 'schema' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-xs shrink-0"
                            disabled={enrichingConnId === currentTable.connector_id}
                            onClick={() => handleEnrichSchema(currentTable.connector_id)}
                          >
                            {enrichingConnId === currentTable.connector_id ? (
                              <><RefreshCw className="h-3 w-3 animate-spin mr-1" />Enriching…</>
                            ) : (
                              <><Sparkles className="h-3 w-3 mr-1" />AI Describe</>
                            )}
                          </Button>
                        )}
                      </div>

                      {/* ── Tab content — full remaining height ── */}
                      <div className="flex-1 overflow-auto min-h-0">
                        {detailTab === 'records' ? (
                          /* ── Records tab ── */
                          recordsLoading ? (
                            <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
                              <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                              Loading records...
                            </div>
                          ) : records.length === 0 ? (
                            <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
                              No records synced yet
                            </div>
                          ) : (
                            <table className="text-[11px] min-w-max">
                              <thead className="bg-muted/30 sticky top-0 z-10">
                                <tr>
                                  <th className="text-center px-2 py-1.5 font-medium text-muted-foreground w-[36px] border-r border-border/30">#</th>
                                  {recordKeys.map((key) => (
                                    <th key={key} className="text-left px-3 py-1.5 font-medium text-muted-foreground whitespace-nowrap border-r border-border/20 last:border-r-0">
                                      {key}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {filteredRecords.map((rec, idx) => {
                                  const data = (() => { try { return JSON.parse(rec.data || '{}'); } catch { return {}; } })();
                                  return (
                                    <tr
                                      key={rec.id}
                                      className="border-t border-border/15 hover:bg-primary/5 cursor-pointer transition-colors"
                                      onClick={() => setSelectedRecordId(rec.id)}
                                    >
                                      <td className="text-center px-2 py-1.5 text-muted-foreground/50 font-mono border-r border-border/20">{idx + 1}</td>
                                      {recordKeys.map((key) => {
                                        const val = data[key];
                                        const renderVal = () => {
                                          if (val == null) return <span className="text-muted-foreground/60 italic">{formatCellValue(val)}</span>;
                                          if (typeof val === 'boolean') return <span className={val ? 'text-green-500' : 'text-muted-foreground'}>{String(val)}</span>;
                                          if (typeof val === 'object') {
                                            const json = JSON.stringify(val);
                                            const display = formatCellValue(val);
                                            const color = Array.isArray(val) ? 'text-violet-400' : 'text-blue-400';
                                            return <span className={color} title={json.slice(0, 500)}>{display}</span>;
                                          }
                                          return <span className="text-foreground/80">{String(val)}</span>;
                                        };
                                        return (
                                          <td key={key} className="px-3 py-1.5 max-w-[220px] truncate whitespace-nowrap border-r border-border/10 last:border-r-0">
                                            {renderVal()}
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          )
                        ) : (
                          /* ── Schema tab ── */
                          <table className="w-full text-[11px]">
                            <thead className="sticky top-0 z-10 bg-muted/40">
                              <tr>
                                <th className="text-center pl-3 pr-1 py-1.5 font-medium text-muted-foreground w-[36px]">#</th>
                                <th className="text-left px-3 py-1.5 font-medium text-muted-foreground">Column</th>
                                <th className="text-left px-3 py-1.5 font-medium text-muted-foreground w-[80px]">Type</th>
                                <th className="text-left px-3 py-1.5 font-medium text-muted-foreground">Description</th>
                                <th className="text-left px-3 py-1.5 font-medium text-muted-foreground w-[120px]">Flags</th>
                                <th className="text-right pr-3 pl-2 py-1.5 font-medium text-muted-foreground w-[50px]">Fill</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredCols.map((col, idx) => {
                                const rel = relationships.find((r: any) => r.from_column_name === col.name && r.from_table_name === currentTable?.name);
                                return (
                                  <tr key={col.id} className="border-t border-border/15 hover:bg-muted/20">
                                    <td className="text-center pl-3 pr-1 py-1.5 text-muted-foreground/50 font-mono">{idx + 1}</td>
                                    <td className="px-3 py-1.5 font-mono font-medium">{col.display_name || col.name}</td>
                                    <td className="px-3 py-1.5 text-muted-foreground">{col.data_type}</td>
                                    <td className="px-3 py-1.5 text-muted-foreground truncate max-w-[250px]" title={col.description || ''}>{col.description || '—'}</td>
                                    <td className="px-3 py-1.5">
                                      <div className="flex items-center gap-1">
                                        {col.is_primary_key ? <Badge variant="outline" className="text-[9px] py-0 px-1 border-yellow-500/60 text-yellow-500">PK</Badge> : null}
                                        {col.is_foreign_key ? (
                                          <Badge variant="outline" className="text-[9px] py-0 px-1 border-blue-400/60 text-blue-400">
                                            FK{rel ? ` → ${rel.to_table_name}` : ''}
                                          </Badge>
                                        ) : null}
                                      </div>
                                    </td>
                                    <td className="pr-3 pl-2 py-1.5 text-right">
                                      <span className={`font-medium ${col.completeness_pct < 50 ? 'text-destructive' : col.completeness_pct < 80 ? 'text-yellow-500' : 'text-green-500'}`}>
                                        {col.completeness_pct.toFixed(0)}%
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </>
                    );
                  })()}
                </div>
              </div>
              )} {/* end list view conditional */}
              </> /* end tables.length > 0 */
            )}
          </div>
        )}

        {/* ── Dashboards Tab ── */}
        {tab === 'dashboards' && (
          <div className="space-y-4 w-full">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Dashboards</h2>
              <div className="flex gap-2">
                {connectors.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleGenerateDashboard()}
                    disabled={generatingDash}
                  >
                    {generatingDash ? (
                      <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 mr-1 text-violet-500" />
                    )}
                    {generatingDash ? 'Generating…' : 'AI Generate'}
                  </Button>
                )}
                <Button size="sm" onClick={() => setShowAddDash(true)}>
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  New Dashboard
                </Button>
              </div>
            </div>

            {/* Generation success banner */}
            {generateResult && (
              <div className="rounded-lg border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/20 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-emerald-800 dark:text-emerald-300">
                      "{generateResult.name}" generated with {generateResult.componentCount} components
                    </p>
                    <p className="text-xs text-emerald-600 dark:text-emerald-400">AI analysed your schema, relationships, and sample data to build this layout.</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link href={`/sense/projects/${id}/dashboards/${generateResult.dashboardId}`}>
                    <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700">
                      <ExternalLink className="h-3 w-3 mr-1" />Open
                    </Button>
                  </Link>
                  <button onClick={() => setGenerateResult(null)} className="text-emerald-500 hover:text-emerald-700 text-xs">✕</button>
                </div>
              </div>
            )}

            {/* Generating progress banner */}
            {generatingDash && (
              <div className="rounded-lg border border-violet-300 bg-violet-50 dark:bg-violet-950/20 px-4 py-3 flex items-center gap-3">
                <RefreshCw className="h-4 w-4 text-violet-500 animate-spin shrink-0" />
                <div>
                  <p className="text-sm font-medium text-violet-800 dark:text-violet-300">Generating AI dashboard…</p>
                  <p className="text-xs text-violet-600 dark:text-violet-400">Analysing schema, relationships, and sample data. This may take up to 30 seconds.</p>
                </div>
              </div>
            )}

            {dashboards.length === 0 ? (
              <div className="rounded-lg border-2 border-dashed p-12 text-center">
                <BarChart3 className="h-10 w-10 mx-auto mb-3 text-muted-foreground opacity-50" />
                <p className="font-medium">No dashboards yet</p>
                {connectors.length > 0 ? (
                  <>
                    <p className="text-sm text-muted-foreground mt-1 mb-4">
                      Let AI analyse your data and build an instant dashboard with KPIs, charts, and insights.
                    </p>
                    <div className="flex items-center justify-center gap-3">
                      <Button onClick={() => handleGenerateDashboard()} disabled={generatingDash}>
                        <Sparkles className="h-4 w-4 mr-2 text-violet-300" />
                        {generatingDash ? 'Generating…' : 'AI Generate Dashboard'}
                      </Button>
                      <Button variant="outline" onClick={() => setShowAddDash(true)}>
                        <Plus className="h-4 w-4 mr-2" />
                        Create Manually
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground mt-1">
                      Add a connector and sync data first, then generate a dashboard.
                    </p>
                    <Button className="mt-4" onClick={() => setTab('overview')}>
                      <Plus className="h-4 w-4 mr-2" />
                      Add Connector
                    </Button>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {dashboards.map((dash) => (
                  <div key={dash.id} className="rounded-lg border bg-card p-5 space-y-3 hover:border-primary/50 transition-all">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-sm">{dash.name}</h3>
                          {dash.is_default ? (
                            <Badge variant="default" className="text-[10px] py-0">
                              <Sparkles className="h-2.5 w-2.5 mr-0.5" />AI
                            </Badge>
                          ) : null}
                        </div>
                        {dash.description && (
                          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{dash.description}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground border-t pt-3">
                      <span>{dash.component_count} component{dash.component_count !== 1 ? 's' : ''}</span>
                      <span>{new Date(dash.created_at).toLocaleDateString()}</span>
                    </div>
                    <div className="flex gap-2">
                      <Link href={`/sense/projects/${id}/dashboards/${dash.id}`} className="flex-1">
                        <Button variant="outline" size="sm" className="w-full text-xs">
                          <ExternalLink className="h-3 w-3 mr-1" />
                          Open
                        </Button>
                      </Link>
                      {/* Regenerate only on AI dashboards */}
                      {dash.is_default ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs"
                          title="Regenerate with AI"
                          disabled={generatingDash}
                          onClick={() => handleGenerateDashboard()}
                        >
                          <Sparkles className="h-3 w-3" />
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs"
                        title="Export PDF"
                        onClick={async () => {
                          const res = await api.post(`/v1/sense/projects/${id}/dashboards/${dash.id}/export/pdf`, {});
                          if (res.ok) {
                            const blob = await res.blob();
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url; a.download = `${dash.name}.pdf`; a.click();
                            URL.revokeObjectURL(url);
                          }
                        }}
                      >
                        <Download className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Settings Tab ── */}
        {tab === 'settings' && (
          <div className="space-y-6 w-full">
            {/* General */}
            <div className="rounded-lg border bg-card p-5 space-y-4">
              <h2 className="font-semibold">General</h2>
              <div>
                <label className="text-sm font-medium text-muted-foreground block mb-1">Project Name</label>
                <input
                  className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium text-muted-foreground block mb-1">Description</label>
                <textarea
                  className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Describe what this project is about..."
                />
              </div>
              <Button onClick={handleSaveSettings} disabled={savingSettings}>
                {savingSettings ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>

            {/* Connectors management */}
            <div className="rounded-lg border bg-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Connectors</h2>
                <Button size="sm" variant="outline" onClick={() => openAddConnector()}>
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Connector
                </Button>
              </div>
              {connectors.length === 0 ? (
                <p className="text-sm text-muted-foreground">No connectors added yet.</p>
              ) : (
                <div className="space-y-2">
                  {connectors.map((conn) => (
                    <div key={conn.id} className="flex items-center justify-between py-2 border-b last:border-0">
                      <div className="flex items-center gap-2">
                        {connectorIcon(conn.connector_type)}
                        <div>
                          <p className="text-sm font-medium">{conn.name}</p>
                          <p className="text-xs text-muted-foreground capitalize">{conn.connector_type.replace('_', ' ')} · {conn.sync_frequency}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteConnector(conn.id)}
                        className="text-muted-foreground hover:text-destructive transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ask Agent — Orbit Integration (matches Pulse design) */}
            <div className="rounded-lg border bg-card p-5 space-y-5">
              <div>
                <h2 className="font-semibold flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-violet-500" />
                  Ask Agent — Orbit Integration
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Enable the Ask button to automatically index this project&apos;s data, create an Orbit agent, and generate an embed script — all in one click.
                </p>
              </div>

              {/* Enable toggle */}
              <div className="flex items-center justify-between rounded-lg border p-4">
                <div>
                  <p className="text-sm font-medium">Enable Ask button</p>
                  <p className="text-xs text-muted-foreground">
                    {agentSettings.orbit_agent_id
                      ? 'Shows/hides the Ask button — agent always active when configured'
                      : 'Turning ON will auto-index all data, create an agent, and generate an embed script'}
                  </p>
                </div>
                <button
                  onClick={async () => {
                    if (!agentSettings.ask_button_enabled && !agentSettings.orbit_agent_id) {
                      handleEnableAskAgent();
                    } else {
                      const newEnabled = !agentSettings.ask_button_enabled;
                      setAgentSettings(s => ({ ...s, ask_button_enabled: newEnabled }));
                      await api.patch(`/v1/sense/projects/${id}/agent-settings`, { ...agentSettings, ask_button_enabled: newEnabled }).catch(() => {});
                    }
                  }}
                  disabled={enablingAgent}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-60 ${agentSettings.ask_button_enabled ? 'bg-violet-500' : 'bg-muted-foreground/30'}`}
                  role="switch"
                  aria-checked={agentSettings.ask_button_enabled}
                >
                  {enablingAgent
                    ? <span className="absolute inset-0 flex items-center justify-center"><RefreshCw className="h-3 w-3 animate-spin text-white" /></span>
                    : <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform ${agentSettings.ask_button_enabled ? 'translate-x-5' : 'translate-x-0'}`} />}
                </button>
              </div>

              {/* Setup progress message */}
              {enablingAgent && (
                <div className="rounded-lg border border-violet-200 bg-violet-50/50 dark:bg-violet-950/20 dark:border-violet-800 px-3 py-2 text-xs text-violet-700 dark:text-violet-300">
                  Setting up… indexing records, creating agent, generating API key
                </div>
              )}

              {/* Agent not configured — show setup button */}
              {agentSettings.ask_button_enabled && !agentSettings.orbit_agent_id && !enablingAgent && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-2">
                  <p className="text-sm font-medium text-amber-700 dark:text-amber-300">Agent not configured yet</p>
                  <p className="text-xs text-muted-foreground">The toggle is ON but no Orbit agent was created. Click below to set up the agent (requires Qdrant + AI service running).</p>
                  <Button size="sm" onClick={handleEnableAskAgent} disabled={enablingAgent}>
                    <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                    Setup Agent Now
                  </Button>
                </div>
              )}

              {/* ── Data Index Status + Re-index ── */}
              {agentSettings.orbit_agent_id && (
                <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium flex items-center gap-2">
                      <Database className="h-4 w-4 text-violet-500" />
                      Data Index Status
                    </p>
                    <button
                      onClick={async () => {
                        setReindexing(true);
                        try {
                          await api.post(`/v1/sense/projects/${id}/index`, {});
                          for (let i = 0; i < 30; i++) {
                            await new Promise(r => setTimeout(r, 2000));
                            const res = await api.get(`/v1/sense/projects/${id}/agent-index-status`);
                            if (res.ok) {
                              const d = await res.json();
                              setAgentIndexStatus({ total: d.total, indexed: d.indexed, pending: d.pending });
                              if (d.pending === 0) break;
                            }
                          }
                        } finally { setReindexing(false); }
                      }}
                      disabled={reindexing}
                      className="text-xs px-2.5 py-1 rounded border border-input bg-background hover:bg-muted transition-colors disabled:opacity-50"
                    >
                      {reindexing ? <><RefreshCw className="h-3 w-3 animate-spin mr-1 inline" />Indexing…</> : <><RefreshCw className="h-3 w-3 mr-1 inline" />Re-index Now</>}
                    </button>
                  </div>

                  {agentIndexStatus ? (
                    <div className="text-sm space-y-1.5">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="rounded-lg border p-3 text-center">
                          <p className="text-lg font-bold text-violet-500">{agentIndexStatus.indexed}</p>
                          <p className="text-[10px] text-muted-foreground">Indexed</p>
                        </div>
                        <div className="rounded-lg border p-3 text-center">
                          <p className="text-lg font-bold">{agentIndexStatus.total}</p>
                          <p className="text-[10px] text-muted-foreground">Total records</p>
                        </div>
                        <div className="rounded-lg border p-3 text-center">
                          <p className={`text-sm font-bold ${agentIndexStatus.pending === 0 ? 'text-green-500' : 'text-amber-500'}`}>
                            {agentIndexStatus.pending === 0 ? '● Indexed' : `${agentIndexStatus.pending} pending`}
                          </p>
                          <p className="text-[10px] text-muted-foreground">{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                        </div>
                      </div>
                      {agentIndexStatus.pending > 0 ? (
                        <p className="text-xs text-amber-600 dark:text-amber-400">
                          ⚠ {agentIndexStatus.pending} records not yet indexed — click Re-index Now to update
                        </p>
                      ) : (
                        <p className="text-xs text-green-600 dark:text-green-400">
                          ✓ All records indexed. Index updates automatically after every sync.
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">Loading index status…</p>
                  )}
                </div>
              )}

              {/* Orbit Agent selector */}
              {agentSettings.orbit_agent_id && (
                <div className="space-y-2">
                  <label className="text-sm font-medium block">Orbit Agent</label>
                  <select
                    className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    value={agentSettings.orbit_agent_id}
                    onChange={(e) => setAgentSettings(s => ({ ...s, orbit_agent_id: e.target.value }))}
                  >
                    <option value="">— Use built-in Sense chat —</option>
                    {orbitAgents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                  <p className="text-xs text-muted-foreground">
                    Agent auto-created and linked to this project. You can also select a different agent from{' '}
                    <a href="/orbit" className="underline text-violet-400">Orbit → Agents</a>.
                  </p>
                </div>
              )}

              {/* Button Label */}
              <div className="space-y-2">
                <label className="text-sm font-medium block">Button Label</label>
                <input
                  type="text"
                  className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  value={agentSettings.ask_button_label}
                  onChange={(e) => setAgentSettings(s => ({ ...s, ask_button_label: e.target.value }))}
                  placeholder="Ask AI"
                />
              </div>

              <Button
                onClick={async () => {
                  setSavingAgentSettings(true);
                  await api.patch(`/v1/sense/projects/${id}/agent-settings`, {
                    orbit_agent_id: agentSettings.orbit_agent_id,
                    ask_button_label: agentSettings.ask_button_label,
                    ask_button_enabled: agentSettings.ask_button_enabled,
                  }).catch(() => {});
                  setSavingAgentSettings(false);
                }}
                disabled={savingAgentSettings || enablingAgent}
                size="sm"
              >
                {savingAgentSettings ? <><RefreshCw className="h-3.5 w-3.5 animate-spin mr-2" />Saving…</> : 'Save Agent Settings'}
              </Button>

              {/* API Key + Embed Script */}
              {agentSettings.orbit_agent_id && (
                <div className="space-y-3 border-t pt-4">
                  <p className="text-sm font-medium flex items-center gap-2">
                    <Globe className="h-4 w-4" />
                    Embed Script
                  </p>
                  {agentSettings.orbit_api_key ? (
                    <>
                      <div className="rounded-lg bg-muted/50 border p-3 space-y-1.5">
                        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">API Key</p>
                        <code className="text-xs break-all select-all">{agentSettings.orbit_api_key}</code>
                      </div>
                      <div className="rounded-lg bg-muted/50 border p-3">
                        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-2">Embed script — add to any page</p>
                        <pre className="text-xs break-all whitespace-pre-wrap select-all leading-relaxed">{`<script
  src="${typeof window !== 'undefined' ? window.location.origin : ''}/orbit-embed.js"
  data-agent-id="${agentSettings.orbit_agent_id}"
  data-api-key="${agentSettings.orbit_api_key}"
  data-api-url="${typeof window !== 'undefined' ? window.location.origin : ''}"
  data-title="${agentSettings.ask_button_label}"
  data-button-label="${agentSettings.ask_button_label}">
</script>`}</pre>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          try {
                            const res = await api.post(`/v1/sense/projects/${id}/generate-agent-key`, {});
                            const data = await res.json();
                            if (res.ok && data.api_key) {
                              setAgentSettings(s => ({ ...s, orbit_api_key: data.api_key, orbit_api_key_id: data.key_id }));
                            }
                          } catch {}
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5 mr-2" />
                        Rotate API Key
                      </Button>
                    </>
                  ) : (
                    <div className="rounded-lg border border-dashed p-4 text-center space-y-2">
                      <p className="text-xs text-muted-foreground">Generate an API key to get the embed script</p>
                      <Button
                        size="sm"
                        onClick={async () => {
                          try {
                            const res = await api.post(`/v1/sense/projects/${id}/generate-agent-key`, {});
                            const data = await res.json();
                            if (res.ok && data.api_key) {
                              setAgentSettings(s => ({ ...s, orbit_api_key: data.api_key, orbit_api_key_id: data.key_id }));
                            }
                          } catch {}
                        }}
                      >
                        Generate API Key
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Danger Zone */}
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-5 space-y-4">
              <h2 className="font-semibold text-destructive">Danger Zone</h2>
              <div>
                <p className="text-sm text-muted-foreground mb-2">
                  Permanently delete this project. All connectors, tables, records, and dashboards will be removed. This action cannot be undone.
                </p>
                <p className="text-xs text-muted-foreground mb-2">
                  Type <span className="font-mono font-semibold">{project.name}</span> to confirm:
                </p>
                <input
                  className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring mb-3"
                  placeholder={project.name}
                  value={confirmDelete}
                  onChange={(e) => setConfirmDelete(e.target.value)}
                />
                <Button
                  variant="destructive"
                  disabled={confirmDelete !== project.name || deletingProject}
                  onClick={handleDeleteProject}
                >
                  {deletingProject ? 'Deleting...' : 'Delete Project'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Add Connector Dialog ── */}
      <Dialog open={showAddConnector} onOpenChange={setShowAddConnector}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Data Connector</DialogTitle>
          </DialogHeader>
          {/* Tabs */}
          <div className="flex border-b mb-1">
            <button
              type="button"
              onClick={() => setAddConnTab('connections')}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                addConnTab === 'connections' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              My Connections
            </button>
            <button
              type="button"
              onClick={() => setAddConnTab('csv')}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                addConnTab === 'csv' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              Upload CSV
            </button>
          </div>

          <div className="space-y-4 py-2">
            {addConnTab === 'connections' ? (
              <>
                {availableConnections.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <p className="text-sm">No connections found.</p>
                    <p className="text-xs mt-1">
                      Set up a REST API, HTTP, or Salesforce connection on the Connectors page, then come back here.
                    </p>
                    <Link
                      href="/connectors"
                      onClick={() => setShowAddConnector(false)}
                      className="inline-flex items-center gap-1 mt-3 text-xs text-primary hover:underline font-medium"
                    >
                      Go to Connectors page →
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                      {availableConnections.map((conn: any) => (
                        <button
                          key={conn.id}
                          type="button"
                          onClick={() => {
                            setSelectedInstanceId(conn.id);
                            if (!newConnName) setNewConnName(conn.name);
                          }}
                          className={`w-full flex items-center gap-3 p-3 rounded-lg border text-left transition-all ${
                            selectedInstanceId === conn.id
                              ? 'border-primary bg-primary/10'
                              : 'border-border hover:border-muted-foreground/50'
                          }`}
                        >
                          <span className="text-xl">{conn.connectorIcon ?? '🔌'}</span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{conn.name}</p>
                            <p className="text-xs text-muted-foreground">{conn.connectorLabel ?? conn.connector_id}</p>
                          </div>
                          {selectedInstanceId === conn.id && (
                            <span className="text-primary text-xs font-medium">Selected</span>
                          )}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground text-center pt-1">
                      Don&apos;t see your connector?{' '}
                      <Link
                        href="/connectors"
                        onClick={() => setShowAddConnector(false)}
                        className="text-primary hover:underline font-medium"
                      >
                        Create one on the Connectors page →
                      </Link>
                    </p>
                  </>
                )}
              </>
            ) : (
              <p className="text-xs text-muted-foreground bg-blue-500/10 border border-blue-500/20 rounded p-3">
                📄 After adding, click <strong>Upload CSV</strong> on the connector card to upload your file and extract data immediately.
              </p>
            )}

            {/* Shared fields */}
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">
                Connector Name <span className="text-destructive">*</span>
              </label>
              <input
                className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="e.g. Production DB, Sales CSV"
                value={newConnName}
                onChange={(e) => setNewConnName(e.target.value)}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">Sync Frequency</label>
              <select
                className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                value={newConnFreq}
                onChange={(e) => setNewConnFreq(e.target.value)}
              >
                {SYNC_FREQUENCIES.map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddConnector(false)}>Cancel</Button>
            <Button
              onClick={handleAddConnector}
              disabled={
                !newConnName.trim() ||
                addingConn ||
                (addConnTab === 'connections' && !selectedInstanceId && availableConnections.length > 0)
              }
            >
              {addingConn ? 'Adding...' : 'Add Connector'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Floating Ask Button (bottom-right, like Pulse) ── */}
      {agentSettings.ask_button_enabled && !chatOpen && (
        <button
          onClick={() => {
            if (!agentSettings.orbit_agent_id) {
              // Agent not set up yet — trigger setup or navigate to settings
              setTab('settings');
              return;
            }
            setChatOpen(true);
          }}
          className="fixed bottom-6 right-6 z-40 flex items-center gap-2 rounded-full bg-primary text-primary-foreground shadow-lg px-4 py-3 text-sm font-medium hover:opacity-90 transition-all hover:shadow-xl"
          title={agentSettings.ask_button_label || 'Ask AI'}
        >
          <Sparkles className="h-4 w-4" />
          <span className="hidden sm:inline">{agentSettings.ask_button_label || 'Ask AI'}</span>
        </button>
      )}

      {/* ── Chat Panel (Phase 6) ── */}
      {chatOpen && project && (
        <SenseChatPanel
          projectId={id}
          projectName={project.name}
          onClose={() => setChatOpen(false)}
        />
      )}

      {/* ── Record Drawer (Phase 7) ── */}
      {selectedRecordId && (
        <RecordDrawer
          recordId={selectedRecordId}
          projectId={id}
          onClose={() => setSelectedRecordId(null)}
        />
      )}

      {/* ── REST API Config Dialog ── */}
      <Dialog open={showRestConfig} onOpenChange={setShowRestConfig}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Configure REST API Connector</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Base URL */}
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">
                Base URL <span className="text-destructive">*</span>
              </label>
              <input
                className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="https://jsonplaceholder.typicode.com"
                value={restBaseUrl}
                onChange={(e) => setRestBaseUrl(e.target.value)}
              />
            </div>
            {/* Auth type */}
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">Authentication</label>
              <select
                className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                value={restAuthType}
                onChange={(e) => setRestAuthType(e.target.value as any)}
              >
                <option value="none">None (public API)</option>
                <option value="bearer">Bearer Token</option>
                <option value="api_key">API Key Header</option>
                <option value="basic">Basic Auth (user:pass)</option>
              </select>
            </div>
            {restAuthType === 'api_key' && (
              <div>
                <label className="text-sm font-medium text-muted-foreground block mb-1">Header Name</label>
                <input
                  className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder="X-API-Key"
                  value={restAuthHeader}
                  onChange={(e) => setRestAuthHeader(e.target.value)}
                />
              </div>
            )}
            {restAuthType !== 'none' && (
              <div>
                <label className="text-sm font-medium text-muted-foreground block mb-1">
                  {restAuthType === 'bearer' ? 'Bearer Token' : restAuthType === 'basic' ? 'Credentials (user:pass)' : 'API Key Value'}
                </label>
                <input
                  className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder={restAuthType === 'basic' ? 'username:password' : 'your-token-here'}
                  type="password"
                  value={restAuthValue}
                  onChange={(e) => setRestAuthValue(e.target.value)}
                />
              </div>
            )}
            {/* Endpoints */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-muted-foreground">Endpoints (tables to fetch)</label>
                <button
                  type="button"
                  onClick={() => setRestEndpoints((prev) => [...prev, { name: '', path: '', dataKey: '' }])}
                  className="text-xs text-primary hover:underline"
                >
                  + Add endpoint
                </button>
              </div>
              <div className="space-y-3">
                {restEndpoints.map((ep, i) => (
                  <div key={i} className="rounded-lg border p-3 space-y-2 bg-muted/20">
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <label className="text-xs text-muted-foreground block mb-1">Table name</label>
                        <input
                          className="w-full px-2 py-1.5 rounded border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                          placeholder="posts"
                          value={ep.name}
                          onChange={(e) => setRestEndpoints((prev) => prev.map((p, j) => j === i ? { ...p, name: e.target.value } : p))}
                        />
                      </div>
                      <div className="flex-1">
                        <label className="text-xs text-muted-foreground block mb-1">Path</label>
                        <input
                          className="w-full px-2 py-1.5 rounded border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                          placeholder="/posts"
                          value={ep.path}
                          onChange={(e) => setRestEndpoints((prev) => prev.map((p, j) => j === i ? { ...p, path: e.target.value } : p))}
                        />
                      </div>
                      {restEndpoints.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setRestEndpoints((prev) => prev.filter((_, j) => j !== i))}
                          className="text-muted-foreground hover:text-destructive mt-4"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Data key (optional — if records are nested e.g. `data` or `results`)</label>
                      <input
                        className="w-full px-2 py-1.5 rounded border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                        placeholder="Leave blank if API returns a top-level array"
                        value={ep.dataKey}
                        onChange={(e) => setRestEndpoints((prev) => prev.map((p, j) => j === i ? { ...p, dataKey: e.target.value } : p))}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {/* Test connection result */}
            {testResult && (
              <div className={`rounded p-3 text-xs border ${testResult.ok ? 'bg-green-500/10 border-green-500/30 text-green-700 dark:text-green-400' : 'bg-destructive/10 border-destructive/30 text-destructive'}`}>
                {testResult.ok ? (
                  <>
                    <p className="font-semibold mb-1">✅ Connection successful (HTTP {testResult.status})</p>
                    <p className="text-muted-foreground break-all">{testResult.url}</p>
                    {testResult.recordsSample?.length ? (
                      <p className="mt-1">Sample: {JSON.stringify(testResult.recordsSample[0]).slice(0, 120)}…</p>
                    ) : null}
                  </>
                ) : (
                  <>
                    <p className="font-semibold">❌ {testResult.error}</p>
                    {testResult.url && <p className="text-muted-foreground break-all mt-1">{testResult.url}</p>}
                  </>
                )}
              </div>
            )}
            <p className="text-xs text-muted-foreground bg-muted/30 rounded p-2">
              💡 Click <strong>Test Connection</strong> to verify auth before saving. Then click <strong>Sync Now</strong> on the card to fetch all data.
            </p>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={handleTestRestConn}
              disabled={!restBaseUrl.trim() || restEndpoints.every((e) => !e.path.trim()) || testingConn}
              className="sm:mr-auto"
            >
              {testingConn ? <><RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" />Testing…</> : '🔌 Test Connection'}
            </Button>
            <Button variant="outline" onClick={() => setShowRestConfig(false)}>Cancel</Button>
            <Button
              onClick={handleSaveRestConfig}
              disabled={!restBaseUrl.trim() || restEndpoints.every((e) => !e.name.trim()) || savingRestConfig}
            >
              {savingRestConfig ? 'Saving...' : 'Save Config'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Salesforce Config Dialog ── */}
      <Dialog open={showSfConfig} onOpenChange={setShowSfConfig}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Configure Salesforce Connector</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Org selector */}
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">
                Salesforce Org <span className="text-destructive">*</span>
              </label>
              {sfOrgs.length === 0 ? (
                <div className="rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">
                  No connected Salesforce orgs found.{' '}
                  <a href="/connectors" className="text-primary underline">Go to Connectors</a> to connect a Salesforce org first.
                </div>
              ) : (
                <select
                  className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  value={sfSelectedOrg}
                  onChange={(e) => { setSfSelectedOrg(e.target.value); setSfTestResult(null); }}
                >
                  <option value="">— Select org —</option>
                  {sfOrgs.map((org) => (
                    <option key={org.id} value={org.id}>{org.name}</option>
                  ))}
                </select>
              )}
            </div>

            {/* Objects to sync */}
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">Objects to Sync</label>
              <input
                className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="Account,Contact,Opportunity,Lead,Case"
                value={sfObjects}
                onChange={(e) => setSfObjects(e.target.value)}
              />
              <p className="text-xs text-muted-foreground mt-1">Comma-separated Salesforce API object names</p>
            </div>

            {/* Quick object presets */}
            <div>
              <p className="text-xs text-muted-foreground mb-1.5">Quick presets:</p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'CRM Core', value: 'Account,Contact,Opportunity,Lead' },
                  { label: '+ Support', value: 'Account,Contact,Opportunity,Lead,Case,Task' },
                  { label: 'Accounts Only', value: 'Account' },
                  { label: 'Contacts Only', value: 'Contact' },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setSfObjects(p.value)}
                    className="text-xs px-2 py-1 rounded border border-border hover:border-primary hover:text-primary transition-colors"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Test result */}
            {sfTestResult && (
              <div className={`rounded p-3 text-xs border ${sfTestResult.ok ? 'bg-green-500/10 border-green-500/30 text-green-700 dark:text-green-400' : 'bg-destructive/10 border-destructive/30 text-destructive'}`}>
                {sfTestResult.ok
                  ? `✅ Connected — Account object has ${sfTestResult.accountFields} fields`
                  : `❌ ${sfTestResult.error}`}
              </div>
            )}

            <p className="text-xs text-muted-foreground bg-muted/30 rounded p-2">
              💡 Schema is auto-discovered from Salesforce describe API. All field types are mapped automatically. After saving, click <strong>Sync Now</strong>.
            </p>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={handleTestSfConn}
              disabled={!sfSelectedOrg || testingSfConn}
              className="sm:mr-auto"
            >
              {testingSfConn ? <><RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" />Testing…</> : '🔌 Test Connection'}
            </Button>
            <Button variant="outline" onClick={() => setShowSfConfig(false)}>Cancel</Button>
            <Button onClick={handleSaveSfConfig} disabled={!sfSelectedOrg || savingSfConfig}>
              {savingSfConfig ? 'Saving...' : 'Save Config'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Keka Config Dialog ── */}
      <Dialog open={showKekaConfig} onOpenChange={setShowKekaConfig}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Configure Keka HRIS Connector</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Test Connection */}
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleTestKeka} disabled={testingKeka}>
                {testingKeka ? <><RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" />Testing…</> : '🔌 Test Connection'}
              </Button>
              <Button variant="outline" size="sm" onClick={handleDiscoverKeka} disabled={discoveringKeka}>
                {discoveringKeka ? <><RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" />Discovering…</> : '🔍 Discover Endpoints'}
              </Button>
            </div>

            {/* Test result */}
            {kekaTestResult && (
              <div className={`rounded p-3 text-xs border ${kekaTestResult.ok ? 'bg-green-500/10 border-green-500/30 text-green-700 dark:text-green-400' : 'bg-destructive/10 border-destructive/30 text-destructive'}`}>
                {kekaTestResult.ok ? (
                  <>
                    <p className="font-semibold mb-1">✅ {kekaTestResult.message}</p>
                    {kekaTestResult.objectCounts && (
                      <div className="grid grid-cols-2 gap-1 mt-1">
                        {Object.entries(kekaTestResult.objectCounts).map(([key, count]) => (
                          <span key={key} className="text-muted-foreground">{key}: <strong>{(count as number).toLocaleString()}</strong></span>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="font-semibold">❌ {kekaTestResult.error || kekaTestResult.message}</p>
                )}
              </div>
            )}

            {/* Discovered endpoints */}
            {kekaEndpoints.length > 0 && (
              <div>
                <label className="text-sm font-medium text-muted-foreground block mb-2">
                  Available Endpoints ({kekaEndpoints.filter(e => e.accessible).length}/{kekaEndpoints.length} accessible)
                </label>
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {kekaEndpoints.map((ep) => (
                    <label
                      key={ep.key}
                      className={`flex items-center gap-2 rounded border p-2 text-xs cursor-pointer transition-colors ${
                        ep.accessible ? 'hover:bg-muted/40' : 'opacity-50 cursor-not-allowed'
                      } ${kekaSelectedObjects.includes(ep.key) ? 'border-primary bg-primary/5' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={kekaSelectedObjects.includes(ep.key)}
                        disabled={!ep.accessible}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setKekaSelectedObjects(prev => [...prev, ep.key]);
                          } else {
                            setKekaSelectedObjects(prev => prev.filter(k => k !== ep.key));
                          }
                        }}
                        className="rounded"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium">{ep.key}</span>
                          <span className="text-muted-foreground">({ep.category})</span>
                          {ep.accessible ? (
                            <span className="text-green-600 dark:text-green-400">✅ {ep.recordCount.toLocaleString()}</span>
                          ) : (
                            <span className="text-destructive">❌</span>
                          )}
                        </div>
                        <p className="text-muted-foreground truncate">{ep.description}</p>
                        {ep.error && <p className="text-destructive text-[10px]">{ep.error}</p>}
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Selected objects (when no discovery run yet) */}
            {kekaEndpoints.length === 0 && (
              <div>
                <label className="text-sm font-medium text-muted-foreground block mb-1">Objects to Sync</label>
                <div className="flex flex-wrap gap-1.5">
                  {['employees', 'departments', 'locations', 'job_titles', 'leave_types', 'leave_balances', 'pay_groups', 'pay_cycles', 'goals', 'asset_types'].map((obj) => (
                    <button
                      key={obj}
                      type="button"
                      onClick={() => {
                        setKekaSelectedObjects(prev =>
                          prev.includes(obj) ? prev.filter(k => k !== obj) : [...prev, obj]
                        );
                      }}
                      className={`text-xs px-2 py-1 rounded border transition-colors ${
                        kekaSelectedObjects.includes(obj)
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border hover:border-primary hover:text-primary'
                      }`}
                    >
                      {kekaSelectedObjects.includes(obj) ? '✓ ' : ''}{obj.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">Click <strong>Discover Endpoints</strong> to check which are accessible with your credentials.</p>
              </div>
            )}

            <p className="text-xs text-muted-foreground bg-muted/30 rounded p-2">
              💡 Test your connection first, then discover which endpoints are accessible. Select the objects you want to sync, save, and click <strong>Sync Now</strong> on the card.
            </p>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setShowKekaConfig(false)}>Cancel</Button>
            <Button onClick={handleSaveKekaConfig} disabled={kekaSelectedObjects.length === 0 || savingKekaConfig}>
              {savingKekaConfig ? 'Saving...' : `Save (${kekaSelectedObjects.length} objects)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Add Relationship Dialog ── */}
      <Dialog open={showAddRel} onOpenChange={(open) => {
        setShowAddRel(open);
        if (!open) { setAddRelFromTableId(''); setAddRelFromColId(''); setAddRelToTableId(''); setAddRelToColId(''); }
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Relationship Manually</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2 text-sm">
            <div className="grid grid-cols-2 gap-3">
              {/* From side */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">From (FK side)</p>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Table</label>
                  <select
                    className="w-full px-2 py-1.5 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    value={addRelFromTableId}
                    onChange={(e) => { setAddRelFromTableId(e.target.value); setAddRelFromColId(''); }}
                  >
                    <option value="">Select table…</option>
                    {tables.map((t) => <option key={t.id} value={t.id}>{t.display_name || t.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Column (FK)</label>
                  <select
                    className="w-full px-2 py-1.5 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    value={addRelFromColId}
                    onChange={(e) => setAddRelFromColId(e.target.value)}
                    disabled={!addRelFromTableId}
                  >
                    <option value="">Select column…</option>
                    {tables.find(t => t.id === addRelFromTableId)?.columns
                      .filter(c => !c.is_primary_key)
                      .map((c) => <option key={c.id} value={c.id}>{c.display_name || c.name}</option>)}
                  </select>
                </div>
              </div>
              {/* To side */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">To (PK side)</p>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Table</label>
                  <select
                    className="w-full px-2 py-1.5 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    value={addRelToTableId}
                    onChange={(e) => { setAddRelToTableId(e.target.value); setAddRelToColId(''); }}
                  >
                    <option value="">Select table…</option>
                    {tables.filter(t => t.id !== addRelFromTableId).map((t) => <option key={t.id} value={t.id}>{t.display_name || t.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Column (PK / target)</label>
                  <select
                    className="w-full px-2 py-1.5 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    value={addRelToColId}
                    onChange={(e) => setAddRelToColId(e.target.value)}
                    disabled={!addRelToTableId}
                  >
                    <option value="">Select column…</option>
                    {tables.find(t => t.id === addRelToTableId)?.columns
                      .map((c) => <option key={c.id} value={c.id}>{c.display_name || c.name}{c.is_primary_key ? ' (PK)' : ''}</option>)}
                  </select>
                </div>
              </div>
            </div>
            {addRelFromTableId && addRelFromColId && addRelToTableId && addRelToColId && (
              <div className="rounded bg-muted/40 px-3 py-2 text-xs text-muted-foreground font-mono">
                {tables.find(t => t.id === addRelFromTableId)?.name}.
                {tables.find(t => t.id === addRelFromTableId)?.columns.find(c => c.id === addRelFromColId)?.name}
                {' → '}
                {tables.find(t => t.id === addRelToTableId)?.name}.
                {tables.find(t => t.id === addRelToTableId)?.columns.find(c => c.id === addRelToColId)?.name}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddRel(false)}>Cancel</Button>
            <Button
              onClick={handleAddRelationship}
              disabled={addingRel || !addRelFromTableId || !addRelFromColId || !addRelToTableId || !addRelToColId}
            >
              {addingRel ? 'Adding…' : 'Add Relationship'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Add Dashboard Dialog ── */}
      <Dialog open={showAddDash} onOpenChange={setShowAddDash}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Dashboard</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">
                Dashboard Name <span className="text-destructive">*</span>
              </label>
              <input
                autoFocus
                className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="e.g. Sales Overview, Key Metrics"
                value={newDashName}
                onChange={(e) => setNewDashName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleAddDashboard(); }}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">Description</label>
              <textarea
                className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                placeholder="Optional dashboard description"
                rows={2}
                value={newDashDesc}
                onChange={(e) => setNewDashDesc(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddDash(false)}>Cancel</Button>
            <Button onClick={handleAddDashboard} disabled={!newDashName.trim() || addingDash}>
              {addingDash ? 'Creating...' : 'Create Dashboard'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
