# Vision + PhysIQ — How to test from the UI

This guide is the **single entry point** for manual QA of **Gruveon Vision** and **Gruveon PhysIQ** in the web app. It complements:

- **Automated API / layout tests:** `pnpm test:vision-physiq-mvp` (repo root) — Vision phases **1–3** route tests plus PhysIQ layout + Phase 5 HTTP tests.
- **PhysIQ-only deep scenarios:** `docs/Gruveon/PhysIQ/14-TESTING-SCENARIOS.md` (e.g. Scenario **31–35**).
- **PhysIQ layout + errors:** `docs/Gruveon/PhysIQ/19-3D-LAYOUT-AUTOGENERATION.md` (Phase 4–5 UI + error path table).

**Product reality:** Vision and PhysIQ are **MVP-shipped** in many areas; full roadmaps (Vision phases **4–7**, Python detection pipeline packaging, PhysIQ ML v2, full LLM floorplan extraction) are **not** covered by this checklist alone. See `docs/Gruveon/Vision/IMPLEMENTATION-STATUS.md` and `docs/Gruveon/PhysIQ/09-PROGRESS-TRACKER.md`.

---

## Prerequisites

| Requirement | Detail |
|-------------|--------|
| **Web** | `http://localhost:3001` — e.g. `cd apps/web && pnpm dev` |
| **API** | `http://localhost:4001` — e.g. `cd apps/api && pnpm dev` |
| **AI service** (Vision OCR / detect) | `http://localhost:8001` — needed so diagram **OCR** and **detect** complete; set `AI_SERVICE_URL` on the API if not default |
| **User** | Signed in with a user that has **Vision** and **PhysIQ** in the sidebar (same account for diagram ownership and PhysIQ site ownership) |

---

## Part A — Vision (UI smoke)

### A1 — Vision home

1. Open **`/vision`**.
2. **Expected:** Project grid (or empty state), search, ability to open **New Project** (or equivalent create flow).
3. **Expected:** No unhandled client errors in the browser console.

### A2 — Create a project and open it

1. Create a project (any name, valid diagram type if prompted).
2. Open the project → **`/vision/projects/<id>`**.
3. **Expected:** Tabs or sections for **Diagrams**, **OCR**, **Settings** (or equivalent).

### A3 — Upload a diagram

1. On the project page, use **Diagrams** (or file area) to upload a **PDF** or image (for PhysIQ cross-test, use `docs/Gruveon/PhysIQ/samples/physiq-test-floorplan.pdf` if available).
2. **Expected:** New diagram row appears; processing / OCR status moves toward **`completed`** (may require refresh or AI service).

### A4 — OCR and processing status

1. Wait until the diagram shows **`ocr_status`** completed (or use **OCR** tab / refresh per your build).
2. **Expected:** If AI service is down, status stays **pending** — fix AI service before PhysIQ Phase 5 draft that depends on OCR text.

### A5 — Analysis / detect (MVP)

1. Open the diagram **Analysis** (or equivalent) where **detections** and canvas appear.
2. Optionally run **Detect** / **Queue** / **Reprocess** per UI (depends on feature flags and permissions).
3. **Expected:** `processing_status` and `detection_count` update after completion; canvas shows boxes when detections exist.

### A6 — Vision configs (Phase 3 MVP)

1. Open **`/vision/configs`**.
2. **Expected:** Config library loads; opening a built-in template does not error.

---

## Part B — PhysIQ (UI smoke)

### B1 — PhysIQ home

1. Open **`/physiq`**.
2. **Expected:** Control tower or site list, Sense project selector if present, industry pack controls, **Sense → PhysIQ Setup** card when applicable.

### B2 — Demo data (optional)

1. Use **Manufacturing demo** (or **Logistics** / **Buildings** demo) if shown.
2. **Expected:** Demo site(s) and assets appear; readings/anomalies can be triggered from asset pages per `14-TESTING-SCENARIOS.md`.

### B3 — Site detail and 3D layout (Phase 4)

1. Open a site: **`/physiq/sites/<siteId>`** (e.g. **Demo Plant** / `site-demo` after seed).
2. Click **Run auto-layout**.
3. **Expected:** Toast or message with updated line/asset counts; **coordinate tables** update.
4. Scroll to **Full plant 3D diagram** — **Expected:** Meshes visible; controls (view / labels / blink) respond.

### B4 — Cosmos preview (optional)

1. Click **Open in Cosmos** or open **`/cosmos?planet=physiq&site=<siteId>`**.
2. **Expected:** Bottom-right **PhysIQ · Site layout (3D)** panel shows layout consistent with site page tables.

---

## Part C — Vision → PhysIQ (diagram layout, Phase 5)

This is the **cross-app** path (full detail: **Scenario 35** in `14-TESTING-SCENARIOS.md`).

1. Complete **Part A** so a diagram exists with **`ocr_status = completed`**.
2. Open **`/physiq/sites/<siteId>`** for a site whose **asset names** can match plan text (e.g. **Demo Conveyor** for the sample floorplan).
3. Under **Phase 5 — Apply from Vision diagram**:
   - Select the diagram whose OCR is **completed**.
   - Click **Create review draft**.
4. **Expected:** Success message; extraction appears; **Review extraction** dropdown lists the new row (`pending`).
5. Review **table** and **diagram overlay** (if OCR returned **bounding boxes**):
   - Toggle **Use** per row; edit **Matched text** / positions if needed; **Save review**.
6. Click **Validate vs system** (optionally enable **Require live readings (48h)**).
7. **Expected:** Validation panel **passed** before gated 3D.
8. Click **Generate 3D (validated)**.
9. **Expected:** Positions applied; **Refresh layout** shows new **x / y / z**; 3D diagram updates.

**Optional shortcut:** **Apply approved** applies checked rows **without** the same validation gate as **Generate 3D (validated)** — prefer the validated button for demos.

---

## Part D — Error paths (UI)

| Symptom | What to do |
|---------|------------|
| Diagram stuck **pending** OCR | Start AI service; check API logs; confirm `AI_SERVICE_URL`. |
| **Create review draft** fails | Open browser **Network** tab; read JSON `error` (e.g. OCR not completed, diagram not found). |
| **Validate vs system** fails | Fix **Matched text** / **Use** checkboxes; ensure asset names on site align with plan labels. |
| **Require live readings** fails | Ingest readings for approved assets in last 48h, or turn checkbox off. |
| **Generate 3D** disabled | Run **Validate vs system** successfully first. |

More rows: `docs/Gruveon/PhysIQ/19-3D-LAYOUT-AUTOGENERATION.md` → **UI — error paths**.

---

## Automated commands (after UI passes locally)

From **monorepo root**:

```bash
pnpm test:vision-physiq-mvp
```

**PhysIQ only** (layout + Phase 5 routes):

```bash
pnpm physiq:layout-test
```

**Vision API routes only:**

```bash
pnpm vision:ci-test
```

**PhysIQ accuracy + edge** (scripts, not Vitest):

```bash
pnpm physiq:accuracy
pnpm physiq:edge-smoke
```

---

## Suggested order for a release check

1. `pnpm test:vision-physiq-mvp` (CI-aligned bundle).
2. **Part A** (Vision UI).
3. **Part B** (PhysIQ UI).
4. **Part C** (cross-app once).
5. Optional: `pnpm physiq:accuracy` and `pnpm physiq:edge-smoke`.

---

## Document map

| Doc | Role |
|-----|------|
| This file | **Vision + PhysIQ** UI entry checklist |
| `docs/Gruveon/Vision/IMPLEMENTATION-STATUS.md` | Vision phase completion vs MVP |
| `docs/Gruveon/PhysIQ/14-TESTING-SCENARIOS.md` | Detailed scenarios (31–35) |
| `docs/Gruveon/PhysIQ/19-3D-LAYOUT-AUTOGENERATION.md` | Layout + Phase 5 UI + error table |
| `docs/Gruveon/PhysIQ/07-TESTING-AND-ACCURACY.md` | Accuracy + script commands |
