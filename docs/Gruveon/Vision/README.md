# Gruveon Vision — AI-Powered Engineering Diagram Intelligence

## Product Vision

**Vision** transforms engineering diagrams — P&IDs, electrical schematics, structural drawings, process flow diagrams — into structured, actionable data. Upload any diagram, configure detection rules, and let AI identify every component, calculate quantities, and generate priced Bills of Materials. What takes engineering teams days of manual review, Vision delivers in minutes.

---

## Module Position in Gruveon Solar System

| Module | Focus | Data Source |
|--------|-------|-------------|
| **Orbit** | Search, RAG, Workflows | Documents, APIs |
| **Shift** | Migration Planning | CRM Data |
| **Sense** | Data Analytics & Dashboards | Databases, CSV, REST |
| **Pulse** | Account Health Intelligence | Email, CRM Signals |
| **Vision** | Engineering Diagram Intelligence | P&ID, Schematics, Drawings |

Vision is the sixth major module in the Gruveon platform, following the same architectural patterns as Sense and Pulse: Next.js frontend, Hono API, FastAPI AI service, SQLite/Postgres persistence, and Qdrant vector storage.

---

## Document Index

| # | Document | Description | Phase |
|---|----------|-------------|-------|
| — | [Product Requirements](./Gruveon_Vision_PRD.md) | PRD with user stories, personas, success metrics | — |
| 01 | [Technical Architecture](./01-TECHNICAL-ARCHITECTURE.md) | System design, AI pipeline, data model, API surface | — |
| 02 | [Phase 1 — Foundation](./02-PHASE-1-FOUNDATION.md) | Project CRUD, file upload, basic OCR, storage | Phase 1 |
| 03 | [Phase 2 — AI Detection Engine](./03-PHASE-2-AI-DETECTION-ENGINE.md) | CV models (YOLO, Florence-2, GPT-4V), object detection pipeline | Phase 2 |
| 04 | [Phase 3 — Rules & Configuration](./04-PHASE-3-RULES-CONFIG.md) | Diagram type configs, detection rules, prompt templates | Phase 3 |
| 05 | [Phase 4 — Analysis & Reporting](./05-PHASE-4-ANALYSIS-REPORTING.md) | Tabular reports, quantities, classification, export | Phase 4 |
| 06 | [Phase 5 — Pricing & BOM](./06-PHASE-5-PRICING-BOM.md) | Pricing tables, cost calculation, Bill of Materials | Phase 5 |
| 07 | [Phase 6 — Advanced AI](./07-PHASE-6-ADVANCED-AI.md) | Multi-model orchestration, fine-tuning, accuracy feedback loops | Phase 6 |
| 08 | [Phase 7 — Enterprise](./08-PHASE-7-ENTERPRISE.md) | Collaboration, audit trail, API access, integrations | Phase 7 |
| 09 | [Implementation Roadmap](./09-IMPLEMENTATION-ROADMAP.md) | Timeline, dependencies, team allocation | — |
| 10 | [Testing Scenarios](./10-TESTING-SCENARIOS.md) | Test plans per phase, acceptance criteria | — |

---

## Phase Summary

| Phase | Name | Effort | Dependencies | Status |
|-------|------|--------|--------------|--------|
| 1 | Foundation | 3 weeks | Core platform auth, storage | Not Started |
| 2 | AI Detection Engine | 4 weeks | Phase 1, AI service, GPU infra | Not Started |
| 3 | Rules & Configuration | 3 weeks | Phase 2 | Not Started |
| 4 | Analysis & Reporting | 3 weeks | Phase 3 | Not Started |
| 5 | Pricing & BOM | 2 weeks | Phase 4 | Not Started |
| 6 | Advanced AI | 3 weeks | Phase 2–5 stable | Not Started |
| 7 | Enterprise | 3 weeks | Phase 1–5 stable | Not Started |
| **Total** | | **~21 weeks** | | |

---

## Key Capabilities

1. **Any Diagram Type** — P&ID, electrical, structural, mechanical, process flow, custom
2. **Multi-Model AI Pipeline** — YOLO for detection, LLM Vision for understanding, OCR for text
3. **Configurable Rules Engine** — Per-diagram-type rules, prompts, and validation
4. **Automated Quantity Takeoff** — Count, classify, and tabulate detected components
5. **Pricing Integration** — Map detected items to pricing tables, generate costed BOMs
6. **Interactive Review** — Click-to-verify detections on the original diagram
7. **Enterprise Ready** — Audit trails, RBAC, API access, export (PDF/Excel/CSV)

---

## Tech Stack (Vision-Specific)

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Object Detection | YOLOv8/v11, Grounding DINO | Symbol/component detection |
| Vision LLM | GPT-4V, Claude Vision, Gemini Pro Vision | Semantic understanding |
| OCR | PaddleOCR, EasyOCR | Text/label extraction |
| Segmentation | SAM (Segment Anything) | Region isolation |
| Image Processing | OpenCV, Pillow | Pre-processing pipeline |
| ML Framework | PyTorch, Ultralytics | Model hosting & inference |
| Vector DB | Qdrant | Symbol embedding search |
| Frontend | Next.js 14, React, Konva.js | Interactive canvas |
| API | Hono (Node), FastAPI (Python) | REST endpoints |
| Storage | S3-compatible / local FS | Diagram file storage |

---

## File Locations (Planned)

```
apps/
  web/src/app/(app)/vision/             # Frontend pages
    page.tsx                             # Vision home / project list
    projects/[id]/page.tsx               # Project detail + analysis
    projects/[id]/reports/[reportId]/    # Report viewer
  web/src/components/vision/             # Shared components
    DiagramCanvas.tsx                    # Interactive diagram viewer
    DetectionOverlay.tsx                 # Bounding box overlay
    ReportTable.tsx                      # Tabular results
    PricingEditor.tsx                    # Pricing table editor
  api/src/routes/vision.ts               # API endpoints
  api/src/services/vision/               # Backend services
    projects.ts                          # Project CRUD
    upload.ts                            # File handling
    detection.ts                         # Detection orchestration
    rules.ts                             # Rules engine
    pricing.ts                           # Pricing calculation
    export.ts                            # PDF/Excel export
  ai-service/app/api/vision_routes.py    # AI endpoints
  ai-service/app/services/vision/        # AI services
    detector.py                          # Detection pipeline
    ocr.py                               # OCR extraction
    analyzer.py                          # LLM analysis
    models.py                            # Model management
docs/Gruveon/Vision/                     # This documentation
```

---

## Database Tables (Planned)

| Table | Purpose |
|-------|---------|
| `vision_projects` | Projects with config, diagram type, status |
| `vision_diagrams` | Uploaded files with metadata, dimensions |
| `vision_diagram_configs` | Per-diagram-type detection configuration |
| `vision_detections` | Detected objects with bounding boxes, confidence |
| `vision_detection_rules` | Custom rules per diagram type |
| `vision_reports` | Generated analysis reports |
| `vision_report_items` | Individual items in a report (line items) |
| `vision_pricing_tables` | Pricing catalogs |
| `vision_pricing_items` | Individual priced items |
| `vision_bom` | Bill of Materials (computed) |
| `vision_bom_items` | BOM line items with quantities and costs |
| `vision_audit_log` | User actions audit trail |
| `vision_model_configs` | AI model configurations per diagram type |
