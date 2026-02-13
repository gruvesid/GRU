# Phase 1: Authentication & Multi-Tenancy

## Document Information
| Property | Value |
|----------|-------|
| Document | Phase 1 - Authentication & Multi-Tenancy |
| Version | 1.0 |
| Prerequisites | Phase 0 - Overview |
| Estimated Time | 2-3 days |

---

## 1. Overview

This phase implements:
- Google OAuth authentication
- User management
- Multi-tenant database schema
- JWT token handling
- Session management with Redis

---

## 2. Database Schema

### 2.1 PostgreSQL Setup

```sql
-- Create database
CREATE DATABASE sf2d365;

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
```

### 2.2 Users Table

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    avatar_url TEXT,
    google_id VARCHAR(255) UNIQUE,
    
    -- Subscription/Plan
    plan VARCHAR(50) DEFAULT 'free',  -- free, pro, enterprise
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_login_at TIMESTAMP WITH TIME ZONE,
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    email_verified BOOLEAN DEFAULT false
);

-- Index for faster lookups
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_google_id ON users(google_id);
```

### 2.3 Salesforce Orgs Table

```sql
CREATE TABLE salesforce_orgs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Org Info
    org_id VARCHAR(255) NOT NULL,
    org_name VARCHAR(255),
    instance_url TEXT NOT NULL,
    
    -- OAuth Credentials (encrypted)
    client_id_encrypted TEXT NOT NULL,
    client_secret_encrypted TEXT NOT NULL,
    access_token_encrypted TEXT,
    refresh_token_encrypted TEXT,
    
    -- User Info
    sf_user_id VARCHAR(255),
    sf_username VARCHAR(255),
    
    -- Status
    connection_status VARCHAR(50) DEFAULT 'pending',  -- pending, connected, error, expired
    last_sync_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    
    -- Metadata extraction status
    metadata_status VARCHAR(50) DEFAULT 'pending',  -- pending, extracting, completed, error
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Unique constraint per user
    UNIQUE(user_id, org_id)
);

-- Indexes
CREATE INDEX idx_sf_orgs_user_id ON salesforce_orgs(user_id);
CREATE INDEX idx_sf_orgs_org_id ON salesforce_orgs(org_id);
```

### 2.4 Metadata Storage Table

```sql
CREATE TABLE org_metadata (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    org_id UUID NOT NULL REFERENCES salesforce_orgs(id) ON DELETE CASCADE,
    
    -- Metadata JSON
    metadata_json JSONB NOT NULL,
    
    -- Stats
    object_count INTEGER DEFAULT 0,
    field_count INTEGER DEFAULT 0,
    apex_class_count INTEGER DEFAULT 0,
    trigger_count INTEGER DEFAULT 0,
    flow_count INTEGER DEFAULT 0,
    
    -- Timestamps
    extracted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Only one metadata per org (replace on re-extract)
    UNIQUE(org_id)
);

-- Index for JSONB queries
CREATE INDEX idx_metadata_json ON org_metadata USING GIN(metadata_json);
```

### 2.5 Chat Sessions Table

```sql
CREATE TABLE chat_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES salesforce_orgs(id) ON DELETE CASCADE,
    
    title VARCHAR(255) DEFAULT 'New Chat',
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_chat_sessions_user ON chat_sessions(user_id);
CREATE INDEX idx_chat_sessions_org ON chat_sessions(org_id);
```

### 2.6 Chat Messages Table

```sql
CREATE TABLE chat_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    
    role VARCHAR(50) NOT NULL,  -- user, assistant, system
    content TEXT NOT NULL,
    
    -- Sources used for the response
    sources JSONB,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_chat_messages_session ON chat_messages(session_id);
CREATE INDEX idx_chat_messages_created ON chat_messages(created_at);
```

### 2.7 Audit Log Table

```sql
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    
    action VARCHAR(100) NOT NULL,  -- login, logout, connect_org, extract_metadata, etc.
    resource_type VARCHAR(100),     -- user, org, chat, etc.
    resource_id UUID,
    
    details JSONB,
    ip_address INET,
    user_agent TEXT,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at);
```

---

## 3. Next.js Authentication Setup

### 3.1 Install Dependencies

```bash
cd apps/web
pnpm add next-auth @auth/prisma-adapter
pnpm add @prisma/client prisma
```

### 3.2 NextAuth Configuration

Create `apps/web/src/app/api/auth/[...nextauth]/route.ts`:

```typescript
import NextAuth, { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],
  
  callbacks: {
    async session({ session, user }) {
      // Add user ID to session
      if (session.user) {
        session.user.id = user.id;
      }
      return session;
    },
    
    async signIn({ user, account, profile }) {
      // Update last login
      if (user.id) {
        await prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });
      }
      return true;
    },
  },
  
  pages: {
    signIn: '/login',
    error: '/login',
  },
  
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  
  secret: process.env.NEXTAUTH_SECRET,
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
```

### 3.3 Session Provider

Create `apps/web/src/providers/session-provider.tsx`:

```typescript
'use client';

import { SessionProvider as NextAuthSessionProvider } from 'next-auth/react';

interface Props {
  children: React.ReactNode;
}

export function SessionProvider({ children }: Props) {
  return (
    <NextAuthSessionProvider>
      {children}
    </NextAuthSessionProvider>
  );
}
```

### 3.4 Root Layout

Update `apps/web/src/app/layout.tsx`:

```typescript
import { SessionProvider } from '@/providers/session-provider';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <SessionProvider>
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
```

---

## 4. Login Page

Create `apps/web/src/app/(auth)/login/page.tsx`:

```typescript
'use client';

import { signIn, useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function LoginPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (session) {
      router.push('/dashboard');
    }
  }, [session, router]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800">
      <Card className="w-full max-w-md mx-4">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center">
            <svg
              className="w-8 h-8 text-primary"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 10V3L4 14h7v7l9-11h-7z"
              />
            </svg>
          </div>
          <CardTitle className="text-2xl font-bold">SF2D365 Migration</CardTitle>
          <CardDescription>
            Migrate your Salesforce metadata to Dynamics 365 with AI assistance
          </CardDescription>
        </CardHeader>
        
        <CardContent className="space-y-4">
          <Button
            onClick={() => signIn('google', { callbackUrl: '/dashboard' })}
            className="w-full"
            size="lg"
          >
            <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Continue with Google
          </Button>
          
          <p className="text-center text-sm text-muted-foreground">
            By continuing, you agree to our{' '}
            <a href="/terms" className="underline hover:text-primary">
              Terms of Service
            </a>{' '}
            and{' '}
            <a href="/privacy" className="underline hover:text-primary">
              Privacy Policy
            </a>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
```

---

## 5. Protected Routes Middleware

Create `apps/web/src/middleware.ts`:

```typescript
import { withAuth } from 'next-auth/middleware';
import { NextResponse } from 'next/server';

export default withAuth(
  function middleware(req) {
    // Additional middleware logic if needed
    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token,
    },
    pages: {
      signIn: '/login',
    },
  }
);

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/app/:path*',
    '/settings/:path*',
    '/api/protected/:path*',
  ],
};
```

---

## 6. Backend JWT Validation

### 6.1 Install Dependencies

```bash
cd apps/api
pnpm add jsonwebtoken @types/jsonwebtoken
pnpm add pg @types/pg
```

### 6.2 Auth Middleware

Create `apps/api/src/middleware/auth.ts`:

```typescript
import { Context, Next } from 'hono';
import jwt from 'jsonwebtoken';
import { pool } from '../services/database';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

declare module 'hono' {
  interface ContextVariableMap {
    user: AuthUser;
  }
}

export async function authMiddleware(c: Context, next: Next) {
  try {
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader?.startsWith('Bearer ')) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const token = authHeader.substring(7);
    
    // Verify JWT
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      sub: string;
      email: string;
      name: string;
    };
    
    // Get user from database
    const result = await pool.query(
      'SELECT id, email, name FROM users WHERE id = $1 AND is_active = true',
      [decoded.sub]
    );
    
    if (result.rows.length === 0) {
      return c.json({ error: 'User not found' }, 401);
    }
    
    c.set('user', result.rows[0]);
    
    await next();
  } catch (error) {
    console.error('Auth error:', error);
    return c.json({ error: 'Invalid token' }, 401);
  }
}
```

### 6.3 Database Connection Pool

Create `apps/api/src/services/database.ts`:

```typescript
import { Pool } from 'pg';

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Test connection
pool.query('SELECT NOW()', (err, res) => {
  if (err) {
    console.error('❌ Database connection failed:', err);
  } else {
    console.log('✅ Database connected:', res.rows[0].now);
  }
});
```

---

## 7. Encryption for Salesforce Credentials

Create `apps/api/src/utils/encryption.ts`:

```typescript
import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const TAG_LENGTH = 16;
const ENCODING = 'base64';

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY!;

if (!ENCRYPTION_KEY || ENCRYPTION_KEY.length !== 32) {
  throw new Error('ENCRYPTION_KEY must be exactly 32 characters');
}

export function encrypt(text: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY), iv);
  
  let encrypted = cipher.update(text, 'utf8', ENCODING);
  encrypted += cipher.final(ENCODING);
  
  const tag = cipher.getAuthTag();
  
  // Combine IV + Tag + Encrypted data
  return Buffer.concat([
    iv,
    tag,
    Buffer.from(encrypted, ENCODING),
  ]).toString(ENCODING);
}

export function decrypt(encryptedData: string): string {
  const buffer = Buffer.from(encryptedData, ENCODING);
  
  const iv = buffer.subarray(0, IV_LENGTH);
  const tag = buffer.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const encrypted = buffer.subarray(IV_LENGTH + TAG_LENGTH);
  
  const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY), iv);
  decipher.setAuthTag(tag);
  
  let decrypted = decipher.update(encrypted.toString(ENCODING), ENCODING, 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}
```

---

## 8. User Service

Create `apps/api/src/services/user.ts`:

```typescript
import { pool } from './database';

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  plan: string;
  createdAt: Date;
  lastLoginAt: Date | null;
}

export async function getUserById(id: string): Promise<User | null> {
  const result = await pool.query(
    `SELECT id, email, name, avatar_url, plan, created_at, last_login_at 
     FROM users WHERE id = $1`,
    [id]
  );
  
  if (result.rows.length === 0) return null;
  
  const row = result.rows[0];
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatar_url,
    plan: row.plan,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

export async function getUserOrgs(userId: string) {
  const result = await pool.query(
    `SELECT id, org_id, org_name, instance_url, connection_status, 
            metadata_status, last_sync_at, created_at
     FROM salesforce_orgs 
     WHERE user_id = $1 
     ORDER BY created_at DESC`,
    [userId]
  );
  
  return result.rows.map(row => ({
    id: row.id,
    orgId: row.org_id,
    orgName: row.org_name,
    instanceUrl: row.instance_url,
    connectionStatus: row.connection_status,
    metadataStatus: row.metadata_status,
    lastSyncAt: row.last_sync_at,
    createdAt: row.created_at,
  }));
}
```

---

## 9. Testing the Setup

### 9.1 Create Test Script

Create `apps/api/scripts/test-db.ts`:

```typescript
import { pool } from '../src/services/database';

async function testDatabase() {
  try {
    // Test connection
    const result = await pool.query('SELECT NOW()');
    console.log('✅ Database connected:', result.rows[0].now);
    
    // Test users table
    const tables = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
    `);
    console.log('📋 Tables:', tables.rows.map(r => r.table_name));
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await pool.end();
  }
}

testDatabase();
```

### 9.2 Run Database Migrations

```bash
# From project root
psql $DATABASE_URL -f apps/api/migrations/001_initial_schema.sql
```

---

## 10. Checklist

- [ ] PostgreSQL database created
- [ ] All tables created with migrations
- [ ] Environment variables configured
- [ ] NextAuth.js configured with Google provider
- [ ] Login page implemented
- [ ] Protected route middleware added
- [ ] Backend JWT validation middleware
- [ ] Encryption utilities for credentials
- [ ] User service for database queries
- [ ] Database connection tested

---

## 11. Next Phase

After completing Phase 1:
1. Verify Google OAuth login works
2. Verify users are created in database
3. Verify protected routes redirect to login
4. Proceed to **Phase 2: Frontend Development**

---

## Document References

| Phase | Document |
|-------|----------|
| Previous | [Phase-0-Overview-Architecture.md](./Phase-0-Overview-Architecture.md) |
| Next | [Phase-2-Frontend-Development.md](./Phase-2-Frontend-Development.md) |
