# Gruveon Vision — Testing Scenarios

---

## Test Strategy

Each phase has its own test suite. Tests are organized as:
1. **Unit Tests** — Individual function/service tests
2. **Integration Tests** — API endpoint tests with database
3. **AI Pipeline Tests** — Detection accuracy benchmarks
4. **E2E Tests** — Full user workflow via browser (Playwright)

---

## Phase 1: Foundation Tests

### T1.1: Project CRUD

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T1.1.1 | Create project with valid data | 201 Created, project returned with id |
| T1.1.2 | Create project without name | 400 Bad Request, validation error |
| T1.1.3 | Create project with invalid diagram_type | 400 Bad Request |
| T1.1.4 | List projects for authenticated user | 200, returns only user's projects |
| T1.1.5 | Get project by id | 200, returns project with stats |
| T1.1.6 | Get non-existent project | 404 Not Found |
| T1.1.7 | Update project name | 200, name updated |
| T1.1.8 | Delete project (soft-delete) | 200, project has deleted_at set |
| T1.1.9 | Deleted project not in list | List returns only active projects |
| T1.1.10 | Unauthenticated request | 401 Unauthorized |

### T1.2: File Upload

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T1.2.1 | Upload single PNG diagram | 201, diagram record created, file stored |
| T1.2.2 | Upload single PDF (1 page) | 201, one diagram record, converted to image |
| T1.2.3 | Upload multi-page PDF (3 pages) | 201, three diagram records (one per page) |
| T1.2.4 | Upload JPG diagram | 201, accepted |
| T1.2.5 | Upload TIFF diagram | 201, accepted |
| T1.2.6 | Upload invalid file type (.docx) | 400, rejected with "unsupported file type" |
| T1.2.7 | Upload file exceeding size limit | 413, rejected with "file too large" |
| T1.2.8 | Upload to non-existent project | 404 Not Found |
| T1.2.9 | Thumbnail generated after upload | Thumbnail file exists, metadata updated |
| T1.2.10 | Diagram image endpoint serves file | 200, correct content-type, file content |

### T1.3: OCR Extraction

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T1.3.1 | OCR on clean P&ID with printed text | ≥90% text accuracy, tag numbers extracted |
| T1.3.2 | OCR on low-quality scan | Reasonable text extraction, lower confidence |
| T1.3.3 | OCR extracts title block info | Drawing number, revision, title parsed |
| T1.3.4 | OCR on diagram with no text | Empty regions, full_text empty |
| T1.3.5 | OCR response includes bounding boxes | All text regions have valid bbox coordinates |

### T1.4: Home Dashboard

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T1.4.1 | Home page loads with no projects | Empty state shown, "Create Project" CTA |
| T1.4.2 | Home page with 5 projects | Summary tiles correct, all projects listed |
| T1.4.3 | Summary metrics accurate | Total diagrams, detections, value match DB |
| T1.4.4 | Project card shows correct status | Processing indicator for queued diagrams |

---

## Phase 2: AI Detection Tests

### T2.1: Detection Pipeline

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T2.1.1 | Detect on sample P&ID (standard) | ≥20 detections, ≥80% have valid class |
| T2.1.2 | Detect with LLM Vision model | Detections returned with classifications |
| T2.1.3 | Detect with YOLO (pre-trained) | Detections returned (lower accuracy expected) |
| T2.1.4 | Detect with Grounding DINO (text prompt) | Detections match prompted classes |
| T2.1.5 | Detection includes bounding boxes | All detections have valid bbox (0-1 normalized) |
| T2.1.6 | Detection includes confidence scores | All scores between 0.0 and 1.0 |
| T2.1.7 | Label-symbol association | ≥70% of tag numbers associated to correct symbol |
| T2.1.8 | Pipeline completes within timeout | Single diagram completes in <60 seconds |
| T2.1.9 | Failed detection shows error | Error message stored, status = 'failed' |
| T2.1.10 | Reprocess diagram | Old detections replaced, new results stored |

### T2.2: Detection Accuracy Benchmarks

Use a benchmark set of 10 annotated P&ID diagrams:

| Metric | Target (LLM Vision) | Target (YOLO fine-tuned) |
|--------|---------------------|--------------------------|
| Precision | ≥80% | ≥85% |
| Recall | ≥75% | ≥80% |
| F1 Score | ≥77% | ≥82% |
| Tag extraction accuracy | ≥85% | ≥85% |
| Mean IoU (bbox quality) | ≥0.5 | ≥0.6 |

### T2.3: Detection CRUD

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T2.3.1 | List detections for diagram | 200, all detections returned |
| T2.3.2 | Add manual detection | 201, source='manual', saved correctly |
| T2.3.3 | Edit detection class | 200, class_name updated, source='corrected' |
| T2.3.4 | Delete detection | 200, detection removed from list |
| T2.3.5 | Verify detection | 200, verified=1 |
| T2.3.6 | Bulk verify 10 detections | 200, all 10 set to verified=1 |
| T2.3.7 | Filter detections by class | Only matching class returned |
| T2.3.8 | Filter by confidence range | Only detections in range returned |

### T2.4: Processing Queue

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T2.4.1 | Upload triggers queue job | Job created in BullMQ |
| T2.4.2 | Worker processes job | Detection runs, results stored |
| T2.4.3 | 5 concurrent uploads | All queued, processed in order |
| T2.4.4 | Worker failure handling | Job retried, eventually marked failed |
| T2.4.5 | Processing status updates | Status changes: pending → processing → completed |

---

## Phase 3: Rules & Configuration Tests

### T3.1: Configuration CRUD

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T3.1.1 | Create custom config | 201, config with all fields saved |
| T3.1.2 | List configs (user's + templates) | Returns both personal and built-in |
| T3.1.3 | Built-in P&ID template exists | Template with 16+ symbol definitions |
| T3.1.4 | Built-in electrical template exists | Template with 12+ symbol definitions |
| T3.1.5 | Clone template to custom config | New config created with template data |
| T3.1.6 | Export config as JSON | Valid JSON with config + rules |
| T3.1.7 | Import config from JSON | Config + rules created from JSON |
| T3.1.8 | Import invalid JSON | 400 with validation errors |

### T3.2: Rules Engine

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T3.2.1 | Tag pattern rule (/^FV/ → Control Valve) | Matching detections reclassified |
| T3.2.2 | Text match rule (contains "PUMP") | Matching detections reclassified |
| T3.2.3 | Size filter rule (area < 0.001 → discard) | Small detections removed |
| T3.2.4 | Composite AND rule | Both conditions must match |
| T3.2.5 | Composite OR rule | Either condition matches |
| T3.2.6 | Priority ordering | Higher priority rules evaluated first |
| T3.2.7 | Disabled rule skipped | Disabled rules have no effect |
| T3.2.8 | First-match mode | Only first matching rule applied per detection |
| T3.2.9 | All-match mode | All matching rules applied |
| T3.2.10 | Re-run with new rules | Existing detections reclassified |

### T3.3: Prompt Templates

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T3.3.1 | Template variable substitution | {{diagram_type}} replaced with actual value |
| T3.3.2 | Custom prompt used in detection | LLM receives user's custom prompt |
| T3.3.3 | Reset to default prompt | Default template restored |

---

## Phase 4: Reporting Tests

### T4.1: Report Generation

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T4.1.1 | Generate report from single diagram | Report with grouped items, quantities |
| T4.1.2 | Generate report from all project diagrams | Combined report across all diagrams |
| T4.1.3 | Group by category | Items grouped correctly, subtotals accurate |
| T4.1.4 | Group by type | Finer grouping by item type |
| T4.1.5 | Spec-based splitting | Same class with different specs = separate items |
| T4.1.6 | Report excludes low-confidence | Items below threshold not included |
| T4.1.7 | Report excludes unverified (when set) | Only verified items included |
| T4.1.8 | Quantity totals correct | Sum of quantities matches detection count |
| T4.1.9 | AI summary generated | Summary text is coherent and accurate |

### T4.2: Export

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T4.2.1 | Export report as PDF | Valid PDF with cover, table, summary |
| T4.2.2 | Export report as Excel | Valid XLSX with 3 sheets |
| T4.2.3 | Export report as CSV | Valid CSV with all columns |
| T4.2.4 | PDF includes diagram overlay | Diagram image with highlighted detections |
| T4.2.5 | Excel subtotals are formulas | Changing data recalculates in Excel |

### T4.3: Revision Comparison

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T4.3.1 | Compare two reports | Added, removed, changed items listed |
| T4.3.2 | Compare identical reports | No differences found |
| T4.3.3 | Compare reports from different diagrams | Shows full diff |

---

## Phase 5: Pricing & BOM Tests

### T5.1: Pricing Tables

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T5.1.1 | Create pricing table | 201, table created |
| T5.1.2 | Add pricing items | Items added with unit costs |
| T5.1.3 | Import from CSV | Items imported, duplicates handled |
| T5.1.4 | CSV with errors | Error rows reported, valid rows imported |
| T5.1.5 | Export pricing table | Valid CSV download |

### T5.2: BOM Generation

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T5.2.1 | Generate BOM (report + pricing table) | BOM with matched line items |
| T5.2.2 | Exact matching works | Items with exact spec match get correct price |
| T5.2.3 | Partial matching works | Items with type match get best price |
| T5.2.4 | Unmatched items flagged | Items without pricing clearly marked |
| T5.2.5 | Cost calculation correct | Qty × unit cost = total cost per line |
| T5.2.6 | Category subtotals correct | Sum of line totals per category |
| T5.2.7 | Grand total correct | Sum of all category subtotals |
| T5.2.8 | Edit line item quantity | Total recalculated |
| T5.2.9 | Edit line item unit cost | Total recalculated |
| T5.2.10 | Approve BOM | Status changes to 'approved', locked |
| T5.2.11 | Export BOM as PDF | Professional BOM document |
| T5.2.12 | Export BOM as Excel | BOM with cost summary sheet |

---

## Phase 6: Advanced AI Tests

### T6.1: Model Management

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T6.1.1 | Register new model | Model appears in registry |
| T6.1.2 | Load model into memory | Model ready for inference |
| T6.1.3 | Unload model | Memory freed |
| T6.1.4 | Hot-swap detection model | Next detection uses new model |

### T6.2: Ensemble Detection

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T6.2.1 | Run 2-model ensemble | Merged results with boosted confidence |
| T6.2.2 | Models agree on detection | Higher confidence than single model |
| T6.2.3 | Models disagree | Disagreement flagged for review |
| T6.2.4 | Ensemble better than single | F1 score ≥ best single model |

### T6.3: Fine-Tuning

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T6.3.1 | Export training data (YOLO format) | Valid images + labels directory |
| T6.3.2 | Launch training job | Training starts, progress trackable |
| T6.3.3 | Training produces model | .pt file saved, metrics available |
| T6.3.4 | Evaluate fine-tuned model | mAP reported per class |
| T6.3.5 | Deploy fine-tuned model | Model registered and usable |
| T6.3.6 | Fine-tuned > base model | Higher mAP on test set |

---

## Phase 7: Enterprise Tests

### T7.1: RBAC

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T7.1.1 | Viewer can read but not write | GET succeeds, POST/PATCH/DELETE return 403 |
| T7.1.2 | Analyst can analyze | Run detection succeeds |
| T7.1.3 | Editor can manage pricing | Pricing CRUD succeeds |
| T7.1.4 | Admin can delete | Delete project succeeds |
| T7.1.5 | Non-member cannot access project | 403 Forbidden |

### T7.2: Audit

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T7.2.1 | All mutations logged | Each create/update/delete has audit entry |
| T7.2.2 | Audit includes user info | User ID and action recorded |
| T7.2.3 | Filter audit by action type | Only matching entries returned |
| T7.2.4 | Filter audit by date range | Only entries in range returned |

### T7.3: External API

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T7.3.1 | API key authentication | Valid key → 200, invalid → 401 |
| T7.3.2 | Upload via API | Diagram uploaded and processed |
| T7.3.3 | Get results via API | Detections returned as JSON |
| T7.3.4 | Rate limit enforced | 429 after exceeding limit |

### T7.4: Sharing

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| T7.4.1 | Create share link | Token generated, accessible |
| T7.4.2 | Access shared report (no auth) | Report content displayed |
| T7.4.3 | Expired share link | 410 Gone |
| T7.4.4 | Password-protected share | Requires password to access |
| T7.4.5 | Revoke share link | 404 after revocation |

---

## E2E Test Scenarios (Playwright)

### E2E-1: Complete P&ID Analysis Workflow

```
1. Navigate to /vision
2. Click "New Project"
3. Fill: name="Test P&ID", type="P&ID"
4. Click "Create Project"
5. Verify redirect to project page
6. Upload sample P&ID diagram
7. Wait for processing to complete (poll status)
8. Verify detection count > 0
9. Click "Analysis" tab
10. Verify detection table has rows
11. Click a detection → verify highlight on canvas
12. Click "Reports" tab → "Generate Report"
13. Select "Quantity Takeoff", click "Generate"
14. Verify report has grouped items with quantities
15. Click "Export PDF" → verify PDF downloads
16. Navigate back to /vision home
17. Verify project appears in list with correct stats
```

### E2E-2: Configuration and Rules

```
1. Navigate to /vision/configs
2. Clone P&ID template
3. Add custom rule: tag /^XV/ → "On-Off Valve"
4. Save configuration
5. Create project using custom config
6. Upload diagram and process
7. Verify XV-tagged detections classified as "On-Off Valve"
```

### E2E-3: Pricing and BOM

```
1. Create pricing table "Test Pricing"
2. Add 5 pricing items with unit costs
3. Navigate to project with existing report
4. Generate BOM using report + pricing table
5. Verify line items matched with costs
6. Edit a quantity → verify total recalculates
7. Approve BOM
8. Export BOM as Excel → verify download
```

---

## Test Data

### Sample Diagrams Required

| File | Type | Complexity | Expected Detections |
|------|------|-----------|-------------------|
| `sample_pid_simple.png` | P&ID | Low (10-15 components) | ~12 |
| `sample_pid_standard.pdf` | P&ID | Medium (40-60 components) | ~50 |
| `sample_pid_complex.pdf` | P&ID | High (100+ components) | ~120 |
| `sample_electrical.png` | Electrical | Medium | ~30 |
| `sample_structural.png` | Structural | Low | ~15 |
| `sample_blurry.jpg` | P&ID | Low quality scan | ~8 (degraded accuracy) |
| `sample_multi_page.pdf` | P&ID | 3 pages | ~90 total |

### Benchmark Annotation Set

10 fully annotated P&ID diagrams with:
- Ground-truth bounding boxes for all symbols
- Correct class labels
- Tag number associations
- Used for accuracy benchmarking and fine-tuning validation
