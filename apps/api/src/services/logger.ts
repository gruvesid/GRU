import fs from 'fs';
import path from 'path';
import { getDb } from './database';

type Level = 'debug' | 'info' | 'warn' | 'error';

const LOG_DIR = path.join(process.cwd(), 'logs');
const LOG_FILE = path.join(LOG_DIR, 'app.log');
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10MB

function ensureLogDir() {
  try { if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true }); } catch {}
}

function rotateIfNeeded() {
  try {
    const stat = fs.statSync(LOG_FILE);
    if (stat.size > MAX_FILE_BYTES) {
      fs.renameSync(LOG_FILE, LOG_FILE + '.1');
    }
  } catch {}
}

function writeFile(line: string) {
  try {
    rotateIfNeeded();
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

function writeDb(level: Level, source: string, event: string, message?: string, extra?: {
  duration_ms?: number; status_code?: number; method?: string; path?: string; user_id?: string; metadata?: string;
}) {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO app_logs (level, source, event, message, duration_ms, status_code, method, path, user_id, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      level, source, event, message ?? null,
      extra?.duration_ms ?? null, extra?.status_code ?? null,
      extra?.method ?? null, extra?.path ?? null,
      extra?.user_id ?? null, extra?.metadata ?? null
    );
  } catch {}
}

function log(level: Level, source: string, event: string, data?: Record<string, unknown>) {
  const entry = { level, source, event, ts: new Date().toISOString(), ...data };
  const line = JSON.stringify(entry);
  // Console
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
  // File
  writeFile(line);
  // DB
  writeDb(level, source, event, data?.msg as string | undefined, {
    metadata: data && Object.keys(data).length ? JSON.stringify(data) : undefined,
  });
}

export const appLogger = {
  debug(event: string, data?: Record<string, unknown>, source = 'api') { log('debug', source, event, data); },
  info(event: string, data?: Record<string, unknown>, source = 'api') { log('info', source, event, data); },
  warn(event: string, data?: Record<string, unknown>, source = 'api') { log('warn', source, event, data); },
  error(event: string, data?: Record<string, unknown>, source = 'api') { log('error', source, event, data); },

  http(method: string, reqPath: string, status: number, durationMs: number, userId?: string) {
    const level: Level =
      status >= 500 || durationMs > 2000 ? 'error' :
      status >= 400 || durationMs > 500 ? 'warn' : 'info';
    const entry = { level, source: 'http', event: 'http.request', ts: new Date().toISOString(), method, path: reqPath, status, duration_ms: durationMs, user_id: userId };
    const line = JSON.stringify(entry);
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
    writeFile(line);
    writeDb(level, 'http', 'http.request', undefined, {
      duration_ms: durationMs, status_code: status, method, path: reqPath, user_id: userId,
    });
  },

  init() {
    ensureLogDir();
    // Prune old logs (non-blocking)
    setTimeout(() => {
      try {
        const db = getDb();
        const deleted = db.prepare(`DELETE FROM app_logs WHERE created_at < datetime('now', '-30 days')`).run();
        if (deleted.changes > 0) console.log(`[logger] Pruned ${deleted.changes} old log entries`);
      } catch {}
    }, 5000);
  },
};
