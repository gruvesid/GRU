'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ArrowLeft,
  Upload,
  FileImage,
  Trash2,
  RotateCw,
  Eye,
  FileText,
  Settings,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/env';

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

interface VisionDiagram {
  id: string;
  project_id: string;
  original_filename: string;
  file_type: string;
  file_size: number;
  page_number: number;
  ocr_status: string;
  processing_status: string;
  detection_count: number;
  created_at: string;
  updated_at: string;
}

type Tab = 'diagrams' | 'ocr' | 'settings';

export default function VisionProjectPage() {
  const api = useApi();
  const { isReady, token } = api;
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const [project, setProject] = useState<VisionProject | null>(null);
  const [diagrams, setDiagrams] = useState<VisionDiagram[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('diagrams');
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [selectedDiagram, setSelectedDiagram] = useState<VisionDiagram | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchProject = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/v1/vision/projects/${projectId}`);
      if (res.ok) {
        const data = await res.json();
        setProject(data.project);
      } else {
        router.push('/vision');
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchDiagrams = async () => {
    try {
      const res = await api.get(`/v1/vision/projects/${projectId}/diagrams`);
      if (res.ok) {
        const data = await res.json();
        setDiagrams(data.diagrams ?? []);
      }
    } catch {}
  };

  useEffect(() => {
    if (isReady && projectId) {
      fetchProject();
      fetchDiagrams();
    }
  }, [isReady, projectId]);

  // File upload handler
  const handleUpload = useCallback(async (files: FileList | File[]) => {
    if (!files.length || !token) return;
    setUploading(true);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append('files', f));

      const res = await fetch(`${API_BASE_URL}/v1/vision/projects/${projectId}/diagrams/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      if (res.ok) {
        await fetchDiagrams();
        await fetchProject();
      }
    } finally {
      setUploading(false);
    }
  }, [token, projectId]);

  // Drag & drop
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setDragOver(true); };
  const handleDragLeave = () => setDragOver(false);
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length) handleUpload(e.dataTransfer.files);
  };

  // OCR text
  const fetchOcr = async (diagram: VisionDiagram) => {
    setSelectedDiagram(diagram);
    setOcrLoading(true);
    setActiveTab('ocr');
    try {
      const res = await api.get(`/v1/vision/projects/${projectId}/diagrams/${diagram.id}/ocr`);
      if (res.ok) {
        const data = await res.json();
        setOcrText(data.ocr_text || '(No text extracted yet)');
      }
    } finally {
      setOcrLoading(false);
    }
  };

  // Retry OCR
  const retryOcr = async (diagramId: string) => {
    await api.post(`/v1/vision/projects/${projectId}/diagrams/${diagramId}/ocr/retry`);
    setTimeout(fetchDiagrams, 2000);
  };

  // Delete diagram
  const deleteDiagram = async (diagramId: string) => {
    setDeleting(diagramId);
    try {
      const res = await api.delete(`/v1/vision/projects/${projectId}/diagrams/${diagramId}`);
      if (res.ok) {
        setDiagrams((prev) => prev.filter((d) => d.id !== diagramId));
        if (selectedDiagram?.id === diagramId) {
          setSelectedDiagram(null);
          setOcrText('');
        }
      }
    } finally {
      setDeleting(null);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const ocrStatusBadge = (status: string) => {
    switch (status) {
      case 'completed': return <Badge variant="outline" className="text-green-600 border-green-600/30"><CheckCircle2 className="h-3 w-3 mr-1" />OCR Done</Badge>;
      case 'processing': return <Badge variant="outline" className="text-blue-500 border-blue-500/30"><Loader2 className="h-3 w-3 mr-1 animate-spin" />Processing</Badge>;
      case 'failed': return <Badge variant="outline" className="text-red-500 border-red-500/30"><AlertCircle className="h-3 w-3 mr-1" />Failed</Badge>;
      default: return <Badge variant="outline" className="text-muted-foreground">Pending</Badge>;
    }
  };

  if (loading) {
    return (
      <div className="p-6 max-w-6xl mx-auto">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-48 bg-muted rounded" />
          <div className="h-4 w-96 bg-muted rounded" />
          <div className="h-64 bg-muted rounded-lg" />
        </div>
      </div>
    );
  }

  if (!project) return null;

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/vision">
            <Button variant="ghost" size="icon" className="shrink-0">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-xl">
            {project.icon}
          </div>
          <div>
            <h1 className="text-xl font-bold">{project.name}</h1>
            <p className="text-xs text-muted-foreground">
              {project.diagram_type} • {project.diagram_count ?? diagrams.length} diagram{(project.diagram_count ?? diagrams.length) !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Upload className="h-4 w-4 mr-1" />}
            {uploading ? 'Uploading...' : 'Upload'}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".png,.jpg,.jpeg,.tiff,.tif,.bmp,.pdf"
            className="hidden"
            onChange={(e) => { if (e.target.files?.length) handleUpload(e.target.files); e.target.value = ''; }}
          />
        </div>
      </div>

      {project.description && (
        <p className="text-sm text-muted-foreground">{project.description}</p>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b">
        {([
          { id: 'diagrams' as Tab, label: 'Diagrams', icon: FileImage },
          { id: 'ocr' as Tab, label: 'OCR Text', icon: FileText },
          { id: 'settings' as Tab, label: 'Settings', icon: Settings },
        ]).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <tab.icon className="h-3.5 w-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === 'diagrams' && (
        <div className="space-y-4">
          {/* Drop zone */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => !uploading && fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-all ${
              dragOver
                ? 'border-primary bg-primary/5'
                : 'border-muted-foreground/20 hover:border-muted-foreground/40'
            }`}
          >
            <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
            <p className="text-sm font-medium">Drop diagrams here or click to upload</p>
            <p className="text-xs text-muted-foreground mt-1">
              PNG, JPG, TIFF, BMP, PDF — up to 50 MB per file
            </p>
          </div>

          {/* Diagram list */}
          {diagrams.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <FileImage className="h-12 w-12 text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground">No diagrams uploaded yet</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {diagrams.map((diagram) => (
                <div
                  key={diagram.id}
                  className={`rounded-lg border bg-card p-3 space-y-2 transition-all ${
                    selectedDiagram?.id === diagram.id ? 'border-primary ring-1 ring-primary/20' : ''
                  }`}
                >
                  {/* Thumbnail */}
                  <div className="relative aspect-[4/3] bg-muted rounded-md overflow-hidden group">
                    <img
                      src={`${API_BASE_URL}/v1/vision/projects/${projectId}/diagrams/${diagram.id}/image`}
                      alt={diagram.original_filename}
                      className="w-full h-full object-contain"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                    />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
                      <Button variant="secondary" size="sm" onClick={() => fetchOcr(diagram)}>
                        <Eye className="h-3 w-3 mr-1" />
                        View OCR
                      </Button>
                    </div>
                  </div>

                  {/* Info */}
                  <div className="space-y-1">
                    <p className="text-sm font-medium truncate" title={diagram.original_filename}>
                      {diagram.original_filename}
                    </p>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">
                        {formatFileSize(diagram.file_size)} • {diagram.file_type.toUpperCase()}
                      </span>
                      {ocrStatusBadge(diagram.ocr_status)}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 pt-1 border-t">
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => fetchOcr(diagram)}>
                      <FileText className="h-3 w-3 mr-1" />OCR
                    </Button>
                    {diagram.ocr_status === 'failed' && (
                      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => retryOcr(diagram.id)}>
                        <RotateCw className="h-3 w-3 mr-1" />Retry
                      </Button>
                    )}
                    <div className="flex-1" />
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs text-destructive hover:text-destructive"
                      onClick={() => deleteDiagram(diagram.id)}
                      disabled={deleting === diagram.id}
                    >
                      {deleting === diagram.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'ocr' && (
        <div className="space-y-4">
          {selectedDiagram ? (
            <>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  <span className="text-sm font-medium">{selectedDiagram.original_filename}</span>
                  {ocrStatusBadge(selectedDiagram.ocr_status)}
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => retryOcr(selectedDiagram.id)}>
                    <RotateCw className="h-3 w-3 mr-1" />Re-run OCR
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => { setSelectedDiagram(null); setOcrText(''); }}>
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              </div>
              <div className="rounded-lg border bg-card p-4 font-mono text-sm whitespace-pre-wrap max-h-[500px] overflow-auto">
                {ocrLoading ? (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />Loading OCR text...
                  </div>
                ) : (
                  ocrText || '(No text extracted)'
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <FileText className="h-12 w-12 text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground">Select a diagram from the Diagrams tab to view its OCR text</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="space-y-4">
          <div className="rounded-lg border bg-card p-4 space-y-3">
            <h3 className="text-sm font-semibold">Project Settings</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-muted-foreground">Created</span>
                <p className="font-medium">{new Date(project.created_at).toLocaleString()}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Last Updated</span>
                <p className="font-medium">{new Date(project.updated_at).toLocaleString()}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Diagram Type</span>
                <p className="font-medium">{project.diagram_type}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Status</span>
                <p className="font-medium capitalize">{project.status}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
