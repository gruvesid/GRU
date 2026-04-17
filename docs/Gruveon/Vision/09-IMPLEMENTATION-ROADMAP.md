# Gruveon Vision — Implementation Roadmap

---

## Current Checkpoint (2026-04-15)

- Phase 1 closure baseline is complete:
  - Vision permissions mapped (`vision:read`, `vision:write`)
  - OCR runtime dependencies aligned in AI service requirements
  - Phase 1 API regression suite added: `pnpm --filter api run vision:phase1-test`
  - UI/operator runbook updated in `10-TESTING-SCENARIOS.md` (Phase 1 Closure Runbook)
- Recommended immediate next step: begin Phase 2 MVP (LLM-first detection path) while preserving current upload/OCR stability.

## Current Checkpoint (2026-04-15, later update)

- Phase 2 MVP is now in progress:
  - AI service `POST /vision/detect` added (LLM-first/OCR-driven detection scaffold)
  - Backend detection persistence + CRUD/list routes added on `/v1/vision/projects/:id/diagrams/:diagramId/*`
  - Frontend project page includes **Analysis** tab and Run Detection flow
  - Automated API tests added: `pnpm --filter api run vision:phase2-test`
- Remaining for full Phase 2:
  - react-konva detection canvas/overlay editing UX
  - advanced model orchestration (YOLO/Grounding DINO production path)
  - Python `services/vision` package + `VisionDetectionPipeline` orchestrator (optional hardening)

## Current Checkpoint (2026-04-16, Phase 2 queue)

- **BullMQ `vision-process` queue + worker** for async diagram detection; **`POST /v1/vision/projects/:id/diagrams/:diagramId/detect/queue`** (202) and **`POST .../reprocess`** with optional `{ "include_ocr": true }`. Shared runner in `apps/api/src/services/vision/diagram-processing.ts`. Worker started from `apps/api/src/index.ts` with other BullMQ workers. When Redis is unavailable, jobs run in-process in the background (same pattern as Sense sync fallback).
- Automated coverage extended in `vision-phase2.test.ts` (queue + reprocess paths; queue module mocked to run the job inline in tests).

## Current Checkpoint (2026-04-15, Phase 3 MVP)

- Phase 3 MVP is now in progress:
  - Config + rules schema and built-in template seeding
  - Config/rule CRUD and config import/export APIs
  - Rule application endpoint to reclassify current diagram detections
  - Frontend config library/editor page at `/vision/configs`
  - Project analysis flow includes config selection and rule application
  - Automated API tests added: `pnpm --filter api run vision:phase3-test`
- Remaining for full Phase 3:
  - visual rule builder UX
  - dedicated prompt template editor UX
  - deeper AI-service-native rules orchestration pipeline

---

## Timeline Overview

```
        Week:  1   2   3   4   5   6   7   8   9  10  11  12  13  14  15  16  17  18  19  20  21
              ├───┴───┴───┤───┴───┴───┴───┤───┴───┴───┤───┴───┴───┤───┴───┤───┴───┴───┤───┴───┴───┤
Phase 1:      █████████████                                                                        
Foundation    ╰── 3 weeks ─╯                                                                       

Phase 2:                    █████████████████                                                       
AI Detection                ╰──── 4 weeks ────╯                                                    

Phase 3:                                        █████████████                                      
Rules/Config                                    ╰── 3 weeks ─╯                                    

Phase 4:                                                        █████████████                      
Reporting                                                       ╰── 3 weeks ─╯                    

Phase 5:                                                                        ███████            
Pricing/BOM                                                                     ╰2 wks╯           

Phase 6:                                                                                █████████████
Adv. AI                                                                                 ╰── 3 wks ─╯

Phase 7:                                                                        █████████████       
Enterprise                                                                      ╰── 3 weeks ─╯    
```

**Note:** Phases 5+7 and Phase 6 can run in parallel with separate developers.

**Total estimated duration: ~21 weeks (5 months)**

---

## Phase-by-Phase Breakdown

### Phase 1: Foundation (Weeks 1–3)

| Week | Backend | AI Service | Frontend |
|------|---------|-----------|----------|
| 1 | DB schema migration, Project CRUD API, File upload service | OCR endpoint (PaddleOCR), Pre-process endpoint | — |
| 2 | File storage (local FS), PDF conversion integration, Route registration | PDF-to-image conversion, OCR refinement | Vision home page, New project dialog |
| 3 | Testing, bug fixes | Testing OCR accuracy | Project detail (skeleton), Diagram upload + grid, Nav integration |

**Milestone:** Users can create projects, upload diagrams, and see OCR-extracted text.

### Phase 2: AI Detection Engine (Weeks 4–7)

| Week | Backend | AI Service | Frontend |
|------|---------|-----------|----------|
| 4 | Detection table migration, BullMQ queue setup | Detection pipeline orchestrator, LLM Vision detector | — |
| 5 | Detection worker, Detection CRUD API | YOLO detector, Grounding DINO (optional) | Install react-konva, DiagramCanvas basic |
| 6 | Manual detection endpoints, Reprocess endpoint | Label-symbol association, Post-processing (NMS) | DetectionOverlay, DetectionTable |
| 7 | Testing, performance tuning | Testing pipeline accuracy | Manual detection editing, Status indicators |

**Milestone:** Full detection pipeline works — upload a P&ID, see detected components with bounding boxes.

### Phase 3: Rules & Configuration (Weeks 8–10)

| Week | Backend | AI Service | Frontend |
|------|---------|-----------|----------|
| 8 | Config/rules tables, Config CRUD API | Rules engine implementation | Config library page |
| 9 | Built-in templates (P&ID, electrical), Import/export | Prompt template rendering, Classify endpoint | Config editor (tabbed), Symbol table |
| 10 | Integration with detection pipeline | Testing rules accuracy | Rule editor, Prompt editor, Import/export |

**Milestone:** Users can create custom configurations for any diagram type with rules and prompts.

### Phase 4: Analysis & Reporting (Weeks 11–13)

| Week | Backend | AI Service | Frontend |
|------|---------|-----------|----------|
| 11 | Report tables, Report generation engine | Report summary endpoint | Report list view |
| 12 | Quantity aggregation logic, Export API | PDF export template, Excel export | Report detail (grouped table), Summary tiles |
| 13 | Revision comparison, Testing | CSV export | Export buttons, Cross-reference (table↔diagram), Comparison view |

**Milestone:** Professional quantity takeoff reports with PDF/Excel/CSV export.

### Phase 5: Pricing & BOM (Weeks 14–15)

| Week | Backend | AI Service | Frontend |
|------|---------|-----------|----------|
| 14 | Pricing tables, BOM tables, Matching engine | BOM PDF template | Pricing editor, CSV import |
| 15 | BOM generation, Cost calculation, BOM export | BOM Excel export | BOM viewer (editable), Cost summary chart, Approve flow |

**Milestone:** Complete estimation workflow — from diagram to costed Bill of Materials.

### Phase 6: Advanced AI (Weeks 16–18)
*Can run in parallel with Phase 7 if separate developer*

| Week | Backend | AI Service | Frontend |
|------|---------|-----------|----------|
| 16 | Model config table | Model registry, Orchestrator | — |
| 17 | Feedback tracking, Training API | Training data collector, YOLO fine-tuner | Model performance dashboard |
| 18 | Testing, evaluation | Symbol embeddings, Auto-selector | A/B comparison, Training UI |

**Milestone:** Multi-model support with fine-tuning and accuracy improvement loops.

### Phase 7: Enterprise (Weeks 14–16)
*Can run in parallel with Phase 5 if separate developer*

| Week | Backend | AI Service | Frontend |
|------|---------|-----------|----------|
| 14 | RBAC, Audit logging, Share links | — | Member management UI |
| 15 | External API, Webhooks, Orbit sync | — | Audit viewer, API key management, Share dialog |
| 16 | Batch processing, Connector framework | — | Activity feed, Admin panel, Batch status |

**Milestone:** Enterprise-ready with RBAC, audit, API access, and team collaboration.

---

## Dependency Graph

```
Phase 1 (Foundation)
    │
    ▼
Phase 2 (AI Detection) ─────────────────────────┐
    │                                            │
    ▼                                            │
Phase 3 (Rules & Config)                         │
    │                                            │
    ▼                                            ▼
Phase 4 (Reporting)                    Phase 7 (Enterprise)
    │                                  [can start after P2]
    ▼
Phase 5 (Pricing & BOM)
    │
    ▼
Phase 6 (Advanced AI)
[can start after P2-P5 stable]
```

---

## Team Allocation

### Minimum Team (sequential phases)
| Role | Count | Focus |
|------|-------|-------|
| Full-Stack Developer | 1 | All phases sequentially |
| AI/ML Engineer | 1 | AI service, detection pipeline, models |

### Recommended Team (parallel phases)
| Role | Count | Focus |
|------|-------|-------|
| Frontend Developer | 1 | React/Next.js, canvas, UI components |
| Backend Developer | 1 | Hono API, database, queue, services |
| AI/ML Engineer | 1 | Detection models, OCR, LLM integration |
| DevOps/Infra | 0.5 | GPU setup, model deployment, storage |

### Accelerated Team (3-month delivery)
| Role | Count | Focus |
|------|-------|-------|
| Frontend Developer | 2 | Split: core UI + advanced features |
| Backend Developer | 1 | API, services, integrations |
| AI/ML Engineer | 1 | All AI/ML work |
| DevOps/Infra | 0.5 | Infrastructure |
| QA Engineer | 0.5 | Testing, accuracy validation |

---

## Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| **GPU not available** | Medium | High | LLM Vision (API-based) as primary detector; no local GPU needed |
| **Low detection accuracy** | Medium | High | Multi-model ensemble, user feedback loop, fine-tuning pipeline |
| **Large file processing slow** | Medium | Medium | Async queue, progress indicators, pre-processing optimization |
| **P&ID symbol variety** | High | Medium | Configurable rules, zero-shot detection (Grounding DINO), LLM fallback |
| **OCR accuracy on poor quality** | Medium | Medium | Image pre-processing (de-skew, enhance), multiple OCR engines |
| **Complex pricing matching** | Low | Medium | Multi-level matching, manual override, AI-assisted matching |
| **Scale to 100+ diagrams** | Low | Medium | BullMQ queue, batch processing, concurrent workers |

---

## Infrastructure Requirements

### Development Environment
- Node.js 18+ (API server)
- Python 3.11+ (AI service)
- Redis (job queue)
- SQLite (database)
- 16GB RAM minimum (for model loading)

### Production Environment (Minimum)
| Resource | Specification | Purpose |
|----------|--------------|---------|
| API Server | 2 vCPU, 4GB RAM | Hono API |
| AI Service | 4 vCPU, 16GB RAM | Detection pipeline (CPU mode) |
| AI Service (GPU) | 1x NVIDIA T4 (16GB) | YOLO inference + fine-tuning |
| Redis | 1 vCPU, 2GB RAM | Job queue |
| Storage | 100GB SSD | Diagram files, models |
| Qdrant | 2 vCPU, 4GB RAM | Symbol embeddings |

### Production Environment (Recommended)
| Resource | Specification | Purpose |
|----------|--------------|---------|
| AI Service (GPU) | 1x NVIDIA A10G (24GB) | Faster inference, fine-tuning |
| Storage | 500GB SSD + S3 | Files + model artifacts |
| CDN | CloudFront / Cloudflare | Diagram image delivery |

---

## Key Milestones

| Milestone | Target | Deliverable |
|-----------|--------|------------|
| **M1: First Detection** | Week 5 | Upload P&ID → see detected components |
| **M2: Configurable** | Week 10 | Custom diagram types with rules |
| **M3: Full Report** | Week 13 | Professional PDF quantity takeoff |
| **M4: Costed BOM** | Week 15 | Complete pricing & BOM workflow |
| **M5: Production Ready** | Week 18 | Enterprise features, API access |
| **M6: AI Excellence** | Week 21 | Fine-tuned models, ensemble detection |
