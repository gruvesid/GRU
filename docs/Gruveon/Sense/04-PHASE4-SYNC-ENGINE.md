# Sense — Phase 4: Sync Engine

**Phase:** 4 of 8
**Name:** Sync Engine — Scheduled Auto-Sync, Incremental Updates, Sync Dashboard
**Status:** Planned
**Depends on:** Phase 2 (data extraction) + Phase 3 (vector indexing)

---

## Goal

Automate data freshness. Users configure a sync frequency per connector (manual / 15 min / hourly / daily / weekly). A BullMQ worker picks up scheduled jobs, runs incremental extraction (only new/changed records), re-indexes changed records in Qdrant, and updates the sync log. The Overview tab shows a live sync status timeline.

---

## Deliverables

- [ ] `apps/api/src/services/sense/sync-queue.ts` — BullMQ queue + job scheduling
- [ ] `apps/api/src/services/sense/sync-worker.ts` — Worker processor
- [ ] Cron-like scheduler: add jobs at `next_sync_at` intervals
- [ ] `GET /sync-log` API with pagination
- [ ] Web: sync status per connector (last synced, next sync, progress spinner)
- [ ] Web: Overview tab sync timeline
- [ ] Manual "Sync Now" button triggers immediate job
- [ ] Sync frequency selector in Settings tab

---

## 1. Queue Setup

**File:** `apps/api/src/services/sense/sync-queue.ts`

```typescript
import { checkRedisReachable } from '../redis';

const SENSE_SYNC_QUEUE = 'sense-sync';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

let syncQueue: any = null;
let redisReachable: boolean | null = null;

async function ensureRedis(): Promise<boolean> {
  if (redisReachable !== null) return redisReachable;
  redisReachable = await checkRedisReachable();
  return redisReachable;
}

function getQueue(): any {
  if (syncQueue) return syncQueue;
  try {
    const { Queue } = require('bullmq');
    syncQueue = new Queue(SENSE_SYNC_QUEUE, { connection: { url: REDIS_URL } });
    return syncQueue;
  } catch { return null; }
}

export interface SenseSyncJob {
  projectId: string;
  connectorId: string;
  connectorType: string;
  config: Record<string, unknown>;
  triggeredBy: 'schedule' | 'manual';
}

export async function enqueueSenseSync(payload: SenseSyncJob, delayMs = 0): Promise<boolean> {
  if (!(await ensureRedis())) {
    // Fallback: run synchronously
    const { runSenseSync } = await import('./sync-worker');
    runSenseSync(payload).catch(() => {});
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
  } catch { return false; }
}

// ── Scheduler: scan DB for connectors due for sync ──────────────────────────
// Runs every minute via setInterval
export function startSenseSyncScheduler(): void {
  setInterval(async () => {
    try {
      const due = await query(
        `SELECT id, project_id, connector_type, config
         FROM sense_connectors
         WHERE status != 'paused'
           AND sync_frequency != 'manual'
           AND next_sync_at IS NOT NULL
           AND next_sync_at <= datetime('now')`,
        []
      );
      for (const conn of due.rows as any[]) {
        await enqueueSenseSync({
          projectId: conn.project_id,
          connectorId: conn.id,
          connectorType: conn.connector_type,
          config: JSON.parse(conn.config || '{}'),
          triggeredBy: 'schedule',
        });
        // Immediately update next_sync_at to prevent duplicate scheduling
        const next = computeNextSync(conn.sync_frequency);
        await query(
          'UPDATE sense_connectors SET next_sync_at = ? WHERE id = ?',
          [next, conn.id]
        );
      }
    } catch (e) {
      console.warn('[sense-scheduler] error:', (e as Error).message);
    }
  }, 60_000); // every 60 seconds
}

export function computeNextSync(frequency: string): string | null {
  const now = new Date();
  switch (frequency) {
    case '15min':  now.setMinutes(now.getMinutes() + 15); break;
    case 'hourly': now.setHours(now.getHours() + 1); break;
    case 'daily':  now.setDate(now.getDate() + 1); break;
    case 'weekly': now.setDate(now.getDate() + 7); break;
    default: return null;
  }
  return now.toISOString();
}
```

---

## 2. Worker Processor

**File:** `apps/api/src/services/sense/sync-worker.ts`

```typescript
import { runSchemaDiscovery } from './schema-discovery';
import { extractAllTables } from './data-extractor';
import { detectRelationshipsHeuristic } from './relationship-detector';
import { indexProjectRecords } from './vector-indexer';
import { computeNextSync } from './sync-queue';

let syncWorker: any = null;

export async function startSenseSyncWorker(): Promise<void> {
  const reachable = await checkRedisReachable();
  if (!reachable) {
    console.log('[sense-sync-worker] Redis unavailable — scheduler-only mode');
    return;
  }
  try {
    const { Worker } = require('bullmq');
    syncWorker = new Worker(
      'sense-sync',
      async (job: { data: SenseSyncJob }) => {
        await runSenseSync(job.data);
      },
      {
        connection: { url: process.env.REDIS_URL || 'redis://localhost:6379' },
        concurrency: 2,  // max 2 syncs at once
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

export async function runSenseSync(payload: SenseSyncJob): Promise<void> {
  const { projectId, connectorId, connectorType, config } = payload;

  // Create sync log
  const logId = randomUUID();
  await query(
    `INSERT INTO sense_sync_log (id, project_id, connector_id, status) VALUES (?, ?, ?, 'running')`,
    [logId, projectId, connectorId]
  );

  try {
    // Mark connector as syncing
    await query(
      `UPDATE sense_connectors SET status = 'syncing', error_message = NULL WHERE id = ?`,
      [connectorId]
    );

    // Step 1: Schema discovery (picks up new tables/columns since last sync)
    await runSchemaDiscovery(projectId, connectorId, connectorType, config);

    // Step 2: Incremental data extraction
    const { tablesCount, recordsAdded, recordsUpdated } = await extractAllTables(
      projectId, connectorId, connectorType, config, logId
    );

    // Step 3: Relationship detection (re-runs — new tables might have new relationships)
    await detectRelationshipsHeuristic(projectId);

    // Step 4: Vector indexing (only new/unindexed records)
    await indexProjectRecords(projectId, connectorId);

    // Update connector status
    const next = computeNextSync(await getConnectorFrequency(connectorId));
    await query(
      `UPDATE sense_connectors SET
         status = 'connected', last_synced_at = ?, next_sync_at = ?,
         record_count = (SELECT COUNT(*) FROM sense_records WHERE connector_id = ?)
       WHERE id = ?`,
      [new Date().toISOString(), next, connectorId, connectorId]
    );

    // Update sync log
    await query(
      `UPDATE sense_sync_log SET
         status = 'success', tables_synced = ?, records_added = ?, records_updated = ?,
         completed_at = ?
       WHERE id = ?`,
      [tablesCount, recordsAdded, recordsUpdated, new Date().toISOString(), logId]
    );

    console.log(`[sense-sync] ✅ ${connectorId} — +${recordsAdded} records, ${tablesCount} tables`);

  } catch (err: any) {
    await query(
      `UPDATE sense_sync_log SET status = 'error', error_message = ?, completed_at = ? WHERE id = ?`,
      [err.message, new Date().toISOString(), logId]
    );
    await query(
      `UPDATE sense_connectors SET status = 'error', error_message = ? WHERE id = ?`,
      [err.message, connectorId]
    );
    throw err;
  }
}
```

---

## 3. Incremental Sync Logic

The key to performance is only fetching records that changed since the last sync.

### Cursor-Based Incremental (for APIs, Postgres, Salesforce)

Each connector type implements a cursor. After each sync:
- `sense_tables.last_sync_cursor` stores the watermark (last processed ID, last timestamp, last page offset)

**Time-based watermark** (preferred for Salesforce, REST APIs with `updated_at` fields):
```typescript
// In extractAllTables, if table has a date_col:
const lastSyncedAt = connector.last_synced_at;
if (lastSyncedAt && table.dateCol) {
  // Pass watermark to connector: only fetch records newer than lastSyncedAt
  const result = await connector.extractRecords(config, table.name, {
    limit: BATCH_SIZE,
    since: lastSyncedAt,  // connector applies: WHERE updated_at > lastSyncedAt
  });
}
```

**ID-based watermark** (for databases with sequential IDs):
```typescript
const cursor = table.last_sync_cursor;  // e.g., "1234" (last processed ID)
// Query: WHERE id > :cursor ORDER BY id ASC LIMIT :batchSize
```

**Full refresh** (CSV, Google Sheets — no incremental support):
- Delete old records for this connector+table before re-inserting
- Or compare hashes to detect changes

### Deduplication

For upserts in `sense_records`:
```typescript
// Check if external_id already exists
const existing = await query(
  'SELECT id, data FROM sense_records WHERE connector_id = ? AND table_id = ? AND external_id = ?',
  [connectorId, tableId, externalId]
);
if (existing.rows.length > 0) {
  const old = existing.rows[0] as any;
  if (old.data !== JSON.stringify(record)) {
    // Record changed — update it and mark for re-indexing
    await query(
      'UPDATE sense_records SET data = ?, vector_indexed = 0, synced_at = ? WHERE id = ?',
      [JSON.stringify(record), new Date().toISOString(), old.id]
    );
    recordsUpdated++;
  }
  // else: identical, skip
} else {
  // New record
  await query('INSERT INTO sense_records ...', [...]);
  recordsAdded++;
}
```

---

## 4. API Routes

```typescript
// POST /v1/sense/projects/:projectId/connectors/:connectorId/sync
// Manual trigger (already in Phase 2, now wired to real worker)
sense.post('/v1/sense/projects/:projectId/connectors/:connectorId/sync', async (c) => {
  const { projectId, connectorId } = c.req.param();
  const connector = await getConnector(projectId, connectorId, user.id);
  if (!connector) return c.json({ error: 'Not found' }, 404);

  const queued = await enqueueSenseSync({
    projectId,
    connectorId,
    connectorType: connector.connector_type,
    config: JSON.parse(connector.config || '{}'),
    triggeredBy: 'manual',
  });

  return c.json({ queued, message: queued ? 'Sync queued' : 'Sync started (fallback mode)' });
});

// GET /v1/sense/projects/:id/sync-log
sense.get('/v1/sense/projects/:id/sync-log', async (c) => {
  const id = c.req.param('id');
  const limit = Math.min(50, parseInt(c.req.query('limit') || '20'));
  const log = await query(
    `SELECT ssl.*, sc.name as connector_name
     FROM sense_sync_log ssl
     JOIN sense_connectors sc ON sc.id = ssl.connector_id
     WHERE ssl.project_id = ?
     ORDER BY ssl.started_at DESC LIMIT ?`,
    [id, limit]
  );
  return c.json({ log: log.rows });
});

// PATCH /v1/sense/projects/:projectId/connectors/:connectorId
// Update sync frequency → recalculates next_sync_at
sense.patch('/v1/sense/projects/:projectId/connectors/:connectorId', async (c) => {
  const body = await c.req.json();
  const updates: string[] = [];
  const params: unknown[] = [];
  if (body.sync_frequency !== undefined) {
    updates.push('sync_frequency = ?', 'next_sync_at = ?');
    params.push(body.sync_frequency, computeNextSync(body.sync_frequency));
  }
  // ... other fields
  await query(`UPDATE sense_connectors SET ${updates.join(', ')} WHERE id = ?`, [...params, connectorId]);
  return c.json({ updated: true });
});
```

---

## 5. Startup Integration

**`apps/api/src/index.ts`** — add:

```typescript
import { startSenseSyncWorker, startSenseSyncScheduler } from './services/sense/sync-worker';
import { initSenseSchema } from './routes/sense';

// In server startup:
await initSenseSchema();
await startSenseSyncWorker();
startSenseSyncScheduler();
```

---

## 6. Web — Sync Status UI

### Connector Status Card (Overview tab)

```tsx
<Card key={connector.id} className="relative overflow-hidden">
  <CardContent className="flex items-center justify-between py-4">
    <div className="flex items-center gap-3">
      <ConnectorIcon type={connector.connectorType} className="h-8 w-8" />
      <div>
        <p className="font-semibold">{connector.name}</p>
        <p className="text-xs text-muted-foreground">
          {connector.tableCount} tables · {connector.recordCount.toLocaleString()} records
        </p>
        <div className="flex items-center gap-2 mt-1">
          <StatusDot status={connector.status} />
          <span className="text-xs text-muted-foreground">
            {connector.status === 'syncing' ? 'Syncing now…' :
             connector.lastSyncedAt ? `Synced ${formatRelativeTime(connector.lastSyncedAt)}` :
             'Never synced'}
          </span>
          {connector.nextSyncAt && connector.status !== 'syncing' && (
            <span className="text-xs text-muted-foreground">
              · Next: {formatRelativeTime(connector.nextSyncAt)}
            </span>
          )}
        </div>
      </div>
    </div>
    <div className="flex items-center gap-2">
      <SyncFrequencyBadge frequency={connector.syncFrequency} />
      <Button
        size="sm" variant="outline"
        onClick={() => handleSyncNow(connector.id)}
        disabled={connector.status === 'syncing'}
      >
        {connector.status === 'syncing'
          ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
          : <RefreshCw className="h-3.5 w-3.5" />
        }
        {connector.status === 'syncing' ? 'Syncing…' : 'Sync Now'}
      </Button>
    </div>
  </CardContent>
  {connector.status === 'syncing' && (
    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary/20">
      <div className="h-full bg-primary animate-pulse w-2/3" />
    </div>
  )}
  {connector.errorMessage && (
    <div className="px-4 pb-3 flex items-center gap-2 text-xs text-red-600">
      <AlertTriangle className="h-3.5 w-3.5" />
      {connector.errorMessage}
    </div>
  )}
</Card>
```

### Sync Frequency Badge

```tsx
const FREQ_LABELS: Record<string, { label: string; color: string }> = {
  manual:  { label: 'Manual',  color: 'text-muted-foreground border-input' },
  '15min': { label: '15 min',  color: 'text-blue-600 border-blue-300' },
  hourly:  { label: 'Hourly',  color: 'text-emerald-600 border-emerald-300' },
  daily:   { label: 'Daily',   color: 'text-violet-600 border-violet-300' },
  weekly:  { label: 'Weekly',  color: 'text-amber-600 border-amber-300' },
};
```

### Sync Frequency Selector (Settings tab)

```tsx
<div className="space-y-2">
  <Label>Auto-Sync Frequency</Label>
  <select
    value={connectorSettings.syncFrequency}
    onChange={(e) => updateConnectorFrequency(connector.id, e.target.value)}
    className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
  >
    <option value="manual">Manual only</option>
    <option value="15min">Every 15 minutes</option>
    <option value="hourly">Every hour</option>
    <option value="daily">Every day</option>
    <option value="weekly">Every week</option>
  </select>
  {connector.nextSyncAt && connector.syncFrequency !== 'manual' && (
    <p className="text-xs text-muted-foreground">
      Next sync: {new Date(connector.nextSyncAt).toLocaleString()}
    </p>
  )}
</div>
```

### Sync History Timeline (Overview tab)

```tsx
<Card>
  <CardHeader className="pb-2">
    <CardTitle className="text-sm flex items-center gap-2">
      <History className="h-4 w-4" />
      Recent Syncs
    </CardTitle>
  </CardHeader>
  <CardContent>
    <div className="space-y-2">
      {syncLog.map((entry) => (
        <div key={entry.id} className="flex items-center gap-3 text-sm">
          <StatusIcon status={entry.status} />
          <span className="text-muted-foreground text-xs w-32 shrink-0">
            {formatRelativeTime(entry.startedAt)}
          </span>
          <span className="font-medium">{entry.connectorName}</span>
          <span className="text-muted-foreground ml-auto text-xs">
            {entry.status === 'success'
              ? `+${entry.recordsAdded} records`
              : entry.status === 'running'
              ? 'In progress…'
              : entry.errorMessage?.slice(0, 40)}
          </span>
        </div>
      ))}
    </div>
  </CardContent>
</Card>
```

---

## 7. Phase 4 Completion Checklist

### Worker
- [ ] `sense-sync` BullMQ queue created
- [ ] Worker processes jobs: schema discovery → extraction → relationships → vector index
- [ ] Concurrency capped at 2 simultaneous syncs
- [ ] 3 retry attempts with exponential backoff
- [ ] Fallback to synchronous execution when Redis unavailable
- [ ] `startSenseSyncWorker()` and `startSenseSyncScheduler()` called at server startup

### Scheduler
- [ ] Scans `sense_connectors` every 60s for `next_sync_at <= now`
- [ ] Enqueues job and immediately updates `next_sync_at` to prevent duplicates
- [ ] `computeNextSync()` correctly calculates next time per frequency

### Incremental Sync
- [ ] Records with matching `external_id` are updated not duplicated
- [ ] Changed records have `vector_indexed = 0` reset (will be re-indexed)
- [ ] Time-based watermark used for connectors with `date_col`
- [ ] CSV/Google Sheets do full refresh with deduplication by hash

### API
- [ ] `POST /connectors/:cid/sync` enqueues job, returns `{queued: true}`
- [ ] `GET /sync-log` returns last 20 sync runs with connector name
- [ ] `PATCH /connectors/:cid` updates `sync_frequency` + recalculates `next_sync_at`

### Frontend
- [ ] Connector card shows status (connected / syncing / error)
- [ ] Progress animation during sync
- [ ] "Sync Now" button triggers immediate sync, disables during sync
- [ ] Last synced + next sync timestamps visible
- [ ] Sync frequency selector in Settings tab
- [ ] Sync history timeline on Overview tab (last 10 runs)
- [ ] Error message shown when `status = 'error'`
- [ ] Auto-refreshes connector status every 15s during active sync
