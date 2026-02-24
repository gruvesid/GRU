import { query } from './database';
import { decrypt, encrypt } from '../utils/encryption';
import { getOrgCredentials } from './org';

interface SalesforceCredentials {
  instanceUrl: string;
  accessToken: string;
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}

export class SalesforceClient {
  private credentials: SalesforceCredentials;
  private orgId: string;
  private retried = false;

  constructor(orgId: string, credentials: SalesforceCredentials) {
    this.orgId = orgId;
    this.credentials = credentials;
  }

  /**
   * Make authenticated API call to Salesforce
   */
  private async apiCall<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.credentials.instanceUrl}${endpoint}`;

    const response = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.credentials.accessToken}`,
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    if (response.status === 401 && !this.retried) {
      this.retried = true;
      await this.refreshAccessToken();
      return this.apiCall(endpoint, options);
    }

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Salesforce API error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  /**
   * Refresh access token using refresh token
   */
  private async refreshAccessToken(): Promise<void> {
    const tokenUrl = `${this.credentials.instanceUrl}/services/oauth2/token`;

    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: this.credentials.refreshToken,
        client_id: this.credentials.clientId,
        client_secret: this.credentials.clientSecret,
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to refresh access token');
    }

    const tokens = await response.json();
    this.credentials.accessToken = tokens.access_token;

    // Update token in database
    await query(
      `UPDATE salesforce_orgs SET access_token_encrypted = $1 WHERE id = $2`,
      [encrypt(tokens.access_token), this.orgId]
    );
  }

  /**
   * Get all SObjects (objects)
   */
  async getObjects(): Promise<any[]> {
    const result = await this.apiCall<{ sobjects: any[] }>(
      '/services/data/v59.0/sobjects'
    );
    return result.sobjects;
  }

  /**
   * Get detailed object describe
   */
  async describeObject(objectName: string): Promise<any> {
    return this.apiCall(
      `/services/data/v59.0/sobjects/${objectName}/describe`
    );
  }

  /**
   * Get Apex classes
   */
  async getApexClasses(): Promise<any[]> {
    const result = await this.apiCall<{ records: any[] }>(
      '/services/data/v59.0/tooling/query?q=' +
        encodeURIComponent(
          `SELECT Id, Name, Body, ApiVersion, Status, LengthWithoutComments,
         LastModifiedDate FROM ApexClass WHERE Status = 'Active' AND NamespacePrefix = null`
        )
    );
    return result.records;
  }

  /**
   * Get Apex triggers
   */
  async getApexTriggers(): Promise<any[]> {
    const result = await this.apiCall<{ records: any[] }>(
      '/services/data/v59.0/tooling/query?q=' +
        encodeURIComponent(
          `SELECT Id, Name, Body, ApiVersion, Status, TableEnumOrId,
         LengthWithoutComments, LastModifiedDate FROM ApexTrigger WHERE NamespacePrefix = null`
        )
    );
    return result.records;
  }

  /**
   * Get Flows — broadened query (all statuses), with FlowDefinition fallback
   */
  async getFlows(): Promise<any[]> {
    try {
      const result = await this.apiCall<{ records: any[] }>(
        '/services/data/v59.0/tooling/query?q=' +
          encodeURIComponent(
            `SELECT Id, FullName, MasterLabel, ProcessType, Status,
           TriggerType, LastModifiedDate, Description FROM Flow
           WHERE NamespacePrefix = null`
          )
      );
      console.log(`[salesforce] Flow query returned ${result.records.length} records`);
      return result.records;
    } catch (e: any) {
      console.warn('[salesforce] Flow query failed, trying FlowDefinition fallback:', e.message);
      try {
        const result = await this.apiCall<{ records: any[] }>(
          '/services/data/v59.0/tooling/query?q=' +
            encodeURIComponent(
              `SELECT Id, DeveloperName, MasterLabel, ActiveVersionId,
             LatestVersionId, LastModifiedDate, Description
             FROM FlowDefinition`
            )
        );
        console.log(`[salesforce] FlowDefinition fallback returned ${result.records.length} records`);
        return result.records;
      } catch (e2: any) {
        console.warn('[salesforce] FlowDefinition fallback also failed:', e2.message);
        return [];
      }
    }
  }

  /**
   * Get full Flow definition by ID (includes Metadata with all elements)
   */
  async getFlowDefinition(flowId: string): Promise<any> {
    return this.apiCall(`/services/data/v59.0/tooling/sobjects/Flow/${flowId}`);
  }

  /**
   * Get Validation Rules
   */
  async getValidationRules(): Promise<any[]> {
    const result = await this.apiCall<{ records: any[] }>(
      '/services/data/v59.0/tooling/query?q=' +
        encodeURIComponent(
          `SELECT Id, ValidationName, EntityDefinitionId, Active,
         ErrorConditionFormula, ErrorMessage FROM ValidationRule`
        )
    );
    return result.records;
  }

  /**
   * Get Lightning Web Components
   */
  async getLWCComponents(): Promise<any[]> {
    const result = await this.apiCall<{ records: any[] }>(
      '/services/data/v59.0/tooling/query?q=' +
        encodeURIComponent(
          `SELECT Id, DeveloperName, MasterLabel, Description, ApiVersion,
         LastModifiedDate FROM LightningComponentBundle WHERE NamespacePrefix = null`
        )
    );
    return result.records;
  }

  /**
   * Get Aura Components
   */
  async getAuraComponents(): Promise<any[]> {
    const result = await this.apiCall<{ records: any[] }>(
      '/services/data/v59.0/tooling/query?q=' +
        encodeURIComponent(
          `SELECT Id, DeveloperName, MasterLabel, Description, ApiVersion,
         LastModifiedDate FROM AuraDefinitionBundle WHERE NamespacePrefix = null`
        )
    );
    return result.records;
  }
  /**
   * Get LWC Resources (actual source files for each LWC bundle)
   */
  async getLWCResources(): Promise<any[]> {
    const result = await this.apiCall<{ records: any[] }>(
      '/services/data/v59.0/tooling/query?q=' +
        encodeURIComponent(
          `SELECT Id, LightningComponentBundleId, FilePath, Source
         FROM LightningComponentResource`
        )
    );
    return result.records;
  }

  /**
   * Get Aura Definitions (actual source files for each Aura bundle)
   */
  async getAuraDefinitions(): Promise<any[]> {
    const result = await this.apiCall<{ records: any[] }>(
      '/services/data/v59.0/tooling/query?q=' +
        encodeURIComponent(
          `SELECT Id, AuraDefinitionBundleId, DefType, Source, Format
         FROM AuraDefinition`
        )
    );
    return result.records;
  }

  /**
   * Run SOQL query (for syncing record data). Returns records; handles nextRecordsUrl for large result sets.
   */
  async querySoql(soql: string, maxRecords: number = 200): Promise<any[]> {
    const limited = soql.trim().toUpperCase().includes(' LIMIT ')
      ? soql
      : `${soql.trim().replace(/;\s*$/, '')} LIMIT ${maxRecords}`;
    const result = await this.apiCall<{
      records: any[];
      nextRecordsUrl?: string;
      totalSize: number;
    }>('/services/data/v59.0/query?q=' + encodeURIComponent(limited));
    const records = result.records || [];
    let nextUrl = result.nextRecordsUrl;
    while (nextUrl && records.length < maxRecords) {
      const path = nextUrl.startsWith('http') ? new URL(nextUrl).pathname : nextUrl;
      const next = await this.apiCall<{ records: any[]; nextRecordsUrl?: string }>(path);
      records.push(...(next.records || []));
      nextUrl = next.nextRecordsUrl;
      if (!next.records?.length) break;
    }
    return records.slice(0, maxRecords);
  }

  /**
   * Create a record
   */
  async createRecord(objectName: string, data: Record<string, unknown>): Promise<{ id: string }> {
    const result = await this.apiCall<{ id: string }>(
      `/services/data/v59.0/sobjects/${objectName}`,
      { method: 'POST', body: JSON.stringify(data) }
    );
    return result;
  }

  /**
   * Update a record
   */
  async updateRecord(objectName: string, recordId: string, data: Record<string, unknown>): Promise<void> {
    await this.apiCall(
      `/services/data/v59.0/sobjects/${objectName}/${recordId}`,
      { method: 'PATCH', body: JSON.stringify(data) }
    );
  }

  /**
   * Delete a record
   */
  async deleteRecord(objectName: string, recordId: string): Promise<void> {
    await this.apiCall(
      `/services/data/v59.0/sobjects/${objectName}/${recordId}`,
      { method: 'DELETE' }
    );
  }
}

/**
 * Create Salesforce client from org ID
 * Uses getOrgCredentials which has in-memory fallback when DB is unavailable
 */
export async function createSalesforceClient(
  orgId: string
): Promise<SalesforceClient> {
  const creds = await getOrgCredentials(orgId);

  if (!creds) {
    throw new Error('Org not found or missing credentials');
  }

  if (!creds.accessToken || !creds.refreshToken) {
    throw new Error('Org is not yet authorized (missing tokens)');
  }

  return new SalesforceClient(orgId, {
    instanceUrl: creds.instanceUrl,
    accessToken: creds.accessToken,
    refreshToken: creds.refreshToken,
    clientId: creds.clientId,
    clientSecret: creds.clientSecret,
  });
}
