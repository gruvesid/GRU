import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import fs from 'fs';
import path from 'path';

type Project = { id: string; user_id: string; diagram_type: string; status: string };
type Diagram = { id: string; project_id: string; stored_filename: string; detection_count: number; processing_status: string; ocr_text?: string; metadata?: string };
type Detection = {
  id: string;
  diagram_id: string;
  project_id: string;
  user_id: string;
  class_name: string;
  class_category: string | null;
  confidence: number;
  bbox_json: string;
  label_text: string | null;
  tag_number: string | null;
  detection_source: string;
  model_used: string | null;
  verified: number;
  created_at: string;
};

const store = vi.hoisted(() => ({
  projects: [] as Project[],
  diagrams: [] as Diagram[],
  detections: [] as Detection[],
}));

const queryMock = vi.hoisted(() => vi.fn(async (sql: string, params: unknown[] = []) => {
  const s = sql.replace(/\s+/g, ' ').trim();

  if (s.includes('SELECT id, diagram_type FROM vision_projects') && s.includes('WHERE id = ?') && s.includes('user_id = ?')) {
    const [projectId, userId] = [String(params[0]), String(params[1])];
    return { rows: store.projects.filter((p) => p.id === projectId && p.user_id === userId && p.status !== 'deleted') };
  }
  if (s.includes('SELECT id FROM vision_projects') && s.includes('WHERE id = ?') && s.includes('user_id = ?')) {
    const [projectId, userId] = [String(params[0]), String(params[1])];
    return { rows: store.projects.filter((p) => p.id === projectId && p.user_id === userId && p.status !== 'deleted') };
  }
  if (s.includes('SELECT stored_filename FROM vision_diagrams') && s.includes('WHERE id = ?') && s.includes('project_id = ?')) {
    const [diagramId, projectId] = [String(params[0]), String(params[1])];
    return { rows: store.diagrams.filter((d) => d.id === diagramId && d.project_id === projectId) };
  }
  if (s.startsWith('UPDATE vision_diagrams SET processing_status =')) {
    const id = String(params[0]);
    const d = store.diagrams.find((x) => x.id === id);
    if (d) d.processing_status = 'processing';
    return { rows: [] };
  }
  if (s.startsWith('DELETE FROM vision_detections WHERE diagram_id = ?')) {
    const diagramId = String(params[0]);
    store.detections = store.detections.filter((d) => d.diagram_id !== diagramId);
    return { rows: [] };
  }
  if (s.startsWith('SELECT ocr_text, metadata FROM vision_diagrams WHERE id = ? LIMIT 1')) {
    const id = String(params[0]);
    return { rows: store.diagrams.filter((d) => d.id === id) };
  }
  if (s.startsWith('INSERT INTO vision_detections')) {
    store.detections.push({
      id: String(params[0]),
      diagram_id: String(params[1]),
      project_id: String(params[2]),
      user_id: String(params[3]),
      class_name: String(params[4]),
      class_category: (params[5] as string) ?? null,
      confidence: Number(params[6]),
      bbox_json: String(params[7] || '{}'),
      label_text: (params[8] as string) ?? null,
      tag_number: (params[9] as string) ?? null,
      detection_source: s.includes("'manual'") ? 'manual' : 'auto',
      model_used: (params[10] as string) ?? null,
      verified: s.includes(' 1, ') ? 1 : 0,
      created_at: new Date().toISOString(),
    });
    return { rows: [] };
  }
  if (s.includes("UPDATE vision_diagrams") && s.includes("processing_status = 'completed'") && s.includes('detection_count = ?')) {
    const count = Number(params[0]);
    const id = String(params[1]);
    const d = store.diagrams.find((x) => x.id === id);
    if (d) {
      d.processing_status = 'completed';
      d.detection_count = count;
    }
    return { rows: [] };
  }
  if (s.startsWith('SELECT detection_count, processing_status FROM vision_diagrams WHERE id = ?')) {
    const id = String(params[0]);
    return { rows: store.diagrams.filter((d) => d.id === id) };
  }
  if (s.startsWith('SELECT id, diagram_id, class_name')) {
    const diagramId = String(params[0]);
    return { rows: store.detections.filter((d) => d.diagram_id === diagramId) };
  }
  if (s.startsWith('UPDATE vision_diagrams SET detection_count = (SELECT COUNT(*) FROM vision_detections WHERE diagram_id = ?)')) {
    const diagramId = String(params[0]);
    const target = String(params[1]);
    const d = store.diagrams.find((x) => x.id === target);
    if (d) d.detection_count = store.detections.filter((x) => x.diagram_id === diagramId).length;
    return { rows: [] };
  }
  if (s.startsWith('SELECT id FROM vision_detections WHERE id = ? AND diagram_id = ?')) {
    const [id, diagramId] = [String(params[0]), String(params[1])];
    return { rows: store.detections.filter((d) => d.id === id && d.diagram_id === diagramId) };
  }
  if (s.startsWith('UPDATE vision_detections SET ')) {
    const id = String(params[params.length - 1]);
    const d = store.detections.find((x) => x.id === id);
    if (d && params.length > 1) {
      d.class_name = String(params[0]);
      d.confidence = Number(params[1]);
    }
    return { rows: [] };
  }
  if (s.startsWith('DELETE FROM vision_detections WHERE id = ? AND diagram_id = ?')) {
    const [id, diagramId] = [String(params[0]), String(params[1])];
    store.detections = store.detections.filter((d) => !(d.id === id && d.diagram_id === diagramId));
    return { rows: [] };
  }
  if (s.startsWith('INSERT INTO vision_audit_log')) return { rows: [] };
  return { rows: [] };
}));

vi.mock('../services/database', () => ({ query: queryMock }));

vi.mock('../services/vision/vision-process-queue', () => ({
  enqueueVisionProcessJob: vi.fn(async (job: { diagramId: string; projectId: string; userId: string; diagramType: string; includeOcr: boolean; auditAction: string }) => {
    const { executeVisionProcessJob } = await import('../services/vision/diagram-processing');
    await executeVisionProcessJob(job);
    return { via: 'direct' as const };
  }),
}));

vi.mock('../middleware/auth', () => ({
  authMiddleware: async (c: any, next: any) => {
    c.set('user', { id: 'u1', email: 'test@gruve.ai', name: 'Tester', role: 'user' });
    await next();
  },
  requirePermission: () => async (_c: any, next: any) => {
    await next();
  },
}));

import vision from './vision';

describe('Vision Phase 2 MVP routes', () => {
  const app = new Hono().route('/v1', vision);

  beforeEach(() => {
    queryMock.mockClear();
    store.projects = [{ id: 'p1', user_id: 'u1', diagram_type: 'pid', status: 'active' }];
    store.diagrams = [{
      id: 'd1',
      project_id: 'p1',
      stored_filename: 'd1.png',
      detection_count: 0,
      processing_status: 'pending',
      ocr_text: 'PUMP P-101',
      metadata: '{}',
    }];
    store.detections = [];
    const visionDataDir = path.join(process.cwd(), 'data', 'vision', 'p1');
    fs.mkdirSync(visionDataDir, { recursive: true });
    fs.writeFileSync(path.join(visionDataDir, 'd1.png'), Buffer.from('dummy-image'));
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({
        model_used: 'llm_vision_v1',
        detections: [
          {
            class_name: 'pump',
            class_category: 'equipment',
            confidence: 0.88,
            bbox: { x1: 10, y1: 20, x2: 40, y2: 70 },
            label_text: 'P-101',
            tag_number: 'P-101',
          },
        ],
      }),
      text: async () => '',
    })) as any);
  });

  it('runs detection and stores rows', async () => {
    const res = await app.request('/v1/vision/projects/p1/diagrams/d1/detect', { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Number(body.detection_count ?? 0)).toBeGreaterThanOrEqual(0);
    expect(['pending', 'processing', 'completed']).toContain(String(body.processing_status));
    expect(store.detections.length).toBe(1);
  });

  it('queues async detection via detect/queue (202) and completes pipeline', async () => {
    store.detections = [];
    store.diagrams[0].processing_status = 'pending';
    store.diagrams[0].detection_count = 0;
    const res = await app.request('/v1/vision/projects/p1/diagrams/d1/detect/queue', { method: 'POST' });
    expect(res.status).toBe(202);
    const body = (await res.json()) as { ok?: boolean; queued?: boolean; mode?: string };
    expect(body.ok).toBe(true);
    expect(body.queued).toBe(true);
    expect(body.mode).toBe('direct');
    expect(store.detections.length).toBe(1);
  });

  it('accepts reprocess (202) with optional include_ocr in body', async () => {
    store.detections = [];
    store.diagrams[0].processing_status = 'pending';
    const res = await app.request('/v1/vision/projects/p1/diagrams/d1/reprocess', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ include_ocr: false }),
    });
    expect(res.status).toBe(202);
    const body = (await res.json()) as { ok?: boolean; include_ocr?: boolean };
    expect(body.ok).toBe(true);
    expect(body.include_ocr).toBe(false);
    expect(store.detections.length).toBe(1);
  });

  it('lists detections with parsed bbox', async () => {
    store.detections.push({
      id: 'det1',
      diagram_id: 'd1',
      project_id: 'p1',
      user_id: 'u1',
      class_name: 'valve',
      class_category: 'instrumentation',
      confidence: 0.75,
      bbox_json: JSON.stringify({ x1: 1, y1: 2, x2: 3, y2: 4 }),
      label_text: 'FV-101',
      tag_number: 'FV-101',
      detection_source: 'auto',
      model_used: 'llm_vision_v1',
      verified: 0,
      created_at: new Date().toISOString(),
    });
    const res = await app.request('/v1/vision/projects/p1/diagrams/d1/detections');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.detections).toHaveLength(1);
    expect(body.detections[0].bbox.x1).toBe(1);
  });

  it('supports manual detection create and delete', async () => {
    const add = await app.request('/v1/vision/projects/p1/diagrams/d1/detections', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        class_name: 'manual_valve',
        confidence: 0.99,
        bbox: { x1: 11, y1: 22, x2: 33, y2: 44 },
      }),
    });
    expect(add.status).toBe(201);
    const addBody = await add.json();
    expect(addBody.detection_id).toBeTruthy();

    const del = await app.request(`/v1/vision/projects/p1/diagrams/d1/detections/${addBody.detection_id}`, {
      method: 'DELETE',
    });
    expect(del.status).toBe(200);
  });
});
