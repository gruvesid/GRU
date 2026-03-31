/**
 * Gruveon Sense — Salesforce Connector.
 *
 * Config accepted (any of these):
 *   A) Direct creds (passed by sync route after decrypting gruveon_credentials):
 *      { accessToken, instanceUrl, objects?: string[], fieldMap?: Record<string, string[]> }
 *   B) Via gruveon_connector_instances id:
 *      { connectorInstanceId: string, objects?: string[], fieldMap?: Record<string, string[]> }
 *   C) Legacy salesforce_orgs row:
 *      { orgId: string, objects?: string[], fieldMap?: Record<string, string[]> }
 *
 * `objects`  — SF API names to sync, e.g. ["Account","Contact"]. Defaults to DEFAULT_SF_OBJECTS.
 * `fieldMap` — optional per-object field list, e.g. { Account: ["Id","Name","Industry"] }.
 *              When absent, ALL queryable fields are fetched.
 */
import {
  DiscoveredTable,
  ExtractionResult,
  SenseConnectorInterface,
  DataType,
} from '../connector-interface';
import { query } from '../../database';

// Salesforce type → Sense DataType
function mapSfType(sfType: string): DataType {
  switch (sfType) {
    case 'double': case 'int': case 'integer': case 'currency': case 'percent': return 'number';
    case 'boolean': case 'checkbox': return 'boolean';
    case 'date': case 'datetime': return 'date';
    default: return 'string';
  }
}

const DEFAULT_SF_OBJECTS = ['Account', 'Contact', 'Opportunity', 'Lead', 'Case', 'Task'];
const SF_API_VERSION = 'v59.0';

// ─── Auth resolution ──────────────────────────────────────────────────────────

interface SfCreds {
  instanceUrl: string;
  accessToken: string;
}

async function resolveCreds(config: Record<string, unknown>): Promise<SfCreds> {
  // A) Direct creds already in config (from sync route decryption)
  const directUrl = (config.instanceUrl || config.instance_url) as string | undefined;
  const directToken = (config.accessToken || config.access_token) as string | undefined;
  if (directUrl && directToken) {
    return { instanceUrl: directUrl.replace(/\/$/, ''), accessToken: directToken };
  }

  // B) Via gruveon_connector_instances
  if (config.connectorInstanceId) {
    const rows = await query(
      `SELECT gc.encrypted_data, gc.iv
       FROM gruveon_connector_instances ci
       JOIN gruveon_credentials gc ON gc.id = ci.credential_id
       WHERE ci.id = ? AND ci.connector_id = 'salesforce' AND ci.is_active = 1`,
      [config.connectorInstanceId]
    );
    const inst = (rows.rows as any[])[0];
    if (!inst) throw new Error(`Salesforce connector instance ${config.connectorInstanceId} not found`);
    const { decryptCredential } = await import('../../connectors/credentials');
    const data = await decryptCredential(inst.encrypted_data, inst.iv) as Record<string, unknown>;
    const url = (data.instanceUrl || data.instance_url) as string;
    const token = (data.accessToken || data.access_token) as string;
    if (!url || !token) throw new Error('Salesforce credential missing instanceUrl or accessToken — please reconnect');
    return { instanceUrl: url.replace(/\/$/, ''), accessToken: token };
  }

  // C) Legacy salesforce_orgs row
  if (config.orgId) {
    const rows = await query(
      `SELECT instance_url, access_token_encrypted FROM salesforce_orgs WHERE id = ? LIMIT 1`,
      [config.orgId]
    );
    const org = (rows.rows as any[])[0];
    if (!org) throw new Error(`Salesforce org ${config.orgId} not found`);
    // Legacy orgs store plain token in some setups — handle gracefully
    return {
      instanceUrl: (org.instance_url as string).replace(/\/$/, ''),
      accessToken: org.access_token_encrypted as string, // may need decryption in advanced setup
    };
  }

  throw new Error('Salesforce connector: no credentials found. Set connectorInstanceId, orgId, or provide accessToken+instanceUrl directly.');
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function sfFetch(url: string, accessToken: string): Promise<any> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 401) throw new Error('Salesforce token expired — please reconnect the org');
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Salesforce API ${res.status}: ${text.slice(0, 300)}`);
  }
  return res.json();
}

async function getObjectFields(instanceUrl: string, accessToken: string, objectName: string): Promise<string[]> {
  const data = await sfFetch(
    `${instanceUrl}/services/data/${SF_API_VERSION}/sobjects/${objectName}/describe/`,
    accessToken
  );
  return (data.fields as any[])
    .filter((f: any) => f.name && !f.calculated) // skip formula fields that bloat SOQL
    .map((f: any) => f.name)
    .slice(0, 100); // SOQL has a ~200 field practical limit
}

// ─── Connector Implementation ──────────────────────────────────────────────────

export class SalesforceConnector implements SenseConnectorInterface {

  async discoverSchema(config: Record<string, unknown>): Promise<DiscoveredTable[]> {
    const { instanceUrl, accessToken } = await resolveCreds(config);
    const targetObjects: string[] = (config.objects as string[])?.length
      ? (config.objects as string[])
      : DEFAULT_SF_OBJECTS;

    // Fetch global sobjects list to filter to queryable ones
    const globalDesc = await sfFetch(
      `${instanceUrl}/services/data/${SF_API_VERSION}/sobjects/`,
      accessToken
    );
    const queryableNames = new Set(
      (globalDesc.sobjects as any[])
        .filter((o: any) => o.queryable)
        .map((o: any) => o.name)
    );

    const tables: DiscoveredTable[] = [];
    for (const objName of targetObjects) {
      if (!queryableNames.has(objName)) continue;
      try {
        const describe = await sfFetch(
          `${instanceUrl}/services/data/${SF_API_VERSION}/sobjects/${objName}/describe/`,
          accessToken
        );
        const columns = (describe.fields as any[]).map((f: any) => ({
          name: f.name,
          displayName: f.label,
          dataType: mapSfType(f.type),
          isNullable: f.nillable,
          isPrimaryKey: f.name === 'Id',
          isForeignKey: f.type === 'reference',
          sampleValues: [],
        }));
        tables.push({
          name: objName,
          displayName: describe.label,
          columns,
          primaryKeyCol: 'Id',
        });
      } catch (e) {
        // Non-fatal — skip objects that fail describe
        console.warn(`[Sense/SF] Could not describe ${objName}:`, (e as Error).message);
      }
    }
    return tables;
  }

  async extractRecords(
    config: Record<string, unknown>,
    tableName: string,
    options: { limit: number; cursor?: string }
  ): Promise<ExtractionResult> {
    const { instanceUrl, accessToken } = await resolveCreds(config);
    const fieldMap = (config.fieldMap as Record<string, string[]>) ?? {};

    // Determine which fields to fetch
    let fields: string[];
    if (fieldMap[tableName]?.length) {
      fields = fieldMap[tableName];
    } else {
      // Fetch all queryable fields from describe
      fields = await getObjectFields(instanceUrl, accessToken, tableName);
    }

    const offset = options.cursor ? parseInt(options.cursor, 10) : 0;
    const fieldList = fields.join(', ');
    const soql = `SELECT ${fieldList} FROM ${tableName} ORDER BY Id LIMIT ${options.limit} OFFSET ${offset}`;
    const url = `${instanceUrl}/services/data/${SF_API_VERSION}/query?q=${encodeURIComponent(soql)}`;

    const data = await sfFetch(url, accessToken);

    const records = (data.records ?? []).map((r: any) => {
      const { attributes: _a, ...rest } = r; // strip SF internal attributes field
      return rest;
    });

    return {
      tableName,
      records,
      totalCount: data.totalSize ?? records.length,
      cursor: data.done ? undefined : String(offset + records.length),
      hasMore: !data.done,
    };
  }
}
