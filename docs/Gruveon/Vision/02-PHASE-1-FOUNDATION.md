# Phase 1 — Foundation

> **Phase:** 1 of 7 | **Name:** Foundation  
> **Effort:** 3 weeks | **Status:** Not Started  
> **Dependencies:** Core platform auth, file storage, database migrations

---

## Goal

Establish the core infrastructure for Vision: project management, file upload/storage, basic OCR text extraction, and the home dashboard. By the end of Phase 1, users can create projects, upload engineering diagrams, see extracted text, and navigate the Vision module.

---

## Deliverables

| # | Deliverable | Type |
|---|-------------|------|
| 1 | Vision database schema migration (core tables) | Backend |
| 2 | Project CRUD API endpoints | Backend |
| 3 | File upload with PDF-to-image conversion | Backend |
| 4 | Basic OCR text extraction (PaddleOCR) | AI Service |
| 5 | Vision home page with project list | Frontend |
| 6 | New Project creation wizard | Frontend |
| 7 | Project detail page (skeleton with tabs) | Frontend |
| 8 | Diagram viewer (basic image display) | Frontend |
| 9 | Navigation integration (sidebar link) | Frontend |

---

## 1. Database Schema — Core Tables

Create the following tables in the initial migration (added to `initVisionSchema` in `database.ts`):

```sql
-- Core project table
CREATE TABLE IF NOT EXISTS vision_projects (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    user_id         TEXT NOT NULL,
    name            TEXT NOT NULL,
    description     TEXT,
    diagram_type    TEXT NOT NULL DEFAULT 'generic',
    config          TEXT DEFAULT '{}',
    status          TEXT DEFAULT 'active',
    stats           TEXT DEFAULT '{}',
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at      DATETIME
);

-- Uploaded diagrams
CREATE TABLE IF NOT EXISTS vision_diagrams (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    project_id      TEXT NOT NULL REFERENCES vision_projects(id),
    filename        TEXT NOT NULL,
    original_name   TEXT NOT NULL,
    file_path       TEXT NOT NULL,
    file_size       INTEGER,
    mime_type       TEXT,
    width           INTEGER,
    height          INTEGER,
    page_number     INTEGER DEFAULT 1,
    thumbnail_path  TEXT,
    processing_status TEXT DEFAULT 'pending',
    processing_error TEXT,
    detection_count INTEGER DEFAULT 0,
    ocr_text        TEXT,
    metadata        TEXT DEFAULT '{}',
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_diagrams_project ON vision_diagrams(project_id);

-- Audit log (early, used from Phase 1)
CREATE TABLE IF NOT EXISTS vision_audit_log (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    project_id      TEXT REFERENCES vision_projects(id),
    user_id         TEXT NOT NULL,
    action          TEXT NOT NULL,
    entity_type     TEXT,
    entity_id       TEXT,
    details         TEXT DEFAULT '{}',
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

**Migration approach:** Add `initVisionSchema(db)` function in `database.ts`, called during server startup alongside existing `initSenseSchema`, `initPulseSchema`, etc.

---

## 2. Project CRUD API

### File: `apps/api/src/routes/vision.ts`

```typescript
// Endpoints implemented in Phase 1:

// GET    /v1/vision/home              → Dashboard metrics
// GET    /v1/vision/projects          → List projects (paginated, filtered)
// POST   /v1/vision/projects          → Create project
// GET    /v1/vision/projects/:id      → Project detail + stats
// PATCH  /v1/vision/projects/:id      → Update project
// DELETE /v1/vision/projects/:id      → Soft-delete
```

### Create Project Request Body
```json
{
    "name": "Refinery P&ID Review",
    "description": "Q2 2026 refinery expansion P&ID analysis",
    "diagram_type": "pid",
    "config": {
        "confidence_threshold": 0.5,
        "auto_process": true
    }
}
```

### Home Dashboard Response (`GET /v1/vision/home`)
```json
{
    "summary": {
        "total_projects": 12,
        "total_diagrams": 87,
        "total_detections": 4523,
        "total_estimated_value": 2450000.00,
        "processing_queue": 3
    },
    "recent_projects": [...],
    "processing_status": {
        "pending": 3,
        "processing": 1,
        "completed": 83,
        "failed": 0
    }
}
```

### Service: `apps/api/src/services/vision/projects.ts`

Handles:
- Project CRUD with soft-delete
- Stats aggregation (diagram count, detection count, estimated value)
- Audit logging on all mutations
- Input validation (name required, diagram_type from allowed list)

**Diagram types (initial set):**
| Type Key | Display Name | Description |
|----------|-------------|-------------|
| `pid` | P&ID | Piping & Instrumentation Diagrams |
| `electrical` | Electrical Schematic | Electrical wiring/panel diagrams |
| `structural` | Structural Drawing | Structural engineering drawings |
| `process_flow` | Process Flow Diagram | PFD / block flow diagrams |
| `mechanical` | Mechanical Drawing | Mechanical component drawings |
| `generic` | Generic Diagram | Any other diagram type |

---

## 3. File Upload & Storage

### Upload Endpoint: `POST /v1/vision/projects/:id/diagrams/upload`

**Accepts:** `multipart/form-data` with one or more files

**Processing pipeline:**
1. Validate file type (PDF, PNG, JPG, TIFF) and size (max 100MB)
2. Generate unique filename: `{projectId}/{uuid}.{ext}`
3. Store original file to configured storage (local FS or S3)
4. If PDF: convert each page to PNG using `pdf2image` (via AI service)
5. Generate thumbnail (300px wide)
6. Create `vision_diagrams` record(s)
7. If `config.auto_process` is true, queue for OCR processing
8. Return diagram record(s)

### Storage Configuration
```typescript
// Environment variables
VISION_STORAGE_TYPE=local          // 'local' | 's3'
VISION_STORAGE_PATH=./data/vision  // local path
VISION_S3_BUCKET=gruveon-vision    // S3 bucket name
VISION_S3_REGION=us-east-1
VISION_MAX_FILE_SIZE=104857600     // 100MB in bytes
```

### Service: `apps/api/src/services/vision/upload.ts`

```typescript
interface UploadResult {
    diagrams: Array<{
        id: string;
        filename: string;
        original_name: string;
        file_path: string;
        file_size: number;
        mime_type: string;
        page_number: number;
        processing_status: 'pending' | 'queued';
    }>;
    total_pages: number;
}
```

---

## 4. Basic OCR (AI Service)

### Endpoint: `POST /vision/ocr`

**File:** `apps/ai-service/app/api/vision_routes.py`

```python
@vision_router.post("/vision/ocr")
async def extract_text(request: VisionOCRRequest):
    """
    Extract text from a diagram image using PaddleOCR.
    Returns text regions with bounding boxes and confidence.
    """
    # 1. Download/load image from file_path or base64
    # 2. Pre-process: enhance contrast, convert to grayscale if needed
    # 3. Run PaddleOCR
    # 4. Return structured text regions
```

**Request:**
```json
{
    "image_url": "http://api:4001/v1/vision/projects/abc/diagrams/xyz/image",
    "image_base64": "...",  // alternative to URL
    "language": "en",
    "detect_tables": true,
    "regions": []           // optional: specific regions to OCR
}
```

**Response:**
```json
{
    "full_text": "FV-1001 CONTROL VALVE 3\" 150# ...",
    "regions": [
        {
            "text": "FV-1001",
            "confidence": 0.95,
            "bbox": [120, 340, 210, 365],
            "type": "tag"
        },
        {
            "text": "CONTROL VALVE",
            "confidence": 0.92,
            "bbox": [120, 370, 280, 390],
            "type": "label"
        }
    ],
    "title_block": {
        "drawing_number": "M422",
        "revision": "3",
        "title": "PIPING AND INSTRUMENTATION DIAGRAM",
        "job_number": "KBR"
    },
    "processing_time_ms": 1200
}
```

### Python Dependencies (added to `requirements.txt`)
```
paddlepaddle>=2.6.0
paddleocr>=2.7.0
Pillow>=10.0.0
opencv-python-headless>=4.8.0
pdf2image>=1.16.0
```

---

## 5. Frontend — Vision Home Page

### File: `apps/web/src/app/(app)/vision/page.tsx`

**Layout:**
```
┌─────────────────────────────────────────────────────┐
│  Vision — Engineering Diagram Intelligence           │
├─────────────────────────────────────────────────────┤
│                                                     │
│  ┌──────┐  ┌──────┐  ┌──────┐  ┌──────┐           │
│  │  12  │  │  87  │  │ 4523 │  │$2.4M │           │
│  │Proj  │  │Diag  │  │Items │  │Value │           │
│  └──────┘  └──────┘  └──────┘  └──────┘           │
│                                                     │
│  [+ New Project]  [Search...        ]  [Filter ▾]  │
│                                                     │
│  ┌─────────────────────────────────────────────┐   │
│  │ Refinery P&ID Review          │ P&ID  │ ●   │   │
│  │ 14 diagrams · 892 items · $340K est.        │   │
│  │ Last analyzed: 2h ago                       │   │
│  ├─────────────────────────────────────────────┤   │
│  │ Electrical Panel Layout       │ Elec  │ ●   │   │
│  │ 6 diagrams · 234 items · $89K est.          │   │
│  │ Last analyzed: 1d ago                       │   │
│  ├─────────────────────────────────────────────┤   │
│  │ Structural Steel Review       │ Struct│ ◐   │   │
│  │ 22 diagrams · 3 processing...               │   │
│  └─────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────┘
```

**Features:**
- Summary tiles: Total Projects, Total Diagrams, Total Items Detected, Total Estimated Value
- Project cards with: name, diagram type badge, status indicator, stats, last activity
- New Project button → creation dialog
- Search and filter by diagram type, status
- Auto-refresh every 30 seconds for processing status

### New Project Dialog

```
┌──────────────────────────────────────┐
│  Create New Vision Project           │
├──────────────────────────────────────┤
│                                      │
│  Project Name *                      │
│  [                               ]   │
│                                      │
│  Description                         │
│  [                               ]   │
│                                      │
│  Diagram Type *                      │
│  [▾ P&ID                         ]   │
│                                      │
│  ☑ Auto-process uploaded diagrams    │
│                                      │
│  Confidence Threshold                │
│  [===●======] 0.5                    │
│                                      │
│         [Cancel]  [Create Project]   │
└──────────────────────────────────────┘
```

---

## 6. Frontend — Project Detail Page

### File: `apps/web/src/app/(app)/vision/projects/[id]/page.tsx`

**Tabs (Phase 1 skeleton — populated in later phases):**

| Tab | Phase 1 Content | Future Content |
|-----|----------------|----------------|
| **Diagrams** | Upload area + diagram grid with thumbnails and OCR text | Detection overlay, status |
| **Analysis** | "Coming in Phase 2" placeholder | Detection table, AI results |
| **Reports** | Placeholder | Report generation, export |
| **Configuration** | Basic diagram type display | Rules, prompts, model selection |
| **Pricing** | Placeholder | Pricing tables, BOM |

**Diagrams Tab (Phase 1):**
```
┌─────────────────────────────────────────────────────┐
│  Refinery P&ID Review                    [Settings] │
│  P&ID · 14 diagrams · Created 3d ago               │
├──────┬──────┬──────┬──────┬──────────────────────── │
│Diagrams│Analysis│Reports│Config│Pricing              │
├────────┴──────┴──────┴──────┴──────────────────────┤
│                                                     │
│  ┌──────────────────────────────────────────────┐  │
│  │         Drop files here or click to upload    │  │
│  │         PDF, PNG, JPG, TIFF (max 100MB)      │  │
│  └──────────────────────────────────────────────┘  │
│                                                     │
│  ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐    │
│  │thumb│  │thumb│  │thumb│  │thumb│  │thumb│    │
│  │     │  │     │  │     │  │     │  │     │    │
│  │M422 │  │M423 │  │M424 │  │E101 │  │E102 │    │
│  │● OK │  │● OK │  │◌ ..│  │● OK │  │● OK │    │
│  └─────┘  └─────┘  └─────┘  └─────┘  └─────┘    │
│                                                     │
└─────────────────────────────────────────────────────┘
```

---

## 7. Navigation Integration

### Update: `apps/web/src/app/(app)/layout.tsx`

Add Vision to the `navItems` array:

```typescript
{
    href: '/vision',
    label: 'Vision',
    icon: ScanEye,        // from lucide-react
    feature: 'vision'     // feature-gated
}
```

### Update: `apps/web/src/lib/features.ts`

Add `vision` to `FEATURE_KEYS` and enable by default (or behind a flag for staged rollout).

---

## 8. API Route Registration

### Update: `apps/api/src/index.ts`

```typescript
import { vision } from './routes/vision';
app.route('/v1', vision);
```

### Update: `apps/ai-service/app/main.py`

```python
from app.api.vision_routes import vision_router
app.include_router(vision_router, prefix="/vision")
```

---

## 9. Implementation Checklist

### Backend (Week 1)
- [ ] Add `initVisionSchema` to `database.ts`
- [ ] Create `apps/api/src/routes/vision.ts` with project CRUD
- [ ] Create `apps/api/src/services/vision/projects.ts`
- [ ] Create `apps/api/src/services/vision/upload.ts`
- [ ] Add file storage abstraction (local FS first)
- [ ] Register route in `index.ts`
- [ ] Add `vision:read`, `vision:write` RBAC permissions

### AI Service (Week 1-2)
- [ ] Create `apps/ai-service/app/api/vision_routes.py`
- [ ] Implement `/vision/ocr` endpoint with PaddleOCR
- [ ] Implement `/vision/preprocess` for image enhancement
- [ ] Add PDF-to-image conversion endpoint
- [ ] Add dependencies to `requirements.txt`
- [ ] Register router in `main.py`

### Frontend (Week 2-3)
- [ ] Create `apps/web/src/app/(app)/vision/page.tsx` (home)
- [ ] Create new project dialog component
- [ ] Create `apps/web/src/app/(app)/vision/projects/[id]/page.tsx`
- [ ] Implement file upload with drag-and-drop
- [ ] Implement diagram grid with thumbnails
- [ ] Add Vision to sidebar navigation
- [ ] Add feature flag for Vision

### Testing
- [ ] API endpoint tests for project CRUD
- [ ] File upload tests (valid/invalid types, size limits)
- [ ] OCR extraction test with sample P&ID
- [ ] Frontend component tests

---

## Acceptance Criteria

1. User can navigate to `/vision` from the sidebar
2. Home page shows summary metrics and project list
3. User can create a new project with name, description, and diagram type
4. User can upload PDF/PNG/JPG diagrams to a project
5. Multi-page PDFs are split into individual diagram records
6. Thumbnails are generated for uploaded diagrams
7. OCR text is extracted and stored for each diagram
8. Processing status is visible (pending → processing → completed)
9. User can view the original diagram at full resolution
10. User can delete projects (soft-delete) and diagrams
