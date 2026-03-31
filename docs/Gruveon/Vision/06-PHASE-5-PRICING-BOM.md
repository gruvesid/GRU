# Phase 5 — Pricing & Bill of Materials

> **Phase:** 5 of 7 | **Name:** Pricing & BOM  
> **Effort:** 2 weeks | **Status:** Not Started  
> **Dependencies:** Phase 4 (reports operational)

---

## Goal

Enable cost estimation by connecting detected components to pricing data. Users create pricing tables (unit cost catalogs), apply them to reports, and generate costed Bills of Materials with category breakdowns and project totals. This transforms Vision from a detection tool into a complete estimation platform.

---

## Deliverables

| # | Deliverable | Type |
|---|-------------|------|
| 1 | Pricing table CRUD with item management | Backend |
| 2 | Auto-matching engine (report items → pricing items) | Backend |
| 3 | BOM generation from report + pricing | Backend |
| 4 | Cost calculation with category rollups | Backend |
| 5 | BOM export (PDF, Excel) | Backend + AI Service |
| 6 | Pricing table editor UI | Frontend |
| 7 | Pricing CSV import | Frontend + Backend |
| 8 | BOM viewer with cost breakdown | Frontend |
| 9 | Editable BOM (adjust qty/price before finalize) | Frontend |
| 10 | Cost summary dashboard | Frontend |

---

## 1. Pricing Table Architecture

### Concept

A **Pricing Table** is a reusable catalog of items with unit costs. It maps component types (as detected by Vision) to prices. Multiple pricing tables can exist — different suppliers, different regions, different cost bases.

```
┌─────────────────────────────────────────────────────┐
│  PRICING TABLE: "2026 Vendor A - Valves & Piping"   │
│  Currency: USD                                       │
├─────────────────────────────────────────────────────┤
│                                                     │
│  ┌─────────────────┬───────────┬────────┬────────┐ │
│  │ Item Type       │ Part No.  │ Unit   │ Cost   │ │
│  ├─────────────────┼───────────┼────────┼────────┤ │
│  │ Gate Valve 3"   │ GV-3-150  │ EA     │ $450   │ │
│  │ Gate Valve 6"   │ GV-6-150  │ EA     │ $1,200 │ │
│  │ Control Valve 3"│ CV-3-150  │ EA     │ $2,800 │ │
│  │ Control Valve 6"│ CV-6-150  │ EA     │ $5,500 │ │
│  │ Centrifugal Pump│ CP-100HP  │ EA     │ $15,000│ │
│  │ Temp Transmitter│ TT-STD    │ EA     │ $800   │ │
│  │ Pressure Gauge  │ PG-STD    │ EA     │ $350   │ │
│  └─────────────────┴───────────┴────────┴────────┘ │
└─────────────────────────────────────────────────────┘
```

### Matching Strategy

Report items are matched to pricing items using a multi-level matching algorithm:

| Priority | Match Level | Example |
|----------|------------|---------|
| 1 | Exact item_type + specifications | "Gate Valve 3\" 150#" → GV-3-150 |
| 2 | Item type + partial specs | "Gate Valve 3\"" → GV-3-150 |
| 3 | Item type only | "Gate Valve" → best matching GV-* |
| 4 | Category fallback | "Valves" → average valve price |
| 5 | Unmatched | No pricing item found → flag for manual entry |

```typescript
// apps/api/src/services/vision/pricing.ts

interface MatchResult {
    report_item_id: string;
    pricing_item_id: string | null;
    match_level: 'exact' | 'partial' | 'type_only' | 'category' | 'unmatched';
    confidence: number;
    unit_cost: number | null;
}

async function matchReportToPricing(
    reportItems: ReportItem[],
    pricingTableId: string
): Promise<MatchResult[]> {
    const pricingItems = await getPricingItems(pricingTableId);

    return reportItems.map(item => {
        // Level 1: Exact match (type + all specs)
        let match = findExactMatch(item, pricingItems);
        if (match) return { ...match, match_level: 'exact', confidence: 1.0 };

        // Level 2: Type + partial specs
        match = findPartialMatch(item, pricingItems);
        if (match) return { ...match, match_level: 'partial', confidence: 0.8 };

        // Level 3: Type only
        match = findTypeMatch(item, pricingItems);
        if (match) return { ...match, match_level: 'type_only', confidence: 0.6 };

        // Level 4: Category fallback
        match = findCategoryMatch(item, pricingItems);
        if (match) return { ...match, match_level: 'category', confidence: 0.3 };

        // Level 5: Unmatched
        return {
            report_item_id: item.id,
            pricing_item_id: null,
            match_level: 'unmatched',
            confidence: 0,
            unit_cost: null
        };
    });
}
```

---

## 2. BOM Generation

### Generation Flow

```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│  Report   │───▶│  Match   │───▶│  Calculate│───▶│  Store   │
│  Items    │    │  Pricing │    │  Costs    │    │  BOM     │
│  (qty)    │    │  Items   │    │  (× qty)  │    │  + Items │
└──────────┘    └──────────┘    └──────────┘    └──────────┘
```

### BOM Item Structure

```json
{
    "id": "bom_item_001",
    "bom_id": "bom_001",
    "item_type": "Gate Valve 3\" 150#",
    "description": "Carbon Steel Gate Valve, 3-inch, 150# Class",
    "quantity": 6,
    "unit": "EA",
    "unit_cost": 450.00,
    "total_cost": 2700.00,
    "match_level": "exact",
    "pricing_item_id": "pi_001",
    "report_item_id": "ri_001",
    "supplier": "Vendor A",
    "part_number": "GV-3-150",
    "notes": ""
}
```

### BOM Summary Structure

```json
{
    "bom_id": "bom_001",
    "name": "M422 P&ID Cost Estimate",
    "status": "draft",
    "currency": "USD",
    "total_cost": 245780.00,
    "summary": {
        "categories": {
            "Valves": {
                "item_count": 12,
                "total_quantity": 48,
                "total_cost": 98400.00,
                "percentage": 40.0
            },
            "Pumps": {
                "item_count": 4,
                "total_quantity": 8,
                "total_cost": 120000.00,
                "percentage": 48.8
            },
            "Instrumentation": {
                "item_count": 18,
                "total_quantity": 52,
                "total_cost": 18200.00,
                "percentage": 7.4
            },
            "Other": {
                "item_count": 13,
                "total_quantity": 48,
                "total_cost": 9180.00,
                "percentage": 3.8
            }
        },
        "match_quality": {
            "exact": 30,
            "partial": 8,
            "type_only": 5,
            "unmatched": 4
        },
        "coverage": 91.5
    }
}
```

---

## 3. API Endpoints

### Pricing Tables

```
GET    /v1/vision/pricing-tables                        → List user's pricing tables
POST   /v1/vision/pricing-tables                        → Create pricing table
GET    /v1/vision/pricing-tables/:tableId               → Get table with items
PATCH  /v1/vision/pricing-tables/:tableId               → Update table metadata
DELETE /v1/vision/pricing-tables/:tableId               → Delete table
POST   /v1/vision/pricing-tables/:tableId/items         → Add pricing item
PATCH  /v1/vision/pricing-tables/:tableId/items/:itemId → Update item
DELETE /v1/vision/pricing-tables/:tableId/items/:itemId → Delete item
POST   /v1/vision/pricing-tables/:tableId/import        → Import from CSV
POST   /v1/vision/pricing-tables/:tableId/export        → Export to CSV
GET    /v1/vision/pricing-tables/templates               → List built-in templates
```

### BOM

```
POST   /v1/vision/projects/:id/bom/generate             → Generate BOM
GET    /v1/vision/projects/:id/bom                       → List BOMs
GET    /v1/vision/projects/:id/bom/:bomId                → Get BOM detail
PATCH  /v1/vision/projects/:id/bom/:bomId                → Update BOM (name, status)
PATCH  /v1/vision/projects/:id/bom/:bomId/items/:itemId  → Edit line item (qty, cost)
POST   /v1/vision/projects/:id/bom/:bomId/recalculate    → Recalculate totals
POST   /v1/vision/projects/:id/bom/:bomId/export         → Export BOM (PDF/Excel)
POST   /v1/vision/projects/:id/bom/:bomId/approve        → Mark as approved
```

---

## 4. CSV Import Format

Users can import pricing data from CSV:

```csv
item_type,item_name,unit_cost,unit,supplier,part_number,size,rating,material,notes
Gate Valve,Gate Valve 3" 150#,450.00,EA,Vendor A,GV-3-150,3",150#,CS,
Gate Valve,Gate Valve 6" 150#,1200.00,EA,Vendor A,GV-6-150,6",150#,CS,
Control Valve,Control Valve 3" 150#,2800.00,EA,Vendor A,CV-3-150,3",150#,CS,Fisher type
Centrifugal Pump,Centrifugal Pump 100HP,15000.00,EA,Vendor B,CP-100,,,Cast Iron,
```

### Import API

```typescript
// POST /v1/vision/pricing-tables/:tableId/import
// Content-Type: multipart/form-data (CSV file)
// OR application/json with rows array

interface ImportResult {
    imported: number;
    skipped: number;
    errors: Array<{ row: number; error: string }>;
    duplicates: number;   // items with same type that were updated
}
```

---

## 5. Frontend — Pricing Editor

```
┌─────────────────────────────────────────────────────────────┐
│  Pricing Tables                    [+ New Table] [Import]   │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌── 2026 Vendor A ────────────────────────────────────┐   │
│  │ USD · 45 items · Last updated: Today                 │   │
│  │ [Edit] [Export CSV] [Duplicate] [Delete]             │   │
│  │                                                     │   │
│  │ [Search items...] [+ Add Item]                      │   │
│  │                                                     │   │
│  │ ┌──────────────┬──────────┬─────┬────────┬────────┐│   │
│  │ │ Item Type    │ Part No. │ Unit│ Cost   │ Actions││   │
│  │ ├──────────────┼──────────┼─────┼────────┼────────┤│   │
│  │ │ Gate Valve 3"│ GV-3-150 │ EA  │ $450   │ [✎][✕]││   │
│  │ │ Gate Valve 6"│ GV-6-150 │ EA  │ $1,200 │ [✎][✕]││   │
│  │ │ Control V 3" │ CV-3-150 │ EA  │ $2,800 │ [✎][✕]││   │
│  │ │ Pump 100HP   │ CP-100   │ EA  │$15,000 │ [✎][✕]││   │
│  │ └──────────────┴──────────┴─────┴────────┴────────┘│   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### BOM Viewer

```
┌─────────────────────────────────────────────────────────────┐
│  Bill of Materials: M422 Cost Estimate        [Export ▾]    │
│  Draft · $245,780 · 91.5% coverage                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌──── Cost Breakdown ─────────────────────────────────┐   │
│  │                                                     │   │
│  │  ┌──────────────────────┐  ┌──────────────────────┐│   │
│  │  │ $245,780             │  │  [Donut Chart]       ││   │
│  │  │ Total Estimated Cost │  │  40% Valves          ││   │
│  │  │                      │  │  49% Pumps           ││   │
│  │  │ 47 line items        │  │   7% Instrumentation ││   │
│  │  │ 156 total quantity   │  │   4% Other           ││   │
│  │  │ 91.5% matched        │  │                      ││   │
│  │  └──────────────────────┘  └──────────────────────┘│   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌──── Line Items (editable) ──────────────────────────┐   │
│  │                                                     │   │
│  │ ▼ VALVES ($98,400)                                  │   │
│  │ ┌───┬──────────────┬────┬────┬────────┬────────┬──┐│   │
│  │ │ # │ Item         │ Qty│Unit│Unit $  │Total $ │🔗││   │
│  │ ├───┼──────────────┼────┼────┼────────┼────────┼──┤│   │
│  │ │ 1 │ Gate Valve 3"│ [6]│ EA │ [$450] │ $2,700 │✓ ││   │
│  │ │ 2 │ Gate Valve 6"│ [4]│ EA │[$1200] │ $4,800 │✓ ││   │
│  │ │ 3 │ Ctrl Valve 3"│ [8]│ EA │[$2800] │$22,400 │✓ ││   │
│  │ │...│              │    │    │        │        │  ││   │
│  │ ├───┴──────────────┴────┼────┴────────┼────────┴──┤│   │
│  │ │         Subtotal      │            │ $98,400    ││   │
│  │ └──────────────────────┴─────────────┴───────────┘│   │
│  │                                                     │   │
│  │ ▼ PUMPS ($120,000)                                  │   │
│  │ ...                                                 │   │
│  │                                                     │   │
│  │ ⚠ UNMATCHED (4 items — need manual pricing)        │   │
│  │ ┌───┬──────────────┬────┬────┬────────┬────────┐  │   │
│  │ │ 44│ Strainer 3"  │  2 │ EA │ [    ] │ —      │  │   │
│  │ │ 45│ Orifice Plate│  4 │ EA │ [    ] │ —      │  │   │
│  │ └───┴──────────────┴────┴────┴────────┴────────┘  │   │
│  │                                                     │   │
│  │ ════════════════════════════════════════════════════│   │
│  │ GRAND TOTAL                          $245,780       │   │
│  │                                                     │   │
│  │ [Recalculate] [Save Draft] [Mark as Approved ✓]    │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

**Key interactions:**
- Quantity and unit cost are **inline editable** (click to edit)
- Changes auto-recalculate line totals, subtotals, and grand total
- Unmatched items highlighted with warning and empty price fields
- Match indicator: checkmark (exact), ~ (partial), ? (type only), ! (unmatched)
- Approve locks the BOM from further edits

---

## 6. BOM Export

### PDF BOM

Professional format with:
- Header: project info, BOM name, date, status
- Summary: total cost, category breakdown, coverage %
- Table: grouped by category with subtotals
- Footer: notes, disclaimer, approval signature line

### Excel BOM

- Sheet 1: Summary with donut chart
- Sheet 2: BOM line items (sortable)
- Sheet 3: Unmatched items (for procurement follow-up)
- Sheet 4: Pricing table reference

---

## 7. Implementation Checklist

### Backend (Week 1)
- [ ] Add Phase 5 migration (vision_pricing_tables, vision_pricing_items, vision_bom, vision_bom_items)
- [ ] Pricing table CRUD service (`pricing.ts`)
- [ ] CSV import parser
- [ ] Auto-matching engine (report items → pricing items)
- [ ] BOM generation service (`bom.ts`)
- [ ] Cost calculation with category rollups
- [ ] BOM CRUD endpoints
- [ ] BOM export endpoints

### AI Service (Week 1)
- [ ] BOM PDF export template
- [ ] Excel export with charts

### Frontend (Week 2)
- [ ] Pricing table editor page
- [ ] Pricing item add/edit/delete
- [ ] CSV import dialog with preview
- [ ] BOM generation dialog (select report + pricing table)
- [ ] BOM viewer with editable line items
- [ ] Cost summary donut chart
- [ ] Inline editing for quantity and unit cost
- [ ] Unmatched items section
- [ ] Export buttons
- [ ] Approve/finalize flow

---

## Acceptance Criteria

1. Users can create pricing tables with named items and unit costs
2. Users can import pricing data from CSV files
3. Users can generate a BOM by applying a pricing table to a report
4. Auto-matching correctly links report items to pricing items
5. BOM shows line items with quantity × unit cost = total cost
6. Users can edit quantities and unit costs inline
7. Category subtotals and grand total auto-calculate
8. Unmatched items are clearly flagged for manual pricing
9. BOM can be exported to PDF and Excel
10. BOM can be approved/finalized (locked from editing)
