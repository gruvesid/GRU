import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';

type ConfigRow = {
  id: string;
  user_id: string;
  name: string;
  diagram_type: string;
  description: string | null;
  is_builtin: number;
  is_template: number;
  detection_model: string;
  confidence_threshold: number;
};
type RuleRow = {
  id: string;
  config_id: string;
  name: string;
  rule_type: string;
  condition_json: string;
  action_json: string;
  priority: number;
  enabled: number;
};
type DetectionRow = {
  id: string;
  diagram_id: string;
  class_name: string;
  class_category: string | null;
  confidence: number;
  label_text: string | null;
  tag_number: string | null;
  verified: number;
  metadata: string;
};

const mem = vi.hoisted(() => ({
  configs: [] as ConfigRow[],
  rules: [] as RuleRow[],
  detections: [] as DetectionRow[],
}));

const queryMock = vi.hoisted(() => vi.fn(async (sql: string, params: unknown[] = []) => {
  const s = sql.replace(/\s+/g, ' ').trim();

  if (s.startsWith('SELECT id, project_id, user_id, name, diagram_type, description, is_template, is_builtin')) {
    return { rows: mem.configs };
  }
  if (s.startsWith('INSERT INTO vision_diagram_configs')) {
    mem.configs.push({
      id: String(params[0]),
      user_id: String(params[2]),
      name: String(params[3]),
      diagram_type: String(params[4]),
      description: (params[5] as string) ?? null,
      is_template: Number(params[6] ?? 0),
      is_builtin: 0,
      detection_model: String(params[7] ?? 'llm_vision_v1'),
      confidence_threshold: Number(params[10] ?? 0.5),
    });
    return { rows: [] };
  }
  if (s.startsWith('SELECT * FROM vision_diagram_configs')) {
    const configId = String(params[0]);
    const row = mem.configs.find((c) => c.id === configId);
    if (!row) return { rows: [] };
    return {
      rows: [
        {
          ...row,
          symbol_definitions: '[]',
          classification_map: '{}',
          prompt_templates: '{}',
          post_processing: '{}',
          config: '{}',
        },
      ],
    };
  }
  if (s.startsWith('SELECT id, config_id, name, description, rule_type')) {
    const configId = String(params[0]);
    return { rows: mem.rules.filter((r) => r.config_id === configId) };
  }
  if (s.startsWith('SELECT id, project_id FROM vision_diagram_configs')) {
    const configId = String(params[0]);
    const row = mem.configs.find((c) => c.id === configId && c.is_builtin === 0);
    return { rows: row ? [{ id: row.id, project_id: null }] : [] };
  }
  if (s.startsWith('INSERT INTO vision_detection_rules')) {
    mem.rules.push({
      id: String(params[0]),
      config_id: String(params[1]),
      name: String(params[2]),
      rule_type: String(params[4]),
      condition_json: String(params[5]),
      action_json: String(params[6]),
      priority: Number(params[7] ?? 0),
      enabled: Number(params[8] ?? 1),
    });
    return { rows: [] };
  }
  if (s.startsWith('SELECT id FROM vision_projects WHERE id = ? AND user_id = ?')) {
    return { rows: [{ id: 'p1' }] };
  }
  if (s.startsWith('SELECT id FROM vision_diagram_configs WHERE id = ?')) {
    return { rows: [{ id: String(params[0]) }] };
  }
  if (s.startsWith('SELECT id, rule_type, condition_json, action_json, priority, enabled FROM vision_detection_rules')) {
    const configId = String(params[0]);
    return { rows: mem.rules.filter((r) => r.config_id === configId && r.enabled === 1) };
  }
  if (s.startsWith('SELECT id, class_name, class_category, confidence, label_text, tag_number, verified, metadata FROM vision_detections')) {
    return { rows: mem.detections };
  }
  if (s.startsWith('UPDATE vision_detections SET class_name = ?')) {
    const id = String(params[5]);
    const d = mem.detections.find((x) => x.id === id);
    if (d) {
      d.class_name = String(params[0]);
      d.class_category = (params[1] as string) ?? null;
      d.confidence = Number(params[2] ?? d.confidence);
      d.verified = Number(params[3] ?? d.verified);
      d.metadata = String(params[4] ?? d.metadata);
    }
    return { rows: [] };
  }
  if (s.startsWith('SELECT * FROM vision_diagram_configs WHERE id = ?')) {
    const configId = String(params[0]);
    const row = mem.configs.find((c) => c.id === configId);
    if (!row) return { rows: [] };
    return { rows: [row] };
  }
  if (s.startsWith('SELECT name, description, rule_type, condition_json, action_json, priority, enabled FROM vision_detection_rules')) {
    const configId = String(params[0]);
    return { rows: mem.rules.filter((r) => r.config_id === configId) };
  }
  if (s.startsWith('INSERT INTO vision_audit_log')) return { rows: [] };
  if (s.startsWith('UPDATE vision_diagram_configs SET')) return { rows: [] };
  if (s.startsWith('DELETE FROM vision_detection_rules')) return { rows: [] };
  if (s.startsWith('DELETE FROM vision_diagram_configs')) return { rows: [] };
  return { rows: [] };
}));

vi.mock('../services/database', () => ({ query: queryMock }));
vi.mock('../middleware/auth', () => ({
  authMiddleware: async (c: any, next: any) => {
    c.set('user', { id: 'u1', email: 'phase3@gruve.ai', name: 'Phase3', role: 'user' });
    await next();
  },
  requirePermission: () => async (_c: any, next: any) => {
    await next();
  },
}));

import vision from './vision';

describe('Vision Phase 3 config/rules APIs', () => {
  const app = new Hono().route('/v1', vision);

  beforeEach(() => {
    queryMock.mockClear();
    mem.configs = [
      {
        id: 'cfg-1',
        user_id: 'u1',
        name: 'My config',
        diagram_type: 'pid',
        description: null,
        is_builtin: 0,
        is_template: 1,
        detection_model: 'llm_vision_v1',
        confidence_threshold: 0.5,
      },
    ];
    mem.rules = [
      {
        id: 'r1',
        config_id: 'cfg-1',
        name: 'FV remap',
        rule_type: 'tag_pattern',
        condition_json: JSON.stringify({ field: 'tag_number', operator: 'matches', value: '^FV-\\d+' }),
        action_json: JSON.stringify({ classify_as: 'control_valve', set_category: 'valves', set_verified: true }),
        priority: 10,
        enabled: 1,
      },
    ];
    mem.detections = [
      {
        id: 'd1',
        diagram_id: 'diag-1',
        class_name: 'unknown_component',
        class_category: null,
        confidence: 0.6,
        label_text: 'Flow valve',
        tag_number: 'FV-101',
        verified: 0,
        metadata: '{}',
      },
    ];
  });

  it('lists configs and creates rule', async () => {
    const list = await app.request('/v1/vision/configs');
    expect(list.status).toBe(200);
    const l = await list.json();
    expect(l.configs.length).toBeGreaterThan(0);

    const addRule = await app.request('/v1/vision/configs/cfg-1/rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Pump remap',
        rule_type: 'text_match',
        condition: { field: 'label_text', operator: 'contains', value: 'pump' },
        action: { classify_as: 'pump' },
        priority: 5,
        enabled: true,
      }),
    });
    expect(addRule.status).toBe(201);
  });

  it('exports config bundle', async () => {
    const exp = await app.request('/v1/vision/configs/cfg-1/export');
    expect(exp.status).toBe(200);
    const body = await exp.json();
    expect(body.export_version).toBe('vision-config-v1');
    expect(Array.isArray(body.rules)).toBe(true);
  });

  it('applies rules to detections for a diagram', async () => {
    const apply = await app.request('/v1/vision/projects/p1/diagrams/diag-1/apply-config/cfg-1', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'first_match' }),
    });
    expect(apply.status).toBe(200);
    const body = await apply.json();
    expect(body.updated).toBe(1);
    expect(mem.detections[0].class_name).toBe('control_valve');
    expect(mem.detections[0].verified).toBe(1);
  });
});

