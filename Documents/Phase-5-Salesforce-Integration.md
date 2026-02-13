# Phase 5: Salesforce Integration

## Document Information
| Property | Value |
|----------|-------|
| Document | Phase 5 - Salesforce Integration |
| Version | 1.0 |
| Prerequisites | Phase 3, Phase 4 |
| Estimated Time | 2-3 days |

---

## 1. Overview

This phase implements:
- Salesforce metadata extraction
- API calls to Salesforce REST API
- Metadata parsing and normalization
- Background job for extraction
- Incremental sync support

---

## 2. Salesforce API Client

Create `apps/api/src/services/salesforce.ts`:

```typescript
import { query } from './database';
import { decrypt } from './encryption';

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
        'Authorization': `Bearer ${this.credentials.accessToken}`,
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });
    
    if (response.status === 401) {
      // Token expired, refresh and retry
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
   * Get organization info
   */
  async getOrgInfo(): Promise<any> {
    return this.apiCall('/services/data/v59.0/sobjects');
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
    return this.apiCall(`/services/data/v59.0/sobjects/${objectName}/describe`);
  }
  
  /**
   * Get Apex classes
   */
  async getApexClasses(): Promise<any[]> {
    const result = await this.apiCall<{ records: any[] }>(
      '/services/data/v59.0/tooling/query?q=' +
      encodeURIComponent(
        `SELECT Id, Name, Body, ApiVersion, Status, LengthWithoutComments, 
         LastModifiedDate FROM ApexClass WHERE Status = 'Active'`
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
         LengthWithoutComments, LastModifiedDate FROM ApexTrigger`
      )
    );
    return result.records;
  }
  
  /**
   * Get Flows
   */
  async getFlows(): Promise<any[]> {
    const result = await this.apiCall<{ records: any[] }>(
      '/services/data/v59.0/tooling/query?q=' +
      encodeURIComponent(
        `SELECT Id, FullName, MasterLabel, ProcessType, Status, 
         TriggerType, LastModifiedDate, Description FROM Flow 
         WHERE Status IN ('Active', 'Draft')`
      )
    );
    return result.records;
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
}

/**
 * Create Salesforce client from org ID
 */
export async function createSalesforceClient(orgId: string): Promise<SalesforceClient> {
  const { rows } = await query(
    `SELECT instance_url, access_token_encrypted, refresh_token_encrypted,
            client_id_encrypted, client_secret_encrypted
     FROM salesforce_orgs WHERE id = $1`,
    [orgId]
  );
  
  if (rows.length === 0) {
    throw new Error('Org not found');
  }
  
  const org = rows[0];
  
  return new SalesforceClient(orgId, {
    instanceUrl: org.instance_url,
    accessToken: decrypt(org.access_token_encrypted),
    refreshToken: decrypt(org.refresh_token_encrypted),
    clientId: decrypt(org.client_id_encrypted),
    clientSecret: decrypt(org.client_secret_encrypted),
  });
}
```

---

## 3. Metadata Extractor

Create `apps/api/src/services/metadata-extractor.ts`:

```typescript
import { SalesforceClient, createSalesforceClient } from './salesforce';
import { query, withTransaction } from './database';
import { indexMetadata } from './ai';

interface ExtractedMetadata {
  objects: any[];
  customFields: any[];
  apexClasses: any[];
  apexTriggers: any[];
  flows: any[];
  validationRules: any[];
  extractedAt: string;
}

export class MetadataExtractor {
  private client: SalesforceClient;
  private orgId: string;
  
  constructor(client: SalesforceClient, orgId: string) {
    this.client = client;
    this.orgId = orgId;
  }
  
  /**
   * Extract all metadata from Salesforce
   */
  async extractAll(): Promise<ExtractedMetadata> {
    console.log(`📥 Starting metadata extraction for org ${this.orgId}`);
    
    try {
      // Update status
      await query(
        `UPDATE salesforce_orgs SET metadata_status = 'extracting' WHERE id = $1`,
        [this.orgId]
      );
      
      // Extract in parallel where possible
      const [objects, apexClasses, apexTriggers, flows, validationRules] = 
        await Promise.all([
          this.extractObjects(),
          this.client.getApexClasses(),
          this.client.getApexTriggers(),
          this.client.getFlows(),
          this.client.getValidationRules(),
        ]);
      
      // Extract custom fields from objects
      const customFields = this.extractCustomFields(objects);
      
      const metadata: ExtractedMetadata = {
        objects,
        customFields,
        apexClasses: this.normalizeApexClasses(apexClasses),
        apexTriggers: this.normalizeApexTriggers(apexTriggers),
        flows: this.normalizeFlows(flows),
        validationRules: this.normalizeValidationRules(validationRules),
        extractedAt: new Date().toISOString(),
      };
      
      // Save to database
      await this.saveMetadata(metadata);
      
      // Index in AI service
      await indexMetadata(this.orgId, metadata);
      
      // Update status
      await query(
        `UPDATE salesforce_orgs SET 
          metadata_status = 'completed', 
          last_sync_at = NOW() 
         WHERE id = $1`,
        [this.orgId]
      );
      
      console.log(`✅ Metadata extraction completed for org ${this.orgId}`);
      return metadata;
      
    } catch (error: any) {
      console.error(`❌ Metadata extraction failed:`, error);
      
      await query(
        `UPDATE salesforce_orgs SET 
          metadata_status = 'error', 
          error_message = $1 
         WHERE id = $2`,
        [error.message, this.orgId]
      );
      
      throw error;
    }
  }
  
  /**
   * Extract objects with full describe
   */
  private async extractObjects(): Promise<any[]> {
    const allObjects = await this.client.getObjects();
    
    // Filter to important objects
    const importantObjects = allObjects.filter(obj => 
      obj.queryable && 
      !obj.name.endsWith('__History') &&
      !obj.name.endsWith('__Share') &&
      !obj.name.endsWith('__Feed') &&
      !obj.name.endsWith('__Tag') &&
      !obj.name.startsWith('ContentDocument')
    );
    
    // Get detailed describe for each (in batches)
    const batchSize = 10;
    const objects: any[] = [];
    
    for (let i = 0; i < importantObjects.length; i += batchSize) {
      const batch = importantObjects.slice(i, i + batchSize);
      const describes = await Promise.all(
        batch.map(obj => this.client.describeObject(obj.name).catch(() => null))
      );
      
      for (const desc of describes) {
        if (desc) {
          objects.push(this.normalizeObject(desc));
        }
      }
      
      console.log(`  Extracted ${objects.length}/${importantObjects.length} objects...`);
    }
    
    return objects;
  }
  
  /**
   * Normalize object data
   */
  private normalizeObject(obj: any): any {
    return {
      name: obj.name,
      label: obj.label,
      keyPrefix: obj.keyPrefix,
      custom: obj.custom,
      queryable: obj.queryable,
      createable: obj.createable,
      updateable: obj.updateable,
      deletable: obj.deletable,
      fieldCount: obj.fields?.length || 0,
      fields: obj.fields?.map((f: any) => ({
        name: f.name,
        label: f.label,
        type: f.type,
        custom: f.custom,
        required: !f.nillable && !f.defaultedOnCreate,
        unique: f.unique,
        length: f.length,
        precision: f.precision,
        scale: f.scale,
        referenceTo: f.referenceTo,
        relationshipName: f.relationshipName,
        picklistValues: f.picklistValues?.map((p: any) => p.value),
        formula: f.calculatedFormula,
      })),
      childRelationships: obj.childRelationships?.map((r: any) => r.relationshipName).filter(Boolean),
    };
  }
  
  /**
   * Extract custom fields from all objects
   */
  private extractCustomFields(objects: any[]): any[] {
    const customFields: any[] = [];
    
    for (const obj of objects) {
      const objCustomFields = (obj.fields || []).filter((f: any) => f.custom);
      for (const field of objCustomFields) {
        customFields.push({
          ...field,
          objectName: obj.name,
          objectLabel: obj.label,
        });
      }
    }
    
    return customFields;
  }
  
  /**
   * Normalize Apex classes
   */
  private normalizeApexClasses(classes: any[]): any[] {
    return classes.map(cls => ({
      id: cls.Id,
      name: cls.Name,
      body: cls.Body,
      apiVersion: cls.ApiVersion,
      status: cls.Status,
      lengthWithoutComments: cls.LengthWithoutComments,
      lastModifiedDate: cls.LastModifiedDate,
    }));
  }
  
  /**
   * Normalize Apex triggers
   */
  private normalizeApexTriggers(triggers: any[]): any[] {
    return triggers.map(t => ({
      id: t.Id,
      name: t.Name,
      body: t.Body,
      apiVersion: t.ApiVersion,
      status: t.Status,
      tableEnumOrId: t.TableEnumOrId,
      lengthWithoutComments: t.LengthWithoutComments,
      lastModifiedDate: t.LastModifiedDate,
    }));
  }
  
  /**
   * Normalize Flows
   */
  private normalizeFlows(flows: any[]): any[] {
    return flows.map(f => ({
      id: f.Id,
      name: f.FullName,
      label: f.MasterLabel,
      processType: f.ProcessType,
      status: f.Status,
      triggerType: f.TriggerType,
      description: f.Description,
      lastModifiedDate: f.LastModifiedDate,
    }));
  }
  
  /**
   * Normalize Validation Rules
   */
  private normalizeValidationRules(rules: any[]): any[] {
    return rules.map(r => ({
      id: r.Id,
      name: r.ValidationName,
      objectName: r.EntityDefinitionId,
      active: r.Active,
      errorConditionFormula: r.ErrorConditionFormula,
      errorMessage: r.ErrorMessage,
    }));
  }
  
  /**
   * Save metadata to database
   */
  private async saveMetadata(metadata: ExtractedMetadata): Promise<void> {
    await withTransaction(async (client) => {
      // Delete existing metadata
      await client.query(
        'DELETE FROM org_metadata WHERE org_id = $1',
        [this.orgId]
      );
      
      // Insert new metadata
      await client.query(
        `INSERT INTO org_metadata (
          id, org_id, metadata_json, 
          object_count, field_count, apex_class_count, 
          trigger_count, flow_count
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          crypto.randomUUID(),
          this.orgId,
          JSON.stringify(metadata),
          metadata.objects.length,
          metadata.customFields.length,
          metadata.apexClasses.length,
          metadata.apexTriggers.length,
          metadata.flows.length,
        ]
      );
    });
  }
}

/**
 * Start metadata extraction for an org
 */
export async function startMetadataExtraction(orgId: string): Promise<void> {
  const client = await createSalesforceClient(orgId);
  const extractor = new MetadataExtractor(client, orgId);
  
  // Run in background (fire and forget)
  extractor.extractAll().catch(error => {
    console.error('Background extraction failed:', error);
  });
}

/**
 * Get extracted metadata for an org
 */
export async function getOrgMetadata(orgId: string): Promise<any | null> {
  const { rows } = await query(
    'SELECT metadata_json FROM org_metadata WHERE org_id = $1',
    [orgId]
  );
  
  if (rows.length === 0) return null;
  return rows[0].metadata_json;
}
```

---

## 4. Extraction API Route

Add to `apps/api/src/routes/orgs.ts`:

```typescript
import { startMetadataExtraction, getOrgMetadata } from '../services/metadata-extractor';

// Start extraction
orgRoutes.post('/:orgId/extract', async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  
  // Verify ownership
  const { rows } = await query(
    `SELECT id, connection_status FROM salesforce_orgs 
     WHERE id = $1 AND user_id = $2`,
    [orgId, user.id]
  );
  
  if (rows.length === 0) {
    return c.json({ error: 'Org not found' }, 404);
  }
  
  if (rows[0].connection_status !== 'connected') {
    return c.json({ error: 'Org not connected' }, 400);
  }
  
  // Start extraction
  await startMetadataExtraction(orgId);
  
  return c.json({ 
    message: 'Extraction started',
    status: 'extracting',
  });
});

// Get metadata
orgRoutes.get('/:orgId/metadata', async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  
  // Verify ownership
  const { rows } = await query(
    `SELECT id FROM salesforce_orgs WHERE id = $1 AND user_id = $2`,
    [orgId, user.id]
  );
  
  if (rows.length === 0) {
    return c.json({ error: 'Org not found' }, 404);
  }
  
  const metadata = await getOrgMetadata(orgId);
  
  if (!metadata) {
    return c.json({ error: 'Metadata not extracted yet' }, 404);
  }
  
  return c.json({ metadata });
});

// Get extraction status
orgRoutes.get('/:orgId/status', async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  
  const { rows } = await query(
    `SELECT metadata_status, error_message, last_sync_at
     FROM salesforce_orgs WHERE id = $1 AND user_id = $2`,
    [orgId, user.id]
  );
  
  if (rows.length === 0) {
    return c.json({ error: 'Org not found' }, 404);
  }
  
  return c.json({
    status: rows[0].metadata_status,
    error: rows[0].error_message,
    lastSync: rows[0].last_sync_at,
  });
});
```

---

## 5. Salesforce Connected App Setup Guide

### Required OAuth Scopes
```
- Full access (full)
- Perform requests at any time (refresh_token, offline_access)
- Access unique user identifiers (openid)
- Access your basic information (profile)
```

### Callback URL Configuration
```
https://your-api-domain.com/api/salesforce/callback
```

### IP Relaxation
For development, enable "Relax IP restrictions" in Connected App settings.

---

## 6. Checklist

- [ ] Salesforce API client implemented
- [ ] Token refresh mechanism working
- [ ] Metadata extraction for all components
- [ ] Objects with full field details
- [ ] Apex classes with source code
- [ ] Apex triggers with source code
- [ ] Flows extraction
- [ ] Validation rules extraction
- [ ] Database storage of metadata
- [ ] AI service indexing integration
- [ ] Status tracking and error handling

---

## 7. Next Phase

After completing Phase 5:
1. Test OAuth flow end-to-end
2. Verify metadata extraction completeness
3. Check AI service indexing
4. Proceed to **Phase 6: Deployment**

---

## Document References

| Phase | Document |
|-------|----------|
| Previous | [Phase-4-Python-AI-Service.md](./Phase-4-Python-AI-Service.md) |
| Next | [Phase-6-Deployment.md](./Phase-6-Deployment.md) |
