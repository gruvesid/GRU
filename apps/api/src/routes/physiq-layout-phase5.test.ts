import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';

type Site = { id: string; project_id: string };
type Project = { id: string; user_id: string };
type Asset = {
  id: string;
  site_id: string;
  name: string;
  external_id: string | null;
  line_id: string | null;
  position_json: string | null;
};
type Diagram = {
  id: string;
  project_id: string;
  user_id: string;
  ocr_text: string;
  ocr_status: string;
  metadata: string | null;
  width: number | null;
  height: number | null;
  original_filename: string | null;
};
type Extraction = {
  id: string;
  site_id: string;
  diagram_id: string;
  extractions_json: string;
  status: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};
type Reading = { asset_id: string; ts: string };

const store = vi.hoisted(() => ({
  projects: [] as Project[],
  sites: [] as Site[],
  assets: [] as Asset[],
  diagrams: [] as Diagram[],
  extractions: [] as Extraction[],
  readings: [] as Reading[],
}));

const queryMock = vi.hoisted(() =>
  vi.fn(async (sql: string, params: unknown[] = []) => {
    const s = sql.replace(/\s+/g, ' ').trim();

    if (s.includes('FROM sense_sites ss JOIN sense_projects sp ON sp.id = ss.project_id') && s.includes('WHERE ss.id = ? AND sp.user_id = ?')) {
      const [siteId, userId] = [String(params[0]), String(params[1])];
      const rows = store.sites.filter((site) =>
        site.id === siteId && store.projects.some((project) => project.id === site.project_id && project.user_id === userId)
      );
      return { rows };
    }

    if (s.includes('SELECT id, project_id, ocr_text, ocr_status, metadata, width, height FROM vision_diagrams')) {
      const [diagramId, userId] = [String(params[0]), String(params[1])];
      return { rows: store.diagrams.filter((diagram) => diagram.id === diagramId && diagram.user_id === userId) };
    }

    if (s.includes('SELECT id, name, line_id, position_json FROM sense_assets WHERE site_id = ?')) {
      const [siteId] = [String(params[0])];
      return {
        rows: store.assets
          .filter((asset) => asset.site_id === siteId)
          .map((asset) => ({
            id: asset.id,
            name: asset.name,
            line_id: asset.line_id,
            position_json: asset.position_json,
          })),
      };
    }

    if (s.startsWith('INSERT INTO physiq_layout_extractions')) {
      store.extractions.push({
        id: String(params[0]),
        site_id: String(params[1]),
        diagram_id: String(params[2]),
        extractions_json: String(params[3]),
        status: String(params[4]),
        reviewed_by: (params[5] as string) ?? null,
        reviewed_at: (params[6] as string) ?? null,
        created_at: new Date().toISOString(),
      });
      return { rows: [] };
    }

    if (s.includes('FROM physiq_layout_extractions ple') && s.includes('WHERE ple.site_id = ?') && !s.includes('ple.extractions_json')) {
      const [siteId] = [String(params[0])];
      const rows = store.extractions
        .filter((extraction) => extraction.site_id === siteId)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        .map((extraction) => {
          const diagram = store.diagrams.find((item) => item.id === extraction.diagram_id);
          return {
            id: extraction.id,
            site_id: extraction.site_id,
            diagram_id: extraction.diagram_id,
            status: extraction.status,
            created_at: extraction.created_at,
            project_id: diagram?.project_id ?? null,
            original_filename: diagram?.original_filename ?? null,
            ocr_status: diagram?.ocr_status ?? null,
          };
        });
      return { rows };
    }

    if (s.startsWith('SELECT ple.id, ple.site_id, ple.diagram_id, ple.status, ple.created_at, ple.extractions_json')) {
      const [extractionId, userId] = [String(params[0]), String(params[1])];
      const row = store.extractions.find((extraction) => extraction.id === extractionId);
      if (!row) return { rows: [] };
      const site = store.sites.find((item) => item.id === row.site_id);
      const project = store.projects.find((item) => item.id === site?.project_id);
      if (!project || project.user_id !== userId) return { rows: [] };
      const diagram = store.diagrams.find((item) => item.id === row.diagram_id);
      return {
        rows: [
          {
            ...row,
            project_id: diagram?.project_id ?? null,
            original_filename: diagram?.original_filename ?? null,
            ocr_status: diagram?.ocr_status ?? null,
          },
        ],
      };
    }

    if (s.startsWith('UPDATE physiq_layout_extractions SET extractions_json = ?')) {
      const [matchesJson, reviewedBy, reviewedAt, extractionId] = [
        String(params[0]),
        (params[1] as string) ?? null,
        (params[2] as string) ?? null,
        String(params[3]),
      ];
      const row = store.extractions.find((extraction) => extraction.id === extractionId);
      if (row) {
        row.extractions_json = matchesJson;
        row.status = 'reviewed';
        row.reviewed_by = reviewedBy;
        row.reviewed_at = reviewedAt;
      }
      return { rows: [] };
    }

    if (s.includes('SELECT ple.id FROM physiq_layout_extractions ple') && s.includes('WHERE ple.id = ? AND sp.user_id = ?')) {
      const [extractionId, userId] = [String(params[0]), String(params[1])];
      const row = store.extractions.find((extraction) => extraction.id === extractionId);
      const site = store.sites.find((item) => item.id === row?.site_id);
      const project = store.projects.find((item) => item.id === site?.project_id);
      return { rows: row && project?.user_id === userId ? [{ id: row.id }] : [] };
    }

    if (s.includes('SELECT ple.id, ple.site_id, ple.extractions_json FROM physiq_layout_extractions ple') && s.includes('WHERE ple.id = ? AND sp.user_id = ?')) {
      const [extractionId, userId] = [String(params[0]), String(params[1])];
      const row = store.extractions.find((extraction) => extraction.id === extractionId);
      const site = store.sites.find((item) => item.id === row?.site_id);
      const project = store.projects.find((item) => item.id === site?.project_id);
      return { rows: row && project?.user_id === userId ? [row] : [] };
    }

    if (
      s.includes('SELECT ple.id, ple.site_id, ple.extractions_json FROM physiq_layout_extractions ple') &&
      s.includes('WHERE ple.id = ? AND ple.site_id = ? AND sp.user_id = ?')
    ) {
      const [extractionId, siteId, userId] = [String(params[0]), String(params[1]), String(params[2])];
      const row = store.extractions.find((extraction) => extraction.id === extractionId && extraction.site_id === siteId);
      const site = store.sites.find((item) => item.id === row?.site_id);
      const project = store.projects.find((item) => item.id === site?.project_id);
      return { rows: row && project?.user_id === userId ? [row] : [] };
    }

    if (s.startsWith("SELECT id, name, external_id FROM sense_assets WHERE site_id = ?")) {
      const [siteId] = [String(params[0])];
      return {
        rows: store.assets
          .filter((asset) => asset.site_id === siteId)
          .map((asset) => ({ id: asset.id, name: asset.name, external_id: asset.external_id })),
      };
    }

    if (s.startsWith("SELECT DISTINCT asset_id FROM sense_asset_readings")) {
      const ids = params.map((value) => String(value));
      const rows = Array.from(new Set(store.readings.filter((reading) => ids.includes(reading.asset_id)).map((reading) => reading.asset_id))).map(
        (assetId) => ({ asset_id: assetId })
      );
      return { rows };
    }

    if (s.startsWith("UPDATE sense_assets SET position_json = ?, updated_at = datetime('now') WHERE id = ?")) {
      const [positionJson, assetId] = [String(params[0]), String(params[1])];
      const asset = store.assets.find((item) => item.id === assetId);
      if (asset) asset.position_json = positionJson;
      return { rows: [] };
    }

    if (s.startsWith('UPDATE physiq_layout_extractions SET status = \'applied\'')) {
      const [reviewedBy, reviewedAt, extractionId] = [(params[0] as string) ?? null, (params[1] as string) ?? null, String(params[2])];
      const row = store.extractions.find((extraction) => extraction.id === extractionId);
      if (row) {
        row.status = 'applied';
        row.reviewed_by = reviewedBy;
        row.reviewed_at = reviewedAt;
      }
      return { rows: [] };
    }

    return { rows: [] };
  })
);

vi.mock('../services/database', () => ({ query: queryMock }));

vi.mock('../middleware/auth', () => ({
  authMiddleware: async (c: any, next: any) => {
    c.set('user', { id: 'u1', email: 'test@gruve.ai', name: 'Tester', role: 'user' });
    await next();
  },
}));

vi.mock('../services/physiq/cosmos-view', () => ({
  getCosmosIndustries: vi.fn(),
  getCosmosPlanets: vi.fn(),
  getCosmosPlanetSites: vi.fn(),
  getCosmosSiteState: vi.fn(),
  getCosmosSiteLayout: vi.fn(async (_userId: string, siteId: string) => {
    const site = store.sites.find((item) => item.id === siteId);
    return {
      site: { id: siteId, name: site?.id ?? siteId, industry: null },
      lines: [],
      assets: store.assets
        .filter((asset) => asset.site_id === siteId)
        .map((asset) => ({
          id: asset.id,
          name: asset.name,
          asset_type: null,
          line_id: asset.line_id,
          health_score: null,
          position: asset.position_json ? JSON.parse(asset.position_json) : { x: 0, y: 0, z: 0 },
        })),
    };
  }),
}));

vi.mock('../services/physiq/site-stream-bus', () => ({
  publishPhysiqSite: vi.fn(),
  subscribePhysiqSite: vi.fn(),
}));

vi.mock('../services/physiq/orbit-hooks', () => ({
  onPhysiqAnomalyCreated: vi.fn(),
  onPhysiqHealthChanged: vi.fn(),
}));

import physiq from './physiq';

describe('PhysIQ Phase 5 backend routes', () => {
  const app = new Hono().route('/v1', physiq);

  beforeEach(() => {
    queryMock.mockClear();
    store.projects = [{ id: 'p1', user_id: 'u1' }];
    store.sites = [{ id: 'site-1', project_id: 'p1' }];
    store.assets = [
      { id: 'a1', site_id: 'site-1', name: 'Pump 101', external_id: 'pump-101', line_id: 'line-1', position_json: null },
      { id: 'a2', site_id: 'site-1', name: 'Pump 102', external_id: 'pump-102', line_id: 'line-1', position_json: null },
    ];
    store.diagrams = [
      {
        id: 'd1',
        project_id: 'vp1',
        user_id: 'u1',
        ocr_text: 'Pump 101 near intake and Pump 102 near outlet',
        ocr_status: 'completed',
        metadata: JSON.stringify({
          ocr_blocks: [
            { text: 'Pump 101', confidence: 0.98, bbox: [[20, 20], [70, 20], [70, 60], [20, 60]] },
            { text: 'Pump 102', confidence: 0.96, bbox: [[160, 120], [220, 120], [220, 170], [160, 170]] },
          ],
        }),
        width: 300,
        height: 200,
        original_filename: 'layout.pdf',
      },
    ];
    store.extractions = [];
    store.readings = [{ asset_id: 'a1', ts: new Date().toISOString() }, { asset_id: 'a2', ts: new Date().toISOString() }];
  });

  it('creates a review draft from a diagram and stores extraction rows', async () => {
    const res = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.ok).toBe(true);
    expect(body.apply).toBe(false);
    expect(body.assets_total).toBe(2);
    expect(body.matches[0].bbox).toBeTruthy();
    expect(store.extractions).toHaveLength(1);
    expect(store.extractions[0].status).toBe('pending');
  });

  it('saves reviewed matches and fetches them back', async () => {
    const createRes = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    const createBody = (await createRes.json()) as any;

    const reviewedMatches = createBody.matches.map((match: any, index: number) =>
      index === 1 ? { ...match, approved: false } : { ...match, approved: true }
    );

    const saveRes = await app.request(`/v1/physiq/layout/extractions/${createBody.extraction_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ matches: reviewedMatches }),
    });
    expect(saveRes.status).toBe(200);

    const detailRes = await app.request(`/v1/physiq/layout/extractions/${createBody.extraction_id}`);
    expect(detailRes.status).toBe(200);
    const detailBody = (await detailRes.json()) as any;
    expect(detailBody.matches).toHaveLength(2);
    expect(detailBody.matches[1].approved).toBe(false);
    expect(store.extractions[0].status).toBe('reviewed');
  });

  it('validates approved rows against site assets and recent readings', async () => {
    const createRes = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    const createBody = (await createRes.json()) as any;

    const validateRes = await app.request(`/v1/physiq/sites/site-1/layout/extractions/${createBody.extraction_id}/validate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ require_recent_readings: true }),
    });
    expect(validateRes.status).toBe(200);
    const validateBody = (await validateRes.json()) as any;
    expect(validateBody.validation.valid).toBe(true);
    expect(validateBody.validation.approved_count).toBe(2);
    expect(validateBody.validation.checked_count).toBe(2);
  });

  it('blocks validated 3d build when approved rows fail plan/system validation', async () => {
    const createRes = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    const createBody = (await createRes.json()) as any;

    const brokenMatches = createBody.matches.map((match: any) => ({ ...match, matched_text: 'Boiler 999', approved: true, confidence: 0.2 }));
    await app.request(`/v1/physiq/layout/extractions/${createBody.extraction_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ matches: brokenMatches }),
    });

    const buildRes = await app.request(`/v1/physiq/sites/site-1/layout/extractions/${createBody.extraction_id}/validate-and-build-3d`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ require_recent_readings: false }),
    });
    expect(buildRes.status).toBe(409);
    const buildBody = (await buildRes.json()) as any;
    expect(buildBody.validation.valid).toBe(false);
    expect(String(buildBody.error)).toContain('validation failed');
  });

  it('applies approved positions through validated 3d build and returns layout', async () => {
    const createRes = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    const createBody = (await createRes.json()) as any;

    const buildRes = await app.request(`/v1/physiq/sites/site-1/layout/extractions/${createBody.extraction_id}/validate-and-build-3d`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ require_recent_readings: true }),
    });
    expect(buildRes.status).toBe(200);
    const buildBody = (await buildRes.json()) as any;
    expect(buildBody.validation.valid).toBe(true);
    expect(buildBody.assets_applied).toBe(2);
    expect(buildBody.layout.assets).toHaveLength(2);
    expect(store.assets.every((asset) => asset.position_json)).toBe(true);
    expect(store.extractions[0].status).toBe('applied');
  });

  it('returns 400 when diagram_id is missing', async () => {
    const res = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ apply: false }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toContain('diagram_id');
  });

  it('returns 404 when site does not exist or is not owned', async () => {
    const res = await app.request('/v1/physiq/sites/unknown-site/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    expect(res.status).toBe(404);
  });

  it('returns 404 when diagram does not exist', async () => {
    const res = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'no-such-diagram', apply: false }),
    });
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toContain('Diagram not found');
  });

  it('returns 400 when diagram OCR is not completed', async () => {
    store.diagrams[0].ocr_status = 'pending';
    const res = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toMatch(/OCR|completed/i);
  });

  it('lists extractions for the site after creating a draft', async () => {
    await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    const listRes = await app.request('/v1/physiq/sites/site-1/layout/extractions');
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { extractions?: Array<{ id: string; status: string }> };
    expect(listBody.extractions?.length).toBe(1);
    expect(listBody.extractions?.[0].status).toBe('pending');
  });

  it('returns 404 for extraction detail when id is unknown', async () => {
    const res = await app.request('/v1/physiq/layout/extractions/00000000-0000-0000-0000-000000000000');
    expect(res.status).toBe(404);
  });

  it('returns 400 when PATCH review body omits matches', async () => {
    const createRes = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    const { extraction_id: id } = (await createRes.json()) as { extraction_id: string };
    const patchRes = await app.request(`/v1/physiq/layout/extractions/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(patchRes.status).toBe(400);
  });

  it('returns 400 when validate is called with no approved rows', async () => {
    const createRes = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    const createBody = (await createRes.json()) as any;
    const allOff = createBody.matches.map((m: any) => ({ ...m, approved: false }));
    await app.request(`/v1/physiq/layout/extractions/${createBody.extraction_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ matches: allOff }),
    });
    const valRes = await app.request(`/v1/physiq/sites/site-1/layout/extractions/${createBody.extraction_id}/validate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ require_recent_readings: false }),
    });
    expect(valRes.status).toBe(400);
  });

  it('fails validation when recent readings are required but none exist', async () => {
    store.readings = [];
    const createRes = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    const createBody = (await createRes.json()) as any;
    const valRes = await app.request(`/v1/physiq/sites/site-1/layout/extractions/${createBody.extraction_id}/validate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ require_recent_readings: true }),
    });
    expect(valRes.status).toBe(200);
    const valBody = (await valRes.json()) as { validation: { valid: boolean; issues: Array<{ code: string }> } };
    expect(valBody.validation.valid).toBe(false);
    expect(valBody.validation.issues.some((i) => i.code === 'no_recent_readings')).toBe(true);
  });

  it('applies only approved rows via POST …/layout/extractions/:id/apply', async () => {
    const createRes = await app.request('/v1/physiq/sites/site-1/layout/from-diagram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_id: 'd1', apply: false }),
    });
    const createBody = (await createRes.json()) as any;
    const oneApproved = createBody.matches.map((m: any, i: number) => ({ ...m, approved: i === 0 }));
    await app.request(`/v1/physiq/layout/extractions/${createBody.extraction_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ matches: oneApproved }),
    });
    const applyRes = await app.request(`/v1/physiq/layout/extractions/${createBody.extraction_id}/apply`, { method: 'POST' });
    expect(applyRes.status).toBe(200);
    const applyBody = (await applyRes.json()) as { assets_applied?: number };
    expect(applyBody.assets_applied).toBe(1);
    expect(store.assets[0].position_json).toBeTruthy();
    expect(store.assets[1].position_json).toBeNull();
  });
});
