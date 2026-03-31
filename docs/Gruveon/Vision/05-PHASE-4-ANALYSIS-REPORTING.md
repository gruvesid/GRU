# Phase 4 — Analysis & Reporting

> **Phase:** 4 of 7 | **Name:** Analysis & Reporting  
> **Effort:** 3 weeks | **Status:** Not Started  
> **Dependencies:** Phase 3 (rules/config engine operational)

---

## Goal

Transform raw detections into structured, professional reports. This phase implements quantity takeoff reports (count and classify all components), tabular views with grouping and subtotals, revision comparison between diagram versions, and multi-format export (PDF, Excel, CSV). By the end, users can generate a comprehensive material list from any analyzed diagram.

---

## Deliverables

| # | Deliverable | Type |
|---|-------------|------|
| 1 | Report generation engine | Backend |
| 2 | Report data aggregation (quantity takeoff) | Backend |
| 3 | Report export: PDF, Excel (XLSX), CSV | Backend + AI Service |
| 4 | Revision comparison (diff between analyses) | Backend |
| 5 | Report viewer page | Frontend |
| 6 | Grouped tabular report with subtotals | Frontend |
| 7 | Summary statistics and charts | Frontend |
| 8 | Diagram-to-report cross-reference | Frontend |
| 9 | Report filtering, sorting, search | Frontend |
| 10 | AI-generated report summary | AI Service |

---

## 1. Report Generation Pipeline

```
┌──────────────┐    ┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│  Detections   │───▶│  Aggregate   │───▶│  Apply Rules │───▶│  Generate    │
│  (from Phase  │    │  & Group     │    │  & Classify  │    │  Report      │
│   2 & 3)      │    │              │    │              │    │  Items       │
└──────────────┘    └──────────────┘    └──────────────┘    └──────────────┘
                                                                    │
                                              ┌─────────────────────┤
                                              │                     │
                                        ┌─────▼──────┐    ┌────────▼───────┐
                                        │  AI Summary │    │  Store Report  │
                                        │  Generation │    │  + Items in DB │
                                        └────────────┘    └────────────────┘
```

### Report Generation Logic

```typescript
// apps/api/src/services/vision/reports.ts

interface GenerateReportRequest {
    projectId: string;
    diagramId?: string;          // single diagram or all in project
    name: string;
    reportType: 'quantity_takeoff' | 'bom' | 'comparison';
    groupBy: 'category' | 'type' | 'diagram' | 'tag_prefix';
    includeUnverified: boolean;
    minConfidence: number;
    generateSummary: boolean;    // AI-generated summary
}

async function generateReport(req: GenerateReportRequest): Promise<Report> {
    // 1. Fetch detections (filtered by diagram, confidence, verified status)
    const detections = await getFilteredDetections(req);

    // 2. Aggregate by grouping key
    const grouped = groupDetections(detections, req.groupBy);

    // 3. Create report items with quantities
    const reportItems = createReportItems(grouped);

    // 4. Calculate subtotals and summary statistics
    const summary = calculateSummary(reportItems);

    // 5. Optionally generate AI summary
    let aiSummary = null;
    if (req.generateSummary) {
        aiSummary = await generateAISummary(reportItems, summary);
    }

    // 6. Store report
    return await storeReport(req, reportItems, summary, aiSummary);
}
```

---

## 2. Quantity Takeoff Logic

### Aggregation Rules

| Detection Field | Aggregation | Report Item Field |
|----------------|-------------|-------------------|
| `class_name` | Group key | `item_type` |
| `class_category` | Group key (parent) | `category` |
| Count per group | SUM | `quantity` |
| `tag_number` | List unique | `tags` (in specifications) |
| `description` | Most common or AI-merged | `description` |
| `confidence` | AVG of group | Shown as quality indicator |
| `metadata.size` | Group if different | Creates separate line items |
| `metadata.material` | Group if different | Creates separate line items |

### Specification-Based Splitting

Detections with the same class but different specifications create separate line items:

```
Example: 10 detections of "gate_valve"
  - 6 are 3" 150# → Line item: Gate Valve 3" 150#, Qty: 6
  - 4 are 6" 300# → Line item: Gate Valve 6" 300#, Qty: 4
```

The specifications that trigger splitting are configurable per diagram type.

---

## 3. Report Data Model

### Report Item Structure

```json
{
    "id": "abc123",
    "report_id": "rpt_001",
    "item_number": 1,
    "item_type": "Gate Valve",
    "tag_number": "HV-1001, HV-1002, HV-1003",
    "description": "3\" 150# Gate Valve, Carbon Steel",
    "category": "Valves",
    "subcategory": "Isolation",
    "quantity": 6,
    "unit": "EA",
    "specifications": {
        "size": "3\"",
        "rating": "150#",
        "material": "Carbon Steel",
        "tags": ["HV-1001", "HV-1002", "HV-1003", "HV-1004", "HV-1005", "HV-1006"]
    },
    "source_detections": ["det_001", "det_002", "det_003", "det_004", "det_005", "det_006"],
    "notes": ""
}
```

### Report Summary Structure

```json
{
    "total_items": 47,
    "total_quantity": 156,
    "categories": {
        "Valves": { "items": 12, "quantity": 48 },
        "Pumps": { "items": 4, "quantity": 8 },
        "Instrumentation": { "items": 18, "quantity": 52 },
        "Heat Transfer": { "items": 3, "quantity": 6 },
        "Vessels": { "items": 5, "quantity": 10 },
        "Piping": { "items": 5, "quantity": 32 }
    },
    "confidence_distribution": {
        "high": 38,
        "medium": 7,
        "low": 2
    },
    "verification_status": {
        "verified": 30,
        "unverified": 15,
        "manual": 2
    },
    "ai_summary": "This P&ID contains 156 components across 6 categories. The majority are instrumentation devices (33%) and valves (31%). Key equipment includes 4 centrifugal pumps, 3 shell-and-tube heat exchangers, and 5 process vessels. All control valves are tagged with ISA standard nomenclature."
}
```

---

## 4. Export Formats

### PDF Export

Generated via the AI service using HTML-to-PDF conversion (same pattern as Sense/Pulse):

```python
# apps/ai-service/app/api/vision_routes.py

@vision_router.post("/vision/export-pdf")
async def export_report_pdf(request: VisionExportPDFRequest):
    """
    Generate a professional PDF report with:
    - Cover page (project name, date, diagram info)
    - Executive summary (AI-generated)
    - Diagram thumbnail with detection overlay
    - Tabular report grouped by category
    - Subtotals per category
    - Grand total
    - Appendix: full detection list with confidence scores
    """
```

**PDF Layout:**
```
┌──────────────────────────────────┐
│         VISION REPORT            │
│                                  │
│  Project: Refinery P&ID Review   │
│  Diagram: M422 Rev 3            │
│  Date: 2026-03-30               │
│  Generated by Gruveon Vision    │
├──────────────────────────────────┤
│                                  │
│  EXECUTIVE SUMMARY               │
│  This P&ID contains 156...       │
│                                  │
├──────────────────────────────────┤
│                                  │
│  [Diagram with overlays]         │
│                                  │
├──────────────────────────────────┤
│                                  │
│  QUANTITY TAKEOFF                 │
│                                  │
│  VALVES (48 items)               │
│  #  Item           Qty  Unit     │
│  1  Gate Valve 3"  6    EA       │
│  2  Gate Valve 6"  4    EA       │
│  ...                             │
│  Subtotal:         48            │
│                                  │
│  PUMPS (8 items)                 │
│  ...                             │
│                                  │
│  GRAND TOTAL:      156 items     │
└──────────────────────────────────┘
```

### Excel Export (XLSX)

Using `openpyxl` or `xlsxwriter`:

- Sheet 1: Summary (categories, counts, charts)
- Sheet 2: Full Item List (sortable/filterable table)
- Sheet 3: Detection Details (raw data with coordinates, confidence)
- Formatted with headers, borders, category grouping, subtotal formulas

### CSV Export

Simple flat export of report items with all fields — for import into other systems.

---

## 5. Revision Comparison

When a diagram has been analyzed multiple times (different configs or updated drawing), users can compare:

```typescript
// POST /v1/vision/projects/:id/reports/compare
interface CompareRequest {
    reportId1: string;
    reportId2: string;
}

interface CompareResult {
    added: ReportItem[];       // items in report2 not in report1
    removed: ReportItem[];     // items in report1 not in report2
    changed: Array<{
        item_type: string;
        old_quantity: number;
        new_quantity: number;
        delta: number;
    }>;
    summary: {
        total_added: number;
        total_removed: number;
        total_changed: number;
        net_quantity_change: number;
    };
}
```

---

## 6. Frontend — Report Viewer

### Report List

```
┌─────────────────────────────────────────────────────────┐
│  Reports                           [+ Generate Report]  │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  ┌────┬─────────────────────┬──────┬─────┬──────────┐  │
│  │ #  │ Name                │ Type │Items│ Date      │  │
│  ├────┼─────────────────────┼──────┼─────┼──────────┤  │
│  │ 1  │ M422 Full Takeoff   │ QTO  │ 47  │ Today    │  │
│  │ 2  │ M422 Rev2 Compare   │ DIFF │ —   │ Yesterday│  │
│  │ 3  │ All Diagrams Report │ QTO  │ 156 │ 3d ago   │  │
│  └────┴─────────────────────┴──────┴─────┴──────────┘  │
└─────────────────────────────────────────────────────────┘
```

### Report Detail View

```
┌─────────────────────────────────────────────────────────────┐
│  M422 Full Takeoff                [Export ▾] [Compare] [📋]│
│  47 items · 156 qty · Generated today                       │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌──────────────────── Summary ────────────────────────┐   │
│  │                                                     │   │
│  │  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐    │   │
│  │  │  48  │ │   8  │ │  52  │ │   6  │ │  42  │    │   │
│  │  │Valve │ │Pumps │ │Instr │ │HeatX │ │Other │    │   │
│  │  └──────┘ └──────┘ └──────┘ └──────┘ └──────┘    │   │
│  │                                                     │   │
│  │  [Pie chart: category distribution]                 │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  AI Summary: This P&ID contains 156 components across      │
│  6 categories. The majority are instrumentation devices...  │
│                                                             │
│  ┌───── Quantity Takeoff ──────────────────────────────┐   │
│  │ [Search...] [Group: Category ▾] [Filter ▾]         │   │
│  │                                                     │   │
│  │ ▼ VALVES (12 types, 48 qty)                        │   │
│  │ ┌───┬──────────────────┬──────┬────┬─────┬───────┐│   │
│  │ │ # │ Item             │ Tags │Qty │Unit │ Conf  ││   │
│  │ ├───┼──────────────────┼──────┼────┼─────┼───────┤│   │
│  │ │ 1 │ Gate Valve 3"    │ HV-* │ 6  │ EA  │ 92%  ││   │
│  │ │ 2 │ Gate Valve 6"    │ HV-* │ 4  │ EA  │ 89%  ││   │
│  │ │ 3 │ Control Valve 3" │ FV-* │ 8  │ EA  │ 95%  ││   │
│  │ │...│                  │      │    │     │       ││   │
│  │ ├───┴──────────────────┴──────┼────┼─────┴───────┤│   │
│  │ │              Subtotal       │ 48 │             ││   │
│  │ └─────────────────────────────┴────┴─────────────┘│   │
│  │                                                     │   │
│  │ ▼ PUMPS (4 types, 8 qty)                          │   │
│  │ ...                                                 │   │
│  │                                                     │   │
│  │ ═══════════════════════════════════════════════════ │   │
│  │ GRAND TOTAL                      156                │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

**Features:**
- Collapsible category groups with subtotals
- Click item row → highlights source detections on diagram
- Inline quantity editing (manual override)
- Column sorting on any field
- Full-text search across items
- Group by: category, type, diagram, tag prefix
- Filter by: category, confidence level, verified status

---

## 7. AI-Generated Report Summary

```python
# apps/ai-service/app/api/vision_routes.py

@vision_router.post("/vision/generate-report-summary")
async def generate_report_summary(request: ReportSummaryRequest):
    """
    Generate an executive summary of a detection report.

    Input: report items grouped by category with quantities
    Output: 3-5 sentence summary highlighting key findings,
            notable equipment, and potential concerns
    """

    prompt = f"""
    Summarize this engineering diagram analysis report:

    Diagram type: {request.diagram_type}
    Total items detected: {request.total_items}
    Total quantity: {request.total_quantity}

    Category breakdown:
    {format_categories(request.categories)}

    Top items by quantity:
    {format_top_items(request.top_items)}

    Provide a concise 3-5 sentence executive summary suitable for
    an engineering project report. Highlight key equipment, notable
    quantities, and any observations about the diagram composition.
    """
```

---

## 8. Implementation Checklist

### Backend (Week 1-2)
- [ ] Add Phase 4 migration (vision_reports, vision_report_items)
- [ ] Implement report generation engine (`reports.ts`)
- [ ] Implement quantity aggregation logic
- [ ] Implement specification-based line item splitting
- [ ] Add report CRUD endpoints
- [ ] Add export endpoints (PDF, Excel, CSV)
- [ ] Add revision comparison endpoint
- [ ] Implement report queue for async generation

### AI Service (Week 2)
- [ ] Implement `/vision/generate-report-summary`
- [ ] Implement `/vision/export-pdf` for Vision reports
- [ ] Add Excel export using `openpyxl`

### Frontend (Week 2-3)
- [ ] Report list view on project Reports tab
- [ ] Generate Report dialog (options: scope, grouping, filters)
- [ ] Report detail viewer with grouped table
- [ ] Summary statistics tiles and pie chart
- [ ] Collapsible category groups with subtotals
- [ ] Column sorting, search, filter
- [ ] Export buttons (PDF, Excel, CSV)
- [ ] Click-to-highlight cross-reference (table → diagram)
- [ ] Revision comparison view

---

## Acceptance Criteria

1. Users can generate a quantity takeoff report from detections
2. Report groups items by category with subtotals
3. Items with different specifications create separate line items
4. Report includes AI-generated executive summary
5. Users can export to PDF with professional formatting
6. Users can export to Excel with multiple sheets
7. Users can export to CSV for external import
8. Users can compare two reports to see differences
9. Clicking a report item highlights the source detections on the diagram
10. Report summary tiles show category distribution
