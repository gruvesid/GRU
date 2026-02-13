# Phase 0: Project Overview & Architecture

## Document Information
| Property | Value |
|----------|-------|
| Document | Phase 0 - Overview & Architecture |
| Version | 1.0 |
| Created | January 2026 |
| Status | Planning |

---

## 1. Project Overview

### 1.1 Project Name
**SF2D365 Migration Assistant** - A multi-tenant SaaS application for migrating Salesforce metadata and code to Microsoft Dynamics 365.

### 1.2 Project Goals
1. Allow multiple users to sign up and login via Google OAuth
2. Each user can connect their own Salesforce org using OAuth credentials
3. Extract and analyze Salesforce metadata (Objects, Fields, Apex, Flows, etc.)
4. Provide AI-powered migration assistance and code conversion
5. Convert Apex code to C# Plugins for Dynamics 365
6. Generate comprehensive migration plans

### 1.3 Key Features
| Feature | Description |
|---------|-------------|
| Multi-tenant | Multiple users, isolated data per user |
| Google OAuth | Secure login via Google accounts |
| Salesforce OAuth | Connect any Salesforce org with client credentials |
| RAG-based Chat | AI assistant with context from user's metadata |
| Code Migration | Apex to C# conversion with LLM |
| Migration Planning | Automated migration plan generation |

---

## 2. Technology Stack (Hybrid Architecture)

### 2.1 Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           HYBRID ARCHITECTURE                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │                         FRONTEND LAYER                               │   │
│   │                                                                      │   │
│   │   ┌────────────────────────────────────────────────────────────┐    │   │
│   │   │                    Next.js 14 (React)                       │    │   │
│   │   │  • Google OAuth Login                                       │    │   │
│   │   │  • Dashboard & Chat UI                                      │    │   │
│   │   │  • Salesforce Connection UI                                 │    │   │
│   │   │  • Migration Reports                                        │    │   │
│   │   │  Port: 3000                                                 │    │   │
│   │   └────────────────────────────────────────────────────────────┘    │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
│                                      │                                       │
│                                      ▼                                       │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │                         API GATEWAY LAYER                            │   │
│   │                                                                      │   │
│   │   ┌────────────────────────────────────────────────────────────┐    │   │
│   │   │                 Hono.js / Express API                       │    │   │
│   │   │  • Authentication middleware (JWT)                          │    │   │
│   │   │  • User management                                          │    │   │
│   │   │  • Salesforce OAuth flow                                    │    │   │
│   │   │  • Metadata extraction                                      │    │   │
│   │   │  • Route to AI service                                      │    │   │
│   │   │  Port: 4000                                                 │    │   │
│   │   └────────────────────────────────────────────────────────────┘    │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
│                          │                    │                              │
│                          ▼                    ▼                              │
│   ┌──────────────────────────────┐  ┌──────────────────────────────────┐   │
│   │       DATA LAYER             │  │       AI SERVICE LAYER            │   │
│   │                              │  │                                   │   │
│   │  ┌────────────────────────┐  │  │  ┌─────────────────────────────┐ │   │
│   │  │     PostgreSQL         │  │  │  │     Python FastAPI          │ │   │
│   │  │  • Users table         │  │  │  │  • LangChain RAG            │ │   │
│   │  │  • Orgs table          │  │  │  │  • Code conversion          │ │   │
│   │  │  • Metadata table      │  │  │  │  • ChromaDB vectors         │ │   │
│   │  │  • Chat sessions       │  │  │  │  • OpenAI integration       │ │   │
│   │  └────────────────────────┘  │  │  │  Port: 8000                 │ │   │
│   │                              │  │  └─────────────────────────────┘ │   │
│   │  ┌────────────────────────┐  │  │                                   │   │
│   │  │       Redis            │  │  │  ┌─────────────────────────────┐ │   │
│   │  │  • Session cache       │  │  │  │     ChromaDB                │ │   │
│   │  │  • Rate limiting       │  │  │  │  • Vector embeddings        │ │   │
│   │  └────────────────────────┘  │  │  │  • Per-tenant isolation     │ │   │
│   │                              │  │  └─────────────────────────────┘ │   │
│   └──────────────────────────────┘  └──────────────────────────────────┘   │
│                                                                              │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │                     EXTERNAL SERVICES                                │   │
│   │                                                                      │   │
│   │   ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                 │   │
│   │   │   Google    │  │  Salesforce │  │   OpenAI    │                 │   │
│   │   │   OAuth     │  │    API      │  │    API      │                 │   │
│   │   └─────────────┘  └─────────────┘  └─────────────┘                 │   │
│   │                                                                      │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Technology Stack Summary

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Frontend** | Next.js 14 + React 18 + TypeScript | Web application UI |
| **Styling** | Tailwind CSS + shadcn/ui | Modern responsive design |
| **API Gateway** | Hono.js + Node.js | REST API, auth, routing |
| **AI Service** | Python + FastAPI | RAG, LLM, code conversion |
| **RAG Framework** | LangChain | Retrieval augmented generation |
| **Vector Store** | ChromaDB | Embeddings storage per tenant |
| **Database** | PostgreSQL | Multi-tenant data storage |
| **Cache** | Redis | Sessions, rate limiting |
| **Authentication** | NextAuth.js + JWT | Google OAuth, session management |
| **Containerization** | Docker + Docker Compose | Development & deployment |

---

## 3. Multi-Tenancy Design

### 3.1 Tenant Isolation Strategy

```
┌─────────────────────────────────────────────────────────────────┐
│                    MULTI-TENANT DATA MODEL                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   User A (Tenant A)                User B (Tenant B)            │
│   ├── Salesforce Org 1             ├── Salesforce Org 3         │
│   │   ├── Metadata                 │   ├── Metadata             │
│   │   ├── Vectors (ChromaDB)       │   ├── Vectors (ChromaDB)   │
│   │   └── Chat Sessions            │   └── Chat Sessions        │
│   └── Salesforce Org 2             └── Salesforce Org 4         │
│       ├── Metadata                     ├── Metadata             │
│       ├── Vectors (ChromaDB)           ├── Vectors (ChromaDB)   │
│       └── Chat Sessions                └── Chat Sessions        │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 Data Isolation

| Data Type | Isolation Method |
|-----------|-----------------|
| User Data | Separate rows with `user_id` FK |
| Org Data | Separate rows with `org_id` FK |
| Metadata | JSON per org |
| Vectors | Separate ChromaDB collections per org |
| Chat History | Filtered by `user_id` + `org_id` |

---

## 4. Authentication Flow

### 4.1 Google OAuth Flow

```
┌────────┐     ┌────────────┐     ┌────────────┐     ┌────────────┐
│  User  │     │  Next.js   │     │  Google    │     │  API       │
│        │     │  Frontend  │     │  OAuth     │     │  Backend   │
└───┬────┘     └─────┬──────┘     └─────┬──────┘     └─────┬──────┘
    │                │                   │                  │
    │  Click Login   │                   │                  │
    │───────────────►│                   │                  │
    │                │                   │                  │
    │                │  Redirect to      │                  │
    │                │  Google OAuth     │                  │
    │                │──────────────────►│                  │
    │                │                   │                  │
    │                │◄──────────────────│                  │
    │                │  Auth Code        │                  │
    │                │                   │                  │
    │                │                   │  Exchange Code   │
    │                │                   │  for Token       │
    │                │──────────────────────────────────────►│
    │                │                   │                  │
    │                │◄──────────────────────────────────────│
    │                │                   │  JWT Token       │
    │                │                   │                  │
    │◄───────────────│                   │                  │
    │  Logged In     │                   │                  │
    │  (Dashboard)   │                   │                  │
```

### 4.2 Salesforce OAuth Flow

```
┌────────┐     ┌────────────┐     ┌────────────┐     ┌────────────┐
│  User  │     │  Frontend  │     │  Backend   │     │ Salesforce │
└───┬────┘     └─────┬──────┘     └─────┬──────┘     └─────┬──────┘
    │                │                   │                  │
    │  Enter Client  │                   │                  │
    │  ID & Secret   │                   │                  │
    │───────────────►│                   │                  │
    │                │                   │                  │
    │                │  Save credentials │                  │
    │                │  & Start OAuth    │                  │
    │                │──────────────────►│                  │
    │                │                   │                  │
    │                │                   │  Auth Request    │
    │                │                   │─────────────────►│
    │                │                   │                  │
    │◄───────────────│◄──────────────────│◄─────────────────│
    │  Salesforce    │  Redirect to SF   │  OAuth Page      │
    │  Login Page    │                   │                  │
    │                │                   │                  │
    │  User Logs In  │                   │                  │
    │───────────────►│                   │                  │
    │                │                   │                  │
    │                │                   │◄─────────────────│
    │                │                   │  Auth Code       │
    │                │                   │                  │
    │                │                   │  Exchange for    │
    │                │                   │  Access Token    │
    │                │                   │─────────────────►│
    │                │                   │                  │
    │                │                   │◄─────────────────│
    │                │◄──────────────────│  Token + Refresh │
    │                │  Org Connected    │                  │
    │◄───────────────│                   │                  │
    │  Success       │                   │                  │
```

---

## 5. Phase Breakdown

| Phase | Document | Description | Dependencies |
|-------|----------|-------------|--------------|
| **Phase 1** | Authentication & Multi-tenancy | Google OAuth, user management, database schema | None |
| **Phase 2** | Frontend Development | Login page, dashboard, chat UI, Salesforce connection | Phase 1 |
| **Phase 3** | Backend API | REST endpoints, auth middleware, Salesforce OAuth | Phase 1 |
| **Phase 4** | Python AI Service | FastAPI, LangChain, RAG, code conversion | Phase 1, 3 |
| **Phase 5** | Salesforce Integration | Metadata extraction, vector indexing | Phase 3, 4 |
| **Phase 6** | Deployment | Docker, CI/CD, production setup | All phases |

---

## 6. Project Structure

```
sf2d365-migration/
├── apps/
│   ├── web/                    # Next.js Frontend
│   │   ├── src/
│   │   │   ├── app/           # App router pages
│   │   │   │   ├── (auth)/    # Auth pages (login)
│   │   │   │   ├── (app)/     # Protected app pages
│   │   │   │   └── api/       # API routes (NextAuth)
│   │   │   ├── components/    # React components
│   │   │   ├── lib/           # Utilities
│   │   │   └── hooks/         # Custom hooks
│   │   └── package.json
│   │
│   ├── api/                    # Node.js API Gateway
│   │   ├── src/
│   │   │   ├── routes/        # API routes
│   │   │   ├── middleware/    # Auth, validation
│   │   │   ├── services/      # Business logic
│   │   │   └── index.ts       # Entry point
│   │   └── package.json
│   │
│   └── ai-service/             # Python AI Service
│       ├── app/
│       │   ├── api/           # FastAPI routes
│       │   ├── services/      # LangChain, RAG
│       │   ├── models/        # Pydantic models
│       │   └── main.py        # Entry point
│       ├── requirements.txt
│       └── Dockerfile
│
├── packages/
│   └── shared/                 # Shared types & utilities
│
├── docker/
│   ├── docker-compose.yml      # All services
│   ├── docker-compose.dev.yml  # Development
│   └── docker-compose.prod.yml # Production
│
├── docs/                       # Documentation
│   ├── Phase-0-Overview.md
│   ├── Phase-1-Auth.md
│   ├── Phase-2-Frontend.md
│   ├── Phase-3-Backend.md
│   ├── Phase-4-AI-Service.md
│   ├── Phase-5-Salesforce.md
│   └── Phase-6-Deployment.md
│
├── package.json                # Root package
├── pnpm-workspace.yaml         # Monorepo config
├── turbo.json                  # Turborepo config
└── README.md
```

---

## 7. Environment Variables

```env
# Application
NODE_ENV=development
APP_URL=http://localhost:3000
API_URL=http://localhost:4000

# Database
DATABASE_URL=postgresql://user:pass@localhost:5432/sf2d365

# Redis
REDIS_URL=redis://localhost:6379

# Google OAuth
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# JWT
JWT_SECRET=your-jwt-secret-key
JWT_EXPIRES_IN=7d

# OpenAI
OPENAI_API_KEY=your-openai-api-key
OPENAI_CHAT_MODEL=gpt-4o
OPENAI_EMBEDDING_MODEL=text-embedding-3-small

# Python AI Service
AI_SERVICE_URL=http://localhost:8000

# Encryption (for storing SF credentials)
ENCRYPTION_KEY=32-byte-encryption-key
```

---

## 8. Next Steps

1. **Read Phase 1 Document**: Set up authentication and multi-tenancy
2. **Set up development environment**: Install dependencies
3. **Create database schema**: PostgreSQL tables
4. **Implement Google OAuth**: NextAuth.js configuration

---

## Document References

| Phase | Document |
|-------|----------|
| Phase 1 | [Phase-1-Authentication-MultiTenancy.md](./Phase-1-Authentication-MultiTenancy.md) |
| Phase 2 | [Phase-2-Frontend-Development.md](./Phase-2-Frontend-Development.md) |
| Phase 3 | [Phase-3-Backend-API.md](./Phase-3-Backend-API.md) |
| Phase 4 | [Phase-4-Python-AI-Service.md](./Phase-4-Python-AI-Service.md) |
| Phase 5 | [Phase-5-Salesforce-Integration.md](./Phase-5-Salesforce-Integration.md) |
| Phase 6 | [Phase-6-Deployment.md](./Phase-6-Deployment.md) |
