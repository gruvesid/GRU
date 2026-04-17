## Gruveon PhysIQ — Testing & Accuracy Strategy

This document describes how we will **verify** PhysIQ’s predictive answers and agent responses, similar to the Sense/Pulse backend tests you requested earlier.

For **end-to-end UI/API scenario lists**, status columns, and a standard smoke order, see **`14-TESTING-SCENARIOS.md`** (aligned with `Sense/09-TESTING-SCENARIOS.md` and `Pulse/09-PULSE-TESTING-SCENARIOS.md`).

### 1. Ground‑truth based accuracy tests

For each pilot site:

- Define a set of **canonical questions** per industry pack:
  - “How many employees/units…?”
  - “How many failures / alarms / anomalies…?”
  - “Which asset has highest failure risk score?”
- For each question, define:
  - A **reference SQL query** against the PhysIQ/Sense tables.
  - Expected numeric answers.

Implement an automated script (similar to `e2e-agent-accuracy.ts`) that:

- Calls internal deterministic functions (e.g., `tryAnswerSenseAggregate`, `tryAnswerPulseAggregate`, and PhysIQ’s `tryAnswerPhysiqDeterministic`).
- Extracts numeric answers and compares to SQL ground truth.
- Produces JSON report:
  - Per question: expected vs. predicted, pass/fail.
  - Overall accuracy %.
- Is wired into CI as `pnpm physiq:accuracy` (root) → `pnpm --filter api run physiq:accuracy`, so regressions on `/physiq/agent/chat` fail the build.
- CI also runs `pnpm physiq:edge-smoke` (MQTT bridge defaults + edge-origin anomaly path); see `12-EDGE-RUNTIME-REFERENCE.md`.
- **Layout + plan validation (Phase 4–5):** run `pnpm physiq:layout-test` from the repo root — `vitest` on `autolayout.test.ts`, `layout-from-diagram.test.ts`, `layout-plan-validation.test.ts`, and **`src/routes/physiq-layout-phase5.test.ts`** (HTTP coverage for draft / review / validate / apply and error paths).
- **Vision + PhysIQ MVP bundle (single command):** `pnpm test:vision-physiq-mvp` — Vision phases **1–3** API route tests plus the PhysIQ layout test files above (40 tests total as of 2026-04-17; count may grow).

### 2. Model validation for predictive tasks

For each model (asset health, process drift):

- Train/test split or time‑based validation.
- Metrics:
  - AUC/ROC for binary risk predictions.
  - Precision/recall for alarms.
  - False‑alarm rate and missed‑alarm rate.
- Store model metadata:
  - Training window, features, hyperparameters.
  - Version ID.

Record in DB:

- For each prediction, store:
  - `model_name`, `model_version`, `features_json`, `explanation_json`.

### 3. Agent answer validation

PhysIQ Agent combines:

- Deterministic queries (metrics, predictions).
- LLM summarisation.

Testing:

- For key numeric questions, ensure:
  - Numbers used in answers match deterministic metrics.
- For explanation quality:
  - Manual review + rubric scoring (clarity, correctness, actionability).

### 4. Regression testing

When models or schema change:

- Re‑run accuracy scripts on:
  - Recent data sample.
  - Synthetic edge‑case datasets (e.g., no data, flatlines, extreme values).

### 5. Reporting

Generate internal accuracy report periodically:

- Per project:
  - Sense + Pulse + PhysIQ numeric accuracy.
- Per model:
  - Latest metrics and drift indicators.

### 6. Edge & dual‑path validation

When **edge‑originated** anomalies or scores exist:

- Define tests that **replay** the same window in cloud and assert **reconciliation rules** (e.g., edge critical + cloud low → single merged incident with both contributions in `details_json`).
- Measure **latency** from edge event to Gruveon visibility (SLA for alerting).
- Track **disagreement rate** between edge and cloud classifiers (similar to embedded medical triage vs full model).

### 7. Multimodal‑lite testing

For **derived** perception metrics (vision OK/NG, point‑cloud summary stats):

- Validate **numeric** grounding against upstream system exports.
- Ensure PhysIQ never claims pixel‑level detail unless stored—tests should catch **over‑claiming** in agent text.

