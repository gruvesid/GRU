/**
 * Gruveon Sense — Universal data intelligence platform API.
 * Phase 1: Foundation — DB schema, project CRUD, connector management, tables/records, dashboards.
 * Phase 2: Connector Engine — sync trigger, CSV upload, schema discovery, data extraction.
 */
import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import { query } from '../services/database';
import { randomUUID } from 'crypto';
import { processCsvBuffer } from '../services/sense/connectors/csv';
import { persistDiscoveredSchema, enrichSchemaWithAI } from '../services/sense/schema-discovery';
import { runFullSync } from '../services/sense/data-extractor';
import { detectRelationshipsHeuristic, detectRelationshipsAI, detectAllRelationships } from '../services/sense/relationship-detector';
import { indexProjectRecords, getIndexStatus } from '../services/sense/vector-indexer';
import { senseCollectionName } from '../services/sense/vector-indexer';
import { enqueueSenseSync, computeNextSync } from '../services/sense/sync-queue';
import { generateAutoDashboard } from '../services/sense/dashboard-generator';
import { resolveComponentData } from '../services/sense/component-resolver';
import { writeSenseAudit } from '../services/sense/audit';
import { tryAnswerSenseAggregate } from '../services/sense/chat-aggregate';
import { testKekaConnection, discoverKekaEndpoints } from '../services/sense/connectors/keka';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8001';

const sense = new Hono();

// Public share routes registered in index.ts (outside authMiddleware)

sense.use('*', authMiddleware);

// ---------------------------------------------------------------------------
// DB Schema migrations — called once at server startup
// ---------------------------------------------------------------------------
export async function initSenseSchema() {
  // Projects
  await query(`
    CREATE TABLE IF NOT EXISTS sense_projects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      icon TEXT DEFAULT '🔍',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_projects_user ON sense_projects(user_id)`);

  // Connectors
  await query(`
    CREATE TABLE IF NOT EXISTS sense_connectors (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      connector_type TEXT NOT NULL,
      config TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'pending',
      sync_frequency TEXT NOT NULL DEFAULT 'manual',
      last_synced_at TEXT,
      next_sync_at TEXT,
      record_count INTEGER DEFAULT 0,
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES sense_projects(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_connectors_project ON sense_connectors(project_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_connectors_next_sync ON sense_connectors(next_sync_at)`);

  // Tables (discovered entities/tables per connector)
  await query(`
    CREATE TABLE IF NOT EXISTS sense_tables (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      connector_id TEXT NOT NULL,
      name TEXT NOT NULL,
      display_name TEXT,
      description TEXT,
      date_col TEXT,
      record_count INTEGER DEFAULT 0,
      last_synced_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES sense_projects(id) ON DELETE CASCADE,
      FOREIGN KEY (connector_id) REFERENCES sense_connectors(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_tables_project ON sense_tables(project_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_tables_connector ON sense_tables(connector_id)`);

  // Columns (field definitions per table)
  await query(`
    CREATE TABLE IF NOT EXISTS sense_columns (
      id TEXT PRIMARY KEY,
      table_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      display_name TEXT,
      description TEXT,
      data_type TEXT NOT NULL DEFAULT 'string',
      is_nullable INTEGER NOT NULL DEFAULT 1,
      is_primary_key INTEGER NOT NULL DEFAULT 0,
      is_foreign_key INTEGER NOT NULL DEFAULT 0,
      sample_values TEXT DEFAULT '[]',
      completeness_pct REAL DEFAULT 100.0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (table_id) REFERENCES sense_tables(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_columns_table ON sense_columns(table_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_columns_project ON sense_columns(project_id)`);

  // Relationships (detected FK links between tables)
  await query(`
    CREATE TABLE IF NOT EXISTS sense_relationships (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      from_table_id TEXT NOT NULL,
      from_column_id TEXT NOT NULL,
      to_table_id TEXT NOT NULL,
      to_column_id TEXT NOT NULL,
      confidence REAL NOT NULL DEFAULT 1.0,
      source TEXT NOT NULL DEFAULT 'heuristic',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES sense_projects(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_relationships_project ON sense_relationships(project_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_relationships_from ON sense_relationships(from_table_id)`);

  // Records (extracted data stored as JSON)
  await query(`
    CREATE TABLE IF NOT EXISTS sense_records (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      connector_id TEXT NOT NULL,
      table_id TEXT NOT NULL,
      external_id TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      vector_indexed INTEGER NOT NULL DEFAULT 0,
      synced_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES sense_projects(id) ON DELETE CASCADE,
      FOREIGN KEY (table_id) REFERENCES sense_tables(id) ON DELETE CASCADE,
      UNIQUE(table_id, external_id)
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_records_project ON sense_records(project_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_records_table ON sense_records(table_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_records_vector ON sense_records(vector_indexed)`);

  // Sync log
  await query(`
    CREATE TABLE IF NOT EXISTS sense_sync_log (
      id TEXT PRIMARY KEY,
      connector_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      records_synced INTEGER DEFAULT 0,
      records_added INTEGER DEFAULT 0,
      records_updated INTEGER DEFAULT 0,
      error_message TEXT,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      finished_at TEXT,
      FOREIGN KEY (connector_id) REFERENCES sense_connectors(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_sync_log_connector ON sense_sync_log(connector_id)`);

  // Dashboards
  await query(`
    CREATE TABLE IF NOT EXISTS sense_dashboards (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      is_default INTEGER NOT NULL DEFAULT 0,
      share_token TEXT,
      share_enabled INTEGER NOT NULL DEFAULT 0,
      layout TEXT DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES sense_projects(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_dashboards_project ON sense_dashboards(project_id)`);

  // Dashboard components
  await query(`
    CREATE TABLE IF NOT EXISTS sense_dashboard_components (
      id TEXT PRIMARY KEY,
      dashboard_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      component_type TEXT NOT NULL,
      title TEXT,
      config TEXT NOT NULL DEFAULT '{}',
      position_x INTEGER NOT NULL DEFAULT 0,
      position_y INTEGER NOT NULL DEFAULT 0,
      width INTEGER NOT NULL DEFAULT 6,
      height INTEGER NOT NULL DEFAULT 4,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (dashboard_id) REFERENCES sense_dashboards(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_components_dashboard ON sense_dashboard_components(dashboard_id)`);

  // Vector index log
  await query(`
    CREATE TABLE IF NOT EXISTS sense_vector_index_log (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      record_id TEXT NOT NULL,
      indexed_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES sense_projects(id) ON DELETE CASCADE
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_sense_vector_log_project ON sense_vector_index_log(project_id)`);

  // Phase 2 additions: new columns on existing tables (safe to run on already-created tables)
  const phase2Migrations = [
    `ALTER TABLE sense_tables ADD COLUMN last_sync_cursor TEXT`,
    `ALTER TABLE sense_tables ADD COLUMN sync_enabled INTEGER NOT NULL DEFAULT 1`,
    `ALTER TABLE sense_connectors ADD COLUMN config_updated_at TEXT`,
    `ALTER TABLE sense_sync_log ADD COLUMN records_updated INTEGER DEFAULT 0`,
    `ALTER TABLE sense_sync_log ADD COLUMN tables_synced INTEGER DEFAULT 0`,
    // Phase 3: link sense connector to an existing gruveon_connector_instances record
    `ALTER TABLE sense_connectors ADD COLUMN source_connector_instance_id TEXT`,
  ];
  for (const sql of phase2Migrations) {
    try { await query(sql); } catch (_) { /* column already exists */ }
  }

  console.log('[Sense] Schema initialized');
}

// ---------------------------------------------------------------------------
// Connector type definitions
// ---------------------------------------------------------------------------
const CONNECTOR_TYPES = [
  { id: 'csv', label: 'CSV File', description: 'Upload a CSV file and extract structured records', icon: '📄' },
  { id: 'rest_api', label: 'REST API', description: 'Connect to any REST API with JSON responses', icon: '🌐' },
  { id: 'salesforce', label: 'Salesforce', description: 'Pull objects and records from Salesforce CRM', icon: '☁️' },
  { id: 'google_sheets', label: 'Google Sheets', description: 'Sync data from Google Sheets spreadsheets', icon: '📊' },
  { id: 'postgresql', label: 'PostgreSQL', description: 'Connect to a PostgreSQL database', icon: '🐘' },
  { id: 'mysql', label: 'MySQL', description: 'Connect to a MySQL or MariaDB database', icon: '🐬' },
  { id: 'mongodb', label: 'MongoDB', description: 'Extract collections from MongoDB', icon: '🍃' },
  { id: 'airtable', label: 'Airtable', description: 'Sync bases and tables from Airtable', icon: '🗃️' },
  { id: 'keka', label: 'Keka HRIS', description: 'Sync employees, departments, leave & attendance from Keka', icon: '👥' },
];

// ---------------------------------------------------------------------------
// Available connections — returns user's existing gruveon_connector_instances
// ---------------------------------------------------------------------------
const CONNECTOR_META: Record<string, { label: string; icon: string }> = {
  csv: { label: 'CSV File', icon: '📄' },
  rest_api: { label: 'REST API', icon: '🌐' },
  salesforce: { label: 'Salesforce', icon: '☁️' },
  'google-sheets': { label: 'Google Sheets', icon: '📊' },
  postgresql: { label: 'PostgreSQL', icon: '🐘' },
  mysql: { label: 'MySQL', icon: '🐬' },
  mongodb: { label: 'MongoDB', icon: '🍃' },
  airtable: { label: 'Airtable', icon: '🗃️' },
  keka: { label: 'Keka HRIS', icon: '👥' },
  http: { label: 'HTTP / Webhook', icon: '🔗' },
  slack: { label: 'Slack', icon: '💬' },
  email: { label: 'Email (SMTP)', icon: '✉️' },
  gmail: { label: 'Gmail', icon: '📧' },
  outlook: { label: 'Outlook', icon: '📧' },
  jira: { label: 'Jira', icon: '🎯' },
  github: { label: 'GitHub', icon: '🐙' },
  notion: { label: 'Notion', icon: '📝' },
  zendesk: { label: 'Zendesk', icon: '🎧' },
};

sense.get('/sense/available-connections', async (c) => {
  const user = c.get('user');
  const rows = await query(
    `SELECT i.id, i.name, i.connector_id, i.is_active, i.connection_status,
            c.name AS credential_name, c.auth_type
     FROM gruveon_connector_instances i
     LEFT JOIN gruveon_credentials c ON c.id = i.credential_id
     WHERE i.user_id = ? AND i.is_active = 1
     ORDER BY i.created_at DESC`,
    [user.id]
  );
  const connections = (rows.rows as any[]).map((r) => ({
    id: r.id,
    name: r.name,
    connectorId: r.connector_id,
    connectorLabel: CONNECTOR_META[r.connector_id]?.label ?? r.connector_id,
    connectorIcon: CONNECTOR_META[r.connector_id]?.icon ?? '🔌',
    credentialName: r.credential_name,
    authType: r.auth_type,
    isActive: !!r.is_active,
    connectionStatus: r.connection_status ?? 'connected',
  }));
  return c.json({ connections });
});

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

// List projects
sense.get('/sense/projects', async (c) => {
  const user = c.get('user');
  const rows = await query(
    `SELECT p.*,
            (SELECT COUNT(*) FROM sense_connectors WHERE project_id = p.id) AS connector_count,
            (SELECT COUNT(*) FROM sense_records WHERE project_id = p.id) AS record_count,
            (SELECT COUNT(*) FROM sense_dashboards WHERE project_id = p.id) AS dashboard_count
     FROM sense_projects p
     WHERE p.user_id = ?
     ORDER BY p.created_at DESC`,
    [user.id]
  );
  return c.json({ projects: rows.rows });
});

// Get project by id
sense.get('/sense/projects/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const rows = await query(
    `SELECT p.*,
            (SELECT COUNT(*) FROM sense_connectors WHERE project_id = p.id) AS connector_count,
            (SELECT COUNT(*) FROM sense_records WHERE project_id = p.id) AS record_count,
            (SELECT COUNT(*) FROM sense_tables WHERE project_id = p.id) AS table_count,
            (SELECT COUNT(*) FROM sense_dashboards WHERE project_id = p.id) AS dashboard_count
     FROM sense_projects p WHERE p.id = ? AND p.user_id = ?`,
    [id, user.id]
  );
  const project = (rows.rows as any[])[0];
  if (!project) return c.json({ error: 'Not found' }, 404);
  return c.json({ project });
});

// Create project
sense.post('/sense/projects', async (c) => {
  const user = c.get('user');
  const body = await c.req.json();
  const { name, description, icon } = body;
  if (!name?.trim()) return c.json({ error: 'name is required' }, 400);
  const id = randomUUID();
  await query(
    `INSERT INTO sense_projects (id, user_id, name, description, icon) VALUES (?, ?, ?, ?, ?)`,
    [id, user.id, name.trim(), description || null, icon || '🔍']
  );
  const rows = await query(`SELECT * FROM sense_projects WHERE id = ?`, [id]);
  return c.json({ project: (rows.rows as any[])[0] }, 201);
});

// Update project
sense.patch('/sense/projects/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json();
  const check = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(check.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const fields: string[] = [];
  const vals: any[] = [];
  if (body.name !== undefined) { fields.push('name = ?'); vals.push(body.name); }
  if (body.description !== undefined) { fields.push('description = ?'); vals.push(body.description); }
  if (body.icon !== undefined) { fields.push('icon = ?'); vals.push(body.icon); }
  if (body.status !== undefined) { fields.push('status = ?'); vals.push(body.status); }
  if (!fields.length) return c.json({ error: 'Nothing to update' }, 400);
  fields.push("updated_at = datetime('now')");
  await query(`UPDATE sense_projects SET ${fields.join(', ')} WHERE id = ?`, [...vals, id]);
  const rows = await query(`SELECT * FROM sense_projects WHERE id = ?`, [id]);
  return c.json({ project: (rows.rows as any[])[0] });
});

// Delete project
sense.delete('/sense/projects/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const check = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(check.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  await query(`DELETE FROM sense_projects WHERE id = ?`, [id]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Connector types
// ---------------------------------------------------------------------------
sense.get('/sense/connector-types', async (c) => {
  return c.json({ connectorTypes: CONNECTOR_TYPES });
});

// ---------------------------------------------------------------------------
// Keka — test connection (no project required)
// ---------------------------------------------------------------------------
sense.post('/sense/keka/test-connection', async (c) => {
  let body: Record<string, unknown>;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON body' }, 400); }

  const { base_url, client_id, client_secret, api_key } = body as Record<string, string>;
  if (!base_url || !client_id || !client_secret || !api_key) {
    return c.json({ error: 'base_url, client_id, client_secret, and api_key are required' }, 400);
  }

  const result = await testKekaConnection({ base_url, client_id, client_secret, api_key });
  return c.json(result, result.ok ? 200 : 422);
});

// Keka — Smart endpoint discovery: probe all known API paths and return which are accessible
sense.post('/sense/keka/discover-endpoints', async (c) => {
  let body: Record<string, unknown>;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON body' }, 400); }

  const { base_url, client_id, client_secret, api_key } = body as Record<string, string>;
  if (!base_url || !client_id || !client_secret || !api_key) {
    return c.json({ error: 'base_url, client_id, client_secret, and api_key are required' }, 400);
  }

  try {
    const { discoverKekaEndpoints } = await import('../services/sense/connectors/keka');
    const result = await discoverKekaEndpoints({ base_url, client_id, client_secret, api_key });
    return c.json(result);
  } catch (e) {
    return c.json({ ok: false, error: (e as Error).message }, 500);
  }
});

// Keka — Update connector objects (select which endpoints to sync)
sense.patch('/sense/projects/:id/connectors/:connId/keka-objects', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const body = await c.req.json();
  const objects = body.objects as string[];
  if (!Array.isArray(objects)) return c.json({ error: 'objects must be an array of endpoint keys' }, 400);

  // Get existing config and merge objects
  const connRow = await query(`SELECT config FROM sense_connectors WHERE id = ? AND project_id = ?`, [connId, projectId]);
  if (!(connRow.rows as any[]).length) return c.json({ error: 'Connector not found' }, 404);
  const existingConfig = JSON.parse((connRow.rows as any[])[0].config || '{}');
  const newConfig = { ...existingConfig, objects };

  await query(`UPDATE sense_connectors SET config = ?, updated_at = datetime('now') WHERE id = ?`, [JSON.stringify(newConfig), connId]);
  return c.json({ success: true, objects });
});

// List Salesforce orgs/instances available to the user (for Sense connector picker)
// Only shows connections from the Connectors page (gruveon_connector_instances).
// salesforce_orgs belongs to the Shift app and must NOT appear here.
sense.get('/sense/salesforce/orgs', async (c) => {
  const user = c.get('user');
  const instRows = await query(
    `SELECT i.id, i.name, i.is_active, i.connection_status
     FROM gruveon_connector_instances i
     WHERE i.user_id = ? AND i.connector_id = 'salesforce' AND i.is_active = 1
     ORDER BY i.created_at DESC`,
    [user.id]
  );
  const orgs = (instRows.rows as any[]).map((r) => ({
    id: r.id,
    name: r.name,
    source: 'connector_instance',
  }));
  return c.json({ orgs });
});

// Test Salesforce connector connection
sense.post('/sense/salesforce/test-connection', async (c) => {
  const user = c.get('user');
  let body: Record<string, unknown> = {};
  try { body = await c.req.json(); } catch { /* no body */ }

  const connectorInstanceId = body.connectorInstanceId as string | undefined;
  const orgId = body.orgId as string | undefined;

  if (!connectorInstanceId && !orgId) {
    return c.json({ ok: false, error: 'connectorInstanceId or orgId required' }, 400);
  }

  const config: Record<string, unknown> = connectorInstanceId
    ? { connectorInstanceId }
    : { orgId };

  try {
    const { SalesforceConnector } = await import('../services/sense/connectors/salesforce');
    const connector = new SalesforceConnector();
    // discoverSchema with minimal objects to validate auth
    const tables = await (connector as any).discoverSchema({ ...config, objects: ['Account'] });
    const accountTable = tables.find((t: any) => t.name === 'Account');
    return c.json({
      ok: true,
      org: connectorInstanceId || orgId,
      tablesDiscovered: tables.length,
      accountFields: accountTable?.columns?.length ?? 0,
      sample: accountTable ? { name: accountTable.displayName, columns: accountTable.columns.slice(0, 5).map((c: any) => c.name) } : null,
    });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 422);
  }
});

// ---------------------------------------------------------------------------
// Connectors
// ---------------------------------------------------------------------------

// List connectors for a project
sense.get('/sense/projects/:id/connectors', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const rows = await query(
    `SELECT c.*,
            (SELECT COUNT(*) FROM sense_tables WHERE connector_id = c.id) AS table_count
     FROM sense_connectors c WHERE c.project_id = ? ORDER BY c.created_at DESC`,
    [projectId]
  );
  return c.json({ connectors: rows.rows });
});

// Add connector
sense.post('/sense/projects/:id/connectors', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const body = await c.req.json();
  const { name, connector_type, config, sync_frequency, source_connector_instance_id } = body;
  if (!name?.trim()) return c.json({ error: 'name is required' }, 400);

  let resolvedType = connector_type;
  let resolvedConfig = config || {};

  // If linking to an existing connection, derive type + config from it
  if (source_connector_instance_id) {
    const instRows = await query(
      `SELECT i.connector_id, c.encrypted_data, c.iv, i.config AS instance_config
       FROM gruveon_connector_instances i
       LEFT JOIN gruveon_credentials c ON c.id = i.credential_id
       WHERE i.id = ? AND i.user_id = ?`,
      [source_connector_instance_id, user.id]
    );
    const inst = (instRows.rows as any[])[0];
    if (!inst) return c.json({ error: 'Connector instance not found or not yours' }, 404);

    resolvedType = inst.connector_id;
    // Decrypt credentials to use as Sense config
    try {
      const { decryptCredential } = await import('../services/connectors/credentials');
      const credData = await decryptCredential(inst.encrypted_data, inst.iv);
      // Also merge in instance-level config (e.g. baseUrl, endpointPath, dataKey for HTTP connector)
      let instanceCfg: Record<string, unknown> = {};
      try { instanceCfg = JSON.parse(inst.instance_config || '{}'); } catch { instanceCfg = {}; }
      // For HTTP connector: convert flat fields into the endpoints[] format expected by sync
      if (inst.connector_id === 'http' && instanceCfg.endpointPath && !instanceCfg.endpoints) {
        const epPath = String(instanceCfg.endpointPath);
        const epName = epPath.replace(/^\/+/, '').split('/')[0] || 'data';
        instanceCfg.endpoints = [{ name: epName, path: epPath, dataKey: instanceCfg.dataKey ?? '' }];
      }
      resolvedConfig = { ...credData, ...instanceCfg };
    } catch {
      resolvedConfig = {};
    }
  }

  if (!resolvedType) return c.json({ error: 'connector_type is required' }, 400);
  // Accept both sense CONNECTOR_TYPES ids and gruveon connector ids (e.g. 'keka', 'salesforce')
  const validTypes = [...CONNECTOR_TYPES.map((t) => t.id), ...Object.keys(CONNECTOR_META)];
  if (!validTypes.includes(resolvedType)) return c.json({ error: 'Invalid connector_type' }, 400);

  const id = randomUUID();
  await query(
    `INSERT INTO sense_connectors (id, project_id, user_id, name, connector_type, config, sync_frequency, source_connector_instance_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, projectId, user.id, name.trim(), resolvedType, JSON.stringify(resolvedConfig), sync_frequency || 'manual', source_connector_instance_id || null]
  );
  const rows = await query(`SELECT * FROM sense_connectors WHERE id = ?`, [id]);
  return c.json({ connector: (rows.rows as any[])[0] }, 201);
});

// Update connector
sense.patch('/sense/projects/:id/connectors/:connId', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const body = await c.req.json();
  const fields: string[] = [];
  const vals: any[] = [];
  if (body.name !== undefined) { fields.push('name = ?'); vals.push(body.name); }
  if (body.config !== undefined) { fields.push('config = ?'); vals.push(JSON.stringify(body.config)); }
  if (body.sync_frequency !== undefined) { fields.push('sync_frequency = ?'); vals.push(body.sync_frequency); }
  if (!fields.length) return c.json({ error: 'Nothing to update' }, 400);
  fields.push("updated_at = datetime('now')");
  await query(`UPDATE sense_connectors SET ${fields.join(', ')} WHERE id = ? AND project_id = ?`, [...vals, connId, projectId]);
  const rows = await query(`SELECT * FROM sense_connectors WHERE id = ?`, [connId]);
  return c.json({ connector: (rows.rows as any[])[0] });
});

// Delete connector
sense.delete('/sense/projects/:id/connectors/:connId', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  await query(`DELETE FROM sense_connectors WHERE id = ? AND project_id = ?`, [connId, projectId]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Tables + columns (schema discovery results)
// ---------------------------------------------------------------------------

// List tables for a project (with columns)
sense.get('/sense/projects/:id/tables', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const tables = await query(
    `SELECT t.*, c.name AS connector_name, c.connector_type
     FROM sense_tables t
     JOIN sense_connectors c ON c.id = t.connector_id
     WHERE t.project_id = ?
     ORDER BY t.name`,
    [projectId]
  );
  const tableList = tables.rows as any[];
  if (!tableList.length) return c.json({ tables: [] });
  // Attach columns to each table
  const tableIds = tableList.map((t: any) => t.id);
  const placeholders = tableIds.map(() => '?').join(',');
  const cols = await query(
    `SELECT * FROM sense_columns WHERE table_id IN (${placeholders}) ORDER BY name`,
    tableIds
  );
  const colsByTable: Record<string, any[]> = {};
  for (const col of cols.rows as any[]) {
    if (!colsByTable[col.table_id]) colsByTable[col.table_id] = [];
    colsByTable[col.table_id].push(col);
  }
  const result = tableList.map((t: any) => ({ ...t, columns: colsByTable[t.id] || [] }));
  return c.json({ tables: result });
});

// Re-run AI schema enrichment for a specific connector
sense.post('/sense/projects/:id/connectors/:connId/enrich-schema', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');
  const proj = await query(
    `SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`,
    [projectId, user.id]
  );
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const conn = await query(
    `SELECT id FROM sense_connectors WHERE id = ? AND project_id = ?`,
    [connId, projectId]
  );
  if (!(conn.rows as any[]).length) return c.json({ error: 'Connector not found' }, 404);

  // Run enrichment in background — respond immediately so the UI isn't blocked
  enrichSchemaWithAI(projectId, connId).catch((e) =>
    console.error('[Sense] enrich-schema background error:', e)
  );

  return c.json({ ok: true, message: 'AI schema enrichment started' });
});

// List relationships for a project
sense.get('/sense/projects/:id/relationships', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const rows = await query(
    `SELECT r.*,
            ft.name AS from_table_name, fc.name AS from_column_name,
            tt.name AS to_table_name, tc.name AS to_column_name
     FROM sense_relationships r
     JOIN sense_tables ft ON ft.id = r.from_table_id
     JOIN sense_columns fc ON fc.id = r.from_column_id
     JOIN sense_tables tt ON tt.id = r.to_table_id
     JOIN sense_columns tc ON tc.id = r.to_column_id
     WHERE r.project_id = ?`,
    [projectId]
  );
  return c.json({ relationships: rows.rows });
});

// ---------------------------------------------------------------------------
// Records (paginated)
// ---------------------------------------------------------------------------
sense.get('/sense/projects/:id/records', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const tableId = c.req.query('table_id');
  const page = parseInt(c.req.query('page') || '1', 10);
  const limit = Math.min(parseInt(c.req.query('limit') || '50', 10), 200);
  const offset = (page - 1) * limit;
  const search = c.req.query('q');
  let whereClause = 'WHERE r.project_id = ?';
  const params: any[] = [projectId];
  if (tableId) { whereClause += ' AND r.table_id = ?'; params.push(tableId); }
  if (search) { whereClause += ' AND r.data LIKE ?'; params.push(`%${search}%`); }
  const totalRes = await query(`SELECT COUNT(*) AS cnt FROM sense_records r ${whereClause}`, params);
  const total = (totalRes.rows as any[])[0]?.cnt ?? 0;
  const rows = await query(
    `SELECT r.*, t.name AS table_name FROM sense_records r
     JOIN sense_tables t ON t.id = r.table_id
     ${whereClause} ORDER BY r.synced_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return c.json({ records: rows.rows, total, page, limit });
});

// ---------------------------------------------------------------------------
// Sync log
// ---------------------------------------------------------------------------
sense.get('/sense/projects/:id/sync-log', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const connId = c.req.query('connector_id');
  const limit = Math.min(parseInt(c.req.query('limit') || '20', 10), 100);
  let whereClause = 'WHERE s.project_id = ?';
  const params: any[] = [projectId];
  if (connId) { whereClause += ' AND s.connector_id = ?'; params.push(connId); }
  const rows = await query(
    `SELECT s.*,
            c.name AS connector_name,
            c.connector_type,
            CASE
              WHEN s.finished_at IS NOT NULL AND s.started_at IS NOT NULL
              THEN ROUND((julianday(s.finished_at) - julianday(s.started_at)) * 86400, 1)
              ELSE NULL
            END AS duration_secs
     FROM sense_sync_log s
     JOIN sense_connectors c ON c.id = s.connector_id
     ${whereClause} ORDER BY s.started_at DESC LIMIT ?`,
    [...params, limit]
  );
  return c.json({ logs: rows.rows });
});

// ---------------------------------------------------------------------------
// Dashboards
// ---------------------------------------------------------------------------

// List dashboards
sense.get('/sense/projects/:id/dashboards', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const rows = await query(
    `SELECT d.*,
            (SELECT COUNT(*) FROM sense_dashboard_components WHERE dashboard_id = d.id) AS component_count
     FROM sense_dashboards d WHERE d.project_id = ? ORDER BY d.is_default DESC, d.created_at DESC`,
    [projectId]
  );
  return c.json({ dashboards: rows.rows });
});

// Get dashboard with components
sense.get('/sense/projects/:id/dashboards/:dashId', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const dashRows = await query(`SELECT * FROM sense_dashboards WHERE id = ? AND project_id = ?`, [dashId, projectId]);
  const dashboard = (dashRows.rows as any[])[0];
  if (!dashboard) return c.json({ error: 'Dashboard not found' }, 404);
  const compRows = await query(
    `SELECT * FROM sense_dashboard_components WHERE dashboard_id = ? ORDER BY position_y, position_x`,
    [dashId]
  );
  return c.json({ dashboard, components: compRows.rows });
});

// Create dashboard
sense.post('/sense/projects/:id/dashboards', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const body = await c.req.json();
  const { name, description, is_default } = body;
  if (!name?.trim()) return c.json({ error: 'name is required' }, 400);
  const id = randomUUID();
  // If setting as default, unset others first
  if (is_default) {
    await query(`UPDATE sense_dashboards SET is_default = 0 WHERE project_id = ?`, [projectId]);
  }
  await query(
    `INSERT INTO sense_dashboards (id, project_id, user_id, name, description, is_default) VALUES (?, ?, ?, ?, ?, ?)`,
    [id, projectId, user.id, name.trim(), description || null, is_default ? 1 : 0]
  );
  const rows = await query(`SELECT * FROM sense_dashboards WHERE id = ?`, [id]);
  return c.json({ dashboard: (rows.rows as any[])[0] }, 201);
});

// Update dashboard
sense.patch('/sense/projects/:id/dashboards/:dashId', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const body = await c.req.json();
  const fields: string[] = [];
  const vals: any[] = [];
  if (body.name !== undefined) { fields.push('name = ?'); vals.push(body.name); }
  if (body.description !== undefined) { fields.push('description = ?'); vals.push(body.description); }
  if (body.layout !== undefined) { fields.push('layout = ?'); vals.push(JSON.stringify(body.layout)); }
  if (body.is_default !== undefined) {
    if (body.is_default) await query(`UPDATE sense_dashboards SET is_default = 0 WHERE project_id = ?`, [projectId]);
    fields.push('is_default = ?'); vals.push(body.is_default ? 1 : 0);
  }
  if (!fields.length) return c.json({ error: 'Nothing to update' }, 400);
  fields.push("updated_at = datetime('now')");
  await query(`UPDATE sense_dashboards SET ${fields.join(', ')} WHERE id = ? AND project_id = ?`, [...vals, dashId, projectId]);
  const rows = await query(`SELECT * FROM sense_dashboards WHERE id = ?`, [dashId]);
  return c.json({ dashboard: (rows.rows as any[])[0] });
});

// Delete dashboard
sense.delete('/sense/projects/:id/dashboards/:dashId', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  await query(`DELETE FROM sense_dashboards WHERE id = ? AND project_id = ?`, [dashId, projectId]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Dashboard components (add / update / delete)
// ---------------------------------------------------------------------------
sense.post('/sense/projects/:id/dashboards/:dashId/components', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const body = await c.req.json();
  const { component_type, title, config, position_x, position_y, width, height } = body;
  if (!component_type) return c.json({ error: 'component_type is required' }, 400);
  const id = randomUUID();
  await query(
    `INSERT INTO sense_dashboard_components
      (id, dashboard_id, project_id, component_type, title, config, position_x, position_y, width, height)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, dashId, projectId, component_type, title || null, JSON.stringify(config || {}),
     position_x ?? 0, position_y ?? 0, width ?? 6, height ?? 4]
  );
  const rows = await query(`SELECT * FROM sense_dashboard_components WHERE id = ?`, [id]);
  return c.json({ component: (rows.rows as any[])[0] }, 201);
});

sense.patch('/sense/projects/:id/dashboards/:dashId/components/:compId', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const compId = c.req.param('compId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const body = await c.req.json();
  const fields: string[] = [];
  const vals: any[] = [];
  if (body.title !== undefined) { fields.push('title = ?'); vals.push(body.title); }
  if (body.component_type !== undefined) { fields.push('component_type = ?'); vals.push(body.component_type); }
  if (body.config !== undefined) { fields.push('config = ?'); vals.push(JSON.stringify(body.config)); }
  if (body.position_x !== undefined) { fields.push('position_x = ?'); vals.push(body.position_x); }
  if (body.position_y !== undefined) { fields.push('position_y = ?'); vals.push(body.position_y); }
  if (body.width !== undefined) { fields.push('width = ?'); vals.push(body.width); }
  if (body.height !== undefined) { fields.push('height = ?'); vals.push(body.height); }
  if (!fields.length) return c.json({ error: 'Nothing to update' }, 400);
  fields.push("updated_at = datetime('now')");
  await query(
    `UPDATE sense_dashboard_components SET ${fields.join(', ')} WHERE id = ? AND dashboard_id = ?`,
    [...vals, compId, dashId]
  );
  const rows = await query(`SELECT * FROM sense_dashboard_components WHERE id = ?`, [compId]);
  return c.json({ component: (rows.rows as any[])[0] });
});

sense.delete('/sense/projects/:id/dashboards/:dashId/components/:compId', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const compId = c.req.param('compId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  await query(`DELETE FROM sense_dashboard_components WHERE id = ? AND dashboard_id = ?`, [compId, dashId]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Phase 2: Sync trigger
// ---------------------------------------------------------------------------

// Trigger a full sync for a connector (schema discovery + data extraction)
sense.post('/sense/projects/:id/connectors/:connId/sync', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const connRow = await query(
    `SELECT * FROM sense_connectors WHERE id = ? AND project_id = ?`,
    [connId, projectId]
  );
  const connector = (connRow.rows as any[])[0];
  if (!connector) return c.json({ error: 'Connector not found' }, 404);

  // Create sync log entry
  const logId = randomUUID();
  await query(
    `INSERT INTO sense_sync_log (id, project_id, connector_id, status) VALUES (?, ?, ?, 'running')`,
    [logId, projectId, connId]
  );

  // If linked to an existing connection, always re-fetch fresh decrypted credentials + instance config
  let config = JSON.parse(connector.config || '{}');
  if (connector.source_connector_instance_id) {
    try {
      const instRows = await query(
        `SELECT i.connector_id, i.config AS instance_config, c.encrypted_data, c.iv
         FROM gruveon_connector_instances i
         LEFT JOIN gruveon_credentials c ON c.id = i.credential_id
         WHERE i.id = ?`,
        [connector.source_connector_instance_id]
      );
      const inst = (instRows.rows as any[])[0];
      if (inst) {
        let credData: Record<string, unknown> = {};
        if (inst.encrypted_data) {
          const { decryptCredential } = await import('../services/connectors/credentials');
          credData = await decryptCredential(inst.encrypted_data, inst.iv);
        }
        let instanceCfg: Record<string, unknown> = {};
        try { instanceCfg = JSON.parse(inst.instance_config || '{}'); } catch { instanceCfg = {}; }
        // For HTTP connector: build/fix the endpoints[] array expected by sync
        if (inst.connector_id === 'http') {
          if (instanceCfg.endpointPath && !instanceCfg.endpoints) {
            const epPath = String(instanceCfg.endpointPath);
            const epName = epPath.replace(/^\/+/, '').split('/')[0] || 'data';
            instanceCfg.endpoints = [{ name: epName, path: epPath, dataKey: instanceCfg.dataKey ?? '' }];
          } else if (Array.isArray(instanceCfg.endpoints)) {
            // Fix existing endpoints that were saved without a name
            instanceCfg.endpoints = (instanceCfg.endpoints as any[]).map((ep: any) => {
              if (!ep.name) {
                const p = String(ep.path || '');
                ep.name = p.replace(/^\/+/, '').split('/')[0] || 'data';
              }
              return ep;
            });
          }
        }
        config = { ...credData, ...instanceCfg };
      }
    } catch (e) {
      console.warn('[Sense sync] Failed to re-fetch credential for linked instance:', e);
    }
  }

  // Run async — respond immediately with logId
  runFullSync(projectId, connId, connector.connector_type, config, logId).catch(async (e: Error) => {
    await query(
      `UPDATE sense_sync_log SET status = 'error', error_message = ?, finished_at = datetime('now') WHERE id = ?`,
      [e.message, logId]
    );
    await query(
      `UPDATE sense_connectors SET status = 'error', error_message = ?, updated_at = datetime('now') WHERE id = ?`,
      [e.message, connId]
    );
  });

  return c.json({ started: true, logId }, 202);
});

// Test REST API connector — makes a real request and returns status/sample
sense.post('/sense/projects/:id/connectors/:connId/test', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const connRow = await query(`SELECT * FROM sense_connectors WHERE id = ? AND project_id = ?`, [connId, projectId]);
  const connector = (connRow.rows as any[])[0];
  if (!connector) return c.json({ error: 'Connector not found' }, 404);

  // Allow passing a config override in the request body (for testing before saving)
  let body: Record<string, unknown> = {};
  try { body = await c.req.json(); } catch { /* no body — use stored config */ }

  const config = (body.config as Record<string, unknown>) ?? JSON.parse(connector.config || '{}');

  const endpoints: any[] = (config.endpoints as any[]) ?? [];
  if (!endpoints.length) return c.json({ ok: false, error: 'No endpoints configured' }, 422);
  if (!config.baseUrl) return c.json({ ok: false, error: 'baseUrl is required' }, 422);

  // Build auth headers — support both normalized (authValue/authHeader) and form field names (bearerToken, apiKey/apiKeyHeader, username/password)
  const headers: Record<string, string> = {};
  const bearerToken = (config.authValue || config.bearerToken) as string | undefined;
  const apiKeyHeader = (config.authHeader || config.apiKeyHeader) as string | undefined;
  const apiKeyValue = (config.authValue || config.apiKey) as string | undefined;
  const basicCreds = config.username
    ? `${config.username}:${config.password ?? ''}`
    : (config.authValue as string | undefined);
  if (config.authType === 'bearer' && bearerToken) {
    headers['Authorization'] = `Bearer ${bearerToken}`;
  } else if (config.authType === 'api_key' && apiKeyHeader && apiKeyValue) {
    headers[apiKeyHeader] = apiKeyValue;
  } else if (config.authType === 'basic' && basicCreds) {
    headers['Authorization'] = `Basic ${Buffer.from(basicCreds).toString('base64')}`;
  }

  // Test first endpoint only
  const ep = endpoints[0];
  const base = (config.baseUrl as string).replace(/\/$/, '');
  const path = (ep.path as string).startsWith('/') ? ep.path : `/${ep.path}`;
  const url = `${base}${path}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  let res: Response;
  try {
    res = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timeout);
  } catch (e: any) {
    clearTimeout(timeout);
    return c.json({ ok: false, error: e.message ?? 'Network error', url }, 422);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    return c.json({ ok: false, status: res.status, error: `HTTP ${res.status}`, detail: text.slice(0, 300), url }, 422);
  }

  let sampleData: unknown = null;
  try {
    const json = await res.json();
    // Extract a small sample
    let records: unknown[] = [];
    if (ep.dataKey && typeof json === 'object' && json !== null) {
      const keyed = (json as Record<string, unknown>)[ep.dataKey];
      records = Array.isArray(keyed) ? keyed : [json];
    } else if (Array.isArray(json)) {
      records = json;
    } else {
      records = [json];
    }
    sampleData = records.slice(0, 2);
  } catch { /* non-JSON response */ }

  return c.json({ ok: true, status: res.status, url, recordsSample: sampleData, authType: config.authType });
});

// Update connector config (credentials, endpoints, etc.)
sense.put('/sense/projects/:id/connectors/:connId/config', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const body = await c.req.json();
  await query(
    `UPDATE sense_connectors SET config = ?, config_updated_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND project_id = ?`,
    [JSON.stringify(body.config || {}), connId, projectId]
  );
  const rows = await query(`SELECT * FROM sense_connectors WHERE id = ?`, [connId]);
  return c.json({ connector: (rows.rows as any[])[0] });
});

// ---------------------------------------------------------------------------
// Phase 2: CSV file upload → immediate schema discovery + record storage
// ---------------------------------------------------------------------------
sense.post('/sense/projects/:id/connectors/:connId/upload', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const connRow = await query(
    `SELECT * FROM sense_connectors WHERE id = ? AND project_id = ? AND connector_type = 'csv'`,
    [connId, projectId]
  );
  const connector = (connRow.rows as any[])[0];
  if (!connector) return c.json({ error: 'CSV connector not found' }, 404);

  // Parse multipart form data
  const formData = await c.req.formData();
  const file = formData.get('file') as File | null;
  if (!file) return c.json({ error: 'file field is required' }, 400);
  if (!file.name.match(/\.(csv|tsv|txt)$/i)) return c.json({ error: 'Only CSV/TSV files are supported' }, 400);

  const buffer = Buffer.from(await file.arrayBuffer());

  let csvResult;
  try {
    csvResult = processCsvBuffer(buffer, file.name);
  } catch (e: any) {
    // Empty file (headers only) — mark connector idle and return 0 records
    if (e.message?.includes('empty') || e.message?.includes('no data rows')) {
      await query(
        `UPDATE sense_connectors SET status = 'idle', record_count = 0, error_message = NULL, updated_at = datetime('now') WHERE id = ?`,
        [connId]
      );
      return c.json({ ok: true, records: 0, tableName: null, columns: 0 });
    }
    return c.json({ error: e.message }, 400);
  }

  // Create sync log
  const logId = randomUUID();
  await query(
    `INSERT INTO sense_sync_log (id, project_id, connector_id, status) VALUES (?, ?, ?, 'running')`,
    [logId, projectId, connId]
  );

  try {
    // Persist schema
    await persistDiscoveredSchema(projectId, connId, [csvResult.table]);

    // Get the table ID we just created
    const tableRow = await query(
      `SELECT id FROM sense_tables WHERE connector_id = ? AND name = ?`,
      [connId, csvResult.table.name]
    );
    const tableId = (tableRow.rows as any[])[0]?.id;
    if (!tableId) throw new Error('Table not found after schema persistence');

    // Upsert records (CSV rows get sequential row number as external_id)
    let added = 0;
    for (let i = 0; i < csvResult.records.length; i++) {
      const record = csvResult.records[i];
      const externalId = String(record['id'] ?? record['Id'] ?? record['_id'] ?? `row_${i + 1}`);
      const dataStr = JSON.stringify(record);

      const existing = await query(
        `SELECT id FROM sense_records WHERE table_id = ? AND external_id = ?`,
        [tableId, externalId]
      );
      if ((existing.rows as any[]).length > 0) {
        await query(
          `UPDATE sense_records SET data = ?, vector_indexed = 0, synced_at = datetime('now') WHERE id = ?`,
          [dataStr, (existing.rows as any[])[0].id]
        );
      } else {
        await query(
          `INSERT INTO sense_records (id, project_id, connector_id, table_id, external_id, data)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [randomUUID(), projectId, connId, tableId, externalId, dataStr]
        );
        added++;
      }
    }

    // Update table record count
    await query(
      `UPDATE sense_tables SET record_count = ?, last_synced_at = datetime('now') WHERE id = ?`,
      [csvResult.records.length, tableId]
    );

    // Finalize sync log + connector
    await query(
      `UPDATE sense_sync_log SET status = 'success', records_synced = ?, records_added = ?, finished_at = datetime('now') WHERE id = ?`,
      [csvResult.records.length, added, logId]
    );
    await query(
      `UPDATE sense_connectors SET status = 'connected', last_synced_at = datetime('now'),
         record_count = ?, error_message = NULL, updated_at = datetime('now') WHERE id = ?`,
      [csvResult.records.length, connId]
    );

    return c.json({
      ok: true,
      tableName: csvResult.table.name,
      columns: csvResult.table.columns.length,
      records: csvResult.records.length,
      logId,
    });
  } catch (e: any) {
    await query(
      `UPDATE sense_sync_log SET status = 'error', error_message = ?, finished_at = datetime('now') WHERE id = ?`,
      [e.message, logId]
    );
    await query(`UPDATE sense_connectors SET status = 'error', error_message = ? WHERE id = ?`, [e.message, connId]);
    return c.json({ error: e.message }, 500);
  }
});

// Get sync log status by logId (poll for async sync progress)
sense.get('/sense/projects/:id/connectors/:connId/sync/:logId', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');
  const logId = c.req.param('logId');

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const rows = await query(
    `SELECT * FROM sense_sync_log WHERE id = ? AND connector_id = ?`,
    [logId, connId]
  );
  const log = (rows.rows as any[])[0];
  if (!log) return c.json({ error: 'Sync log not found' }, 404);
  return c.json({ log });
});

// Get the most recent sync log entry for a connector (convenience for queue polling)
sense.get('/sense/projects/:id/connectors/:connId/sync/latest', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const rows = await query(
    `SELECT * FROM sense_sync_log WHERE connector_id = ? AND project_id = ? ORDER BY started_at DESC LIMIT 1`,
    [connId, projectId]
  );
  const log = (rows.rows as any[])[0] ?? null;
  return c.json({ log });
});

// ---------------------------------------------------------------------------
// System: BullMQ / Redis queue health
// ---------------------------------------------------------------------------
sense.get('/sense/system/queue-status', async (c) => {
  const { isRedisAvailable, redis: redisClient } = await import('../services/redis');
  const redisConnected = isRedisAvailable();
  let queueDepth = 0;
  if (redisConnected) {
    try {
      const waiting = await redisClient.llen('bull:sense-sync:wait');
      const active = await redisClient.llen('bull:sense-sync:active');
      queueDepth = (waiting ?? 0) + (active ?? 0);
    } catch { /* ignore key errors */ }
  }
  return c.json({ redisConnected, queueDepth, mode: redisConnected ? 'bullmq' : 'direct' });
});

// ---------------------------------------------------------------------------
// Phase 3: Relationships
// ---------------------------------------------------------------------------

// Trigger relationship detection for a project
// Heuristic runs synchronously (fast — pure SQLite) and returns immediately.
// AI detection fires in the background (slow — calls external service).
sense.post('/sense/projects/:id/detect-relationships', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  // Heuristic: synchronous so UI gets real counts back immediately
  const created = await detectRelationshipsHeuristic(projectId);

  // AI: fire-and-forget (may take several seconds, enhances existing heuristic results)
  detectRelationshipsAI(projectId).catch(() => {});

  // Return all relationships for this project so the UI can update without a second fetch
  const rows = await query(
    `SELECT r.*,
            ft.name AS from_table_name, fc.name AS from_column_name,
            tt.name AS to_table_name, tc.name AS to_column_name
     FROM sense_relationships r
     JOIN sense_tables ft ON ft.id = r.from_table_id
     JOIN sense_columns fc ON fc.id = r.from_column_id
     JOIN sense_tables tt ON tt.id = r.to_table_id
     JOIN sense_columns tc ON tc.id = r.to_column_id
     WHERE r.project_id = ?`,
    [projectId]
  );

  return c.json({ ok: true, created, relationships: rows.rows });
});

// Manually add a relationship
// Accepts either raw IDs or human-readable table/column names (auto-resolved).
sense.post('/sense/projects/:id/relationships', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const body = await c.req.json();
  let { from_table_id, from_column_id, to_table_id, to_column_id, confidence } = body;
  const { from_table_name, from_column_name, to_table_name, to_column_name } = body;

  // Resolve table/column names → IDs if names provided instead of IDs
  if (!from_table_id && from_table_name) {
    const r = await query(`SELECT id FROM sense_tables WHERE project_id = ? AND name = ? LIMIT 1`, [projectId, from_table_name]);
    from_table_id = (r.rows as any[])[0]?.id;
    if (!from_table_id) return c.json({ error: `Table "${from_table_name}" not found` }, 404);
  }
  if (!to_table_id && to_table_name) {
    const r = await query(`SELECT id FROM sense_tables WHERE project_id = ? AND name = ? LIMIT 1`, [projectId, to_table_name]);
    to_table_id = (r.rows as any[])[0]?.id;
    if (!to_table_id) return c.json({ error: `Table "${to_table_name}" not found` }, 404);
  }
  if (!from_column_id && from_column_name && from_table_id) {
    const r = await query(`SELECT id FROM sense_columns WHERE table_id = ? AND name = ? LIMIT 1`, [from_table_id, from_column_name]);
    from_column_id = (r.rows as any[])[0]?.id;
    if (!from_column_id) return c.json({ error: `Column "${from_column_name}" not found in source table` }, 404);
  }
  if (!to_column_id && to_column_name && to_table_id) {
    const r = await query(`SELECT id FROM sense_columns WHERE table_id = ? AND name = ? LIMIT 1`, [to_table_id, to_column_name]);
    to_column_id = (r.rows as any[])[0]?.id;
    if (!to_column_id) return c.json({ error: `Column "${to_column_name}" not found in target table` }, 404);
  }

  if (!from_table_id || !from_column_id || !to_table_id || !to_column_id) {
    return c.json({ error: 'Provide from_table_id+from_column_id+to_table_id+to_column_id (or their _name equivalents)' }, 400);
  }

  const relId = randomUUID();
  await query(
    `INSERT INTO sense_relationships
       (id, project_id, from_table_id, from_column_id, to_table_id, to_column_id, confidence, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'manual')`,
    [relId, projectId, from_table_id, from_column_id, to_table_id, to_column_id, confidence ?? 1.0]
  );

  // Mark from_column as FK
  await query(`UPDATE sense_columns SET is_foreign_key = 1 WHERE id = ?`, [from_column_id]);

  // Return enriched relationship with table/column names
  const rows = await query(
    `SELECT r.*,
            ft.name AS from_table_name, fc.name AS from_column_name,
            tt.name AS to_table_name, tc.name AS to_column_name
     FROM sense_relationships r
     JOIN sense_tables ft ON ft.id = r.from_table_id
     JOIN sense_columns fc ON fc.id = r.from_column_id
     JOIN sense_tables tt ON tt.id = r.to_table_id
     JOIN sense_columns tc ON tc.id = r.to_column_id
     WHERE r.id = ?`,
    [relId]
  );
  return c.json({ ok: true, relationship: (rows.rows as any[])[0] }, 201);
});

// Delete a relationship — also clears is_foreign_key on from_column if no other relationships use it
sense.delete('/sense/projects/:id/relationships/:rid', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const rid = c.req.param('rid');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  // Fetch the relationship before deleting so we know which column to un-FK
  const existing = await query(
    `SELECT from_column_id FROM sense_relationships WHERE id = ? AND project_id = ?`,
    [rid, projectId]
  );
  const rel = (existing.rows as any[])[0];
  if (!rel) return c.json({ error: 'Relationship not found' }, 404);

  await query(`DELETE FROM sense_relationships WHERE id = ? AND project_id = ?`, [rid, projectId]);

  // Check if any remaining relationships still use this from_column; if not, clear FK flag
  const remaining = await query(
    `SELECT id FROM sense_relationships WHERE from_column_id = ? AND project_id = ?`,
    [rel.from_column_id, projectId]
  );
  if (!(remaining.rows as any[]).length) {
    await query(`UPDATE sense_columns SET is_foreign_key = 0 WHERE id = ?`, [rel.from_column_id]);
  }

  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Phase 3: Vector indexing
// ---------------------------------------------------------------------------

// Trigger vector indexing for a project (fire-and-forget; returns initial status)
sense.post('/sense/projects/:id/index', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const body = await c.req.json().catch(() => ({}));
  const connectorId = body.connector_id;

  // Fire indexing in background
  indexProjectRecords(projectId, connectorId).catch((e) =>
    console.error('[Sense] indexProjectRecords error:', e)
  );

  // Return current status so UI can start polling from a known baseline
  const status = await getIndexStatus(projectId);
  return c.json({ started: true, ...status });
});

// Get indexing status
sense.get('/sense/projects/:id/index/status', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const status = await getIndexStatus(projectId);
  return c.json(status);
});

// ---------------------------------------------------------------------------
// Phase 4: BullMQ sync trigger (replaces the simple fire-and-forget)
// ---------------------------------------------------------------------------
sense.post('/sense/projects/:id/connectors/:connId/sync/queue', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const connRow = await query(`SELECT * FROM sense_connectors WHERE id = ? AND project_id = ?`, [connId, projectId]);
  const connector = (connRow.rows as any[])[0];
  if (!connector) return c.json({ error: 'Connector not found' }, 404);

  // Create log entry immediately so the caller can poll status before the worker picks it up
  const logId = randomUUID();
  await query(
    `INSERT INTO sense_sync_log (id, project_id, connector_id, status) VALUES (?, ?, ?, 'pending')`,
    [logId, projectId, connId]
  );

  // Re-fetch fresh credentials + instance config if linked to a connector instance
  let queueConfig: Record<string, unknown> = JSON.parse(connector.config || '{}');
  if (connector.source_connector_instance_id) {
    try {
      const instRows = await query(
        `SELECT i.connector_id, i.config AS instance_config, c.encrypted_data, c.iv
         FROM gruveon_connector_instances i
         LEFT JOIN gruveon_credentials c ON c.id = i.credential_id
         WHERE i.id = ?`,
        [connector.source_connector_instance_id]
      );
      const inst = (instRows.rows as any[])[0];
      if (inst) {
        let credData: Record<string, unknown> = {};
        if (inst.encrypted_data) {
          const { decryptCredential } = await import('../services/connectors/credentials');
          credData = await decryptCredential(inst.encrypted_data, inst.iv);
        }
        let instanceCfg: Record<string, unknown> = {};
        try { instanceCfg = JSON.parse(inst.instance_config || '{}'); } catch { instanceCfg = {}; }
        if (inst.connector_id === 'http' && instanceCfg.endpointPath && !instanceCfg.endpoints) {
          const epPath = String(instanceCfg.endpointPath);
          const epName = epPath.replace(/^\/+/, '').split('/')[0] || 'data';
          instanceCfg.endpoints = [{ name: epName, path: epPath, dataKey: instanceCfg.dataKey ?? '' }];
        }
        queueConfig = { ...credData, ...instanceCfg };
      }
    } catch (e) {
      console.warn('[Sense queue-sync] Failed to re-fetch credential for linked instance:', e);
    }
  }

  const queued = await enqueueSenseSync({
    projectId,
    connectorId: connId,
    connectorType: connector.connector_type,
    config: queueConfig,
    triggeredBy: 'manual',
    userId: user.id,
    logId,
  });

  await writeSenseAudit({ projectId, userId: user.id, action: 'sync.queued', entityType: 'connector', entityId: connId });
  return c.json({
    ok: true,
    queued,
    logId,
    message: queued ? 'Sync queued via BullMQ' : 'Sync started (Redis unavailable — running directly)',
  }, 202);
});

// Update connector sync_frequency + recalculate next_sync_at
// Accepts body: { sync_frequency: "hourly" } OR { frequency: "hourly" }
// Valid values: "manual" | "15min" | "hourly" | "daily" | "weekly"
sense.patch('/sense/projects/:id/connectors/:connId/frequency', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const connId = c.req.param('connId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const body = await c.req.json();
  const freq: string = body.sync_frequency || body.frequency;
  if (!freq) return c.json({ error: '"sync_frequency" or "frequency" is required' }, 400);

  const valid = ['manual', '15min', 'hourly', 'daily', 'weekly'];
  if (!valid.includes(freq)) {
    return c.json({ error: `Invalid frequency. Must be one of: ${valid.join(', ')}` }, 400);
  }

  const next = computeNextSync(freq); // null for "manual"
  await query(
    `UPDATE sense_connectors SET sync_frequency = ?, next_sync_at = ?, updated_at = datetime('now') WHERE id = ? AND project_id = ?`,
    [freq, next, connId, projectId]
  );
  const rows = await query(`SELECT * FROM sense_connectors WHERE id = ?`, [connId]);
  const connector = (rows.rows as any[])[0];
  return c.json({ ok: true, sync_frequency: connector.sync_frequency, next_sync_at: connector.next_sync_at, connector });
});

// ---------------------------------------------------------------------------
// Phase 5: Auto Dashboard generation
// ---------------------------------------------------------------------------

// Generate auto dashboard (re-run manually)
sense.post('/sense/projects/:id/dashboards/generate', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  // Optional: specific connector to use (defaults to first)
  let body: Record<string, unknown> = {};
  try { body = await c.req.json(); } catch { /* no body */ }

  // Delete existing auto dashboard so we always re-generate fresh
  await query(`DELETE FROM sense_dashboards WHERE project_id = ? AND is_default = 1`, [id]);

  // Optional connector scope:
  // - connector_id provided => generate based on that connector's synced tables
  // - otherwise => generate based on all synced tables in the project
  const connId = body.connector_id as string | undefined;
  if (connId) {
    const connectorRow = await query(`SELECT id FROM sense_connectors WHERE id = ? AND project_id = ?`, [connId, id]);
    if (!(connectorRow.rows as any[]).length) return c.json({ error: 'Connector not found in this project' }, 404);
  }

  const dashId = await generateAutoDashboard(id, connId ?? null, user.id);
  if (!dashId) return c.json({ error: 'Dashboard generation failed — ensure AI service is running and at least one table has records' }, 500);

  // Return full dashboard + component count so UI can update without a second fetch
  const dashRow = await query(
    `SELECT d.*, (SELECT COUNT(*) FROM sense_dashboard_components WHERE dashboard_id = d.id) AS component_count
     FROM sense_dashboards d WHERE d.id = ?`,
    [dashId]
  );
  const dashboard = (dashRow.rows as any[])[0];

  await writeSenseAudit({ projectId: id, userId: user.id, action: 'dashboard.generated', entityType: 'dashboard', entityId: dashId });
  return c.json({ ok: true, dashboardId: dashId, dashboard, componentCount: dashboard?.component_count ?? 0 });
});

// AI: generate component config from natural language prompt
sense.post('/sense/projects/:id/generate-component-config', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const body = await c.req.json();
  const prompt = body.prompt as string;
  const componentType = body.component_type as string || '';
  if (!prompt?.trim()) return c.json({ error: 'prompt is required' }, 400);

  // Load schema for AI context
  const tablesRes = await query(
    `SELECT st.id, st.name, st.display_name, st.description, st.record_count FROM sense_tables st WHERE st.project_id = ?`,
    [projectId]
  );
  const schema: any[] = [];
  for (const t of tablesRes.rows as any[]) {
    const colsRes = await query(`SELECT name, display_name, data_type FROM sense_columns WHERE table_id = ?`, [t.id]);
    schema.push({ name: t.name, display_name: t.display_name, description: t.description, record_count: t.record_count, columns: colsRes.rows });
  }

  const relsRes = await query(
    `SELECT st1.name as from_table, sc1.name as from_col, st2.name as to_table, sc2.name as to_col
     FROM sense_relationships sr
     JOIN sense_tables st1 ON st1.id = sr.from_table_id JOIN sense_columns sc1 ON sc1.id = sr.from_column_id
     JOIN sense_tables st2 ON st2.id = sr.to_table_id JOIN sense_columns sc2 ON sc2.id = sr.to_column_id
     WHERE sr.project_id = ?`,
    [projectId]
  );

  // Types that don't need columns/charts — just a text prompt. These should NEVER fail.
  const textTypes = ['insight', 'summary', 'divider'];
  const isTextType = textTypes.includes(componentType);
  const bestTable = (schema[0]?.name as string) || '';

  const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8001';
  try {
    const res = await fetch(`${AI_SERVICE_URL}/sense/generate-component-config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, component_type: componentType, schema, relationships: relsRes.rows }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      // AI service returned non-200 — fallback for text types, error for others
      if (isTextType) {
        return c.json({
          component_type: componentType,
          title: prompt.trim().slice(0, 60),
          config: componentType === 'divider' ? {} : { table_name: bestTable, prompt: prompt.trim() },
        });
      }
      return c.json({ error: 'AI generation failed — check that the AI service is running.' }, 500);
    }

    const data = await res.json() as Record<string, unknown>;

    // If AI returned an error but this is a text type, override with a valid config
    if (data.error && isTextType) {
      return c.json({
        component_type: componentType,
        title: prompt.trim().slice(0, 60),
        config: componentType === 'divider' ? {} : { table_name: bestTable, prompt: prompt.trim() },
      });
    }

    return c.json(data);
  } catch (e) {
    // Network error / timeout — fallback for text types
    if (isTextType) {
      return c.json({
        component_type: componentType,
        title: prompt.trim().slice(0, 60),
        config: componentType === 'divider' ? {} : { table_name: bestTable, prompt: prompt.trim() },
      });
    }
    return c.json({ error: (e as Error).message }, 500);
  }
});

// Component data resolver
sense.get('/sense/projects/:id/dashboards/:dashId/components/:compId/data', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const compId = c.req.param('compId');

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const compRow = await query(
    `SELECT * FROM sense_dashboard_components WHERE id = ? AND dashboard_id = ?`,
    [compId, dashId]
  );
  const comp = (compRow.rows as any[])[0];
  if (!comp) return c.json({ error: 'Component not found' }, 404);

  // Optional dashboard-level filters from UI:
  // filters=<url-encoded JSON like {"employees":{"department":"Engineering"}} >
  const filtersRaw = c.req.query('filters');
  if (filtersRaw) {
    try {
      const parsed = JSON.parse(filtersRaw) as Record<string, Record<string, unknown>>;
      let cfg: Record<string, unknown>;
      try { cfg = JSON.parse(comp.config || '{}'); } catch { cfg = {}; }
      const tableName = cfg.table_name as string | undefined;
      if (tableName) {
        const tableFilters = parsed?.[tableName];
        if (tableFilters && typeof tableFilters === 'object') {
          cfg.filter = { ...(cfg.filter as Record<string, unknown> ?? {}), ...tableFilters };
        }

        // Propagate filters from related tables (one-hop) so dashboard components stay connected.
        const tableIdRows = await query(`SELECT id, name FROM sense_tables WHERE project_id = ?`, [projectId]);
        const tableByName = new Map<string, string>((tableIdRows.rows as any[]).map((r: any) => [r.name as string, r.id as string]));
        const relRes = await query(
          `SELECT
             st1.name as from_table_name, sc1.name as from_column_name,
             st2.name as to_table_name, sc2.name as to_column_name
           FROM sense_relationships sr
           JOIN sense_tables st1 ON st1.id = sr.from_table_id
           JOIN sense_columns sc1 ON sc1.id = sr.from_column_id
           JOIN sense_tables st2 ON st2.id = sr.to_table_id
           JOIN sense_columns sc2 ON sc2.id = sr.to_column_id
           WHERE sr.project_id = ?`,
          [projectId]
        );

        const inferredIn: Record<string, unknown[]> = { ...(cfg.filter_in as Record<string, unknown[]> ?? {}) };

        const getDistinctValues = async (srcTableName: string, srcJoinCol: string, srcFilters: Record<string, unknown>): Promise<unknown[]> => {
          const srcTableId = tableByName.get(srcTableName);
          if (!srcTableId) return [];
          const safeJoinCol = String(srcJoinCol).replace(/[^a-zA-Z0-9_.]/g, '');
          if (!safeJoinCol) return [];
          let sql = `SELECT json_extract(data, '$.${safeJoinCol}') as v FROM sense_records WHERE table_id = ?`;
          const params: unknown[] = [srcTableId];
          for (const [k, v] of Object.entries(srcFilters)) {
            if (v === undefined || v === null || String(v) === '') continue;
            const safeK = String(k).replace(/[^a-zA-Z0-9_.]/g, '');
            sql += ` AND json_extract(data, '$.${safeK}') = ?`;
            params.push(v);
          }
          sql += ` AND json_extract(data, '$.${safeJoinCol}') IS NOT NULL LIMIT 500`;
          const res = await query(sql, params);
          const vals = (res.rows as any[])
            .map((r: any) => r.v)
            .filter((v: unknown) => v !== undefined && v !== null && String(v) !== '');
          return Array.from(new Set(vals.map((x) => String(x))));
        };

        for (const [srcTableName, srcFilters] of Object.entries(parsed)) {
          if (!srcFilters || typeof srcFilters !== 'object' || srcTableName === tableName) continue;
          for (const rel of relRes.rows as any[]) {
            // src -> target
            if (rel.from_table_name === srcTableName && rel.to_table_name === tableName) {
              const vals = await getDistinctValues(srcTableName, rel.from_column_name as string, srcFilters);
              if (vals.length) {
                const key = rel.to_column_name as string;
                inferredIn[key] = Array.from(new Set([...(inferredIn[key] ?? []), ...vals])).slice(0, 500);
              }
            }
            // target <- src (reverse relationship direction)
            if (rel.to_table_name === srcTableName && rel.from_table_name === tableName) {
              const vals = await getDistinctValues(srcTableName, rel.to_column_name as string, srcFilters);
              if (vals.length) {
                const key = rel.from_column_name as string;
                inferredIn[key] = Array.from(new Set([...(inferredIn[key] ?? []), ...vals])).slice(0, 500);
              }
            }
          }
        }

        if (Object.keys(inferredIn).length > 0) cfg.filter_in = inferredIn;
        comp.config = JSON.stringify(cfg);
      }
    } catch {
      // Ignore invalid filters payload
    }
  }

  // For table components, allow limit/offset to be overridden via query params (pagination)
  if (comp.component_type === 'table') {
    const qLimit  = c.req.query('limit');
    const qOffset = c.req.query('offset');
    if (qLimit !== undefined || qOffset !== undefined) {
      let cfg: Record<string, unknown>;
      try { cfg = JSON.parse(comp.config || '{}'); } catch { cfg = {}; }
      if (qLimit  !== undefined) cfg.limit  = Math.min(Math.max(parseInt(qLimit,  10) || 10, 1), 100);
      if (qOffset !== undefined) cfg.offset = Math.max(parseInt(qOffset, 10) || 0, 0);
      const paginatedComp = { ...comp, config: JSON.stringify(cfg) };
      const data = await resolveComponentData(paginatedComp, projectId);
      return c.json({ data });
    }
  }

  const data = await resolveComponentData(comp, projectId);
  return c.json({ data });
});

// Suggested dashboard filters for UI (top filter bar)
sense.get('/sense/projects/:id/dashboards/:dashId/filters', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  // Ensure dashboards table supports persisted filters_json
  try {
    const info = await query(`PRAGMA table_info(sense_dashboards)`, []);
    const has = (info.rows as any[]).some((r: any) => r.name === 'filters_json');
    if (!has) {
      await query(`ALTER TABLE sense_dashboards ADD COLUMN filters_json TEXT`, []);
    }
  } catch {
    // ignore
  }

  // If dashboard has persisted filters, return them (and hydrate options)
  const isIdLike = (name: string, label?: string) => {
    const n = `${name} ${label || ''}`.toLowerCase().trim();
    return (
      n === 'id' ||
      /\bid\b/.test(n) ||
      /(^|[_\s-])id$/.test(n) ||
      /(_id|id_|identifier|uuid|guid|pk|primary[_\s-]?key|foreign[_\s-]?key)/.test(n)
    );
  };

  // If dashboard has persisted filters, return them (and hydrate options)
  const dashRow = await query(`SELECT filters_json FROM sense_dashboards WHERE id = ? AND project_id = ? LIMIT 1`, [dashId, projectId]);
  const persisted = (dashRow.rows as any[])[0]?.filters_json as string | null | undefined;
  if (persisted) {
    try {
      const list = JSON.parse(persisted) as Array<{ table_name: string; column: string; label?: string }>;
      const hydrated: Array<{ table_name: string; column: string; label: string; options: Array<{ value: string; label: string }> }> = [];
      for (const f of list.slice(0, 12)) {
        if (!f?.table_name || !f?.column) continue;
        if (isIdLike(f.column, f.label)) continue;
        const tableRes = await query(`SELECT id FROM sense_tables WHERE project_id = ? AND name = ? LIMIT 1`, [projectId, f.table_name]);
        const tableId = (tableRes.rows as any[])[0]?.id as string | undefined;
        if (!tableId) continue;
        const colSafe = String(f.column).replace(/[^a-zA-Z0-9_.]/g, '');
        if (!colSafe) continue;
        const distinctRes = await query(
          `SELECT json_extract(data, '$.${colSafe}') as v, COUNT(*) as n
           FROM sense_records
           WHERE table_id = ? AND json_extract(data, '$.${colSafe}') IS NOT NULL
           GROUP BY json_extract(data, '$.${colSafe}')
           ORDER BY n DESC
           LIMIT 21`,
          [tableId]
        );
        const vals = (distinctRes.rows as any[])
          .map((r: any) => r.v)
          .filter((v: unknown) => v !== null && v !== undefined && String(v).trim() !== '');
        if (vals.length < 2) continue;
        hydrated.push({
          table_name: f.table_name,
          column: f.column,
          label: f.label || f.column,
          options: vals.slice(0, 20).map((v: unknown) => ({ value: String(v), label: String(v) })),
        });
      }
      return c.json({ filters: hydrated, persisted: true });
    } catch {
      // fall through to suggestions
    }
  }

  const compsRes = await query(
    `SELECT config FROM sense_dashboard_components WHERE dashboard_id = ?`,
    [dashId]
  );
  const tableNames = new Set<string>();
  for (const row of compsRes.rows as any[]) {
    try {
      const cfg = JSON.parse(row.config || '{}') as Record<string, unknown>;
      const t = cfg.table_name as string | undefined;
      if (t) tableNames.add(t);
    } catch {}
  }
  if (!tableNames.size) return c.json({ filters: [] });

  const out: Array<{ table_name: string; column: string; label: string; options: Array<{ value: string; label: string }> }> = [];

  for (const tableName of Array.from(tableNames).slice(0, 3)) {
    const tableRes = await query(
      `SELECT id FROM sense_tables WHERE project_id = ? AND name = ? LIMIT 1`,
      [projectId, tableName]
    );
    const tableId = (tableRes.rows as any[])[0]?.id as string | undefined;
    if (!tableId) continue;

    const colsRes = await query(
      `SELECT name, display_name, data_type
       FROM sense_columns
       WHERE table_id = ?
         AND (LOWER(COALESCE(data_type, '')) LIKE '%text%'
           OR LOWER(COALESCE(data_type, '')) LIKE '%char%'
           OR LOWER(COALESCE(data_type, '')) LIKE '%string%')
       LIMIT 20`,
      [tableId]
    );

    for (const col of colsRes.rows as any[]) {
      if (isIdLike(String(col.name || ''), String(col.display_name || ''))) continue;
      const colName = String(col.name || '').replace(/[^a-zA-Z0-9_.]/g, '');
      if (!colName) continue;
      const distinctRes = await query(
        `SELECT json_extract(data, '$.${colName}') as v, COUNT(*) as n
         FROM sense_records
         WHERE table_id = ? AND json_extract(data, '$.${colName}') IS NOT NULL
         GROUP BY json_extract(data, '$.${colName}')
         ORDER BY n DESC
         LIMIT 21`,
        [tableId]
      );
      const vals = (distinctRes.rows as any[]).map((r: any) => r.v).filter((v: unknown) => v !== null && v !== undefined && String(v).trim() !== '');
      if (vals.length < 2 || vals.length > 20) continue;
      out.push({
        table_name: tableName,
        column: col.name,
        label: col.display_name || col.name,
        options: vals.slice(0, 20).map((v: unknown) => ({ value: String(v), label: String(v) })),
      });
      if (out.length >= 6) break;
    }
    if (out.length >= 6) break;
  }

  return c.json({ filters: out });
});

// Save dashboard filter definitions (persisted per dashboard)
sense.patch('/sense/projects/:id/dashboards/:dashId/filters', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  // Ensure dashboards table supports persisted filters_json
  try {
    const info = await query(`PRAGMA table_info(sense_dashboards)`, []);
    const has = (info.rows as any[]).some((r: any) => r.name === 'filters_json');
    if (!has) await query(`ALTER TABLE sense_dashboards ADD COLUMN filters_json TEXT`, []);
  } catch {}

  const body = await c.req.json().catch(() => ({}));
  const filters = (body.filters ?? []) as Array<{ table_name: string; column: string; label?: string }>;
  const cleaned = (Array.isArray(filters) ? filters : [])
    .filter((f) => f && typeof f.table_name === 'string' && typeof f.column === 'string')
    .slice(0, 12)
    .map((f) => ({ table_name: f.table_name, column: f.column, label: f.label || f.column }));

  await query(`UPDATE sense_dashboards SET filters_json = ? WHERE id = ? AND project_id = ?`, [JSON.stringify(cleaned), dashId, projectId]);
  return c.json({ ok: true, filters: cleaned });
});

// Fetch options for a specific filter column (used when adding new filters)
sense.get('/sense/projects/:id/dashboards/:dashId/filter-columns', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const tableName = c.req.query('table_name') || '';
  if (!tableName) return c.json({ error: 'table_name is required' }, 400);
  const tableRes = await query(`SELECT id FROM sense_tables WHERE project_id = ? AND name = ? LIMIT 1`, [projectId, tableName]);
  const tableId = (tableRes.rows as any[])[0]?.id as string | undefined;
  if (!tableId) return c.json({ error: 'Table not found' }, 404);

  const isIdLike = (name: string, label?: string) => {
    const n = `${name} ${label || ''}`.toLowerCase().trim();
    return (
      n === 'id' ||
      /\bid\b/.test(n) ||
      /(^|[_\s-])id$/.test(n) ||
      /(_id|id_|identifier|uuid|guid|pk|primary[_\s-]?key|foreign[_\s-]?key)/.test(n)
    );
  };

  const colsRes = await query(
    `SELECT name, COALESCE(display_name, name) as label, data_type
     FROM sense_columns
     WHERE table_id = ?
       AND (LOWER(COALESCE(data_type, '')) LIKE '%text%'
         OR LOWER(COALESCE(data_type, '')) LIKE '%char%'
         OR LOWER(COALESCE(data_type, '')) LIKE '%string%'
         OR LOWER(COALESCE(data_type, '')) LIKE '%date%')
     LIMIT 50`,
    [tableId]
  );
  return c.json({
    columns: (colsRes.rows as any[])
      .filter((r: any) => !isIdLike(String(r.name || ''), String(r.label || '')))
      .map((r: any) => ({
      name: r.name as string,
      label: r.label as string,
      data_type: r.data_type as string,
      })),
  });
});

// Fetch options for a specific filter column (used when adding new filters)
sense.get('/sense/projects/:id/dashboards/:dashId/filter-options', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const tableName = c.req.query('table_name') || '';
  const column = c.req.query('column') || '';
  if (!tableName || !column) return c.json({ error: 'table_name and column are required' }, 400);
  const colLower = String(column).toLowerCase();
  if (
    colLower === 'id' ||
    /(^|[_\s-])id$/.test(colLower) ||
    /(_id|id_|identifier|uuid|guid|pk|primary[_\s-]?key|foreign[_\s-]?key)/.test(colLower)
  ) {
    return c.json({ error: 'ID-like columns are not allowed as dashboard filters' }, 400);
  }

  const tableRes = await query(`SELECT id FROM sense_tables WHERE project_id = ? AND name = ? LIMIT 1`, [projectId, tableName]);
  const tableId = (tableRes.rows as any[])[0]?.id as string | undefined;
  if (!tableId) return c.json({ error: 'Table not found' }, 404);

  const colSafe = String(column).replace(/[^a-zA-Z0-9_.]/g, '');
  if (!colSafe) return c.json({ error: 'Invalid column' }, 400);

  const distinctRes = await query(
    `SELECT json_extract(data, '$.${colSafe}') as v, COUNT(*) as n
     FROM sense_records
     WHERE table_id = ? AND json_extract(data, '$.${colSafe}') IS NOT NULL
     GROUP BY json_extract(data, '$.${colSafe}')
     ORDER BY n DESC
     LIMIT 51`,
    [tableId]
  );
  const vals = (distinctRes.rows as any[])
    .map((r: any) => r.v)
    .filter((v: unknown) => v !== null && v !== undefined && String(v).trim() !== '');
  return c.json({ options: vals.slice(0, 50).map((v: unknown) => ({ value: String(v), label: String(v) })) });
});

// Get all component data for a dashboard (batch)
sense.get('/sense/projects/:id/dashboards/:dashId/data', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const comps = await query(
    `SELECT * FROM sense_dashboard_components WHERE dashboard_id = ? ORDER BY position_y, position_x`,
    [dashId]
  );

  const resolved = await Promise.all(
    (comps.rows as any[]).map(async (comp: any) => {
      let data = null;
      try { data = await resolveComponentData(comp, projectId); } catch { /* skip */ }
      return { ...comp, data };
    })
  );

  return c.json({ components: resolved });
});

// ---------------------------------------------------------------------------
// Phase 6: AI Chat
// ---------------------------------------------------------------------------

function isSafeQuery(sql: string): boolean {
  const normalized = sql.trim().toUpperCase();
  if (!normalized.startsWith('SELECT')) return false;
  const forbidden = ['DROP', 'DELETE', 'UPDATE', 'INSERT', 'CREATE', 'ALTER', 'TRUNCATE', 'REPLACE', 'ATTACH', 'DETACH', 'PRAGMA', 'EXEC', 'EXECUTE'];
  if (forbidden.some((kw) => normalized.includes(kw))) return false;
  if (!normalized.includes('SENSE_RECORDS')) return false;
  if (sql.length > 2000) return false;
  // Block multiple statements (semicolons) and SQL comments
  if (sql.includes(';') || sql.includes('--') || sql.includes('/*')) return false;
  return true;
}

sense.post('/sense/projects/:id/chat', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');

  const proj = await query(`SELECT * FROM sense_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const project = (proj.rows as any[])[0];

  const { question, history } = await c.req.json() as {
    question: string;
    history?: { role: string; content: string }[];
  };
  if (!question?.trim()) return c.json({ error: 'question is required' }, 400);

  // Fast deterministic aggregate path for exact numeric answers.
  try {
    const exact = await tryAnswerSenseAggregate(id, question.trim());
    if (exact.answered) {
      return c.json({
        answer: exact.answer,
        evidence: [{ source: 'deterministic_sql' }],
        queryType: 'aggregate',
        sqlResult: exact.sqlResult ?? null,
      });
    }
  } catch {
    // Fallback to AI path below.
  }

  // 1. Semantic search in Qdrant (best effort)
  let qdrantResults: unknown[] = [];
  try {
    const { getEmbeddings } = await import('../services/ai');
    const { getDefaultOrFirstVectorConfig } = await import('../services/vector-config');
    const vectorConfig = await getDefaultOrFirstVectorConfig(user.id);
    if (vectorConfig) {
      const collectionName = senseCollectionName(id);
      const embeddings = await getEmbeddings([question]);
      if (embeddings[0]) {
        const qdrantBase = (vectorConfig as any).qdrant_url || (vectorConfig as any).base_url || '';
        const apiKey = (vectorConfig as any).api_key || null;
        const searchUrl = `${qdrantBase.replace(/\/$/, '')}/collections/${collectionName}/points/search`;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (apiKey) headers['api-key'] = apiKey;
        const res = await fetch(searchUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({ vector: embeddings[0], limit: 10, with_payload: true }),
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const data = await res.json() as { result?: Array<{ payload?: unknown }> };
          qdrantResults = (data.result ?? []).map((r: any) => r.payload);
        }
      }
    }
  } catch {
    // Qdrant not available or not indexed — continue without
  }

  // 2. Load schema context
  const tablesRes = await query(
    `SELECT st.id, st.name, st.display_name, st.description, st.record_count,
            json_group_array(json_object(
              'name', sc.name, 'display_name', sc.display_name,
              'data_type', sc.data_type, 'description', sc.description
            )) as columns_json
     FROM sense_tables st
     LEFT JOIN sense_columns sc ON sc.table_id = st.id
     WHERE st.project_id = ?
     GROUP BY st.id`,
    [id]
  );

  const schemaContext = (tablesRes.rows as any[]).map((t: any) => {
    let allCols: any[] = [];
    try { allCols = JSON.parse(t.columns_json || '[]').filter((c: any) => c?.name); } catch { allCols = []; }
    // Limit columns per table to avoid exceeding LLM context — prioritize PK, FK, and key columns
    const cols = allCols.length > 20 ? allCols.slice(0, 20) : allCols;
    return {
      id: t.id,
      name: t.name,
      display_name: t.display_name ?? t.name,
      description: t.description ?? '',
      row_count: t.record_count ?? 0,
      columns: cols.map((c: any) => ({ name: c.name, data_type: c.data_type })),
    };
  });

  const relRes = await query(
    `SELECT st1.name as from_table, sc1.name as from_col,
            st2.name as to_table, sc2.name as to_col
     FROM sense_relationships sr
     JOIN sense_tables st1 ON st1.id = sr.from_table_id
     JOIN sense_columns sc1 ON sc1.id = sr.from_column_id
     JOIN sense_tables st2 ON st2.id = sr.to_table_id
     JOIN sense_columns sc2 ON sc2.id = sr.to_column_id
     WHERE sr.project_id = ?`,
    [id]
  );

  // 3. Call Python AI
  let aiData: any = { answer: '', evidence: [], query_type: 'explore', needs_sql: false };
  try {
    const aiRes = await fetch(`${AI_SERVICE_URL}/sense/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: id,
        project_name: project.name,
        question,
        schema_context: schemaContext,
        qdrant_results: qdrantResults,
        relationships: relRes.rows,
        conversation_history: history ?? [],
      }),
      signal: AbortSignal.timeout(30_000),
    });
    aiData = await aiRes.json();
  } catch (e) {
    aiData = {
      answer: 'I could not connect to the AI service. Please try again.',
      evidence: [], query_type: 'explore', needs_sql: false,
    };
  }

  // 4. Execute safe aggregate SQL if requested
  let sqlResult: unknown = null;
  if (aiData.needs_sql && aiData.suggested_sql && isSafeQuery(aiData.suggested_sql)) {
    try {
      const result = await query(aiData.suggested_sql, []);
      sqlResult = result.rows;
    } catch (e) {
      console.warn('[sense-chat] SQL execution failed:', e);
    }
  }

  // 5. Refine answer with SQL results
  let finalAnswer = aiData.answer;
  if (sqlResult) {
    try {
      const refinedRes = await fetch(`${AI_SERVICE_URL}/sense/chat/refine`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, original_answer: aiData.answer, sql_result: sqlResult }),
        signal: AbortSignal.timeout(20_000),
      });
      const refined = await refinedRes.json() as { answer?: string };
      finalAnswer = refined.answer ?? aiData.answer;
    } catch { /* use original answer */ }
  }

  return c.json({
    answer: finalAnswer,
    evidence: aiData.evidence ?? [],
    queryType: aiData.query_type,
    sqlResult,
  });
});

// Suggested questions
sense.get('/sense/projects/:id/chat/suggestions', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const proj = await query(`SELECT name FROM sense_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const tables = await query(
    `SELECT st.name, st.display_name, st.description,
            json_group_array(sc.name) as column_names
     FROM sense_tables st
     LEFT JOIN sense_columns sc ON sc.table_id = st.id
     WHERE st.project_id = ? GROUP BY st.id LIMIT 5`,
    [id]
  );
  if (!(tables.rows as any[]).length) return c.json({ questions: [] });
  const relationships = await query(
    `SELECT from_table_name, from_column_name, to_table_name, to_column_name
     FROM sense_relationships
     WHERE project_id = ?
     ORDER BY created_at DESC
     LIMIT 12`,
    [id]
  );

  try {
    const res = await fetch(`${AI_SERVICE_URL}/sense/suggested-questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schema: (tables.rows as any[]).map((t: any) => ({
          ...t,
          column_names: (() => { try { return JSON.parse(t.column_names || '[]'); } catch { return []; } })(),
        })),
        relationships: (relationships.rows as any[]).map((r: any) => ({
          from_table_name: r.from_table_name,
          from_column_name: r.from_column_name,
          to_table_name: r.to_table_name,
          to_column_name: r.to_column_name,
        })),
        project_name: (proj.rows as any[])[0]?.name ?? 'your data',
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = await res.json() as { questions?: string[] };
    return c.json({ questions: data.questions ?? [] });
  } catch {
    return c.json({ questions: [] });
  }
});

// ---------------------------------------------------------------------------
// Agent Settings (Orbit integration — same pattern as Pulse)
// ---------------------------------------------------------------------------

// List available Orbit agents for the current user
sense.get('/sense/orbit-agents', async (c) => {
  const user = c.get('user');
  const result = await query(
    `SELECT id, name, description, status FROM orbit_agents WHERE user_id = ? AND status = 'active' ORDER BY created_at DESC`,
    [user.id]
  );
  return c.json({ agents: result.rows });
});

// Get agent settings for a Sense project
sense.get('/sense/projects/:id/agent-settings', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const proj = await query(`SELECT config FROM sense_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const cfg = (() => { try { return JSON.parse((proj.rows as any[])[0].config || '{}'); } catch { return {}; } })();
  return c.json({
    orbit_agent_id: cfg.orbit_agent_id ?? null,
    ask_button_label: cfg.ask_button_label ?? 'Ask AI',
    ask_button_enabled: cfg.ask_button_enabled !== false,
    orbit_api_key: cfg.orbit_api_key ?? null,
    orbit_api_key_id: cfg.orbit_api_key_id ?? null,
  });
});

// Update agent settings
sense.patch('/sense/projects/:id/agent-settings', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const proj = await query(`SELECT config FROM sense_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const body = await c.req.json().catch(() => ({}));
  const oldCfg = (() => { try { return JSON.parse((proj.rows as any[])[0].config || '{}'); } catch { return {}; } })();
  const newCfg = {
    ...oldCfg,
    ...(body.orbit_agent_id !== undefined && { orbit_agent_id: body.orbit_agent_id }),
    ...(body.ask_button_label !== undefined && { ask_button_label: body.ask_button_label }),
    ...(body.ask_button_enabled !== undefined && { ask_button_enabled: body.ask_button_enabled }),
    ...(body.orbit_api_key !== undefined && { orbit_api_key: body.orbit_api_key }),
    ...(body.orbit_api_key_id !== undefined && { orbit_api_key_id: body.orbit_api_key_id }),
  };
  await query(`UPDATE sense_projects SET config = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`, [JSON.stringify(newCfg), id, user.id]);
  return c.json({ success: true });
});

// Generate / rotate Orbit API key for Sense project
sense.post('/sense/projects/:id/generate-agent-key', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const projRes = await query(`SELECT * FROM sense_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  const proj = (projRes.rows as any[])[0];
  if (!proj) return c.json({ error: 'Not found' }, 404);
  const cfg = typeof proj.config === 'string' ? JSON.parse(proj.config || '{}') : (proj.config ?? {});
  const agentId = cfg.orbit_agent_id;
  if (!agentId) return c.json({ error: 'No Orbit agent configured. Enable the Ask button first.' }, 400);

  // Verify agent belongs to user
  const agentCheck = await query(`SELECT id FROM orbit_agents WHERE id = ? AND user_id = ?`, [agentId, user.id]);
  if (!(agentCheck.rows as any[]).length) return c.json({ error: 'Agent not found' }, 404);

  // Delete old key if exists
  if (cfg.orbit_api_key_id) {
    await query(`DELETE FROM orbit_agent_api_keys WHERE id = ?`, [cfg.orbit_api_key_id]).catch(() => {});
  }

  // Generate new key
  const { randomUUID, createHash } = await import('crypto');
  const rawKey = `orbit_${randomUUID().replace(/-/g, '')}${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const keyHash = createHash('sha256').update(rawKey).digest('hex');
  const keyId = randomUUID();
  await query(
    `INSERT INTO orbit_agent_api_keys (id, agent_id, key_hash, name) VALUES (?, ?, ?, ?)`,
    [keyId, agentId, keyHash, `Sense:${id}`]
  );

  // Store key + id in project config
  const newCfg = { ...cfg, orbit_api_key: rawKey, orbit_api_key_id: keyId };
  await query(
    `UPDATE sense_projects SET config = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`,
    [JSON.stringify(newCfg), id, user.id]
  );

  return c.json({ api_key: rawKey, key_id: keyId });
});

// One-click enable: index data → create Orbit data source → create agent → generate API key
sense.post('/sense/projects/:id/enable-ask-agent', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const proj = await query(`SELECT * FROM sense_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const project = (proj.rows as any[])[0];
  const projectName = project.name || 'Sense Project';
  const cfg = (() => { try { return JSON.parse(project.config || '{}'); } catch { return {}; } })();

  // Step 1: Index records to Qdrant (fire and forget — they may already be indexed)
  const { indexProjectRecords, senseCollectionName } = await import('../services/sense/vector-indexer');
  let indexed = 0;
  try {
    const result = await indexProjectRecords(id);
    indexed = result.indexed;
  } catch { /* non-fatal */ }

  const collectionName = senseCollectionName(id);

  // Step 2: Upsert Orbit Data Source
  const sourceId = `sense_src_${id}`;
  const sourceName = `${projectName} (Sense)`;
  const totalRes = await query(`SELECT COUNT(*) as cnt FROM sense_records WHERE project_id = ?`, [id]);
  const docCount = (totalRes.rows as any[])[0]?.cnt ?? 0;

  const existingSource = await query(`SELECT id FROM orbit_data_sources WHERE id = ?`, [sourceId]);
  if ((existingSource.rows as any[]).length) {
    await query(
      `UPDATE orbit_data_sources SET document_count = ?, status = 'indexed', last_synced_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`,
      [docCount, sourceId]
    );
  } else {
    await query(
      `INSERT INTO orbit_data_sources (id, user_id, name, source_type, config, status, document_count, collection_name, last_synced_at)
       VALUES (?, ?, ?, 'sense', '{}', 'indexed', ?, ?, datetime('now'))`,
      [sourceId, user.id, sourceName, docCount, collectionName]
    );
  }

  // Step 3: Create or update Orbit Agent
  let agentId = cfg.orbit_agent_id as string | undefined;
  if (agentId) {
    const check = await query(`SELECT id FROM orbit_agents WHERE id = ? AND user_id = ?`, [agentId, user.id]);
    if (!(check.rows as any[]).length) agentId = undefined;
  }

  if (!agentId) {
    const { randomUUID } = await import('crypto');
    agentId = randomUUID();
    const instructions = `You are an AI data assistant for the "${projectName}" Sense project.
You have access to all synced data including tables, records, relationships, and analytics.
Answer questions about the data clearly and concisely.
When asked about counts or aggregates, provide exact numbers.
When asked about specific records, cite the table and column names.
If unsure, say so — do not hallucinate data.`;

    await query(
      `INSERT INTO orbit_agents (id, user_id, name, description, instructions, status, tools, source_ids)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
      [agentId, user.id, `${projectName} Agent`, `AI assistant for ${projectName} data`, instructions,
       JSON.stringify(['search']), JSON.stringify([sourceId])]
    );
  } else {
    // Ensure sense source is in the agent's source_ids
    const agentRow = await query(`SELECT source_ids FROM orbit_agents WHERE id = ?`, [agentId]);
    const existingIds: string[] = (() => { try { return JSON.parse((agentRow.rows as any[])[0]?.source_ids || '[]'); } catch { return []; } })();
    if (!existingIds.includes(sourceId)) {
      existingIds.push(sourceId);
      await query(`UPDATE orbit_agents SET source_ids = ?, updated_at = datetime('now') WHERE id = ?`, [JSON.stringify(existingIds), agentId]);
    }
  }

  // Step 4: Generate API Key
  const { randomUUID, createHash } = await import('crypto');
  if (cfg.orbit_api_key_id) {
    await query(`DELETE FROM orbit_agent_api_keys WHERE id = ?`, [cfg.orbit_api_key_id]).catch(() => {});
  }
  const rawKey = `orbit_${randomUUID().replace(/-/g, '')}${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const keyHash = createHash('sha256').update(rawKey).digest('hex');
  const keyId = randomUUID();
  await query(
    `INSERT INTO orbit_agent_api_keys (id, agent_id, key_hash, name) VALUES (?, ?, ?, ?)`,
    [keyId, agentId, keyHash, `Sense:${id}`]
  );

  // Step 5: Save config
  const newCfg = {
    ...cfg,
    ask_button_enabled: true,
    orbit_agent_id: agentId,
    ask_button_label: (cfg.ask_button_label as string) || 'Ask AI',
    orbit_api_key: rawKey,
    orbit_api_key_id: keyId,
  };
  await query(`UPDATE sense_projects SET config = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`, [JSON.stringify(newCfg), id, user.id]);

  const agentRow = await query(`SELECT name FROM orbit_agents WHERE id = ?`, [agentId]);
  const agentName = (agentRow.rows as any[])[0]?.name ?? `${projectName} Agent`;

  return c.json({
    success: true,
    indexed,
    agent_id: agentId,
    agent_name: agentName,
    source_id: sourceId,
    api_key: rawKey,
    key_id: keyId,
    ask_button_label: newCfg.ask_button_label,
  });
});

// Get index status for agent settings UI
sense.get('/sense/projects/:id/agent-index-status', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const { getIndexStatus } = await import('../services/sense/vector-indexer');
  const status = await getIndexStatus(id);
  return c.json(status);
});

// ---------------------------------------------------------------------------
// Phase 7: Relationship Intelligence
// ---------------------------------------------------------------------------

// Record related records
sense.get('/sense/projects/:id/records/:recordId/related', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const recordId = c.req.param('recordId');

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const base = await query(
    `SELECT data, table_id FROM sense_records WHERE id = ? AND project_id = ?`,
    [recordId, projectId]
  );
  if (!(base.rows as any[]).length) return c.json({ error: 'Record not found' }, 404);

  const baseData = (() => { try { return JSON.parse((base.rows as any[])[0].data); } catch { return {}; } })();
  const tableId = (base.rows as any[])[0].table_id;

  const outgoing = await query(
    `SELECT sr.*, sc.name as from_col, st.name as to_table_name, st.id as to_table_id, sc2.name as to_col
     FROM sense_relationships sr
     JOIN sense_columns sc ON sc.id = sr.from_column_id
     JOIN sense_tables st ON st.id = sr.to_table_id
     JOIN sense_columns sc2 ON sc2.id = sr.to_column_id
     WHERE sr.from_table_id = ? AND sr.project_id = ?`,
    [tableId, projectId]
  );

  const incoming = await query(
    `SELECT sr.*, sc.name as to_col, st.name as from_table_name, st.id as from_table_id, sc2.name as from_col
     FROM sense_relationships sr
     JOIN sense_columns sc ON sc.id = sr.to_column_id
     JOIN sense_tables st ON st.id = sr.from_table_id
     JOIN sense_columns sc2 ON sc2.id = sr.from_column_id
     WHERE sr.to_table_id = ? AND sr.project_id = ?`,
    [tableId, projectId]
  );

  const related: Record<string, unknown[]> = {};

  for (const rel of outgoing.rows as any[]) {
    const fkValue = baseData[rel.from_col];
    if (!fkValue) continue;
    const relRecords = await query(
      `SELECT data FROM sense_records WHERE table_id = ? AND json_extract(data, '$.${rel.to_col}') = ? LIMIT 5`,
      [rel.to_table_id, String(fkValue)]
    );
    related[rel.to_table_name] = (relRecords.rows as any[]).map((r: any) => {
      try { return JSON.parse(r.data); } catch { return {}; }
    });
  }

  const pkCol = await (async () => {
    const pk = await query(`SELECT name FROM sense_columns WHERE table_id = ? AND is_primary_key = 1 LIMIT 1`, [tableId]);
    return (pk.rows as any[])[0]?.name ?? null;
  })();

  if (pkCol) {
    const pkValue = baseData[pkCol];
    if (pkValue) {
      for (const rel of incoming.rows as any[]) {
        const relRecords = await query(
          `SELECT data FROM sense_records WHERE table_id = ? AND json_extract(data, '$.${rel.from_col}') = ? LIMIT 10`,
          [rel.from_table_id, String(pkValue)]
        );
        related[rel.from_table_name] = (relRecords.rows as any[]).map((r: any) => {
          try { return JSON.parse(r.data); } catch { return {}; }
        });
      }
    }
  }

  return c.json({ record: baseData, related });
});

// ER diagram data
sense.get('/sense/projects/:id/er-diagram', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const tables = await query(
    `SELECT st.id, st.name, st.display_name, st.record_count,
            json_group_array(json_object(
              'name', sc.name, 'data_type', sc.data_type,
              'is_primary_key', sc.is_primary_key, 'is_foreign_key', sc.is_foreign_key
            )) as columns_json
     FROM sense_tables st
     LEFT JOIN sense_columns sc ON sc.table_id = st.id
     WHERE st.project_id = ?
     GROUP BY st.id`,
    [projectId]
  );

  const rels = await query(
    `SELECT sr.id, sr.from_table_id, sr.to_table_id, sr.confidence, sr.source,
            sc1.name as from_column_name, sc2.name as to_column_name
     FROM sense_relationships sr
     JOIN sense_columns sc1 ON sc1.id = sr.from_column_id
     JOIN sense_columns sc2 ON sc2.id = sr.to_column_id
     WHERE sr.project_id = ?`,
    [projectId]
  );

  const nodes = (tables.rows as any[]).map((t: any) => ({
    id: t.id,
    name: t.name,
    displayName: t.display_name ?? t.name,
    recordCount: t.record_count ?? 0,
    columns: (() => { try { return JSON.parse(t.columns_json || '[]').filter((c: any) => c?.name); } catch { return []; } })(),
  }));

  const edges = (rels.rows as any[]).map((r: any) => ({
    id: r.id,
    fromTableId: r.from_table_id,
    fromColumnName: r.from_column_name,
    toTableId: r.to_table_id,
    toColumnName: r.to_column_name,
    confidence: r.confidence,
    source: r.source,
  }));

  return c.json({ nodes, edges });
});

// Data quality score
sense.get('/sense/projects/:id/tables/:tableId/quality', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const tableId = c.req.param('tableId');

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const cols = await query(`SELECT name FROM sense_columns WHERE table_id = ?`, [tableId]);
  const totalRes = await query(`SELECT COUNT(*) as n FROM sense_records WHERE table_id = ?`, [tableId]);
  const n = (totalRes.rows as any[])[0]?.n ?? 0;

  const colScores: Record<string, number> = {};
  for (const col of cols.rows as any[]) {
    if (!n) { colScores[col.name] = 1; continue; }
    const nullCount = await query(
      `SELECT COUNT(*) as n FROM sense_records
       WHERE table_id = ? AND (json_extract(data, '$.${col.name}') IS NULL OR json_extract(data, '$.${col.name}') = '')`,
      [tableId]
    );
    colScores[col.name] = 1 - ((nullCount.rows as any[])[0]?.n ?? 0) / n;
  }

  const scores = Object.values(colScores);
  const completeness = scores.length
    ? scores.reduce((a, b) => a + b, 0) / scores.length
    : 1;

  const columns = Object.entries(colScores).map(([name, score]) => ({
    name,
    completeness: Math.round(score * 100),
    score,
  }));

  // Persist computed quality back to sense_columns so schema tab shows live values
  for (const [colName, score] of Object.entries(colScores)) {
    await query(
      `UPDATE sense_columns SET completeness_pct = ? WHERE table_id = ? AND name = ?`,
      [Math.round(score * 100), tableId, colName]
    ).catch(() => {});
  }

  return c.json({
    totalRecords: n,
    completeness: Math.round(completeness * 100),
    columnScores: colScores,
    columns,
    score: Math.round(completeness * 100),
  });
});

// Cross-table search
sense.get('/sense/projects/:id/search', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const q = c.req.query('q') ?? '';
  const tableNames = c.req.query('tables')?.split(',').filter(Boolean);

  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  if (!q) return c.json({ results: [] });

  const tableFilter = tableNames?.length
    ? `AND name IN (${tableNames.map(() => '?').join(',')})`
    : '';
  const tablesRes = await query(
    `SELECT id, name FROM sense_tables WHERE project_id = ? ${tableFilter}`,
    tableNames?.length ? [projectId, ...tableNames] : [projectId]
  );

  const results: { tableName: string; records: unknown[] }[] = [];
  for (const table of tablesRes.rows as any[]) {
    const matches = await query(
      `SELECT id, data FROM sense_records WHERE table_id = ? AND data LIKE ? LIMIT 5`,
      [table.id, `%${q}%`]
    );
    if ((matches.rows as any[]).length > 0) {
      results.push({
        tableName: table.name,
        records: (matches.rows as any[]).map((r: any) => {
          let d: any = {};
          try { d = JSON.parse(r.data); } catch {}
          d['_record_id'] = r.id;
          return d;
        }),
      });
    }
  }

  return c.json({ results, query: q });
});

// ---------------------------------------------------------------------------
// Phase 8: Enterprise Features
// ---------------------------------------------------------------------------

// Audit log
sense.get('/sense/projects/:id/audit', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [id, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const limit = Math.min(100, parseInt(c.req.query('limit') || '50', 10));
  const log = await query(
    `SELECT * FROM sense_audit_log WHERE project_id = ? ORDER BY created_at DESC LIMIT ?`,
    [id, limit]
  );
  return c.json({ log: log.rows });
});

// Dashboard share link
sense.post('/sense/projects/:id/dashboards/:dashId/share', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const token = randomUUID().replace(/-/g, '');
  await query(
    `UPDATE sense_dashboards SET share_token = ?, share_enabled = 1 WHERE id = ? AND project_id = ?`,
    [token, dashId, projectId]
  );
  const BASE_URL = process.env.APP_URL || 'http://localhost:3001';
  await writeSenseAudit({ projectId, userId: user.id, action: 'share.created', entityType: 'dashboard', entityId: dashId });
  return c.json({ token, shareUrl: `${BASE_URL}/sense/share/${token}` });
});

sense.delete('/sense/projects/:id/dashboards/:dashId/share', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');
  const proj = await query(`SELECT id FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  await query(
    `UPDATE sense_dashboards SET share_enabled = 0, share_token = NULL WHERE id = ? AND project_id = ?`,
    [dashId, projectId]
  );
  await writeSenseAudit({ projectId, userId: user.id, action: 'share.revoked', entityType: 'dashboard', entityId: dashId });
  return c.json({ revoked: true });
});

// Public shared dashboard (no auth required — must bypass authMiddleware)
// Note: This route is intentionally after authMiddleware block; we'll create a separate public route below

// PDF export
sense.post('/sense/projects/:id/dashboards/:dashId/export/pdf', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const dashId = c.req.param('dashId');

  const proj = await query(`SELECT name FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);

  const dashRow = await query(`SELECT * FROM sense_dashboards WHERE id = ? AND project_id = ?`, [dashId, projectId]);
  const dashboard = (dashRow.rows as any[])[0];
  if (!dashboard) return c.json({ error: 'Dashboard not found' }, 404);

  const comps = await query(
    `SELECT * FROM sense_dashboard_components WHERE dashboard_id = ? ORDER BY position_y, position_x`,
    [dashId]
  );

  const resolvedComponents = await Promise.all(
    (comps.rows as any[]).map(async (comp: any) => {
      let data = null;
      try { data = await resolveComponentData(comp, projectId); } catch {}
      return { ...comp, data };
    })
  );

  try {
    const res = await fetch(`${AI_SERVICE_URL}/sense/export-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dashboard_name: dashboard.name,
        project_name: (proj.rows as any[])[0]?.name ?? 'Sense Project',
        components: resolvedComponents,
        generated_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      return c.json({ error: 'PDF generation failed' }, 500);
    }

    const pdfBuffer = await res.arrayBuffer();
    await writeSenseAudit({ projectId, userId: user.id, action: 'data.exported', entityType: 'dashboard', entityId: dashId });
    return new Response(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${dashboard.name.replace(/\s+/g, '-')}.pdf"`,
      },
    });
  } catch (e: any) {
    return c.json({ error: e.message }, 500);
  }
});

// Data catalog
sense.get('/sense/catalog', async (c) => {
  const user = c.get('user');
  const q = c.req.query('q') ?? '';
  const type = c.req.query('type') ?? 'all';

  if (!q) {
    const tables = await query(
      `SELECT st.id, st.name, st.display_name, st.description, st.record_count,
              sp.name as project_name, sp.id as project_id, sc.name as connector_name
       FROM sense_tables st
       JOIN sense_projects sp ON sp.id = st.project_id
       JOIN sense_connectors sc ON sc.id = st.connector_id
       WHERE sp.user_id = ?
       ORDER BY sp.name, st.name`,
      [user.id]
    );
    return c.json({ tables: tables.rows, columns: [] });
  }

  const tables = type !== 'column' ? await query(
    `SELECT st.id, st.name, st.display_name, st.description, st.record_count,
            sp.name as project_name, sp.id as project_id, sc.name as connector_name
     FROM sense_tables st
     JOIN sense_projects sp ON sp.id = st.project_id
     JOIN sense_connectors sc ON sc.id = st.connector_id
     WHERE sp.user_id = ? AND (st.name LIKE ? OR st.display_name LIKE ? OR st.description LIKE ?)
     LIMIT 20`,
    [user.id, `%${q}%`, `%${q}%`, `%${q}%`]
  ) : { rows: [] };

  const columns = type !== 'table' ? await query(
    `SELECT sc.name, sc.display_name, sc.description, sc.data_type,
            st.name as table_name, st.id as table_id,
            sp.name as project_name, sp.id as project_id
     FROM sense_columns sc
     JOIN sense_tables st ON st.id = sc.table_id
     JOIN sense_projects sp ON sp.id = st.project_id
     WHERE sp.user_id = ? AND (sc.name LIKE ? OR sc.display_name LIKE ? OR sc.description LIKE ?)
     LIMIT 30`,
    [user.id, `%${q}%`, `%${q}%`, `%${q}%`]
  ) : { rows: [] };

  return c.json({ tables: tables.rows, columns: columns.rows });
});

// Command center
sense.get('/sense/command-center', async (c) => {
  const user = c.get('user');
  const projects = await query(`SELECT * FROM sense_projects WHERE user_id = ?`, [user.id]);

  const enriched = await Promise.all(
    (projects.rows as any[]).map(async (p: any) => {
      const [connectors, records, dashboards, tables] = await Promise.all([
        query(`SELECT id, status, last_synced_at, error_message FROM sense_connectors WHERE project_id = ?`, [p.id]),
        query(`SELECT COUNT(*) as n FROM sense_records WHERE project_id = ?`, [p.id]),
        query(`SELECT COUNT(*) as n FROM sense_dashboards WHERE project_id = ?`, [p.id]),
        query(`SELECT COUNT(*) as n FROM sense_tables WHERE project_id = ?`, [p.id]),
      ]);

      const connRows = connectors.rows as any[];
      const hasError = connRows.some((c: any) => c.status === 'error');
      const isSyncing = connRows.some((c: any) => c.status === 'syncing');
      const lastSync = connRows.reduce((latest: string | null, c: any) => {
        if (!c.last_synced_at) return latest;
        return !latest || c.last_synced_at > latest ? c.last_synced_at : latest;
      }, null);

      return {
        ...p,
        connectorCount: connRows.length,
        recordCount: (records.rows as any[])[0]?.n ?? 0,
        dashboardCount: (dashboards.rows as any[])[0]?.n ?? 0,
        tableCount: (tables.rows as any[])[0]?.n ?? 0,
        status: hasError ? 'error' : isSyncing ? 'syncing' : 'ok',
        lastSyncedAt: lastSync,
        errorMessage: hasError ? connRows.find((c: any) => c.error_message)?.error_message : null,
      };
    })
  );

  return c.json({
    projects: enriched,
    summary: {
      total: enriched.length,
      totalRecords: enriched.reduce((s: number, p: any) => s + p.recordCount, 0),
      totalConnectors: enriched.reduce((s: number, p: any) => s + p.connectorCount, 0),
      totalDashboards: enriched.reduce((s: number, p: any) => s + p.dashboardCount, 0),
      hasErrors: enriched.some((p: any) => p.status === 'error'),
    },
  });
});

// (Public share routes moved above authMiddleware — see top of file)

// Phase 8: Schema migrations for new tables
export async function initSensePhase8Schema() {
  const migrations = [
    `CREATE TABLE IF NOT EXISTS sense_audit_log (
      id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      project_id  TEXT NOT NULL,
      user_id     TEXT NOT NULL,
      action      TEXT NOT NULL,
      entity_type TEXT,
      entity_id   TEXT,
      metadata    TEXT DEFAULT '{}',
      created_at  TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_sense_audit_project ON sense_audit_log(project_id)`,
    `ALTER TABLE sense_dashboards ADD COLUMN share_token TEXT`,
    `ALTER TABLE sense_dashboards ADD COLUMN share_enabled INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE sense_projects ADD COLUMN config TEXT DEFAULT '{}'`,
  ];
  for (const sql of migrations) {
    try { await query(sql); } catch { /* already exists */ }
  }
}

// ---------------------------------------------------------------------------
// Stats / overview
// ---------------------------------------------------------------------------
sense.get('/sense/projects/:id/overview', async (c) => {
  const user = c.get('user');
  const projectId = c.req.param('id');
  const proj = await query(`SELECT * FROM sense_projects WHERE id = ? AND user_id = ?`, [projectId, user.id]);
  if (!(proj.rows as any[]).length) return c.json({ error: 'Not found' }, 404);
  const [connectors, tables, records, dashboards, recentSync] = await Promise.all([
    query(`SELECT COUNT(*) AS cnt, SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_cnt FROM sense_connectors WHERE project_id = ?`, [projectId]),
    query(`SELECT COUNT(*) AS cnt FROM sense_tables WHERE project_id = ?`, [projectId]),
    query(`SELECT COUNT(*) AS cnt FROM sense_records WHERE project_id = ?`, [projectId]),
    query(`SELECT COUNT(*) AS cnt FROM sense_dashboards WHERE project_id = ?`, [projectId]),
    query(`SELECT * FROM sense_sync_log WHERE project_id = ? ORDER BY started_at DESC LIMIT 5`, [projectId]),
  ]);
  return c.json({
    project: (proj.rows as any[])[0],
    stats: {
      connectors: (connectors.rows as any[])[0]?.cnt ?? 0,
      active_connectors: (connectors.rows as any[])[0]?.active_cnt ?? 0,
      tables: (tables.rows as any[])[0]?.cnt ?? 0,
      records: (records.rows as any[])[0]?.cnt ?? 0,
      dashboards: (dashboards.rows as any[])[0]?.cnt ?? 0,
    },
    recent_syncs: recentSync.rows,
  });
});

export default sense;
