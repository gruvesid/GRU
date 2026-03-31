/**
 * Gruveon Vision — AI-powered engineering diagram intelligence.
 * Phase 1: Foundation — DB schema, project CRUD, file upload, diagram management.
 */
import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import { query } from '../services/database';
import { randomUUID } from 'crypto';
import path from 'path';
import fs from 'fs';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8001';

// Upload storage directory
const VISION_UPLOAD_DIR = path.join(
  process.env.VISION_STORAGE_PATH || path.join(__dirname, '..', '..', 'data', 'vision'),
);

function ensureUploadDir(subDir?: string) {
  const dir = subDir ? path.join(VISION_UPLOAD_DIR, subDir) : VISION_UPLOAD_DIR;
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const vision = new Hono();

vision.use('*', authMiddleware);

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
vision.get('/vision/home', async (c) => {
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
vision.get('/vision/projects', async (c) => {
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
vision.get('/vision/projects/:id', async (c) => {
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
vision.post('/vision/projects', async (c) => {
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
vision.patch('/vision/projects/:id', async (c) => {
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
vision.delete('/vision/projects/:id', async (c) => {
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
vision.post('/vision/projects/:id/diagrams/upload', async (c) => {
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
  try {
    await query(`UPDATE vision_diagrams SET ocr_status = 'processing' WHERE id = ?`, [diagramId]);

    // Read the image file and send to AI service
    const imageBuffer = fs.readFileSync(filePath);
    const base64 = imageBuffer.toString('base64');
    const ext = path.extname(filePath).replace('.', '');

    const res = await fetch(`${AI_SERVICE_URL}/vision/ocr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_base64: base64,
        file_type: ext,
        diagram_id: diagramId,
      }),
    });

    if (res.ok) {
      const data = await res.json() as { text?: string; blocks?: any[] };
      await query(
        `UPDATE vision_diagrams SET ocr_text = ?, ocr_status = 'completed', updated_at = datetime('now') WHERE id = ?`,
        [data.text || '', diagramId]
      );
    } else {
      const errText = await res.text();
      await query(
        `UPDATE vision_diagrams SET ocr_status = 'failed', metadata = ?, updated_at = datetime('now') WHERE id = ?`,
        [JSON.stringify({ ocr_error: errText }), diagramId]
      );
    }
  } catch (e: any) {
    await query(
      `UPDATE vision_diagrams SET ocr_status = 'failed', metadata = ?, updated_at = datetime('now') WHERE id = ?`,
      [JSON.stringify({ ocr_error: e.message }), diagramId]
    );
  }
}

// List diagrams for project
vision.get('/vision/projects/:id/diagrams', async (c) => {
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
vision.get('/vision/projects/:id/diagrams/:diagramId', async (c) => {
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
vision.get('/vision/projects/:id/diagrams/:diagramId/image', async (c) => {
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
vision.delete('/vision/projects/:id/diagrams/:diagramId', async (c) => {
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
vision.get('/vision/projects/:id/diagrams/:diagramId/ocr', async (c) => {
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
vision.post('/vision/projects/:id/diagrams/:diagramId/ocr/retry', async (c) => {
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
// Audit log
// ---------------------------------------------------------------------------
vision.get('/vision/projects/:id/audit', async (c) => {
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
vision.get('/vision/diagram-types', async (c) => {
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
