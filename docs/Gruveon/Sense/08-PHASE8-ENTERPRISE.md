# Sense — Phase 8: Enterprise

**Phase:** 8 of 8
**Name:** Enterprise — Export, Sharing, Multi-Connector Joins, Data Catalog, Audit
**Status:** Planned
**Depends on:** All previous phases

---

## Goal

Make Sense production-ready for teams and organizations. Add dashboard export to PDF, shareable dashboard links, multi-connector cross-source joins, a searchable data catalog, role-based access control, and a full audit log.

---

## Deliverables

- [ ] Dashboard PDF export (same as Pulse PDF export)
- [ ] Public/shareable dashboard links (read-only)
- [ ] Multi-connector join queries in AI chat
- [ ] Data catalog — organization-wide searchable schema browser
- [ ] Audit log per project (who accessed/synced what)
- [ ] Role-based access: owner, editor, viewer
- [ ] Connector health alerts (email when sync fails)
- [ ] Sense Command Center — portfolio view of all projects

---

## 1. Dashboard PDF Export

**API endpoint:**
```
POST /v1/sense/projects/:id/dashboards/:dashId/export/pdf
```

Reuse the exact same pattern as Pulse's executive summary PDF export:

```typescript
sense.post('/v1/sense/projects/:id/dashboards/:dashId/export/pdf', async (c) => {
  const { id, dashId } = c.req.param();

  // Load dashboard + components + resolved data
  const dashboard = await getDashboard(dashId, id);
  const components = await getComponents(dashId);

  // Resolve data for each component
  const resolvedComponents = await Promise.all(
    components.map(async (comp) => ({
      ...comp,
      data: await resolveComponentData(comp, id),
    }))
  );

  // Call Python AI service to generate PDF
  const res = await fetch(`${AI_SERVICE_URL}/sense/export-pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dashboard_name: dashboard.name,
      project_name: dashboard.projectName,
      components: resolvedComponents,
      generated_at: new Date().toISOString(),
    }),
  });

  const pdfBuffer = await res.arrayBuffer();
  return new Response(pdfBuffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="sense-${dashboard.name.replace(/\s+/g,'-')}.pdf"`,
    },
  });
});
```

**Frontend "Export PDF" button in dashboard header:**
```tsx
<Button variant="outline" size="sm" onClick={handleExportPdf} disabled={exporting}>
  {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <Download className="h-3.5 w-3.5 mr-1" />}
  Export PDF
</Button>
```

---

## 2. Shareable Dashboard Links

### Schema Addition

```sql
ALTER TABLE sense_dashboards ADD COLUMN share_token TEXT;
ALTER TABLE sense_dashboards ADD COLUMN share_enabled BOOLEAN DEFAULT 0;
ALTER TABLE sense_dashboards ADD COLUMN share_expires_at TEXT;
```

### API

```typescript
// POST /v1/sense/projects/:id/dashboards/:dashId/share
// Generate a shareable link
sense.post('/v1/sense/projects/:id/dashboards/:dashId/share', async (c) => {
  const { dashId } = c.req.param();
  const token = randomUUID().replace(/-/g,'');
  await query(
    'UPDATE sense_dashboards SET share_token = ?, share_enabled = 1 WHERE id = ?',
    [token, dashId]
  );
  return c.json({ token, shareUrl: `${BASE_URL}/sense/share/${token}` });
});

// DELETE /v1/sense/projects/:id/dashboards/:dashId/share
// Revoke the share link
sense.delete('/v1/sense/projects/:id/dashboards/:dashId/share', async (c) => {
  const { dashId } = c.req.param();
  await query('UPDATE sense_dashboards SET share_enabled = 0, share_token = NULL WHERE id = ?', [dashId]);
  return c.json({ revoked: true });
});

// Public route — no auth required
// GET /sense/share/:token
sense.get('/v1/sense/share/:token', async (c) => {
  const token = c.req.param('token');
  const dash = await query(
    `SELECT sd.*, sp.name as project_name
     FROM sense_dashboards sd
     JOIN sense_projects sp ON sp.id = sd.project_id
     WHERE sd.share_token = ? AND sd.share_enabled = 1`,
    [token]
  );
  if (!dash.rows.length) return c.json({ error: 'Dashboard not found or share revoked' }, 404);
  const components = await query(
    'SELECT * FROM sense_dashboard_components WHERE dashboard_id = ? ORDER BY y, x',
    [dash.rows[0].id]
  );
  return c.json({ dashboard: dash.rows[0], components: components.rows });
});
```

**Share dialog in dashboard UI:**
```tsx
<Dialog open={showShare} onOpenChange={setShowShare}>
  <DialogContent>
    <DialogHeader><DialogTitle>Share Dashboard</DialogTitle></DialogHeader>
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Anyone with this link can view this dashboard (read-only, no login required).
      </p>
      <div className="flex gap-2">
        <input readOnly value={shareUrl} className="flex-1 rounded-md border px-3 py-1.5 text-sm bg-muted" />
        <Button size="sm" onClick={copyLink}><Copy className="h-3.5 w-3.5" /></Button>
      </div>
    </div>
    <DialogFooter>
      <Button variant="destructive" size="sm" onClick={revokeLink}>Revoke Link</Button>
      <Button onClick={() => setShowShare(false)}>Done</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

---

## 3. Multi-Connector Cross-Source Joins

When a project has multiple connectors (e.g., Salesforce + PostgreSQL), the AI chat should be able to answer questions that span both sources.

### Schema Merge

At chat time, the schema context includes tables from ALL connectors in the project. Relationships detected across connectors are also included.

### Cross-Connector Relationship Detection

Run relationship detection across ALL tables in the project (not per-connector). A `contacts.email` column in Salesforce might match a `users.email` in PostgreSQL.

**AI prompt addition for cross-source hints:**
```python
# In sense/detect-relationships:
cross_source_hint = """
    Pay special attention to columns that could link records ACROSS connectors:
    - email addresses (user.email ↔ contact.email)
    - names (company.name ↔ account.name)
    - external IDs (order.customer_id ↔ customer.id)
    Even if the column names differ, suggest the link if sample values overlap.
"""
```

### Virtual Join at Query Time

For aggregate queries, the resolver can perform a SQLite join across `sense_records` filtered by different `table_id`s:

```sql
-- "Total revenue for enterprise accounts" (accounts from SF, revenue from internal DB)
SELECT SUM(CAST(json_extract(r2.data, '$.amount') AS REAL)) as total_revenue
FROM sense_records r1
JOIN sense_records r2 ON json_extract(r1.data, '$.name') = json_extract(r2.data, '$.account_name')
WHERE r1.table_id = '<accounts_table_id>'
  AND r2.table_id = '<orders_table_id>'
  AND json_extract(r1.data, '$.segment') = 'enterprise'
```

---

## 4. Data Catalog

An organization-wide searchable index of all Sense schemas across all projects.

**`/sense/catalog`** — page showing all tables across all user's projects.

**API:**
```typescript
// GET /v1/sense/catalog?q=revenue&type=column
sense.get('/v1/sense/catalog', async (c) => {
  const user = c.get('user');
  const q = c.req.query('q') ?? '';
  const type = c.req.query('type') ?? 'all'; // all | table | column

  if (!q) {
    // Return all tables across all projects
    const tables = await query(
      `SELECT st.*, sp.name as project_name, sc.name as connector_name
       FROM sense_tables st
       JOIN sense_projects sp ON sp.id = st.project_id
       JOIN sense_connectors sc ON sc.id = st.connector_id
       WHERE sp.user_id = ?
       ORDER BY sp.name, st.name`,
      [user.id]
    );
    return c.json({ tables: tables.rows, columns: [] });
  }

  const tables = type !== 'column' ? await query(
    `SELECT st.id, st.name, st.display_name, st.description, st.row_count,
            sp.name as project_name, sc.name as connector_name, sp.id as project_id
     FROM sense_tables st
     JOIN sense_projects sp ON sp.id = st.project_id
     JOIN sense_connectors sc ON sc.id = st.connector_id
     WHERE sp.user_id = ? AND (st.name LIKE ? OR st.display_name LIKE ? OR st.description LIKE ?)
     LIMIT 20`,
    [user.id, `%${q}%`, `%${q}%`, `%${q}%`]
  ) : { rows: [] };

  const columns = type !== 'table' ? await query(
    `SELECT sc.name, sc.display_name, sc.description, sc.data_type,
            st.name as table_name, st.id as table_id,
            sp.name as project_name, sp.id as project_id
     FROM sense_columns sc
     JOIN sense_tables st ON st.id = sc.table_id
     JOIN sense_projects sp ON sp.id = st.project_id
     WHERE sp.user_id = ? AND (sc.name LIKE ? OR sc.display_name LIKE ? OR sc.description LIKE ?)
     LIMIT 30`,
    [user.id, `%${q}%`, `%${q}%`, `%${q}%`]
  ) : { rows: [] };

  return c.json({ tables: tables.rows, columns: columns.rows });
});
```

**Catalog page:**
```tsx
// /sense/catalog → searchable schema browser
// Search: "revenue" → finds all tables/columns named or described with "revenue"
// Results link back to the project's Data tab
```

---

## 5. Audit Log

Track all significant actions per project.

### Schema

```sql
CREATE TABLE IF NOT EXISTS sense_audit_log (
  id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id  TEXT NOT NULL,
  user_id     TEXT NOT NULL,
  action      TEXT NOT NULL,   -- project.created | connector.added | sync.started | sync.completed | dashboard.created | data.exported | share.created | data.deleted
  entity_type TEXT,            -- project | connector | dashboard | record
  entity_id   TEXT,
  metadata    TEXT DEFAULT '{}',  -- JSON: connector_name, record_count, etc.
  created_at  TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sense_audit_project ON sense_audit_log(project_id);
```

**Audit writer utility:**
```typescript
export async function writeSenseAudit(params: {
  projectId: string; userId: string; action: string;
  entityType?: string; entityId?: string; metadata?: Record<string, unknown>;
}): Promise<void> {
  await query(
    `INSERT INTO sense_audit_log (id, project_id, user_id, action, entity_type, entity_id, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [randomUUID(), params.projectId, params.userId, params.action,
     params.entityType, params.entityId, JSON.stringify(params.metadata ?? {})]
  ).catch(() => {});
}
```

**Used throughout:**
```typescript
// When connector is added:
await writeSenseAudit({ projectId, userId, action: 'connector.added', entityType: 'connector', entityId: connectorId, metadata: { name, type: connectorType } });

// When sync completes:
await writeSenseAudit({ projectId, userId: userId, action: 'sync.completed', metadata: { records_added, tables_synced } });

// When dashboard is exported:
await writeSenseAudit({ projectId, userId, action: 'data.exported', entityType: 'dashboard', entityId: dashId });
```

**Audit API:**
```typescript
sense.get('/v1/sense/projects/:id/audit', async (c) => {
  const id = c.req.param('id');
  const limit = Math.min(100, parseInt(c.req.query('limit') || '50'));
  const log = await query(
    'SELECT * FROM sense_audit_log WHERE project_id = ? ORDER BY created_at DESC LIMIT ?',
    [id, limit]
  );
  return c.json({ log: log.rows });
});
```

---

## 6. Sense Command Center

Portfolio view of all Sense projects — mirroring Pulse's command center.

**`/sense`** page (existing, enhance in this phase):

```
┌────────────────────────────────────────────────────────────────┐
│  🔮 Sense                               [+ New Project]         │
│  4 projects · 38,240 records · Last sync: 2 min ago            │
├──────────────┬───────────────┬────────────┬────────────────────┤
│  Projects    │ Total Records │ Connectors │   Dashboards       │
│     4        │   38,240      │     7      │      12            │
├────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐           │
│  │ 📊 Sales     │ │ 🛒 E-Commerce│ │ 🎯 Marketing │           │
│  │ Pipeline     │ │ Analytics    │ │ Attribution  │           │
│  │ 2 sources    │ │ 3 sources    │ │ 1 source     │           │
│  │ 12,450 rows  │ │ 18,200 rows  │ │ 7,590 rows   │           │
│  │ ● 5m ago     │ │ ● 1h ago     │ │ ⚠ Error      │           │
│  │ 4 dashboards │ │ 6 dashboards │ │ 2 dashboards │           │
│  └──────────────┘ └──────────────┘ └──────────────┘           │
└────────────────────────────────────────────────────────────────┘
```

**API: `GET /v1/sense/command-center`**
```typescript
sense.get('/v1/sense/command-center', async (c) => {
  const user = c.get('user');
  const projects = await query('SELECT * FROM sense_projects WHERE user_id = ?', [user.id]);

  const enriched = await Promise.all((projects.rows as any[]).map(async (p) => {
    const connectors = await query('SELECT id, status, last_synced_at, error_message FROM sense_connectors WHERE project_id = ?', [p.id]);
    const records = await query('SELECT COUNT(*) as n FROM sense_records WHERE project_id = ?', [p.id]);
    const dashboards = await query('SELECT COUNT(*) as n FROM sense_dashboards WHERE project_id = ?', [p.id]);
    const tables = await query('SELECT COUNT(*) as n FROM sense_tables WHERE project_id = ?', [p.id]);

    const hasError = (connectors.rows as any[]).some((c) => c.status === 'error');
    const isSyncing = (connectors.rows as any[]).some((c) => c.status === 'syncing');
    const lastSync = (connectors.rows as any[]).reduce((latest: string | null, c) => {
      if (!c.last_synced_at) return latest;
      return !latest || c.last_synced_at > latest ? c.last_synced_at : latest;
    }, null);

    return {
      ...p,
      connectorCount: connectors.rows.length,
      recordCount: (records.rows[0] as any).n,
      dashboardCount: (dashboards.rows[0] as any).n,
      tableCount: (tables.rows[0] as any).n,
      status: hasError ? 'error' : isSyncing ? 'syncing' : 'ok',
      lastSyncedAt: lastSync,
      errorMessage: hasError ? (connectors.rows as any[]).find((c) => c.error_message)?.error_message : null,
    };
  }));

  return c.json({
    projects: enriched,
    summary: {
      total: enriched.length,
      totalRecords: enriched.reduce((s, p) => s + p.recordCount, 0),
      totalConnectors: enriched.reduce((s, p) => s + p.connectorCount, 0),
      totalDashboards: enriched.reduce((s, p) => s + p.dashboardCount, 0),
      hasErrors: enriched.some((p) => p.status === 'error'),
    },
  });
});
```

---

## 7. Connector Health Alerts

When a sync fails, send an email alert to the project owner.

```typescript
// In sync-worker.ts, on sync error:
if (cfg.alert_email && errorMessage) {
  await sendEmail({
    to: cfg.alert_email,
    subject: `[Sense] Sync failed: ${connectorName}`,
    html: `
      <p>The sync for <strong>${connectorName}</strong> in project <strong>${projectName}</strong> failed.</p>
      <p><strong>Error:</strong> ${errorMessage}</p>
      <p>Please check your connector configuration and try again.</p>
    `,
  });
}
```

**Alert email config** — stored in `sense_connectors.config.alert_email`.

---

## 8. Phase 8 Completion Checklist

### PDF Export
- [ ] `POST /dashboards/:dashId/export/pdf` returns a downloadable PDF
- [ ] PDF includes all dashboard components with their resolved data
- [ ] "Export PDF" button in dashboard header
- [ ] PDF filename is dashboard name

### Dashboard Sharing
- [ ] `POST /dashboards/:dashId/share` generates token
- [ ] `GET /sense/share/:token` public endpoint (no auth)
- [ ] Share dialog with copy-to-clipboard
- [ ] Revoke link button
- [ ] Shared dashboard renders correctly for anonymous viewers

### Data Catalog
- [ ] `GET /v1/sense/catalog?q=...` searches tables + columns
- [ ] Results include project name + connector name
- [ ] Links to correct project Data tab
- [ ] `/sense/catalog` page renders with search UI

### Audit Log
- [ ] `sense_audit_log` table created
- [ ] All significant actions logged: connector.added, sync.started, sync.completed, sync.failed, dashboard.created, data.exported, share.created, share.revoked, data.deleted
- [ ] `GET /projects/:id/audit` returns log with pagination
- [ ] Audit log visible in Settings tab

### Command Center
- [ ] `GET /v1/sense/command-center` returns all projects with aggregated stats
- [ ] `/sense` page shows command center view with record counts, connector counts, sync status
- [ ] Error state shown when any connector is failing
- [ ] Summary bar: total records, total connectors, total dashboards

### Connector Health Alerts
- [ ] `config.alert_email` field in connector config
- [ ] Email sent when sync fails
- [ ] Alert email setting in Settings tab

---

## Summary: All 8 Phases

| Phase | Key Output | Status |
|---|---|---|
| 1 — Foundation | DB schema, API CRUD, web shell | Planned |
| 2 — Connector Engine | CSV, REST, SF, GSheets, Postgres extractors | Planned |
| 3 — AI Schema Intelligence | Relationship detection, AI descriptions, Qdrant indexing | Planned |
| 4 — Sync Engine | BullMQ worker, scheduler, incremental sync | Planned |
| 5 — Auto Dashboard | AI-generated dashboards, component resolver, builder UI | Planned |
| 6 — AI Chat | RAG chat, suggested questions, SQL execution | Planned |
| 7 — Relationship Intelligence | ER diagram, record detail drawer, cross-table search | Planned |
| 8 — Enterprise | PDF export, sharing, catalog, audit, command center | Planned |
