/**
 * Gruveon Sense — REST API Connector.
 * Connects to any JSON REST API with configurable auth + endpoints.
 */
import { DiscoveredTable, ExtractionResult, SenseConnectorInterface, detectDataType } from '../connector-interface';

export interface RestApiConfig {
  baseUrl: string;
  authType: 'none' | 'api_key' | 'bearer' | 'basic';
  authHeader?: string;   // e.g. "X-API-Key"
  authValue?: string;    // token / key value
  endpoints: RestEndpoint[];
}

export interface RestEndpoint {
  name: string;          // table name e.g. "customers"
  path: string;          // e.g. "/api/v1/customers"
  method?: 'GET';
  dataKey?: string;      // JSON path to records array e.g. "data" or "results"
  maxPages?: number;     // safety limit, default 10
}

function buildHeaders(config: RestApiConfig & Record<string, unknown>): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  // Support both normalized field names (authValue/authHeader) and form field names
  // (bearerToken, username/password, apiKey/apiKeyHeader) stored in credentials
  const bearerToken = (config.authValue || config['bearerToken']) as string | undefined;
  const apiKeyHeader = (config.authHeader || config['apiKeyHeader']) as string | undefined;
  const apiKeyValue = (config.authValue || config['apiKey']) as string | undefined;
  const basicCreds = config['username']
    ? `${config['username']}:${config['password'] ?? ''}`
    : (config.authValue as string | undefined);

  if (config.authType === 'bearer' && bearerToken) {
    headers['Authorization'] = `Bearer ${bearerToken}`;
  } else if (config.authType === 'api_key' && apiKeyHeader && apiKeyValue) {
    headers[apiKeyHeader] = apiKeyValue;
  } else if (config.authType === 'basic' && basicCreds) {
    headers['Authorization'] = `Basic ${Buffer.from(basicCreds).toString('base64')}`;
  }
  return headers;
}

function extractRecordsFromJson(json: unknown, dataKey?: string): Record<string, unknown>[] {
  if (dataKey && typeof json === 'object' && json !== null) {
    const keyed = (json as Record<string, unknown>)[dataKey];
    if (Array.isArray(keyed)) return keyed as Record<string, unknown>[];
  }
  if (Array.isArray(json)) return json as Record<string, unknown>[];
  if (typeof json === 'object' && json !== null) return [json as Record<string, unknown>];
  return [];
}

async function fetchEndpoint(
  config: RestApiConfig,
  endpoint: RestEndpoint,
  options: { limit: number; cursor?: string }
): Promise<ExtractionResult> {
  const headers = buildHeaders(config);
  const base = config.baseUrl.replace(/\/$/, '');
  const path = endpoint.path.startsWith('/') ? endpoint.path : `/${endpoint.path}`;
  const url = `${base}${path}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  let res: Response;
  try {
    res = await fetch(url, { headers, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`REST API returned ${res.status}: ${text.slice(0, 200)}`);
  }

  const json = await res.json();
  const records = extractRecordsFromJson(json, endpoint.dataKey);

  return {
    tableName: endpoint.name,
    records: records.slice(0, options.limit),
    totalCount: records.length,
    hasMore: false,
  };
}

export class RestApiConnector implements SenseConnectorInterface {
  async discoverSchema(config: Record<string, unknown>): Promise<DiscoveredTable[]> {
    const cfg = config as unknown as RestApiConfig;
    const tables: DiscoveredTable[] = [];

    for (const endpoint of cfg.endpoints ?? []) {
      // Ensure endpoint always has a name (guard against legacy stored configs missing it)
      const epName = endpoint.name || (endpoint.path || '').replace(/^\/+/, '').split('/')[0] || 'data';
      const namedEndpoint = { ...endpoint, name: epName };
      try {
        const result = await fetchEndpoint(cfg, namedEndpoint, { limit: 10 });
        if (result.records.length === 0) {
          tables.push({ name: epName, columns: [], rowCountEstimate: 0 });
          continue;
        }
        const sample = result.records[0];
        const columns = Object.keys(sample).map((key) => ({
          name: key,
          dataType: detectDataType(result.records.slice(0, 5).map((r) => r[key])),
          isNullable: true,
          isPrimaryKey: key === 'id' || key === 'Id',
          sampleValues: result.records.slice(0, 5).map((r) => r[key]),
        }));
        tables.push({ name: epName, columns, rowCountEstimate: result.totalCount });
      } catch (e) {
        // Non-fatal: skip failed endpoints during discovery
        tables.push({
          name: epName,
          columns: [],
          rowCountEstimate: 0,
          description: `Discovery failed: ${(e as Error).message}`,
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
    const cfg = config as unknown as RestApiConfig;
    const endpoint = cfg.endpoints?.find((e) => {
      const epName = e.name || (e.path || '').replace(/^\/+/, '').split('/')[0] || 'data';
      return epName === tableName;
    });
    if (!endpoint) throw new Error(`Endpoint "${tableName}" not configured in REST API connector`);
    return fetchEndpoint(cfg, endpoint, options);
  }
}
