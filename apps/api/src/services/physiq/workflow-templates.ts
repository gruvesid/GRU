/**
 * PhysIQ Phase 3 — curated Gruveon workflow templates for site metadata triggers.
 * Site metadata keys are read in `orbit-hooks.ts` (orbit_workflow_ids_*).
 */

import type { WorkflowEdge, WorkflowNode } from '../workflow-nodes/types';

export type PhysiqWorkflowTemplateTrigger = 'anomaly' | 'health_degraded';

export type PhysiqWorkflowTemplate = {
  id: string;
  title: string;
  description: string;
  triggers: PhysiqWorkflowTemplateTrigger[];
  /** Human-readable keys for docs / UI */
  metadata_keys: { anomaly?: string; health_degraded?: string };
  workflow_name: string;
  workflow_description: string;
  definition: { nodes: WorkflowNode[]; edges: WorkflowEdge[] };
};

const baseNodes = (suffix: string): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } => ({
  nodes: [
    {
      id: `n_trigger_${suffix}`,
      name: `PhysIQ Trigger ${suffix}`,
      type: 'trigger_manual',
      position: { x: 0, y: 0 },
      config: {},
    },
    {
      id: `n_set_${suffix}`,
      name: `Record ${suffix}`,
      type: 'set',
      position: { x: 240, y: 0 },
      config: {
        values: {
          physiq_template: suffix,
          note: 'physiq_template_stub',
        },
      },
    },
  ],
  edges: [
    {
      id: `e_${suffix}`,
      source: `n_trigger_${suffix}`,
      target: `n_set_${suffix}`,
    },
  ],
});

export const PHYSIQ_WORKFLOW_TEMPLATES: PhysiqWorkflowTemplate[] = [
  {
    id: 'physiq-anomaly-log',
    title: 'Log PhysIQ anomaly',
    description:
      'Minimal workflow for anomaly events: receives PhysIQ trigger payload (site, asset, severity). Extend with Slack/email nodes as needed.',
    triggers: ['anomaly'],
    metadata_keys: { anomaly: 'orbit_workflow_ids_on_anomaly' },
    workflow_name: 'PhysIQ — anomaly log',
    workflow_description: 'Template: record / branch on physiq.asset_anomaly_detected',
    definition: baseNodes('anomaly'),
  },
  {
    id: 'physiq-health-log',
    title: 'Log health degradation',
    description:
      'Minimal workflow for health degradation events. Chain maintenance or ticketing nodes after the Set step.',
    triggers: ['health_degraded'],
    metadata_keys: { health_degraded: 'orbit_workflow_ids_on_health_degraded' },
    workflow_name: 'PhysIQ — health log',
    workflow_description: 'Template: record on physiq.asset_health_degraded',
    definition: baseNodes('health'),
  },
  {
    id: 'physiq-unified-log',
    title: 'Unified PhysIQ events',
    description:
      'One workflow ID for both anomaly and health events (same handler; inspect trigger payload physiq_event).',
    triggers: ['anomaly', 'health_degraded'],
    metadata_keys: {
      anomaly: 'orbit_workflow_ids_physiq',
      health_degraded: 'orbit_workflow_ids_physiq',
    },
    workflow_name: 'PhysIQ — unified log',
    workflow_description: 'Template: single workflow for anomaly + health (orbit_workflow_ids_physiq)',
    definition: baseNodes('unified'),
  },
];

export function listPhysiqWorkflowTemplates(includeDefinition: boolean) {
  if (includeDefinition) return PHYSIQ_WORKFLOW_TEMPLATES.map((t) => ({ ...t }));
  return PHYSIQ_WORKFLOW_TEMPLATES.map(({ definition, ...rest }) => ({
    ...rest,
    node_count: definition.nodes.length,
    edge_count: definition.edges.length,
  }));
}

export function getPhysiqWorkflowTemplate(id: string): PhysiqWorkflowTemplate | null {
  return PHYSIQ_WORKFLOW_TEMPLATES.find((t) => t.id === id) ?? null;
}
