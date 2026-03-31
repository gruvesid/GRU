# Phase 6 — Advanced AI & Multi-Model Orchestration

> **Phase:** 6 of 7 | **Name:** Advanced AI  
> **Effort:** 3 weeks | **Status:** Not Started  
> **Dependencies:** Phases 2–5 stable

---

## Goal

Elevate Vision's AI capabilities with multi-model orchestration, YOLO fine-tuning pipelines, accuracy feedback loops, and intelligent model selection. This phase transforms Vision from using pre-trained models to learning and improving from user corrections, achieving engineering-grade accuracy over time.

---

## Deliverables

| # | Deliverable | Type |
|---|-------------|------|
| 1 | Multi-model orchestration engine | AI Service |
| 2 | Model registry and hot-swap | AI Service + Backend |
| 3 | YOLO fine-tuning pipeline | AI Service |
| 4 | Feedback-driven accuracy improvement | Backend + AI Service |
| 5 | Ensemble detection (multi-model voting) | AI Service |
| 6 | Symbol embedding search (find similar) | AI Service |
| 7 | Auto-model selection per diagram type | AI Service |
| 8 | Model performance dashboard | Frontend |
| 9 | Training data management UI | Frontend |
| 10 | A/B comparison of model results | Frontend |

---

## 1. Multi-Model Orchestration

### Model Registry

```python
# apps/ai-service/app/services/vision/model_registry.py

class VisionModelRegistry:
    """
    Manages available models, their capabilities, and loading/unloading.
    Models are registered with metadata about what they can do.
    """

    def __init__(self):
        self.models: Dict[str, ModelInfo] = {}
        self.loaded_models: Dict[str, Any] = {}

    def register(self, model_id: str, info: ModelInfo):
        """Register a model with its capabilities."""

    def load(self, model_id: str) -> Any:
        """Load model into memory (lazy loading, LRU eviction)."""

    def unload(self, model_id: str):
        """Unload model to free memory."""

    def get_best_model(self, task: str, diagram_type: str) -> ModelInfo:
        """Select best model for a given task + diagram type."""


@dataclass
class ModelInfo:
    model_id: str
    model_type: str          # detection | ocr | llm_vision | segmentation
    provider: str            # ultralytics | huggingface | openai | anthropic | custom
    capabilities: List[str]  # ['pid_symbols', 'electrical', 'general']
    accuracy_scores: Dict    # {diagram_type: f1_score}
    inference_speed_ms: int
    requires_gpu: bool
    model_path: str          # local path or API endpoint
    config: dict
```

### Orchestration Strategies

| Strategy | Description | When to Use |
|----------|-------------|-------------|
| **Single Model** | Use one detection model | Known diagram type with trained model |
| **Cascade** | Try fast model first, fallback to slow | Speed-critical with quality fallback |
| **Ensemble** | Run multiple models, merge results | Maximum accuracy required |
| **Selective** | Different models for different regions | Complex diagrams with mixed content |

```python
class ModelOrchestrator:
    """
    Coordinates multiple models based on the selected strategy.
    """

    async def detect_single(self, image, model_id, config):
        """Run single model detection."""

    async def detect_cascade(self, image, models: List[str], config):
        """
        Try models in order. Use faster model results if confidence
        is above threshold; otherwise fall through to next model.
        """
        for model_id in models:
            results = await self.detect_single(image, model_id, config)
            avg_confidence = mean([d.confidence for d in results])
            if avg_confidence >= config.cascade_threshold:
                return results
        return results  # last model results

    async def detect_ensemble(self, image, models: List[str], config):
        """
        Run all models in parallel, merge results using:
        - Weighted Box Fusion (WBF) for overlapping detections
        - Union for non-overlapping detections
        - Confidence boosted when multiple models agree
        """
        all_results = await asyncio.gather(*[
            self.detect_single(image, m, config) for m in models
        ])
        return self._weighted_box_fusion(all_results, config.model_weights)

    def _weighted_box_fusion(self, all_results, weights) -> List[Detection]:
        """
        Merge detections from multiple models:
        1. Cluster detections by IoU overlap
        2. For each cluster, produce weighted average bbox
        3. Boost confidence when models agree
        4. Flag disagreements for review
        """
```

---

## 2. YOLO Fine-Tuning Pipeline

### Training Data from User Corrections

Every time a user corrects, adds, or removes a detection, the correction is stored as training data:

```python
class TrainingDataCollector:
    """
    Collects training annotations from user interactions:
    - Verified detections → positive examples
    - Corrected detections → corrected labels
    - Manually added → new examples
    - Deleted detections → hard negatives
    """

    def collect_from_project(self, project_id: str) -> TrainingDataset:
        """
        Export all verified/corrected detections from a project
        as YOLO-format annotations:
        - images/ directory with diagram images
        - labels/ directory with bounding box annotations
        - data.yaml with class definitions
        """

    def export_yolo_format(self, dataset: TrainingDataset, output_dir: str):
        """
        YOLO annotation format:
        class_id center_x center_y width height (all normalized 0-1)
        """
```

### Fine-Tuning Service

```python
# apps/ai-service/app/services/vision/training.py

class YOLOFineTuner:
    """
    Fine-tune YOLOv8 on user-corrected detection data.
    """

    async def start_training(self, config: TrainingConfig) -> TrainingJob:
        """
        Launch fine-tuning job:
        1. Prepare dataset (split train/val 80/20)
        2. Start YOLOv8 training with base model
        3. Monitor metrics (mAP, loss)
        4. Save best checkpoint
        5. Register new model in registry
        """
        model = YOLO(config.base_model)  # e.g., yolov8n.pt
        results = model.train(
            data=config.data_yaml,
            epochs=config.epochs,          # default 50
            imgsz=config.image_size,       # default 1280
            batch=config.batch_size,       # default 8
            name=config.model_name,
            patience=10,                   # early stopping
        )
        return TrainingJob(
            model_path=results.save_dir / 'best.pt',
            metrics=results.results_dict,
            classes=config.classes
        )

    async def evaluate(self, model_path: str, test_data: str) -> EvalMetrics:
        """Evaluate fine-tuned model on held-out test set."""
        model = YOLO(model_path)
        metrics = model.val(data=test_data)
        return EvalMetrics(
            mAP50=metrics.box.map50,
            mAP50_95=metrics.box.map,
            precision=metrics.box.mp,
            recall=metrics.box.mr,
            per_class=metrics.box.maps  # per-class mAP
        )
```

### Training API Endpoints

```
POST   /vision/training/prepare-dataset    → Export training data from project
POST   /vision/training/start              → Launch fine-tuning job
GET    /vision/training/status/:jobId      → Training progress
GET    /vision/training/metrics/:jobId     → Training metrics (loss, mAP)
POST   /vision/training/evaluate           → Evaluate model on test set
POST   /vision/training/deploy             → Register trained model
```

---

## 3. Feedback-Driven Accuracy Loop

```
┌──────────────────────────────────────────────────────────────┐
│                   ACCURACY IMPROVEMENT LOOP                   │
│                                                              │
│  ┌────────┐    ┌────────┐    ┌────────┐    ┌────────────┐  │
│  │ Detect  │───▶│ User   │───▶│ Collect│───▶│ Fine-Tune  │  │
│  │ (Auto)  │    │ Review │    │ Data   │    │ Model      │  │
│  └────────┘    └────┬───┘    └────────┘    └─────┬──────┘  │
│       ▲             │                            │          │
│       │             │  • Verify ✓                │          │
│       │             │  • Correct ✎               │          │
│       │             │  • Add +                   │          │
│       │             │  • Delete ✕                ▼          │
│       │                                    ┌────────────┐   │
│       └────────────────────────────────────│ Deploy New │   │
│                                            │ Model      │   │
│                                            └────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

### Accuracy Tracking

```python
class AccuracyTracker:
    """
    Track detection accuracy per model, diagram type, and class.
    """

    def record_feedback(self, detection_id: str, feedback_type: str, correction: dict):
        """
        feedback_type: 'verified' | 'corrected' | 'added' | 'deleted'
        """

    def calculate_metrics(self, model_id: str, diagram_type: str) -> AccuracyMetrics:
        """
        Calculate from user feedback:
        - Precision: verified / (verified + deleted false positives)
        - Recall: verified / (verified + added false negatives)
        - Correction rate: corrected / total
        """

    def should_retrain(self, model_id: str, diagram_type: str) -> bool:
        """
        Trigger retraining when:
        - > 100 new corrections accumulated
        - Correction rate > 20%
        - New classes added
        """
```

---

## 4. Symbol Embedding Search

Use vector embeddings to find visually similar symbols across diagrams:

```python
class SymbolEmbeddingService:
    """
    Embed cropped symbol images into vector space.
    Enables "find similar" and "classify by similarity" features.
    """

    async def embed_detection(self, image, bbox) -> List[float]:
        """Crop detection region, generate CLIP/DINOv2 embedding."""

    async def find_similar(self, embedding, collection, top_k=10) -> List[Match]:
        """Search Qdrant for visually similar symbols."""

    async def classify_by_similarity(self, embedding, known_classes) -> str:
        """Classify unknown symbol by similarity to known class embeddings."""
```

### Qdrant Collection: `vision_symbols_{projectId}`

Each detection's cropped image is embedded and stored for:
- "Find similar across all diagrams" feature
- Training data augmentation
- Symbol classification for new/unknown types

---

## 5. Auto-Model Selection

```python
class AutoModelSelector:
    """
    Automatically select the best model configuration for a diagram
    based on diagram type, available models, and historical accuracy.
    """

    async def recommend(self, diagram_type: str, sample_image: str) -> ModelConfig:
        """
        Recommendation algorithm:
        1. Check if fine-tuned model exists for this diagram type
        2. If yes and accuracy > 85%, use it
        3. If no fine-tuned model, analyze sample image with LLM Vision
        4. Based on LLM analysis, select detection model:
           - Many standard symbols → Grounding DINO with text prompt
           - Complex/unknown → GPT-4o Vision full analysis
           - Simple/repetitive → Florence-2
        5. Return recommended model config
        """
```

---

## 6. Frontend — Model Performance Dashboard

```
┌─────────────────────────────────────────────────────────────┐
│  AI Model Performance                                       │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─── Active Models ────────────────────────────────────┐  │
│  │                                                     │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌────────────┐│  │
│  │  │ YOLOv8-PID   │  │ GPT-4o Vision│  │ PaddleOCR  ││  │
│  │  │ Detection    │  │ Analysis     │  │ OCR        ││  │
│  │  │ mAP: 89.2%  │  │ Accuracy: ~  │  │ Acc: 94%   ││  │
│  │  │ Speed: 52ms  │  │ Speed: 2.8s  │  │ Speed: 0.8s││  │
│  │  │ 234 diagrams │  │ 234 diagrams │  │ 234 diagram││  │
│  │  └──────────────┘  └──────────────┘  └────────────┘│  │
│  └─────────────────────────────────────────────────────┘  │
│                                                             │
│  ┌─── Accuracy Over Time ───────────────────────────────┐  │
│  │  [Line chart: accuracy % vs. date for each model]    │  │
│  │  Showing improvement after each fine-tuning cycle     │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
│  ┌─── Per-Class Performance ────────────────────────────┐  │
│  │                                                     │  │
│  │  Class            Precision  Recall  F1    Count    │  │
│  │  Gate Valve       94%        91%     92%   142      │  │
│  │  Control Valve    96%        88%     92%   98       │  │
│  │  Pump             90%        93%     91%   56       │  │
│  │  Instrument       88%        85%     86%   312      │  │
│  │  Heat Exchanger   92%        78%     84%   24       │  │
│  │  Unknown/Other    —          —       —     18       │  │
│  └─────────────────────────────────────────────────────┘  │
│                                                             │
│  ┌─── Training Data ───────────────────────────────────┐  │
│  │  Verified: 1,245 | Corrected: 156 | Added: 34       │  │
│  │  Total annotations: 1,435                            │  │
│  │  [Start Fine-Tuning] [Export Dataset]                │  │
│  └─────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

## 7. A/B Model Comparison

Allow users to compare detection results from different models side-by-side:

```
┌────────────────────────────────┬────────────────────────────────┐
│  Model A: YOLOv8-PID           │  Model B: GPT-4o Vision        │
│  52ms · 47 detections          │  2.8s · 43 detections          │
├────────────────────────────────┼────────────────────────────────┤
│                                │                                │
│  [Diagram with detections A]   │  [Diagram with detections B]   │
│                                │                                │
├────────────────────────────────┼────────────────────────────────┤
│  Agreed: 41 (87%)              │                                │
│  Only in A: 6 (13%)            │  Only in B: 2 (4%)             │
│  Disagreed class: 3            │                                │
├────────────────────────────────┴────────────────────────────────┤
│  [Accept A] [Accept B] [Merge Best] [Manual Review Differences] │
└─────────────────────────────────────────────────────────────────┘
```

---

## 8. Implementation Checklist

### AI Service (Week 1-2)
- [ ] Implement `VisionModelRegistry`
- [ ] Implement `ModelOrchestrator` (single, cascade, ensemble strategies)
- [ ] Implement Weighted Box Fusion for ensemble merging
- [ ] Implement `TrainingDataCollector` (export YOLO format)
- [ ] Implement `YOLOFineTuner` (training pipeline)
- [ ] Implement `AccuracyTracker` (feedback metrics)
- [ ] Implement `SymbolEmbeddingService` (CLIP/DINOv2 embeddings)
- [ ] Implement `AutoModelSelector`
- [ ] Add training API endpoints

### Backend (Week 2)
- [ ] Add `vision_model_configs` table migration
- [ ] Add model management endpoints
- [ ] Add feedback tracking endpoints
- [ ] Integrate model registry with detection pipeline
- [ ] Add training job status tracking

### Frontend (Week 2-3)
- [ ] Model performance dashboard page
- [ ] Per-class accuracy table
- [ ] Accuracy trend chart
- [ ] Training data stats and export
- [ ] Fine-tuning launch and monitoring
- [ ] A/B model comparison view
- [ ] Model selection in project settings

---

## Acceptance Criteria

1. Multiple detection models can be registered and hot-swapped
2. Ensemble mode runs 2+ models and merges results intelligently
3. User corrections are collected as training data
4. YOLO fine-tuning can be launched from the UI
5. Fine-tuned model shows measurable accuracy improvement
6. Per-class accuracy metrics are tracked and displayed
7. Auto-model selection recommends the best model for a diagram type
8. A/B comparison allows side-by-side evaluation of two models
9. Symbol embeddings enable "find similar" search
10. System recommends retraining when correction rate exceeds threshold
