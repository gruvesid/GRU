/**
 * Gruveon Vision — AI-powered engineering diagram intelligence.
 * Phase 1: Foundation — DB schema, project CRUD, file upload, diagram management.
 */
import { Hono } from 'hono';
import { authMiddleware, requirePermission } from '../middleware/auth';
import { query } from '../services/database';
import { randomUUID } from 'crypto';
import path from 'path';
import fs from 'fs';
import { VISION_UPLOAD_DIR, runVisionOcr, runVisionDetection } from '../services/vision/diagram-processing';
import { enqueueVisionProcessJob } from '../services/vision/vision-process-queue';

function ensureUploadDir(subDir?: string) {
  const dir = subDir ? path.join(VISION_UPLOAD_DIR, subDir) : VISION_UPLOAD_DIR;
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const vision = new Hono();

vision.use('*', authMiddleware);
const visionRead = requirePermission('vision:read');
const visionWrite = requirePermission('vision:write');

// ---------------------------------------------------------------------------
// DB Schema migrations — called once at server startup
// ---------------------------------------------------------------------------
export async function initVisionSchema() {
  // Projects
  await query(`
    CREATE TABLE IF NOT EXISTS vision_projects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      icon TEXT DEFAULT '📐',
      diagram_type TEXT DEFAULT 'general',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_vision_projects_user ON vision_projects(user_id)`);

  // Diagrams (uploaded files)
  await query(`
    CREATE TABLE IF NOT EXISTS vision_diagrams (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      stored_filename TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      page_number INTEGER DEFAULT 1,
      width INTEGER,
      height INTEGER,
      thumbnail_path TEXT,
      ocr_text TEXT,
      ocr_status TEXT NOT NULL DEFAULT 'pending',
      processing_status TEXT NOT NULL DEFAULT 'pending',
      detection_count INTEGER DEFAULT 0,
      metadata TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES vision_projects(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_vision_diagrams_project ON vision_diagrams(project_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_vision_diagrams_user ON vision_diagrams(user_id)`);

  // Detections (Phase 2 MVP)
  await query(`
    CREATE TABLE IF NOT EXISTS vision_detections (
      id TEXT PRIMARY KEY,
      diagram_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      class_name TEXT NOT NULL,
      class_category TEXT,
      confidence REAL NOT NULL DEFAULT 0,
      bbox_json TEXT NOT NULL DEFAULT '{}',
      label_text TEXT,
      tag_number TEXT,
      detection_source TEXT NOT NULL DEFAULT 'auto',
      model_used TEXT,
      verified INTEGER NOT NULL DEFAULT 0,
      metadata TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (diagram_id) REFERENCES vision_diagrams(id) ON DELETE CASCADE,
      FOREIGN KEY (project_id) REFERENCES vision_projects(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_vision_detections_diagram ON vision_detections(diagram_id, created_at DESC)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_vision_detections_project ON vision_detections(project_id, created_at DESC)`);

  // Phase 3 — Configs and rules
  await query(`
    CREATE TABLE IF NOT EXISTS vision_diagram_configs (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      diagram_type TEXT NOT NULL DEFAULT 'general',
      description TEXT,
      is_template INTEGER NOT NULL DEFAULT 0,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      detection_model TEXT DEFAULT 'llm_vision_v1',
      detection_model_path TEXT,
      ocr_engine TEXT DEFAULT 'paddleocr',
      llm_model TEXT DEFAULT 'gpt-4o',
      confidence_threshold REAL DEFAULT 0.5,
      symbol_definitions TEXT DEFAULT '[]',
      classification_map TEXT DEFAULT '{}',
      prompt_templates TEXT DEFAULT '{}',
      post_processing TEXT DEFAULT '{}',
      config TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES vision_projects(id) ON DELETE SET NULL
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_vision_diagram_configs_user ON vision_diagram_configs(user_id, updated_at DESC)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_vision_diagram_configs_project ON vision_diagram_configs(project_id, updated_at DESC)`);

  await query(`
    CREATE TABLE IF NOT EXISTS vision_detection_rules (
      id TEXT PRIMARY KEY,
      config_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      rule_type TEXT NOT NULL,
      condition_json TEXT NOT NULL DEFAULT '{}',
      action_json TEXT NOT NULL DEFAULT '{}',
      priority INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (config_id) REFERENCES vision_diagram_configs(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_vision_detection_rules_config ON vision_detection_rules(config_id, priority DESC)`);

  // Seed built-in templates idempotently.
  for (const cfg of BUILTIN_CONFIGS) {
    await query(
      `INSERT OR IGNORE INTO vision_diagram_configs
        (id, project_id, user_id, name, diagram_type, description, is_template, is_builtin, detection_model, ocr_engine, llm_model, confidence_threshold, symbol_definitions, classification_map, prompt_templates, post_processing, config)
       VALUES (?, NULL, '__builtin__', ?, ?, ?, 1, 1, ?, ?, ?, ?, ?, ?, ?, ?, '{}')`,
      [
        cfg.id,
        cfg.name,
        cfg.diagram_type,
        cfg.description,
        cfg.detection_model,
        cfg.ocr_engine,
        cfg.llm_model,
        cfg.confidence_threshold,
        JSON.stringify(cfg.symbol_definitions),
        JSON.stringify(cfg.classification_map),
        JSON.stringify(cfg.prompt_templates),
        JSON.stringify(cfg.post_processing),
      ]
    );
  }

  // Audit log
  await query(`
    CREATE TABLE IF NOT EXISTS vision_audit_log (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      project_id TEXT,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      details TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_vision_audit_project ON vision_audit_log(project_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_vision_audit_user ON vision_audit_log(user_id)`);

  console.log('[Vision] Schema initialized');
}

// Helper: write audit log
async function writeVisionAudit(
  userId: string,
  action: string,
  projectId?: string | null,
  targetType?: string,
  targetId?: string,
  details?: Record<string, unknown>
) {
  await query(
    `INSERT INTO vision_audit_log (id, user_id, project_id, action, target_type, target_id, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [randomUUID(), userId, projectId || null, action, targetType || null, targetId || null, JSON.stringify(details || {})]
  );
}

// ---------------------------------------------------------------------------
// Home dashboard — aggregated metrics
// ---------------------------------------------------------------------------
vision.get('/vision/home', visionRead, async (c) => {
  const user = c.get('user');
  const projectsRes = await query(
    `SELECT COUNT(*) AS cnt FROM vision_projects WHERE user_id = ? AND status != 'deleted'`,
    [user.id]
  );
  const diagramsRes = await query(
    `SELECT COUNT(*) AS cnt FROM vision_diagrams WHERE user_id = ?`,
    [user.id]
  );
  const recentRes = await query(
    `SELECT p.*, 
            (SELECT COUNT(*) FROM vision_diagrams WHERE project_id = p.id) AS diagram_count
     FROM vision_projects p
     WHERE p.user_id = ? AND p.status != 'deleted'
     ORDER BY p.updated_at DESC
     LIMIT 5`,
    [user.id]
  );
  return c.json({
    stats: {
      total_projects: (projectsRes.rows as any[])[0]?.cnt ?? 0,
      total_diagrams: (diagramsRes.rows as any[])[0]?.cnt ?? 0,
    },
    recent_projects: recentRes.rows,
  });
});

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

// List projects
vision.get('/vision/projects', visionRead, async (c) => {
  const user = c.get('user');
  const rows = await query(
    `SELECT p.*,
            (SELECT COUNT(*) FROM vision_diagrams WHERE project_id = p.id) AS diagram_count
     FROM vision_projects p
     WHERE p.user_id = ? AND p.status != 'deleted'
     ORDER BY p.updated_at DESC`,
    [user.id]
  );
  return c.json({ projects: rows.rows });
});

// Get project by id
vision.get('/vision/projects/:id', visionRead, async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const rows = await query(
    `SELECT p.*,
            (SELECT COUNT(*) FROM vision_diagrams WHERE project_id = p.id) AS diagram_count
     FROM vision_projects p WHERE p.id = ? AND p.user_id = ? AND p.status != 'deleted'`,
    [id, user.id]
  );
  const project = (rows.rows as any[])[0];
  if (!project) return c.json({ error: 'Not found' }, 404);
  return c.json({ project });
});

// Create project
vision.post('/vision/projects', visionWrite, async (c) => {
  const user = c.get('user');
  const body = await c.req.json();
  const { name, description, icon, diagram_type } = body;
  if (!name?.trim()) return c.json({ error: 'name is required' }, 400);
  const id = randomUUID();
  await query(
    `INSERT INTO vision_projects (id, user_id, name, description, icon, diagram_type)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, user.id, name.trim(), description || null, icon || '📐', diagram_type || 'general']
  );
  await writeVisionAudit(user.id, 'project.created', id, 'project', id, { name: name.trim() });
  const rows = await query(`SELECT * FROM vision_projects WHERE id = ?`, [id]);
  return c.json({ project: (rows.rows as any[])[0] }, 201);
});

// Update project
vision.patch('/vision/projects/:id', visionWrite, async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json();
  const check = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(check.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const fields: string[] = [];
  const vals: any[] = [];
  if (body.name !== undefined) { fields.push('name = ?'); vals.push(body.name); }
  if (body.description !== undefined) { fields.push('description = ?'); vals.push(body.description); }
  if (body.icon !== undefined) { fields.push('icon = ?'); vals.push(body.icon); }
  if (body.diagram_type !== undefined) { fields.push('diagram_type = ?'); vals.push(body.diagram_type); }
  if (body.status !== undefined) { fields.push('status = ?'); vals.push(body.status); }
  if (!fields.length) return c.json({ error: 'Nothing to update' }, 400);
  fields.push("updated_at = datetime('now')");
  await query(`UPDATE vision_projects SET ${fields.join(', ')} WHERE id = ?`, [...vals, id]);
  await writeVisionAudit(user.id, 'project.updated', id, 'project', id);
  const rows = await query(`SELECT * FROM vision_projects WHERE id = ?`, [id]);
  return c.json({ project: (rows.rows as any[])[0] });
});

// Delete project (soft delete)
vision.delete('/vision/projects/:id', visionWrite, async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const check = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(check.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  await query(`UPDATE vision_projects SET status = 'deleted', updated_at = datetime('now') WHERE id = ?`, [id]);
  await writeVisionAudit(user.id, 'project.deleted', id, 'project', id);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Diagrams — file upload & management
// ---------------------------------------------------------------------------

// Supported file types
const ALLOWED_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.tiff', '.tif', '.bmp', '.pdf', '.dwg', '.dxf']);
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

// Upload diagram(s) — multipart/form-data
vision.post('/vision/projects/:id/diagrams/upload', visionWrite, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');

  // Verify project ownership
  const proj = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Project not found' }, 404);

  try {
    const formData = await c.req.formData();
    const files = formData.getAll('files');
    if (!files.length) return c.json({ error: 'No files uploaded' }, 400);

    const uploadDir = ensureUploadDir(projectId);
    const diagrams: any[] = [];

    for (const file of files) {
      if (!(file instanceof File)) continue;

      const ext = path.extname(file.name).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return c.json({ error: `File type ${ext} is not supported. Allowed: ${[...ALLOWED_EXTENSIONS].join(', ')}` }, 400);
      }
      if (file.size > MAX_FILE_SIZE) {
        return c.json({ error: `File ${file.name} exceeds maximum size of 50 MB` }, 400);
      }

      const diagramId = randomUUID();
      const storedFilename = `${diagramId}${ext}`;
      const filePath = path.join(uploadDir, storedFilename);

      // Write file to disk
      const buffer = Buffer.from(await file.arrayBuffer());
      fs.writeFileSync(filePath, buffer);

      // Insert diagram record
      await query(
        `INSERT INTO vision_diagrams (id, project_id, user_id, original_filename, stored_filename, file_type, file_size)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [diagramId, projectId, user.id, file.name, storedFilename, ext.replace('.', ''), file.size]
      );

      // Trigger OCR in background (fire-and-forget)
      triggerOcr(diagramId, projectId, filePath).catch((e) =>
        console.error('[Vision] OCR trigger error:', e)
      );

      diagrams.push({ id: diagramId, original_filename: file.name, file_size: file.size, file_type: ext.replace('.', '') });
    }

    // Update project timestamp
    await query(`UPDATE vision_projects SET updated_at = datetime('now') WHERE id = ?`, [projectId]);
    await writeVisionAudit(user.id, 'diagram.uploaded', projectId, 'diagram', null as any, { count: diagrams.length });

    return c.json({ diagrams, uploaded: diagrams.length }, 201);
  } catch (err: any) {
    console.error('[Vision] Upload error:', err);
    return c.json({ error: 'Upload failed: ' + err.message }, 500);
  }
});

// Trigger OCR on the AI service (background)
async function triggerOcr(diagramId: string, projectId: string, filePath: string) {
  await runVisionOcr(diagramId, projectId, filePath);
}

type VisionRuleCondition = {
  field?: string;
  operator?: string;
  value?: unknown;
  conditions?: VisionRuleCondition[];
};

type VisionRuleAction = {
  classify_as?: string;
  set_category?: string;
  add_metadata?: Record<string, unknown>;
  adjust_confidence?: number;
  set_verified?: boolean;
};

const BUILTIN_CONFIGS = [
  {
    id: 'vision-builtin-pid',
    name: 'P&ID Standard (ISA S5.1)',
    diagram_type: 'pid',
    description: 'Built-in template for process diagrams, valves, pumps and instruments.',
    detection_model: 'llm_vision_v1',
    ocr_engine: 'paddleocr',
    llm_model: 'gpt-4o',
    confidence_threshold: 0.55,
    symbol_definitions: [
      { class_name: 'valve', hints: ['FV', 'HV', 'LV'] },
      { class_name: 'pump', hints: ['P-', 'PUMP'] },
      { class_name: 'instrument', hints: ['TI', 'PI', 'TT'] },
    ],
    classification_map: { FV: 'control_valve', HV: 'hand_valve', P: 'pump' },
    prompt_templates: {
      detection_prompt: 'Detect major P&ID components and keep JSON stable.',
      classification_prompt: 'Classify component type from OCR label + context.',
    },
    post_processing: { mode: 'first_match', min_confidence: 0.5 },
  },
  {
    id: 'vision-builtin-electrical',
    name: 'Electrical Schematic Baseline',
    diagram_type: 'electrical',
    description: 'Built-in template for panel, breaker, relay and motor labeling.',
    detection_model: 'llm_vision_v1',
    ocr_engine: 'paddleocr',
    llm_model: 'gpt-4o',
    confidence_threshold: 0.55,
    symbol_definitions: [
      { class_name: 'circuit_breaker', hints: ['MCB', 'ACB', 'BREAKER'] },
      { class_name: 'panel_board', hints: ['PANEL', 'DB'] },
      { class_name: 'motor', hints: ['MTR', 'MOTOR'] },
    ],
    classification_map: { MCB: 'circuit_breaker', DB: 'distribution_board' },
    prompt_templates: {
      detection_prompt: 'Detect key electrical symbols and labels with confidence.',
      classification_prompt: 'Map labels to electrical component classes.',
    },
    post_processing: { mode: 'first_match', min_confidence: 0.5 },
  },
];

async function triggerDetection(diagramId: string, projectId: string, userId: string, filePath: string, diagramType?: string) {
  await runVisionDetection(diagramId, projectId, userId, filePath, diagramType);
}

function parseJson<T>(raw: unknown, fallback: T): T {
  try {
    if (raw == null) return fallback;
    if (typeof raw === 'string') return JSON.parse(raw) as T;
    return raw as T;
  } catch {
    return fallback;
  }
}

function evaluateRuleCondition(det: Record<string, unknown>, condition: VisionRuleCondition): boolean {
  if (!condition || typeof condition !== 'object') return false;
  const op = String(condition.operator || '').toUpperCase();
  if ((op === 'AND' || op === 'OR') && Array.isArray(condition.conditions)) {
    const results = condition.conditions.map((c) => evaluateRuleCondition(det, c));
    return op === 'AND' ? results.every(Boolean) : results.some(Boolean);
  }
  const field = String(condition.field || '').trim();
  if (!field) return false;
  const actual = det[field];
  const operator = String(condition.operator || '').trim();
  const expected = condition.value;
  if (operator === 'matches') {
    try {
      return new RegExp(String(expected ?? '')).test(String(actual ?? ''));
    } catch {
      return false;
    }
  }
  if (operator === 'contains') return String(actual ?? '').toLowerCase().includes(String(expected ?? '').toLowerCase());
  if (operator === '==') return String(actual ?? '') === String(expected ?? '');
  if (operator === '!=') return String(actual ?? '') !== String(expected ?? '');
  if (operator === '>=') return Number(actual ?? 0) >= Number(expected ?? 0);
  if (operator === '<=') return Number(actual ?? 0) <= Number(expected ?? 0);
  if (operator === '>') return Number(actual ?? 0) > Number(expected ?? 0);
  if (operator === '<') return Number(actual ?? 0) < Number(expected ?? 0);
  return false;
}

function applyRuleAction(det: Record<string, unknown>, action: VisionRuleAction): Record<string, unknown> {
  const next = { ...det };
  if (action.classify_as) next.class_name = String(action.classify_as);
  if (action.set_category) next.class_category = String(action.set_category);
  if (typeof action.adjust_confidence === 'number') {
    const current = Number(next.confidence ?? 0);
    next.confidence = Math.max(0, Math.min(1, Number((current + Number(action.adjust_confidence)).toFixed(3))));
  }
  if (typeof action.set_verified === 'boolean') {
    next.verified = action.set_verified ? 1 : 0;
  }
  if (action.add_metadata && typeof action.add_metadata === 'object') {
    const md = parseJson<Record<string, unknown>>(next.metadata_json, {});
    next.metadata_json = JSON.stringify({ ...md, ...action.add_metadata });
  }
  return next;
}

// List diagrams for project
vision.get('/vision/projects/:id/diagrams', visionRead, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const rows = await query(
    `SELECT id, project_id, original_filename, file_type, file_size, page_number, width, height,
            ocr_status, processing_status, detection_count, created_at, updated_at
     FROM vision_diagrams WHERE project_id = ? ORDER BY created_at DESC`,
    [projectId]
  );
  return c.json({ diagrams: rows.rows });
});

// Get single diagram
vision.get('/vision/projects/:id/diagrams/:diagramId', visionRead, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const proj = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const rows = await query(`SELECT * FROM vision_diagrams WHERE id = ? AND project_id = ?`, [diagramId, projectId]);
  const diagram = (rows.rows as any[])[0];
  if (!diagram) return c.json({ error: 'Diagram not found' }, 404);
  return c.json({ diagram });
});

// Serve diagram image
vision.get('/vision/projects/:id/diagrams/:diagramId/image', visionRead, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const proj = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const rows = await query(`SELECT stored_filename, file_type FROM vision_diagrams WHERE id = ? AND project_id = ?`, [diagramId, projectId]);
  const diagram = (rows.rows as any[])[0];
  if (!diagram) return c.json({ error: 'Diagram not found' }, 404);

  const filePath = path.join(VISION_UPLOAD_DIR, projectId, diagram.stored_filename);
  if (!fs.existsSync(filePath)) return c.json({ error: 'File not found on disk' }, 404);

  const mimeMap: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    tiff: 'image/tiff',
    tif: 'image/tiff',
    bmp: 'image/bmp',
    pdf: 'application/pdf',
  };
  const contentType = mimeMap[diagram.file_type] || 'application/octet-stream';
  const buffer = fs.readFileSync(filePath);

  return new Response(buffer, {
    headers: {
      'Content-Type': contentType,
      'Content-Length': buffer.length.toString(),
      'Cache-Control': 'private, max-age=86400',
    },
  });
});

// Delete diagram
vision.delete('/vision/projects/:id/diagrams/:diagramId', visionWrite, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const proj = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const rows = await query(`SELECT stored_filename FROM vision_diagrams WHERE id = ? AND project_id = ?`, [diagramId, projectId]);
  const diagram = (rows.rows as any[])[0];
  if (!diagram) return c.json({ error: 'Diagram not found' }, 404);

  // Delete file from disk
  const filePath = path.join(VISION_UPLOAD_DIR, projectId, diagram.stored_filename);
  try { fs.unlinkSync(filePath); } catch { /* file may already be removed */ }

  // Delete from DB
  await query(`DELETE FROM vision_diagrams WHERE id = ?`, [diagramId]);
  await writeVisionAudit(user.id, 'diagram.deleted', projectId, 'diagram', diagramId);

  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// OCR — get OCR text for a diagram
// ---------------------------------------------------------------------------
vision.get('/vision/projects/:id/diagrams/:diagramId/ocr', visionRead, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const proj = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const rows = await query(`SELECT ocr_text, ocr_status FROM vision_diagrams WHERE id = ? AND project_id = ?`, [diagramId, projectId]);
  const diagram = (rows.rows as any[])[0];
  if (!diagram) return c.json({ error: 'Diagram not found' }, 404);
  return c.json({ ocr_text: diagram.ocr_text, ocr_status: diagram.ocr_status });
});

// Retry OCR for a diagram
vision.post('/vision/projects/:id/diagrams/:diagramId/ocr/retry', visionWrite, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const proj = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const rows = await query(`SELECT stored_filename FROM vision_diagrams WHERE id = ? AND project_id = ?`, [diagramId, projectId]);
  const diagram = (rows.rows as any[])[0];
  if (!diagram) return c.json({ error: 'Diagram not found' }, 404);

  const filePath = path.join(VISION_UPLOAD_DIR, projectId, diagram.stored_filename);
  if (!fs.existsSync(filePath)) return c.json({ error: 'File not found on disk' }, 404);

  triggerOcr(diagramId, projectId, filePath).catch((e) =>
    console.error('[Vision] OCR retry error:', e)
  );
  return c.json({ ok: true, message: 'OCR reprocessing started' });
});

// ---------------------------------------------------------------------------
// Detection (Phase 2 MVP)
// ---------------------------------------------------------------------------

type VisionDetectContext =
  | { ok: true; project: { diagram_type?: string }; filePath: string }
  | { ok: false; error: string };

async function loadVisionDetectContext(
  projectId: string,
  diagramId: string,
  userId: string
): Promise<VisionDetectContext> {
  const proj = await query(`SELECT id, diagram_type FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [
    projectId,
    userId,
  ]);
  const project = (proj.rows as any[])[0] as { id: string; diagram_type?: string } | undefined;
  if (!project) return { ok: false, error: 'Not found' };
  const rows = await query(`SELECT stored_filename FROM vision_diagrams WHERE id = ? AND project_id = ?`, [diagramId, projectId]);
  const diagram = (rows.rows as any[])[0] as { stored_filename?: string } | undefined;
  if (!diagram) return { ok: false, error: 'Diagram not found' };
  const filePath = path.join(VISION_UPLOAD_DIR, projectId, String(diagram.stored_filename || ''));
  if (!fs.existsSync(filePath)) return { ok: false, error: 'File not found on disk' };
  return { ok: true, project, filePath };
}

/** Async detection via BullMQ `vision-process` (or direct fallback when Redis is down). */
vision.post('/vision/projects/:id/diagrams/:diagramId/detect/queue', visionWrite, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const ctx = await loadVisionDetectContext(projectId, diagramId, user.id);
  if (!ctx.ok) return c.json({ error: ctx.error }, 404);

  const via = await enqueueVisionProcessJob({
    diagramId,
    projectId,
    userId: user.id,
    diagramType: ctx.project.diagram_type || 'general',
    includeOcr: false,
    auditAction: 'diagram.detected',
  });
  return c.json(
    {
      ok: true,
      queued: true,
      mode: via.via,
      message:
        via.via === 'bullmq'
          ? 'Detection job queued (vision-process worker)'
          : 'Detection started in background (Redis unavailable — direct runner)',
    },
    202
  );
});

/** Re-run pipeline: optional OCR refresh, then detection (always async). */
vision.post('/vision/projects/:id/diagrams/:diagramId/reprocess', visionWrite, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const body = (await c.req.json().catch(() => ({}))) as { include_ocr?: boolean };
  const ctx = await loadVisionDetectContext(projectId, diagramId, user.id);
  if (!ctx.ok) return c.json({ error: ctx.error }, 404);

  const via = await enqueueVisionProcessJob({
    diagramId,
    projectId,
    userId: user.id,
    diagramType: ctx.project.diagram_type || 'general',
    includeOcr: Boolean(body.include_ocr),
    auditAction: 'diagram.reprocessed',
  });
  return c.json(
    {
      ok: true,
      queued: true,
      mode: via.via,
      include_ocr: Boolean(body.include_ocr),
      message:
        via.via === 'bullmq'
          ? 'Reprocess job queued (vision-process worker)'
          : 'Reprocess started in background (Redis unavailable — direct runner)',
    },
    202
  );
});

vision.post('/vision/projects/:id/diagrams/:diagramId/detect', visionWrite, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const ctx = await loadVisionDetectContext(projectId, diagramId, user.id);
  if (!ctx.ok) return c.json({ error: ctx.error }, 404);

  await triggerDetection(diagramId, projectId, user.id, ctx.filePath, ctx.project.diagram_type || 'general');
  const latest = await query(`SELECT detection_count, processing_status FROM vision_diagrams WHERE id = ?`, [diagramId]);
  const row = (latest.rows as any[])[0] || {};
  await writeVisionAudit(user.id, 'diagram.detected', projectId, 'diagram', diagramId, {
    detection_count: Number(row.detection_count ?? 0),
  });
  return c.json({
    ok: true,
    detection_count: Number(row.detection_count ?? 0),
    processing_status: String(row.processing_status ?? 'pending'),
  });
});

vision.get('/vision/projects/:id/diagrams/:diagramId/detections', visionRead, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const proj = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const rows = await query(
    `SELECT id, diagram_id, class_name, class_category, confidence, bbox_json, label_text, tag_number, detection_source, model_used, verified, created_at
       FROM vision_detections
      WHERE diagram_id = ?
      ORDER BY created_at DESC`,
    [diagramId]
  );
  const detections = (rows.rows as any[]).map((r) => ({
    ...r,
    confidence: Number(r.confidence ?? 0),
    verified: Number(r.verified ?? 0),
    bbox: (() => {
      try {
        return r.bbox_json ? JSON.parse(String(r.bbox_json)) : null;
      } catch {
        return null;
      }
    })(),
  }));
  return c.json({ detections });
});

vision.post('/vision/projects/:id/diagrams/:diagramId/detections', visionWrite, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const body = (await c.req.json().catch(() => ({}))) as {
    class_name?: string;
    class_category?: string;
    confidence?: number;
    bbox?: { x1: number; y1: number; x2: number; y2: number };
    label_text?: string;
    tag_number?: string;
  };
  if (!body.class_name?.trim()) return c.json({ error: 'class_name is required' }, 400);
  if (!body.bbox) return c.json({ error: 'bbox is required' }, 400);
  const proj = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const id = randomUUID();
  await query(
    `INSERT INTO vision_detections
      (id, diagram_id, project_id, user_id, class_name, class_category, confidence, bbox_json, label_text, tag_number, detection_source, model_used, verified, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', 'manual', 1, '{}')`,
    [
      id,
      diagramId,
      projectId,
      user.id,
      body.class_name.trim(),
      body.class_category || null,
      Number(body.confidence ?? 1),
      JSON.stringify(body.bbox),
      body.label_text || null,
      body.tag_number || null,
    ]
  );
  await query(
    `UPDATE vision_diagrams
        SET detection_count = (SELECT COUNT(*) FROM vision_detections WHERE diagram_id = ?),
            updated_at = datetime('now')
      WHERE id = ?`,
    [diagramId, diagramId]
  );
  await writeVisionAudit(user.id, 'detection.manual_created', projectId, 'detection', id);
  return c.json({ ok: true, detection_id: id }, 201);
});

vision.patch('/vision/projects/:id/diagrams/:diagramId/detections/:detectionId', visionWrite, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const detectionId = c.req.param('detectionId');
  const body = (await c.req.json().catch(() => ({}))) as {
    class_name?: string;
    class_category?: string | null;
    confidence?: number;
    bbox?: { x1: number; y1: number; x2: number; y2: number };
    label_text?: string | null;
    tag_number?: string | null;
    verified?: boolean | number;
  };
  const own = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(own.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const exists = await query(`SELECT id FROM vision_detections WHERE id = ? AND diagram_id = ?`, [detectionId, diagramId]);
  if (!(exists.rows as any[]).length) return c.json({ error: 'Detection not found' }, 404);

  const fields: string[] = [];
  const vals: unknown[] = [];
  if (body.class_name !== undefined) {
    fields.push('class_name = ?');
    vals.push(String(body.class_name));
  }
  if (body.class_category !== undefined) {
    fields.push('class_category = ?');
    vals.push(body.class_category ? String(body.class_category) : null);
  }
  if (body.confidence !== undefined) {
    fields.push('confidence = ?');
    vals.push(Number(body.confidence));
  }
  if (body.bbox !== undefined) {
    fields.push('bbox_json = ?');
    vals.push(JSON.stringify(body.bbox || {}));
  }
  if (body.label_text !== undefined) {
    fields.push('label_text = ?');
    vals.push(body.label_text ? String(body.label_text) : null);
  }
  if (body.tag_number !== undefined) {
    fields.push('tag_number = ?');
    vals.push(body.tag_number ? String(body.tag_number) : null);
  }
  if (body.verified !== undefined) {
    fields.push('verified = ?');
    vals.push(body.verified === true || Number(body.verified) === 1 ? 1 : 0);
  }
  if (!fields.length) return c.json({ error: 'Nothing to update' }, 400);
  fields.push(`detection_source = CASE WHEN detection_source = 'auto' THEN 'corrected' ELSE detection_source END`);
  fields.push(`updated_at = datetime('now')`);

  await query(`UPDATE vision_detections SET ${fields.join(', ')} WHERE id = ?`, [...vals, detectionId]);
  await writeVisionAudit(user.id, 'detection.updated', projectId, 'detection', detectionId);
  return c.json({ ok: true });
});

vision.delete('/vision/projects/:id/diagrams/:diagramId/detections/:detectionId', visionWrite, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const detectionId = c.req.param('detectionId');
  const own = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(own.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  await query(`DELETE FROM vision_detections WHERE id = ? AND diagram_id = ?`, [detectionId, diagramId]);
  await query(
    `UPDATE vision_diagrams
        SET detection_count = (SELECT COUNT(*) FROM vision_detections WHERE diagram_id = ?),
            updated_at = datetime('now')
      WHERE id = ?`,
    [diagramId, diagramId]
  );
  await writeVisionAudit(user.id, 'detection.deleted', projectId, 'detection', detectionId);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Phase 3 — Configs, rules, import/export, apply rules
// ---------------------------------------------------------------------------
vision.get('/vision/configs', visionRead, async (c) => {
  const user = c.get('user');
  const diagramType = c.req.query('diagram_type')?.trim();
  const params: unknown[] = [user.id];
  let sql = `SELECT id, project_id, user_id, name, diagram_type, description, is_template, is_builtin,
                    detection_model, ocr_engine, llm_model, confidence_threshold,
                    created_at, updated_at
               FROM vision_diagram_configs
              WHERE (user_id = ? OR is_builtin = 1)`;
  if (diagramType) {
    sql += ` AND diagram_type = ?`;
    params.push(diagramType);
  }
  sql += ` ORDER BY is_builtin DESC, updated_at DESC`;
  const rows = await query(sql, params);
  return c.json({ configs: rows.rows });
});

vision.post('/vision/configs', visionWrite, async (c) => {
  const user = c.get('user');
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = String(body.name || '').trim();
  if (!name) return c.json({ error: 'name is required' }, 400);
  const id = randomUUID();
  await query(
    `INSERT INTO vision_diagram_configs
      (id, project_id, user_id, name, diagram_type, description, is_template, is_builtin, detection_model, detection_model_path, ocr_engine, llm_model, confidence_threshold, symbol_definitions, classification_map, prompt_templates, post_processing, config)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      body.project_id ? String(body.project_id) : null,
      user.id,
      name,
      String(body.diagram_type || 'general'),
      body.description ? String(body.description) : null,
      body.is_template ? 1 : 0,
      String(body.detection_model || 'llm_vision_v1'),
      body.detection_model_path ? String(body.detection_model_path) : null,
      String(body.ocr_engine || 'paddleocr'),
      String(body.llm_model || 'gpt-4o'),
      Number(body.confidence_threshold ?? 0.5),
      JSON.stringify(body.symbol_definitions ?? []),
      JSON.stringify(body.classification_map ?? {}),
      JSON.stringify(body.prompt_templates ?? {}),
      JSON.stringify(body.post_processing ?? {}),
      JSON.stringify(body.config ?? {}),
    ]
  );
  await writeVisionAudit(user.id, 'config.created', body.project_id ? String(body.project_id) : null, 'config', id, { name });
  return c.json({ ok: true, config_id: id }, 201);
});

vision.get('/vision/configs/:configId', visionRead, async (c) => {
  const user = c.get('user');
  const configId = c.req.param('configId');
  const rows = await query(
    `SELECT * FROM vision_diagram_configs
      WHERE id = ? AND (user_id = ? OR is_builtin = 1)
      LIMIT 1`,
    [configId, user.id]
  );
  const row = (rows.rows as any[])[0];
  if (!row) return c.json({ error: 'Config not found' }, 404);
  const config = {
    ...row,
    symbol_definitions: parseJson(row.symbol_definitions, []),
    classification_map: parseJson(row.classification_map, {}),
    prompt_templates: parseJson(row.prompt_templates, {}),
    post_processing: parseJson(row.post_processing, {}),
    config: parseJson(row.config, {}),
  };
  return c.json({ config });
});

vision.patch('/vision/configs/:configId', visionWrite, async (c) => {
  const user = c.get('user');
  const configId = c.req.param('configId');
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const own = await query(
    `SELECT id, project_id FROM vision_diagram_configs
      WHERE id = ? AND user_id = ? AND is_builtin = 0
      LIMIT 1`,
    [configId, user.id]
  );
  const row = (own.rows as any[])[0] as { id: string; project_id?: string | null } | undefined;
  if (!row) return c.json({ error: 'Config not found or read-only' }, 404);

  const fields: string[] = [];
  const vals: unknown[] = [];
  const scalarKeys = [
    'name',
    'diagram_type',
    'description',
    'is_template',
    'detection_model',
    'detection_model_path',
    'ocr_engine',
    'llm_model',
    'confidence_threshold',
  ];
  for (const k of scalarKeys) {
    if (body[k] !== undefined) {
      fields.push(`${k} = ?`);
      vals.push(k === 'is_template' ? (body[k] ? 1 : 0) : body[k]);
    }
  }
  const jsonKeys = ['symbol_definitions', 'classification_map', 'prompt_templates', 'post_processing', 'config'];
  for (const jk of jsonKeys) {
    if (body[jk] !== undefined) {
      fields.push(`${jk} = ?`);
      vals.push(JSON.stringify(body[jk]));
    }
  }
  if (!fields.length) return c.json({ error: 'Nothing to update' }, 400);
  fields.push(`updated_at = datetime('now')`);
  await query(`UPDATE vision_diagram_configs SET ${fields.join(', ')} WHERE id = ?`, [...vals, configId]);
  await writeVisionAudit(user.id, 'config.updated', row.project_id ?? null, 'config', configId);
  return c.json({ ok: true });
});

vision.delete('/vision/configs/:configId', visionWrite, async (c) => {
  const user = c.get('user');
  const configId = c.req.param('configId');
  const own = await query(
    `SELECT id, project_id FROM vision_diagram_configs
      WHERE id = ? AND user_id = ? AND is_builtin = 0
      LIMIT 1`,
    [configId, user.id]
  );
  const row = (own.rows as any[])[0] as { id: string; project_id?: string | null } | undefined;
  if (!row) return c.json({ error: 'Config not found or read-only' }, 404);
  await query(`DELETE FROM vision_diagram_configs WHERE id = ?`, [configId]);
  await writeVisionAudit(user.id, 'config.deleted', row.project_id ?? null, 'config', configId);
  return c.json({ ok: true });
});

vision.get('/vision/configs/:configId/rules', visionRead, async (c) => {
  const user = c.get('user');
  const configId = c.req.param('configId');
  const own = await query(
    `SELECT id FROM vision_diagram_configs
      WHERE id = ? AND (user_id = ? OR is_builtin = 1)
      LIMIT 1`,
    [configId, user.id]
  );
  if (!(own.rows as any[]).length) return c.json({ error: 'Config not found' }, 404);
  const rows = await query(
    `SELECT id, config_id, name, description, rule_type, condition_json, action_json, priority, enabled, created_at
       FROM vision_detection_rules
      WHERE config_id = ?
      ORDER BY priority DESC, created_at DESC`,
    [configId]
  );
  return c.json({
    rules: (rows.rows as any[]).map((r) => ({
      ...r,
      enabled: Number(r.enabled ?? 0),
      condition: parseJson(r.condition_json, {}),
      action: parseJson(r.action_json, {}),
    })),
  });
});

vision.post('/vision/configs/:configId/rules', visionWrite, async (c) => {
  const user = c.get('user');
  const configId = c.req.param('configId');
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const own = await query(
    `SELECT id, project_id FROM vision_diagram_configs
      WHERE id = ? AND user_id = ? AND is_builtin = 0
      LIMIT 1`,
    [configId, user.id]
  );
  const row = (own.rows as any[])[0] as { id: string; project_id?: string | null } | undefined;
  if (!row) return c.json({ error: 'Config not found or read-only' }, 404);
  const name = String(body.name || '').trim();
  if (!name) return c.json({ error: 'name is required' }, 400);
  const id = randomUUID();
  await query(
    `INSERT INTO vision_detection_rules
      (id, config_id, name, description, rule_type, condition_json, action_json, priority, enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      configId,
      name,
      body.description ? String(body.description) : null,
      String(body.rule_type || 'composite'),
      JSON.stringify(body.condition ?? {}),
      JSON.stringify(body.action ?? {}),
      Number(body.priority ?? 0),
      body.enabled === false ? 0 : 1,
    ]
  );
  await writeVisionAudit(user.id, 'config.rule_created', row.project_id ?? null, 'rule', id);
  return c.json({ ok: true, rule_id: id }, 201);
});

vision.patch('/vision/configs/:configId/rules/:ruleId', visionWrite, async (c) => {
  const user = c.get('user');
  const configId = c.req.param('configId');
  const ruleId = c.req.param('ruleId');
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const own = await query(
    `SELECT id, project_id FROM vision_diagram_configs
      WHERE id = ? AND user_id = ? AND is_builtin = 0
      LIMIT 1`,
    [configId, user.id]
  );
  const row = (own.rows as any[])[0] as { id: string; project_id?: string | null } | undefined;
  if (!row) return c.json({ error: 'Config not found or read-only' }, 404);
  const fields: string[] = [];
  const vals: unknown[] = [];
  const keys = ['name', 'description', 'rule_type', 'priority'];
  for (const k of keys) {
    if (body[k] !== undefined) {
      fields.push(`${k} = ?`);
      vals.push(body[k]);
    }
  }
  if (body.enabled !== undefined) {
    fields.push('enabled = ?');
    vals.push(body.enabled ? 1 : 0);
  }
  if (body.condition !== undefined) {
    fields.push('condition_json = ?');
    vals.push(JSON.stringify(body.condition));
  }
  if (body.action !== undefined) {
    fields.push('action_json = ?');
    vals.push(JSON.stringify(body.action));
  }
  if (!fields.length) return c.json({ error: 'Nothing to update' }, 400);
  await query(`UPDATE vision_detection_rules SET ${fields.join(', ')} WHERE id = ? AND config_id = ?`, [
    ...vals,
    ruleId,
    configId,
  ]);
  await writeVisionAudit(user.id, 'config.rule_updated', row.project_id ?? null, 'rule', ruleId);
  return c.json({ ok: true });
});

vision.delete('/vision/configs/:configId/rules/:ruleId', visionWrite, async (c) => {
  const user = c.get('user');
  const configId = c.req.param('configId');
  const ruleId = c.req.param('ruleId');
  const own = await query(
    `SELECT id, project_id FROM vision_diagram_configs
      WHERE id = ? AND user_id = ? AND is_builtin = 0
      LIMIT 1`,
    [configId, user.id]
  );
  const row = (own.rows as any[])[0] as { id: string; project_id?: string | null } | undefined;
  if (!row) return c.json({ error: 'Config not found or read-only' }, 404);
  await query(`DELETE FROM vision_detection_rules WHERE id = ? AND config_id = ?`, [ruleId, configId]);
  await writeVisionAudit(user.id, 'config.rule_deleted', row.project_id ?? null, 'rule', ruleId);
  return c.json({ ok: true });
});

vision.get('/vision/configs/:configId/export', visionRead, async (c) => {
  const user = c.get('user');
  const configId = c.req.param('configId');
  const rows = await query(
    `SELECT * FROM vision_diagram_configs
      WHERE id = ? AND (user_id = ? OR is_builtin = 1)
      LIMIT 1`,
    [configId, user.id]
  );
  const config = (rows.rows as any[])[0];
  if (!config) return c.json({ error: 'Config not found' }, 404);
  const rules = await query(
    `SELECT name, description, rule_type, condition_json, action_json, priority, enabled
       FROM vision_detection_rules
      WHERE config_id = ?
      ORDER BY priority DESC, created_at DESC`,
    [configId]
  );
  return c.json({
    export_version: 'vision-config-v1',
    exported_at: new Date().toISOString(),
    config: {
      ...config,
      symbol_definitions: parseJson(config.symbol_definitions, []),
      classification_map: parseJson(config.classification_map, {}),
      prompt_templates: parseJson(config.prompt_templates, {}),
      post_processing: parseJson(config.post_processing, {}),
      config: parseJson(config.config, {}),
    },
    rules: (rules.rows as any[]).map((r) => ({
      ...r,
      condition: parseJson(r.condition_json, {}),
      action: parseJson(r.action_json, {}),
    })),
  });
});

vision.post('/vision/configs/import', visionWrite, async (c) => {
  const user = c.get('user');
  const body = (await c.req.json().catch(() => ({}))) as {
    config?: Record<string, unknown>;
    rules?: Array<Record<string, unknown>>;
    project_id?: string;
  };
  if (!body.config || typeof body.config !== 'object') return c.json({ error: 'config object is required' }, 400);
  const cfg = body.config;
  const id = randomUUID();
  const name = String(cfg.name || 'Imported config').trim();
  await query(
    `INSERT INTO vision_diagram_configs
      (id, project_id, user_id, name, diagram_type, description, is_template, is_builtin, detection_model, detection_model_path, ocr_engine, llm_model, confidence_threshold, symbol_definitions, classification_map, prompt_templates, post_processing, config)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      body.project_id ? String(body.project_id) : null,
      user.id,
      name,
      String(cfg.diagram_type || 'general'),
      cfg.description ? String(cfg.description) : null,
      cfg.is_template ? 1 : 0,
      String(cfg.detection_model || 'llm_vision_v1'),
      cfg.detection_model_path ? String(cfg.detection_model_path) : null,
      String(cfg.ocr_engine || 'paddleocr'),
      String(cfg.llm_model || 'gpt-4o'),
      Number(cfg.confidence_threshold ?? 0.5),
      JSON.stringify(cfg.symbol_definitions ?? []),
      JSON.stringify(cfg.classification_map ?? {}),
      JSON.stringify(cfg.prompt_templates ?? {}),
      JSON.stringify(cfg.post_processing ?? {}),
      JSON.stringify(cfg.config ?? {}),
    ]
  );
  let addedRules = 0;
  for (const r of body.rules ?? []) {
    await query(
      `INSERT INTO vision_detection_rules
        (id, config_id, name, description, rule_type, condition_json, action_json, priority, enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        id,
        String(r.name || `Rule ${addedRules + 1}`),
        r.description ? String(r.description) : null,
        String(r.rule_type || 'composite'),
        JSON.stringify(r.condition ?? {}),
        JSON.stringify(r.action ?? {}),
        Number(r.priority ?? 0),
        r.enabled === false ? 0 : 1,
      ]
    );
    addedRules += 1;
  }
  await writeVisionAudit(user.id, 'config.imported', body.project_id ? String(body.project_id) : null, 'config', id, {
    rules_imported: addedRules,
  });
  return c.json({ ok: true, config_id: id, rules_imported: addedRules }, 201);
});

vision.post('/vision/projects/:id/diagrams/:diagramId/apply-config/:configId', visionWrite, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const diagramId = c.req.param('diagramId');
  const configId = c.req.param('configId');
  const body = (await c.req.json().catch(() => ({}))) as { mode?: 'first_match' | 'all' };
  const mode = body.mode === 'all' ? 'all' : 'first_match';

  const own = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(own.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const cfg = await query(`SELECT id FROM vision_diagram_configs WHERE id = ? AND (user_id = ? OR is_builtin = 1)`, [configId, user.id]);
  if (!(cfg.rows as any[]).length) return c.json({ error: 'Config not found' }, 404);
  const rulesRes = await query(
    `SELECT id, rule_type, condition_json, action_json, priority, enabled
       FROM vision_detection_rules
      WHERE config_id = ? AND enabled = 1
      ORDER BY priority DESC, created_at DESC`,
    [configId]
  );
  const rules = (rulesRes.rows as any[]).map((r) => ({
    id: String(r.id),
    condition: parseJson<VisionRuleCondition>(r.condition_json, {}),
    action: parseJson<VisionRuleAction>(r.action_json, {}),
  }));
  if (!rules.length) return c.json({ ok: true, updated: 0, message: 'No enabled rules in config.' });

  const detRes = await query(
    `SELECT id, class_name, class_category, confidence, label_text, tag_number, verified, metadata
       FROM vision_detections
      WHERE diagram_id = ?`,
    [diagramId]
  );
  let updated = 0;
  for (const row of detRes.rows as any[]) {
    let cur: Record<string, unknown> = {
      id: row.id,
      class_name: row.class_name,
      class_category: row.class_category,
      confidence: Number(row.confidence ?? 0),
      label_text: row.label_text,
      tag_number: row.tag_number,
      verified: Number(row.verified ?? 0),
      metadata_json: row.metadata ?? '{}',
    };
    let touched = false;
    for (const rule of rules) {
      if (evaluateRuleCondition(cur, rule.condition)) {
        cur = applyRuleAction(cur, rule.action);
        touched = true;
        if (mode === 'first_match') break;
      }
    }
    if (touched) {
      await query(
        `UPDATE vision_detections
            SET class_name = ?, class_category = ?, confidence = ?, verified = ?, metadata = ?, detection_source = CASE WHEN detection_source = 'auto' THEN 'corrected' ELSE detection_source END
          WHERE id = ?`,
        [
          String(cur.class_name || row.class_name),
          cur.class_category ? String(cur.class_category) : null,
          Number(cur.confidence ?? row.confidence ?? 0),
          Number(cur.verified ?? row.verified ?? 0),
          String(cur.metadata_json || '{}'),
          String(row.id),
        ]
      );
      updated += 1;
    }
  }

  await writeVisionAudit(user.id, 'config.applied_to_diagram', projectId, 'config', configId, {
    diagram_id: diagramId,
    updated,
    mode,
  });
  return c.json({ ok: true, updated, mode, rules_applied: rules.length });
});

// ---------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------
vision.get('/vision/projects/:id/audit', visionRead, async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM vision_projects WHERE id = ? AND user_id = ? AND status != 'deleted'`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const limit = Math.min(parseInt(c.req.query('limit') || '50', 10), 200);
  const rows = await query(
    `SELECT * FROM vision_audit_log WHERE project_id = ? ORDER BY created_at DESC LIMIT ?`,
    [projectId, limit]
  );
  return c.json({ logs: rows.rows });
});

// ---------------------------------------------------------------------------
// Diagram types (for the project creation wizard)
// ---------------------------------------------------------------------------
vision.get('/vision/diagram-types', visionRead, async (c) => {
  return c.json({
    types: [
      { id: 'pid', label: 'P&ID (Piping & Instrumentation)', icon: '🔧', description: 'Process piping, valves, instruments, and equipment' },
      { id: 'electrical', label: 'Electrical / Single-Line', icon: '⚡', description: 'Electrical panels, circuits, and single-line diagrams' },
      { id: 'mechanical', label: 'Mechanical / Assembly', icon: '⚙️', description: 'Mechanical parts, assemblies, and equipment layouts' },
      { id: 'architectural', label: 'Architectural / Floor Plan', icon: '🏗️', description: 'Building layouts, floor plans, and HVAC diagrams' },
      { id: 'general', label: 'General / Other', icon: '📐', description: 'Any engineering or technical diagram' },
    ],
  });
});

export default vision;
