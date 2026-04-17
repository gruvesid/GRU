/**
 * PhysIQ service layer — public entry points for routes, scripts, and tests.
 */
export {
  PHYSIQ_FRAMEWORK_VERSION,
  PHYSIQ_SCHEMA_TABLES,
  getPhysiqFrameworkStatus,
  type PhysiqFrameworkStatus,
} from './framework';

export {
  MODEL_FEATURE_AGGREGATE,
  MODEL_HEURISTIC,
  FEATURE_AGGREGATE_VERSION,
  computeFeatureAggregateHealth,
  computeHeuristicHealth,
} from './health-scoring';

export { tryAnswerPhysiqDeterministic } from './chat-aggregate';

export {
  applyPhysiqReadingsBatch,
  PHYSIQ_BRIDGE_MQTT,
  PHYSIQ_BRIDGE_OPCUA,
  type PhysiqReadingRow,
  type PhysiqReadingsBatchResult,
} from './readings-ingest';

export {
  INDUSTRY_PACK_PRESETS,
  mergePhysiqPack,
  readPhysiqPackFromProjectConfig,
  type PhysiqIndustryPack,
} from './industry-packs';

export {
  getCosmosIndustries,
  getCosmosPlanets,
  getCosmosPlanetSites,
  getCosmosSiteLayout,
  getCosmosSiteState,
} from './cosmos-view';

export {
  getPhysiqWorkflowTemplate,
  listPhysiqWorkflowTemplates,
  PHYSIQ_WORKFLOW_TEMPLATES,
} from './workflow-templates';

export { extractPhysiqTagFacet, mergeTagMetadata } from './metadata';
