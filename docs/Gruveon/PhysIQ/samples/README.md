# PhysIQ test samples

Files in this folder are **safe to commit** and used for manual UI testing of **Vision diagram upload → layout extraction → plan vs system validation → 3D layout**.

| File | Purpose |
|------|---------|
| `physiq-test-floorplan.pdf` | Simple “floor plan” PDF with the text **Demo Conveyor** and **A-1** (matches the manufacturing demo seed asset on `site-demo`). |

## Regenerate the PDF

From `apps/api`:

```bash
npx tsx scripts/generate-physiq-sample-floorplan.ts
```

## OCR requirement

Diagram OCR runs in the API against the **AI service** (`AI_SERVICE_URL`, default `http://localhost:8001`). For upload → OCR → PhysIQ layout draft to work end-to-end, start the AI service as well as the API and web app.

If OCR is unavailable, the PhysIQ site page will not reach `ocr_status=completed` for new uploads; you can still exercise **validation** logic using an extraction that already has stored matches (after OCR has run once in a working environment).
