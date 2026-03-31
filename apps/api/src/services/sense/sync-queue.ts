/**
 * Gruveon Sense — Sync Queue (BullMQ).
 * Phase 4: BullMQ queue + worker for scheduled/manual connector syncs.
 */
import { query } from '../database';

const QUEUE_NAME = 'sense-sync';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

let syncQueue: any = null;
let syncWorker: any = null;
let redisReachable: boolean | null = null;

export interface SenseSyncJob {
  projectId: string;
  connectorId: string;
  connectorType: string;
  config: Record<string, unknown>;
  triggeredBy: 'schedule' | 'manual';
  userId?: string;
  /** Pre-created sync log ID — allows the caller to poll status before the job starts */
  logId?: string;
}

async function checkRedis(): Promise<boolean> {
  if (redisReachable !== null) return redisReachable;
  try {
    const { createClient } = await import('redis');
    const client = createClient({ url: REDIS_URL });
    await Promise.race([
      client.connect().then(() => { client.quit(); return true; }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000)),
    ]);
    redisReachable = true;
  } catch {
    redisReachable = false;
  }
  return redisReachable;
}

function getQueue(): any {
  if (syncQueue) return syncQueue;
  try {
    const { Queue } = require('bullmq');
    syncQueue = new Queue(QUEUE_NAME, { connection: { url: REDIS_URL } });
    return syncQueue;
  } catch {
    return null;
  }
}

export async function enqueueSenseSync(payload: SenseSyncJob, delayMs = 0): Promise<boolean> {
  const reachable = await checkRedis();
  if (!reachable) {
    // Fallback: run synchronously (fire-and-forget)
    import('./sync-worker').then(({ runSenseSync }) => {
      runSenseSync(payload).catch((e: Error) =>
        console.error('[sense-sync] Fallback sync failed:', e.message)
      );
    });
    return true;
  }
  const q = getQueue();
  if (!q) return false;
  try {
    await q.add('sync', payload, {
      delay: delayMs,
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 50 },
    });
    return true;
  } catch {
    return false;
  }
}

export async function startSenseSyncWorker(): Promise<void> {
  const reachable = await checkRedis();
  if (!reachable) {
    console.log('[sense-sync-worker] Redis unavailable — scheduler-only mode');
    return;
  }
  if (syncWorker) return;
  try {
    const { Worker } = require('bullmq');
    const { runSenseSync } = await import('./sync-worker');
    syncWorker = new Worker(
      QUEUE_NAME,
      async (job: { data: SenseSyncJob }) => {
        await runSenseSync(job.data);
      },
      {
        connection: { url: REDIS_URL },
        concurrency: 2,
      }
    );
    syncWorker.on('failed', (job: any, err: any) => {
      console.error('[sense-sync-worker] Job failed:', job?.id, err?.message);
    });
    console.log('[sense-sync-worker] started');
  } catch (e: any) {
    console.warn('[sense-sync-worker] startup failed:', e?.message);
  }
}

export function computeNextSync(frequency: string): string | null {
  const now = new Date();
  switch (frequency) {
    case '15min': now.setMinutes(now.getMinutes() + 15); break;
    case 'hourly': now.setHours(now.getHours() + 1); break;
    case 'daily': now.setDate(now.getDate() + 1); break;
    case 'weekly': now.setDate(now.getDate() + 7); break;
    default: return null;
  }
  return now.toISOString();
}

export function startSenseSyncScheduler(): void {
  setInterval(async () => {
    try {
      const now = new Date().toISOString();
      const due = await query(
        `SELECT id, project_id, connector_type, config, sync_frequency, user_id
         FROM sense_connectors
         WHERE status != 'syncing'
           AND sync_frequency != 'manual'
           AND next_sync_at IS NOT NULL
           AND next_sync_at <= ?`,
        [now]
      );
      for (const conn of due.rows as any[]) {
        // Immediately advance next_sync_at to prevent double-scheduling
        const next = computeNextSync(conn.sync_frequency);
        await query(
          `UPDATE sense_connectors SET next_sync_at = ? WHERE id = ?`,
          [next, conn.id]
        );
        await enqueueSenseSync({
          projectId: conn.project_id,
          connectorId: conn.id,
          connectorType: conn.connector_type,
          config: JSON.parse(conn.config || '{}'),
          triggeredBy: 'schedule',
          userId: conn.user_id,
        });
      }
    } catch (e) {
      console.warn('[sense-scheduler] error:', (e as Error).message);
    }
  }, 60_000);
}
