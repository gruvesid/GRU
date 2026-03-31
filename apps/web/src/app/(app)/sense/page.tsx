'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useApi } from '@/hooks/useApi';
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
  Plus,
  Layers,
  Database,
  BarChart3,
  RefreshCw,
  ArrowRight,
  Search,
} from 'lucide-react';

interface SenseProject {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  status: string;
  connector_count: number;
  record_count: number;
  dashboard_count: number;
  created_at: string;
  updated_at: string;
}

const ICONS = ['🔍', '📊', '🌐', '🏢', '💼', '🔬', '📈', '🗄️', '⚡', '🎯'];

export default function SensePage() {
  const api = useApi();
  const { isReady } = api;
  const [projects, setProjects] = useState<SenseProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newIcon, setNewIcon] = useState('🔍');
  const [search, setSearch] = useState('');

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const res = await api.get('/v1/sense/projects');
      if (res.ok) {
        const data = await res.json();
        setProjects(data.projects ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (isReady) fetchProjects(); }, [isReady]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await api.post('/v1/sense/projects', { name: newName.trim(), description: newDesc.trim() || null, icon: newIcon });
      if (res.ok) {
        const data = await res.json();
        setProjects((prev) => [data.project, ...prev]);
        setShowCreate(false);
        setNewName('');
        setNewDesc('');
        setNewIcon('🔍');
      }
    } finally {
      setCreating(false);
    }
  };

  const filtered = projects.filter(
    (p) =>
      !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.description || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">Sense</h1>
          </div>
          <p className="text-muted-foreground text-sm mt-0.5">
            Connect any data source, auto-discover schema, and get instant AI-powered dashboards
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/sense/catalog">
            <Button variant="outline" size="sm">
              <Search className="h-3.5 w-3.5 mr-1" />
              Data Catalog
            </Button>
          </Link>
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4 mr-2" />
            New Project
          </Button>
        </div>
      </div>

      {/* Stats bar */}
      {projects.length > 0 && (
        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-lg border bg-card p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Projects</p>
            <p className="text-2xl font-bold mt-1">{projects.length}</p>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Total Records</p>
            <p className="text-2xl font-bold mt-1">
              {projects.reduce((s, p) => s + (p.record_count ?? 0), 0).toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Dashboards</p>
            <p className="text-2xl font-bold mt-1">
              {projects.reduce((s, p) => s + (p.dashboard_count ?? 0), 0)}
            </p>
          </div>
        </div>
      )}

      {/* Search */}
      {projects.length > 3 && (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            className="w-full pl-9 pr-4 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            placeholder="Search projects..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}

      {/* Project grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-lg border bg-card p-5 space-y-3 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-muted" />
                <div className="space-y-1.5">
                  <div className="h-4 w-32 bg-muted rounded" />
                  <div className="h-3 w-20 bg-muted rounded" />
                </div>
              </div>
              <div className="h-3 w-full bg-muted rounded" />
              <div className="h-3 w-2/3 bg-muted rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="text-5xl mb-4">🔍</div>
          <h3 className="text-lg font-semibold mb-1">
            {search ? 'No projects match your search' : 'No Sense projects yet'}
          </h3>
          <p className="text-muted-foreground text-sm max-w-sm">
            {search
              ? 'Try a different search term.'
              : 'Create your first project to connect a data source and start discovering insights.'}
          </p>
          {!search && (
            <Button className="mt-6" onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Create Project
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((project) => (
            <Link
              key={project.id}
              href={`/sense/projects/${project.id}`}
              className="group rounded-lg border bg-card p-5 space-y-4 hover:border-primary/50 hover:shadow-sm transition-all"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-xl">
                    {project.icon}
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm group-hover:text-primary transition-colors">
                      {project.name}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {new Date(project.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity mt-1" />
              </div>

              {project.description && (
                <p className="text-xs text-muted-foreground line-clamp-2">{project.description}</p>
              )}

              <div className="flex items-center gap-3 text-xs text-muted-foreground pt-1 border-t">
                <span className="flex items-center gap-1">
                  <Database className="h-3 w-3" />
                  {project.connector_count ?? 0} connector{project.connector_count !== 1 ? 's' : ''}
                </span>
                <span className="flex items-center gap-1">
                  <RefreshCw className="h-3 w-3" />
                  {(project.record_count ?? 0).toLocaleString()} records
                </span>
                <span className="flex items-center gap-1">
                  <BarChart3 className="h-3 w-3" />
                  {project.dashboard_count ?? 0} dashboard{project.dashboard_count !== 1 ? 's' : ''}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Create Project Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Sense Project</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Icon picker */}
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-2">Icon</label>
              <div className="flex gap-2 flex-wrap">
                {ICONS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    onClick={() => setNewIcon(icon)}
                    className={`w-9 h-9 rounded-lg text-lg flex items-center justify-center border-2 transition-all ${
                      newIcon === icon ? 'border-primary bg-primary/10' : 'border-transparent hover:border-muted-foreground/30'
                    }`}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </div>
            {/* Name */}
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">
                Project Name <span className="text-destructive">*</span>
              </label>
              <input
                autoFocus
                className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="e.g. Sales Analytics, Support Tickets"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); }}
              />
            </div>
            {/* Description */}
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">Description</label>
              <textarea
                className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                placeholder="What data will this project analyze?"
                rows={3}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={!newName.trim() || creating}>
              {creating ? 'Creating...' : 'Create Project'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
