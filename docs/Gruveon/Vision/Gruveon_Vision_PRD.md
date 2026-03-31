# Gruveon Vision — Product Requirements Document

## 1. Executive Summary

Gruveon Vision is an AI-powered engineering diagram intelligence module that automates the extraction, classification, and quantification of components from technical drawings. It converts static P&ID (Piping & Instrumentation Diagrams), electrical schematics, structural drawings, and any configurable diagram type into structured, actionable data — complete with quantity takeoffs and costed Bills of Materials.

**Problem Statement:** Engineering firms spend hundreds of manual hours reviewing complex technical drawings to identify components, count quantities, and prepare material estimates. This process is error-prone, inconsistent across reviewers, and creates bottlenecks in project timelines.

**Solution:** Vision provides an AI-driven pipeline that detects symbols, reads labels, classifies components, and generates priced material lists — reducing review time from days to minutes while maintaining engineering-grade accuracy.

---

## 2. Target Personas

### Primary Personas

| Persona | Role | Pain Points | Value from Vision |
|---------|------|-------------|-------------------|
| **Engineering Manager** | Oversees design review and procurement | Slow manual takeoffs, inconsistent estimates | Automated quantity extraction, standardized reports |
| **Estimation Engineer** | Prepares material/cost estimates | Tedious symbol counting, missed items | AI-detected quantities with pricing integration |
| **Project Engineer** | Manages project delivery | Lack of visibility into drawing changes | Tracked analysis history, comparison reports |
| **Procurement Lead** | Sources and orders materials | Inaccurate BOMs cause waste/delays | Precise, priced BOMs from drawings |

### Secondary Personas

| Persona | Role | Value |
|---------|------|-------|
| **QA/QC Engineer** | Validates design compliance | Rule-based validation against standards |
| **Document Controller** | Manages drawing revisions | Centralized project with version tracking |
| **IT Administrator** | Manages platform | RBAC, audit logs, API access |

---

## 3. User Stories

### Epic 1: Project Management
- US-1.1: As an Engineering Manager, I can create a Vision project and configure it for a specific diagram type so that all uploads are analyzed consistently.
- US-1.2: As a user, I can see a home dashboard with all my projects, their status, and key metrics (total diagrams, detected items, estimated value).
- US-1.3: As a user, I can archive or delete projects I no longer need.

### Epic 2: Diagram Upload & Processing
- US-2.1: As an Estimation Engineer, I can upload one or more diagrams (PDF, PNG, JPG, TIFF, DWG) and have them queued for AI processing.
- US-2.2: As a user, I can see upload progress and processing status for each diagram.
- US-2.3: As a user, I can view the original diagram with detected objects highlighted as overlays.

### Epic 3: AI Detection & Classification
- US-3.1: As a user, I can see all detected symbols/components in a structured table with type, tag, description, and confidence score.
- US-3.2: As a user, I can click on a detection in the table and see it highlighted on the diagram.
- US-3.3: As a user, I can manually correct, add, or remove detections to improve accuracy.
- US-3.4: As a user, I can choose which AI model(s) to use for detection based on my diagram type.

### Epic 4: Configuration & Rules
- US-4.1: As an Engineering Manager, I can create a diagram type configuration that defines what symbols to detect and how to classify them.
- US-4.2: As a user, I can define custom detection rules (e.g., "any circle with a cross = valve").
- US-4.3: As a user, I can set up prompt templates that guide the AI's analysis for my specific domain.
- US-4.4: As a user, I can import/export configuration templates to reuse across projects.

### Epic 5: Reporting & Quantity Takeoff
- US-5.1: As an Estimation Engineer, I can generate a tabular report showing all detected items grouped by category with quantities.
- US-5.2: As a user, I can filter, sort, and search the report by any column.
- US-5.3: As a user, I can export reports to PDF, Excel, or CSV.
- US-5.4: As a user, I can compare reports across diagram revisions to see what changed.

### Epic 6: Pricing & BOM
- US-6.1: As a Procurement Lead, I can create pricing tables mapping component types to unit costs.
- US-6.2: As a user, I can apply a pricing table to a report to generate a costed Bill of Materials.
- US-6.3: As a user, I can adjust quantities or prices in the BOM before finalizing.
- US-6.4: As a user, I can see total project cost breakdown by category.

### Epic 7: Enterprise
- US-7.1: As an IT Admin, I can control who has access to Vision projects through RBAC.
- US-7.2: As a user, I can see a full audit trail of all actions on a project.
- US-7.3: As a developer, I can access Vision capabilities through a REST API.
- US-7.4: As a user, I can share reports with external stakeholders via secure links.

---

## 4. Functional Requirements

### FR-1: Project Management
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-1.1 | Create, update, delete projects with name, description, diagram type | P0 |
| FR-1.2 | Home dashboard showing project list with status indicators | P0 |
| FR-1.3 | Project-level settings (AI model, rules config, pricing table) | P0 |
| FR-1.4 | Project archival and soft-delete | P1 |

### FR-2: Diagram Upload & Storage
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-2.1 | Upload PDF, PNG, JPG, TIFF files (max 100MB per file) | P0 |
| FR-2.2 | Multi-page PDF support (each page as separate diagram) | P0 |
| FR-2.3 | Thumbnail generation for diagram previews | P1 |
| FR-2.4 | DWG/DXF support via conversion pipeline | P2 |
| FR-2.5 | Batch upload (zip file containing multiple diagrams) | P1 |

### FR-3: AI Detection Pipeline
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-3.1 | Object detection using computer vision (YOLO/Florence/DINO) | P0 |
| FR-3.2 | OCR extraction for text labels, tags, and annotations | P0 |
| FR-3.3 | LLM Vision analysis for semantic understanding | P0 |
| FR-3.4 | Confidence scoring for each detection (0-1 scale) | P0 |
| FR-3.5 | Bounding box coordinates for each detected object | P0 |
| FR-3.6 | Association of text labels with nearby symbols | P1 |
| FR-3.7 | Connection/line tracing between components | P2 |

### FR-4: Rules & Configuration
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-4.1 | Predefined diagram type templates (P&ID, electrical, structural) | P0 |
| FR-4.2 | Custom symbol definitions with reference images | P1 |
| FR-4.3 | Classification rules (symbol → component type mapping) | P0 |
| FR-4.4 | Prompt templates for LLM analysis per diagram type | P0 |
| FR-4.5 | AI model selection per diagram type | P1 |
| FR-4.6 | Import/export configurations as JSON | P1 |

### FR-5: Reporting
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-5.1 | Tabular report with columns: Item, Tag, Description, Quantity, Category | P0 |
| FR-5.2 | Grouping by category/type with subtotals | P0 |
| FR-5.3 | Filtering, sorting, search across all columns | P0 |
| FR-5.4 | Export to PDF, Excel (XLSX), CSV | P0 |
| FR-5.5 | Revision comparison (diff between two analyses) | P2 |

### FR-6: Pricing & BOM
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-6.1 | Pricing table CRUD (item type → unit cost) | P0 |
| FR-6.2 | Apply pricing table to report → BOM generation | P0 |
| FR-6.3 | BOM with line items: item, qty, unit cost, total cost | P0 |
| FR-6.4 | Category-level and project-level cost summaries | P0 |
| FR-6.5 | Editable quantities/prices before finalization | P1 |
| FR-6.6 | Multiple currency support | P2 |

---

## 5. Non-Functional Requirements

| Category | Requirement |
|----------|-------------|
| **Performance** | Detection pipeline completes within 60s for a single P&ID diagram (standard complexity) |
| **Accuracy** | ≥85% detection recall for standard P&ID symbols; ≥90% OCR accuracy for printed text |
| **Scalability** | Support 50 concurrent diagram processing jobs |
| **Storage** | Handle diagrams up to 100MB; projects up to 500 diagrams |
| **Security** | Files encrypted at rest; RBAC on all endpoints; audit logging |
| **Availability** | AI service degradation falls back to OCR-only mode |
| **Extensibility** | New diagram types addable without code changes (config-driven) |

---

## 6. Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Detection Accuracy (P&ID) | ≥85% F1 score | Manual validation on benchmark set |
| Time Savings | 80% reduction vs manual takeoff | User survey + time tracking |
| Report Generation Speed | <2 min per diagram | System metrics |
| User Adoption | 70% of target users active within 3 months | Usage analytics |
| Cost Accuracy | Within 5% of manual estimate | Side-by-side comparison |
| Configuration Reuse | 60% of projects use shared templates | Template usage metrics |

---

## 7. Out of Scope (v1)

- Real-time collaborative editing of detections
- 3D model generation from 2D drawings
- Full CAD integration (AutoCAD plugin)
- Automated procurement/ordering
- Compliance checking against specific standards (ISA, IEC)
- Video/animation diagram support
