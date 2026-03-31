/**
 * Pulse BullMQ Queues — async email ingestion and signal extraction.
 * Falls back to direct run if Redis unavailable.
 */
import { runPulseIngest, type IngestPayload } from './ingest';
import { runSignalExtraction, type SignalPayload } from './signal-worker';
import { runHealthComputation, type HealthPayload } from './health-worker';
import { runSummaryGeneration, type SummaryPayload } from './summary-worker';
import { query } from '../database';

const INGEST_QUEUE = 'pulse-ingest';
const SIGNAL_QUEUE = 'pulse-signals';
const HEALTH_QUEUE = 'pulse-health';
const SUMMARY_QUEUE = 'pulse-summaries';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

let queue: any = null;
let worker: any = null;
let redisChecked = false;
let redisReachable = false;

async function checkRedisReachable(): Promise<boolean> {
  if (redisChecked) return redisReachable;
  redisChecked = true;
  try {
    const net = require('net');
    const url = new URL(REDIS_URL);
    const host = url.hostname || '127.0.0.1';
    const port = parseInt(url.port || '6379');
    return await new Promise<boolean>((resolve) => {
      const sock = net.createConnection({ host, port, timeout: 1500 }, () => {
        sock.destroy();
        redisReachable = true;
        resolve(true);
      });
      sock.on('error', () => {
        sock.destroy();
        resolve(false);
      });
      sock.on('timeout', () => {
        sock.destroy();
        resolve(false);
      });
    });
  } catch {
    return false;
  }
}

function getIngestQueue(): any {
  if (queue) return queue;
  if (!redisReachable) return null;
  try {
    const { Queue } = require('bullmq');
    queue = new Queue(INGEST_QUEUE, { connection: { url: REDIS_URL } });
    return queue;
  } catch {
    return null;
  }
}

let signalQueue: any = null;
function getSignalQueue(): any {
  if (signalQueue) return signalQueue;
  if (!redisReachable) return null;
  try {
    const { Queue } = require('bullmq');
    signalQueue = new Queue(SIGNAL_QUEUE, { connection: { url: REDIS_URL } });
    return signalQueue;
  } catch {
    return null;
  }
}

let healthQueue: any = null;
function getHealthQueue(): any {
  if (healthQueue) return healthQueue;
  if (!redisReachable) return null;
  try {
    const { Queue } = require('bullmq');
    healthQueue = new Queue(HEALTH_QUEUE, { connection: { url: REDIS_URL } });
    return healthQueue;
  } catch {
    return null;
  }
}

let summaryQueue: any = null;
function getSummaryQueue(): any {
  if (summaryQueue) return summaryQueue;
  if (!redisReachable) return null;
  try {
    const { Queue } = require('bullmq');
    summaryQueue = new Queue(SUMMARY_QUEUE, { connection: { url: REDIS_URL } });
    return summaryQueue;
  } catch {
    return null;
  }
}

export async function addPulseIngestJob(payload: IngestPayload): Promise<boolean> {
  if (!redisChecked) await checkRedisReachable();
  const q = getIngestQueue();
  if (!q) return false;
  try {
    await q.add('ingest', payload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: { count: 200 },
    });
    return true;
  } catch {
    return false;
  }
}

export function isPulseQueueAvailable(): boolean {
  return getIngestQueue() !== null;
}

export async function addPulseSignalJobs(
  emailIds: string[],
  userId: string,
  projectId: string
): Promise<number> {
  if (!emailIds.length) return 0;
  if (!redisChecked) await checkRedisReachable();
  const q = getSignalQueue();
  let count = 0;
  for (const emailId of emailIds) {
    if (q) {
      try {
        await q.add('extract', { emailId, userId, projectId } as SignalPayload, {
          attempts: 2,
          backoff: { type: 'exponential', delay: 1000 },
          removeOnComplete: { count: 500 },
        });
        count++;
      } catch {
        try {
          await runSignalExtraction({ emailId, userId, projectId });
          count++;
        } catch {
          /* skip */
        }
      }
    } else {
      try {
        await runSignalExtraction({ emailId, userId, projectId });
        count++;
      } catch {
        /* skip */
      }
    }
  }
  return count;
}

export async function addPulseHealthJob(projectId: string, userId: string): Promise<boolean> {
  if (!redisChecked) await checkRedisReachable();
  const q = getHealthQueue();
  if (q) {
    try {
      await q.add('compute', { projectId, userId } as HealthPayload, {
        attempts: 2,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: { count: 200 },
      });
      return true;
    } catch {
      try {
        await runHealthComputation({ projectId, userId });
        return true;
      } catch {
        return false;
      }
    }
  }
  try {
    await runHealthComputation({ projectId, userId });
    return true;
  } catch {
    return false;
  }
}

export async function addPulseSummaryJob(payload: SummaryPayload): Promise<boolean> {
  if (!redisChecked) await checkRedisReachable();
  const q = getSummaryQueue();
  if (q) {
    try {
      await q.add('generate', payload, {
        attempts: 2,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { count: 200 },
      });
      return true;
    } catch {
      try {
        await runSummaryGeneration(payload);
        return true;
      } catch {
        return false;
      }
    }
  }
  try {
    await runSummaryGeneration(payload);
    return true;
  } catch {
    return false;
  }
}

export async function startPulseIngestWorker(): Promise<void> {
  if (worker) return;
  const reachable = await checkRedisReachable();
  if (!reachable) {
    console.log('[pulse-queue] Redis not available — worker disabled');
    return;
  }
  try {
    const { Worker } = require('bullmq');
    worker = new Worker(
      INGEST_QUEUE,
      async (job: { data: IngestPayload }) => {
        const result = await runPulseIngest(job.data);
        if (result.newEmailIds?.length) {
          console.log(`[pulse-ingest-worker] Auto-chaining signal extraction + health score for project ${job.data.projectId} (${result.newEmailIds.length} new emails)`);
          let signalsExtracted = 0;
          // Run signal extraction for each new email sequentially so health score
          // is computed only after all signals have been persisted.
          try {
            for (const emailId of result.newEmailIds) {
              try {
                await runSignalExtraction({ emailId, userId: job.data.userId, projectId: job.data.projectId });
                // Count signals written for this email
                const sigCount = await query(
                  `SELECT COUNT(*) as cnt FROM pulse_signals WHERE email_id = ?`,
                  [emailId]
                );
                signalsExtracted += Number((sigCount.rows[0] as { cnt: number })?.cnt ?? 0);
              } catch (sigErr) {
                console.warn(`[pulse-ingest-worker] Signal extraction failed for email ${emailId}:`, (sigErr as Error).message);
              }
            }
          } catch (signalsErr) {
            console.warn('[pulse-ingest-worker] Signal extraction phase error:', (signalsErr as Error).message);
          }
          // Update log with signals count (logId is stored in ingest result)
          if ((result as any).logId) {
            await query(
              `UPDATE pulse_email_ingest_log SET signals_count = ? WHERE id = ?`,
              [signalsExtracted, (result as any).logId]
            ).catch(() => {});
          }
          // Now that signals are all written, compute health score
          try {
            await runHealthComputation({ projectId: job.data.projectId, userId: job.data.userId });
            console.log(`[pulse-ingest-worker] Health score updated for project ${job.data.projectId}`);
          } catch (healthErr) {
            console.warn('[pulse-ingest-worker] Health computation failed (ingest still counted as success):', (healthErr as Error).message);
          }
        }
      },
      {
        connection: { url: REDIS_URL },
        concurrency: 1,
      }
    );
    worker.on('failed', (job: any, err: any) => {
      console.error('[pulse-queue] Ingest job failed:', job?.id, err?.message);
    });
    worker.on('error', () => {});
    console.log('[pulse-queue] Ingest worker started');
  } catch (e: any) {
    console.warn('[pulse-queue] Ingest worker failed:', e?.message);
  }
}

let signalWorker: any = null;
export async function startPulseSignalWorker(): Promise<void> {
  if (signalWorker) return;
  const reachable = await checkRedisReachable();
  if (!reachable) return;
  try {
    const { Worker } = require('bullmq');
    signalWorker = new Worker(
      SIGNAL_QUEUE,
      async (job: { data: SignalPayload }) => {
        await runSignalExtraction(job.data);
      },
      {
        connection: { url: REDIS_URL },
        concurrency: 4,
      }
    );
    signalWorker.on('failed', (job: any, err: any) => {
      console.error('[pulse-queue] Signal job failed:', job?.id, err?.message);
    });
    signalWorker.on('error', () => {});
    console.log('[pulse-queue] Signal worker started (concurrency: 4)');
  } catch (e: any) {
    console.warn('[pulse-queue] Signal worker failed:', e?.message);
  }
}

let healthWorker: any = null;
export async function startPulseHealthWorker(): Promise<void> {
  if (healthWorker) return;
  const reachable = await checkRedisReachable();
  if (!reachable) return;
  try {
    const { Worker } = require('bullmq');
    healthWorker = new Worker(
      HEALTH_QUEUE,
      async (job: { data: HealthPayload }) => {
        await runHealthComputation(job.data);
      },
      {
        connection: { url: REDIS_URL },
        concurrency: 5,
      }
    );
    healthWorker.on('failed', (job: any, err: any) => {
      console.error('[pulse-queue] Health job failed:', job?.id, err?.message);
    });
    healthWorker.on('error', () => {});
    console.log('[pulse-queue] Health worker started');
  } catch (e: any) {
    console.warn('[pulse-queue] Health worker failed:', e?.message);
  }
}

let summaryWorker: any = null;
export async function startPulseSummaryWorker(): Promise<void> {
  if (summaryWorker) return;
  const reachable = await checkRedisReachable();
  if (!reachable) return;
  try {
    const { Worker } = require('bullmq');
    summaryWorker = new Worker(
      SUMMARY_QUEUE,
      async (job: { data: SummaryPayload }) => {
        await runSummaryGeneration(job.data);
      },
      {
        connection: { url: REDIS_URL },
        concurrency: 1,
      }
    );
    summaryWorker.on('failed', (job: any, err: any) => {
      console.error('[pulse-queue] Summary job failed:', job?.id, err?.message);
    });
    summaryWorker.on('error', () => {});
    console.log('[pulse-queue] Summary worker started');
  } catch (e: any) {
    console.warn('[pulse-queue] Summary worker failed:', e?.message);
  }
}
