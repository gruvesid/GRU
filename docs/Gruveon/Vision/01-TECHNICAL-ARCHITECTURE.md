# Gruveon Vision — Technical Architecture

> Phase: All | Status: Design | Dependencies: Core Platform

---

## 1. System Context Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Gruveon Platform                             │
│                                                                     │
│  ┌──────────────┐    ┌──────────────┐    ┌───────────────────────┐  │
│  │  Next.js 14   │    │  Hono API    │    │  FastAPI AI Service   │  │
│  │  (Frontend)   │───▶│  (Node/Bun)  │───▶│  (Python)            │  │
│  │              │    │              │    │                       │  │
│  │  /vision/*   │    │  /v1/vision  │    │  /vision/*           │  │
│  └──────────────┘    └──────┬───────┘    └───────────┬───────────┘  │
│                             │                        │              │
│                    ┌────────┴────────┐     ┌─────────┴──────────┐   │
│                    │  SQLite/Postgres │     │  AI Model Layer    │   │
│                    │  vision_*        │     │                    │   │
│                    └─────────────────┘     │  ┌──────────────┐  │   │
│                                            │  │ YOLOv8/v11   │  │   │
│                    ┌─────────────────┐     │  │ Florence-2   │  │   │
│                    │  File Storage    │     │  │ GPT-4V/Claude│  │   │
│                    │  (S3/Local FS)   │     │  │ PaddleOCR    │  │   │
│                    └─────────────────┘     │  │ SAM          │  │   │
│                                            │  └──────────────┘  │   │
│                    ┌─────────────────┐     └────────────────────┘   │
│                    │  Qdrant          │                              │
│                    │  (Vector Store)  │                              │
│                    └─────────────────┘                              │
│                                                                     │
│                    ┌─────────────────┐                              │
│                    │  Redis + BullMQ  │                              │
│                    │  (Job Queue)     │                              │
│                    └─────────────────┘                              │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 2. AI Detection Pipeline Architecture

The core of Vision is a multi-stage AI pipeline that processes diagrams through several specialized models:

```
┌─────────────────────────────────────────────────────────────────┐
│                    VISION AI PIPELINE                            │
│                                                                 │
│  ┌─────────┐    ┌──────────┐    ┌───────────┐    ┌──────────┐  │
│  │ STAGE 1  │    │ STAGE 2   │    │ STAGE 3    │    │ STAGE 4  │  │
│  │          │    │           │    │            │    │          │  │
│  │ Pre-     │───▶│ Detection │───▶│ OCR &     │───▶│ LLM      │  │
│  │ Process  │    │ & Segment │    │ Text      │    │ Analysis │  │
│  │          │    │           │    │ Extract   │    │          │  │
│  └─────────┘    └──────────┘    └───────────┘    └──────────┘  │
│       │              │                │                │        │
│  ┌─────────┐    ┌──────────┐    ┌───────────┐    ┌──────────┐  │
│  │ OpenCV   │    │ YOLO /   │    │ PaddleOCR │    │ GPT-4V / │  │
│  │ Pillow   │    │ DINO /   │    │ EasyOCR   │    │ Claude   │  │
│  │ De-skew  │    │ Florence │    │ Tesseract │    │ Vision   │  │
│  │ Enhance  │    │ SAM      │    │           │    │ Gemini   │  │
│  └─────────┘    └──────────┘    └───────────┘    └──────────┘  │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ STAGE 5: Post-Processing & Validation                       ││
│  │ • Merge overlapping detections (NMS)                        ││
│  │ • Associate labels with symbols (proximity matching)        ││
│  │ • Apply classification rules                                ││
│  │ • Confidence thresholding                                   ││
│  │ • Quantity aggregation                                      ││
│  └─────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────┘
```

### Stage 1: Pre-Processing
- **Input:** Raw image/PDF
- **Actions:** Convert PDF pages to images, de-skew, enhance contrast, remove noise, normalize resolution
- **Tech:** OpenCV, Pillow, pdf2image
- **Output:** Clean, normalized image(s)

### Stage 2: Detection & Segmentation
- **Input:** Pre-processed image
- **Actions:** Detect symbols, components, and regions using computer vision models
- **Models (configurable per diagram type):**

| Model | Strengths | Best For | Inference Speed |
|-------|-----------|----------|-----------------|
| **YOLOv8/v11** | Fast, accurate after fine-tuning | Known symbol sets (P&ID, electrical) | ~50ms/image |
| **Grounding DINO** | Zero-shot, text-prompted detection | New/unknown diagram types | ~200ms/image |
| **Florence-2** | Multi-task (detect, caption, OCR) | General-purpose understanding | ~300ms/image |
| **SAM (Segment Anything)** | Precise segmentation masks | Region isolation, complex shapes | ~150ms/image |

- **Output:** List of bounding boxes + class labels + confidence scores

### Stage 3: OCR & Text Extraction
- **Input:** Pre-processed image + detection regions
- **Actions:** Extract text from labels, tags, annotations, title blocks
- **Models:**

| Engine | Strengths | Use Case |
|--------|-----------|----------|
| **PaddleOCR** | Multilingual, handles rotated text | Primary OCR engine |
| **EasyOCR** | Good with handwritten text | Fallback for complex text |
| **Tesseract** | Fast, lightweight | Simple printed text |

- **Output:** Text regions with coordinates, associated with nearest detection

### Stage 4: LLM Vision Analysis
- **Input:** Original image + detections + OCR text
- **Actions:** Semantic understanding — classify components, infer relationships, validate detections
- **Models:**

| Model | Provider | Best For |
|-------|----------|----------|
| **GPT-4o** | OpenAI | Best general understanding, structured JSON output |
| **Claude 3.5 Sonnet** | Anthropic | Strong reasoning about engineering diagrams |
| **Gemini 1.5 Pro** | Google | Long-context, multi-page analysis |

- **Output:** Enriched detections with classifications, relationships, and metadata

### Stage 5: Post-Processing
- Non-Maximum Suppression (NMS) to merge overlapping detections
- Label-symbol association via proximity matching
- Rule-based classification (user-defined rules applied)
- Confidence thresholding (configurable minimum)
- Quantity aggregation by component type

---

## 3. Data Model

### Entity Relationship Diagram

```
vision_projects
    ├── vision_diagrams (1:N)
    │       ├── vision_detections (1:N)
    │       │       └── [bbox, class, confidence, label, metadata]
    │       └── vision_reports (1:N)
    │               └── vision_report_items (1:N)
    │                       └── [item_type, tag, qty, category]
    ├── vision_diagram_configs (1:N per diagram type)
    │       └── vision_detection_rules (1:N)
    ├── vision_pricing_tables (1:N)
    │       └── vision_pricing_items (1:N)
    ├── vision_bom (1:N)
    │       └── vision_bom_items (1:N)
    ├── vision_model_configs (1:N)
    └── vision_audit_log (1:N)
```

### Table Definitions

#### `vision_projects`
```sql
CREATE TABLE vision_projects (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    user_id         TEXT NOT NULL,
    name            TEXT NOT NULL,
    description     TEXT,
    diagram_type    TEXT NOT NULL DEFAULT 'generic',
    config          TEXT DEFAULT '{}',        -- JSON: thresholds, defaults
    status          TEXT DEFAULT 'active',    -- active | archived | deleted
    stats           TEXT DEFAULT '{}',        -- JSON: totals, last analysis
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at      DATETIME
);
```

#### `vision_diagrams`
```sql
CREATE TABLE vision_diagrams (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    project_id      TEXT NOT NULL REFERENCES vision_projects(id),
    filename        TEXT NOT NULL,
    original_name   TEXT NOT NULL,
    file_path       TEXT NOT NULL,
    file_size       INTEGER,
    mime_type       TEXT,
    width           INTEGER,
    height          INTEGER,
    page_number     INTEGER DEFAULT 1,       -- for multi-page PDFs
    thumbnail_path  TEXT,
    processing_status TEXT DEFAULT 'pending', -- pending | processing | completed | failed
    processing_error TEXT,
    detection_count INTEGER DEFAULT 0,
    ocr_text        TEXT,                     -- full extracted text
    metadata        TEXT DEFAULT '{}',        -- JSON: title block info, revision, etc.
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### `vision_detections`
```sql
CREATE TABLE vision_detections (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    diagram_id      TEXT NOT NULL REFERENCES vision_diagrams(id),
    class_name      TEXT NOT NULL,            -- detected class (valve, pump, etc.)
    class_category  TEXT,                     -- category grouping
    confidence      REAL NOT NULL,            -- 0.0 to 1.0
    bbox_x          REAL NOT NULL,            -- bounding box top-left x (normalized 0-1)
    bbox_y          REAL NOT NULL,
    bbox_width      REAL NOT NULL,
    bbox_height     REAL NOT NULL,
    label_text      TEXT,                     -- associated text label (e.g., "FV-1001")
    tag_number      TEXT,                     -- extracted tag/instrument number
    description     TEXT,                     -- AI-generated description
    detection_source TEXT DEFAULT 'auto',     -- auto | manual | corrected
    model_used      TEXT,                     -- which AI model detected this
    metadata        TEXT DEFAULT '{}',        -- JSON: additional attributes
    verified        INTEGER DEFAULT 0,        -- user verified flag
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_detections_diagram ON vision_detections(diagram_id);
CREATE INDEX idx_detections_class ON vision_detections(class_name);
```

#### `vision_diagram_configs`
```sql
CREATE TABLE vision_diagram_configs (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    project_id      TEXT REFERENCES vision_projects(id),
    user_id         TEXT NOT NULL,
    name            TEXT NOT NULL,            -- e.g., "P&ID Standard", "Electrical Panel"
    diagram_type    TEXT NOT NULL,
    description     TEXT,
    is_template     INTEGER DEFAULT 0,        -- shareable template
    detection_model TEXT DEFAULT 'yolov8',    -- yolov8 | grounding_dino | florence2
    ocr_engine      TEXT DEFAULT 'paddleocr', -- paddleocr | easyocr | tesseract
    llm_model       TEXT DEFAULT 'gpt-4o',    -- for semantic analysis
    confidence_threshold REAL DEFAULT 0.5,
    symbol_definitions TEXT DEFAULT '[]',     -- JSON: [{name, reference_image, description}]
    classification_map TEXT DEFAULT '{}',     -- JSON: {detected_class → category}
    prompt_template TEXT,                     -- LLM prompt for analysis
    post_processing TEXT DEFAULT '{}',        -- JSON: NMS threshold, association distance
    config          TEXT DEFAULT '{}',        -- JSON: any additional config
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### `vision_detection_rules`
```sql
CREATE TABLE vision_detection_rules (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    config_id       TEXT NOT NULL REFERENCES vision_diagram_configs(id),
    name            TEXT NOT NULL,
    rule_type       TEXT NOT NULL,            -- symbol_match | text_pattern | spatial | composite
    condition       TEXT NOT NULL,            -- JSON: rule condition definition
    action          TEXT NOT NULL,            -- JSON: {classify_as, set_category, add_metadata}
    priority        INTEGER DEFAULT 0,
    enabled         INTEGER DEFAULT 1,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### `vision_reports`
```sql
CREATE TABLE vision_reports (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    project_id      TEXT NOT NULL REFERENCES vision_projects(id),
    diagram_id      TEXT REFERENCES vision_diagrams(id),
    name            TEXT NOT NULL,
    report_type     TEXT DEFAULT 'quantity_takeoff', -- quantity_takeoff | bom | comparison
    status          TEXT DEFAULT 'draft',     -- draft | finalized
    total_items     INTEGER DEFAULT 0,
    total_quantity  INTEGER DEFAULT 0,
    summary         TEXT DEFAULT '{}',        -- JSON: category summaries
    config          TEXT DEFAULT '{}',        -- JSON: grouping, filters applied
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### `vision_report_items`
```sql
CREATE TABLE vision_report_items (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    report_id       TEXT NOT NULL REFERENCES vision_reports(id),
    detection_id    TEXT REFERENCES vision_detections(id),
    item_number     INTEGER,
    item_type       TEXT NOT NULL,
    tag_number      TEXT,
    description     TEXT,
    category        TEXT,
    subcategory     TEXT,
    quantity        INTEGER DEFAULT 1,
    unit            TEXT DEFAULT 'EA',        -- EA, LM (linear meter), SM (sq meter)
    specifications  TEXT DEFAULT '{}',        -- JSON: size, material, rating, etc.
    notes           TEXT,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### `vision_pricing_tables`
```sql
CREATE TABLE vision_pricing_tables (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    project_id      TEXT REFERENCES vision_projects(id),
    user_id         TEXT NOT NULL,
    name            TEXT NOT NULL,
    description     TEXT,
    currency        TEXT DEFAULT 'USD',
    is_template     INTEGER DEFAULT 0,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### `vision_pricing_items`
```sql
CREATE TABLE vision_pricing_items (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    pricing_table_id TEXT NOT NULL REFERENCES vision_pricing_tables(id),
    item_type       TEXT NOT NULL,            -- matches detection class or category
    item_name       TEXT NOT NULL,
    unit_cost       REAL NOT NULL,
    unit            TEXT DEFAULT 'EA',
    supplier        TEXT,
    part_number     TEXT,
    specifications  TEXT DEFAULT '{}',        -- JSON: matching criteria
    notes           TEXT,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### `vision_bom` and `vision_bom_items`
```sql
CREATE TABLE vision_bom (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    project_id      TEXT NOT NULL REFERENCES vision_projects(id),
    report_id       TEXT REFERENCES vision_reports(id),
    pricing_table_id TEXT REFERENCES vision_pricing_tables(id),
    name            TEXT NOT NULL,
    status          TEXT DEFAULT 'draft',     -- draft | approved | exported
    total_cost      REAL DEFAULT 0,
    currency        TEXT DEFAULT 'USD',
    summary         TEXT DEFAULT '{}',        -- JSON: category cost breakdowns
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vision_bom_items (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    bom_id          TEXT NOT NULL REFERENCES vision_bom(id),
    report_item_id  TEXT REFERENCES vision_report_items(id),
    pricing_item_id TEXT REFERENCES vision_pricing_items(id),
    item_type       TEXT NOT NULL,
    description     TEXT,
    quantity        INTEGER NOT NULL,
    unit            TEXT DEFAULT 'EA',
    unit_cost       REAL,
    total_cost      REAL,
    matched         INTEGER DEFAULT 0,        -- auto-matched to pricing
    notes           TEXT,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### `vision_model_configs`
```sql
CREATE TABLE vision_model_configs (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    user_id         TEXT NOT NULL,
    name            TEXT NOT NULL,
    model_type      TEXT NOT NULL,            -- detection | ocr | llm_vision | segmentation
    provider        TEXT NOT NULL,            -- ultralytics | openai | anthropic | google | huggingface
    model_name      TEXT NOT NULL,            -- specific model identifier
    endpoint_url    TEXT,                     -- for custom/self-hosted models
    api_key_ref     TEXT,                     -- reference to credential vault
    config          TEXT DEFAULT '{}',        -- JSON: model-specific parameters
    is_default      INTEGER DEFAULT 0,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### `vision_audit_log`
```sql
CREATE TABLE vision_audit_log (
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

---

## 4. API Surface Design

### Node API (Hono) — `/v1/vision/*`

#### Projects
| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/vision/projects` | List projects (with stats, status) |
| POST | `/v1/vision/projects` | Create project |
| GET | `/v1/vision/projects/:id` | Project detail + stats |
| PATCH | `/v1/vision/projects/:id` | Update project |
| DELETE | `/v1/vision/projects/:id` | Soft-delete project |
| GET | `/v1/vision/home` | Home dashboard metrics |

#### Diagrams
| Method | Path | Description |
|--------|------|-------------|
| POST | `/v1/vision/projects/:id/diagrams/upload` | Upload diagram(s) |
| GET | `/v1/vision/projects/:id/diagrams` | List diagrams |
| GET | `/v1/vision/projects/:id/diagrams/:diagramId` | Diagram detail |
| DELETE | `/v1/vision/projects/:id/diagrams/:diagramId` | Remove diagram |
| POST | `/v1/vision/projects/:id/diagrams/:diagramId/reprocess` | Re-run detection |
| GET | `/v1/vision/projects/:id/diagrams/:diagramId/image` | Serve diagram image |
| GET | `/v1/vision/projects/:id/diagrams/:diagramId/thumbnail` | Serve thumbnail |

#### Detections
| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/vision/projects/:id/diagrams/:diagramId/detections` | List detections |
| POST | `/v1/vision/projects/:id/diagrams/:diagramId/detections` | Add manual detection |
| PATCH | `.../detections/:detectionId` | Update/correct detection |
| DELETE | `.../detections/:detectionId` | Remove detection |
| POST | `.../detections/:detectionId/verify` | Mark as verified |
| POST | `.../detections/bulk-verify` | Bulk verify |

#### Configuration
| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/vision/configs` | List diagram configs |
| POST | `/v1/vision/configs` | Create config |
| GET | `/v1/vision/configs/:configId` | Config detail |
| PATCH | `/v1/vision/configs/:configId` | Update config |
| DELETE | `/v1/vision/configs/:configId` | Delete config |
| GET | `/v1/vision/configs/templates` | List shared templates |
| POST | `/v1/vision/configs/:configId/export` | Export as JSON |
| POST | `/v1/vision/configs/import` | Import from JSON |

#### Rules
| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/vision/configs/:configId/rules` | List rules |
| POST | `/v1/vision/configs/:configId/rules` | Create rule |
| PATCH | `.../rules/:ruleId` | Update rule |
| DELETE | `.../rules/:ruleId` | Delete rule |

#### Reports
| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/vision/projects/:id/reports` | List reports |
| POST | `/v1/vision/projects/:id/reports/generate` | Generate report |
| GET | `/v1/vision/projects/:id/reports/:reportId` | Report detail |
| DELETE | `/v1/vision/projects/:id/reports/:reportId` | Delete report |
| POST | `/v1/vision/projects/:id/reports/:reportId/export` | Export PDF/Excel/CSV |

#### Pricing
| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/vision/pricing-tables` | List pricing tables |
| POST | `/v1/vision/pricing-tables` | Create pricing table |
| GET | `/v1/vision/pricing-tables/:tableId` | Pricing table detail |
| PATCH | `/v1/vision/pricing-tables/:tableId` | Update pricing table |
| DELETE | `/v1/vision/pricing-tables/:tableId` | Delete pricing table |
| POST | `/v1/vision/pricing-tables/:tableId/items` | Add pricing item |
| PATCH | `.../items/:itemId` | Update item |
| DELETE | `.../items/:itemId` | Delete item |
| POST | `/v1/vision/pricing-tables/:tableId/import` | Import from CSV |

#### BOM
| Method | Path | Description |
|--------|------|-------------|
| POST | `/v1/vision/projects/:id/bom/generate` | Generate BOM from report + pricing |
| GET | `/v1/vision/projects/:id/bom` | List BOMs |
| GET | `/v1/vision/projects/:id/bom/:bomId` | BOM detail |
| PATCH | `/v1/vision/projects/:id/bom/:bomId` | Update BOM |
| POST | `/v1/vision/projects/:id/bom/:bomId/export` | Export BOM |
| PATCH | `.../bom/:bomId/items/:itemId` | Edit BOM line item |

#### AI Model Management
| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/vision/models` | List available models |
| POST | `/v1/vision/models` | Register model config |
| PATCH | `/v1/vision/models/:modelId` | Update model config |
| DELETE | `/v1/vision/models/:modelId` | Remove model config |

### Python AI Service — `/vision/*`

| Method | Path | Description |
|--------|------|-------------|
| POST | `/vision/detect` | Run detection pipeline on image |
| POST | `/vision/ocr` | Extract text from image/region |
| POST | `/vision/analyze` | LLM Vision analysis of diagram |
| POST | `/vision/classify` | Classify detections using rules + LLM |
| POST | `/vision/preprocess` | Pre-process image (enhance, de-skew) |
| POST | `/vision/segment` | Run SAM segmentation |
| GET | `/vision/models/available` | List loaded/available models |
| POST | `/vision/models/load` | Load a model into memory |
| GET | `/vision/health` | Service health + GPU status |

---

## 5. Frontend Architecture

### Page Structure

```
/vision                           → Home (project list + metrics)
/vision/projects/[id]             → Project hub (tabs: diagrams, analysis, reports, config, pricing)
/vision/projects/[id]/diagrams/[diagramId]  → Diagram viewer with detection overlay
/vision/projects/[id]/reports/[reportId]    → Report viewer
/vision/configs                   → Configuration library
```

### Key Components

| Component | Purpose |
|-----------|---------|
| `VisionHome` | Project grid with stats tiles (total projects, diagrams analyzed, items detected, total estimated value) |
| `ProjectDetail` | Tabbed project view: Diagrams, Analysis, Reports, Configuration, Pricing |
| `DiagramCanvas` | Interactive diagram viewer using Konva.js/Canvas API with zoom, pan |
| `DetectionOverlay` | Renders bounding boxes on DiagramCanvas, click-to-select |
| `DetectionTable` | Sortable/filterable table of all detections |
| `DetectionEditor` | Side panel for editing a detection (class, label, notes) |
| `ReportTable` | Grouped, sortable report with quantity subtotals |
| `PricingEditor` | CRUD interface for pricing tables |
| `BOMViewer` | Bill of Materials with cost rollup |
| `ConfigBuilder` | Diagram type configuration wizard |
| `RuleEditor` | Visual rule builder for detection rules |
| `ModelSelector` | AI model selection per pipeline stage |

---

## 6. Processing Queue Architecture

Vision uses the same Redis + BullMQ pattern as Pulse for async diagram processing:

```
┌──────────┐     ┌─────────────┐     ┌──────────────┐     ┌──────────┐
│  Upload   │────▶│  vision:    │────▶│  Worker      │────▶│  Update  │
│  Endpoint │     │  process    │     │  (detection  │     │  DB +    │
│           │     │  queue      │     │   pipeline)  │     │  Notify  │
└──────────┘     └─────────────┘     └──────────────┘     └──────────┘
                       │
                  ┌────┴────┐
                  │ Priority │
                  │ Levels:  │
                  │ 1=urgent │
                  │ 5=normal │
                  │ 10=batch │
                  └─────────┘
```

### Queue Jobs

| Queue | Job Type | Description |
|-------|----------|-------------|
| `vision:process` | `detect_diagram` | Full pipeline: preprocess → detect → OCR → analyze |
| `vision:process` | `reprocess_diagram` | Re-run with different config |
| `vision:report` | `generate_report` | Build report from detections |
| `vision:export` | `export_report` | Generate PDF/Excel file |
| `vision:bom` | `generate_bom` | Build BOM from report + pricing |

---

## 7. Security & Access Control

| Aspect | Implementation |
|--------|---------------|
| **Authentication** | JWT Bearer via `authMiddleware` (same as Sense/Pulse) |
| **RBAC** | `vision:read`, `vision:write`, `vision:admin` permissions |
| **File Access** | Diagrams served through authenticated API (not direct URLs) |
| **Encryption** | Files encrypted at rest using platform credential vault |
| **Audit** | All mutations logged to `vision_audit_log` |
| **Rate Limiting** | Detection API: 10 concurrent jobs per user |

---

## 8. Integration Points

| System | Integration | Direction |
|--------|-------------|-----------|
| **Orbit** | Index detection results as searchable knowledge | Vision → Orbit |
| **Sense** | Feed detection data into analytics dashboards | Vision → Sense |
| **Model Hub** | Use platform LLM configuration for Vision LLM | Shared |
| **Credential Vault** | Store API keys for external AI providers | Shared |
| **Connector Framework** | Future: pull diagrams from SharePoint, S3, etc. | Inbound |
