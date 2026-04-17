/**
 * Gruveon Vision — BullMQ queue `vision-process` for async OCR + detection jobs.
 * Falls back to in-process execution when Redis is unavailable (same pattern as Sense sync).
 */
import { executeVisionProcessJob, type VisionProcessJobPayload } from './diagram-processing';

const QUEUE_NAME = 'vision-process';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

let visionQueue: any = null;
let visionWorker: any = null;
let redisReachable: boolean | null = null;

async function checkRedis(): Promise<boolean> {
  if (redisReachable !== null) return redisReachable;
  try {
    const IORedis = (await import('ioredis')).default;
    const client = new IORedis(REDIS_URL, { maxRetriesPerRequest: 1, lazyConnect: true });
    await Promise.race([
      client.ping().then(() => client.quit()),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000)),
    ]);
    redisReachable = true;
  } catch {
    redisReachable = false;
  }
  return redisReachable;
}

function getQueue(): any {
  if (visionQueue) return visionQueue;
  try {
    const { Queue } = require('bullmq');
    visionQueue = new Queue(QUEUE_NAME, { connection: { url: REDIS_URL } });
    return visionQueue;
  } catch {
    return null;
  }
}

/** Enqueue async vision processing, or run in background if Redis is down. */
export async function enqueueVisionProcessJob(job: VisionProcessJobPayload): Promise<{ via: 'bullmq' | 'direct' }> {
  const reachable = await checkRedis();
  const q = reachable ? getQueue() : null;
  if (q) {
    try {
      await q.add('vision-process', job, {
        attempts: 2,
        backoff: { type: 'exponential', delay: 4000 },
        removeOnComplete: { count: 200 },
        removeOnFail: { count: 80 },
      });
      return { via: 'bullmq' };
    } catch (e) {
      console.warn('[vision-process-queue] enqueue failed, falling back to direct:', (e as Error).message);
    }
  }

  executeVisionProcessJob(job).catch((err: Error) =>
    console.error('[vision-process] Direct job failed:', err.message)
  );
  return { via: 'direct' };
}

export async function isVisionProcessRedisReachable(): Promise<boolean> {
  return checkRedis();
}

export async function startVisionProcessWorker(): Promise<void> {
  const reachable = await checkRedis();
  if (!reachable) {
    console.log('[vision-process-worker] Redis unavailable — detection queue runs in direct fallback only');
    return;
  }
  if (visionWorker) return;
  try {
    const { Worker } = require('bullmq');
    visionWorker = new Worker(
      QUEUE_NAME,
      async (bullJob: { data: VisionProcessJobPayload }) => {
        await executeVisionProcessJob(bullJob.data);
      },
      {
        connection: { url: REDIS_URL },
        concurrency: 2,
      }
    );
    visionWorker.on('failed', (job: { id?: string } | undefined, err: Error) => {
      console.error('[vision-process-worker] Job failed:', job?.id, err?.message);
    });
    console.log('[vision-process-worker] started');
  } catch (e: unknown) {
    console.warn('[vision-process-worker] startup failed:', e instanceof Error ? e.message : e);
  }
}
