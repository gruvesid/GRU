import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import 'dotenv/config';

import { initDb } from './services/database';
import health from './routes/health';
import auth from './routes/auth';
import orgs from './routes/orgs';
import chat from './routes/chat';
import admin from './routes/admin';
import salesforce from './routes/salesforce';
import dynamics from './routes/dynamics';
import deploymentPlans from './routes/deployment-plans';
import llm from './routes/llm';
import vectorConfig from './routes/vector-config';
import llmUsage from './routes/llm-usage';
import wisdom from './routes/wisdom';
import vectorDb from './routes/vector-db';
import orbit, { startOrbitScheduler, startOrbitWorkflowScheduler } from './routes/orbit';
import { startOrbitIndexingWorker } from './services/orbit-indexing-queue';
import { rateLimit } from './middleware/rateLimit';

const app = new Hono();

// Middleware
app.use('*', logger());
app.use('/api/public/*', cors({ origin: '*', credentials: false }));
app.use(
  '*',
  cors({
    origin: process.env.APP_URL || 'http://localhost:3001',
    credentials: true,
  })
);
app.use('*', rateLimit(100, 60000));

// Routes
app.route('/', health);
app.route('/', auth);
app.route('/', orgs);
app.route('/', chat);
app.route('/', admin);
app.route('/', salesforce);
app.route('/', dynamics);
app.route('/', deploymentPlans);
app.route('/', llm);
app.route('/', vectorConfig);
app.route('/', llmUsage);
app.route('/', wisdom);
app.route('/', vectorDb);
app.route('/', orbit);

// Root
app.get('/', (c) => {
  return c.json({
    name: 'SF2D365 Migration API',
    version: '0.1.0',
  });
});

const port = parseInt(process.env.PORT || '4001', 10);

initDb();
startOrbitScheduler();
startOrbitWorkflowScheduler();
startOrbitIndexingWorker();
console.log(`API Gateway starting on port ${port}`);

const server = serve({
  fetch: app.fetch,
  port,
});

// Graceful shutdown for tsx watch restarts (prevents EADDRINUSE)
const shutdown = () => {
  server.close();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export default app;
