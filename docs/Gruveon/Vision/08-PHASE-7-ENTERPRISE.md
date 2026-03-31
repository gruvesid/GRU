# Phase 7 — Enterprise Features

> **Phase:** 7 of 7 | **Name:** Enterprise  
> **Effort:** 3 weeks | **Status:** Not Started  
> **Dependencies:** Phases 1–5 stable

---

## Goal

Harden Vision for enterprise deployment with collaboration features, comprehensive audit logging, role-based access control, external API access, secure sharing, and integrations with other Gruveon modules and external systems. This phase makes Vision suitable for multi-team engineering organizations.

---

## Deliverables

| # | Deliverable | Type |
|---|-------------|------|
| 1 | Granular RBAC (project-level permissions) | Backend |
| 2 | Comprehensive audit trail | Backend |
| 3 | External REST API with API key auth | Backend |
| 4 | Secure report sharing (public links) | Backend |
| 5 | Orbit integration (search Vision data) | Backend |
| 6 | Sense integration (analytics on detection data) | Backend |
| 7 | Connector framework (pull diagrams from SharePoint, S3) | Backend |
| 8 | Webhook notifications | Backend |
| 9 | Team collaboration UI (comments, assignments) | Frontend |
| 10 | Admin panel for Vision | Frontend |
| 11 | Activity feed | Frontend |
| 12 | Batch processing management | Frontend |

---

## 1. Role-Based Access Control

### Vision-Specific Permissions

| Permission | Description | Roles |
|-----------|-------------|-------|
| `vision:read` | View projects, diagrams, reports | Viewer, Analyst, Editor, Admin |
| `vision:write` | Create/edit projects, upload diagrams | Analyst, Editor, Admin |
| `vision:analyze` | Run detection pipeline, generate reports | Analyst, Editor, Admin |
| `vision:pricing` | Manage pricing tables and BOMs | Editor, Admin |
| `vision:config` | Create/edit diagram configurations | Editor, Admin |
| `vision:train` | Launch model fine-tuning | Admin |
| `vision:admin` | Delete projects, manage users, view audit | Admin |
| `vision:api` | External API access | API User, Admin |

### Project-Level Access

```sql
CREATE TABLE IF NOT EXISTS vision_project_members (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    project_id      TEXT NOT NULL REFERENCES vision_projects(id),
    user_id         TEXT NOT NULL,
    role            TEXT NOT NULL DEFAULT 'viewer',  -- viewer | analyst | editor | admin
    invited_by      TEXT,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_project_members_unique
    ON vision_project_members(project_id, user_id);
```

---

## 2. Audit Trail

### Events Tracked

| Category | Events |
|----------|--------|
| **Project** | created, updated, deleted, archived, member_added, member_removed |
| **Diagram** | uploaded, deleted, reprocessed, detection_completed, detection_failed |
| **Detection** | manually_added, corrected, deleted, verified, bulk_verified |
| **Report** | generated, exported, comparison_run |
| **Pricing** | table_created, item_added, item_updated, csv_imported |
| **BOM** | generated, item_edited, recalculated, approved, exported |
| **Config** | created, updated, rule_added, rule_modified, imported, exported |
| **Model** | trained, deployed, evaluated, selected |
| **Access** | shared, unshared, api_key_generated |

### Audit API

```
GET /v1/vision/projects/:id/audit
    ?action=detection.corrected        # filter by action
    ?entity_type=detection             # filter by entity
    ?user_id=abc                       # filter by user
    ?from=2026-03-01&to=2026-03-30    # date range
    &limit=50&offset=0                 # pagination
```

### Audit Response

```json
{
    "entries": [
        {
            "id": "aud_001",
            "action": "detection.corrected",
            "entity_type": "detection",
            "entity_id": "det_042",
            "user_id": "user_123",
            "user_name": "John Engineer",
            "details": {
                "old_class": "unknown",
                "new_class": "control_valve",
                "old_confidence": 0.45,
                "reason": "Misclassified as generic symbol"
            },
            "created_at": "2026-03-30T14:22:00Z"
        }
    ],
    "total": 1247,
    "has_more": true
}
```

---

## 3. External REST API

### API Key Authentication

Reuse the platform's API key middleware (`api-key-auth.ts`):

```
POST /v1/vision/api-keys              → Generate API key
GET  /v1/vision/api-keys              → List API keys
DELETE /v1/vision/api-keys/:keyId     → Revoke key
```

### External-Facing Endpoints

All under `/v1/external/vision/...` with API key auth:

```
# Projects
GET    /v1/external/vision/projects
POST   /v1/external/vision/projects

# Upload & Detect
POST   /v1/external/vision/projects/:id/diagrams/upload
POST   /v1/external/vision/projects/:id/diagrams/:did/detect
GET    /v1/external/vision/projects/:id/diagrams/:did/status

# Results
GET    /v1/external/vision/projects/:id/diagrams/:did/detections
GET    /v1/external/vision/projects/:id/reports
GET    /v1/external/vision/projects/:id/reports/:rid
GET    /v1/external/vision/projects/:id/bom/:bomId

# Export
GET    /v1/external/vision/projects/:id/reports/:rid/export?format=pdf
GET    /v1/external/vision/projects/:id/bom/:bomId/export?format=xlsx
```

### Rate Limiting

- 100 requests/minute per API key
- 10 concurrent detection jobs per API key
- 1GB upload limit per hour per API key

---

## 4. Secure Report Sharing

Enable sharing reports and BOMs with external stakeholders (clients, vendors) without requiring a Gruveon account:

```sql
CREATE TABLE IF NOT EXISTS vision_share_links (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    project_id      TEXT NOT NULL REFERENCES vision_projects(id),
    entity_type     TEXT NOT NULL,     -- report | bom | project
    entity_id       TEXT NOT NULL,
    share_token     TEXT NOT NULL UNIQUE,
    created_by      TEXT NOT NULL,
    expires_at      DATETIME,
    password_hash   TEXT,              -- optional password protection
    access_count    INTEGER DEFAULT 0,
    max_access      INTEGER,           -- optional access limit
    permissions     TEXT DEFAULT '["view"]',  -- view | download
    enabled         INTEGER DEFAULT 1,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Share Endpoints

```
POST   /v1/vision/projects/:id/share           → Create share link
GET    /v1/vision/projects/:id/shares           → List active shares
DELETE /v1/vision/projects/:id/shares/:shareId  → Revoke share

# Public access (no auth required)
GET    /v1/vision/share/:token                  → Get shared content
GET    /v1/vision/share/:token/export           → Download export
```

---

## 5. Orbit Integration

Index Vision detection data into Orbit for cross-module search:

```typescript
// apps/api/src/services/vision/orbit-sync.ts

async function syncToOrbit(projectId: string) {
    // 1. Gather all detections, reports, BOMs from project
    const data = await getProjectData(projectId);

    // 2. Create text chunks for each:
    //    - Detection: "FV-1001 Control Valve 3\" 150# in diagram M422"
    //    - Report: "Quantity Takeoff: 48 valves, 8 pumps, 52 instruments..."
    //    - BOM: "Total estimated cost: $245,780..."
    const chunks = buildSearchableChunks(data);

    // 3. Embed and index to Qdrant collection: vision_{projectId}
    await embedAndIndex(chunks, `vision_${projectId}`);

    // 4. Register as Orbit data source
    await registerOrbitDataSource({
        source_type: 'vision',
        collection_name: `vision_${projectId}`,
        metadata: { project_name: data.project.name }
    });
}
```

---

## 6. Webhook Notifications

```sql
CREATE TABLE IF NOT EXISTS vision_webhooks (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    project_id      TEXT NOT NULL REFERENCES vision_projects(id),
    url             TEXT NOT NULL,
    events          TEXT NOT NULL,    -- JSON array of event types
    secret          TEXT,             -- HMAC signing secret
    enabled         INTEGER DEFAULT 1,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Webhook Events

```json
{
    "event": "detection.completed",
    "project_id": "proj_001",
    "diagram_id": "diag_042",
    "timestamp": "2026-03-30T14:30:00Z",
    "data": {
        "detection_count": 47,
        "processing_time_ms": 3720,
        "status": "completed"
    }
}
```

Events: `detection.completed`, `detection.failed`, `report.generated`, `bom.approved`, `training.completed`

---

## 7. Connector Framework

Pull diagrams automatically from external systems:

| Connector | Source | Pull Method |
|-----------|--------|-------------|
| **SharePoint** | Microsoft 365 | Graph API → file download |
| **S3** | AWS | S3 SDK → file download |
| **Google Drive** | Google Workspace | Drive API → file download |
| **ProjectWise** | Bentley | REST API → file download |
| **Procore** | Construction PM | REST API → drawing download |
| **Local Folder** | Network Share | File watcher / scheduled scan |

```typescript
interface VisionConnector {
    type: string;
    connect(config: ConnectorConfig): Promise<void>;
    listFiles(path: string, filter: FileFilter): Promise<DiagramFile[]>;
    downloadFile(fileRef: string): Promise<Buffer>;
    watchForChanges?(callback: (files: DiagramFile[]) => void): void;
}
```

---

## 8. Frontend — Team Collaboration

### Comments on Detections

```
┌──────────── Detection: FV-1001 ──────────────────┐
│ Control Valve · 95% confidence · Verified         │
├──────────────────────────────────────────────────┤
│                                                  │
│ Comments (3)                                     │
│                                                  │
│ John E. · 2h ago                                 │
│ Verify this is 3" not 4" — check spec sheet      │
│                                                  │
│ Sarah P. · 1h ago                                │
│ Confirmed 3" per drawing note 5                  │
│                                                  │
│ John E. · 30m ago                                │
│ Thanks, marking as verified ✓                    │
│                                                  │
│ [Type a comment...]                    [Send]    │
└──────────────────────────────────────────────────┘
```

### Activity Feed

```
┌──────────── Activity ────────────────────────────┐
│                                                  │
│ Today                                            │
│ • Sarah uploaded 3 diagrams          14:30       │
│ • AI detected 142 objects in M425    14:32       │
│ • John verified 28 detections        15:10       │
│ • Sarah corrected 3 valve types      15:22       │
│ • Report "M425 Takeoff" generated    15:30       │
│ • BOM approved by John               16:00       │
│                                                  │
│ Yesterday                                        │
│ • ...                                            │
└──────────────────────────────────────────────────┘
```

### Admin Panel

```
┌──────────── Vision Admin ────────────────────────┐
│                                                  │
│ Tabs: [Users] [Models] [Queue] [Audit] [System]│
│                                                  │
│ === Queue Status ===                             │
│ Pending: 3 | Processing: 1 | Failed: 0          │
│                                                  │
│ === System Health ===                            │
│ AI Service: ● Online                             │
│ GPU: ● Available (1x NVIDIA T4)                 │
│ Storage: 12.4 GB / 100 GB used                  │
│ Models loaded: YOLOv8-PID, PaddleOCR            │
│                                                  │
│ === User Stats (Last 30 days) ===               │
│ Active users: 8                                  │
│ Diagrams processed: 234                          │
│ Detections generated: 12,450                     │
│ Reports exported: 45                             │
│ Training jobs: 2                                 │
└──────────────────────────────────────────────────┘
```

---

## 9. Batch Processing

Handle large projects with hundreds of diagrams:

```typescript
// POST /v1/vision/projects/:id/batch-process
interface BatchProcessRequest {
    diagram_ids?: string[];    // specific diagrams, or all if omitted
    config_id: string;         // diagram config to use
    priority: 'high' | 'normal' | 'low';
    notify_on_complete: boolean;
    webhook_url?: string;
}

interface BatchProcessStatus {
    batch_id: string;
    total: number;
    completed: number;
    failed: number;
    processing: number;
    pending: number;
    estimated_time_remaining_ms: number;
    start_time: string;
}
```

---

## 10. Implementation Checklist

### Backend (Week 1-2)
- [ ] Project-level RBAC (vision_project_members table)
- [ ] Permission checks on all endpoints
- [ ] Comprehensive audit logging on all mutations
- [ ] External API routes with API key auth
- [ ] Rate limiting for external API
- [ ] Share link CRUD and public access endpoints
- [ ] Orbit sync service
- [ ] Webhook notification system
- [ ] Batch processing endpoint and status tracking
- [ ] Connector framework base class

### Frontend (Week 2-3)
- [ ] Project member management UI
- [ ] Audit log viewer with filters
- [ ] API key management page
- [ ] Share dialog with options (password, expiry, permissions)
- [ ] Comments on detections
- [ ] Activity feed on project page
- [ ] Admin panel (queue status, system health, user stats)
- [ ] Batch processing status view
- [ ] Connector setup wizard

---

## Acceptance Criteria

1. Project members can be added with specific roles (viewer, analyst, editor, admin)
2. Permissions are enforced on all API endpoints
3. Full audit trail is available for all user actions
4. External API works with API key authentication
5. Reports and BOMs can be shared via secure links
6. Shared links support expiry, password, and access limits
7. Vision data is searchable through Orbit
8. Webhook notifications fire for key events
9. Batch processing handles 100+ diagrams with progress tracking
10. Activity feed shows recent actions on a project
