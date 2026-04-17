# Phase 2 — AI Detection Engine

> **Phase:** 2 of 7 | **Name:** AI Detection Engine  
> **Effort:** 4 weeks | **Status:** In Progress (MVP slice shipped)  
> **Dependencies:** Phase 1 complete, AI service running, GPU infrastructure (optional but recommended)

---

## Goal

Build the core AI detection pipeline that identifies symbols, components, and objects in engineering diagrams. This phase implements the multi-model architecture: computer vision for detection, enhanced OCR for label association, and LLM Vision for semantic understanding. By the end, users can upload a P&ID and see all detected components with bounding boxes overlaid on the diagram.

### MVP shipped in this iteration

- AI service detection endpoint added: `POST /vision/detect` (LLM-first heuristic scaffold using OCR blocks/text).
- Backend detection persistence added:
  - `vision_detections` table (Phase 2 MVP schema)
  - `POST /v1/vision/projects/:id/diagrams/:diagramId/detect`
  - `GET /v1/vision/projects/:id/diagrams/:diagramId/detections`
  - manual CRUD endpoints for detections
- Frontend project page now includes **Analysis** tab with:
  - Run detection button
  - detection results table (class/category/label/tag/confidence/source)

This is intentionally a Phase 2 MVP baseline, not the full YOLO + queue + canvas implementation yet.

---

## Deliverables

| # | Deliverable | Type |
|---|-------------|------|
| 1 | Object detection service (YOLO / Grounding DINO) | AI Service |
| 2 | LLM Vision analysis endpoint | AI Service |
| 3 | Detection pipeline orchestrator | AI Service |
| 4 | Label-symbol association algorithm | AI Service |
| 5 | Detection storage and querying | Backend |
| 6 | BullMQ processing queue for async detection | Backend |
| 7 | Interactive diagram canvas with detection overlays | Frontend |
| 8 | Detection table with filtering/sorting | Frontend |
| 9 | Manual detection add/edit/delete | Frontend |

---

## 1. AI Model Selection Strategy

### Recommended Multi-Model Approach

Vision uses a layered model strategy where different models handle different aspects of detection. The choice of primary detection model depends on the use case:

### Model Comparison Matrix

| Criterion | YOLOv8/v11 | Grounding DINO | Florence-2 | GPT-4o Vision | Claude Vision |
|-----------|-----------|----------------|------------|---------------|---------------|
| **Detection Speed** | ~50ms | ~200ms | ~300ms | ~3s | ~3s |
| **Zero-Shot Ability** | No (needs training) | Yes (text-prompted) | Yes (multi-task) | Yes | Yes |
| **Accuracy (trained)** | Highest | High | Medium-High | N/A | N/A |
| **Custom Symbols** | Needs fine-tuning | Text prompts | Prompts | Prompts | Prompts |
| **Cost** | Free (local) | Free (local) | Free (local) | $0.01/image | $0.01/image |
| **GPU Required** | Yes (inference) | Yes | Yes | No (API) | No (API) |
| **Best For** | Known symbol sets | New diagram types | General purpose | Semantic analysis | Reasoning |

### Recommended Pipeline per Diagram Type

| Diagram Type | Detection Model | OCR | LLM Analysis |
|-------------|----------------|-----|--------------|
| **P&ID (Standard)** | YOLOv8 (fine-tuned) + Grounding DINO (fallback) | PaddleOCR | GPT-4o |
| **P&ID (First Time)** | Grounding DINO (zero-shot) | PaddleOCR | GPT-4o |
| **Electrical** | YOLOv8 (fine-tuned) | PaddleOCR | GPT-4o |
| **Structural** | Florence-2 (general) | PaddleOCR | Claude Vision |
| **Generic/Unknown** | GPT-4o Vision (full analysis) | PaddleOCR | GPT-4o |

### Getting Started Without GPU

For initial deployment without GPU infrastructure, the pipeline can operate in **LLM-Vision-Primary** mode:

```
Stage 1: Pre-process (CPU — OpenCV)
Stage 2: GPT-4o Vision detection (API — no GPU needed)
Stage 3: PaddleOCR text extraction (CPU)
Stage 4: GPT-4o structured classification (API)
Stage 5: Post-processing (CPU)
```

This provides immediate functionality while YOLO fine-tuning datasets are prepared.

---

## 2. Detection Pipeline Implementation

### File: `apps/ai-service/app/services/vision/detector.py`

```python
class VisionDetectionPipeline:
    """
    Orchestrates the multi-stage detection pipeline.
    Each stage is pluggable — models can be swapped via config.
    """

    async def run(self, image_path: str, config: DiagramConfig) -> DetectionResult:
        """
        Full detection pipeline:
        1. Pre-process image
        2. Run object detection model
        3. Run OCR extraction
        4. Run LLM Vision analysis
        5. Post-process: merge, associate, classify
        """

    async def _preprocess(self, image_path: str) -> ProcessedImage:
        """Enhance, de-skew, normalize resolution."""

    async def _detect_objects(self, image: ProcessedImage, config) -> List[RawDetection]:
        """Run primary detection model (YOLO, DINO, Florence, or LLM Vision)."""

    async def _extract_text(self, image: ProcessedImage, regions: List) -> List[TextRegion]:
        """Enhanced OCR with region-specific extraction."""

    async def _analyze_with_llm(self, image, detections, text_regions, config) -> EnrichedResult:
        """LLM Vision for semantic classification and relationship inference."""

    async def _post_process(self, detections, text_regions, analysis, config) -> FinalResult:
        """NMS, label association, rule application, confidence filtering."""
```

### Detection Data Structures

```python
@dataclass
class RawDetection:
    bbox: BoundingBox          # (x, y, w, h) normalized 0-1
    class_name: str            # detected class label
    confidence: float          # 0.0 to 1.0
    model_source: str          # which model produced this

@dataclass
class TextRegion:
    text: str
    bbox: BoundingBox
    confidence: float
    text_type: str             # 'tag', 'label', 'annotation', 'title_block'

@dataclass
class EnrichedDetection:
    bbox: BoundingBox
    class_name: str
    class_category: str        # grouping category
    confidence: float
    label_text: Optional[str]  # associated text label
    tag_number: Optional[str]  # extracted tag (e.g., FV-1001)
    description: str           # AI-generated description
    model_source: str
    metadata: dict             # additional attributes (size, material, rating)
```

---

## 3. Object Detection Models

### 3A. YOLO Integration

```python
# apps/ai-service/app/services/vision/models/yolo_detector.py

from ultralytics import YOLO

class YOLODetector:
    def __init__(self, model_path: str = "yolov8n.pt"):
        self.model = YOLO(model_path)

    async def detect(self, image_path: str, confidence: float = 0.5) -> List[RawDetection]:
        results = self.model(image_path, conf=confidence)
        detections = []
        for r in results:
            for box in r.boxes:
                detections.append(RawDetection(
                    bbox=BoundingBox.from_xyxy(box.xyxy[0], image_size),
                    class_name=r.names[int(box.cls)],
                    confidence=float(box.conf),
                    model_source='yolov8'
                ))
        return detections
```

**Fine-Tuning Strategy for P&ID:**
1. Collect 200-500 annotated P&ID images (ISA standard symbols)
2. Label using Roboflow or CVAT (free annotation tools)
3. Train YOLOv8 on P&ID symbol dataset (~2 hours on single GPU)
4. Classes: valve, pump, compressor, heat_exchanger, tank, instrument, pipe_junction, reducer, etc.
5. Export trained model, deploy alongside base model

### 3B. Grounding DINO (Zero-Shot Detection)

```python
# apps/ai-service/app/services/vision/models/grounding_dino_detector.py

class GroundingDINODetector:
    """
    Text-prompted object detection — no training required.
    User provides text descriptions, model finds matching regions.
    """

    async def detect(self, image_path: str, text_prompt: str,
                     confidence: float = 0.3) -> List[RawDetection]:
        """
        text_prompt examples:
          P&ID: "valve. pump. heat exchanger. instrument. tank. compressor."
          Electrical: "switch. breaker. transformer. motor. relay. fuse."
        """
```

### 3C. LLM Vision Detection (No-GPU Fallback)

```python
# apps/ai-service/app/services/vision/models/llm_vision_detector.py

class LLMVisionDetector:
    """
    Uses GPT-4o / Claude Vision to detect and classify objects.
    Slower but requires no local GPU. Best for zero-shot on unknown diagrams.
    """

    DETECTION_PROMPT = """
    Analyze this engineering diagram and identify all components/symbols.
    For each detected item, provide:
    - class_name: the type of component (e.g., valve, pump, instrument)
    - bbox: approximate bounding box as [x%, y%, width%, height%] of image
    - confidence: your confidence (0-1) in the detection
    - label_text: any associated text label visible near the component
    - tag_number: the instrument/equipment tag if visible (e.g., FV-1001)
    - description: brief description of the component

    Return as JSON array. Be thorough — identify every distinct component.
    """

    async def detect(self, image_path: str, diagram_type: str,
                     custom_prompt: str = None) -> List[RawDetection]:
        """Send image to LLM Vision API, parse structured response."""
```

---

## 4. Label-Symbol Association Algorithm

A critical step: matching OCR-extracted text labels to detected symbols.

```python
# apps/ai-service/app/services/vision/association.py

class LabelSymbolAssociator:
    """
    Associates text regions (labels) with detected symbols using:
    1. Proximity matching — nearest text to each symbol
    2. Directional bias — labels typically above/below/right of symbols
    3. Line tracing — text connected by leader lines
    4. Pattern matching — tag numbers (e.g., FV-1001) matched to instruments
    """

    def associate(self,
                  detections: List[RawDetection],
                  text_regions: List[TextRegion],
                  config: AssociationConfig) -> List[EnrichedDetection]:

        for detection in detections:
            candidates = self._find_nearby_text(detection.bbox, text_regions,
                                                 max_distance=config.max_association_distance)
            best_match = self._rank_candidates(detection, candidates, config)
            if best_match:
                detection.label_text = best_match.text
                detection.tag_number = self._extract_tag(best_match.text)

        return detections

    def _find_nearby_text(self, bbox, text_regions, max_distance) -> List[TextRegion]:
        """Find text regions within max_distance of the bbox center."""

    def _rank_candidates(self, detection, candidates, config) -> Optional[TextRegion]:
        """
        Rank by:
        - Distance (closer = better)
        - Direction (above > right > below > left for most diagrams)
        - Pattern match (tag pattern for instruments)
        """

    def _extract_tag(self, text: str) -> Optional[str]:
        """Extract instrument/equipment tag from text (e.g., FV-1001, P-101A)."""
        patterns = [
            r'[A-Z]{1,4}-\d{3,5}[A-Z]?',  # Standard ISA tags
            r'[A-Z]{1,3}\d{3,5}',           # Compact tags
        ]
```

---

## 5. Detection API Endpoint

### AI Service: `POST /vision/detect`

```python
@vision_router.post("/vision/detect")
async def detect_objects(request: VisionDetectRequest) -> VisionDetectResponse:
    """
    Run full detection pipeline on a diagram image.

    Request:
    {
        "image_url": "...",          # or image_base64
        "diagram_type": "pid",
        "detection_model": "yolov8", # yolov8 | grounding_dino | florence2 | llm_vision
        "ocr_engine": "paddleocr",
        "llm_model": "gpt-4o",
        "confidence_threshold": 0.5,
        "text_prompt": "valve. pump. heat exchanger.",  # for grounding_dino
        "custom_prompt": "...",       # for llm_vision
        "enable_association": true,
        "enable_llm_analysis": true
    }

    Response:
    {
        "detections": [...],          # List of EnrichedDetection
        "text_regions": [...],        # All OCR text
        "metadata": {
            "title_block": {...},
            "diagram_info": {...}
        },
        "pipeline_stats": {
            "preprocess_ms": 120,
            "detection_ms": 450,
            "ocr_ms": 800,
            "llm_analysis_ms": 2300,
            "post_process_ms": 50,
            "total_ms": 3720
        },
        "models_used": {
            "detection": "yolov8",
            "ocr": "paddleocr",
            "llm": "gpt-4o"
        }
    }
    """
```

---

## 6. Backend Detection Storage & Queue

### Detection Table (added in Phase 2 migration)

```sql
CREATE TABLE IF NOT EXISTS vision_detections (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    diagram_id      TEXT NOT NULL REFERENCES vision_diagrams(id),
    class_name      TEXT NOT NULL,
    class_category  TEXT,
    confidence      REAL NOT NULL,
    bbox_x          REAL NOT NULL,
    bbox_y          REAL NOT NULL,
    bbox_width      REAL NOT NULL,
    bbox_height     REAL NOT NULL,
    label_text      TEXT,
    tag_number      TEXT,
    description     TEXT,
    detection_source TEXT DEFAULT 'auto',
    model_used      TEXT,
    metadata        TEXT DEFAULT '{}',
    verified        INTEGER DEFAULT 0,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_detections_diagram ON vision_detections(diagram_id);
CREATE INDEX IF NOT EXISTS idx_detections_class ON vision_detections(class_name);
```

### Processing Queue

```typescript
// apps/api/src/services/vision/detection-queue.ts

import { Queue, Worker } from 'bullmq';

const visionQueue = new Queue('vision:process', { connection: redis });

// Job types
interface DetectDiagramJob {
    type: 'detect_diagram';
    diagramId: string;
    projectId: string;
    userId: string;
    config: {
        detection_model: string;
        ocr_engine: string;
        llm_model: string;
        confidence_threshold: number;
    };
}

// Worker processes jobs sequentially (GPU-bound)
const worker = new Worker('vision:process', async (job) => {
    const { diagramId, config } = job.data;

    // 1. Update status to 'processing'
    await updateDiagramStatus(diagramId, 'processing');

    // 2. Call AI service detection pipeline
    const result = await callAIService('/vision/detect', {
        image_url: getDiagramImageUrl(diagramId),
        ...config
    });

    // 3. Store detections in database
    await storeDetections(diagramId, result.detections);

    // 4. Update diagram stats and status
    await updateDiagramStatus(diagramId, 'completed', {
        detection_count: result.detections.length
    });

}, { concurrency: 3 }); // 3 concurrent detection jobs
```

---

## 7. Frontend — Interactive Diagram Canvas

### Component: `DiagramCanvas.tsx`

Uses **Konva.js** (React-Konva) for high-performance 2D canvas rendering:

```
┌─────────────────────────────────────────────────────────────┐
│  M422 - Piping & Instrumentation Diagram    [🔍+] [🔍-] [⟳]│
├─────────────────────────────────────────────────────────────┤
│                                                             │
│    ┌──────────────────────────────────────────────┐        │
│    │                                              │        │
│    │    [Diagram Image]                           │        │
│    │                                              │        │
│    │    ┌─────┐   Detected objects shown as       │        │
│    │    │ FV  │   colored bounding boxes:         │        │
│    │    │1001 │   - Green: valve (high conf)      │        │
│    │    └──┬──┘   - Blue: instrument              │        │
│    │       │      - Orange: pump                  │        │
│    │    ┌──┴──┐   - Yellow: low confidence        │        │
│    │    │ P   │                                   │        │
│    │    │101A │   Click box → shows detail panel  │        │
│    │    └─────┘                                   │        │
│    │                                              │        │
│    └──────────────────────────────────────────────┘        │
│                                                             │
│  Selected: FV-1001 — Control Valve — 95% confidence        │
│  [Edit] [Verify ✓] [Delete]                                │
└─────────────────────────────────────────────────────────────┘
```

**Features:**
- Zoom (scroll wheel, buttons), pan (drag), fit-to-screen
- Detection overlays: colored rectangles with class labels
- Color coding by category or confidence level
- Click detection → highlight + show details
- Hover tooltip with quick info
- Toggle overlay visibility
- Manual detection mode: draw bounding box to add detection

### Component: `DetectionTable.tsx`

```
┌──────────────────────────────────────────────────────────────┐
│  Detections (47 found)        [Search...] [Filter ▾] [Export]│
├────┬───────────┬──────────┬──────────┬─────┬────────┬───────┤
│ #  │ Tag       │ Type     │ Category │ Conf│ Status │ ···   │
├────┼───────────┼──────────┼──────────┼─────┼────────┼───────┤
│ 1  │ FV-1001   │ Valve    │ Control  │ 95% │ ✓ Auto │       │
│ 2  │ FV-1002   │ Valve    │ Control  │ 92% │ ✓ Auto │       │
│ 3  │ P-101A    │ Pump     │ Rotating │ 88% │ ○ Auto │       │
│ 4  │ TI-1003   │ Instrum. │ Temp     │ 91% │ ✓ Auto │       │
│ 5  │ —         │ Unknown  │ —        │ 45% │ ⚠ Low  │       │
│ ...│           │          │          │     │        │       │
├────┴───────────┴──────────┴──────────┴─────┴────────┴───────┤
│  Summary: 20 Valves · 8 Pumps · 12 Instruments · 7 Other   │
└──────────────────────────────────────────────────────────────┘
```

**Features:**
- Sortable by any column
- Filterable by type, category, confidence range, verified status
- Click row → highlights on diagram canvas (bidirectional)
- Inline edit for class, tag, description
- Bulk verify / bulk delete
- Summary bar with category counts

---

## 8. Manual Detection Editing

Users must be able to correct AI detections:

### Add Detection
1. Click "Add Detection" button
2. Draw bounding box on canvas
3. Fill in class, tag, description
4. Saved with `detection_source = 'manual'`

### Edit Detection
1. Click detection on canvas or table
2. Edit panel opens with all fields
3. Changes saved with `detection_source = 'corrected'`

### Delete Detection
1. Select detection(s)
2. Confirm deletion
3. Soft-delete (keep for training data)

### API Endpoints
```
POST   /v1/vision/projects/:id/diagrams/:did/detections       → Add
PATCH  /v1/vision/projects/:id/diagrams/:did/detections/:detId → Edit
DELETE /v1/vision/projects/:id/diagrams/:did/detections/:detId → Delete
POST   /v1/vision/projects/:id/diagrams/:did/detections/:detId/verify → Verify
POST   /v1/vision/projects/:id/diagrams/:did/detections/bulk-verify   → Bulk verify
```

---

## 9. Python Dependencies (Phase 2 additions)

```
# Object Detection
ultralytics>=8.1.0            # YOLOv8/v11
groundingdino-py>=0.4.0       # Grounding DINO (optional, GPU)
transformers>=4.40.0           # Florence-2, SAM (optional)
torch>=2.2.0                   # PyTorch backend
torchvision>=0.17.0

# Image Processing
opencv-python-headless>=4.8.0
Pillow>=10.0.0
numpy>=1.26.0
scipy>=1.12.0                  # For NMS, spatial calculations
```

---

## 10. Implementation Checklist

### AI Service (Week 1-2)
- [ ] Create `apps/ai-service/app/services/vision/` package
- [ ] Implement `VisionDetectionPipeline` orchestrator
- [ ] Implement `YOLODetector` (with pre-trained model)
- [ ] Implement `LLMVisionDetector` (GPT-4o fallback)
- [ ] Implement `LabelSymbolAssociator`
- [ ] Implement post-processing (NMS, confidence filter)
- [ ] Create `POST /vision/detect` endpoint
- [ ] Add model loading and caching

### Backend (Week 2-3)
- [ ] Add Phase 2 migration (vision_detections table)
- [ ] Create detection queue (`vision:process`)
- [ ] Create detection worker
- [ ] Add detection CRUD endpoints to `vision.ts`
- [ ] Add manual detection add/edit/delete
- [ ] Add diagram reprocess endpoint

### Frontend (Week 3-4)
- [ ] Install and configure `react-konva`
- [ ] Implement `DiagramCanvas` with zoom/pan
- [ ] Implement `DetectionOverlay` (bounding boxes)
- [ ] Implement `DetectionTable` with sort/filter
- [ ] Implement detection selection (canvas ↔ table sync)
- [ ] Implement manual detection drawing
- [ ] Implement detection editing panel
- [ ] Add processing status indicators

---

## Acceptance Criteria

1. Uploading a P&ID triggers the detection pipeline automatically
2. Detection results appear within 60 seconds for a single diagram
3. Detected objects show as colored bounding boxes on the diagram
4. Users can click a detection to see its details
5. Detection table shows all items with sorting and filtering
6. Users can manually add, edit, and delete detections
7. At least 3 detection approaches work: YOLO, LLM Vision, and Grounding DINO
8. OCR text is associated with nearby detected symbols
9. Processing queue handles multiple concurrent diagrams
10. Failed detections show error messages and allow retry
