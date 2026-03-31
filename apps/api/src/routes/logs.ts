import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import { getDb } from '../services/database';

const logs = new Hono();
logs.use('/v1/logs*', authMiddleware);

// GET /v1/logs — list logs with filtering + pagination
logs.get('/v1/logs', async (c) => {
  const db = getDb();
  const level = c.req.query('level') || 'all';          // all/debug/info/warn/error
  const source = c.req.query('source') || 'all';        // all/http/api/pulse/orbit/...
  const search = c.req.query('search') || '';
  const limit = Math.min(500, Math.max(10, parseInt(c.req.query('limit') || '100')));
  const offset = Math.max(0, parseInt(c.req.query('offset') || '0'));

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (level !== 'all') { conditions.push('level = ?'); params.push(level); }
  if (source !== 'all') { conditions.push('source = ?'); params.push(source); }
  if (search) { conditions.push('(event LIKE ? OR message LIKE ? OR path LIKE ?)'); params.push(`%${search}%`, `%${search}%`, `%${search}%`); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db.prepare(`SELECT * FROM app_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, limit, offset) as Record<string, unknown>[];
  const total = (db.prepare(`SELECT COUNT(*) as cnt FROM app_logs ${where}`).get(...params) as { cnt: number }).cnt;

  return c.json({ logs: rows, total, limit, offset });
});

// GET /v1/logs/stats — summary for dashboard
logs.get('/v1/logs/stats', async (c) => {
  const db = getDb();
  const since = c.req.query('since') || '24h';
  const interval = since === '1h' ? '-1 hour' : since === '7d' ? '-7 days' : '-24 hours';

  const counts = db.prepare(
    `SELECT level, COUNT(*) as cnt FROM app_logs WHERE created_at > datetime('now', ?) GROUP BY level`
  ).all(interval) as { level: string; cnt: number }[];

  const slowRequests = (db.prepare(
    `SELECT COUNT(*) as cnt FROM app_logs WHERE source='http' AND duration_ms > 500 AND created_at > datetime('now', ?)`
  ).get(interval) as { cnt: number }).cnt;

  const p95 = db.prepare(
    `SELECT duration_ms FROM app_logs WHERE source='http' AND duration_ms IS NOT NULL AND created_at > datetime('now', ?)
     ORDER BY duration_ms DESC LIMIT 1 OFFSET (SELECT MAX(1, CAST(COUNT(*)*0.05 AS INTEGER)) FROM app_logs WHERE source='http' AND duration_ms IS NOT NULL AND created_at > datetime('now', ?))`
  ).get(interval, interval) as { duration_ms: number } | undefined;

  const topErrors = db.prepare(
    `SELECT event, path, COUNT(*) as cnt FROM app_logs WHERE level='error' AND created_at > datetime('now', ?) GROUP BY event, path ORDER BY cnt DESC LIMIT 10`
  ).all(interval) as { event: string; path: string | null; cnt: number }[];

  const topSlow = db.prepare(
    `SELECT path, method, MAX(duration_ms) as max_ms, AVG(duration_ms) as avg_ms, COUNT(*) as cnt
     FROM app_logs WHERE source='http' AND duration_ms > 200 AND created_at > datetime('now', ?)
     GROUP BY path, method ORDER BY avg_ms DESC LIMIT 10`
  ).all(interval) as { path: string; method: string; max_ms: number; avg_ms: number; cnt: number }[];

  const byLevel: Record<string, number> = {};
  for (const r of counts) byLevel[r.level] = r.cnt;

  return c.json({
    since,
    byLevel,
    total: Object.values(byLevel).reduce((a, b) => a + b, 0),
    slowRequests,
    p95Ms: p95?.duration_ms ?? 0,
    topErrors,
    topSlow,
  });
});

// DELETE /v1/logs — clear all logs
logs.delete('/v1/logs', async (c) => {
  const db = getDb();
  db.prepare(`DELETE FROM app_logs`).run();
  return c.json({ success: true });
});

export default logs;
