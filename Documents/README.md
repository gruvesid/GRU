# SF2D365 Migration Assistant - Technical Documentation

## Project Overview

A multi-tenant SaaS application for migrating Salesforce metadata and Apex code to Microsoft Dynamics 365, featuring:
- Google OAuth authentication
- User-provided Salesforce credentials (per-tenant)
- AI-powered RAG chat assistant
- Automatic Apex to C# code conversion

---

## Technology Stack (Hybrid Architecture)

| Component | Technology |
|-----------|------------|
| Frontend | Next.js 14, React 18, TypeScript, Tailwind CSS |
| API Gateway | Node.js, Hono.js |
| AI Service | Python, FastAPI, LangChain |
| Vector Store | ChromaDB |
| Database | PostgreSQL |
| Cache | Redis |
| Authentication | NextAuth.js, Google OAuth |
| Deployment | Docker, Nginx |

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENT                                │
│                    (Web Browser)                             │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                    NGINX (Reverse Proxy)                     │
│                  • SSL Termination                           │
│                  • Rate Limiting                             │
└────────────────────────┬────────────────────────────────────┘
                         │
            ┌────────────┼────────────┐
            ▼            │            ▼
┌───────────────┐        │   ┌───────────────┐
│   Next.js     │        │   │   Hono.js     │
│   Frontend    │        │   │   API         │
│   Port: 3000  │        │   │   Port: 4000  │
└───────────────┘        │   └───────┬───────┘
                         │           │
                         │           ▼
                         │   ┌───────────────┐
                         │   │   FastAPI     │
                         │   │   AI Service  │
                         │   │   Port: 8000  │
                         │   └───────┬───────┘
                         │           │
            ┌────────────┼───────────┼────────────┐
            ▼            ▼           ▼            ▼
┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│ PostgreSQL  │  │   Redis     │  │  ChromaDB   │
│ Port: 5432  │  │ Port: 6379  │  │ Port: 8001  │
└─────────────┘  └─────────────┘  └─────────────┘
```

---

## ⚠️ Important: Local First Approach

**This application is designed to run locally first, then deploy to cloud.**

1. Start with **Phase 0A** to set up local development
2. Get everything running on your machine
3. Only then deploy to cloud (Phase 6)

---

## Document Index

| Phase | Document | Description |
|-------|----------|-------------|
| **0A** | [Phase-0A-Local-Development-Setup.md](./Phase-0A-Local-Development-Setup.md) | **⭐ START HERE - Local setup guide** |
| 0 | [Phase-0-Overview-Architecture.md](./Phase-0-Overview-Architecture.md) | Project overview, architecture, tech stack |
| 1 | [Phase-1-Authentication-MultiTenancy.md](./Phase-1-Authentication-MultiTenancy.md) | Google OAuth, user management, database schema |
| 2 | [Phase-2-Frontend-Development.md](./Phase-2-Frontend-Development.md) | Next.js pages, components, chat UI |
| **2A** | [Phase-2A-Admin-Panel.md](./Phase-2A-Admin-Panel.md) | **Admin dashboard, user management, approval workflow** |
| 3 | [Phase-3-Backend-API.md](./Phase-3-Backend-API.md) | Hono.js API, auth middleware, routes |
| 4 | [Phase-4-Python-AI-Service.md](./Phase-4-Python-AI-Service.md) | FastAPI, LangChain RAG, code conversion |
| **4A** | [Phase-4A-Migration-Knowledge-Base.md](./Phase-4A-Migration-Knowledge-Base.md) | **SF to D365 mappings, Apex to C# conversion** |
| **4B** | [Phase-4B-Document-Learning-Architecture.md](./Phase-4B-Document-Learning-Architecture.md) | **PDF upload, document learning, multi-source RAG** |
| 5 | [Phase-5-Salesforce-Integration.md](./Phase-5-Salesforce-Integration.md) | OAuth flow, metadata extraction |
| 6 | [Phase-6-Deployment.md](./Phase-6-Deployment.md) | Docker, CI/CD, production setup |
| **7** | [Phase-7-Multi-CRM-Architecture.md](./Phase-7-Multi-CRM-Architecture.md) | **Multi-target CRM support (HubSpot, Zoho, etc.)** |

---

## Implementation Order

```
Phase 1: Authentication & Multi-tenancy
    │
    ├── Set up PostgreSQL database
    ├── Create tables (users, orgs, etc.)
    ├── Configure NextAuth.js
    └── Implement JWT validation
    
    ▼
Phase 2: Frontend Development
    │
    ├── Login page with Google OAuth
    ├── Dashboard layout
    ├── Salesforce connection form
    └── Chat interface
    
    ▼
Phase 3: Backend API
    │
    ├── Auth middleware
    ├── User/Org routes
    ├── Salesforce OAuth handler
    └── Chat API endpoints
    
    ▼
Phase 4: Python AI Service
    │
    ├── FastAPI setup
    ├── ChromaDB vector store
    ├── LangChain RAG pipeline
    └── Apex to C# converter
    
    ▼
Phase 5: Salesforce Integration
    │
    ├── Salesforce API client
    ├── Metadata extraction
    ├── Vector indexing
    └── Status tracking
    
    ▼
Phase 6: Deployment
    │
    ├── Docker configuration
    ├── Nginx setup
    ├── CI/CD pipeline
    └── Production deployment
```

---

## Quick Start

### Prerequisites

- Node.js 20+
- Python 3.11+
- Docker & Docker Compose
- pnpm
- Google Cloud Console account (for OAuth)
- OpenAI API key

### Development Setup

```bash
# Clone repository
git clone <repository-url>
cd sf2d365

# Install dependencies
pnpm install

# Start infrastructure (PostgreSQL, Redis, ChromaDB)
cd docker
docker compose -f docker-compose.dev.yml up -d
cd ..

# Set up environment
cp .env.example .env
# Edit .env with your credentials

# Run database migrations
pnpm db:migrate

# Start all services
pnpm dev
```

### Access Points

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| API | http://localhost:4000 |
| AI Service | http://localhost:8000 |
| API Docs | http://localhost:8000/docs |

---

## Key Features

### 1. Multi-Tenant Architecture
- Each user has isolated data
- Separate Salesforce credentials per org
- Tenant-specific vector indexes

### 2. Google OAuth Login
- Secure authentication via Google
- JWT tokens for API authorization
- Session management with Redis

### 3. Salesforce Connection
- Users provide their own Connected App credentials
- OAuth 2.0 flow for authorization
- Secure credential storage (encrypted)

### 4. AI-Powered Migration
- RAG-based chat for metadata questions
- Automatic Apex to C# conversion
- Migration planning assistance

---

## Security Considerations

- All Salesforce credentials are AES-256 encrypted
- HTTPS required in production
- Rate limiting on API endpoints
- JWT tokens with expiration
- CORS configured for frontend only

---

## Support

For questions or issues, please refer to:
1. Individual phase documents for detailed implementation
2. Code comments for specific logic
3. Environment variable documentation in `.env.example`
