/**
 * Gruveon Sense — Audit Log Writer.
 * Phase 8: Records significant actions to sense_audit_log.
 */
import { randomUUID } from 'crypto';
import { query } from '../database';

export async function writeSenseAudit(params: {
  projectId: string;
  userId: string;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await query(
      `INSERT INTO sense_audit_log (id, project_id, user_id, action, entity_type, entity_id, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        params.projectId,
        params.userId,
        params.action,
        params.entityType ?? null,
        params.entityId ?? null,
        JSON.stringify(params.metadata ?? {}),
      ]
    );
  } catch {
    // Never throw — audit failures are non-blocking
  }
}
