# Phase 4 — 3D Layout Auto-generation (MVP) + Phase 5A/5B

> **Status:** ✅ Implemented (MVP) 2026-04-13 · **Cosmos 3D preview** 2026-04-14 · **Site 3D viewer UX (Phase 5A)** 2026-04-14 · **Vision diagram apply flow (Phase 5B foundation)** 2026-04-14  
> **Phase:** 4 of `16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md`  
> **Primary API:** `POST /v1/physiq/sites/:siteId/autolayout`

---

## Where to see the layout

| Surface | What you see |
|---------|----------------|
| **Site detail** (`/physiq/sites/:siteId`) | **3D layout (Phase 4)** card: coordinate tables for lines + assets, **Refresh layout**, auto-refresh after **Run auto-layout**. |
| **Cosmos** with a site deep link (`/cosmos?planet=physiq&site=<site-uuid>`) | **Bottom-right panel** “PhysIQ · Site layout (3D)” — live `GET …/cosmos/sites/:id/layout` meshes (lines as flat slabs, assets as coloured boxes by health). Drag to orbit, scroll to zoom. |
| **API** | `GET /v1/physiq/cosmos/sites/:siteId/layout` — JSON `lines[].position`, `assets[].position`. |

The main Cosmos starfield is unchanged; the **mini preview** is the supported 3D view for persisted coordinates until full-scene plant rendering ships (roadmap Phase 4 acceptance / Phase 5 Vision floor plans).

The recommended operator view is now the **site page full 3D diagram** under the coordinates table.

**Manual UI test (plan PDF → validation → 3D):** start from **`docs/Gruveon/Vision-PhysIQ-UI-TEST-GUIDE.md`** (Part **C**), then **Scenario 35** in `14-TESTING-SCENARIOS.md` with sample `docs/Gruveon/PhysIQ/samples/physiq-test-floorplan.pdf`.

---

## What shipped

Phase 4 MVP replaces random hash-only placement with persisted site coordinates.

- Added safe schema columns:
  - `sense_lines.position_json`
  - `sense_assets.position_json`
- Added autolayout service:
  - `apps/api/src/services/physiq/autolayout.ts` — deterministic **grid_v1**; exported **`computeGridV1Layout`** for unit tests
- Added route:
  - `POST /v1/physiq/sites/:siteId/autolayout`
- Updated Cosmos layout payload:
  - `apps/api/src/services/physiq/cosmos-view.ts`
  - `getCosmosSiteLayout()` prefers persisted `position_json`, falls back to hash for legacy rows.
- Site-page UI:
  - `/physiq/sites/:siteId` → **Run auto-layout**, **Open in Cosmos**, layout tables, and **full plant 3D diagram**.
  - 3D viewer supports: **always-visible labels**, **always-visible details list**, **hover/click pin panel**, **critical red blink**, and controls (**View isometric/top**, **Labels on/off**, **Critical blink on/off**).
- Vision-assisted layout apply:
  - `GET /v1/physiq/layout/vision-diagrams` (picker source in UI)
  - `POST /v1/physiq/sites/:siteId/layout/from-diagram` body `{ diagram_id, apply }`
  - `GET /v1/physiq/sites/:siteId/layout/extractions` (audit/history)
  - Persists extraction batches in `physiq_layout_extractions` and writes `sense_assets.position_json` when `apply=true`.
- Cosmos UI:
  - `PhysiqCosmosLayoutPreview.tsx` when `?planet=physiq&site=<uuid>`.

---

## Algorithm (grid_v1)

1. Lines are spread on X-axis with constant gap.
2. Assets under each line are spread on Z-axis with constant gap.
3. Assets with no line assignment are grouped in an extra lane.
4. Positions are written to JSON:
   - line: `{ x, y, z }`
   - asset: `{ x, y, z }`

The same site data always produces the same coordinates (deterministic order by `created_at`, then `name`).

---

## How to test from UI

Use **`14-TESTING-SCENARIOS.md` → Scenario 33** for the full checklist. Short path:

1. Open `/physiq` → a site (`/physiq/sites/:siteId`).
2. Click **Run auto-layout** — confirm the toast includes line + asset counts and the **3D layout** tables update.
3. In **Full plant 3D diagram** (same card), validate:
   - line lanes are clearly separated
   - asset blocks are visible and color-coded by health
   - labels are visible without hover
   - critical assets (<40) pulse red
   - top-left hover/click info card updates when selecting a block
4. Toggle controls at the bottom-left of the canvas:
   - **View** (Isometric ↔ Top)
   - **Labels** (On/Off)
   - **Critical blink** (On/Off)
   Confirm behavior updates immediately.
5. In **Phase 5 — Apply from Vision diagram**:
   - pick a diagram whose OCR status is `completed`
   - click **Create review draft**
   - confirm a new extraction appears in the review list with status `pending`
   - open the extraction and review the **overlay + match table**
   - if OCR bounding boxes are present, click a box to highlight the row and drag it to refine the asset position
   - click **Save review**
   - click **Validate vs system**
   - confirm validation passes before using **Generate 3D (validated)**
   - confirm extraction history updates and table + 3D diagram positions refresh
6. Click **Open in Cosmos** (or open `/cosmos?planet=physiq&site=<same-uuid>`).
7. Confirm the **bottom-right** “PhysIQ · Site layout (3D)” panel loads and shows meshes aligned with the table (colour ≈ health).
8. Double-click the main Cosmos canvas to reset starfield view; layout panel stays usable.

### UI — error paths (what you should see)

These mirror backend coverage in `apps/api/src/routes/physiq-layout-phase5.test.ts`:

| What you do in the UI | Expected outcome |
|------------------------|-------------------|
| Diagram dropdown shows `(pending)` or `(processing)` and you click **Create review draft** | Inline error text like **Diagram OCR is not completed yet** — wait for Vision OCR to finish or fix the AI service. |
| No diagram selected (empty list) and **Create review draft** | Button stays disabled; if you call the API without `diagram_id`, you get **diagram_id is required**. |
| Open PhysIQ site URL for a site that does not exist | **Site not found** page. |
| Uncheck **Use** for every row, **Save review**, then **Validate vs system** | Message / `400`-style error: **No approved rows to validate** — turn **Use** back on for at least one asset. |
| Turn on **Require live readings (48h)** when assets have no readings in the last 48 hours | Validation panel shows **failed** with issues mentioning **no readings** — ingest readings or leave the checkbox off. |
| **Generate 3D (validated)** before a successful validation | Button stays **disabled** until validation passes. |
| After a bad plan label, **Validate vs system** then **Generate 3D (validated)** | Validation fails or **409** on generate — fix **Matched text** / approvals, **Save review**, validate again. |
| **Apply approved** (optional shortcut) | Applies checked rows only; prefer **Generate 3D (validated)** when you want the server-side validation gate. |

**Automated:** from repo root, `pnpm physiq:layout-test` — runs **autolayout**, **layout-from-diagram** heuristics, **layout-plan-validation**, and **PhysIQ Phase 5 HTTP route tests** (`physiq-layout-phase5.test.ts`).

Optional API verify:

```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/sites/$SITE_ID/autolayout"

curl -s \
  -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/cosmos/sites/$SITE_ID/layout" | jq '.assets[0].position, .lines[0].position'

curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"diagram_id":"<vision-diagram-id>","apply":true}' \
  "http://localhost:4001/v1/physiq/sites/$SITE_ID/layout/from-diagram"
```

---

## Known limits (MVP)

- Single layout mode only (`grid_v1`).
- Viewer labels are canvas sprites (good for MVP); future phase can switch to instanced text for very large plants.
- Diagram review uses OCR text + OCR block heuristics with one-to-one asset/block matching; full multi-page geometry extraction and textured floor rendering remain Phase 5 Vision completion.
- No drag-and-drop manual editor yet.
- No animated live updates tied to stream events yet (Phase 6).

---

## Related docs

- `16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md` — phase sequencing/status
- `14-TESTING-SCENARIOS.md` — Scenario 33 (UI + optional curl)
- `08-COSMOS-INTEGRATION.md` — Cosmos context
- `07-TESTING-AND-ACCURACY.md` — `pnpm physiq:layout-test`
