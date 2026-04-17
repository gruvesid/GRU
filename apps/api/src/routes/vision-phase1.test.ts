import { describe, expect, it, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';

type ProjectRow = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  icon: string;
  diagram_type: string;
  status: string;
};

type DiagramRow = {
  id: string;
  project_id: string;
  ocr_text: string | null;
  ocr_status: 'pending' | 'processing' | 'completed' | 'failed';
};

const state = vi.hoisted(() => ({
  projects: [] as ProjectRow[],
  diagrams: [] as DiagramRow[],
}));

const queryMock = vi.hoisted(() => vi.fn(async (sql: string, params: unknown[] = []) => {
  const s = sql.replace(/\s+/g, ' ').trim();

  if (s.startsWith('INSERT INTO vision_projects')) {
    state.projects.push({
      id: String(params[0]),
      user_id: String(params[1]),
      name: String(params[2]),
      description: (params[3] as string) ?? null,
      icon: String(params[4] ?? '📐'),
      diagram_type: String(params[5] ?? 'general'),
      status: 'active',
    });
    return { rows: [] };
  }
  if (s.startsWith('SELECT * FROM vision_projects WHERE id = ?')) {
    const id = String(params[0]);
    return { rows: state.projects.filter((p) => p.id === id) };
  }
  if (s.includes('FROM vision_projects p') && s.includes('WHERE p.user_id = ? AND p.status !=')) {
    const userId = String(params[0]);
    return { rows: state.projects.filter((p) => p.user_id === userId && p.status !== 'deleted') };
  }
  if (s.includes('FROM vision_projects p WHERE p.id = ? AND p.user_id = ? AND p.status !=')) {
    const id = String(params[0]);
    const userId = String(params[1]);
    return { rows: state.projects.filter((p) => p.id === id && p.user_id === userId && p.status !== 'deleted') };
  }
  if (s.startsWith('SELECT id FROM vision_projects WHERE id = ? AND user_id = ?')) {
    const id = String(params[0]);
    const userId = String(params[1]);
    return { rows: state.projects.filter((p) => p.id === id && p.user_id === userId) };
  }
  if (s.startsWith('UPDATE vision_projects SET status =')) {
    const id = String(params[0]);
    const p = state.projects.find((x) => x.id === id);
    if (p) p.status = 'deleted';
    return { rows: [] };
  }
  if (s.startsWith('UPDATE vision_projects SET ') && s.includes('WHERE id = ?')) {
    const id = String(params[params.length - 1]);
    const p = state.projects.find((x) => x.id === id);
    if (p && params.length >= 2) p.name = String(params[0]);
    return { rows: [] };
  }
  if (s.startsWith('INSERT INTO vision_audit_log')) return { rows: [] };
  if (s.startsWith('SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status !=')) {
    const id = String(params[0]);
    const userId = String(params[1]);
    return { rows: state.projects.filter((p) => p.id === id && p.user_id === userId && p.status !== 'deleted') };
  }
  if (s.startsWith('SELECT ocr_text, ocr_status FROM vision_diagrams WHERE id = ? AND project_id = ?')) {
    const diagramId = String(params[0]);
    const projectId = String(params[1]);
    return { rows: state.diagrams.filter((d) => d.id === diagramId && d.project_id === projectId) };
  }
  return { rows: [] };
}));

vi.mock('../services/database', () => ({
  query: queryMock,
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

describe('Vision Phase 1 API regression', () => {
  const app = new Hono().route('/v1', vision);

  beforeEach(() => {
    state.projects = [];
    state.diagrams = [];
    queryMock.mockClear();
  });

  it('supports project CRUD lifecycle', async () => {
    const create = await app.request('/v1/vision/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'P&ID Batch 1', diagram_type: 'pid' }),
    });
    expect(create.status).toBe(201);
    const created = await create.json();
    expect(created.project.name).toBe('P&ID Batch 1');

    const list = await app.request('/v1/vision/projects');
    expect(list.status).toBe(200);
    const listed = await list.json();
    expect(listed.projects).toHaveLength(1);

    const projectId = String(created.project.id);
    const get = await app.request(`/v1/vision/projects/${projectId}`);
    expect(get.status).toBe(200);

    const patch = await app.request(`/v1/vision/projects/${projectId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'P&ID Batch 1 Updated' }),
    });
    expect(patch.status).toBe(200);
    const patched = await patch.json();
    expect(patched.project.name).toBe('P&ID Batch 1 Updated');

    const del = await app.request(`/v1/vision/projects/${projectId}`, { method: 'DELETE' });
    expect(del.status).toBe(200);

    const missing = await app.request(`/v1/vision/projects/${projectId}`);
    expect(missing.status).toBe(404);
  });

  it('rejects upload with unsupported extension', async () => {
    state.projects.push({
      id: 'p1',
      user_id: 'u1',
      name: 'Upload test',
      description: null,
      icon: '📐',
      diagram_type: 'general',
      status: 'active',
    });
    const fd = new FormData();
    fd.append('files', new File(['dummy'], 'malware.exe', { type: 'application/octet-stream' }));

    const res = await app.request('/v1/vision/projects/p1/diagrams/upload', {
      method: 'POST',
      body: fd as any,
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(String(body.error)).toContain('not supported');
  });

  it('rejects upload larger than max file size', async () => {
    state.projects.push({
      id: 'p2',
      user_id: 'u1',
      name: 'Big upload test',
      description: null,
      icon: '📐',
      diagram_type: 'general',
      status: 'active',
    });
    const file = new File([new Uint8Array(50 * 1024 * 1024 + 8)], 'huge.pdf', { type: 'application/pdf' });
    const fd = new FormData();
    fd.append('files', file);

    const res = await app.request('/v1/vision/projects/p2/diagrams/upload', {
      method: 'POST',
      body: fd as any,
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(String(body.error)).toContain('exceeds maximum size');
  });

  it('returns OCR status contract values for a diagram', async () => {
    state.projects.push({
      id: 'p3',
      user_id: 'u1',
      name: 'OCR test',
      description: null,
      icon: '📐',
      diagram_type: 'general',
      status: 'active',
    });
    state.diagrams.push({
      id: 'd1',
      project_id: 'p3',
      ocr_text: null,
      ocr_status: 'pending',
    });

    const pending = await app.request('/v1/vision/projects/p3/diagrams/d1/ocr');
    expect(pending.status).toBe(200);
    const pBody = await pending.json();
    expect(pBody.ocr_status).toBe('pending');

    state.diagrams[0].ocr_status = 'completed';
    state.diagrams[0].ocr_text = 'PUMP-101';
    const done = await app.request('/v1/vision/projects/p3/diagrams/d1/ocr');
    const dBody = await done.json();
    expect(dBody.ocr_status).toBe('completed');
    expect(dBody.ocr_text).toContain('PUMP-101');
  });
});
