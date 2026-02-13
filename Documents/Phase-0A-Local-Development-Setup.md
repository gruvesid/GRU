# Phase 0A: Local Development Setup

## Document Information
| Property | Value |
|----------|-------|
| Document | Phase 0A - Local Development Setup |
| Version | 1.0 |
| Priority | **START HERE FIRST** |
| Purpose | Get application running locally before cloud deployment |

---

## 1. Philosophy: Local First, Cloud Later

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                         DEVELOPMENT APPROACH                                     │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│   STEP 1: LOCAL DEVELOPMENT                                                     │
│   ┌─────────────────────────────────────────────────────────────────────────┐   │
│   │  • All services run on your machine                                      │   │
│   │  • Docker Compose for databases (PostgreSQL, Redis, ChromaDB)           │   │
│   │  • Hot reload for fast development                                       │   │
│   │  • Easy debugging                                                        │   │
│   │  • No cloud costs during development                                     │   │
│   └─────────────────────────────────────────────────────────────────────────┘   │
│                                      │                                           │
│                                      ▼                                           │
│   STEP 2: LOCAL DOCKER (All Containers)                                         │
│   ┌─────────────────────────────────────────────────────────────────────────┐   │
│   │  • Build Docker images for all services                                  │   │
│   │  • Run entire stack in Docker Compose                                    │   │
│   │  • Test production-like environment locally                              │   │
│   └─────────────────────────────────────────────────────────────────────────┘   │
│                                      │                                           │
│                                      ▼                                           │
│   STEP 3: CLOUD DEPLOYMENT                                                      │
│   ┌─────────────────────────────────────────────────────────────────────────┐   │
│   │  • Same Docker images → AWS/Azure/GCP                                    │   │
│   │  • Only change environment variables                                     │   │
│   │  • Minimal changes required                                              │   │
│   └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Prerequisites

### 2.1 Required Software

| Software | Version | Download Link | Purpose |
|----------|---------|---------------|---------|
| **Node.js** | 20.x LTS | https://nodejs.org | Frontend & API |
| **Python** | 3.11+ | https://python.org | AI Service |
| **Docker Desktop** | Latest | https://docker.com | Databases |
| **pnpm** | 8.x | `npm install -g pnpm` | Package manager |
| **Git** | Latest | https://git-scm.com | Version control |

### 2.2 Verify Installation

```bash
# Check all tools are installed
node --version      # Should show v20.x.x
python --version    # Should show Python 3.11.x
docker --version    # Should show Docker version 24.x.x
pnpm --version      # Should show 8.x.x
git --version       # Should show git version 2.x.x
```

### 2.3 Optional but Recommended

| Tool | Purpose |
|------|---------|
| VS Code | IDE with good TypeScript/Python support |
| Postman | API testing |
| TablePlus / DBeaver | Database GUI |

---

## 3. Project Structure

```
sf2d365-migration/
├── apps/
│   ├── web/                    # Next.js Frontend (Port 3000)
│   ├── api/                    # Node.js API Gateway (Port 4000)
│   └── ai-service/             # Python AI Service (Port 8000)
│
├── packages/
│   └── shared/                 # Shared TypeScript types
│
├── docker/
│   ├── docker-compose.dev.yml  # Local development (databases only)
│   ├── docker-compose.yml      # Full stack (all services)
│   └── init.sql                # Database initialization
│
├── .env.example                # Environment template
├── .env                        # Your local environment (git ignored)
├── package.json                # Root package.json
├── pnpm-workspace.yaml         # Monorepo config
└── turbo.json                  # Turborepo config
```

---

## 4. Step-by-Step Local Setup

### Step 1: Clone and Install

```bash
# Clone repository
git clone <repository-url> sf2d365-migration
cd sf2d365-migration

# Install Node.js dependencies
pnpm install

# Install Python dependencies
cd apps/ai-service
python -m venv venv

# Windows
venv\Scripts\activate
# Mac/Linux
source venv/bin/activate

pip install -r requirements.txt
cd ../..
```

### Step 2: Setup Environment Variables

```bash
# Copy example environment file
cp .env.example .env

# Edit .env with your values
```

**Minimal `.env` for local development:**

```env
# ============================================
# LOCAL DEVELOPMENT CONFIGURATION
# ============================================

# Application URLs
NODE_ENV=development
APP_URL=http://localhost:3000
API_URL=http://localhost:4000
AI_SERVICE_URL=http://localhost:8000

# Database (Docker)
DATABASE_URL=postgresql://sf2d365:sf2d365_local@localhost:5432/sf2d365

# Redis (Docker)
REDIS_URL=redis://localhost:6379

# Authentication
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=local-dev-secret-change-in-production

# Google OAuth (Get from Google Cloud Console)
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# JWT
JWT_SECRET=local-jwt-secret-32-characters!!

# Encryption Key (exactly 32 characters)
ENCRYPTION_KEY=local-encryption-key-32-chars!!

# OpenAI (Required for AI features)
OPENAI_API_KEY=sk-your-openai-api-key
OPENAI_CHAT_MODEL=gpt-4o
OPENAI_EMBEDDING_MODEL=text-embedding-3-small

# ChromaDB (Docker)
CHROMA_HOST=localhost
CHROMA_PORT=8001
```

### Step 3: Start Databases (Docker)

```bash
# Start PostgreSQL, Redis, ChromaDB
cd docker
docker compose -f docker-compose.dev.yml up -d

# Verify containers are running
docker ps

# Expected output:
# CONTAINER ID   IMAGE                    PORTS                    NAMES
# xxxx           postgres:16-alpine       0.0.0.0:5432->5432/tcp   sf2d365_postgres
# xxxx           redis:7-alpine           0.0.0.0:6379->6379/tcp   sf2d365_redis
# xxxx           chromadb/chroma:latest   0.0.0.0:8001->8000/tcp   sf2d365_chromadb
```

### Step 4: Initialize Database

```bash
# Run database migrations
cd apps/api
pnpm db:migrate

# Or manually with psql
psql postgresql://sf2d365:sf2d365_local@localhost:5432/sf2d365 -f ../docker/init.sql
```

### Step 5: Start All Services

**Option A: Run in separate terminals (Recommended for development)**

```bash
# Terminal 1: Frontend (Next.js)
cd apps/web
pnpm dev
# Running on http://localhost:3000

# Terminal 2: API Gateway (Node.js)
cd apps/api
pnpm dev
# Running on http://localhost:4000

# Terminal 3: AI Service (Python)
cd apps/ai-service
source venv/bin/activate  # or venv\Scripts\activate on Windows
python -m uvicorn app.main:app --reload --port 8000
# Running on http://localhost:8000
```

**Option B: Run all with Turborepo**

```bash
# From root directory
pnpm dev

# This starts all Node.js services
# Note: Python service must be started separately
```

### Step 6: Verify Everything Works

```bash
# Check Frontend
curl http://localhost:3000
# Should return HTML

# Check API
curl http://localhost:4000/health
# Should return: {"status":"healthy"}

# Check AI Service
curl http://localhost:8000/health
# Should return: {"status":"healthy","service":"ai-service"}

# Check Database
docker exec sf2d365_postgres psql -U sf2d365 -c "SELECT 1"
# Should return: 1
```

---

## 5. Docker Compose for Local Development

### 5.1 Databases Only (Development Mode)

Create `docker/docker-compose.dev.yml`:

```yaml
version: '3.8'

name: sf2d365-dev

services:
  # PostgreSQL Database
  postgres:
    image: postgres:16-alpine
    container_name: sf2d365_postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: sf2d365
      POSTGRES_PASSWORD: sf2d365_local
      POSTGRES_DB: sf2d365
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./init.sql:/docker-entrypoint-initdb.d/init.sql
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U sf2d365"]
      interval: 10s
      timeout: 5s
      retries: 5

  # Redis Cache
  redis:
    image: redis:7-alpine
    container_name: sf2d365_redis
    restart: unless-stopped
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  # ChromaDB Vector Store
  chromadb:
    image: chromadb/chroma:latest
    container_name: sf2d365_chromadb
    restart: unless-stopped
    volumes:
      - chroma_data:/chroma/chroma
    ports:
      - "8001:8000"
    environment:
      - ANONYMIZED_TELEMETRY=False
      - ALLOW_RESET=True

volumes:
  postgres_data:
  redis_data:
  chroma_data:

networks:
  default:
    name: sf2d365_network
```

### 5.2 Useful Docker Commands

```bash
# Start databases
docker compose -f docker-compose.dev.yml up -d

# Stop databases
docker compose -f docker-compose.dev.yml down

# View logs
docker compose -f docker-compose.dev.yml logs -f

# Reset databases (delete all data)
docker compose -f docker-compose.dev.yml down -v

# Restart specific service
docker compose -f docker-compose.dev.yml restart postgres
```

---

## 6. Development Scripts

### 6.1 Root `package.json` Scripts

```json
{
  "scripts": {
    "dev": "turbo run dev",
    "dev:web": "turbo run dev --filter=web",
    "dev:api": "turbo run dev --filter=api",
    "build": "turbo run build",
    "test": "turbo run test",
    
    "docker:dev": "docker compose -f docker/docker-compose.dev.yml up -d",
    "docker:stop": "docker compose -f docker/docker-compose.dev.yml down",
    "docker:logs": "docker compose -f docker/docker-compose.dev.yml logs -f",
    "docker:reset": "docker compose -f docker/docker-compose.dev.yml down -v",
    
    "db:migrate": "cd apps/api && pnpm db:migrate",
    "db:seed": "cd apps/api && pnpm db:seed",
    
    "clean": "rm -rf node_modules apps/*/node_modules apps/*/.next apps/*/dist",
    "fresh": "pnpm clean && pnpm install && pnpm docker:reset && pnpm docker:dev"
  }
}
```

### 6.2 Python AI Service Scripts

Create `apps/ai-service/scripts/` folder:

**`start-dev.sh` (Mac/Linux):**
```bash
#!/bin/bash
cd "$(dirname "$0")/.."
source venv/bin/activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

**`start-dev.bat` (Windows):**
```batch
@echo off
cd /d "%~dp0.."
call venv\Scripts\activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

---

## 7. Local Development Workflow

### 7.1 Daily Development Flow

```bash
# 1. Start databases (if not running)
pnpm docker:dev

# 2. Start services (3 terminals)
# Terminal 1
cd apps/web && pnpm dev

# Terminal 2
cd apps/api && pnpm dev

# Terminal 3
cd apps/ai-service && source venv/bin/activate && python -m uvicorn app.main:app --reload --port 8000

# 3. Open browser
# Frontend: http://localhost:3000
# API Docs: http://localhost:8000/docs (FastAPI Swagger)
```

### 7.2 After Code Changes

| Service | Hot Reload? | Action |
|---------|-------------|--------|
| Next.js (web) | ✅ Yes | Auto-refreshes |
| Hono.js (api) | ✅ Yes | Auto-restarts (with tsx watch) |
| FastAPI (ai-service) | ✅ Yes | Auto-restarts (with --reload) |

### 7.3 After Database Schema Changes

```bash
# Update init.sql
# Then reset database
pnpm docker:reset
pnpm docker:dev
pnpm db:migrate
```

---

## 8. Testing Locally

### 8.1 Test API Endpoints

```bash
# Health checks
curl http://localhost:4000/health
curl http://localhost:8000/health

# Test AI chat (after authentication)
curl -X POST http://localhost:4000/api/chat \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <your-jwt-token>" \
  -d '{"message": "How many objects are in my org?", "orgId": "<org-id>"}'
```

### 8.2 Test with Postman

Import this collection for testing:

```json
{
  "info": { "name": "SF2D365 Local API" },
  "variable": [
    { "key": "baseUrl", "value": "http://localhost:4000" },
    { "key": "aiUrl", "value": "http://localhost:8000" }
  ],
  "item": [
    {
      "name": "Health Check - API",
      "request": {
        "method": "GET",
        "url": "{{baseUrl}}/health"
      }
    },
    {
      "name": "Health Check - AI",
      "request": {
        "method": "GET",
        "url": "{{aiUrl}}/health"
      }
    }
  ]
}
```

---

## 9. Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| Port already in use | `npx kill-port 3000 4000 8000` |
| Database connection failed | Check Docker is running: `docker ps` |
| Python venv issues | Delete `venv` folder and recreate |
| Node modules issues | `pnpm clean && pnpm install` |
| ChromaDB issues | `docker compose restart chromadb` |

### Reset Everything

```bash
# Nuclear option - reset everything
pnpm clean
pnpm docker:reset
pnpm install
pnpm docker:dev
pnpm db:migrate
```

---

## 10. Transitioning to Cloud

### What Changes for Cloud Deployment

| Component | Local | Cloud | Change Required |
|-----------|-------|-------|-----------------|
| PostgreSQL | Docker | AWS RDS / Azure SQL | Change `DATABASE_URL` |
| Redis | Docker | AWS ElastiCache / Azure Cache | Change `REDIS_URL` |
| ChromaDB | Docker | Managed or Self-hosted | Change `CHROMA_HOST` |
| Frontend | localhost:3000 | Vercel / AWS | Deploy Docker image |
| API | localhost:4000 | AWS ECS / Azure | Deploy Docker image |
| AI Service | localhost:8000 | AWS ECS / Azure | Deploy Docker image |

### Cloud Environment Variables

```env
# Production .env (example for AWS)
NODE_ENV=production
APP_URL=https://app.yourcompany.com
API_URL=https://api.yourcompany.com

# AWS RDS
DATABASE_URL=postgresql://user:pass@rds-instance.aws.com:5432/sf2d365

# AWS ElastiCache
REDIS_URL=redis://elasticache-instance.aws.com:6379

# OpenAI (same key)
OPENAI_API_KEY=sk-your-openai-api-key
```

### Same Docker Images

```bash
# Build images locally
docker build -t sf2d365-web ./apps/web
docker build -t sf2d365-api ./apps/api
docker build -t sf2d365-ai ./apps/ai-service

# Push to registry (ECR, ACR, etc.)
docker tag sf2d365-web:latest your-registry.com/sf2d365-web:latest
docker push your-registry.com/sf2d365-web:latest

# Deploy same images to cloud
# Only environment variables change!
```

---

## 11. Quick Reference

### Start Development

```bash
# One-time setup
git clone <repo>
cd sf2d365-migration
pnpm install
cp .env.example .env  # Edit with your values
pnpm docker:dev

# Daily start
pnpm docker:dev       # Start databases
pnpm dev              # Start Node.js services
# + Start Python AI service in separate terminal
```

### URLs

| Service | Local URL |
|---------|-----------|
| Frontend | http://localhost:3000 |
| API | http://localhost:4000 |
| AI Service | http://localhost:8000 |
| AI Docs (Swagger) | http://localhost:8000/docs |
| PostgreSQL | localhost:5432 |
| Redis | localhost:6379 |
| ChromaDB | localhost:8001 |

---

## 12. Checklist

- [ ] Node.js 20.x installed
- [ ] Python 3.11+ installed
- [ ] Docker Desktop installed and running
- [ ] pnpm installed
- [ ] Repository cloned
- [ ] Dependencies installed (`pnpm install`)
- [ ] Python venv created and activated
- [ ] Python dependencies installed
- [ ] `.env` file configured
- [ ] Docker databases running
- [ ] Database initialized
- [ ] All 3 services starting without errors
- [ ] Health checks passing

---

## Document References

| Phase | Document |
|-------|----------|
| Next | [Phase-0-Overview-Architecture.md](./Phase-0-Overview-Architecture.md) |
| Related | [Phase-6-Deployment.md](./Phase-6-Deployment.md) |

