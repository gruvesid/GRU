import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import 'dotenv/config';

import { initDb } from './services/database';
import { resolveGoLink } from './services/knowledge';
import health from './routes/health';
import auth from './routes/auth';
import orgs from './routes/orgs';
import chat from './routes/chat';
import admin from './routes/admin';
import salesforce from './routes/salesforce';
import dynamics from './routes/dynamics';
import zoho from './routes/zoho';
import deploymentPlans from './routes/deployment-plans';
import llm from './routes/llm';
import vectorConfig from './routes/vector-config';
import llmUsage from './routes/llm-usage';
// wisdom module removed — replaced by Sense
import vectorDb from './routes/vector-db';
import orbit, { startOrbitScheduler, startOrbitWorkflowScheduler } from './routes/orbit';
import { startOrbitIndexingWorker } from './services/orbit-indexing-queue';
import { rateLimit } from './middleware/rateLimit';
import connectors from './routes/connectors';
import { migrateLegacyConfigsToConnectors } from './services/connectors';
import audit from './routes/audit';
import scheduler from './routes/scheduler';
import { startCronRunner } from './services/scheduler';
import apiKeys from './routes/api-keys';
import organizations from './routes/organizations';
import knowledge from './routes/knowledge';
import agentsPlatform from './routes/agents-platform';
import memory from './routes/memory';
import sso from './routes/sso';
import vault from './routes/vault';
import metrics from './routes/metrics';
import external from './routes/external';
import docs from './routes/docs';
import agentTemplates from './routes/agent-templates';
import build from './routes/build';
import mcp from './routes/mcp';
import modelHub from './routes/model-hub';
import security from './routes/security';
import collections from './routes/collections';
import documentPermissions from './routes/document-permissions';
import { initDocumentPermissionsTables } from './services/document-permissions';
import scaling from './routes/scaling';
import analytics from './routes/analytics';
import workflowsEngine from './routes/workflows';
import webhooks from './routes/webhooks';
import enterpriseGraph from './routes/enterprise-graph';
import pulse from './routes/pulse';
import { startPulseIngestWorker, startPulseSignalWorker, startPulseHealthWorker, startPulseSummaryWorker } from './services/pulse/queue';
import sense, { initSenseSchema, initSensePhase8Schema } from './routes/sense';
import physiq, { initPhysiqSchema } from './routes/physiq';
import { startSenseSyncWorker, startSenseSyncScheduler } from './services/sense/sync-queue';
import fabric from './routes/fabric';
import fieldMapping from './routes/field-mapping';
import codeConverter from './routes/code-converter';
import rulebook from './routes/rulebook';
import vision, { initVisionSchema } from './routes/vision';
import { startVisionProcessWorker } from './services/vision/vision-process-queue';
import { startPulseSummaryScheduler } from './services/pulse/summary-scheduler';
import { startPulseIngestScheduler } from './services/pulse/ingest-scheduler';
import { startPulseSlaWorker } from './services/pulse/sla-worker';
import { startPulseDigestScheduler } from './services/pulse/digest-scheduler';
import { refreshAllOrgTokens } from './services/salesforce';
import { appLogger } from './services/logger';
import logs from './routes/logs';

const app = new Hono();

// Middleware
app.use('*', logger());
app.use('*', async (c, next) => {
  const start = Date.now();
  await next();
  const duration = Date.now() - start;
  // skip health check and static paths
  if (c.req.path !== '/health' && !c.req.path.startsWith('/go/')) {
    appLogger.http(c.req.method, c.req.path, c.res.status, duration);
  }
});
app.use('/api/public/*', cors({ origin: '*', credentials: false }));
app.use(
  '*',
  cors({
    origin: process.env.APP_URL || 'http://localhost:3001',
    credentials: true,
  })
);
app.use('*', rateLimit(500, 60000));

// Public share routes (no auth — registered before any sub-app with catch-all authMiddleware)
app.get('/api/sense-share/:token', async (c) => {
  const { query: senseQuery } = await import('./services/database');
  const token = c.req.param('token');
  const dash = await senseQuery(
    `SELECT sd.*, sp.name as project_name FROM sense_dashboards sd JOIN sense_projects sp ON sp.id = sd.project_id WHERE sd.share_token = ? AND sd.share_enabled = 1`,
    [token]
  );
  if (!(dash.rows as any[]).length) return c.json({ error: 'Dashboard not found or share revoked' }, 404);
  const dashboard = (dash.rows as any[])[0];
  const components = await senseQuery(`SELECT * FROM sense_dashboard_components WHERE dashboard_id = ? ORDER BY position_y, position_x`, [dashboard.id]);
  return c.json({ dashboard, components: components.rows });
});
app.get('/api/sense-share/:token/data', async (c) => {
  const { query: senseQuery } = await import('./services/database');
  const token = c.req.param('token');
  const dash = await senseQuery(`SELECT sd.* FROM sense_dashboards sd WHERE sd.share_token = ? AND sd.share_enabled = 1`, [token]);
  if (!(dash.rows as any[]).length) return c.json({ error: 'Dashboard not found or share revoked' }, 404);
  const dashboard = (dash.rows as any[])[0];
  const comps = await senseQuery(`SELECT * FROM sense_dashboard_components WHERE dashboard_id = ? ORDER BY position_y, position_x`, [dashboard.id]);
  const { resolveComponentData } = await import('./services/sense/component-resolver');
  const results = await Promise.all(
    (comps.rows as any[]).map(async (comp: any) => {
      try { return { id: comp.id, data: await resolveComponentData(comp, dashboard.project_id) }; }
      catch { return { id: comp.id, data: null }; }
    })
  );
  return c.json({ componentData: results });
});

// Routes
app.route('/', health);
app.route('/', auth);
app.route('/', orgs);
app.route('/', chat);
app.route('/', admin);
app.route('/', salesforce);
app.route('/', dynamics);
app.route('/', zoho);
app.route('/', deploymentPlans);
app.route('/', llm);
app.route('/', vectorConfig);
app.route('/', llmUsage);
// app.route('/', wisdom); // removed — replaced by Sense
app.route('/', vectorDb);
app.route('/v1', connectors);
app.route('/v1', audit);
app.route('/v1', scheduler);
app.route('/v1', apiKeys);
app.route('/v1', organizations);
app.route('/v1', knowledge);
app.route('/v1', agentsPlatform);
app.route('/v1', memory);
app.route('/v1', sso);
app.route('/v1', vault);
app.route('/v1', metrics);
app.route('/v1/external', external);
app.route('/v1', agentTemplates);
app.route('/v1', build);
app.route('/v1', mcp);
app.route('/v1', modelHub);
app.route('/v1', security);
app.route('/v1', collections);
app.route('/v1', documentPermissions);
app.route('/v1', scaling);
app.route('/v1', analytics);
app.route('/v1', workflowsEngine);
app.route('/v1', webhooks);
app.route('/v1', enterpriseGraph);
app.route('/', orbit);
app.route('/', pulse);
app.route('/v1', sense);
app.route('/v1', physiq);
app.route('/', docs);
app.route('/', fabric);
app.route('/', fieldMapping);
app.route('/', rulebook);
app.route('/', codeConverter);
app.route('/v1', vision);
app.route('/v1', logs);

// Go Links short URL redirect (public, e.g., /go/benefits)
app.get('/go/:slug', async (c) => {
  const slug = c.req.param('slug');
  const resolved = await resolveGoLink(slug);
  if (!resolved) {
    return c.json({ error: 'Go link not found' }, 404);
  }
  return c.redirect(resolved.target, 302);
});

// Root
app.get('/', (c) => {
  return c.json({
    name: 'SF2D365 Migration API',
    version: '0.1.0',
  });
});

const port = parseInt(process.env.PORT || '4001', 10);

initDb();
initDocumentPermissionsTables();
initSenseSchema().catch((e) => console.warn('[sense]', (e as Error).message));
initSensePhase8Schema().catch((e) => console.warn('[sense-p8]', (e as Error).message));
initPhysiqSchema().catch((e) => console.warn('[physiq]', (e as Error).message));
initVisionSchema().catch((e) => console.warn('[vision]', (e as Error).message));
startSenseSyncWorker().catch(() => {});
startVisionProcessWorker().catch(() => {});
startSenseSyncScheduler();
migrateLegacyConfigsToConnectors().catch((e) => console.warn('[migration]', (e as Error).message));
startOrbitScheduler();
startOrbitWorkflowScheduler();
startCronRunner();
startOrbitIndexingWorker().catch(() => {});
startPulseIngestWorker().catch(() => {});
startPulseSignalWorker().catch(() => {});
startPulseHealthWorker().catch(() => {});
startPulseSummaryWorker().catch(() => {});
startPulseSummaryScheduler();
startPulseIngestScheduler();
startPulseSlaWorker();
startPulseDigestScheduler();

// Proactively refresh all Salesforce org tokens every 20 minutes.
// - invalid_grant (dead refresh token) → marks as needs_reauth, no retry.
// - Transient errors → retries up to 3× before marking needs_reauth.
// NOTE: not run at startup — startup refresh was causing Sandbox connections to go Inactive
// immediately on server boot because Sandbox tokens expire during downtime.
const SF_REFRESH_INTERVAL_MS = 20 * 60 * 1000; // 20 minutes
setInterval(() => refreshAllOrgTokens().catch(() => {}), SF_REFRESH_INTERVAL_MS);

appLogger.init();
console.log(`API Gateway starting on port ${port}`);

const server = serve({
  fetch: app.fetch,
  port,
  hostname: '0.0.0.0',
});

// Graceful shutdown for tsx watch restarts (prevents EADDRINUSE)
const shutdown = () => {
  server.close();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export default app;
