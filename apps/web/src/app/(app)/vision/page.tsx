'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Plus,
  Eye,
  FileImage,
  ArrowRight,
  Search,
  FolderOpen,
  Cpu,
  SlidersHorizontal,
} from 'lucide-react';

interface VisionProject {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  diagram_type: string;
  status: string;
  diagram_count: number;
  created_at: string;
  updated_at: string;
}

interface DiagramType {
  id: string;
  label: string;
  icon: string;
  description: string;
}

const ICONS = ['📐', '🔧', '⚡', '⚙️', '🏗️', '📊', '🔬', '🗺️', '📋', '🎯'];

export default function VisionPage() {
  const api = useApi();
  const { isReady } = api;
  const [projects, setProjects] = useState<VisionProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newIcon, setNewIcon] = useState('📐');
  const [newDiagramType, setNewDiagramType] = useState('general');
  const [diagramTypes, setDiagramTypes] = useState<DiagramType[]>([]);
  const [search, setSearch] = useState('');
  const [stats, setStats] = useState({ total_projects: 0, total_diagrams: 0 });

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const res = await api.get('/v1/vision/projects');
      if (res.ok) {
        const data = await res.json();
        setProjects(data.projects ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchHome = async () => {
    try {
      const res = await api.get('/v1/vision/home');
      if (res.ok) {
        const data = await res.json();
        setStats(data.stats ?? { total_projects: 0, total_diagrams: 0 });
      }
    } catch {}
  };

  const fetchDiagramTypes = async () => {
    try {
      const res = await api.get('/v1/vision/diagram-types');
      if (res.ok) {
        const data = await res.json();
        setDiagramTypes(data.types ?? []);
      }
    } catch {}
  };

  useEffect(() => {
    if (isReady) {
      fetchProjects();
      fetchHome();
      fetchDiagramTypes();
    }
  }, [isReady]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await api.post('/v1/vision/projects', {
        name: newName.trim(),
        description: newDesc.trim() || null,
        icon: newIcon,
        diagram_type: newDiagramType,
      });
      if (res.ok) {
        const data = await res.json();
        setProjects((prev) => [data.project, ...prev]);
        setStats((prev) => ({ ...prev, total_projects: prev.total_projects + 1 }));
        setShowCreate(false);
        setNewName('');
        setNewDesc('');
        setNewIcon('📐');
        setNewDiagramType('general');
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

  const diagramTypeLabel = (id: string) =>
    diagramTypes.find((t) => t.id === id)?.label || id;

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Eye className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">Vision</h1>
          </div>
          <p className="text-muted-foreground text-sm mt-0.5">
            AI-powered engineering diagram intelligence — extract components, classify symbols, and generate BOMs
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/vision/configs">
            <Button variant="outline">
              <SlidersHorizontal className="h-4 w-4 mr-2" />
              Config Library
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
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div className="rounded-lg border bg-card p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Projects</p>
            <p className="text-2xl font-bold mt-1">{stats.total_projects}</p>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Total Diagrams</p>
            <p className="text-2xl font-bold mt-1">{stats.total_diagrams}</p>
          </div>
          <div className="rounded-lg border bg-card p-4 hidden md:block">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">AI Processed</p>
            <p className="text-2xl font-bold mt-1">
              {projects.reduce((s, p) => s + (p.diagram_count ?? 0), 0)}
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
          <div className="text-5xl mb-4">📐</div>
          <h3 className="text-lg font-semibold mb-1">
            {search ? 'No projects match your search' : 'No Vision projects yet'}
          </h3>
          <p className="text-muted-foreground text-sm max-w-sm">
            {search
              ? 'Try a different search term.'
              : 'Create your first project to upload engineering diagrams and start AI-powered component extraction.'}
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
              href={`/vision/projects/${project.id}`}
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
                      {diagramTypeLabel(project.diagram_type)}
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
                  <FileImage className="h-3 w-3" />
                  {project.diagram_count ?? 0} diagram{project.diagram_count !== 1 ? 's' : ''}
                </span>
                <span className="flex items-center gap-1">
                  <Cpu className="h-3 w-3" />
                  {project.diagram_type}
                </span>
                <span className="text-xs">
                  {new Date(project.updated_at || project.created_at).toLocaleDateString()}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Create Project Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Vision Project</DialogTitle>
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
                placeholder="e.g. Plant P&ID Analysis, Electrical Panel Review"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); }}
              />
            </div>
            {/* Diagram Type */}
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">Diagram Type</label>
              <div className="grid grid-cols-1 gap-2">
                {diagramTypes.map((dt) => (
                  <button
                    key={dt.id}
                    type="button"
                    onClick={() => setNewDiagramType(dt.id)}
                    className={`flex items-center gap-3 p-2.5 rounded-md border text-left text-sm transition-all ${
                      newDiagramType === dt.id
                        ? 'border-primary bg-primary/5'
                        : 'border-transparent hover:border-muted-foreground/30 hover:bg-muted/50'
                    }`}
                  >
                    <span className="text-lg">{dt.icon}</span>
                    <div>
                      <p className="font-medium text-xs">{dt.label}</p>
                      <p className="text-xs text-muted-foreground">{dt.description}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
            {/* Description */}
            <div>
              <label className="text-sm font-medium text-muted-foreground block mb-1">Description</label>
              <textarea
                className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                placeholder="What diagrams will this project analyze?"
                rows={2}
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
