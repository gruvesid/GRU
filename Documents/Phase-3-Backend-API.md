# Phase 3: Backend API Development

## Document Information
| Property | Value |
|----------|-------|
| Document | Phase 3 - Backend API |
| Version | 1.0 |
| Prerequisites | Phase 1, Phase 2 |
| Estimated Time | 3-4 days |

---

## 1. Overview

This phase implements:
- Node.js/Hono.js REST API
- Authentication middleware
- User & org management endpoints
- Salesforce OAuth flow
- Communication with Python AI service
- Multi-tenant data isolation

---

## 2. API Structure

```
apps/api/src/
├── index.ts                    # Entry point
├── routes/
│   ├── auth.ts                 # Authentication routes
│   ├── users.ts                # User management
│   ├── orgs.ts                 # Salesforce org management
│   ├── salesforce.ts           # Salesforce OAuth & metadata
│   ├── chat.ts                 # Chat/AI endpoints
│   └── health.ts               # Health check
├── middleware/
│   ├── auth.ts                 # JWT validation
│   ├── rateLimit.ts            # Rate limiting
│   └── validate.ts             # Request validation
├── services/
│   ├── database.ts             # PostgreSQL connection
│   ├── redis.ts                # Redis connection
│   ├── user.ts                 # User operations
│   ├── org.ts                  # Org operations
│   ├── salesforce.ts           # Salesforce API client
│   ├── ai.ts                   # AI service client
│   └── encryption.ts           # Credential encryption
└── utils/
    ├── errors.ts               # Error classes
    └── logger.ts               # Logging utility
```

---

## 3. Main Application Entry

Create `apps/api/src/index.ts`:

```typescript
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { serve } from '@hono/node-server';
import { config } from 'dotenv';

// Load environment variables
config();

// Import routes
import { authRoutes } from './routes/auth';
import { userRoutes } from './routes/users';
import { orgRoutes } from './routes/orgs';
import { salesforceRoutes } from './routes/salesforce';
import { chatRoutes } from './routes/chat';
import { healthRoutes } from './routes/health';

// Import middleware
import { authMiddleware } from './middleware/auth';
import { rateLimitMiddleware } from './middleware/rateLimit';

// Initialize app
const app = new Hono();

// Global middleware
app.use('*', logger());
app.use('*', cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));

// Health check (no auth)
app.route('/health', healthRoutes);

// Auth routes (no auth required for login)
app.route('/api/auth', authRoutes);

// Protected routes
app.use('/api/*', rateLimitMiddleware);
app.use('/api/*', authMiddleware);

app.route('/api/users', userRoutes);
app.route('/api/orgs', orgRoutes);
app.route('/api/salesforce', salesforceRoutes);
app.route('/api/chat', chatRoutes);

// Error handling
app.onError((err, c) => {
  console.error('Unhandled error:', err);
  return c.json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined,
  }, 500);
});

// 404 handler
app.notFound((c) => {
  return c.json({ error: 'Not found' }, 404);
});

// Start server
const port = parseInt(process.env.PORT || '4000');

console.log(`🚀 Server starting on port ${port}`);

serve({
  fetch: app.fetch,
  port,
});

export default app;
```

---

## 4. Database Service

Create `apps/api/src/services/database.ts`:

```typescript
import { Pool, PoolClient } from 'pg';

// Create connection pool
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Test connection on startup
pool.on('connect', () => {
  console.log('✅ Database pool connected');
});

pool.on('error', (err) => {
  console.error('❌ Database pool error:', err);
});

// Helper for transactions
export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Query helper with logging
export async function query<T = any>(
  text: string,
  params?: any[]
): Promise<{ rows: T[]; rowCount: number }> {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    
    if (process.env.NODE_ENV === 'development') {
      console.log(`📊 Query (${duration}ms):`, text.substring(0, 100));
    }
    
    return { rows: result.rows, rowCount: result.rowCount || 0 };
  } catch (error) {
    console.error('❌ Query error:', error);
    throw error;
  }
}
```

---

## 5. Authentication Middleware

Create `apps/api/src/middleware/auth.ts`:

```typescript
import { Context, Next } from 'hono';
import jwt from 'jsonwebtoken';
import { query } from '../services/database';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  plan: string;
}

declare module 'hono' {
  interface ContextVariableMap {
    user: AuthUser;
  }
}

export async function authMiddleware(c: Context, next: Next) {
  try {
    // Get token from header
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader?.startsWith('Bearer ')) {
      return c.json({ error: 'Missing authorization token' }, 401);
    }
    
    const token = authHeader.substring(7);
    
    // Verify JWT
    let decoded: any;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET!);
    } catch (err) {
      return c.json({ error: 'Invalid or expired token' }, 401);
    }
    
    // Get user from database
    const { rows } = await query<AuthUser>(
      `SELECT id, email, name, plan 
       FROM users 
       WHERE id = $1 AND is_active = true`,
      [decoded.sub || decoded.userId]
    );
    
    if (rows.length === 0) {
      return c.json({ error: 'User not found or inactive' }, 401);
    }
    
    // Set user in context
    c.set('user', rows[0]);
    
    await next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    return c.json({ error: 'Authentication failed' }, 401);
  }
}

// Optional auth - doesn't fail if no token
export async function optionalAuthMiddleware(c: Context, next: Next) {
  try {
    const authHeader = c.req.header('Authorization');
    
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
      
      const { rows } = await query<AuthUser>(
        `SELECT id, email, name, plan FROM users WHERE id = $1 AND is_active = true`,
        [decoded.sub || decoded.userId]
      );
      
      if (rows.length > 0) {
        c.set('user', rows[0]);
      }
    }
  } catch (error) {
    // Ignore auth errors for optional auth
  }
  
  await next();
}
```

---

## 6. Org Management Routes

Create `apps/api/src/routes/orgs.ts`:

```typescript
import { Hono } from 'hono';
import { z } from 'zod';
import { query, withTransaction } from '../services/database';
import { encrypt, decrypt } from '../services/encryption';
import { AuthUser } from '../middleware/auth';

export const orgRoutes = new Hono<{ Variables: { user: AuthUser } }>();

// List user's orgs
orgRoutes.get('/', async (c) => {
  const user = c.get('user');
  
  const { rows } = await query(
    `SELECT id, org_id, org_name, instance_url, connection_status, 
            metadata_status, last_sync_at, created_at
     FROM salesforce_orgs 
     WHERE user_id = $1 
     ORDER BY created_at DESC`,
    [user.id]
  );
  
  return c.json({
    orgs: rows.map(row => ({
      id: row.id,
      orgId: row.org_id,
      orgName: row.org_name,
      instanceUrl: row.instance_url,
      connectionStatus: row.connection_status,
      metadataStatus: row.metadata_status,
      lastSyncAt: row.last_sync_at,
      createdAt: row.created_at,
    })),
  });
});

// Get single org
orgRoutes.get('/:orgId', async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  
  const { rows } = await query(
    `SELECT o.*, m.object_count, m.field_count, m.apex_class_count, 
            m.trigger_count, m.flow_count, m.extracted_at
     FROM salesforce_orgs o
     LEFT JOIN org_metadata m ON m.org_id = o.id
     WHERE o.id = $1 AND o.user_id = $2`,
    [orgId, user.id]
  );
  
  if (rows.length === 0) {
    return c.json({ error: 'Org not found' }, 404);
  }
  
  const org = rows[0];
  
  return c.json({
    org: {
      id: org.id,
      orgId: org.org_id,
      orgName: org.org_name,
      instanceUrl: org.instance_url,
      connectionStatus: org.connection_status,
      metadataStatus: org.metadata_status,
      lastSyncAt: org.last_sync_at,
      metadata: {
        objectCount: org.object_count,
        fieldCount: org.field_count,
        apexClassCount: org.apex_class_count,
        triggerCount: org.trigger_count,
        flowCount: org.flow_count,
        extractedAt: org.extracted_at,
      },
    },
  });
});

// Connect new org (save credentials)
const connectOrgSchema = z.object({
  clientId: z.string().min(10),
  clientSecret: z.string().min(10),
  environment: z.enum(['production', 'sandbox']),
  customDomain: z.string().optional(),
});

orgRoutes.post('/connect', async (c) => {
  const user = c.get('user');
  const body = await c.req.json();
  
  const validation = connectOrgSchema.safeParse(body);
  if (!validation.success) {
    return c.json({ error: 'Invalid input', details: validation.error }, 400);
  }
  
  const { clientId, clientSecret, environment, customDomain } = validation.data;
  
  // Encrypt credentials
  const clientIdEncrypted = encrypt(clientId);
  const clientSecretEncrypted = encrypt(clientSecret);
  
  // Generate state for OAuth
  const state = crypto.randomUUID();
  
  // Store pending connection
  const { rows } = await query(
    `INSERT INTO salesforce_orgs (
      id, user_id, org_id, org_name, instance_url,
      client_id_encrypted, client_secret_encrypted,
      connection_status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
    RETURNING id`,
    [
      crypto.randomUUID(),
      user.id,
      state, // Temporary, will be updated after OAuth
      'Pending Connection',
      customDomain || (environment === 'sandbox' ? 'https://test.salesforce.com' : 'https://login.salesforce.com'),
      clientIdEncrypted,
      clientSecretEncrypted,
    ]
  );
  
  const orgRecordId = rows[0].id;
  
  // Build OAuth URL
  const baseUrl = customDomain 
    ? `https://${customDomain}`
    : environment === 'sandbox' 
      ? 'https://test.salesforce.com'
      : 'https://login.salesforce.com';
  
  const redirectUri = `${process.env.API_URL}/api/salesforce/callback`;
  
  const authUrl = new URL(`${baseUrl}/services/oauth2/authorize`);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', 'full refresh_token openid');
  authUrl.searchParams.set('state', `${orgRecordId}:${state}`);
  
  return c.json({
    authUrl: authUrl.toString(),
    orgRecordId,
  });
});

// Delete org
orgRoutes.delete('/:orgId', async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  
  await withTransaction(async (client) => {
    // Verify ownership
    const { rows } = await client.query(
      'SELECT id FROM salesforce_orgs WHERE id = $1 AND user_id = $2',
      [orgId, user.id]
    );
    
    if (rows.length === 0) {
      throw new Error('Org not found');
    }
    
    // Delete in order (foreign keys)
    await client.query('DELETE FROM chat_messages WHERE session_id IN (SELECT id FROM chat_sessions WHERE org_id = $1)', [orgId]);
    await client.query('DELETE FROM chat_sessions WHERE org_id = $1', [orgId]);
    await client.query('DELETE FROM org_metadata WHERE org_id = $1', [orgId]);
    await client.query('DELETE FROM salesforce_orgs WHERE id = $1', [orgId]);
  });
  
  return c.json({ message: 'Org deleted' });
});

// Refresh metadata
orgRoutes.post('/:orgId/refresh', async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  
  // Verify ownership and get credentials
  const { rows } = await query(
    `SELECT id, instance_url, access_token_encrypted, refresh_token_encrypted
     FROM salesforce_orgs 
     WHERE id = $1 AND user_id = $2`,
    [orgId, user.id]
  );
  
  if (rows.length === 0) {
    return c.json({ error: 'Org not found' }, 404);
  }
  
  // Update status
  await query(
    `UPDATE salesforce_orgs SET metadata_status = 'extracting' WHERE id = $1`,
    [orgId]
  );
  
  // Trigger extraction in background (will be handled by worker)
  // For now, return immediately
  return c.json({ message: 'Metadata refresh started', status: 'extracting' });
});
```

---

## 7. Salesforce OAuth Routes

Create `apps/api/src/routes/salesforce.ts`:

```typescript
import { Hono } from 'hono';
import { query } from '../services/database';
import { encrypt, decrypt } from '../services/encryption';

export const salesforceRoutes = new Hono();

// OAuth callback
salesforceRoutes.get('/callback', async (c) => {
  const code = c.req.query('code');
  const state = c.req.query('state');
  const error = c.req.query('error');
  const errorDescription = c.req.query('error_description');
  
  if (error) {
    console.error('Salesforce OAuth error:', error, errorDescription);
    return c.redirect(`${process.env.FRONTEND_URL}/orgs?error=${encodeURIComponent(errorDescription || error)}`);
  }
  
  if (!code || !state) {
    return c.redirect(`${process.env.FRONTEND_URL}/orgs?error=Missing code or state`);
  }
  
  // Parse state
  const [orgRecordId, originalState] = state.split(':');
  
  try {
    // Get org record
    const { rows } = await query(
      `SELECT id, instance_url, client_id_encrypted, client_secret_encrypted, user_id
       FROM salesforce_orgs WHERE id = $1`,
      [orgRecordId]
    );
    
    if (rows.length === 0) {
      return c.redirect(`${process.env.FRONTEND_URL}/orgs?error=Invalid state`);
    }
    
    const orgRecord = rows[0];
    const clientId = decrypt(orgRecord.client_id_encrypted);
    const clientSecret = decrypt(orgRecord.client_secret_encrypted);
    
    // Exchange code for tokens
    const tokenUrl = `${orgRecord.instance_url}/services/oauth2/token`;
    const tokenResponse = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${process.env.API_URL}/api/salesforce/callback`,
      }),
    });
    
    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('Token exchange failed:', errorText);
      return c.redirect(`${process.env.FRONTEND_URL}/orgs?error=Token exchange failed`);
    }
    
    const tokens = await tokenResponse.json();
    
    // Get user info
    const userInfoResponse = await fetch(`${tokens.instance_url}/services/oauth2/userinfo`, {
      headers: { 'Authorization': `Bearer ${tokens.access_token}` },
    });
    
    const userInfo = await userInfoResponse.json();
    
    // Update org record
    await query(
      `UPDATE salesforce_orgs SET
        org_id = $1,
        org_name = $2,
        instance_url = $3,
        access_token_encrypted = $4,
        refresh_token_encrypted = $5,
        sf_user_id = $6,
        sf_username = $7,
        connection_status = 'connected',
        updated_at = NOW()
       WHERE id = $8`,
      [
        userInfo.organization_id,
        userInfo.organization_id, // Will be updated with actual name
        tokens.instance_url,
        encrypt(tokens.access_token),
        encrypt(tokens.refresh_token),
        userInfo.user_id,
        userInfo.preferred_username,
        orgRecordId,
      ]
    );
    
    // Redirect to success page
    return c.redirect(`${process.env.FRONTEND_URL}/orgs/${orgRecordId}?connected=true`);
    
  } catch (error: any) {
    console.error('OAuth callback error:', error);
    return c.redirect(`${process.env.FRONTEND_URL}/orgs?error=${encodeURIComponent(error.message)}`);
  }
});

// Refresh access token
salesforceRoutes.post('/refresh-token/:orgId', async (c) => {
  const orgId = c.req.param('orgId');
  
  const { rows } = await query(
    `SELECT instance_url, client_id_encrypted, client_secret_encrypted, refresh_token_encrypted
     FROM salesforce_orgs WHERE id = $1`,
    [orgId]
  );
  
  if (rows.length === 0) {
    return c.json({ error: 'Org not found' }, 404);
  }
  
  const org = rows[0];
  const clientId = decrypt(org.client_id_encrypted);
  const clientSecret = decrypt(org.client_secret_encrypted);
  const refreshToken = decrypt(org.refresh_token_encrypted);
  
  // Refresh token
  const tokenResponse = await fetch(`${org.instance_url}/services/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  
  if (!tokenResponse.ok) {
    await query(
      `UPDATE salesforce_orgs SET connection_status = 'expired' WHERE id = $1`,
      [orgId]
    );
    return c.json({ error: 'Token refresh failed' }, 400);
  }
  
  const tokens = await tokenResponse.json();
  
  // Update access token
  await query(
    `UPDATE salesforce_orgs SET 
      access_token_encrypted = $1,
      connection_status = 'connected',
      updated_at = NOW()
     WHERE id = $2`,
    [encrypt(tokens.access_token), orgId]
  );
  
  return c.json({ success: true });
});
```

---

## 8. Chat Routes

Create `apps/api/src/routes/chat.ts`:

```typescript
import { Hono } from 'hono';
import { z } from 'zod';
import { query } from '../services/database';
import { callAIService } from '../services/ai';
import { AuthUser } from '../middleware/auth';

export const chatRoutes = new Hono<{ Variables: { user: AuthUser } }>();

const chatMessageSchema = z.object({
  message: z.string().min(1),
  sessionId: z.string().uuid().optional().nullable(),
});

// Send chat message
chatRoutes.post('/:orgId', async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  const body = await c.req.json();
  
  const validation = chatMessageSchema.safeParse(body);
  if (!validation.success) {
    return c.json({ error: 'Invalid input' }, 400);
  }
  
  const { message, sessionId } = validation.data;
  
  // Verify org ownership
  const { rows: orgRows } = await query(
    `SELECT id, metadata_status FROM salesforce_orgs WHERE id = $1 AND user_id = $2`,
    [orgId, user.id]
  );
  
  if (orgRows.length === 0) {
    return c.json({ error: 'Org not found' }, 404);
  }
  
  if (orgRows[0].metadata_status !== 'completed') {
    return c.json({ 
      error: 'Metadata extraction not complete. Please wait or refresh metadata.' 
    }, 400);
  }
  
  // Get or create session
  let currentSessionId = sessionId;
  if (!currentSessionId) {
    const { rows } = await query(
      `INSERT INTO chat_sessions (id, user_id, org_id, title)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [crypto.randomUUID(), user.id, orgId, 'New Chat']
    );
    currentSessionId = rows[0].id;
  }
  
  try {
    // Call AI service
    const aiResponse = await callAIService({
      orgId,
      sessionId: currentSessionId,
      message,
      userId: user.id,
    });
    
    return c.json({
      sessionId: currentSessionId,
      response: aiResponse.response,
      sources: aiResponse.sources,
    });
  } catch (error: any) {
    console.error('Chat error:', error);
    return c.json({ 
      error: error.message || 'Failed to process message' 
    }, 500);
  }
});

// Get chat sessions
chatRoutes.get('/:orgId/sessions', async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  
  const { rows } = await query(
    `SELECT s.id, s.title, s.created_at, s.updated_at,
            (SELECT COUNT(*) FROM chat_messages WHERE session_id = s.id) as message_count
     FROM chat_sessions s
     WHERE s.user_id = $1 AND s.org_id = $2
     ORDER BY s.updated_at DESC`,
    [user.id, orgId]
  );
  
  return c.json({ sessions: rows });
});

// Get session messages
chatRoutes.get('/:orgId/sessions/:sessionId/messages', async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  const sessionId = c.req.param('sessionId');
  
  // Verify session ownership
  const { rows: sessionRows } = await query(
    `SELECT id FROM chat_sessions WHERE id = $1 AND user_id = $2 AND org_id = $3`,
    [sessionId, user.id, orgId]
  );
  
  if (sessionRows.length === 0) {
    return c.json({ error: 'Session not found' }, 404);
  }
  
  const { rows } = await query(
    `SELECT id, role, content, sources, created_at
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at ASC`,
    [sessionId]
  );
  
  return c.json({
    messages: rows.map(r => ({
      id: r.id,
      role: r.role,
      content: r.content,
      sources: r.sources,
      createdAt: r.created_at,
    })),
  });
});

// Delete session
chatRoutes.delete('/:orgId/sessions/:sessionId', async (c) => {
  const user = c.get('user');
  const sessionId = c.req.param('sessionId');
  
  await query(
    `DELETE FROM chat_messages WHERE session_id = $1`,
    [sessionId]
  );
  
  await query(
    `DELETE FROM chat_sessions WHERE id = $1 AND user_id = $2`,
    [sessionId, user.id]
  );
  
  return c.json({ message: 'Session deleted' });
});
```

---

## 9. AI Service Client

Create `apps/api/src/services/ai.ts`:

```typescript
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

interface ChatRequest {
  orgId: string;
  sessionId: string;
  message: string;
  userId: string;
}

interface ChatResponse {
  response: string;
  sources: string[];
}

export async function callAIService(request: ChatRequest): Promise<ChatResponse> {
  try {
    const response = await fetch(`${AI_SERVICE_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        org_id: request.orgId,
        session_id: request.sessionId,
        message: request.message,
        user_id: request.userId,
      }),
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'AI service error');
    }
    
    const data = await response.json();
    
    return {
      response: data.response,
      sources: data.sources || [],
    };
  } catch (error: any) {
    console.error('AI service error:', error);
    
    // Return fallback response if AI service is down
    return {
      response: 'AI service is currently unavailable. Please try again later.',
      sources: [],
    };
  }
}

export async function indexMetadata(orgId: string, metadata: any): Promise<void> {
  try {
    await fetch(`${AI_SERVICE_URL}/api/index`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        org_id: orgId,
        metadata,
      }),
    });
  } catch (error) {
    console.error('Failed to index metadata:', error);
  }
}
```

---

## 10. Checklist

- [ ] Database connection pool configured
- [ ] Authentication middleware implemented
- [ ] Rate limiting middleware added
- [ ] User routes implemented
- [ ] Org management routes implemented
- [ ] Salesforce OAuth flow complete
- [ ] Chat routes with AI service integration
- [ ] Error handling and logging
- [ ] Environment variables configured

---

## 11. Next Phase

After completing Phase 3:
1. Test all API endpoints
2. Verify OAuth flow works end-to-end
3. Test multi-tenant data isolation
4. Proceed to **Phase 4: Python AI Service**

---

## Document References

| Phase | Document |
|-------|----------|
| Previous | [Phase-2-Frontend-Development.md](./Phase-2-Frontend-Development.md) |
| Next | [Phase-4-Python-AI-Service.md](./Phase-4-Python-AI-Service.md) |
