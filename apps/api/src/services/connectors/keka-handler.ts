/**
 * Keka HRIS connector handler for Gruveon Connectors marketplace.
 *
 * Auth: Custom OAuth2 grant_type=kekaapi at https://login.keka.com/connect/token
 * API:  https://{company}.keka.com/api/v1/
 *
 * Actions: get_employees, get_departments, get_employee, search_employees
 */
import type {
  ConnectorDefinition,
  ConnectorHandler,
  ActionDefinition,
  ConnectorExecuteContext,
  ConnectorActionResult,
} from './types';

/** In-memory token cache keyed by client_id|api_key */
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

async function getKekaToken(cred: Record<string, unknown>): Promise<string> {
  const clientId = String(cred.client_id ?? '').trim();
  const clientSecret = String(cred.client_secret ?? '').trim();
  const apiKey = String(cred.api_key ?? '').trim();

  if (!clientId || !clientSecret || !apiKey) {
    throw new Error('Keka credentials: client_id, client_secret and api_key are all required');
  }

  const cacheKey = `${clientId}|${apiKey}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  const body = new URLSearchParams({
    grant_type: 'kekaapi',
    client_id: clientId,
    client_secret: clientSecret,
    api_key: apiKey,
  });

  const res = await fetch('https://login.keka.com/connect/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Keka auth failed (HTTP ${res.status}): ${text.slice(0, 300)}`);
  }

  const json = (await res.json()) as { access_token: string; expires_in: number };
  if (!json.access_token) throw new Error('Keka auth response missing access_token');

  tokenCache.set(cacheKey, {
    token: json.access_token,
    expiresAt: Date.now() + (json.expires_in - 1800) * 1000,
  });

  return json.access_token;
}

async function kekaFetch(
  context: ConnectorExecuteContext,
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const cred = context.credential.data as Record<string, unknown>;
  const baseUrl = String(cred.base_url ?? '').trim().replace(/\/$/, '');
  if (!baseUrl) throw new Error('Keka base_url is required (e.g. https://gruve.keka.com)');

  const token = await getKekaToken(cred);

  return fetch(`${baseUrl}/api/v1${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...options.headers,
    },
    signal: AbortSignal.timeout(30_000),
  });
}

async function fetchKekaPaged(
  context: ConnectorExecuteContext,
  path: string,
  pageNumber = 1,
  pageSize = 100
): Promise<{ records: Record<string, unknown>[]; totalRecords: number }> {
  const url = `${path}?pageNumber=${pageNumber}&pageSize=${pageSize}`;
  const res = await kekaFetch(context, url);

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Keka ${path} HTTP ${res.status}: ${text.slice(0, 300)}`);
  }

  const json = (await res.json()) as Record<string, unknown>;
  let records: Record<string, unknown>[] = [];
  if (Array.isArray(json.data)) {
    records = json.data as Record<string, unknown>[];
  } else if (typeof json.data === 'object' && json.data !== null) {
    records = [json.data as Record<string, unknown>];
  }

  const totalRecords = typeof json.totalRecords === 'number' ? json.totalRecords : records.length;
  return { records, totalRecords };
}

export const kekaConnectorDefinition: ConnectorDefinition = {
  id: 'keka',
  name: 'Keka HRIS',
  description: 'Access employee, department, and HR data from Keka HRIS.',
  version: '1.0.0',
  icon: 'users',
  category: 'custom',
  auth: {
    type: 'api_key',
    fields: [
      {
        name: 'base_url',
        label: 'Keka Base URL',
        type: 'string',
        required: true,
        placeholder: 'https://yourcompany.keka.com',
        description: 'Your Keka company URL (e.g. https://gruve.keka.com)',
      },
      {
        name: 'client_id',
        label: 'Client ID',
        type: 'string',
        required: true,
        description: 'OAuth2 Client ID from Keka API settings',
      },
      {
        name: 'client_secret',
        label: 'Client Secret',
        type: 'password',
        required: true,
        description: 'OAuth2 Client Secret from Keka API settings',
      },
      {
        name: 'api_key',
        label: 'API Key',
        type: 'password',
        required: true,
        description: 'API Key from Keka API settings',
      },
    ],
  },
  triggers: [],
  actions: [
    {
      id: 'get_employees',
      name: 'Get Employees',
      description: 'Fetch a paginated list of employees from Keka HRIS',
      inputFields: [
        { name: 'page', label: 'Page Number', type: 'number', required: false, default: 1 },
        { name: 'page_size', label: 'Page Size', type: 'number', required: false, default: 50 },
      ],
    },
    {
      id: 'get_departments',
      name: 'Get Departments',
      description: 'Fetch all departments from Keka HRIS',
      inputFields: [],
    },
    {
      id: 'get_employee',
      name: 'Get Employee',
      description: 'Get a single employee by their Employee Number or ID',
      inputFields: [
        { name: 'employee_id', label: 'Employee Number / ID', type: 'string', required: true },
      ],
    },
    {
      id: 'search_employees',
      name: 'Search Employees',
      description: 'Search employees by name (client-side filter on first page)',
      inputFields: [
        { name: 'query', label: 'Name Query', type: 'string', required: true },
        { name: 'page_size', label: 'Search Pool Size', type: 'number', required: false, default: 100 },
      ],
    },
  ],
};

export const kekaConnector: ConnectorHandler = {
  definition: kekaConnectorDefinition,

  async executeAction(
    action: ActionDefinition,
    inputs: Record<string, unknown>,
    context: ConnectorExecuteContext
  ): Promise<ConnectorActionResult> {
    const start = Date.now();
    try {
      if (action.id === 'get_employees') {
        const page = Math.max(1, Number(inputs.page ?? 1));
        const pageSize = Math.min(200, Math.max(1, Number(inputs.page_size ?? 50)));
        const { records, totalRecords } = await fetchKekaPaged(context, '/hris/employees', page, pageSize);
        return {
          success: true,
          data: { employees: records, totalRecords, page, pageSize },
          executionTimeMs: Date.now() - start,
        };
      }

      if (action.id === 'get_departments') {
        const { records } = await fetchKekaPaged(context, '/hris/departments', 1, 200);
        return {
          success: true,
          data: { departments: records, count: records.length },
          executionTimeMs: Date.now() - start,
        };
      }

      if (action.id === 'get_employee') {
        const empId = String(inputs.employee_id ?? '').trim();
        if (!empId) {
          return { success: false, error: 'employee_id is required', executionTimeMs: Date.now() - start };
        }
        const res = await kekaFetch(context, `/hris/employees/${encodeURIComponent(empId)}`);
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          return { success: false, error: `Keka get_employee HTTP ${res.status}: ${text.slice(0, 300)}`, executionTimeMs: Date.now() - start };
        }
        const json = (await res.json()) as Record<string, unknown>;
        const employee = Array.isArray(json.data) ? json.data[0] : json.data ?? json;
        return { success: true, data: employee, executionTimeMs: Date.now() - start };
      }

      if (action.id === 'search_employees') {
        const query = String(inputs.query ?? '').trim().toLowerCase();
        if (!query) {
          return { success: false, error: 'query is required', executionTimeMs: Date.now() - start };
        }
        const pageSize = Math.min(200, Math.max(1, Number(inputs.page_size ?? 100)));
        const { records } = await fetchKekaPaged(context, '/hris/employees', 1, pageSize);
        const matched = records.filter((e) => {
          const name = String(e.firstName ?? '') + ' ' + String(e.lastName ?? '');
          return name.toLowerCase().includes(query) ||
            String(e.employeeNumber ?? '').toLowerCase().includes(query) ||
            String(e.email ?? '').toLowerCase().includes(query);
        });
        return {
          success: true,
          data: { employees: matched, count: matched.length, searchedPool: records.length },
          executionTimeMs: Date.now() - start,
        };
      }

      return { success: false, error: `Unknown action: ${action.id}`, executionTimeMs: Date.now() - start };
    } catch (e) {
      return {
        success: false,
        error: e instanceof Error ? e.message : 'Keka connector request failed',
        executionTimeMs: Date.now() - start,
      };
    }
  },

  async testConnection(context: ConnectorExecuteContext): Promise<{ success: boolean; error?: string }> {
    try {
      const { records, totalRecords } = await fetchKekaPaged(context, '/hris/employees', 1, 1);
      return {
        success: true,
        error: undefined,
        ...(({ totalEmployees: totalRecords, sample: records[0] ?? null }) as any),
      };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : 'Keka testConnection failed' };
    }
  },
};
