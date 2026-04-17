/**
 * Gruveon Vision — shared OCR + detection pipeline (used by routes and BullMQ worker).
 */
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import { query } from '../database';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8001';

/** Same default as `routes/vision.ts` (routes → api root → data/vision). */
export const VISION_UPLOAD_DIR = path.join(
  process.env.VISION_STORAGE_PATH || path.join(__dirname, '..', '..', '..', 'data', 'vision')
);

type AIDetection = {
  class_name?: string;
  class_category?: string | null;
  confidence?: number;
  bbox?: { x1: number; y1: number; x2: number; y2: number } | null;
  label_text?: string | null;
  tag_number?: string | null;
  metadata?: Record<string, unknown>;
};

export async function runVisionOcr(diagramId: string, projectId: string, filePath: string): Promise<void> {
  try {
    await query(`UPDATE vision_diagrams SET ocr_status = 'processing' WHERE id = ?`, [diagramId]);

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
      const data = (await res.json()) as { text?: string; blocks?: unknown[] };
      let prevMeta: Record<string, unknown> = {};
      try {
        const cur = await query(`SELECT metadata FROM vision_diagrams WHERE id = ? LIMIT 1`, [diagramId]);
        const row = (cur.rows as { metadata?: string }[])[0];
        prevMeta = row?.metadata ? (JSON.parse(String(row.metadata)) as Record<string, unknown>) : {};
      } catch {
        prevMeta = {};
      }
      const nextMeta = {
        ...prevMeta,
        ocr_engine: 'ai-service',
        ocr_block_count: Array.isArray(data.blocks) ? data.blocks.length : 0,
        ocr_blocks: Array.isArray(data.blocks) ? data.blocks : [],
      };
      await query(
        `UPDATE vision_diagrams SET ocr_text = ?, ocr_status = 'completed', metadata = ?, updated_at = datetime('now') WHERE id = ?`,
        [data.text || '', JSON.stringify(nextMeta), diagramId]
      );
    } else {
      const errText = await res.text();
      await query(
        `UPDATE vision_diagrams SET ocr_status = 'failed', metadata = ?, updated_at = datetime('now') WHERE id = ?`,
        [JSON.stringify({ ocr_error: errText }), diagramId]
      );
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    await query(
      `UPDATE vision_diagrams SET ocr_status = 'failed', metadata = ?, updated_at = datetime('now') WHERE id = ?`,
      [JSON.stringify({ ocr_error: msg }), diagramId]
    );
  }
}

export async function runVisionDetection(
  diagramId: string,
  projectId: string,
  userId: string,
  filePath: string,
  diagramType?: string
): Promise<void> {
  try {
    await query(`UPDATE vision_diagrams SET processing_status = 'processing', updated_at = datetime('now') WHERE id = ?`, [diagramId]);
    await query(`DELETE FROM vision_detections WHERE diagram_id = ?`, [diagramId]);

    const imageBuffer = fs.readFileSync(filePath);
    const base64 = imageBuffer.toString('base64');
    const ext = path.extname(filePath).replace('.', '');
    const OCR = await query(`SELECT ocr_text, metadata FROM vision_diagrams WHERE id = ? LIMIT 1`, [diagramId]);
    const ocrRow = (OCR.rows as { ocr_text?: string | null; metadata?: string | null }[])[0];
    let ocrBlocks: unknown[] = [];
    try {
      const meta = ocrRow?.metadata ? (JSON.parse(String(ocrRow.metadata)) as Record<string, unknown>) : {};
      ocrBlocks = Array.isArray(meta.ocr_blocks) ? (meta.ocr_blocks as unknown[]) : [];
    } catch {
      ocrBlocks = [];
    }

    const res = await fetch(`${AI_SERVICE_URL}/vision/detect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_base64: base64,
        file_type: ext,
        diagram_id: diagramId,
        diagram_type: diagramType || 'general',
        ocr_text: ocrRow?.ocr_text || '',
        ocr_blocks: ocrBlocks,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      await query(
        `UPDATE vision_diagrams
            SET processing_status = 'failed', metadata = ?, updated_at = datetime('now')
          WHERE id = ?`,
        [JSON.stringify({ detection_error: err }), diagramId]
      );
      return;
    }

    const out = (await res.json()) as {
      detections?: AIDetection[];
      model_used?: string;
      status?: string;
      summary?: string;
    };
    const detections = Array.isArray(out.detections) ? out.detections : [];
    for (const d of detections) {
      const id = randomUUID();
      const bbox =
        d.bbox && Number.isFinite(Number(d.bbox.x1))
          ? {
              x1: Number(d.bbox.x1),
              y1: Number(d.bbox.y1),
              x2: Number(d.bbox.x2),
              y2: Number(d.bbox.y2),
            }
          : { x1: 0, y1: 0, x2: 0, y2: 0 };
      await query(
        `INSERT INTO vision_detections
          (id, diagram_id, project_id, user_id, class_name, class_category, confidence, bbox_json, label_text, tag_number, detection_source, model_used, verified, metadata)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'auto', ?, 0, ?)`,
        [
          id,
          diagramId,
          projectId,
          userId,
          String(d.class_name || 'unknown'),
          d.class_category ? String(d.class_category) : null,
          Number.isFinite(Number(d.confidence)) ? Number(d.confidence) : 0,
          JSON.stringify(bbox),
          d.label_text ? String(d.label_text) : null,
          d.tag_number ? String(d.tag_number) : null,
          out.model_used ? String(out.model_used) : 'llm_vision_v1',
          JSON.stringify(d.metadata || {}),
        ]
      );
    }

    await query(
      `UPDATE vision_diagrams
          SET processing_status = 'completed', detection_count = ?, updated_at = datetime('now')
        WHERE id = ?`,
      [detections.length, diagramId]
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    await query(
      `UPDATE vision_diagrams
          SET processing_status = 'failed', metadata = ?, updated_at = datetime('now')
        WHERE id = ?`,
      [JSON.stringify({ detection_error: msg }), diagramId]
    );
  }
}

export type VisionProcessAuditAction = 'diagram.detected' | 'diagram.reprocessed';

export type VisionProcessJobPayload = {
  diagramId: string;
  projectId: string;
  userId: string;
  diagramType: string;
  includeOcr: boolean;
  auditAction: VisionProcessAuditAction;
};

async function writeVisionAudit(
  userId: string,
  action: string,
  projectId: string,
  targetType: string,
  targetId: string,
  details?: Record<string, unknown>
) {
  await query(
    `INSERT INTO vision_audit_log (id, user_id, project_id, action, target_type, target_id, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [randomUUID(), userId, projectId, action, targetType, targetId, JSON.stringify(details || {})]
  );
}

/** Resolve stored file, optionally run OCR, run detection, write audit (async worker path). */
export async function executeVisionProcessJob(job: VisionProcessJobPayload): Promise<void> {
  const rows = await query(`SELECT stored_filename FROM vision_diagrams WHERE id = ? AND project_id = ?`, [
    job.diagramId,
    job.projectId,
  ]);
  const diagram = (rows.rows as { stored_filename?: string }[])[0];
  if (!diagram?.stored_filename) {
    console.warn('[vision-process] diagram not found:', job.diagramId);
    return;
  }
  const filePath = path.join(VISION_UPLOAD_DIR, job.projectId, String(diagram.stored_filename));
  if (!fs.existsSync(filePath)) {
    console.warn('[vision-process] file missing:', filePath);
    await query(
      `UPDATE vision_diagrams SET processing_status = 'failed', metadata = ?, updated_at = datetime('now') WHERE id = ?`,
      [JSON.stringify({ detection_error: 'File not found on disk' }), job.diagramId]
    );
    return;
  }

  if (job.includeOcr) {
    await runVisionOcr(job.diagramId, job.projectId, filePath);
  }
  await runVisionDetection(job.diagramId, job.projectId, job.userId, filePath, job.diagramType);

  const latest = await query(`SELECT detection_count, processing_status FROM vision_diagrams WHERE id = ?`, [job.diagramId]);
  const row = (latest.rows as { detection_count?: number; processing_status?: string }[])[0] || {};
  await writeVisionAudit(job.userId, job.auditAction, job.projectId, 'diagram', job.diagramId, {
    detection_count: Number(row.detection_count ?? 0),
    include_ocr: job.includeOcr,
  });
}
