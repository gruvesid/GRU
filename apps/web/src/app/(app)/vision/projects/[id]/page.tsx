'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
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
  Sparkles,
  Play,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/env';

const Stage = dynamic(() => import('react-konva').then((m) => m.Stage), { ssr: false });
const Layer = dynamic(() => import('react-konva').then((m) => m.Layer), { ssr: false });
const KonvaImage = dynamic(() => import('react-konva').then((m) => m.Image), { ssr: false });
const Rect = dynamic(() => import('react-konva').then((m) => m.Rect), { ssr: false });
const Text = dynamic(() => import('react-konva').then((m) => m.Text), { ssr: false });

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

interface VisionDetection {
  id: string;
  class_name: string;
  class_category?: string | null;
  confidence: number;
  label_text?: string | null;
  tag_number?: string | null;
  detection_source?: string;
  verified: number;
  bbox?: { x1: number; y1: number; x2: number; y2: number } | null;
}

type Tab = 'diagrams' | 'ocr' | 'analysis' | 'settings';

type VisionConfigLite = {
  id: string;
  name: string;
  diagram_type: string;
  is_builtin?: number;
};

type DetectionSortField = 'class_name' | 'confidence' | 'detection_source';
type DetectionSortDir = 'asc' | 'desc';
type DrawBox = { x1: number; y1: number; x2: number; y2: number };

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
  const [detecting, setDetecting] = useState(false);
  const [detections, setDetections] = useState<VisionDetection[]>([]);
  const [detectionMsg, setDetectionMsg] = useState('');
  const [detectionLoading, setDetectionLoading] = useState(false);
  const [activeDetectionJobDiagramId, setActiveDetectionJobDiagramId] = useState<string | null>(null);
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(null);
  const [detectionClassFilter, setDetectionClassFilter] = useState('');
  const [detectionSourceFilter, setDetectionSourceFilter] = useState<'all' | 'auto' | 'manual' | 'corrected'>('all');
  const [detectionMinConfidence, setDetectionMinConfidence] = useState('');
  const [detectionSortField, setDetectionSortField] = useState<DetectionSortField>('confidence');
  const [detectionSortDir, setDetectionSortDir] = useState<DetectionSortDir>('desc');
  const [drawMode, setDrawMode] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
  const [drawDraft, setDrawDraft] = useState<DrawBox | null>(null);
  const [manualClassName, setManualClassName] = useState('manual_component');
  const [savingManual, setSavingManual] = useState(false);
  const [editingDetection, setEditingDetection] = useState<Partial<VisionDetection> | null>(null);
  const [savingDetectionEdit, setSavingDetectionEdit] = useState(false);
  const [configs, setConfigs] = useState<VisionConfigLite[]>([]);
  const [selectedConfigId, setSelectedConfigId] = useState('');
  const [applyingConfig, setApplyingConfig] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(920);
  const [canvasScale, setCanvasScale] = useState(1);
  const [canvasPos, setCanvasPos] = useState({ x: 0, y: 0 });
  const [canvasImage, setCanvasImage] = useState<HTMLImageElement | null>(null);
  const [canvasImageSize, setCanvasImageSize] = useState({ width: 1280, height: 720 });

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
      void (async () => {
        await fetchProject();
        await fetchDiagrams();
        const cRes = await api.get('/v1/vision/configs');
        if (cRes.ok) {
          const d = await cRes.json();
          const rows = (d.configs ?? []) as VisionConfigLite[];
          setConfigs(rows);
          if (!selectedConfigId && rows.length) {
            const preferred = rows.find((x) => x.diagram_type === (project?.diagram_type || '')) || rows[0];
            setSelectedConfigId(preferred.id);
          }
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const fetchDetections = async (diagram: VisionDiagram) => {
    setSelectedDiagram(diagram);
    setDetectionLoading(true);
    setActiveTab('analysis');
    try {
      const res = await api.get(`/v1/vision/projects/${projectId}/diagrams/${diagram.id}/detections`);
      if (res.ok) {
        const data = await res.json();
        setDetections((data.detections ?? []) as VisionDetection[]);
        setSelectedDetectionId(null);
      } else {
        setDetections([]);
        setSelectedDetectionId(null);
      }
    } finally {
      setDetectionLoading(false);
    }
  };

  const runDetect = async (diagram: VisionDiagram) => {
    setSelectedDiagram(diagram);
    setDetecting(true);
    setDetectionMsg('');
    setActiveTab('analysis');
    try {
      const res = await api.post(`/v1/vision/projects/${projectId}/diagrams/${diagram.id}/detect/queue`, {});
      const data = await res.json();
      if (res.status === 202 || res.ok) {
        setDetectionMsg(data.message || 'Detection job started. Status will refresh automatically.');
        setActiveDetectionJobDiagramId(diagram.id);
        await fetchDiagrams();
      } else {
        setDetectionMsg(data.error || 'Detection failed.');
      }
    } finally {
      setDetecting(false);
    }
  };

  const runReprocess = async (diagram: VisionDiagram, includeOcr: boolean) => {
    setSelectedDiagram(diagram);
    setDetecting(true);
    setDetectionMsg('');
    setActiveTab('analysis');
    try {
      const res = await api.post(`/v1/vision/projects/${projectId}/diagrams/${diagram.id}/reprocess`, {
        include_ocr: includeOcr,
      });
      const data = await res.json();
      if (res.status === 202 || res.ok) {
        setDetectionMsg(data.message || 'Reprocess job started. Status will refresh automatically.');
        setActiveDetectionJobDiagramId(diagram.id);
        await fetchDiagrams();
      } else {
        setDetectionMsg(data.error || 'Reprocess failed.');
      }
    } finally {
      setDetecting(false);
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

  const detectStatusBadge = (status: string) => {
    switch (status) {
      case 'completed': return <Badge variant="outline" className="text-green-600 border-green-600/30">Detection Done</Badge>;
      case 'processing': return <Badge variant="outline" className="text-blue-500 border-blue-500/30"><Loader2 className="h-3 w-3 mr-1 animate-spin" />Detecting</Badge>;
      case 'failed': return <Badge variant="outline" className="text-red-500 border-red-500/30"><AlertCircle className="h-3 w-3 mr-1" />Detection Failed</Badge>;
      default: return <Badge variant="outline" className="text-muted-foreground">Pending</Badge>;
    }
  };

  useEffect(() => {
    const hasProcessing = diagrams.some((d) => d.processing_status === 'processing');
    if (!hasProcessing && !activeDetectionJobDiagramId) return;

    const timer = setInterval(() => {
      void (async () => {
        await fetchDiagrams();
      })();
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagrams, activeDetectionJobDiagramId]);

  useEffect(() => {
    if (!activeDetectionJobDiagramId) return;
    const latest = diagrams.find((d) => d.id === activeDetectionJobDiagramId);
    if (!latest) return;
    if (latest.processing_status === 'completed' || latest.processing_status === 'failed') {
      setActiveDetectionJobDiagramId(null);
      if (selectedDiagram?.id === latest.id) {
        void fetchDetections(latest);
      }
      if (latest.processing_status === 'completed') {
        setDetectionMsg(`Detection completed: ${latest.detection_count ?? 0} rows.`);
      } else {
        setDetectionMsg('Detection finished with failure. Check status and retry.');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagrams, activeDetectionJobDiagramId, selectedDiagram?.id]);

  useEffect(() => {
    if (!selectedDiagram) {
      setCanvasImage(null);
      return;
    }
    const img = new window.Image();
    img.src = `${API_BASE_URL}/v1/vision/projects/${projectId}/diagrams/${selectedDiagram.id}/image`;
    img.onload = () => {
      setCanvasImage(img);
      setCanvasImageSize({ width: img.naturalWidth || 1280, height: img.naturalHeight || 720 });
      setCanvasScale(1);
      setCanvasPos({ x: 0, y: 0 });
    };
    img.onerror = () => {
      setCanvasImage(null);
    };
  }, [projectId, selectedDiagram]);

  useEffect(() => {
    const recalc = () => {
      if (!canvasWrapRef.current) return;
      setCanvasWidth(Math.max(320, canvasWrapRef.current.clientWidth));
    };
    recalc();
    window.addEventListener('resize', recalc);
    return () => window.removeEventListener('resize', recalc);
  }, []);

  const canvasHeight = Math.max(280, Math.round(canvasWidth * 0.6));
  const fitScale = Math.min(canvasWidth / canvasImageSize.width, canvasHeight / canvasImageSize.height);
  const drawScale = fitScale * canvasScale;
  const drawOffsetX = (canvasWidth - canvasImageSize.width * drawScale) / 2 + canvasPos.x;
  const drawOffsetY = (canvasHeight - canvasImageSize.height * drawScale) / 2 + canvasPos.y;
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const stageToNorm = (sx: number, sy: number) => ({
    x: clamp01((sx - drawOffsetX) / (canvasImageSize.width * drawScale)),
    y: clamp01((sy - drawOffsetY) / (canvasImageSize.height * drawScale)),
  });
  const drawDraftPixels = drawDraft
    ? {
        x: drawOffsetX + drawDraft.x1 * canvasImageSize.width * drawScale,
        y: drawOffsetY + drawDraft.y1 * canvasImageSize.height * drawScale,
        w: Math.max(1, (drawDraft.x2 - drawDraft.x1) * canvasImageSize.width * drawScale),
        h: Math.max(1, (drawDraft.y2 - drawDraft.y1) * canvasImageSize.height * drawScale),
      }
    : null;
  const filteredDetections = detections
    .filter((d) => {
      if (detectionClassFilter.trim()) {
        const q = detectionClassFilter.trim().toLowerCase();
        const hay = `${d.class_name} ${d.class_category || ''} ${d.label_text || ''} ${d.tag_number || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (detectionSourceFilter !== 'all' && (d.detection_source || 'auto') !== detectionSourceFilter) return false;
      if (detectionMinConfidence.trim()) {
        const min = Number(detectionMinConfidence);
        if (Number.isFinite(min) && Number(d.confidence ?? 0) < min) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dir = detectionSortDir === 'asc' ? 1 : -1;
      if (detectionSortField === 'confidence') {
        return (Number(a.confidence ?? 0) - Number(b.confidence ?? 0)) * dir;
      }
      if (detectionSortField === 'class_name') {
        return String(a.class_name || '').localeCompare(String(b.class_name || '')) * dir;
      }
      return String(a.detection_source || 'auto').localeCompare(String(b.detection_source || 'auto')) * dir;
    });
  const selectedDetection = filteredDetections.find((d) => d.id === selectedDetectionId) || null;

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
          { id: 'analysis' as Tab, label: 'Analysis', icon: Sparkles },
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
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">
                        Detections: {diagram.detection_count ?? 0}
                      </span>
                      {detectStatusBadge(diagram.processing_status)}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 pt-1 border-t">
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => fetchOcr(diagram)}>
                      <FileText className="h-3 w-3 mr-1" />OCR
                    </Button>
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => runDetect(diagram)} disabled={detecting}>
                      {detecting && selectedDiagram?.id === diagram.id ? (
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      ) : (
                        <Play className="h-3 w-3 mr-1" />
                      )}
                      Detect
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => runReprocess(diagram, false)}
                      disabled={detecting}
                    >
                      <RotateCw className="h-3 w-3 mr-1" />
                      Reprocess
                    </Button>
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => fetchDetections(diagram)}>
                      <Sparkles className="h-3 w-3 mr-1" />Results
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

      {activeTab === 'analysis' && (
        <div className="space-y-4">
          {selectedDiagram ? (
            <>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span className="text-sm font-medium">{selectedDiagram.original_filename}</span>
                  <Badge variant="outline">{filteredDetections.length} / {detections.length} detections</Badge>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    className="h-8 rounded-md border bg-background px-2 text-xs min-w-[220px]"
                    value={selectedConfigId}
                    onChange={(e) => setSelectedConfigId(e.target.value)}
                  >
                    {configs.length === 0 ? <option value="">No configs</option> : null}
                    {configs.map((cfg) => (
                      <option key={cfg.id} value={cfg.id}>
                        {cfg.name} ({cfg.diagram_type})
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!selectedConfigId || !selectedDiagram || applyingConfig}
                    onClick={async () => {
                      if (!selectedConfigId || !selectedDiagram) return;
                      setApplyingConfig(true);
                      try {
                        const r = await api.post(
                          `/v1/vision/projects/${projectId}/diagrams/${selectedDiagram.id}/apply-config/${selectedConfigId}`,
                          { mode: 'first_match' }
                        );
                        const d = await r.json();
                        if (r.ok) {
                          setDetectionMsg(`Applied config rules to ${d.updated ?? 0} detections.`);
                          await fetchDetections(selectedDiagram);
                        } else {
                          setDetectionMsg(d.error || 'Applying config failed.');
                        }
                      } finally {
                        setApplyingConfig(false);
                      }
                    }}
                  >
                    {applyingConfig ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : null}
                    Apply config rules
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => runDetect(selectedDiagram)} disabled={detecting}>
                    {detecting ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Play className="h-3 w-3 mr-1" />}
                    {detecting ? 'Running…' : 'Queue detection'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => runReprocess(selectedDiagram, true)}
                    disabled={detecting}
                  >
                    {detecting ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <RotateCw className="h-3 w-3 mr-1" />}
                    Reprocess + OCR
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => fetchDetections(selectedDiagram)} disabled={detectionLoading}>
                    {detectionLoading ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : null}
                    Refresh
                  </Button>
                </div>
              </div>
              {detectionMsg ? <p className="text-xs text-muted-foreground">{detectionMsg}</p> : null}
              <div className="rounded-lg border bg-card p-3">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-2">
                  <input
                    className="h-8 rounded-md border bg-background px-2 text-xs"
                    placeholder="Filter class/tag/label..."
                    value={detectionClassFilter}
                    onChange={(e) => setDetectionClassFilter(e.target.value)}
                  />
                  <select
                    className="h-8 rounded-md border bg-background px-2 text-xs"
                    value={detectionSourceFilter}
                    onChange={(e) => setDetectionSourceFilter(e.target.value as typeof detectionSourceFilter)}
                  >
                    <option value="all">All sources</option>
                    <option value="auto">auto</option>
                    <option value="manual">manual</option>
                    <option value="corrected">corrected</option>
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    className="h-8 rounded-md border bg-background px-2 text-xs"
                    placeholder="Min conf (0-1)"
                    value={detectionMinConfidence}
                    onChange={(e) => setDetectionMinConfidence(e.target.value)}
                  />
                  <select
                    className="h-8 rounded-md border bg-background px-2 text-xs"
                    value={detectionSortField}
                    onChange={(e) => setDetectionSortField(e.target.value as DetectionSortField)}
                  >
                    <option value="confidence">Sort: confidence</option>
                    <option value="class_name">Sort: class</option>
                    <option value="detection_source">Sort: source</option>
                  </select>
                  <select
                    className="h-8 rounded-md border bg-background px-2 text-xs"
                    value={detectionSortDir}
                    onChange={(e) => setDetectionSortDir(e.target.value as DetectionSortDir)}
                  >
                    <option value="desc">Desc</option>
                    <option value="asc">Asc</option>
                  </select>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs"
                    onClick={() => {
                      setDetectionClassFilter('');
                      setDetectionSourceFilter('all');
                      setDetectionMinConfidence('');
                      setDetectionSortField('confidence');
                      setDetectionSortDir('desc');
                    }}
                  >
                    Clear filters
                  </Button>
                </div>
              </div>
              {detectionLoading ? (
                <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading detections...
                </div>
              ) : filteredDetections.length === 0 ? (
                <div className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">
                  No detections match current filters.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                  <div className="lg:col-span-3 rounded-lg border bg-card p-2">
                    <div className="flex items-center justify-between px-1 py-1">
                      <p className="text-xs text-muted-foreground">
                        Canvas preview ({drawMode ? 'draw mode: drag to create manual detection box' : 'wheel to zoom, drag to pan'})
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          className="h-7 rounded-md border bg-background px-2 text-xs w-[160px]"
                          value={manualClassName}
                          onChange={(e) => setManualClassName(e.target.value)}
                          placeholder="manual class"
                          disabled={!drawMode}
                        />
                        <Button
                          size="sm"
                          variant={drawMode ? 'default' : 'outline'}
                          className="h-7 text-xs"
                          onClick={() => {
                            setDrawMode((v) => !v);
                            setDrawing(false);
                            setDrawStart(null);
                            setDrawDraft(null);
                          }}
                          disabled={savingManual}
                        >
                          {drawMode ? 'Exit draw' : 'Draw manual box'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => {
                            setCanvasScale(1);
                            setCanvasPos({ x: 0, y: 0 });
                            setDrawing(false);
                            setDrawStart(null);
                            setDrawDraft(null);
                          }}
                        >
                          Reset view
                        </Button>
                      </div>
                    </div>
                    <div ref={canvasWrapRef} className="w-full">
                      <Stage
                        width={canvasWidth}
                        height={canvasHeight}
                        draggable={!drawMode}
                        onDragEnd={(e) => setCanvasPos({ x: e.target.x(), y: e.target.y() })}
                        onWheel={(e) => {
                          e.evt.preventDefault();
                          const next = e.evt.deltaY > 0 ? canvasScale * 0.9 : canvasScale * 1.1;
                          setCanvasScale(Math.max(0.4, Math.min(4, next)));
                        }}
                        onMouseDown={(e: any) => {
                          if (!drawMode || !canvasImage) return;
                          const p = e.target.getStage()?.getPointerPosition();
                          if (!p) return;
                          const s = stageToNorm(p.x, p.y);
                          setDrawing(true);
                          setDrawStart({ x: s.x, y: s.y });
                          setDrawDraft({ x1: s.x, y1: s.y, x2: s.x, y2: s.y });
                        }}
                        onMouseMove={(e: any) => {
                          if (!drawMode || !drawing || !drawStart) return;
                          const p = e.target.getStage()?.getPointerPosition();
                          if (!p) return;
                          const c = stageToNorm(p.x, p.y);
                          setDrawDraft({
                            x1: Math.min(drawStart.x, c.x),
                            y1: Math.min(drawStart.y, c.y),
                            x2: Math.max(drawStart.x, c.x),
                            y2: Math.max(drawStart.y, c.y),
                          });
                        }}
                        onMouseUp={async () => {
                          if (!drawMode || !drawing || !drawDraft || !selectedDiagram) return;
                          setDrawing(false);
                          setDrawStart(null);
                          const w = drawDraft.x2 - drawDraft.x1;
                          const h = drawDraft.y2 - drawDraft.y1;
                          if (w < 0.01 || h < 0.01) {
                            setDrawDraft(null);
                            setDetectionMsg('Manual box too small. Draw a larger area.');
                            return;
                          }
                          setSavingManual(true);
                          try {
                            const res = await api.post(
                              `/v1/vision/projects/${projectId}/diagrams/${selectedDiagram.id}/detections`,
                              {
                                class_name: (manualClassName || 'manual_component').trim(),
                                confidence: 0.99,
                                bbox: drawDraft,
                              }
                            );
                            const data = await res.json();
                            if (res.ok) {
                              setDetectionMsg(`Manual detection added (${data.detection_id || 'ok'}).`);
                              await fetchDetections(selectedDiagram);
                              await fetchDiagrams();
                            } else {
                              setDetectionMsg(data.error || 'Failed to add manual detection.');
                            }
                          } finally {
                            setSavingManual(false);
                            setDrawDraft(null);
                          }
                        }}
                      >
                        <Layer>
                          {canvasImage ? (
                            <KonvaImage
                              image={canvasImage}
                              x={drawOffsetX}
                              y={drawOffsetY}
                              width={canvasImageSize.width * drawScale}
                              height={canvasImageSize.height * drawScale}
                            />
                          ) : null}
                          {filteredDetections.map((d, idx) => {
                            const b = d.bbox;
                            if (!b) return null;
                            const x = drawOffsetX + b.x1 * canvasImageSize.width * drawScale;
                            const y = drawOffsetY + b.y1 * canvasImageSize.height * drawScale;
                            const w = Math.max(2, (b.x2 - b.x1) * canvasImageSize.width * drawScale);
                            const h = Math.max(2, (b.y2 - b.y1) * canvasImageSize.height * drawScale);
                            const active = selectedDetectionId === d.id;
                            return (
                              <Rect
                                key={d.id}
                                x={x}
                                y={y}
                                width={w}
                                height={h}
                                stroke={active ? '#22c55e' : '#38bdf8'}
                                strokeWidth={active ? 3 : 2}
                                onClick={() => setSelectedDetectionId(d.id)}
                              />
                            );
                          })}
                          {filteredDetections.map((d, idx) => {
                            const b = d.bbox;
                            if (!b) return null;
                            const x = drawOffsetX + b.x1 * canvasImageSize.width * drawScale;
                            const y = drawOffsetY + b.y1 * canvasImageSize.height * drawScale;
                            const active = selectedDetectionId === d.id;
                            return (
                              <Text
                                key={`${d.id}-label`}
                                x={x}
                                y={Math.max(0, y - 14)}
                                text={`${idx + 1}. ${d.class_name}`}
                                fontSize={10}
                                fill={active ? '#22c55e' : '#38bdf8'}
                              />
                            );
                          })}
                          {drawDraftPixels ? (
                            <Rect
                              x={drawDraftPixels.x}
                              y={drawDraftPixels.y}
                              width={drawDraftPixels.w}
                              height={drawDraftPixels.h}
                              stroke="#f59e0b"
                              dash={[4, 4]}
                              strokeWidth={2}
                            />
                          ) : null}
                        </Layer>
                      </Stage>
                    </div>
                  </div>
                  <div className="lg:col-span-2 overflow-x-auto rounded-lg border bg-card">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b bg-muted/40 text-left">
                          <th className="p-2">Class</th>
                          <th className="p-2">Category</th>
                          <th className="p-2">Label</th>
                          <th className="p-2">Tag</th>
                          <th className="p-2">Confidence</th>
                          <th className="p-2">Source</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDetections.map((d) => (
                          <tr
                            key={d.id}
                            className={`border-b border-border/60 last:border-0 cursor-pointer ${
                              selectedDetectionId === d.id ? 'bg-primary/10' : ''
                            }`}
                            onClick={() => {
                              setSelectedDetectionId(d.id);
                              setEditingDetection({
                                id: d.id,
                                class_name: d.class_name,
                                class_category: d.class_category || '',
                                confidence: Number(d.confidence ?? 0),
                                label_text: d.label_text || '',
                                tag_number: d.tag_number || '',
                                verified: d.verified ?? 0,
                              });
                            }}
                          >
                            <td className="p-2 font-medium">{d.class_name}</td>
                            <td className="p-2 text-muted-foreground">{d.class_category || '—'}</td>
                            <td className="p-2">{d.label_text || '—'}</td>
                            <td className="p-2 font-mono">{d.tag_number || '—'}</td>
                            <td className="p-2">{Number(d.confidence ?? 0).toFixed(2)}</td>
                            <td className="p-2">{d.detection_source || 'auto'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {selectedDetection ? (
                <div className="rounded-lg border bg-card p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold">Edit Detection</h4>
                    <Badge variant="outline">{selectedDetection.id}</Badge>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <input
                      className="h-8 rounded-md border bg-background px-2 text-xs"
                      placeholder="class_name"
                      value={String(editingDetection?.class_name ?? '')}
                      onChange={(e) => setEditingDetection((prev) => ({ ...(prev || {}), class_name: e.target.value }))}
                    />
                    <input
                      className="h-8 rounded-md border bg-background px-2 text-xs"
                      placeholder="class_category"
                      value={String(editingDetection?.class_category ?? '')}
                      onChange={(e) => setEditingDetection((prev) => ({ ...(prev || {}), class_category: e.target.value }))}
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="1"
                      className="h-8 rounded-md border bg-background px-2 text-xs"
                      placeholder="confidence"
                      value={String(editingDetection?.confidence ?? '')}
                      onChange={(e) => setEditingDetection((prev) => ({ ...(prev || {}), confidence: Number(e.target.value) }))}
                    />
                    <input
                      className="h-8 rounded-md border bg-background px-2 text-xs"
                      placeholder="label_text"
                      value={String(editingDetection?.label_text ?? '')}
                      onChange={(e) => setEditingDetection((prev) => ({ ...(prev || {}), label_text: e.target.value }))}
                    />
                    <input
                      className="h-8 rounded-md border bg-background px-2 text-xs"
                      placeholder="tag_number"
                      value={String(editingDetection?.tag_number ?? '')}
                      onChange={(e) => setEditingDetection((prev) => ({ ...(prev || {}), tag_number: e.target.value }))}
                    />
                    <label className="h-8 rounded-md border bg-background px-2 text-xs flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(Number(editingDetection?.verified ?? 0))}
                        onChange={(e) =>
                          setEditingDetection((prev) => ({ ...(prev || {}), verified: e.target.checked ? 1 : 0 }))
                        }
                      />
                      Verified
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      disabled={!selectedDiagram || !selectedDetection || savingDetectionEdit}
                      onClick={async () => {
                        if (!selectedDiagram || !selectedDetection || !editingDetection) return;
                        setSavingDetectionEdit(true);
                        try {
                          const payload = {
                            class_name: String(editingDetection.class_name || selectedDetection.class_name),
                            class_category: String(editingDetection.class_category || ''),
                            confidence: Number(editingDetection.confidence ?? selectedDetection.confidence ?? 0),
                            label_text: String(editingDetection.label_text || ''),
                            tag_number: String(editingDetection.tag_number || ''),
                            verified: Number(editingDetection.verified ?? selectedDetection.verified ?? 0),
                          };
                          const res = await api.patch(
                            `/v1/vision/projects/${projectId}/diagrams/${selectedDiagram.id}/detections/${selectedDetection.id}`,
                            payload
                          );
                          const data = await res.json().catch(() => ({}));
                          if (res.ok) {
                            setDetectionMsg('Detection updated successfully.');
                            await fetchDetections(selectedDiagram);
                          } else {
                            setDetectionMsg(data.error || 'Failed to update detection.');
                          }
                        } finally {
                          setSavingDetectionEdit(false);
                        }
                      }}
                    >
                      {savingDetectionEdit ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : null}
                      Save changes
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (!selectedDetection) return;
                        setEditingDetection({
                          id: selectedDetection.id,
                          class_name: selectedDetection.class_name,
                          class_category: selectedDetection.class_category || '',
                          confidence: Number(selectedDetection.confidence ?? 0),
                          label_text: selectedDetection.label_text || '',
                          tag_number: selectedDetection.tag_number || '',
                          verified: selectedDetection.verified ?? 0,
                        });
                      }}
                    >
                      Reset
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Sparkles className="h-12 w-12 text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground">Select a diagram and run detection from the Diagrams tab.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
