/**
 * BullMQ queue for Orbit indexing jobs.
 * Phase 1.1 of Implementation Roadmap — async indexing with retry + backoff.
 * Falls back to direct run if Redis unavailable (graceful degradation).
 */
import { Queue, Worker } from 'bullmq';
import { runOrbitIndexing, type OrbitIndexingPayload } from './orbit-indexer';

const QUEUE_NAME = 'orbit-indexing';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const connection = { url: REDIS_URL };

let queue: Queue | null = null;
let worker: Worker | null = null;

function getQueue(): Queue | null {
  if (queue) return queue;
  try {
    queue = new Queue<OrbitIndexingPayload>(QUEUE_NAME, { connection });
    return queue;
  } catch (e: any) {
    console.warn('[orbit-queue] Redis unavailable, using direct indexing:', e?.message);
    return null;
  }
}

/**
 * Add an indexing job to the queue. If Redis unavailable, returns false
 * and caller should fall back to direct run.
 */
export async function addOrbitIndexingJob(payload: OrbitIndexingPayload): Promise<boolean> {
  const q = getQueue();
  if (!q) return false;
  try {
    await q.add('index', payload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: { count: 500 },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Check if the queue is available (Redis connected).
 */
export function isQueueAvailable(): boolean {
  return getQueue() !== null;
}

/**
 * Start the worker. Call once at API boot.
 * If Redis unavailable, does nothing (direct indexing will be used).
 */
export function startOrbitIndexingWorker(): void {
  if (worker) return;
  if (!getQueue()) return;
  try {
    worker = new Worker<OrbitIndexingPayload>(
      QUEUE_NAME,
      async (job) => {
        await runOrbitIndexing(job.data);
      },
      {
        connection,
        concurrency: 3,
      }
    );
    worker.on('failed', (job, err) => {
      console.error('[orbit-queue] Job failed:', job?.id, err?.message);
    });
    console.log('[orbit-queue] Worker started (concurrency: 3)');
  } catch (e: any) {
    console.warn('[orbit-queue] Worker start failed:', e?.message);
  }
}
