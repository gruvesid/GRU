# Phase 3 — PhysIQ Onboarding Wizard UX

> **Status:** ✅ Implemented (MVP) 2026-04-13  
> **Phase:** 3 of `16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md`  
> **Primary route:** `/physiq/setup/:projectId`

---

## Purpose

Give first-time users a guided path from a Sense project to live PhysIQ readings without manual API exploration.

Phase 3 UX connects existing Phase 1/2 capabilities:
- readiness scoring,
- bridge creation and sync,
- industry pack selection,
- control tower hand-off.

---

## Entry points

1. **Header CTA on `/physiq`**  
   In the Sense project row, click **Setup wizard**.

2. **Empty-state CTA on `/physiq`**  
   If no sites are present, click **Set up PhysIQ**.

3. **Direct route**  
   Open `/physiq/setup/<projectId>`.

---

## Wizard model

The wizard exposes 7 steps (state from `GET /v1/physiq/projects/:projectId/setup-state`):

1. `industry` — confirm industry pack
2. `sense_data` — ensure time-series source exists in Sense
3. `physiq_sites` — create site/assets with matching `external_id`
4. `bridge_mapping` — create Sense→PhysIQ bridge
5. `preview` — inspect sampled rows and parse quality
6. `sync` — run first sync
7. `done` — go to control tower

State is persisted in `sense_projects.config.physiq_setup`:
- `manual_step`
- `completed_at`
- `last_error`
- `bridge_ids`

---

## UI behavior

- Step strip shows done/pending with current highlight.
- If user selects a manual step, banner offers **Jump to recommended**.
- Bridge/sync-heavy steps reuse `ReadinessPanel` to avoid duplicate forms.
- Preview step calls `GET /v1/physiq/projects/:projectId/setup-preview` and shows:
  - candidate table name,
  - inferred mapping (`ts_col`, `value_col`, `asset_id_col`, `unit`),
  - sampled count and valid/invalid point counts,
  - sample JSON rows.
- Done step offers:
  - **Open control tower**
  - **Mark wizard finished** (writes `completed_at`)

---

## How to test from UI (Phase 3 acceptance)

Use this exact flow for QA sign-off:

1. Start API + web and log in.
2. Create/select a Sense project.
3. Open `/physiq` and click **Setup wizard**.
4. Verify 7 step tiles render and current/recommended step appears.
5. Change industry on step 1; no errors.
6. Ensure step 2 links to `/sense`.
7. Complete bridge setup + sync using step 4/6 panel.
8. Open step 5 (**preview**); confirm sampled rows + validity counts render.
9. Refresh page after selecting a manual step; verify persistence.
10. Click **Jump to recommended**; verify manual lock clears.
11. Click **Mark wizard finished** on step 7; verify completion timestamp message.
12. Return to `/physiq`; verify control tower/empty-state CTAs continue to work.

Formal test scenario is tracked in `14-TESTING-SCENARIOS.md` as **Scenario 32**.

---

## Non-goals for this phase

- No drag-and-drop wizard builder.
- No background scheduler for bridge sync (on-demand sync only).
- No strict hard-block on low-readiness projects (advisory guidance remains).

---

## Related docs

- `16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md` — phase spec/status
- `17-SENSE-PHYSIQ-BRIDGE-DESIGN.md` — bridge/readiness implementation
- `14-TESTING-SCENARIOS.md` — Scenario 31 and 32 test procedures
