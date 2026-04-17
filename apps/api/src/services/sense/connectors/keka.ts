/**
 * Gruveon Sense — Keka HRIS Connector.
 *
 * Auth:   OAuth2 client_credentials via https://login.keka.com/connect/token
 * Scope:  kekaapi
 * API:    https://{company}.keka.com/api/v1/
 *
 * Objects synced by default:
 *   employees      → /hris/employees
 *   departments    → /hris/departments
 *   locations      → /hris/locations
 *   job_titles     → /hris/jobtitles
 *   leave_types    → /time/leavetypes
 *   leave_balances → /time/leavebalance
 */

import { DiscoveredTable, ExtractionResult, SenseConnectorInterface, detectDataType } from '../connector-interface';

export interface KekaConfig {
  base_url: string;       // e.g. https://gruve.keka.com
  client_id: string;
  client_secret: string;
  api_key: string;
  objects?: string[];     // subset of KEKA_OBJECTS keys; default = all
}

/**
 * Default objects available with standard Keka API key permissions.
 * Leave/time endpoints require additional HR admin role — add under `objects_extended`.
 */
const KEKA_OBJECTS: Record<string, string> = {
  employees:   '/hris/employees',
  departments: '/hris/departments',
  locations:   '/hris/locations',
  job_titles:  '/hris/jobtitles',
};

/** Extended objects — requires HR/Payroll admin permissions in Keka */
export const KEKA_EXTENDED_OBJECTS: Record<string, string> = {
  leave_types:    '/time/leavetypes',
  leave_balances: '/time/leavebalance',
};

/** Token cache: keyed by `${client_id}|${api_key}` */
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

async function getAccessToken(cfg: KekaConfig): Promise<string> {
  const cacheKey = `${cfg.client_id}|${cfg.api_key}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  // Keka uses a custom grant_type "kekaapi" — NOT standard client_credentials
  const body = new URLSearchParams({
    grant_type:    'kekaapi',
    client_id:     cfg.client_id,
    client_secret: cfg.client_secret,
    api_key:       cfg.api_key,
  });

  const res = await fetch('https://login.keka.com/connect/token', {
    method:  'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent':   'Mozilla/5.0 Gruveon-Sense/1.0',
    },
    body: body.toString(),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Keka auth failed (HTTP ${res.status}): ${text.slice(0, 300)}`);
  }

  const json = await res.json() as { access_token: string; expires_in: number };
  if (!json.access_token) {
    throw new Error('Keka auth response did not contain access_token');
  }

  // Cache with 30-minute safety margin (token valid 24h)
  tokenCache.set(cacheKey, {
    token:     json.access_token,
    expiresAt: Date.now() + (json.expires_in - 1800) * 1000,
  });

  return json.access_token;
}

async function fetchKekaPage(
  baseUrl: string,
  path: string,
  token: string,
  pageNumber = 1,
  pageSize = 100
): Promise<{ records: Record<string, unknown>[]; nextPage: string | null; totalRecords: number }> {
  const url = new URL(`${baseUrl.replace(/\/$/, '')}/api/v1${path}`);
  url.searchParams.set('pageNumber', String(pageNumber));
  url.searchParams.set('pageSize', String(pageSize));

  const res = await fetch(url.toString(), {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type':  'application/json',
      'User-Agent':    'Mozilla/5.0 Gruveon-Sense/1.0',
    },
    signal: AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Keka API ${path} returned HTTP ${res.status}: ${text.slice(0, 300)}`);
  }

  const json = await res.json() as Record<string, unknown>;

  // Keka wraps data in a `data` key; handle both array and object responses
  let records: Record<string, unknown>[] = [];
  if (Array.isArray(json.data)) {
    records = json.data as Record<string, unknown>[];
  } else if (typeof json.data === 'object' && json.data !== null) {
    records = [json.data as Record<string, unknown>];
  } else if (Array.isArray(json)) {
    records = json as unknown as Record<string, unknown>[];
  }

  const nextPage = (json.nextPage && typeof json.nextPage === 'string') ? json.nextPage : null;
  const totalRecords = typeof json.totalRecords === 'number' ? json.totalRecords : records.length;

  return { records, nextPage, totalRecords };
}

async function fetchAllPages(
  baseUrl: string,
  path: string,
  token: string,
  maxPages = 50
): Promise<Record<string, unknown>[]> {
  const all: Record<string, unknown>[] = [];
  let pageNumber = 1;

  for (let i = 0; i < maxPages; i++) {
    const { records, nextPage } = await fetchKekaPage(baseUrl, path, token, pageNumber, 100);
    all.push(...records);
    if (!nextPage || records.length === 0) break;
    pageNumber++;
    // Respect Keka's 50 req/min rate limit — small delay between pages
    if (i > 0) await new Promise((r) => setTimeout(r, 300));
  }

  return all;
}

export class KekaConnector implements SenseConnectorInterface {
  async discoverSchema(config: Record<string, unknown>): Promise<DiscoveredTable[]> {
    const cfg = config as unknown as KekaConfig;
    const token = await getAccessToken(cfg);
    const allEndpoints: Record<string, string> = { ...KEKA_OBJECTS, ...KEKA_EXTENDED_OBJECTS };
    ALL_KEKA_ENDPOINTS.forEach(ep => { allEndpoints[ep.key] = ep.path; });
    const objectKeys = cfg.objects?.length ? cfg.objects : Object.keys(KEKA_OBJECTS);
    const tables: DiscoveredTable[] = [];

    for (const objKey of objectKeys) {
      const path = allEndpoints[objKey];
      if (!path) continue;

      try {
        const { records, totalRecords } = await fetchKekaPage(cfg.base_url, path, token, 1, 5);

        if (records.length === 0) {
          tables.push({ name: objKey, columns: [], rowCountEstimate: 0, description: `Keka ${objKey}` });
          continue;
        }

        const sample = records[0];
        const columns = Object.keys(sample).map((key) => ({
          name:         key,
          dataType:     detectDataType(records.slice(0, 5).map((r) => r[key])),
          isNullable:   true,
          isPrimaryKey: key === 'id' || key === 'employeeId' || key === 'departmentId',
          sampleValues: records.slice(0, 5).map((r) => r[key]),
        }));

        tables.push({
          name:             objKey,
          columns,
          rowCountEstimate: totalRecords,
          description:      `Keka HRIS — ${objKey.replace(/_/g, ' ')}`,
        });
      } catch (err) {
        tables.push({
          name:             objKey,
          columns:          [],
          rowCountEstimate: 0,
          description:      `Discovery failed: ${(err as Error).message}`,
        });
      }
    }

    return tables;
  }

  async extractRecords(
    config: Record<string, unknown>,
    tableName: string,
    options: { limit: number; cursor?: string }
  ): Promise<ExtractionResult> {
    const cfg = config as unknown as KekaConfig;
    // Check both default and all known endpoints
    const allEndpoints: Record<string, string> = { ...KEKA_OBJECTS, ...KEKA_EXTENDED_OBJECTS };
    ALL_KEKA_ENDPOINTS.forEach(ep => { allEndpoints[ep.key] = ep.path; });
    const path = allEndpoints[tableName];
    if (!path) throw new Error(`Unknown Keka object: "${tableName}"`);

    const token = await getAccessToken(cfg);
    const maxPages = Math.ceil(options.limit / 100);
    const records = await fetchAllPages(cfg.base_url, path, token, maxPages);

    return {
      tableName,
      records:    records.slice(0, options.limit),
      totalCount: records.length,
      hasMore:    false,
    };
  }
}

/**
 * ALL known Keka API endpoints — probed during smart discovery.
 * Grouped by category for UI display.
 */
const ALL_KEKA_ENDPOINTS: { key: string; path: string; category: string; description: string }[] = [
  // HRIS Core
  { key: 'employees',       path: '/hris/employees',        category: 'HRIS',      description: 'Employee profiles, contact info, employment details' },
  { key: 'departments',     path: '/hris/departments',      category: 'HRIS',      description: 'Department hierarchy and structure' },
  { key: 'locations',       path: '/hris/locations',        category: 'HRIS',      description: 'Office locations and addresses' },
  { key: 'job_titles',      path: '/hris/jobtitles',        category: 'HRIS',      description: 'Job titles and designations' },
  // Time & Attendance
  { key: 'leave_types',     path: '/time/leavetypes',       category: 'Time',      description: 'Leave type definitions (casual, sick, etc.)' },
  { key: 'leave_balances',  path: '/time/leavebalance',     category: 'Time',      description: 'Employee leave balances' },
  // Payroll (requires payroll admin)
  { key: 'pay_groups',      path: '/payroll/paygroups',     category: 'Payroll',   description: 'Payroll group definitions' },
  { key: 'pay_cycles',      path: '/payroll/paycycles',     category: 'Payroll',   description: 'Pay cycle configurations' },
  // Performance
  { key: 'goals',           path: '/pms/goals',             category: 'Performance', description: 'Employee goals and OKRs' },
  // Assets
  { key: 'asset_types',     path: '/assets/types',          category: 'Assets',    description: 'Asset type definitions' },
];

/**
 * Smart endpoint discovery — probes all known Keka API paths with the given credentials.
 * Returns which endpoints are accessible (200) vs forbidden (403) vs not found (404).
 */
export async function discoverKekaEndpoints(cfg: KekaConfig): Promise<{
  ok: boolean;
  endpoints: { key: string; path: string; category: string; description: string; accessible: boolean; recordCount: number; error?: string }[];
  accessibleCount: number;
  totalProbed: number;
}> {
  const token = await getAccessToken(cfg);
  const results: { key: string; path: string; category: string; description: string; accessible: boolean; recordCount: number; error?: string }[] = [];

  for (const ep of ALL_KEKA_ENDPOINTS) {
    try {
      const { totalRecords } = await fetchKekaPage(cfg.base_url, ep.path, token, 1, 1);
      results.push({ ...ep, accessible: true, recordCount: totalRecords });
    } catch (err) {
      const msg = (err as Error).message;
      results.push({ ...ep, accessible: false, recordCount: 0, error: msg.includes('403') ? 'Requires admin permission' : msg.slice(0, 100) });
    }
    // Small delay to respect rate limits
    await new Promise(r => setTimeout(r, 200));
  }

  return {
    ok: true,
    endpoints: results,
    accessibleCount: results.filter(r => r.accessible).length,
    totalProbed: results.length,
  };
}

/** Standalone connection test — returns status + first employee sample */
export async function testKekaConnection(cfg: KekaConfig): Promise<{
  ok: boolean;
  message: string;
  baseUrl: string;
  objectCounts?: Record<string, number>;
  error?: string;
}> {
  try {
    const token = await getAccessToken(cfg);
    const counts: Record<string, number> = {};

    // Test each default object — just page 1 size 1
    for (const [key, path] of Object.entries(KEKA_OBJECTS)) {
      try {
        const { totalRecords } = await fetchKekaPage(cfg.base_url, path, token, 1, 1);
        counts[key] = totalRecords;
      } catch {
        counts[key] = -1; // indicates error for this object
      }
    }

    const successCount = Object.values(counts).filter((n) => n >= 0).length;
    return {
      ok:           true,
      message:      `Connected to Keka (${successCount}/${Object.keys(KEKA_OBJECTS).length} endpoints reachable)`,
      baseUrl:      cfg.base_url,
      objectCounts: counts,
    };
  } catch (err) {
    return {
      ok:      false,
      message: 'Keka connection failed',
      baseUrl: cfg.base_url,
      error:   (err as Error).message,
    };
  }
}
