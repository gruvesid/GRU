/**
 * Gruveon Sense — Sync Worker.
 * Phase 4: Executes a full connector sync: schema discovery → data extraction → relationships → vector index.
 */
import { randomUUID } from 'crypto';
import { query } from '../database';
import { SenseSyncJob, computeNextSync } from './sync-queue';

export async function runSenseSync(payload: SenseSyncJob): Promise<void> {
  const { projectId, connectorId, connectorType, config } = payload;

  // Use the pre-created log entry (from /sync/queue route) or create a fresh one
  const logId = payload.logId ?? randomUUID();
  const existingLog = await query(`SELECT id FROM sense_sync_log WHERE id = ?`, [logId]);
  if ((existingLog.rows as any[]).length) {
    // Mark the pending entry as running
    await query(
      `UPDATE sense_sync_log SET status = 'running', started_at = datetime('now') WHERE id = ?`,
      [logId]
    );
  } else {
    await query(
      `INSERT INTO sense_sync_log (id, project_id, connector_id, status) VALUES (?, ?, ?, 'running')`,
      [logId, projectId, connectorId]
    );
  }

  try {
    // Mark as syncing
    await query(
      `UPDATE sense_connectors SET status = 'syncing', error_message = NULL, updated_at = datetime('now') WHERE id = ?`,
      [connectorId]
    );

    // Step 1: Schema discovery
    const { runSchemaDiscovery } = await import('./schema-discovery');
    await runSchemaDiscovery(projectId, connectorId, connectorType, config);

    // Step 2: Data extraction
    const { extractAllTables } = await import('./data-extractor');
    const { totalAdded, totalUpdated, tablesSynced } = await extractAllTables(
      projectId, connectorId, connectorType, config, logId
    );

    // Step 3: Relationship detection
    try {
      const { detectAllRelationships } = await import('./relationship-detector');
      await detectAllRelationships(projectId);
    } catch (e) {
      console.warn('[sense-sync] Relationship detection failed (non-fatal):', (e as Error).message);
    }

    // Step 4: Vector indexing (only new/changed records)
    try {
      const { indexProjectRecords } = await import('./vector-indexer');
      await indexProjectRecords(projectId, connectorId);
    } catch (e) {
      console.warn('[sense-sync] Vector indexing failed (non-fatal):', (e as Error).message);
    }

    // Step 5: Auto-dashboard generation (only on first sync, fire-and-forget)
    if (totalAdded > 0) {
      try {
        const existingDash = await query(
          `SELECT id FROM sense_dashboards WHERE project_id = ? AND is_default = 1 LIMIT 1`,
          [projectId]
        );
        if (!(existingDash.rows as any[]).length) {
          const userId = payload.userId ?? (await query(
            `SELECT user_id FROM sense_projects WHERE id = ?`, [projectId]
          ).then(r => (r.rows as any[])[0]?.user_id ?? ''));
          import('./dashboard-generator').then(({ generateAutoDashboard }) => {
            generateAutoDashboard(projectId, connectorId, userId)
              .catch((e: Error) => console.warn('[sense] auto-dashboard failed:', e.message));
          });
        }
      } catch (e) {
        console.warn('[sense-sync] Auto-dashboard check failed (non-fatal):', (e as Error).message);
      }
    }

    // Get current connector frequency to compute next_sync_at
    const freqRes = await query(
      `SELECT sync_frequency FROM sense_connectors WHERE id = ?`,
      [connectorId]
    );
    const freq = (freqRes.rows as any[])[0]?.sync_frequency ?? 'manual';
    const next = computeNextSync(freq);

    // Update connector status
    await query(
      `UPDATE sense_connectors
         SET status = 'connected', last_synced_at = datetime('now'), next_sync_at = ?,
             record_count = (SELECT COUNT(*) FROM sense_records WHERE connector_id = ?),
             error_message = NULL, updated_at = datetime('now')
       WHERE id = ?`,
      [next, connectorId, connectorId]
    );

    // Finalize sync log
    await query(
      `UPDATE sense_sync_log
         SET status = 'success', records_added = ?, records_updated = ?, tables_synced = ?,
             finished_at = datetime('now')
       WHERE id = ?`,
      [totalAdded, totalUpdated, tablesSynced, logId]
    );

    console.log(`[sense-sync] ${connectorId} done — +${totalAdded} added, ${totalUpdated} updated, ${tablesSynced} tables`);
  } catch (err: any) {
    await query(
      `UPDATE sense_sync_log SET status = 'error', error_message = ?, finished_at = datetime('now') WHERE id = ?`,
      [err.message, logId]
    );
    await query(
      `UPDATE sense_connectors SET status = 'error', error_message = ?, updated_at = datetime('now') WHERE id = ?`,
      [err.message, connectorId]
    );
    throw err;
  }
}
