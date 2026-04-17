# Phase 3 — Rules & Configuration Engine

> **Phase:** 3 of 7 | **Name:** Rules & Configuration  
> **Effort:** 3 weeks | **Status:** In Progress (MVP slice shipped)  
> **Dependencies:** Phase 2 (detection pipeline operational)

---

## Goal

Build a flexible, configurable rules engine that allows users to define how diagrams are analyzed. This makes Vision work for **any diagram type** — not just P&IDs. Users create diagram type configurations with custom symbol definitions, classification rules, prompt templates, and model selection. Configurations are reusable templates that can be shared across projects.

### MVP shipped in this iteration

- Backend:
  - `vision_diagram_configs` + `vision_detection_rules` schema
  - Built-in template seeding (P&ID + Electrical)
  - Config CRUD + rule CRUD
  - Config import/export endpoints
  - Rule application endpoint on diagram detections (`apply-config`)
- Frontend:
  - `/vision/configs` configuration library/editor page
  - Project analysis page supports selecting and applying config rules to current detections
- Tests:
  - `pnpm --filter api run vision:phase3-test`

This is the functional Phase 3 MVP baseline. Advanced visual rule builder and prompt editor UX are still pending for full phase completion.

---

## Deliverables

| # | Deliverable | Type |
|---|-------------|------|
| 1 | Diagram type configuration CRUD | Backend |
| 2 | Detection rules engine | Backend + AI Service |
| 3 | Prompt template system | Backend + AI Service |
| 4 | Built-in P&ID configuration template | Data |
| 5 | Built-in electrical schematic template | Data |
| 6 | Configuration builder UI | Frontend |
| 7 | Rule editor UI | Frontend |
| 8 | Prompt template editor | Frontend |
| 9 | Configuration import/export | Backend |
| 10 | Model selection per diagram type | Frontend + Backend |

---

## 1. Configuration Architecture

### The Configuration Hierarchy

```
┌─────────────────────────────────────────────────┐
│  DIAGRAM TYPE CONFIGURATION                      │
│                                                  │
│  ┌────────────────────────────────────────────┐  │
│  │  Identity                                  │  │
│  │  • Name: "P&ID Standard (ISA S5.1)"       │  │
│  │  • Type: pid                               │  │
│  │  • Description: ...                        │  │
│  └────────────────────────────────────────────┘  │
│                                                  │
│  ┌────────────────────────────────────────────┐  │
│  │  AI Model Selection                        │  │
│  │  • Detection: yolov8 (pid-symbols-v2.pt)  │  │
│  │  • OCR: paddleocr                          │  │
│  │  • LLM: gpt-4o                             │  │
│  │  • Confidence threshold: 0.5               │  │
│  └────────────────────────────────────────────┘  │
│                                                  │
│  ┌────────────────────────────────────────────┐  │
│  │  Symbol Definitions (what to detect)       │  │
│  │  • valve: "Control/isolation valve"        │  │
│  │  • pump: "Centrifugal/reciprocating pump"  │  │
│  │  • instrument: "Measurement instrument"    │  │
│  │  • ... (with optional reference images)    │  │
│  └────────────────────────────────────────────┘  │
│                                                  │
│  ┌────────────────────────────────────────────┐  │
│  │  Classification Rules (how to classify)    │  │
│  │  • Rule 1: tag matches /^FV/ → "Control V" │  │
│  │  • Rule 2: near "pump" label → "Pump"     │  │
│  │  • Rule 3: circle + cross → "Valve"       │  │
│  │  • ... (priority-ordered)                  │  │
│  └────────────────────────────────────────────┘  │
│                                                  │
│  ┌────────────────────────────────────────────┐  │
│  │  Prompt Templates (how AI analyzes)        │  │
│  │  • Detection prompt                        │  │
│  │  • Classification prompt                   │  │
│  │  • Relationship extraction prompt          │  │
│  │  • Summary/description prompt              │  │
│  └────────────────────────────────────────────┘  │
│                                                  │
│  ┌────────────────────────────────────────────┐  │
│  │  Post-Processing Settings                  │  │
│  │  • NMS IoU threshold: 0.45                 │  │
│  │  • Label association distance: 0.05        │  │
│  │  • Min detection area: 0.001               │  │
│  │  • Merge overlapping: true                 │  │
│  └────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
```

---

## 2. Database Tables

### `vision_diagram_configs` (created in Phase 1 architecture, populated in Phase 3)

```sql
CREATE TABLE IF NOT EXISTS vision_diagram_configs (
    id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    project_id            TEXT REFERENCES vision_projects(id),
    user_id               TEXT NOT NULL,
    name                  TEXT NOT NULL,
    diagram_type          TEXT NOT NULL,
    description           TEXT,
    is_template           INTEGER DEFAULT 0,
    is_builtin            INTEGER DEFAULT 0,
    detection_model       TEXT DEFAULT 'llm_vision',
    detection_model_path  TEXT,
    ocr_engine            TEXT DEFAULT 'paddleocr',
    llm_model             TEXT DEFAULT 'gpt-4o',
    confidence_threshold  REAL DEFAULT 0.5,
    symbol_definitions    TEXT DEFAULT '[]',
    classification_map    TEXT DEFAULT '{}',
    prompt_templates      TEXT DEFAULT '{}',
    post_processing       TEXT DEFAULT '{}',
    config                TEXT DEFAULT '{}',
    created_at            DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vision_detection_rules (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    config_id       TEXT NOT NULL REFERENCES vision_diagram_configs(id),
    name            TEXT NOT NULL,
    description     TEXT,
    rule_type       TEXT NOT NULL,
    condition       TEXT NOT NULL,
    action          TEXT NOT NULL,
    priority        INTEGER DEFAULT 0,
    enabled         INTEGER DEFAULT 1,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_rules_config ON vision_detection_rules(config_id);
```

---

## 3. Rules Engine

### Rule Types

| Rule Type | Description | Example |
|-----------|-------------|---------|
| `tag_pattern` | Match tag number against regex | `/^FV/` → classify as "Control Valve" |
| `text_match` | Match associated label text | contains "PUMP" → classify as "Pump" |
| `class_remap` | Remap detected class name | "generic_circle" → "Gauge" |
| `spatial` | Based on position/proximity | within 5% of title block → ignore |
| `size_filter` | Based on bounding box size | area < 0.001 → discard (noise) |
| `confidence_override` | Adjust confidence | class="valve" AND conf>0.8 → set verified |
| `composite` | AND/OR combinations | tag matches /^TI/ AND near "temperature" → "Temp Indicator" |
| `llm_classify` | Send to LLM for classification | unknown class → ask LLM to classify |

### Rule Condition Schema

```json
{
    "rule_type": "composite",
    "operator": "AND",
    "conditions": [
        {
            "field": "tag_number",
            "operator": "matches",
            "value": "^FV-\\d+"
        },
        {
            "field": "confidence",
            "operator": ">=",
            "value": 0.6
        }
    ]
}
```

### Rule Action Schema

```json
{
    "classify_as": "Control Valve",
    "set_category": "Valves",
    "set_subcategory": "Flow Control",
    "add_metadata": {
        "isa_symbol": "FV",
        "discipline": "Instrumentation"
    },
    "adjust_confidence": 0.1,
    "set_verified": true
}
```

### Rule Engine Implementation

```python
# apps/ai-service/app/services/vision/rules_engine.py

class VisionRulesEngine:
    """
    Processes detection results through user-defined rules.
    Rules are priority-ordered; first match wins (unless configured otherwise).
    """

    def apply_rules(self,
                    detections: List[EnrichedDetection],
                    rules: List[DetectionRule],
                    mode: str = 'first_match') -> List[EnrichedDetection]:
        """
        Apply rules to each detection.
        mode: 'first_match' (stop at first matching rule) or 'all' (apply all matching)
        """
        sorted_rules = sorted(rules, key=lambda r: r.priority, reverse=True)

        for detection in detections:
            for rule in sorted_rules:
                if rule.enabled and self._evaluate_condition(detection, rule.condition):
                    self._apply_action(detection, rule.action)
                    if mode == 'first_match':
                        break

        return detections

    def _evaluate_condition(self, detection, condition) -> bool:
        """Evaluate a rule condition against a detection."""
        if condition.get('operator') in ('AND', 'OR'):
            results = [self._evaluate_condition(detection, c)
                       for c in condition['conditions']]
            return all(results) if condition['operator'] == 'AND' else any(results)

        field = condition['field']
        op = condition['operator']
        value = condition['value']
        actual = getattr(detection, field, detection.metadata.get(field))

        if op == 'matches':
            return bool(re.match(value, str(actual or '')))
        elif op == 'contains':
            return value.lower() in str(actual or '').lower()
        elif op == '>=':
            return (actual or 0) >= value
        elif op == '<=':
            return (actual or 0) <= value
        elif op == '==':
            return actual == value
        # ... more operators

    def _apply_action(self, detection, action):
        """Apply a rule action to modify a detection."""
        if 'classify_as' in action:
            detection.class_name = action['classify_as']
        if 'set_category' in action:
            detection.class_category = action['set_category']
        if 'add_metadata' in action:
            detection.metadata.update(action['add_metadata'])
        if 'adjust_confidence' in action:
            detection.confidence = min(1.0, detection.confidence + action['adjust_confidence'])
        if 'set_verified' in action:
            detection.verified = action['set_verified']
```

---

## 4. Prompt Template System

### Built-in Prompt Variables

| Variable | Description | Example Value |
|----------|-------------|---------------|
| `{{diagram_type}}` | Configured diagram type | "P&ID" |
| `{{symbol_definitions}}` | List of expected symbols | "valve, pump, instrument..." |
| `{{classification_rules}}` | Summary of classification rules | "FV = Flow Valve, TI = Temp..." |
| `{{detected_objects}}` | Current detections (for enrichment) | JSON array |
| `{{ocr_text}}` | Extracted text from diagram | Full OCR output |
| `{{additional_context}}` | User-provided context | "This is a refinery P&ID..." |

### Default Prompt Templates

#### Detection Prompt
```
You are analyzing a {{diagram_type}} engineering diagram.

Expected components to detect:
{{symbol_definitions}}

For each component found, provide:
- class_name: component type
- bbox: [x%, y%, width%, height%] approximate bounding box
- confidence: detection confidence (0-1)
- tag_number: any visible tag/label
- description: brief description

Known classification rules:
{{classification_rules}}

Additional context: {{additional_context}}

Analyze thoroughly. Do not miss any components. Return as JSON array.
```

#### Classification Prompt
```
Given these detected objects from a {{diagram_type}} diagram:
{{detected_objects}}

And these OCR text extractions:
{{ocr_text}}

Classify each detection into the correct category. Associate tag numbers
with their components. For unrecognized items, provide your best assessment.

Return enriched detections as JSON with updated class_name, class_category,
tag_number, and description fields.
```

### Custom Prompt Support

Users can create fully custom prompts or modify the defaults. The template engine supports:
- Variable interpolation (`{{variable}}`)
- Conditional sections (`{{#if has_ocr}}...{{/if}}`)
- Iteration (`{{#each detections}}...{{/each}}`)

---

## 5. Built-in Configuration Templates

### Template: P&ID (ISA S5.1)

```json
{
    "name": "P&ID Standard (ISA S5.1)",
    "diagram_type": "pid",
    "is_builtin": true,
    "is_template": true,
    "detection_model": "llm_vision",
    "ocr_engine": "paddleocr",
    "llm_model": "gpt-4o",
    "confidence_threshold": 0.5,
    "symbol_definitions": [
        {"name": "gate_valve", "category": "Valves", "description": "Gate valve — two triangles meeting at a point"},
        {"name": "globe_valve", "category": "Valves", "description": "Globe valve — circle between two triangles"},
        {"name": "ball_valve", "category": "Valves", "description": "Ball valve — circle inside valve symbol"},
        {"name": "check_valve", "category": "Valves", "description": "Check valve — triangle with bar"},
        {"name": "control_valve", "category": "Valves", "description": "Control valve — valve with diaphragm actuator"},
        {"name": "butterfly_valve", "category": "Valves", "description": "Butterfly valve — line through circle"},
        {"name": "centrifugal_pump", "category": "Pumps", "description": "Circle with discharge arrow"},
        {"name": "reciprocating_pump", "category": "Pumps", "description": "Circle with triangle inside"},
        {"name": "compressor", "category": "Rotating Equipment", "description": "Circle with arrows"},
        {"name": "heat_exchanger", "category": "Heat Transfer", "description": "Circle with internal lines or shell-tube"},
        {"name": "tank", "category": "Vessels", "description": "Rectangle or cylinder shape"},
        {"name": "column", "category": "Vessels", "description": "Tall rectangle with internal trays"},
        {"name": "instrument", "category": "Instrumentation", "description": "Circle with letter codes (TI, FV, PI, etc.)"},
        {"name": "reducer", "category": "Piping", "description": "Tapered pipe section"},
        {"name": "strainer", "category": "Piping", "description": "Y or T shape with screen"},
        {"name": "orifice_plate", "category": "Instrumentation", "description": "Vertical line between two angles"}
    ],
    "classification_rules": {
        "tag_patterns": {
            "FV": "Flow Control Valve",
            "FCV": "Flow Control Valve",
            "TV": "Temperature Valve",
            "PV": "Pressure Valve",
            "LV": "Level Valve",
            "XV": "On-Off Valve",
            "HV": "Hand Valve",
            "TI": "Temperature Indicator",
            "TT": "Temperature Transmitter",
            "PI": "Pressure Indicator",
            "PT": "Pressure Transmitter",
            "FI": "Flow Indicator",
            "FT": "Flow Transmitter",
            "LI": "Level Indicator",
            "LT": "Level Transmitter",
            "P-": "Pump",
            "C-": "Compressor",
            "E-": "Heat Exchanger",
            "V-": "Vessel",
            "T-": "Tank",
            "D-": "Drum"
        }
    },
    "post_processing": {
        "nms_iou_threshold": 0.45,
        "label_association_distance": 0.06,
        "min_detection_area": 0.0008,
        "merge_overlapping": true
    }
}
```

### Template: Electrical Schematic

```json
{
    "name": "Electrical Schematic (IEC/ANSI)",
    "diagram_type": "electrical",
    "is_builtin": true,
    "is_template": true,
    "symbol_definitions": [
        {"name": "circuit_breaker", "category": "Protection", "description": "Switch with arc symbol"},
        {"name": "fuse", "category": "Protection", "description": "Inline rectangle or S-curve"},
        {"name": "relay", "category": "Control", "description": "Rectangle with coil symbol"},
        {"name": "contactor", "category": "Control", "description": "Switch with magnetic coil"},
        {"name": "motor", "category": "Loads", "description": "Circle with M"},
        {"name": "transformer", "category": "Power", "description": "Two coils (parallel lines)"},
        {"name": "capacitor", "category": "Components", "description": "Two parallel plates"},
        {"name": "resistor", "category": "Components", "description": "Zigzag line"},
        {"name": "switch", "category": "Control", "description": "Open/closed contact"},
        {"name": "terminal", "category": "Connections", "description": "Connection point / terminal block"},
        {"name": "ground", "category": "Connections", "description": "Earth/ground symbol"},
        {"name": "junction_box", "category": "Enclosures", "description": "Dashed rectangle"}
    ]
}
```

---

## 6. Frontend — Configuration Builder

### Configuration Library Page

```
┌─────────────────────────────────────────────────────────┐
│  Diagram Configurations       [+ New Configuration]     │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  Built-in Templates                                     │
│  ┌──────────────────┐  ┌──────────────────┐            │
│  │ 📋 P&ID Standard │  │ ⚡ Electrical    │            │
│  │ ISA S5.1         │  │ IEC/ANSI         │            │
│  │ 16 symbols       │  │ 12 symbols       │            │
│  │ [Use] [Clone]    │  │ [Use] [Clone]    │            │
│  └──────────────────┘  └──────────────────┘            │
│                                                         │
│  My Configurations                                      │
│  ┌──────────────────┐  ┌──────────────────┐            │
│  │ 🏗️ Custom P&ID   │  │ 📐 Structural   │            │
│  │ Refinery-specific │  │ Steel detailing  │            │
│  │ 22 symbols        │  │ 8 symbols        │            │
│  │ [Edit] [Export]   │  │ [Edit] [Export]  │            │
│  └──────────────────┘  └──────────────────┘            │
└─────────────────────────────────────────────────────────┘
```

### Configuration Editor (Tabbed)

```
┌─────────────────────────────────────────────────────────┐
│  Edit: Custom P&ID Configuration                [Save]  │
├──────┬──────┬──────┬──────┬──────────────────────────── │
│General│Models│Symbols│Rules│Prompts│Post-Process         │
├──────┴──────┴──────┴──────┴──────────────────────────── │
│                                                         │
│  === Symbols Tab ===                                    │
│                                                         │
│  [+ Add Symbol]                      [Import from CSV]  │
│                                                         │
│  ┌─────┬─────────────┬───────────┬──────────────────┐  │
│  │Icon │ Name         │ Category  │ Description      │  │
│  ├─────┼─────────────┼───────────┼──────────────────┤  │
│  │ ◇   │ gate_valve   │ Valves    │ Two triangles... │  │
│  │ ○   │ globe_valve  │ Valves    │ Circle between.. │  │
│  │ ◎   │ control_valve│ Valves    │ Valve with dia.. │  │
│  │ ⊕   │ pump         │ Pumps     │ Circle with...   │  │
│  │ □   │ instrument   │ Instr.    │ Circle with...   │  │
│  └─────┴─────────────┴───────────┴──────────────────┘  │
│                                                         │
│  === Rules Tab ===                                      │
│                                                         │
│  [+ Add Rule]                                           │
│                                                         │
│  Rule 1: Tag Pattern → Classification     [▲] [✎] [✕]  │
│  IF tag_number MATCHES /^FV/                            │
│  THEN classify_as = "Flow Control Valve"                │
│       set_category = "Valves"                           │
│                                                         │
│  Rule 2: Text Match → Classification      [▲] [✎] [✕]  │
│  IF label_text CONTAINS "PUMP"                          │
│  THEN classify_as = "Pump"                              │
│       set_category = "Rotating Equipment"               │
│                                                         │
│  === Prompts Tab ===                                    │
│                                                         │
│  Detection Prompt:                                      │
│  ┌────────────────────────────────────────────────┐    │
│  │ You are analyzing a {{diagram_type}} diagram.  │    │
│  │                                                │    │
│  │ Expected components:                           │    │
│  │ {{symbol_definitions}}                         │    │
│  │ ...                                            │    │
│  │                                           [Reset]│   │
│  └────────────────────────────────────────────────┘    │
│                                                         │
│  Available variables: {{diagram_type}}, {{symbol_...}}  │
└─────────────────────────────────────────────────────────┘
```

---

## 7. Configuration Import/Export

### Export Format

```json
{
    "vision_config_version": "1.0",
    "exported_at": "2026-03-30T12:00:00Z",
    "config": {
        "name": "...",
        "diagram_type": "...",
        "detection_model": "...",
        "symbol_definitions": [...],
        "classification_map": {...},
        "prompt_templates": {...},
        "post_processing": {...}
    },
    "rules": [
        {
            "name": "...",
            "rule_type": "...",
            "condition": {...},
            "action": {...},
            "priority": 0
        }
    ]
}
```

### API Endpoints
```
POST /v1/vision/configs/:configId/export   → Returns JSON file
POST /v1/vision/configs/import             → Accepts JSON, creates config + rules
```

---

## 8. Implementation Checklist

### Backend (Week 1-2)
- [ ] Add Phase 3 migration (vision_diagram_configs, vision_detection_rules)
- [ ] Config CRUD endpoints in `vision.ts`
- [ ] Rule CRUD endpoints
- [ ] Config import/export endpoints
- [ ] Seed built-in P&ID template
- [ ] Seed built-in electrical template
- [ ] Integrate config loading into detection pipeline

### AI Service (Week 2)
- [ ] Implement `VisionRulesEngine` in Python
- [ ] Implement prompt template rendering
- [ ] Update `/vision/detect` to accept config and rules
- [ ] Add `/vision/classify` endpoint (re-classify with new rules)

### Frontend (Week 2-3)
- [ ] Configuration library page (`/vision/configs`)
- [ ] Configuration editor (tabbed: General, Models, Symbols, Rules, Prompts, Post-Process)
- [ ] Symbol definition table with add/edit/delete
- [ ] Visual rule builder (condition → action)
- [ ] Prompt template editor with variable insertion
- [ ] Import/export buttons
- [ ] Link project to configuration

---

## Acceptance Criteria

1. Users can create custom diagram type configurations
2. Built-in P&ID and electrical templates are available
3. Users can define symbol lists with descriptions
4. Users can create detection rules (tag pattern, text match, etc.)
5. Rules are applied during detection post-processing
6. Users can customize LLM prompt templates with variables
7. Configurations can be exported as JSON and imported
8. Projects can be linked to a specific configuration
9. Re-running detection with a different config produces different results
10. Configuration changes do not require code deployment
