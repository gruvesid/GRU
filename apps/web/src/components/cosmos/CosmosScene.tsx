'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import Link from 'next/link';
import { X, ExternalLink, Zap, Brain, Database, Shield, Key, Cpu, Globe, Server, Users, Lock, BarChart3, GitBranch, Layers, CheckCircle2, Clock } from 'lucide-react';
import { PhysiqCosmosLayoutPreview } from './PhysiqCosmosLayoutPreview';

// ── Architecture Data ─────────────────────────────────────────────────────────

interface SatelliteData {
  id: string;
  name: string;
  color: string;
  orbitRadius: number;
  speed: number;
  startAngle: number;
  tilt: number;
}

interface PlanetData {
  id: string;
  name: string;
  route: string;
  emoji: string;
  color: string;
  emissive: string;
  orbitRadius: number;
  size: number;
  speed: number;
  startAngle: number;
  tagline: string;
  description: string;
  features: string[];
  techStack: string[];
  dataFlow: string;
  connectedTo: { id: string; label: string }[];
  coreSystemsUsed: string[];
  badge: string;
  badgeStyle: React.CSSProperties;
  satellites: SatelliteData[];
}

const PLANETS: PlanetData[] = [
  {
    id: 'dashboard', name: 'Dashboard', route: '/dashboard', emoji: '📊',
    color: '#818cf8', emissive: '#4338ca', orbitRadius: 8, size: 0.5, speed: 0.55, startAngle: 0,
    tagline: 'Mission Control',
    description: 'Real-time command centre. Aggregates health metrics, agent status, activity feeds and system alerts from every app in the Gruveon ecosystem.',
    features: ['System Health', 'Activity Feed', 'Quick Stats', 'Alert Centre'],
    techStack: ['React 18', 'Recharts', 'SQLite'],
    dataFlow: 'Reads → All apps',
    connectedTo: [{ id: 'pulse', label: 'Health Metrics' }, { id: 'orbit', label: 'Agent Status' }],
    coreSystemsUsed: [],
    badge: 'Core', badgeStyle: { background: 'rgba(99,102,241,0.2)', color: '#a5b4fc', border: '1px solid rgba(99,102,241,0.35)' },
    satellites: [
      { id: 'dash-activity', name: 'Activity Monitor', color: '#818cf8', orbitRadius: 1.3, speed: 2.1, startAngle: 0, tilt: 0.6 },
      { id: 'dash-alert', name: 'Alert Engine', color: '#a5b4fc', orbitRadius: 1.7, speed: 1.5, startAngle: 2.2, tilt: -0.9 },
    ],
  },
  {
    id: 'shift', name: 'Shift', route: '/shift', emoji: '⚡',
    color: '#fbbf24', emissive: '#d97706', orbitRadius: 13, size: 0.62, speed: 0.38, startAngle: 1.1,
    tagline: 'Data Migration Engine',
    description: 'Enterprise data migration platform. Maps, transforms and deploys data between Salesforce, Dynamics 365 and Zoho with full field-level control, rulebooks and code conversion.',
    features: ['Field Mapping', 'Data Migration', 'Rulebook Engine', 'Deployment Plans', 'Code Converter', 'Org Picker'],
    techStack: ['Hono API', 'SQLite', 'Salesforce REST', 'Dynamics 365 API'],
    dataFlow: 'CRM A → Transform → CRM B',
    connectedTo: [{ id: 'connectors', label: 'CRM OAuth' }],
    coreSystemsUsed: [],
    badge: 'Migration', badgeStyle: { background: 'rgba(251,191,36,0.15)', color: '#fcd34d', border: '1px solid rgba(251,191,36,0.35)' },
    satellites: [
      { id: 'shift-mapper', name: 'Field Mapper', color: '#fbbf24', orbitRadius: 1.4, speed: 2.3, startAngle: 0.5, tilt: 0.7 },
      { id: 'shift-deploy', name: 'Deploy Engine', color: '#fcd34d', orbitRadius: 1.9, speed: 1.6, startAngle: 3.5, tilt: -0.8 },
    ],
  },
  {
    id: 'sense', name: 'Sense', route: '/sense', emoji: '📊',
    color: '#a78bfa', emissive: '#7c3aed', orbitRadius: 18, size: 0.66, speed: 0.26, startAngle: 2.4,
    tagline: 'Data Intelligence Platform',
    description: 'Connect any data source (CSV, REST API, Salesforce, Keka HRIS), auto-discover schema, detect relationships, generate AI dashboards with drag-and-drop builder, and ask questions via RAG-powered AI chat.',
    features: ['Multi-Source Sync', 'Schema Discovery', 'FK Detection', 'AI Dashboards', 'Drag-Drop Builder', 'AI Chat (RAG)', 'Vector Indexing', 'ER Diagrams', 'PDF Export', 'Share Links'],
    techStack: ['Hono API', 'SQLite', 'Qdrant', 'OpenAI', 'recharts', 'react-grid-layout'],
    dataFlow: 'Sources → Schema → Index → Dashboard → AI Chat',
    connectedTo: [{ id: 'orbit', label: 'Agent Bridge' }, { id: 'connectors', label: 'Data Sources' }],
    coreSystemsUsed: ['llm', 'vector'],
    badge: 'Intelligence', badgeStyle: { background: 'rgba(167,139,250,0.15)', color: '#c4b5fd', border: '1px solid rgba(167,139,250,0.35)' },
    satellites: [
      { id: 'sense-rag', name: 'RAG Engine', color: '#a78bfa', orbitRadius: 1.5, speed: 2.4, startAngle: 1.0, tilt: 1.0 },
      { id: 'sense-dash', name: 'Dashboard AI', color: '#c4b5fd', orbitRadius: 2.0, speed: 1.5, startAngle: 4.1, tilt: -0.6 },
      { id: 'sense-schema', name: 'Schema Engine', color: '#ddd6fe', orbitRadius: 2.5, speed: 1.1, startAngle: 2.5, tilt: 0.8 },
    ],
  },
  {
    id: 'orbit', name: 'Orbit', route: '/orbit', emoji: '🌐',
    color: '#22d3ee', emissive: '#0891b2', orbitRadius: 24, size: 0.82, speed: 0.18, startAngle: 4.0,
    tagline: 'Multi-Agent Knowledge Graph',
    description: 'Visual multi-agent platform that indexes 11+ data sources into a knowledge graph. Drag-and-drop canvas, real-time indexing, semantic search and autonomous agent runs.',
    features: ['Agent Canvas', 'Knowledge Graph', 'Multi-Agent Runs', 'Vector Indexing', 'Semantic Search', 'Workspace Templates', '11 Connectors', 'Audit Log'],
    techStack: ['FastAPI', 'LangChain', 'Qdrant', 'BullMQ', 'React Flow'],
    dataFlow: 'Sources → Index → Vector DB → Agent → Answer',
    connectedTo: [{ id: 'pulse', label: 'Agent Bridge' }, { id: 'sense', label: 'Data Agent' }, { id: 'connectors', label: '11 Data Sources' }, { id: 'workflows', label: 'Agent Tasks' }],
    coreSystemsUsed: ['llm', 'vector'],
    badge: 'Agents', badgeStyle: { background: 'rgba(34,211,238,0.15)', color: '#67e8f9', border: '1px solid rgba(34,211,238,0.35)' },
    satellites: [
      { id: 'orbit-runner', name: 'Agent Runner', color: '#22d3ee', orbitRadius: 1.7, speed: 2.6, startAngle: 0, tilt: 0.8 },
      { id: 'orbit-indexer', name: 'Vector Indexer', color: '#67e8f9', orbitRadius: 2.3, speed: 1.8, startAngle: 2.2, tilt: -1.0 },
      { id: 'orbit-graph', name: 'Graph Builder', color: '#a5f3fc', orbitRadius: 2.9, speed: 1.2, startAngle: 4.5, tilt: 1.2 },
    ],
  },
  {
    id: 'pulse', name: 'Pulse', route: '/pulse', emoji: '📡',
    color: '#34d399', emissive: '#059669', orbitRadius: 31, size: 0.74, speed: 0.12, startAngle: 1.6,
    tagline: 'Email Intelligence Platform',
    description: 'Monitors client email inboxes (Gmail & Outlook) for escalation signals, sentiment drift and SLA breaches. Extracts signals with LLM, scores project health and generates executive summaries.',
    features: ['Email Ingestion', 'Signal Extraction', 'Sentiment Analysis', 'Health Scoring', 'Custom Dashboards', 'SLA Alerts', 'Executive Summaries', 'Ingest History'],
    techStack: ['BullMQ', 'SQLite (12 tables)', 'Gmail API', 'Outlook Graph API', 'LLM'],
    dataFlow: 'Gmail/Outlook → Ingest → LLM Signals → Health Score → Dashboard',
    connectedTo: [{ id: 'orbit', label: 'Agent Bridge' }, { id: 'connectors', label: 'Gmail & Outlook' }, { id: 'workflows', label: 'Event Triggers' }],
    coreSystemsUsed: ['llm'],
    badge: 'Live', badgeStyle: { background: 'rgba(52,211,153,0.15)', color: '#6ee7b7', border: '1px solid rgba(52,211,153,0.35)' },
    satellites: [
      { id: 'pulse-signal', name: 'Signal Extractor', color: '#34d399', orbitRadius: 1.6, speed: 2.5, startAngle: 1.5, tilt: 0.7 },
      { id: 'pulse-health', name: 'Health Scorer', color: '#6ee7b7', orbitRadius: 2.2, speed: 1.7, startAngle: 3.9, tilt: -0.9 },
      { id: 'pulse-summary', name: 'Summary Gen', color: '#a7f3d0', orbitRadius: 2.8, speed: 1.1, startAngle: 0.8, tilt: 1.1 },
    ],
  },
  {
    id: 'build', name: 'Build', route: '/build', emoji: '🔧',
    color: '#fb923c', emissive: '#ea580c', orbitRadius: 39, size: 0.64, speed: 0.075, startAngle: 5.2,
    tagline: 'No-Code App Builder',
    description: 'Visual drag-and-drop canvas for building custom AI agents and enterprise apps without code. Canvas components map directly to executable workflow nodes.',
    features: ['Visual Canvas', 'Agent Builder', 'App Templates', 'Node-based Editor', 'Version Control', 'App Deployment'],
    techStack: ['React Flow', 'Hono API', 'SQLite', 'LLM'],
    dataFlow: 'Canvas Design → Workflow Nodes → Deploy → Execute',
    connectedTo: [{ id: 'workflows', label: 'Canvas → Workflow' }],
    coreSystemsUsed: ['llm'],
    badge: 'Builder', badgeStyle: { background: 'rgba(251,146,60,0.15)', color: '#fdba74', border: '1px solid rgba(251,146,60,0.35)' },
    satellites: [
      { id: 'build-canvas', name: 'Canvas Builder', color: '#fb923c', orbitRadius: 1.5, speed: 2.2, startAngle: 0.3, tilt: 0.9 },
      { id: 'build-deploy', name: 'App Deployer', color: '#fdba74', orbitRadius: 2.1, speed: 1.4, startAngle: 3.6, tilt: -0.7 },
    ],
  },
  {
    id: 'workflows', name: 'Workflows', route: '/workflows', emoji: '⚙️',
    color: '#f472b6', emissive: '#db2777', orbitRadius: 48, size: 0.58, speed: 0.048, startAngle: 0.7,
    tagline: 'Automation Orchestrator',
    description: 'Visual workflow orchestration engine. Connects all Gruveon apps and 11 external connectors with triggers, conditions, actions and cron scheduling.',
    features: ['Visual Designer', 'Cron Triggers', 'Webhook Triggers', 'Conditions', 'Error Handling', 'Run History', 'Multi-Step Chains', 'BullMQ Workers'],
    techStack: ['BullMQ', 'Hono API', 'All 11 Connectors', 'SQLite', 'LLM Logic Nodes'],
    dataFlow: 'Trigger → Conditions → Actions → Connectors → Output',
    connectedTo: [{ id: 'pulse', label: 'Event Triggers' }, { id: 'orbit', label: 'Agent Tasks' }, { id: 'build', label: 'App Execution' }, { id: 'sense', label: 'AI Queries' }],
    coreSystemsUsed: [],
    badge: 'Automation', badgeStyle: { background: 'rgba(244,114,182,0.15)', color: '#f9a8d4', border: '1px solid rgba(244,114,182,0.35)' },
    satellites: [
      { id: 'wf-cron', name: 'Cron Worker', color: '#f472b6', orbitRadius: 1.4, speed: 2.7, startAngle: 0.9, tilt: 0.6 },
      { id: 'wf-webhook', name: 'Webhook Listener', color: '#f9a8d4', orbitRadius: 2.0, speed: 1.8, startAngle: 2.9, tilt: -1.0 },
      { id: 'wf-bullmq', name: 'BullMQ Worker', color: '#fbcfe8', orbitRadius: 2.6, speed: 1.2, startAngle: 5.1, tilt: 1.3 },
    ],
  },
  {
    id: 'connectors', name: 'Connectors', route: '/connectors', emoji: '🔌',
    color: '#94a3b8', emissive: '#475569', orbitRadius: 58, size: 0.58, speed: 0.028, startAngle: 3.1,
    tagline: 'Integration Hub',
    description: 'Unified integration layer for all external services. OAuth2 flows, encrypted credential storage, and standardised action interfaces used by Pulse, Orbit, Shift and Workflows.',
    features: ['Gmail OAuth2', 'Outlook (Graph API)', 'Salesforce REST', 'Dynamics 365', 'Zoho CRM', 'Slack', 'GitHub', 'Jira', 'Notion', 'Zendesk', 'Google Sheets', 'HTTP Generic'],
    techStack: ['OAuth2', 'AES-256 Encryption', 'SQLite', 'REST APIs'],
    dataFlow: 'OAuth → Encrypted Creds → Connector Actions → Apps',
    connectedTo: [{ id: 'pulse', label: 'Email Ingest' }, { id: 'orbit', label: 'Data Sources' }, { id: 'shift', label: 'CRM Migration' }, { id: 'workflows', label: 'Action Nodes' }],
    coreSystemsUsed: [],
    badge: 'Hub', badgeStyle: { background: 'rgba(148,163,184,0.15)', color: '#cbd5e1', border: '1px solid rgba(148,163,184,0.35)' },
    satellites: [
      { id: 'conn-oauth', name: 'OAuth Manager', color: '#94a3b8', orbitRadius: 1.5, speed: 2.0, startAngle: 1.3, tilt: 0.8 },
      { id: 'conn-vault', name: 'Cred Vault', color: '#cbd5e1', orbitRadius: 2.1, speed: 1.4, startAngle: 4.3, tilt: -0.7 },
    ],
  },
  {
    id: 'physiq',
    name: 'PhysIQ',
    route: '/physiq',
    emoji: '🏭',
    color: '#f97316',
    emissive: '#c2410c',
    orbitRadius: 65,
    size: 0.62,
    speed: 0.019,
    startAngle: 4.85,
    tagline: 'Physical & Predictive Ops',
    description:
      'Operational intelligence for plants, warehouses, buildings, and assets. Health scoring (heuristic + feature aggregate), anomaly detection, Sense-backed telemetry, Orbit workflows on events, industry packs, and Cosmos live industry map with URL deep links (?planet=physiq, ?site=uuid).',
    features: [
      'Sites & asset graph',
      'Anomaly detection & dual health models',
      'Cosmos planets & live state',
      'Orbit embed & automations',
      'Industry packs & deep links',
    ],
    techStack: ['Hono API', 'SQLite', 'Sense schema', 'Events'],
    dataFlow: 'Sense → PhysIQ → Predictions → Cosmos',
    connectedTo: [
      { id: 'sense', label: 'Data backbone' },
      { id: 'orbit', label: 'Agent embed' },
      { id: 'workflows', label: 'Event automations' },
    ],
    coreSystemsUsed: [],
    badge: 'Ops',
    badgeStyle: {
      background: 'rgba(249,115,22,0.15)',
      color: '#fdba74',
      border: '1px solid rgba(249,115,22,0.35)',
    },
    satellites: [
      { id: 'physiq-health', name: 'Health Scorer', color: '#f97316', orbitRadius: 1.35, speed: 2.15, startAngle: 0.5, tilt: 0.65 },
      { id: 'physiq-anom', name: 'Anomaly Engine', color: '#fb923c', orbitRadius: 1.9, speed: 1.55, startAngle: 2.4, tilt: -0.85 },
    ],
  },
];

// ── Orbit ↔ Pulse Agent Bridge ────────────────────────────────────────────────
// Always-on bidirectional connection: Pulse asks Orbit agent, Orbit answers back
const AGENT_BRIDGE_PULSE_COLOR  = '#34d399'; // green  — Pulse → Orbit (ask query)
const AGENT_BRIDGE_ORBIT_COLOR  = '#22d3ee'; // cyan   — Orbit → Pulse (agent answer)
const AGENT_BRIDGE_NODE_COLOR   = '#a78bfa'; // violet — the agent node itself
const AGENT_BRIDGE_PARTICLES    = 7;         // per direction

// Connection beams
interface ConnDef { from: string; to: string; label: string }
const CONN_DEFS: ConnDef[] = [
  { from: 'pulse', to: 'connectors', label: 'Email OAuth' },
  { from: 'pulse', to: 'core-llm', label: 'Signals & Summaries' },
  { from: 'sense', to: 'core-llm', label: 'AI Q&A' },
  { from: 'sense', to: 'core-vector', label: 'RAG Search' },
  { from: 'orbit', to: 'core-llm', label: 'Agent Reasoning' },
  { from: 'orbit', to: 'core-vector', label: 'Vector Indexing' },
  { from: 'orbit', to: 'connectors', label: '11 Data Sources' },
  { from: 'orbit', to: 'sense', label: 'AI Layer' },
  { from: 'build', to: 'core-llm', label: 'Agent Creation' },
  { from: 'build', to: 'workflows', label: 'Canvas → Workflow' },
  { from: 'shift', to: 'connectors', label: 'CRM Migration' },
  { from: 'workflows', to: 'pulse', label: 'Event Triggers' },
  { from: 'workflows', to: 'orbit', label: 'Agent Tasks' },
  { from: 'workflows', to: 'build', label: 'App Execution' },
  { from: 'workflows', to: 'sense', label: 'AI Queries' },
  { from: 'dashboard', to: 'pulse', label: 'Health Metrics' },
  { from: 'dashboard', to: 'orbit', label: 'Agent Status' },
  { from: 'sense', to: 'physiq', label: 'OT / assets' },
  { from: 'physiq', to: 'orbit', label: 'Agent embed' },
  { from: 'physiq', to: 'workflows', label: 'PhysIQ events' },
];

const CORE_SYSTEMS = [
  { id: 'core-llm', name: 'LLM Engine', color: '#fef08a', emissive: '#ca8a04', orbitRadius: 3.2, size: 0.3, speed: 2.0, startAngle: 0 },
  { id: 'core-vector', name: 'Vector DB', color: '#86efac', emissive: '#16a34a', orbitRadius: 4.5, size: 0.25, speed: 1.4, startAngle: 2.1 },
  { id: 'core-knowledge', name: 'Knowledge DB', color: '#93c5fd', emissive: '#2563eb', orbitRadius: 5.6, size: 0.22, speed: 1.0, startAngle: 4.2 },
];

// ── Gruveon Core (Sun) Data ───────────────────────────────────────────────────

interface PlatformFeature { name: string; status: 'done' | 'partial' | 'planned'; detail?: string }
interface PlatformCategory {
  id: string;
  label: string;
  color: string;
  icon: React.ReactNode;
  features: PlatformFeature[];
}

const PLATFORM_CATEGORIES: PlatformCategory[] = [
  {
    id: 'multitenancy', label: 'Multi-Tenancy & Orgs', color: '#818cf8',
    icon: <Users size={11} />,
    features: [
      { name: 'Organisation model (pool pattern)', status: 'done' },
      { name: 'Role-Based Access Control (Admin / Editor / Viewer)', status: 'done' },
      { name: 'Invite system with 48-hour token expiry', status: 'done' },
      { name: 'Per-org feature flags & plan limits', status: 'done' },
      { name: 'Qdrant collections namespaced per org', status: 'done' },
      { name: 'Soft-delete orgs with 30-day hard purge', status: 'done' },
    ],
  },
  {
    id: 'auth', label: 'Authentication & Auth Layer', color: '#f472b6',
    icon: <Lock size={11} />,
    features: [
      { name: 'JWT issuance with org_id + role in payload', status: 'done' },
      { name: 'bcrypt password hashing + reset flows', status: 'done' },
      { name: 'SSO / OIDC (Google · Microsoft · Okta)', status: 'done' },
      { name: 'OAuth2 authorization-code + PKCE', status: 'done' },
      { name: 'RBAC middleware (requirePermission)', status: 'done' },
      { name: 'Session token caching (sessionStorage, 1hr TTL)', status: 'done' },
    ],
  },
  {
    id: 'security', label: 'Security & Compliance', color: '#fb923c',
    icon: <Shield size={11} />,
    features: [
      { name: 'Prompt injection detection & sanitization', status: 'done' },
      { name: 'PII detection, masking & pre-storage redaction', status: 'done' },
      { name: 'Guardrail policies (topic blockers, action approvals)', status: 'done' },
      { name: 'Vault (AES-256 encrypted credential store)', status: 'done' },
      { name: 'Vault key rotation per org', status: 'done' },
      { name: 'Full audit log with GDPR export + erasure', status: 'done' },
      { name: 'Document ACLs enforced at vector search time', status: 'done' },
      { name: 'Data Loss Prevention (DLP) email masking', status: 'done' },
    ],
  },
  {
    id: 'developer', label: 'Developer & External API', color: '#34d399',
    icon: <Key size={11} />,
    features: [
      { name: 'API Key management (scopes, expiry, rate limits)', status: 'done' },
      { name: 'External API routes (/v1/external/*)', status: 'done' },
      { name: 'MCP Server — JSON-RPC 2.0 for external LLMs', status: 'done' },
      { name: 'Agent exposure via API key + scope', status: 'done' },
      { name: 'Rate limiting (500 req/60s per user)', status: 'done' },
      { name: 'Dual versioned routes (/api/* + /v1/*)', status: 'done' },
    ],
  },
  {
    id: 'ai', label: 'AI Engine & Agent Mesh', color: '#fef08a',
    icon: <Brain size={11} />,
    features: [
      { name: 'Model Hub — OpenAI · Anthropic · Gemini · Cohere · Mistral · Ollama', status: 'done' },
      { name: 'Intelligent model routing (speed / quality / cost)', status: 'done' },
      { name: 'Fallback chains + auto-retry on failure', status: 'done' },
      { name: 'Per-token cost tracking & budget alerts', status: 'done' },
      { name: 'Cross-app Agent Mesh (published agents, callable_by)', status: 'done' },
      { name: 'Agent Memory (session / user / agent / org scopes)', status: 'partial', detail: '30%' },
      { name: 'Agent Templates marketplace', status: 'partial', detail: '80%' },
    ],
  },
  {
    id: 'infra', label: 'Platform Infrastructure', color: '#86efac',
    icon: <Server size={11} />,
    features: [
      { name: 'BullMQ job queues (orbit, pulse, workflows)', status: 'done' },
      { name: 'Redis event bus (pub/sub cross-app events)', status: 'done' },
      { name: 'Redis caching layer (60s TTL, event invalidation)', status: 'done' },
      { name: 'Cron scheduler (daily/weekly auto-sync)', status: 'done' },
      { name: 'SQLite (dev) / PostgreSQL-ready schema', status: 'done' },
      { name: 'Qdrant vector DB (cloud + self-hosted)', status: 'done' },
    ],
  },
  {
    id: 'enterprise', label: 'Enterprise Features', color: '#c4b5fd',
    icon: <Layers size={11} />,
    features: [
      { name: 'Enterprise Knowledge Graph (persons · docs · teams)', status: 'partial', detail: '40%' },
      { name: 'Go Links (short URL redirects with click tracking)', status: 'done' },
      { name: 'Analytics & LLM usage cost dashboard', status: 'partial', detail: '75%' },
      { name: 'Webhook subscriptions (inbound triggers)', status: 'done' },
      { name: 'Scaling controls & rate-limit tuning', status: 'done' },
      { name: 'Fabric framework integration', status: 'planned' },
      { name: 'Rulebook DSL engine', status: 'planned' },
    ],
  },
];

// ── Sun Panel ─────────────────────────────────────────────────────────────────

function SunPanel({ onClose }: { onClose: () => void }) {
  const [activeTab, setActiveTab] = useState<string>(PLATFORM_CATEGORIES[0].id);
  const active = PLATFORM_CATEGORIES.find(c => c.id === activeTab)!;

  const doneCount = PLATFORM_CATEGORIES.flatMap(c => c.features).filter(f => f.status === 'done').length;
  const totalCount = PLATFORM_CATEGORIES.flatMap(c => c.features).length;

  return (
    <div style={{
      position: 'absolute', top: '50%', right: 16, transform: 'translateY(-50%)',
      width: 420, maxWidth: 'calc(100vw - 310px)',
      background: 'rgba(5,5,16,0.96)', backdropFilter: 'blur(28px)',
      border: '1px solid rgba(255,183,0,0.25)', borderLeft: '3px solid #FFB830',
      borderRadius: 16, color: '#fff', zIndex: 100,
      boxShadow: '0 0 80px rgba(255,183,0,0.1), 0 24px 80px rgba(0,0,0,0.9)',
      maxHeight: '88vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
    }}>

      {/* Gold accent */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, background: 'linear-gradient(to right, #FFB830aa, transparent)' }} />

      {/* Header */}
      <div style={{ padding: '16px 16px 12px', borderBottom: '1px solid rgba(255,255,255,0.06)', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'radial-gradient(circle, #FFF5C0, #FFB830)', boxShadow: '0 0 16px #FFB83066', flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#FFF5C0', letterSpacing: '-0.01em' }}>Gruveon Core</div>
              <div style={{ fontSize: 10, color: '#FFB830bb', fontWeight: 500 }}>Enterprise AI Platform — The Sun</div>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, width: 26, height: 26, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.4)', flexShrink: 0 }}>
            <X size={12} />
          </button>
        </div>

        {/* Stats row */}
        <div style={{ display: 'flex', gap: 5 }}>
          {[
            { label: 'Built', value: `${doneCount}/${totalCount}`, color: '#34d399' },
            { label: 'Categories', value: `${PLATFORM_CATEGORIES.length}`, color: '#FFB830' },
            { label: 'APIs', value: '80+', color: '#818cf8' },
            { label: 'Apps', value: '8', color: '#22d3ee' },
          ].map(s => (
            <div key={s.label} style={{ flex: 1, padding: '5px 6px', background: `${s.color}0e`, borderRadius: 7, border: `1px solid ${s.color}20`, textAlign: 'center' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 8, color: 'rgba(255,255,255,0.3)', marginTop: 1 }}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Body: sidebar tabs + feature list side by side */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>

        {/* Left — category list */}
        <div style={{ width: 130, flexShrink: 0, borderRight: '1px solid rgba(255,255,255,0.06)', padding: '8px 6px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {PLATFORM_CATEGORIES.map(cat => (
            <button
              key={cat.id}
              onClick={() => setActiveTab(cat.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '7px 8px', borderRadius: 8, border: 'none',
                background: activeTab === cat.id ? `${cat.color}18` : 'transparent',
                color: activeTab === cat.id ? cat.color : 'rgba(255,255,255,0.38)',
                fontSize: 10, fontWeight: activeTab === cat.id ? 600 : 400,
                cursor: 'pointer', textAlign: 'left', width: '100%',
                transition: 'all 0.15s', lineHeight: 1.35,
                borderLeft: activeTab === cat.id ? `2px solid ${cat.color}` : '2px solid transparent',
              }}
            >
              <span style={{ flexShrink: 0 }}>{cat.icon}</span>
              <span>{cat.label}</span>
            </button>
          ))}

          {/* Legend at bottom of sidebar */}
          <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.05)', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {[
              { icon: <CheckCircle2 size={9} />, label: 'Done', color: '#34d399' },
              { icon: <Clock size={9} />, label: 'Partial', color: '#FFB830' },
              { icon: <div style={{ width: 9, height: 9, borderRadius: '50%', border: '1.5px solid rgba(255,255,255,0.25)' }} />, label: 'Planned', color: 'rgba(255,255,255,0.3)' },
            ].map(l => (
              <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 5, color: l.color, fontSize: 9 }}>
                {l.icon}{l.label}
              </div>
            ))}
          </div>
        </div>

        {/* Right — feature list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '10px 12px' }}>
          <div style={{ fontSize: 8.5, color: active.color, textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 600, marginBottom: 8, opacity: 0.7 }}>
            {active.label} · {active.features.length} features
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {active.features.map(f => (
              <div key={f.name} style={{
                display: 'flex', alignItems: 'flex-start', gap: 8, padding: '7px 9px', borderRadius: 8,
                background: f.status === 'done' ? `${active.color}08` : f.status === 'partial' ? 'rgba(255,183,0,0.05)' : 'rgba(255,255,255,0.02)',
                border: `1px solid ${f.status === 'done' ? active.color + '18' : f.status === 'partial' ? 'rgba(255,183,0,0.15)' : 'rgba(255,255,255,0.05)'}`,
              }}>
                <div style={{ flexShrink: 0, marginTop: 1 }}>
                  {f.status === 'done' && <CheckCircle2 size={12} color={active.color} />}
                  {f.status === 'partial' && <Clock size={12} color="#FFB830" />}
                  {f.status === 'planned' && <div style={{ width: 12, height: 12, borderRadius: '50%', border: '1.5px solid rgba(255,255,255,0.2)', marginTop: 1 }} />}
                </div>
                <span style={{ fontSize: 11, color: f.status === 'done' ? 'rgba(255,255,255,0.85)' : f.status === 'partial' ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.28)', flex: 1, lineHeight: 1.45 }}>{f.name}</span>
                {f.detail && (
                  <span style={{ fontSize: 8.5, color: '#FFB830', background: 'rgba(255,183,0,0.12)', border: '1px solid rgba(255,183,0,0.25)', borderRadius: 20, padding: '1px 5px', flexShrink: 0, marginTop: 1 }}>{f.detail}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Planet Icons (custom SVG logos per planet) ────────────────────────────────

function PlanetIcon({ id, size = 32 }: { id: string; size?: number }) {
  if (id === 'dashboard') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="32" height="32" rx="8" fill="url(#dashGrad)" />
        <defs>
          <linearGradient id="dashGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop stopColor="#4338ca" />
            <stop offset="1" stopColor="#818cf8" />
          </linearGradient>
        </defs>
        {/* Grid lines */}
        <line x1="6" y1="22" x2="26" y2="22" stroke="rgba(255,255,255,0.2)" strokeWidth="0.5" />
        <line x1="6" y1="17" x2="26" y2="17" stroke="rgba(255,255,255,0.1)" strokeWidth="0.5" />
        <line x1="6" y1="12" x2="26" y2="12" stroke="rgba(255,255,255,0.1)" strokeWidth="0.5" />
        {/* Bar chart */}
        <rect x="7" y="16" width="3.5" height="6" rx="1" fill="rgba(255,255,255,0.5)" />
        <rect x="12" y="13" width="3.5" height="9" rx="1" fill="rgba(255,255,255,0.75)" />
        <rect x="17" y="10" width="3.5" height="12" rx="1" fill="#fff" />
        <rect x="22" y="14" width="3.5" height="8" rx="1" fill="rgba(255,255,255,0.65)" />
        {/* Trend line */}
        <polyline points="8.75,18 13.75,15 18.75,11 23.75,15" stroke="#c7d2fe" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="8.75" cy="18" r="1.2" fill="#c7d2fe" />
        <circle cx="13.75" cy="15" r="1.2" fill="#c7d2fe" />
        <circle cx="18.75" cy="11" r="1.2" fill="#c7d2fe" />
        <circle cx="23.75" cy="15" r="1.2" fill="#c7d2fe" />
      </svg>
    );
  }
  if (id === 'shift') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="32" height="32" rx="8" fill="url(#shiftGrad)" />
        <defs>
          <linearGradient id="shiftGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop stopColor="#b45309" />
            <stop offset="1" stopColor="#fbbf24" />
          </linearGradient>
        </defs>
        <path d="M16 6 L22 14 H18 V18 H22 L16 26 L10 18 H14 V14 H10 Z" fill="white" opacity="0.9" />
      </svg>
    );
  }
  if (id === 'orbit') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="32" height="32" rx="8" fill="url(#orbitGrad)" />
        <defs>
          <linearGradient id="orbitGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0891b2" />
            <stop offset="1" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="3.5" fill="white" opacity="0.9" />
        <ellipse cx="16" cy="16" rx="11" ry="5" stroke="rgba(255,255,255,0.7)" strokeWidth="1.5" fill="none" />
        <ellipse cx="16" cy="16" rx="11" ry="5" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" fill="none" transform="rotate(60 16 16)" />
        <ellipse cx="16" cy="16" rx="11" ry="5" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" fill="none" transform="rotate(120 16 16)" />
      </svg>
    );
  }
  if (id === 'pulse') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="32" height="32" rx="8" fill="url(#pulseGrad)" />
        <defs>
          <linearGradient id="pulseGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop stopColor="#be185d" />
            <stop offset="1" stopColor="#f472b6" />
          </linearGradient>
        </defs>
        <polyline points="4,16 8,16 11,9 14,23 17,13 20,19 23,16 28,16" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    );
  }
  // Default: coloured emoji fallback rendered via text
  const emojiMap: Record<string, string> = {
    sense: '✨',
    build: '🔧',
    workflows: '⚙️',
    connectors: '🔌',
    physiq: '🏭',
    llm: '🤖',
    vector: '💾',
    analytics: '📈',
    knowledge: '📚',
  };
  return <span style={{ fontSize: size * 0.9, lineHeight: 1 }}>{emojiMap[id] ?? '🌐'}</span>;
}

// ── Info Panel ────────────────────────────────────────────────────────────────

function CoreChip({ id }: { id: string }) {
  const map: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
    llm: { label: 'LLM Engine', color: '#fef08a', icon: <Brain size={9} /> },
    vector: { label: 'Vector DB', color: '#86efac', icon: <Database size={9} /> },
    knowledge: { label: 'Knowledge DB', color: '#93c5fd', icon: <Database size={9} /> },
  };
  const m = map[id];
  if (!m) return null;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, padding: '2px 7px', borderRadius: 20, background: `${m.color}18`, color: m.color, border: `1px solid ${m.color}40`, fontWeight: 500 }}>
      {m.icon}{m.label}
    </span>
  );
}

// ── Deploy Satellite Modal ─────────────────────────────────────────────────────

function DeployModal({ onClose, onLaunched }: { onClose: () => void; onLaunched: (projectId: string) => void }) {
  const [projects, setProjects] = useState<{ id: string; name: string; agentId: string; sourceApp: 'pulse' | 'sense' }[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [deploying, setDeploying] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch('/v1/pulse/projects').catch(() => ({ projects: [] })),
      apiFetch('/v1/sense/projects').catch(() => ({ projects: [] })),
    ]).then(([pd, sd]) => {
      const items: { id: string; name: string; agentId: string; sourceApp: 'pulse' | 'sense' }[] = [];
      // Pulse projects with deactivated agents
      for (const p of (pd.projects ?? [])) {
        if (p.config?.orbit_agent_id && p.config?.ask_button_enabled === false) {
          items.push({ id: p.id, name: p.name, agentId: p.config.orbit_agent_id, sourceApp: 'pulse' });
        }
      }
      // Sense projects with deactivated agents
      for (const p of (sd.projects ?? [])) {
        const cfg = typeof p.config === 'string' ? (() => { try { return JSON.parse(p.config); } catch { return {}; } })() : (p.config || {});
        if (cfg.orbit_agent_id && cfg.ask_button_enabled === false) {
          items.push({ id: p.id, name: p.name, agentId: cfg.orbit_agent_id, sourceApp: 'sense' });
        }
      }
      setProjects(items);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const handleDeploy = async () => {
    if (!selected || deploying) return;
    setDeploying(true);
    const proj = projects.find(p => p.id === selected);
    if (!proj) return;
    const settingsPath = proj.sourceApp === 'sense'
      ? `/v1/sense/projects/${selected}/agent-settings`
      : `/v1/pulse/projects/${selected}/agent-settings`;
    try {
      await apiFetchPatch(settingsPath, { ask_button_enabled: true });
      onLaunched(selected);
    } catch { setDeploying(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: 'rgba(4,4,18,0.98)', backdropFilter: 'blur(32px)', border: '1px solid rgba(34,211,238,0.28)', borderLeft: '3px solid #22d3ee', borderRadius: 16, padding: '22px 24px', width: 400, color: '#fff', boxShadow: '0 0 80px rgba(34,211,238,0.12), 0 24px 80px rgba(0,0,0,0.9)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ fontSize: 22 }}>🚀</div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#67e8f9' }}>Deploy Satellite</div>
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.38)', marginTop: 1 }}>Launch from Orbit planet</div>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 7, width: 26, height: 26, color: 'rgba(255,255,255,0.4)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <X size={12} />
          </button>
        </div>

        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', marginBottom: 14, lineHeight: 1.5 }}>
          Select a project with a configured Orbit agent to deploy as a satellite on the bridge arc.
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '20px', fontSize: 12, color: 'rgba(255,255,255,0.35)' }}>Loading projects…</div>
        ) : projects.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '20px 0', fontSize: 12, color: 'rgba(255,255,255,0.35)' }}>
            No inactive satellites found.<br/>
            <span style={{ fontSize: 10, opacity: 0.6 }}>Configure an Orbit agent in Pulse or Sense project settings first.</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16, maxHeight: 220, overflowY: 'auto' }}>
            {projects.map((p: any) => (
              <div
                key={p.id}
                onClick={() => setSelected(p.id)}
                style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${selected === p.id ? 'rgba(34,211,238,0.5)' : 'rgba(255,255,255,0.08)'}`, background: selected === p.id ? 'rgba(34,211,238,0.08)' : 'rgba(255,255,255,0.03)', cursor: 'pointer', transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: 10 }}
              >
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: selected === p.id ? '#22d3ee' : 'rgba(255,255,255,0.2)', flexShrink: 0, transition: 'background 0.15s' }} />
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: selected === p.id ? '#67e8f9' : '#fff' }}>{p.name}</span>
                    <span style={{ fontSize: 8, fontWeight: 700, padding: '1px 5px', borderRadius: 4, textTransform: 'uppercase', background: p.sourceApp === 'sense' ? 'rgba(167,139,250,0.2)' : 'rgba(52,211,153,0.2)', color: p.sourceApp === 'sense' ? '#c4b5fd' : '#6ee7b7', border: `1px solid ${p.sourceApp === 'sense' ? 'rgba(167,139,250,0.3)' : 'rgba(52,211,153,0.3)'}` }}>{p.sourceApp}</span>
                  </div>
                  <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', marginTop: 1 }}>Agent: {p.agentId?.slice(0, 8)}…</div>
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          onClick={handleDeploy}
          disabled={!selected || deploying || loading}
          style={{ width: '100%', padding: '10px', background: selected && !deploying ? 'linear-gradient(135deg, rgba(34,211,238,0.22), rgba(34,211,238,0.10))' : 'rgba(255,255,255,0.04)', border: `1px solid ${selected && !deploying ? 'rgba(34,211,238,0.45)' : 'rgba(255,255,255,0.1)'}`, borderRadius: 10, color: selected && !deploying ? '#67e8f9' : 'rgba(255,255,255,0.25)', fontSize: 13, fontWeight: 700, cursor: selected && !deploying ? 'pointer' : 'default', transition: 'all 0.2s', letterSpacing: '0.02em' }}
        >
          {deploying ? '🚀 Launching…' : '🚀 Launch Satellite'}
        </button>
      </div>
    </div>
  );
}

function InfoPanel({
  planet,
  onClose,
  liveStats,
  onDeploy,
  extra,
}: {
  planet: PlanetData;
  onClose: () => void;
  liveStats?: PlanetStats;
  onDeploy?: () => void;
  extra?: ReactNode;
}) {
  const connectedPlanets = planet.connectedTo.map(c => {
    const p = PLANETS.find(x => x.id === c.id);
    return p ? { ...c, color: p.color, emoji: p.emoji } : null;
  }).filter(Boolean) as { id: string; label: string; color: string; emoji: string }[];

  return (
    <div style={{ position: 'absolute', top: '50%', right: 20, transform: 'translateY(-50%)', width: 320, background: 'rgba(5,5,16,0.94)', backdropFilter: 'blur(24px)', border: `1px solid ${planet.color}35`, borderLeft: `3px solid ${planet.color}`, borderRadius: 18, padding: '20px', color: '#fff', zIndex: 100, boxShadow: `0 0 60px ${planet.color}18, 0 24px 80px rgba(0,0,0,0.85)`, overflow: 'hidden', maxHeight: '90vh', overflowY: 'auto' }}>

      {/* Top accent */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, background: `linear-gradient(to right, ${planet.color}60, transparent)` }} />

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <PlanetIcon id={planet.id} size={36} />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
              <span style={{ fontSize: 18, fontWeight: 700, color: '#fff', letterSpacing: '-0.01em' }}>{planet.name}</span>
              <span style={{ ...planet.badgeStyle, fontSize: 9, padding: '1px 6px', borderRadius: 20, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{planet.badge}</span>
            </div>
            <div style={{ fontSize: 11, color: planet.color, fontWeight: 500, opacity: 0.85 }}>{planet.tagline}</div>
          </div>
        </div>
        <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, width: 26, height: 26, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.4)', flexShrink: 0 }}>
          <X size={12} />
        </button>
      </div>

      {/* Live stats */}
      {liveStats && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
          <div style={{ flex: 1, padding: '7px 10px', background: `${planet.color}12`, borderRadius: 8, border: `1px solid ${planet.color}25`, textAlign: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: planet.color, lineHeight: 1 }}>{liveStats.primary.split(' ')[0]}</div>
            <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.35)', marginTop: 2, letterSpacing: '0.04em' }}>{liveStats.primary.split(' ').slice(1).join(' ')}</div>
          </div>
          {liveStats.secondary && (
            <div style={{ flex: 1, padding: '7px 10px', background: 'rgba(255,255,255,0.04)', borderRadius: 8, border: '1px solid rgba(255,255,255,0.08)', textAlign: 'center' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.7)', lineHeight: 1 }}>{liveStats.secondary.split(' ')[0]}</div>
              <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', marginTop: 2, letterSpacing: '0.04em' }}>{liveStats.secondary.split(' ').slice(1).join(' ')}</div>
            </div>
          )}
        </div>
      )}

      {/* Description */}
      <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', lineHeight: 1.65, marginBottom: 14, borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 12 }}>
        {planet.description}
      </p>

      {/* Data flow */}
      <div style={{ marginBottom: 14, padding: '8px 10px', background: `${planet.color}0e`, borderRadius: 8, border: `1px solid ${planet.color}20` }}>
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 4 }}>DATA FLOW</div>
        <div style={{ fontSize: 11, color: planet.color, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4 }}>
          <Zap size={10} style={{ flexShrink: 0 }} />
          {planet.dataFlow}
        </div>
      </div>

      {/* Satellites / Agents */}
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>AGENTS / SERVICES ({planet.satellites.length})</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {planet.satellites.map(s => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <div style={{ width: 5, height: 5, borderRadius: '50%', background: s.color, boxShadow: `0 0 5px ${s.color}`, flexShrink: 0 }} />
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)' }}>{s.name}</span>
              <div style={{ marginLeft: 'auto', width: 4, height: 4, borderRadius: '50%', background: `${s.color}60`, border: `1px solid ${s.color}80` }} />
            </div>
          ))}
        </div>
      </div>

      {/* Core systems */}
      {planet.coreSystemsUsed.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>CORE SYSTEMS USED</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {planet.coreSystemsUsed.map(s => <CoreChip key={s} id={s} />)}
          </div>
        </div>
      )}

      {/* Connected apps */}
      {connectedPlanets.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>CONNECTED TO</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {connectedPlanets.map(cp => (
              <div key={cp.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: cp.color, boxShadow: `0 0 4px ${cp.color}`, flexShrink: 0 }} />
                <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)' }}>{cp.emoji} {PLANETS.find(p => p.id === cp.id)?.name}</span>
                <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', marginLeft: 'auto' }}>→ {cp.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Capabilities */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>CAPABILITIES ({planet.features.length})</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {planet.features.map(f => (
            <span key={f} style={{ ...planet.badgeStyle, fontSize: 10, padding: '2px 7px', borderRadius: 6, fontWeight: 500 }}>{f}</span>
          ))}
        </div>
      </div>

      {/* Tech stack */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>TECH STACK</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
          {planet.techStack.map(t => (
            <span key={t} style={{ fontSize: 9.5, padding: '2px 6px', borderRadius: 4, background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.4)', border: '1px solid rgba(255,255,255,0.08)' }}>{t}</span>
          ))}
        </div>
      </div>

      {extra && (
        <div style={{ marginBottom: 14, paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.06)' }}>{extra}</div>
      )}

      {/* Open button */}
      <Link href={planet.route} style={{ textDecoration: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, background: `linear-gradient(135deg, ${planet.color}22, ${planet.color}0e)`, border: `1px solid ${planet.color}45`, borderRadius: 10, padding: '9px 16px', fontSize: 12.5, fontWeight: 600, color: planet.color, cursor: 'pointer', letterSpacing: '0.02em' }}>
          <ExternalLink size={12} /> Open {planet.name}
        </div>
      </Link>

      {/* Deploy satellite — Orbit only */}
      {planet.id === 'orbit' && onDeploy && (
        <div style={{ marginTop: 10 }}>
          <button
            onClick={onDeploy}
            style={{ width: '100%', padding: '9px 16px', background: 'linear-gradient(135deg, rgba(34,211,238,0.14), rgba(34,211,238,0.06))', border: '1px solid rgba(34,211,238,0.38)', borderRadius: 10, color: '#67e8f9', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, letterSpacing: '0.02em', transition: 'all 0.2s' }}
          >
            🚀 Deploy Satellite
          </button>
        </div>
      )}
    </div>
  );
}

// ── Satellite SVG Icon ────────────────────────────────────────────────────────

function SatelliteIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
      {/* Left solar panel */}
      <rect x="3" y="22" width="13" height="9" rx="1.5" fill="#1e1b4b" stroke="#a78bfa" strokeWidth="0.9"/>
      <line x1="7" y1="22" x2="7" y2="31" stroke="#a78bfa" strokeWidth="0.45" opacity="0.55"/>
      <line x1="11" y1="22" x2="11" y2="31" stroke="#a78bfa" strokeWidth="0.45" opacity="0.55"/>
      <line x1="3" y1="25" x2="16" y2="25" stroke="#a78bfa" strokeWidth="0.45" opacity="0.55"/>
      <line x1="3" y1="28" x2="16" y2="28" stroke="#a78bfa" strokeWidth="0.45" opacity="0.55"/>
      {/* Left connector arm */}
      <rect x="16" y="24.8" width="3" height="3.5" rx="0.6" fill="#c4b5fd"/>
      {/* Right solar panel */}
      <rect x="32" y="22" width="13" height="9" rx="1.5" fill="#1e1b4b" stroke="#a78bfa" strokeWidth="0.9"/>
      <line x1="36" y1="22" x2="36" y2="31" stroke="#a78bfa" strokeWidth="0.45" opacity="0.55"/>
      <line x1="40" y1="22" x2="40" y2="31" stroke="#a78bfa" strokeWidth="0.45" opacity="0.55"/>
      <line x1="32" y1="25" x2="45" y2="25" stroke="#a78bfa" strokeWidth="0.45" opacity="0.55"/>
      <line x1="32" y1="28" x2="45" y2="28" stroke="#a78bfa" strokeWidth="0.45" opacity="0.55"/>
      {/* Right connector arm */}
      <rect x="29" y="24.8" width="3" height="3.5" rx="0.6" fill="#c4b5fd"/>
      {/* Main body */}
      <rect x="18" y="17" width="12" height="18" rx="2.5" fill="#3b0764" stroke="#c4b5fd" strokeWidth="1"/>
      {/* Body stripe top */}
      <rect x="20" y="19.5" width="8" height="1.8" rx="0.7" fill="#7c3aed" opacity="0.75"/>
      {/* Body stripe bottom */}
      <rect x="20" y="30.2" width="8" height="1.8" rx="0.7" fill="#7c3aed" opacity="0.75"/>
      {/* Center sensor window */}
      <rect x="21" y="24" width="6" height="4.5" rx="1" fill="#1e1b4b" stroke="#7c3aed" strokeWidth="0.5"/>
      <rect x="22.5" y="25" width="3" height="2.5" rx="0.6" fill="#a78bfa" opacity="0.65"/>
      {/* Antenna mast */}
      <line x1="24" y1="17" x2="24" y2="10.5" stroke="#c4b5fd" strokeWidth="1.2" strokeLinecap="round"/>
      {/* Parabolic dish */}
      <path d="M18.5 12 Q24 7.5 29.5 12" fill="none" stroke="#c4b5fd" strokeWidth="1.5" strokeLinecap="round"/>
      {/* Dish centre brace */}
      <line x1="24" y1="9.5" x2="24" y2="12" stroke="#a78bfa" strokeWidth="0.8"/>
      {/* Dish rim dots */}
      <circle cx="18.5" cy="12" r="0.9" fill="#a78bfa"/>
      <circle cx="29.5" cy="12" r="0.9" fill="#a78bfa"/>
      {/* Beacon */}
      <circle cx="24" cy="6.5" r="2.8" fill="#ff6b6b" opacity="0.92"/>
      <circle cx="24" cy="6.5" r="1.3" fill="#fca5a5"/>
      {/* Specular highlight on beacon */}
      <circle cx="23.2" cy="5.8" r="0.5" fill="white" opacity="0.6"/>
    </svg>
  );
}

// ── Agent Bridge Panel ────────────────────────────────────────────────────────

function AgentBridgePanel({ agent, onClose, onDeactivate }: { agent: ConnectedAgent | null; onClose: () => void; onDeactivate: (agent: ConnectedAgent) => void }) {
  const bridgeColor = '#a78bfa';
  const orbitPlanet = PLANETS.find(p => p.id === 'orbit')!;
  const sourcePlanet = PLANETS.find(p => p.id === (agent?.sourceApp ?? 'pulse'))!;
  const agentName = agent?.name ?? 'Orbit Agent';
  const projectName = agent?.projectName ?? 'Project';
  const sourceLabel = agent?.sourceApp === 'sense' ? 'Sense' : 'Pulse';
  const [confirmingDeactivate, setConfirmingDeactivate] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  return (
    <div style={{ position: 'absolute', top: '50%', right: 20, transform: 'translateY(-50%)', width: 320, background: 'rgba(5,5,16,0.94)', backdropFilter: 'blur(24px)', border: `1px solid ${bridgeColor}35`, borderLeft: `3px solid ${bridgeColor}`, borderRadius: 18, padding: '20px', color: '#fff', zIndex: 100, boxShadow: `0 0 60px ${bridgeColor}18, 0 24px 80px rgba(0,0,0,0.85)`, maxHeight: '90vh', overflowY: 'auto' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, background: `linear-gradient(to right, ${bridgeColor}60, transparent)` }} />
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #4c1d95, #7c3aed)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 16px ${bridgeColor}40`, flexShrink: 0 }}>
            <SatelliteIcon size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>{agentName}</span>
              <span style={{ fontSize: 9, padding: '1px 6px', borderRadius: 20, fontWeight: 600, background: 'rgba(52,211,153,0.2)', color: '#6ee7b7', border: '1px solid rgba(52,211,153,0.35)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>Active</span>
            </div>
            <div style={{ fontSize: 10, color: bridgeColor, fontWeight: 500, opacity: 0.85 }}>Orbit Agent · {projectName}</div>
          </div>
        </div>
        <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, width: 26, height: 26, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.4)', flexShrink: 0 }}>
          <X size={12} />
        </button>
      </div>
      {/* Signal streams */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        <div style={{ flex: 1, padding: '7px 10px', background: 'rgba(52,211,153,0.08)', borderRadius: 8, border: '1px solid rgba(52,211,153,0.25)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}><span>↑</span> Outgoing</div>
          <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.35)', marginTop: 2 }}>{projectName} → Agent</div>
        </div>
        <div style={{ flex: 1, padding: '7px 10px', background: 'rgba(34,211,238,0.08)', borderRadius: 8, border: '1px solid rgba(34,211,238,0.25)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#22d3ee', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}><span>↓</span> Incoming</div>
          <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.35)', marginTop: 2 }}>Agent → {projectName}</div>
        </div>
      </div>
      {/* Agent info */}
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 12, marginBottom: 14 }}>
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 8 }}>AGENT DETAILS</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>Agent name</span>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#c4b5fd' }}>{agentName}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>Pulse project</span>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#6ee7b7' }}>{projectName}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>Status</span>
            <span style={{ fontSize: 10, padding: '1px 8px', borderRadius: 20, background: 'rgba(52,211,153,0.15)', color: '#6ee7b7', border: '1px solid rgba(52,211,153,0.3)' }}>● Live</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>Agent ID</span>
            <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.25)', fontFamily: 'monospace' }}>{agent?.agentId?.slice(0, 14) ?? '—'}…</span>
          </div>
        </div>
      </div>
      {/* Data flow */}
      <div style={{ marginBottom: 14, padding: '8px 10px', background: `${bridgeColor}0e`, borderRadius: 8, border: `1px solid ${bridgeColor}20` }}>
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 4 }}>DATA FLOW</div>
        <div style={{ fontSize: 11, color: bridgeColor, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4 }}>
          <Zap size={10} style={{ flexShrink: 0 }} />
          {projectName} emails → Vector Index → {agentName} → LLM → Answer
        </div>
      </div>
      {/* Connected apps */}
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>CONNECTED APPS</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', background: `${orbitPlanet.color}10`, borderRadius: 8, border: `1px solid ${orbitPlanet.color}25` }}>
            <PlanetIcon id="orbit" size={22} />
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: orbitPlanet.color }}>Orbit — {agentName}</div>
              <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)' }}>Hosts agent · vector search · LLM answers</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', background: `${sourcePlanet.color}10`, borderRadius: 8, border: `1px solid ${sourcePlanet.color}25` }}>
            <PlanetIcon id={agent?.sourceApp ?? 'pulse'} size={22} />
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: sourcePlanet.color }}>{sourceLabel} — {projectName}</div>
              <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)' }}>{agent?.sourceApp === 'sense' ? 'Sends data queries · receives analytics' : 'Sends email queries · receives insights'}</div>
            </div>
          </div>
        </div>
      </div>
      {/* Capabilities */}
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>CAPABILITIES</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {['Email vector indexing', 'Semantic search', 'LLM streaming answers', 'Embeddable widget', 'API key auth', 'Re-index on demand'].map(f => (
            <span key={f} style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, background: `${bridgeColor}12`, color: '#c4b5fd', border: `1px solid ${bridgeColor}30` }}>{f}</span>
          ))}
        </div>
      </div>
      {/* Footer links */}
      <div style={{ paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.06)', display: 'flex', gap: 6 }}>
        <a
          href={agent?.route ? `${agent.route}?chat=open` : (agent?.sourceApp === 'sense' ? '/sense' : '/pulse')}
          style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '7px 12px', background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.25)', borderRadius: 8, color: '#34d399', fontSize: 11, fontWeight: 600, textDecoration: 'none' }}
          title={`Open ${agent?.projectName ?? 'Project'} with AI Chat`}
        >Open {agent?.sourceApp === 'sense' ? 'Sense' : 'Pulse'} →</a>
        <a
          href={`/orbit?tab=agents${agent?.agentId ? `&highlight=${agent.agentId}` : ''}`}
          style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '7px 12px', background: 'rgba(34,211,238,0.1)', border: '1px solid rgba(34,211,238,0.25)', borderRadius: 8, color: '#22d3ee', fontSize: 11, fontWeight: 600, textDecoration: 'none' }}
          title="Open Orbit — Agents tab"
        >Open Orbit →</a>
      </div>

      {/* Deactivate section */}
      <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        {!confirmingDeactivate ? (
          <button
            onClick={() => setConfirmingDeactivate(true)}
            style={{ width: '100%', padding: '7px 12px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8, color: '#f87171', fontSize: 11, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, transition: 'all 0.2s' }}
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(239,68,68,0.16)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(239,68,68,0.45)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(239,68,68,0.08)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(239,68,68,0.25)'; }}
          >
            <span style={{ fontSize: 13 }}>🛑</span> Deactivate Satellite
          </button>
        ) : (
          <div style={{ padding: '10px', background: 'rgba(239,68,68,0.10)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 10 }}>
            <p style={{ fontSize: 11, color: '#fca5a5', marginBottom: 8, textAlign: 'center', lineHeight: 1.4 }}>
              Deactivate <strong>{agentName}</strong>?<br />
              <span style={{ opacity: 0.7, fontSize: 10 }}>The satellite will self-destruct in orbit.</span>
            </p>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                onClick={() => setConfirmingDeactivate(false)}
                style={{ flex: 1, padding: '6px', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 7, color: 'rgba(255,255,255,0.5)', fontSize: 11, cursor: 'pointer', fontWeight: 500 }}
              >Cancel</button>
              <button
                disabled={deactivating}
                onClick={async () => {
                  if (!agent) return;
                  setDeactivating(true);
                  try {
                    const token = getAuthToken();
                    const settingsPath = agent.sourceApp === 'sense'
                      ? `/api-backend/v1/sense/projects/${agent.projectId}/agent-settings`
                      : `/api-backend/v1/pulse/projects/${agent.projectId}/agent-settings`;
                    await fetch(settingsPath, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                      body: JSON.stringify({ ask_button_enabled: false }),
                    });
                  } catch { /* non-fatal — animation still runs */ }
                  onDeactivate(agent);
                }}
                style={{ flex: 1, padding: '6px', background: deactivating ? 'rgba(239,68,68,0.2)' : 'rgba(239,68,68,0.75)', border: '1px solid rgba(239,68,68,0.6)', borderRadius: 7, color: '#fff', fontSize: 11, cursor: deactivating ? 'default' : 'pointer', fontWeight: 700, transition: 'all 0.2s' }}
              >{deactivating ? '💥 Destroying…' : '💥 Confirm'}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Live Stats ────────────────────────────────────────────────────────────────

interface PlanetStats {
  primary: string;   // e.g. "3 projects"
  secondary?: string; // e.g. "142 signals"
}

function getAuthToken(): string | null {
  try {
    const raw = sessionStorage.getItem('gruveon_api_token');
    if (!raw) return null;
    const { token, expiresAt } = JSON.parse(raw);
    if (Date.now() > expiresAt) return null;
    return token ?? null;
  } catch { return null; }
}

async function apiFetch(path: string) {
  const token = getAuthToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`/api-backend${path}`, { headers });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}
async function apiFetchPatch(path: string, body: unknown) {
  const token = getAuthToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`/api-backend${path}`, { method: 'PATCH', headers, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

type PhysiqCosmosPlanetRow = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  sites_count: number;
  open_anomalies: number;
  avg_health: number | null;
};

type PhysiqSiteRow = {
  id: string;
  name: string;
  open_anomalies: number;
  health_score: number | null;
};

async function mergeCosmosSiteState(site: PhysiqSiteRow): Promise<PhysiqSiteRow> {
  try {
    const st = await apiFetch(`/v1/physiq/cosmos/sites/${encodeURIComponent(site.id)}/state`);
    const assets = (st.assets ?? []) as Array<{ health_score: number | null }>;
    const hs = assets.map((a) => a.health_score).filter((x): x is number => x != null);
    const avgHealth = hs.length > 0 ? hs.reduce((a, b) => a + b, 0) / hs.length : null;
    const open = (st.anomalies ?? []).filter((x: { status?: string }) => x.status === 'open').length;
    return {
      ...site,
      health_score: avgHealth ?? site.health_score,
      open_anomalies: open,
    };
  } catch {
    return site;
  }
}

/** Live industry “planets” + drill-down sites — uses GET /v1/physiq/cosmos/* + state polling */
function PhysiqIndustryGameSection({
  accentColor,
  highlightSiteId,
}: {
  accentColor: string;
  highlightSiteId?: string | null;
}) {
  const [planets, setPlanets] = useState<PhysiqCosmosPlanetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sitesByPlanet, setSitesByPlanet] = useState<Record<string, PhysiqSiteRow[]>>({});
  const [loadingSites, setLoadingSites] = useState<string | null>(null);
  const [lastLiveAt, setLastLiveAt] = useState<string | null>(null);
  const sitesRef = useRef<Record<string, PhysiqSiteRow[]>>({});
  const highlightAppliedRef = useRef(false);

  sitesRef.current = sitesByPlanet;

  const refreshSitesForPlanet = async (planetId: string) => {
    const sites = sitesRef.current[planetId];
    if (!sites?.length) return;
    const merged = await Promise.all(sites.slice(0, 12).map((s) => mergeCosmosSiteState(s)));
    setSitesByPlanet((prev) => ({ ...prev, [planetId]: merged }));
    setLastLiveAt(new Date().toISOString());
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const d = await apiFetch('/v1/physiq/cosmos/planets');
        if (!cancelled) setPlanets(d.planets ?? []);
      } catch {
        if (!cancelled) setPlanets([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const id = window.setInterval(() => {
      void refreshSitesForPlanet(expanded);
    }, 15_000);
    return () => window.clearInterval(id);
  }, [expanded]);

  useEffect(() => {
    if (!highlightSiteId || loading || planets.length === 0 || highlightAppliedRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const listRes = await apiFetch('/v1/physiq/sites');
        const allSites = (listRes.sites ?? []) as Array<{ id: string; project_id?: string }>;
        const row = allSites.find((s) => s.id === highlightSiteId);
        if (!row?.project_id || cancelled) {
          highlightAppliedRef.current = true;
          return;
        }
        const packRes = await apiFetch(`/v1/physiq/projects/${row.project_id}/industry-pack`);
        const packId = (packRes.pack as { pack_id?: string } | undefined)?.pack_id;
        if (!packId || !planets.some((p) => p.id === packId) || cancelled) {
          highlightAppliedRef.current = true;
          return;
        }
        setExpanded(packId);
        setLoadingSites(packId);
        try {
          const d = await apiFetch(`/v1/physiq/cosmos/planets/${encodeURIComponent(packId)}/sites`);
          const raw = (d.sites ?? []) as PhysiqSiteRow[];
          setSitesByPlanet((prev) => ({ ...prev, [packId]: raw }));
          const merged = await Promise.all(raw.slice(0, 12).map((s) => mergeCosmosSiteState(s)));
          if (!cancelled) {
            setSitesByPlanet((prev) => ({ ...prev, [packId]: merged }));
            setLastLiveAt(new Date().toISOString());
          }
        } catch {
          if (!cancelled) setSitesByPlanet((prev) => ({ ...prev, [packId]: [] }));
        } finally {
          if (!cancelled) setLoadingSites(null);
        }
        highlightAppliedRef.current = true;
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            document.getElementById(`physiq-cosmos-site-${highlightSiteId}`)?.scrollIntoView({
              block: 'nearest',
              behavior: 'smooth',
            });
          })
        );
      } catch {
        highlightAppliedRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [highlightSiteId, loading, planets]);

  const togglePlanet = async (planetId: string) => {
    if (expanded === planetId) {
      setExpanded(null);
      return;
    }
    setExpanded(planetId);
    if (sitesByPlanet[planetId]) {
      void refreshSitesForPlanet(planetId);
      return;
    }
    setLoadingSites(planetId);
    try {
      const d = await apiFetch(`/v1/physiq/cosmos/planets/${encodeURIComponent(planetId)}/sites`);
      const raw = (d.sites ?? []) as PhysiqSiteRow[];
      setSitesByPlanet((prev) => ({ ...prev, [planetId]: raw }));
      void (async () => {
        const merged = await Promise.all(raw.slice(0, 12).map((s) => mergeCosmosSiteState(s)));
        setSitesByPlanet((prev) => ({ ...prev, [planetId]: merged }));
        setLastLiveAt(new Date().toISOString());
      })();
    } catch {
      setSitesByPlanet((prev) => ({ ...prev, [planetId]: [] }));
    } finally {
      setLoadingSites(null);
    }
  };

  if (loading) {
    return <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', padding: '6px 0' }}>Loading industry map…</div>;
  }

  return (
    <div>
      <div
        style={{
          marginBottom: 10,
          padding: '9px 11px',
          background: 'rgba(249,115,22,0.07)',
          border: '1px solid rgba(249,115,22,0.22)',
          borderRadius: 10,
        }}
      >
        <div style={{ fontSize: 8, color: 'rgba(249,115,22,0.9)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 5 }}>
          Lighthouse — PhysIQ in Cosmos
        </div>
        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', lineHeight: 1.45 }}>
          Expand an industry row for live sites (health + open anomalies, refreshed every 15s). Shareable URLs:{' '}
          <code style={{ fontSize: 9, color: 'rgba(255,255,255,0.45)' }}>?planet=physiq</code>
          {' · '}
          <code style={{ fontSize: 9, color: 'rgba(255,255,255,0.45)' }}>?site=&lt;site-uuid&gt;</code>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 8, alignItems: 'center' }}>
          <a href="/physiq" style={{ fontSize: 10, fontWeight: 600, color: accentColor, textDecoration: 'none', borderBottom: `1px solid ${accentColor}55` }}>
            Open PhysIQ control tower
          </a>
          <a
            href="/cosmos?planet=physiq"
            style={{ fontSize: 10, color: 'rgba(255,255,255,0.38)', textDecoration: 'none', borderBottom: '1px solid rgba(255,255,255,0.12)' }}
          >
            Focus camera on PhysIQ
          </a>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
          Industry map (live)
        </div>
        {lastLiveAt && (
          <div style={{ fontSize: 8, color: 'rgba(255,255,255,0.28)', letterSpacing: '0.04em' }} title="Last state refresh">
            updated {new Date(lastLiveAt).toLocaleTimeString()}
          </div>
        )}
      </div>
      {planets.length === 0 ? (
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.38)', lineHeight: 1.55 }}>
          No industry packs in your data yet.{' '}
          <a href="/physiq" style={{ color: accentColor, fontWeight: 600, textDecoration: 'none', borderBottom: `1px solid ${accentColor}44` }}>
            Open PhysIQ
          </a>
          , pick a Sense project, set an industry pack, and add sites — or run Manufacturing / Logistics / Buildings demo from the PhysIQ header.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 220, overflowY: 'auto' }}>
          {planets.map((p) => (
            <div key={p.id}>
              <button
                type="button"
                onClick={() => togglePlanet(p.id)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '7px 9px',
                  borderRadius: 8,
                  border: `1px solid ${expanded === p.id ? `${accentColor}55` : 'rgba(255,255,255,0.08)'}`,
                  background: expanded === p.id ? `${accentColor}14` : 'rgba(255,255,255,0.03)',
                  cursor: 'pointer',
                  color: '#fff',
                  fontSize: 11,
                  textAlign: 'left',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span aria-hidden>{p.emoji}</span>
                  <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                </span>
                <span style={{ opacity: 0.5, fontSize: 10, flexShrink: 0 }}>
                  {p.sites_count} sites · {p.open_anomalies} open
                </span>
              </button>
              {expanded === p.id && (
                <div style={{ marginTop: 4, marginLeft: 4, paddingLeft: 8, borderLeft: `2px solid ${accentColor}44` }}>
                  {loadingSites === p.id ? (
                    <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)' }}>Loading sites…</div>
                  ) : (sitesByPlanet[p.id] ?? []).length === 0 ? (
                    <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)' }}>No sites mapped to this pack.</div>
                  ) : (
                    (sitesByPlanet[p.id] ?? []).map((s) => (
                      <Link
                        key={s.id}
                        id={`physiq-cosmos-site-${s.id}`}
                        href={`/physiq/sites/${s.id}`}
                        style={{
                          display: 'block',
                          fontSize: 10,
                          color: accentColor,
                          padding: '4px 6px',
                          marginLeft: -4,
                          borderRadius: 6,
                          textDecoration: 'none',
                          opacity: 0.95,
                          border:
                            highlightSiteId === s.id
                              ? `1px solid ${accentColor}88`
                              : '1px solid transparent',
                          background:
                            highlightSiteId === s.id ? `${accentColor}18` : 'transparent',
                        }}
                      >
                        {s.name}
                        <span style={{ opacity: 0.45, marginLeft: 6 }}>
                          health {s.health_score != null ? Math.round(s.health_score) : '—'} · {s.open_anomalies} open
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

async function fetchAllStats(): Promise<Record<string, PlanetStats>> {
  const results: Record<string, PlanetStats> = {};

  await Promise.allSettled([
    // Dashboard — orgs count
    apiFetch('/api/orgs').then((d) => {
      const n = d.orgs?.length ?? 0;
      results.dashboard = { primary: `${n} org${n !== 1 ? 's' : ''} connected` };
    }),

    // Shift — same orgs (CRM orgs)
    apiFetch('/api/orgs').then((d) => {
      const n = d.orgs?.length ?? 0;
      results.shift = { primary: `${n} org${n !== 1 ? 's' : ''} available`, secondary: 'migrations ready' };
    }),

    // Sense — projects + total records
    apiFetch('/v1/sense/projects').then((d) => {
      const projects = d.projects ?? [];
      const n = projects.length;
      const totalRecords = projects.reduce((sum: number, p: any) => sum + (p.record_count ?? 0), 0);
      results.sense = { primary: `${n} project${n !== 1 ? 's' : ''}`, secondary: `${totalRecords.toLocaleString()} records` };
    }),

    // Orbit — data sources + agents
    Promise.all([
      apiFetch('/api/orbit/data-sources').catch(() => ({})),
      apiFetch('/api/orbit/agents').catch(() => ({})),
    ]).then(([ds, ag]) => {
      // API returns { sources: [...] } for data-sources and { agents: [...] } for agents
      const sources = (ds.sources ?? ds.data_sources ?? ds.items ?? []).length;
      const agents = (ag.agents ?? ag.items ?? []).length;
results.orbit = { primary: `${sources} source${sources !== 1 ? 's' : ''} indexed`, secondary: `${agents} agent${agents !== 1 ? 's' : ''} active` };
    }),

    // Pulse — projects + signals across all projects
    apiFetch('/v1/pulse/projects').then(async (d) => {
      const projects: any[] = d.projects ?? [];
      let totalSignals = 0;
      await Promise.allSettled(
        projects.slice(0, 5).map(p =>
          apiFetch(`/v1/pulse/projects/${p.id}/signals?limit=1`)
            .then((sd) => { totalSignals += sd.total ?? sd.signals?.length ?? 0; })
            .catch(() => {})
        )
      );
      results.pulse = { primary: `${projects.length} project${projects.length !== 1 ? 's' : ''}`, secondary: `${totalSignals} signal${totalSignals !== 1 ? 's' : ''} detected` };
    }),

    // Build — workflows (build canvas creates workflows)
    apiFetch('/v1/workflows').then((d) => {
      const n = d.workflows?.length ?? 0;
      results.build = { primary: `${n} app${n !== 1 ? 's' : ''} built`, secondary: 'drag-and-drop canvas' };
    }),

    // Workflows — total workflows + recent runs
    apiFetch('/v1/workflows').then((d) => {
      const n = d.workflows?.length ?? 0;
      const active = d.workflows?.filter((w: any) => w.isActive || w.is_active).length ?? 0;
      results.workflows = { primary: `${n} workflow${n !== 1 ? 's' : ''}`, secondary: `${active} active` };
    }),

    // Connectors — connected instances
    apiFetch('/v1/connectors/instances').then((d) => {
      const n = d.instances?.length ?? 0;
      results.connectors = { primary: `${n} integration${n !== 1 ? 's' : ''} connected`, secondary: '12 connector types' };
    }),

    apiFetch('/v1/physiq/cosmos/planets')
      .then((d) => {
        const planets: Array<{ sites_count?: number; open_anomalies?: number }> = d.planets ?? [];
        const sites = planets.reduce((sum, p) => sum + (p.sites_count ?? 0), 0);
        const anomalies = planets.reduce((sum, p) => sum + (p.open_anomalies ?? 0), 0);
        results.physiq = {
          primary: `${sites} operational site${sites !== 1 ? 's' : ''}`,
          secondary: `${anomalies} open ${anomalies === 1 ? 'anomaly' : 'anomalies'}`,
        };
      })
      .catch(() => {}),
  ]);

  return results;
}

// ── Connected Agents (Pulse + Sense projects with Orbit agents enabled) ──────

interface ConnectedAgent {
  agentId: string;
  name: string;       // agent name shown on satellite label
  projectName: string;
  projectId: string;  // project ID — used for direct navigation
  sourceApp: 'pulse' | 'sense'; // which app created this agent
  route: string;      // navigation route to the project
  t: number;          // position along bezier arc 0..1
}

async function fetchConnectedAgents(): Promise<ConnectedAgent[]> {
  try {
    const [pulseData, senseData, agentData] = await Promise.all([
      apiFetch('/v1/pulse/projects').catch(() => ({ projects: [] })),
      apiFetch('/v1/sense/projects').catch(() => ({ projects: [] })),
      apiFetch('/api/orbit/agents').catch(() => ({ agents: [] })),
    ]);
    const pulseProjects: any[] = pulseData.projects ?? [];
    const senseProjects: any[] = senseData.projects ?? [];
    const orbitAgents: any[] = agentData.agents ?? [];

    const connected: ConnectedAgent[] = [];

    // Pulse projects with agents
    for (const p of pulseProjects) {
      if (!p.config?.orbit_agent_id || p.config?.ask_button_enabled === false) continue;
      const orbitAgent = orbitAgents.find((a: any) => a.id === p.config.orbit_agent_id);
      connected.push({
        agentId: p.config.orbit_agent_id,
        name: orbitAgent?.name ?? `${p.name} Agent`,
        projectName: p.name,
        projectId: p.id,
        sourceApp: 'pulse',
        route: `/pulse/projects/${p.id}`,
        t: 0,
      });
    }

    // Sense projects with agents
    for (const p of senseProjects) {
      const cfg = typeof p.config === 'string' ? (() => { try { return JSON.parse(p.config); } catch { return {}; } })() : (p.config || {});
      if (!cfg.orbit_agent_id || cfg.ask_button_enabled === false) continue;
      const orbitAgent = orbitAgents.find((a: any) => a.id === cfg.orbit_agent_id);
      connected.push({
        agentId: cfg.orbit_agent_id,
        name: orbitAgent?.name ?? `${p.name} Agent`,
        projectName: p.name,
        projectId: p.id,
        sourceApp: 'sense',
        route: `/sense/projects/${p.id}`,
        t: 0,
      });
    }

    const total = connected.length;
    connected.forEach((a, i) => {
      a.t = total === 1 ? 0.5 : 0.35 + (i / (total - 1)) * 0.3;
    });
    return connected;
  } catch {
    return [];
  }
}

const MAX_AGENT_SATS = 6; // pre-allocated satellite slots

// ── Main Scene ────────────────────────────────────────────────────────────────

type CosmosSceneProps = {
  /** e.g. `physiq` from /cosmos?planet=physiq — initial selection + camera fly-to */
  initialPlanetId?: string | null;
  /** PhysIQ sense_sites.id — expand industry row + highlight site in panel */
  initialSiteId?: string | null;
};

export default function CosmosScene({ initialPlanetId = null, initialSiteId = null }: CosmosSceneProps) {
  const initialPlanetFocusRef = useRef<string | null>(null);
  initialPlanetFocusRef.current = initialPlanetId ?? null;

  const mountRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<{ [id: string]: HTMLDivElement | null }>({});
  const satLabelsRef = useRef<{ [id: string]: HTMLDivElement | null }>({});
  const coreLabelsRef = useRef<{ [id: string]: HTMLDivElement | null }>({});
  // Dynamic multi-satellite refs
  const connectedAgentsRef = useRef<ConnectedAgent[]>([]);
  const [connectedAgents, setConnectedAgents] = useState<ConnectedAgent[]>([]);
  const satAgentLabelsRef = useRef<(HTMLDivElement | null)[]>(Array(MAX_AGENT_SATS).fill(null));
  const [selected, setSelected] = useState<PlanetData | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const [hoveredPlanet, setHoveredPlanet] = useState<PlanetData | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const hoverPosRef = useRef<{ x: number; y: number } | null>(null);
  // Camera fly-to target
  const camTargetRef = useRef<THREE.Vector3 | null>(null);
  const camLookRef = useRef<THREE.Vector3 | null>(null);
  // Live stats
  const [stats, setStats] = useState<Record<string, PlanetStats>>({});
  const statSpansRef = useRef<{ [id: string]: HTMLSpanElement | null }>({});
  // Sun selection
  const [sunSelected, setSunSelected] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<ConnectedAgent | null>(null);
  // Destruction animation state
  const destroyingRef = useRef<{ agentId: string; slotIndex: number; startTime: number } | null>(null);
  // Launch animation state
  const launchingRef = useRef<{
    slotIndex: number; startTime: number;
    surfDir: THREE.Vector3 | null; // captured on first frame — prevents jitter
    capturedAgentT: number;        // bezier t for the slot — captured on first frame
  } | null>(null);
  // Bridge line opacity (0 = hidden, 1 = fully visible) — lerps based on active agents
  const bridgeOpacityRef = useRef(0);
  const [showDeployModal, setShowDeployModal] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    let animFrameId = 0;
    const W = () => container.clientWidth;
    const H = () => container.clientHeight;

    // ── Renderer ─────────────────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(W(), H());
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor('#000008');
    // Cinematic color pipeline — makes every emissive read as a proper glow.
    (renderer as unknown as { outputColorSpace: unknown }).outputColorSpace = (THREE as unknown as { SRGBColorSpace: unknown }).SRGBColorSpace ?? (THREE as unknown as { sRGBEncoding: unknown }).sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    // ── Post-processing composer (bloom) — dynamically imported so first paint
    //    isn't blocked. Falls back to plain render if load fails.
    let composer: { render: () => void; setSize: (w: number, h: number) => void; setPixelRatio?: (r: number) => void } | null = null;
    let bloomPass: { strength: number; radius: number; threshold: number; resolution?: { set: (w: number, h: number) => void } } | null = null;
    const useBloom = (renderer.capabilities as unknown as { isWebGL2?: boolean }).isWebGL2 !== false;
    if (useBloom) {
      Promise.all([
        import('three/examples/jsm/postprocessing/EffectComposer.js'),
        import('three/examples/jsm/postprocessing/RenderPass.js'),
        import('three/examples/jsm/postprocessing/UnrealBloomPass.js'),
        import('three/examples/jsm/postprocessing/OutputPass.js'),
      ]).then(([{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }]) => {
        const c = new EffectComposer(renderer);
        c.setSize(W(), H());
        (c as unknown as { setPixelRatio?: (r: number) => void }).setPixelRatio?.(Math.min(window.devicePixelRatio, 2));
        c.addPass(new RenderPass(scene, camera));
        // Half-resolution bloom keeps the effect affordable on mid-tier GPUs.
        const bw = Math.max(1, Math.floor(W() * 0.5));
        const bh = Math.max(1, Math.floor(H() * 0.5));
        const bp = new UnrealBloomPass(new THREE.Vector2(bw, bh), 0.85, 0.55, 0.25);
        c.addPass(bp);
        c.addPass(new OutputPass());
        composer = c as unknown as typeof composer;
        bloomPass = bp as unknown as typeof bloomPass;
      }).catch(() => { composer = null; });
    }

    // ── Scene / Camera ────────────────────────────────────────────────────────
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, W() / H(), 0.1, 1000);
    camera.position.set(0, 38, 72);
    camera.lookAt(0, 0, 0);

    // ── Lights ────────────────────────────────────────────────────────────────
    // Slightly warmer + softer ambient — bloom compensates, contrast increases.
    scene.add(new THREE.AmbientLight('#2a2046', 0.45));
    scene.add(new THREE.PointLight('#FFB830', 5, 120, 1.4));
    // Dedicated sun-side illumination light — stronger, linear decay so it reaches
    // the asteroid belt (r≈10) and Kuiper belt (r≈32) with enough intensity to
    // show the lit half of each rock face-on toward origin.
    scene.add(new THREE.PointLight('#FFF5C0', 22, 180, 1.0));

    // ── Shared radial-gradient sprite texture ──────────────────────────────────
    // Reused for plume, exhaust, smoke, debris sparks, shockwaves, bridge particles.
    // A soft white→transparent disc renders as any color via SpriteMaterial.color.
    const makeRadialSoftTexture = (sharpness = 0.55) => {
      const cvs = document.createElement('canvas');
      cvs.width = 128; cvs.height = 128;
      const ctx = cvs.getContext('2d')!;
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0,              'rgba(255,255,255,1)');
      g.addColorStop(Math.min(0.5, sharpness * 0.5), 'rgba(255,255,255,0.75)');
      g.addColorStop(Math.min(0.85, sharpness),      'rgba(255,255,255,0.12)');
      g.addColorStop(1,              'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(cvs);
      (tex as unknown as { colorSpace?: unknown }).colorSpace = (THREE as unknown as { SRGBColorSpace?: unknown }).SRGBColorSpace;
      return tex;
    };
    // A ring-shaped texture for shockwaves.
    const makeRingSoftTexture = () => {
      const cvs = document.createElement('canvas');
      cvs.width = 256; cvs.height = 256;
      const ctx = cvs.getContext('2d')!;
      const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0,    'rgba(255,255,255,0)');
      g.addColorStop(0.55, 'rgba(255,255,255,0)');
      g.addColorStop(0.72, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.80, 'rgba(255,255,255,1)');
      g.addColorStop(0.90, 'rgba(255,255,255,0.4)');
      g.addColorStop(1,    'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      const tex = new THREE.CanvasTexture(cvs);
      (tex as unknown as { colorSpace?: unknown }).colorSpace = (THREE as unknown as { SRGBColorSpace?: unknown }).SRGBColorSpace;
      return tex;
    };
    const softSpriteTex = makeRadialSoftTexture(0.55);
    const ringSpriteTex = makeRingSoftTexture();

    // ── Stars ─────────────────────────────────────────────────────────────────
    const sPos = new Float32Array(8000 * 3);
    for (let i = 0; i < sPos.length; i++) sPos[i] = (Math.random() - 0.5) * 600;
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    scene.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.2, sizeAttenuation: true, transparent: true, opacity: 0.7 })));

    const bsPos = new Float32Array(400 * 3);
    for (let i = 0; i < bsPos.length; i++) bsPos[i] = (Math.random() - 0.5) * 400;
    const bsGeo = new THREE.BufferGeometry();
    bsGeo.setAttribute('position', new THREE.BufferAttribute(bsPos, 3));
    scene.add(new THREE.Points(bsGeo, new THREE.PointsMaterial({ color: '#c8d6ff', size: 0.45, sizeAttenuation: true, transparent: true, opacity: 0.85 })));

    // ── Twinkling stars (3 groups animating at different phases/speeds) ────────
    interface TwinkleLayer { mat: THREE.PointsMaterial; phase: number; freq: number }
    const twinkleLayers: TwinkleLayer[] = [0, 1, 2].map(i => {
      const n = 220;
      const pos = new Float32Array(n * 3);
      for (let j = 0; j < n; j++) {
        pos[j*3]   = (Math.random()-0.5)*450;
        pos[j*3+1] = (Math.random()-0.5)*450;
        pos[j*3+2] = (Math.random()-0.5)*450;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ color: '#ddeeff', size: 0.28, sizeAttenuation: true, transparent: true, opacity: 0.5 });
      scene.add(new THREE.Points(geo, mat));
      return { mat, phase: i * 2.09 + 0.4, freq: 0.65 + i * 0.52 };
    });

    // ── Nebula clouds (additive canvas sprites) ────────────────────────────────
    const addNebula = (x: number, y: number, z: number, hex: string, size: number, op = 0.38) => {
      const cvs = document.createElement('canvas');
      cvs.width = 256; cvs.height = 256;
      const ctx = cvs.getContext('2d')!;
      const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0,   hex + '88');
      g.addColorStop(0.45, hex + '28');
      g.addColorStop(1,   hex + '00');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(cvs), transparent: true, opacity: op,
        depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      sp.position.set(x, y, z);
      sp.scale.set(size, size, 1);
      scene.add(sp);
    };
    // spread wider, lower opacity, bigger sprites so they feel atmospheric not painted-on
    addNebula(-150,  40, -280, '#6d28d9', 240, 0.18);
    addNebula( 200, -25, -320, '#0e7490', 270, 0.15);
    addNebula( -60, -80, -260, '#7c3aed', 200, 0.16);
    addNebula( 120, 100, -350, '#0f766e', 230, 0.13);
    addNebula(-200, -50, -340, '#1e3a8a', 250, 0.14);
    addNebula(  50, 150, -290, '#9d174d', 190, 0.12);
    addNebula( 250,  70, -310, '#4c1d95', 220, 0.13);
    addNebula(-100,-130, -300, '#0c4a6e', 235, 0.14);
    addNebula(  10, -60, -380, '#831843', 180, 0.11);
    addNebula(-280,  20, -360, '#1e40af', 260, 0.13);
    addNebula( 180,-100, -380, '#065f46', 210, 0.12);
    addNebula(  80,  60, -420, '#4a044e', 290, 0.10);

    // ── Asteroid belt ─────────────────────────────────────────────────────────
    const BELT_N = 900;
    const beltBuf = new Float32Array(BELT_N * 3);
    for (let bi = 0; bi < BELT_N; bi++) {
      const a = Math.random() * Math.PI * 2;
      const r = 10.2 + (Math.random() - 0.5) * 2.6;
      beltBuf[bi * 3]     = Math.cos(a) * r;
      beltBuf[bi * 3 + 1] = (Math.random() - 0.5) * 0.65;
      beltBuf[bi * 3 + 2] = Math.sin(a) * r;
    }
    const beltGeo2 = new THREE.BufferGeometry();
    beltGeo2.setAttribute('position', new THREE.BufferAttribute(beltBuf, 3));
    const asteroidBelt = new THREE.Points(beltGeo2, new THREE.PointsMaterial({
      color: '#94a3b8', size: 0.09, sizeAttenuation: true, transparent: true, opacity: 0.5,
    }));
    scene.add(asteroidBelt);

    // ── Individual 3D asteroids (tumbling rocks in belt) ──────────────────────
    // Sun PointLight at origin creates lit-face / shadow-face contrast automatically.
    // Keys: larger size, lighter rocky-brown color, moderate roughness (not 0.92
    // which is too matte to show shading contrast), low metalness.
    interface AsteroidObj { mesh: THREE.Mesh; angle: number; speed: number; r: number; rotV: THREE.Vector3 }
    const asteroidObjs: AsteroidObj[] = [];
    for (let ai = 0; ai < 5; ai++) {
      // Bigger base size so they're visible from overview camera
      const geo = new THREE.IcosahedronGeometry(0.28 + Math.random() * 0.38, 1);
      // Distort each vertex — irregular lumpy rock silhouette
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let vi = 0; vi < pos.count; vi++) {
        pos.setXYZ(vi,
          pos.getX(vi) * (0.55 + Math.random() * 0.90),
          pos.getY(vi) * (0.55 + Math.random() * 0.90),
          pos.getZ(vi) * (0.55 + Math.random() * 0.90),
        );
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals(); // critical — smooth normals for proper half-lit shading
      // Rocky brown/gray palette — bright enough to show sun-side clearly
      const hue  = 0.06 + Math.random() * 0.06;  // warm brown to cool gray
      const sat  = 0.10 + Math.random() * 0.14;
      const lum  = 0.48 + Math.random() * 0.32;  // 0.48–0.80: clearly visible lit face
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setHSL(hue, sat, lum),
        roughness:  0.68,   // moderate — shows diffuse shading gradient nicely
        metalness:  0.04,   // nearly non-metal (stone)
        // faint emissive so the shadowed face isn't completely black (like moonlight)
        emissive: new THREE.Color().setHSL(hue, 0.05, 0.04),
        emissiveIntensity: 1.0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const r = 9.0 + Math.random() * 3.6;
      const angle = Math.random() * Math.PI * 2;
      mesh.position.set(Math.cos(angle) * r, (Math.random() - 0.5) * 1.6, Math.sin(angle) * r);
      scene.add(mesh);
      asteroidObjs.push({
        mesh, angle, r,
        speed: 0.030 + Math.random() * 0.050,
        rotV: new THREE.Vector3(
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 1.4,
        ),
      });
    }

    // ── Kuiper Belt (icy scattered disk beyond outer planets) ─────────────────
    const KB_N = 1400;
    const kbBuf = new Float32Array(KB_N * 3);
    for (let ki = 0; ki < KB_N; ki++) {
      const a = Math.random() * Math.PI * 2;
      const r = 32 + (Math.random() - 0.5) * 12;
      kbBuf[ki * 3]     = Math.cos(a) * r;
      kbBuf[ki * 3 + 1] = (Math.random() - 0.5) * 5.5; // vertical scatter (high inclination KBOs)
      kbBuf[ki * 3 + 2] = Math.sin(a) * r;
    }
    const kbGeo = new THREE.BufferGeometry();
    kbGeo.setAttribute('position', new THREE.BufferAttribute(kbBuf, 3));
    const kuiperBelt = new THREE.Points(kbGeo, new THREE.PointsMaterial({ color: '#7dd3fc', size: 0.07, sizeAttenuation: true, transparent: true, opacity: 0.35 }));
    scene.add(kuiperBelt);

    // ── Comets (elliptical orbits with curved tails) ───────────────────────────
    const TAIL_PTS = 24;
    interface Comet {
      headMesh: THREE.Mesh; headMat: THREE.MeshBasicMaterial; glowMat: THREE.MeshBasicMaterial;
      tailLine: THREE.Line; tailMat: THREE.LineBasicMaterial; tailPos: THREE.BufferAttribute; tailCol: THREE.BufferAttribute;
      angle: number; speed: number; a: number; b: number; inc: number; baseColor: THREE.Color;
    }
    const comets: Comet[] = [];
    ([
      { a: 36, b: 20, inc: 0.50, start: 0.4,  speed: 0.15, color: '#a5f3fc' },
      { a: 46, b: 16, inc: -0.62, start: 2.3, speed: 0.09, color: '#fde68a' },
      { a: 55, b: 27, inc: 0.80, start: 4.6,  speed: 0.06, color: '#bbf7d0' },
    ] as { a:number;b:number;inc:number;start:number;speed:number;color:string }[]).forEach(def => {
      const headMat = new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.95 });
      const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), headMat);
      const glowMat = new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.12, side: THREE.BackSide });
      headMesh.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), glowMat));
      scene.add(headMesh);
      const tailBuf    = new Float32Array(TAIL_PTS * 3);
      const tailColBuf = new Float32Array(TAIL_PTS * 3);
      const tailGeo = new THREE.BufferGeometry();
      const tailPos = new THREE.BufferAttribute(tailBuf, 3);
      const tailCol = new THREE.BufferAttribute(tailColBuf, 3);
      tailPos.setUsage(THREE.DynamicDrawUsage);
      tailCol.setUsage(THREE.DynamicDrawUsage);
      tailGeo.setAttribute('position', tailPos);
      tailGeo.setAttribute('color',    tailCol);
      // vertexColors: gradient from bright head to transparent tail
      const tailMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85 });
      const tailLine = new THREE.Line(tailGeo, tailMat);
      scene.add(tailLine);
      comets.push({ headMesh, headMat, glowMat, tailLine, tailMat, tailPos, tailCol, angle: def.start, speed: def.speed, a: def.a, b: def.b, inc: def.inc, baseColor: new THREE.Color(def.color) });
    });

    // ── Meteoroids ────────────────────────────────────────────────────────────
    // In reality meteoroids concentrate in the INNER solar system — debris from
    // the asteroid belt pulled inward by solar gravity. They travel on steep
    // sun-ward trajectories at r ≈ 3–14 units (inside the inner planet orbits).
    // Max 3-4 visible at any time; respawn every 6-12 s for a sparse, realistic feel.
    const MAX_METEOROIDS = 2;
    interface Meteoroid { line: THREE.Line; mat: THREE.LineBasicMaterial; progress: number; speed: number; origin: THREE.Vector3; dir: THREE.Vector3 }
    const meteoroids: Meteoroid[] = [];
    let nextMeteor = 5.0;
    const spawnMeteor = () => {
      if (meteoroids.length >= MAX_METEOROIDS) return;
      // Origin: inner solar system ring, r = 6–14 (between core systems and first planets)
      const spawnAngle = Math.random() * Math.PI * 2;
      const spawnR = 6 + Math.random() * 8;                         // r 6–14
      const ox = Math.cos(spawnAngle) * spawnR;
      const oz = Math.sin(spawnAngle) * spawnR;
      const oy = (Math.random() - 0.5) * 5;                         // slight vertical scatter
      const origin = new THREE.Vector3(ox, oy, oz);
      // Direction: steep inward toward sun + small lateral drift (sun-grazing path)
      const toSun = new THREE.Vector3(-ox, -oy * 0.3, -oz).normalize();
      const lateral = new THREE.Vector3(toSun.z, 0, -toSun.x).multiplyScalar((Math.random() - 0.5) * 0.6);
      const dir = toSun.add(lateral).normalize();
      const trailLen = 2.5 + Math.random() * 4.0;
      const end = origin.clone().addScaledVector(dir, trailLen);
      const geo = new THREE.BufferGeometry().setFromPoints([origin.clone(), end]);
      // Hot fireball colors — white-hot core → orange → amber as it burns up
      const colorPick = Math.random();
      const c = colorPick > 0.60 ? '#fff7ed' : colorPick > 0.30 ? '#fb923c' : '#fbbf24';
      const mat = new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0 });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      meteoroids.push({ line, mat, progress: 0, speed: 1.8 + Math.random() * 1.6, origin, dir });
    };

    // ── Shooting stars ─────────────────────────────────────────────────────────
    interface ShootingStar {
      line: THREE.Line; mat: THREE.LineBasicMaterial;
      progress: number; speed: number;
      origin: THREE.Vector3; dir: THREE.Vector3;
    }
    const shootingStars: ShootingStar[] = [];
    let nextShoot = 2.5;
    const spawnShoot = () => {
      const origin = new THREE.Vector3(
        (Math.random() - 0.5) * 280, 70 + Math.random() * 90, (Math.random() - 0.5) * 200,
      );
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * 1.2, -1 - Math.random() * 0.6, (Math.random() - 0.5) * 0.5,
      ).normalize();
      const end = origin.clone().addScaledVector(dir, 22 + Math.random() * 20);
      const geo = new THREE.BufferGeometry().setFromPoints([origin.clone(), end]);
      const mat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      shootingStars.push({ line, mat, progress: 0, speed: 0.65 + Math.random() * 0.55, origin, dir });
    };

    // ── Sun ───────────────────────────────────────────────────────────────────
    const sun = new THREE.Mesh(new THREE.SphereGeometry(2.2, 64, 64), new THREE.MeshStandardMaterial({ color: '#FFF5C0', emissive: '#FFB830', emissiveIntensity: 3.0 }));
    sun.userData.isSun = true;
    scene.add(sun);
    ([[2.9, 0.14], [3.8, 0.065], [5.5, 0.028]] as [number, number][]).forEach(([r, o]) =>
      scene.add(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 32), new THREE.MeshBasicMaterial({ color: '#FFB830', transparent: true, opacity: o, side: THREE.BackSide })))
    );

    // Additive corona sprite layers (flicker driven in animate loop for depth).
    const sunCoronaInnerMat = new THREE.SpriteMaterial({
      map: softSpriteTex, color: '#ffcc66', transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const sunCoronaInner = new THREE.Sprite(sunCoronaInnerMat);
    sunCoronaInner.scale.set(8.5, 8.5, 1);
    scene.add(sunCoronaInner);
    const sunCoronaOuterMat = new THREE.SpriteMaterial({
      map: softSpriteTex, color: '#ff9933', transparent: true, opacity: 0.22,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const sunCoronaOuter = new THREE.Sprite(sunCoronaOuterMat);
    sunCoronaOuter.scale.set(14.0, 14.0, 1);
    scene.add(sunCoronaOuter);

    // ── Core system balls ─────────────────────────────────────────────────────
    const coreBalls = CORE_SYSTEMS.map(cs => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(cs.orbitRadius, 0.04, 2, 128), new THREE.MeshBasicMaterial({ color: '#FFD700', transparent: true, opacity: 0.45 }));
      ring.rotation.x = -Math.PI / 2;
      scene.add(ring);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(cs.size, 16, 16), new THREE.MeshStandardMaterial({ color: cs.color, emissive: cs.emissive, emissiveIntensity: 1.8 }));
      scene.add(mesh);
      return { id: cs.id, mesh, angle: cs.startAngle, speed: cs.speed, radius: cs.orbitRadius };
    });

    // ── Planet orbit rings + groups ───────────────────────────────────────────

    // Procedural canvas texture per planet — unique cloud bands + surface detail
    const makePlanetTexture = (p: PlanetData): THREE.CanvasTexture => {
      const sz = 256;
      const cvs = document.createElement('canvas');
      cvs.width = sz; cvs.height = sz;
      const ctx = cvs.getContext('2d')!;
      const col = new THREE.Color(p.color);
      const hsl = { h: 0, s: 0, l: 0 };
      col.getHSL(hsl);
      const hDeg = Math.round(hsl.h * 360);
      // Dark base coat
      ctx.fillStyle = `hsl(${hDeg},25%,7%)`;
      ctx.fillRect(0, 0, sz, sz);
      // Horizontal cloud bands — 5-7 stripes with noise edges
      const bands = 5 + Math.floor(Math.random() * 3);
      for (let bi = 0; bi < bands; bi++) {
        const cy = ((bi + 0.5) / bands) * sz;
        const bh = sz / bands * (0.5 + Math.random() * 0.6);
        const op = 0.06 + Math.random() * 0.14;
        const g = ctx.createLinearGradient(0, cy - bh/2, 0, cy + bh/2);
        g.addColorStop(0,   `hsla(${hDeg},65%,40%,0)`);
        g.addColorStop(0.5, `hsla(${hDeg + Math.round(Math.random()*30-15)},70%,50%,${op})`);
        g.addColorStop(1,   `hsla(${hDeg},65%,40%,0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, cy - bh/2, sz, bh);
      }
      // Surface detail dots (craters / bright spots)
      for (let di = 0; di < 60; di++) {
        const dx = Math.random()*sz, dy = Math.random()*sz;
        const dr = Math.random()*2.2 + 0.4;
        ctx.beginPath();
        ctx.arc(dx, dy, dr, 0, Math.PI*2);
        ctx.fillStyle = `hsla(${hDeg},80%,70%,${Math.random()*0.12})`;
        ctx.fill();
      }
      // Polar ice caps (bright patches at top/bottom)
      const capG = ctx.createRadialGradient(sz/2, 0, 0, sz/2, 0, sz*0.28);
      capG.addColorStop(0,   `hsla(${hDeg},20%,80%,0.18)`);
      capG.addColorStop(1,   `hsla(${hDeg},20%,80%,0)`);
      ctx.fillStyle = capG;
      ctx.fillRect(0, 0, sz, sz);
      const capG2 = ctx.createRadialGradient(sz/2, sz, 0, sz/2, sz, sz*0.22);
      capG2.addColorStop(0,   `hsla(${hDeg},20%,80%,0.14)`);
      capG2.addColorStop(1,   `hsla(${hDeg},20%,80%,0)`);
      ctx.fillStyle = capG2;
      ctx.fillRect(0, 0, sz, sz);
      return new THREE.CanvasTexture(cvs);
    };

    const planetMeshes: THREE.Mesh[] = [];
    const planetObjects = PLANETS.map(p => {
      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(p.orbitRadius, 0.06, 2, 160),
        new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.50 })
      );
      orbitRing.rotation.x = -Math.PI / 2;
      scene.add(orbitRing);
      // Glow halo ring (wider, dimmer) — gives the rings a neon aura
      const ringGlow = new THREE.Mesh(
        new THREE.TorusGeometry(p.orbitRadius, 0.28, 2, 160),
        new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.028 })
      );
      ringGlow.rotation.x = -Math.PI / 2;
      scene.add(ringGlow);

      const group = new THREE.Group();
      const sphereMat = new THREE.MeshStandardMaterial({ color: p.color, emissive: p.emissive, emissiveIntensity: 0.35, roughness: 0.5, metalness: 0.2, map: makePlanetTexture(p) });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.size, 40, 40), sphereMat);
      mesh.userData.planetId = p.id;

      const glowMat = new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.04, side: THREE.BackSide });
      const glow = new THREE.Mesh(new THREE.SphereGeometry(p.size * 1.5, 16, 16), glowMat);

      // Atmosphere fresnel — outer rim glow (BackSide = only visible at edges)
      const atmosphereMat = new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.018, side: THREE.BackSide });
      const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(p.size * 2.2, 16, 16), atmosphereMat);

      const selRingMat = new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0 });
      const selRing = new THREE.Mesh(new THREE.TorusGeometry(p.size * 2.2, 0.035, 2, 64), selRingMat);
      selRing.rotation.x = -Math.PI / 2;

      // Health status ring — thin torus that pulses green by default
      const healthRingMat = new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.0 });
      const healthRing = new THREE.Mesh(new THREE.TorusGeometry(p.size * 1.75, 0.022, 2, 56), healthRingMat);
      healthRing.rotation.x = -Math.PI / 2;

      group.add(mesh, glow, atmosphere, selRing, healthRing);
      scene.add(group);
      planetMeshes.push(mesh);
      return { data: p, group, mesh, sphereMat, glowMat, atmosphereMat, healthRingMat, selRingMat, orbitRing, angle: p.startAngle };
    });

    // ── Satellite objects ─────────────────────────────────────────────────────
    interface SatObj {
      data: SatelliteData;
      planetId: string;
      mesh: THREE.Mesh;
      mat: THREE.MeshStandardMaterial;
      glowMesh: THREE.Mesh;
      glowMat: THREE.MeshBasicMaterial;
      angle: number;
    }
    const satelliteObjects: SatObj[] = [];
    PLANETS.forEach(p => {
      p.satellites.forEach(sat => {
        const mat = new THREE.MeshStandardMaterial({ color: sat.color, emissive: sat.color, emissiveIntensity: 0.5 });
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), mat);
        const glowMat = new THREE.MeshBasicMaterial({ color: sat.color, transparent: true, opacity: 0.15, side: THREE.BackSide });
        const glowMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), glowMat);
        scene.add(mesh);
        scene.add(glowMesh);
        satelliteObjects.push({ data: sat, planetId: p.id, mesh, mat, glowMesh, glowMat, angle: sat.startAngle });
      });
    });

    // ── Connection beams ──────────────────────────────────────────────────────
    const connLines = CONN_DEFS.map(def => {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(6);
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineDashedMaterial({ color: '#ffffff', transparent: true, opacity: 0, dashSize: 0.6, gapSize: 0.4, linewidth: 1 });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      return { def, line, geo, mat, dashOffset: 0 };
    });

    // ── Connection particles (flow dots) ──────────────────────────────────────
    const PARTICLES_PER_CONN = 4;
    interface ParticleObj { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number }
    const connParticles = CONN_DEFS.map(() => {
      const particles: ParticleObj[] = Array.from({ length: PARTICLES_PER_CONN }, (_, i) => {
        const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 });
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), mat);
        scene.add(mesh);
        return { mesh, mat, t: i / PARTICLES_PER_CONN };
      });
      return { particles, active: false };
    });

    // ── Agent Bridge: Orbit ↔ Pulse always-on animated connection ────────────
    // Bezier-curved two-lane arc: green (pulse→orbit ask) + cyan (orbit→pulse answer)
    // Satellite agent shape sits at the arc peak (bezier midpoint)

    const CURVE_SEGS = 44; // points along each bezier arc

    // Quadratic bezier helper
    const quadBez = (p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, t: number) => {
      const mt = 1 - t;
      return new THREE.Vector3(
        mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
        mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
        mt * mt * p0.z + 2 * mt * t * p1.z + t * t * p2.z,
      );
    };

    // Lane A: Pulse → Orbit (ask query, green) — multi-point curved geometry
    const abGeoA = new THREE.BufferGeometry();
    abGeoA.setAttribute('position', new THREE.BufferAttribute(new Float32Array((CURVE_SEGS + 1) * 3), 3));
    const abMatA = new THREE.LineDashedMaterial({ color: AGENT_BRIDGE_PULSE_COLOR, transparent: true, opacity: 0.70, dashSize: 0.65, gapSize: 0.35, linewidth: 1 });
    const abLineA = new THREE.Line(abGeoA, abMatA);
    scene.add(abLineA);

    // Lane B: Orbit → Pulse (agent answer, cyan) — multi-point curved geometry
    const abGeoB = new THREE.BufferGeometry();
    abGeoB.setAttribute('position', new THREE.BufferAttribute(new Float32Array((CURVE_SEGS + 1) * 3), 3));
    const abMatB = new THREE.LineDashedMaterial({ color: AGENT_BRIDGE_ORBIT_COLOR, transparent: true, opacity: 0.70, dashSize: 0.65, gapSize: 0.35, linewidth: 1 });
    const abLineB = new THREE.Line(abGeoB, abMatB);
    scene.add(abLineB);

    // Lane C: Sense → Orbit (ask query, green) — second bridge for Sense agents
    const abGeoC = new THREE.BufferGeometry();
    abGeoC.setAttribute('position', new THREE.BufferAttribute(new Float32Array((CURVE_SEGS + 1) * 3), 3));
    const abMatC = new THREE.LineDashedMaterial({ color: AGENT_BRIDGE_PULSE_COLOR, transparent: true, opacity: 0.0, dashSize: 0.65, gapSize: 0.35, linewidth: 1 });
    const abLineC = new THREE.Line(abGeoC, abMatC);
    scene.add(abLineC);
    let abDashOffsetC = 0;

    // Lane D: Orbit → Sense (agent answer, cyan) — second bridge return lane
    const abGeoD = new THREE.BufferGeometry();
    abGeoD.setAttribute('position', new THREE.BufferAttribute(new Float32Array((CURVE_SEGS + 1) * 3), 3));
    const abMatD = new THREE.LineDashedMaterial({ color: AGENT_BRIDGE_ORBIT_COLOR, transparent: true, opacity: 0.0, dashSize: 0.65, gapSize: 0.35, linewidth: 1 });
    const abLineD = new THREE.Line(abGeoD, abMatD);
    scene.add(abLineD);
    let abDashOffsetD = 0;

    // ── Multi-slot satellite agents (one per connected project) ──────────
    // Pre-allocate MAX_AGENT_SATS satellite groups; show/hide in animation loop
    const makeSatSlot = (slotIndex: number) => {

      // ── Satellite bus (main body) ────────────────────────────────────────
      // Tall rectangular box, dark metallic — realistic satellite proportions
      const bodyMat = new THREE.MeshStandardMaterial({
        color: '#14102a', emissive: '#312e81', emissiveIntensity: 0.35,
        roughness: 0.45, metalness: 0.92,
      });
      // RoundedBoxGeometry gives subtle chamfered edges that catch highlights.
      const body = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.90, 0.52, 3, 0.06), bodyMat);
      body.userData.isAgentBridge = true;
      body.userData.agentSlotIndex = slotIndex;

      // ── Gold thermal blanket rings ────────────────────────────────────────
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#ca8a04', emissive: '#d97706', emissiveIntensity: 0.55,
        roughness: 0.22, metalness: 0.96,
      });
      const stripT = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.068, 0.55, 2, 0.022), goldMat);
      stripT.position.set(0,  0.41, 0);
      const stripM = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.044, 0.55, 2, 0.018), goldMat);
      stripM.position.set(0,  0,    0);
      const stripB = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.068, 0.55, 2, 0.022), goldMat);
      stripB.position.set(0, -0.41, 0);

      // ── Solar arrays (large flat panels) ─────────────────────────────────
      const panelMat = new THREE.MeshStandardMaterial({
        color: '#060d24', emissive: '#1e40af', emissiveIntensity: 0.65,
        roughness: 0.10, metalness: 0.98,
      });
      const panelL = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.64, 0.016), panelMat);
      panelL.position.set(-1.14, 0, 0);
      panelL.userData.isAgentBridge = true; panelL.userData.agentSlotIndex = slotIndex;
      const panelR = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.64, 0.016), panelMat);
      panelR.position.set( 1.14, 0, 0);
      panelR.userData.isAgentBridge = true; panelR.userData.agentSlotIndex = slotIndex;

      // ── Solar cell grid lines ─────────────────────────────────────────────
      const gridMat = new THREE.MeshBasicMaterial({ color: '#3b82f6', transparent: true, opacity: 0.45 });
      const gvL1 = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.645, 0.02), gridMat);
      gvL1.position.set(-1.14 - 0.37, 0, 0);
      const gvL2 = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.645, 0.02), gridMat);
      gvL2.position.set(-1.14 + 0.37, 0, 0);
      const ghL1 = new THREE.Mesh(new THREE.BoxGeometry(1.53, 0.015, 0.02), gridMat);
      ghL1.position.set(-1.14,  0.21, 0);
      const ghL2 = new THREE.Mesh(new THREE.BoxGeometry(1.53, 0.015, 0.02), gridMat);
      ghL2.position.set(-1.14, -0.21, 0);
      const gvR1 = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.645, 0.02), gridMat);
      gvR1.position.set( 1.14 - 0.37, 0, 0);
      const gvR2 = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.645, 0.02), gridMat);
      gvR2.position.set( 1.14 + 0.37, 0, 0);
      const ghR1 = new THREE.Mesh(new THREE.BoxGeometry(1.53, 0.015, 0.02), gridMat);
      ghR1.position.set( 1.14,  0.21, 0);
      const ghR2 = new THREE.Mesh(new THREE.BoxGeometry(1.53, 0.015, 0.02), gridMat);
      ghR2.position.set( 1.14, -0.21, 0);

      // ── Connector arms (body → panels) ───────────────────────────────────
      const armMat = new THREE.MeshStandardMaterial({
        color: '#c4b5fd', emissive: '#7c3aed', emissiveIntensity: 0.40,
        roughness: 0.30, metalness: 0.96,
      });
      const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.38, 6), armMat);
      armL.rotation.z = Math.PI / 2;
      armL.position.set(-0.44, 0, 0);
      const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.38, 6), armMat);
      armR.rotation.z = Math.PI / 2;
      armR.position.set( 0.44, 0, 0);

      // ── Antenna mast ──────────────────────────────────────────────────────
      const antMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0', emissive: '#c4b5fd', emissiveIntensity: 0.50,
        roughness: 0.22, metalness: 0.98,
      });
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.64, 5), antMat);
      ant.position.set(0, 0.77, 0);
      ant.userData.isAgentBridge = true; ant.userData.agentSlotIndex = slotIndex;

      // ── Parabolic dish (rim ring + concave reflector + spokes) ───────────
      const dishRim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.020, 8, 28), antMat);
      dishRim.position.set(0, 1.10, 0);
      dishRim.rotation.x = Math.PI / 2;
      dishRim.userData.isAgentBridge = true; dishRim.userData.agentSlotIndex = slotIndex;

      const dishReflMat = new THREE.MeshStandardMaterial({
        color: '#a78bfa', emissive: '#7c3aed', emissiveIntensity: 0.45,
        roughness: 0.08, metalness: 1.0, side: THREE.DoubleSide,
      });
      const dishRefl = new THREE.Mesh(
        new THREE.SphereGeometry(0.19, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.4),
        dishReflMat,
      );
      dishRefl.position.set(0, 1.10, 0);
      dishRefl.rotation.x = Math.PI; // open face upward

      // Spokes
      const spokeA = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.22, 4), antMat);
      spokeA.rotation.z = Math.PI / 2;
      spokeA.position.set(0.11, 1.10, 0);
      const spokeB = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.22, 4), antMat);
      spokeB.rotation.x = Math.PI / 2;
      spokeB.position.set(0, 1.10, 0.11);

      // ── Beacon light ──────────────────────────────────────────────────────
      const beaconMat = new THREE.MeshBasicMaterial({ color: '#ff6b6b', transparent: true, opacity: 1.0 });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), beaconMat);
      beacon.position.set(0, 1.33, 0);

      // ── Halo + ambient glow ───────────────────────────────────────────────
      const haloMat = new THREE.MeshBasicMaterial({ color: AGENT_BRIDGE_NODE_COLOR, transparent: true, opacity: 0.08, side: THREE.DoubleSide });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.042, 4, 36), haloMat);
      const glowMat = new THREE.MeshBasicMaterial({ color: AGENT_BRIDGE_NODE_COLOR, transparent: true, opacity: 0.04, side: THREE.BackSide });
      const glow = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 12), glowMat);

      // Dish head — grouped so we can subtly yaw/pitch it toward the data source.
      const dishHead = new THREE.Group();
      dishHead.position.set(0, 1.10, 0);
      dishRim.position.set(0, 0, 0);
      dishRefl.position.set(0, 0, 0);
      spokeA.position.set(0.11, 0, 0);
      spokeB.position.set(0, 0, 0.11);
      dishHead.add(dishRim, dishRefl, spokeA, spokeB);

      // Comms-beam sprite — scene-level plane stretched from antenna tip to the
      // source planet when the bridge is active. Created here for per-slot state.
      const commsBeamMat = new THREE.MeshBasicMaterial({
        color: '#67e8f9', transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const commsBeam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), commsBeamMat);
      commsBeam.visible = false;
      scene.add(commsBeam);

      const group = new THREE.Group();
      group.add(
        body, stripT, stripM, stripB,
        panelL, panelR,
        gvL1, gvL2, ghL1, ghL2,
        gvR1, gvR2, ghR1, ghR2,
        armL, armR,
        ant, dishHead,
        beacon, halo, glow,
      );
      group.visible = false;
      scene.add(group);
      return {
        group, bodyMat, panelMat, beaconMat, haloMat, glowMat,
        goldMat, gridMat, dishRefl, dish: dishRim,
        dishHead, commsBeam, commsBeamMat,
        clickMeshes: [body, panelL, panelR, ant, dishRim] as THREE.Mesh[],
      };
    };
    const agentSatSlots = Array.from({ length: MAX_AGENT_SATS }, (_, i) => makeSatSlot(i));

    // All click meshes for raycasting
    const agentBridgeMeshes: THREE.Mesh[] = agentSatSlots.flatMap(s => s.clickMeshes);

    // ── Destruction debris particles (pre-allocated, hidden until needed) ──────
    type DebrisKind = 'chunk' | 'panel' | 'antenna' | 'dish' | 'spark' | 'micro';
    type DebrisMat  = THREE.MeshStandardMaterial | THREE.SpriteMaterial;
    interface DebrisParticle {
      mesh: THREE.Object3D; mat: DebrisMat;
      vel: THREE.Vector3; rotV: THREE.Vector3;
      life: number; maxLife: number; kind: DebrisKind; delay: number;
      isSprite: boolean;
      // Optional trail (only for chunk/panel/dish — omitted for cost reasons)
      trail?: { line: THREE.Line; positions: Float32Array; opacity: number };
    }
    // 6 body chunks + 6 solar panel shards + 4 antenna + 4 dish + 10 sparks + 6 micro = 36
    const DEBRIS_KINDS: DebrisKind[] = [
      ...(Array(6).fill('chunk') as DebrisKind[]),
      ...(Array(6).fill('panel') as DebrisKind[]),
      ...(Array(4).fill('antenna') as DebrisKind[]),
      ...(Array(4).fill('dish') as DebrisKind[]),
      ...(Array(10).fill('spark') as DebrisKind[]),
      ...(Array(6).fill('micro') as DebrisKind[]),
    ];
    const DEBRIS_GEOS: Record<Exclude<DebrisKind, 'spark' | 'micro'>, THREE.BufferGeometry[]> = {
      chunk:   [new THREE.BoxGeometry(0.28,0.20,0.16), new THREE.BoxGeometry(0.22,0.28,0.14), new THREE.BoxGeometry(0.18,0.18,0.26)],
      panel:   [new THREE.BoxGeometry(0.40,0.022,0.26), new THREE.BoxGeometry(0.30,0.022,0.36)],
      antenna: [new THREE.BoxGeometry(0.032,0.34,0.032), new THREE.CylinderGeometry(0.018,0.018,0.28,5)],
      dish:    [new THREE.OctahedronGeometry(0.14), new THREE.TetrahedronGeometry(0.15)],
    };
    const TRAIL_LEN = 6;
    const debrisParticles: DebrisParticle[] = DEBRIS_KINDS.map((kind, i) => {
      if (kind === 'spark' || kind === 'micro') {
        const size = kind === 'spark' ? 0.28 : 0.16;
        const mat = new THREE.SpriteMaterial({
          map: softSpriteTex, color: '#ffcc66', transparent: true, opacity: 0,
          blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const spr = new THREE.Sprite(mat);
        spr.scale.set(size, size, 1);
        spr.userData.baseSize = size;
        spr.visible = false;
        scene.add(spr);
        return { mesh: spr, mat, vel: new THREE.Vector3(), rotV: new THREE.Vector3(), life: 0, maxLife: 1, kind, delay: 0, isSprite: true };
      }
      const geos = DEBRIS_GEOS[kind];
      const geo  = geos[i % geos.length];
      const mat  = new THREE.MeshStandardMaterial({
        color: '#ff6600', emissive: '#ff3300', emissiveIntensity: 2.0,
        roughness: kind === 'panel' ? 0.08 : 0.45,
        metalness: 0.88,
        transparent: true, opacity: 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);

      // Add a short fading trail for the larger structural pieces.
      let trail: DebrisParticle['trail'];
      if (kind === 'chunk' || kind === 'panel' || kind === 'dish') {
        const positions = new Float32Array(TRAIL_LEN * 3);
        const tGeo = new THREE.BufferGeometry();
        tGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const tMat = new THREE.LineBasicMaterial({
          color: '#ff6a1f', transparent: true, opacity: 0,
          blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const line = new THREE.Line(tGeo, tMat);
        line.visible = false;
        scene.add(line);
        trail = { line, positions, opacity: 0 };
      }

      return { mesh, mat, vel: new THREE.Vector3(), rotV: new THREE.Vector3(), life: 0, maxLife: 1, kind, delay: 0, isSprite: false, trail };
    });
    let debrisActive = false;
    let debrisStartTime = 0;

    // ── Rocket + booster assembly (large, highly visible) ─────────────────────
    const rocketGroup = new THREE.Group();

    // Material palette
    const rocketBodyMat   = new THREE.MeshStandardMaterial({ color: '#f0f4f8', emissive: '#8b5cf6', emissiveIntensity: 0.25, roughness: 0.18, metalness: 0.95 });
    const rocketAccentMat = new THREE.MeshStandardMaterial({ color: '#1e293b', emissive: '#334155', emissiveIntensity: 0.3, roughness: 0.3, metalness: 0.9 });
    const rocketNoseMat   = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#c4b5fd', emissiveIntensity: 0.55, roughness: 0.10, metalness: 0.98 });
    const engineMat       = new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#ff6600', emissiveIntensity: 1.2, roughness: 0.25, metalness: 0.92 });
    const finMat          = new THREE.MeshStandardMaterial({ color: '#cbd5e1', emissive: '#7c3aed', emissiveIntensity: 0.60, roughness: 0.15, metalness: 0.97 });
    const boosterMat      = new THREE.MeshStandardMaterial({ color: '#e2e8f0', emissive: '#6366f1', emissiveIntensity: 0.22, roughness: 0.20, metalness: 0.94 });

    // ── Core stage ──────────────────────────────────────────────────────────
    const coreBody   = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 2.20, 12), rocketBodyMat);
    const upperStage = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.70, 12), rocketBodyMat);
    upperStage.position.y = 1.45;
    const interRing  = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.06, 12), rocketAccentMat);
    interRing.position.y = 1.11;
    const payloadFairing = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.85, 12), rocketNoseMat);
    payloadFairing.position.y = 2.225;
    const engineSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.18, 12), rocketAccentMat);
    engineSkirt.position.y = -1.19;
    // 4 large fins
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.55, 0.30), finMat);
      const ang = (f / 4) * Math.PI * 2 + Math.PI / 4;
      fin.position.set(Math.cos(ang) * 0.26, -0.88, Math.sin(ang) * 0.26);
      fin.rotation.y = ang;
      rocketGroup.add(fin);
    }
    // Main engine bell (large, flared)
    const mainBell = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.30, 0.40, 12), engineMat);
    mainBell.position.y = -1.50;
    // 3 vernier engine bells around main
    for (let v = 0; v < 3; v++) {
      const vBell = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.11, 0.22, 8), engineMat);
      const vAng = (v / 3) * Math.PI * 2;
      vBell.position.set(Math.cos(vAng) * 0.18, -1.42, Math.sin(vAng) * 0.18);
      rocketGroup.add(vBell);
    }
    // Decorative stripes on body
    for (let s = 0; s < 3; s++) {
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.045, 12), rocketAccentMat);
      stripe.position.y = -0.5 + s * 0.55;
      rocketGroup.add(stripe);
    }

    // ── Side boosters (2) ────────────────────────────────────────────────────
    const boosterXOffset = 0.52;
    const boosterGroup = new THREE.Group();  // separate group so we can animate separation
    for (let b = 0; b < 2; b++) {
      const bx = b === 0 ? -boosterXOffset : boosterXOffset;
      const bBody  = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.30, 10), boosterMat);
      bBody.position.set(bx, -0.15, 0);
      const bNose  = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.38, 10), rocketNoseMat);
      bNose.position.set(bx, 0.84, 0);
      const bBell  = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.14, 0.24, 8), engineMat);
      bBell.position.set(bx, -0.92, 0);
      // Booster fins
      for (let bf = 0; bf < 2; bf++) {
        const bFin = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.30, 0.16), finMat);
        bFin.position.set(bx + (bf === 0 ? -0.12 : 0.12), -0.62, 0);
        boosterGroup.add(bFin);
      }
      // Strut connecting booster to core
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, boosterXOffset, 5), rocketAccentMat);
      strut.rotation.z = Math.PI / 2;
      strut.position.set(bx / 2, 0.0, 0);
      boosterGroup.add(bBody, bNose, bBell, strut);
    }
    rocketGroup.add(coreBody, upperStage, interRing, payloadFairing, engineSkirt, mainBell, boosterGroup);
    scene.add(rocketGroup);

    // ── Engine plume (additive billboard sprites) ─────────────────────────────
    // Sprites always face the camera so the plume reads correctly from any angle
    // and blends softly with the exhaust trail. Materials keep the previous names
    // so setPlumeIntensity continues to drive them.
    const makePlumeSprite = (colorHex: string, size: number, yOffset: number) => {
      const mat = new THREE.SpriteMaterial({
        map: softSpriteTex, color: colorHex, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const spr = new THREE.Sprite(mat);
      spr.scale.set(size, size * 1.6, 1); // taller than wide — reads like a flame
      spr.position.set(0, yOffset, 0);
      spr.userData.baseX = size;
      spr.userData.baseY = size * 1.6;
      return { mat, spr };
    };
    const plumeOuterObj = makePlumeSprite('#ff3300', 1.90, -2.05);
    const plumeOuterMat = plumeOuterObj.mat; const plumeOuter = plumeOuterObj.spr;
    const plumeMidObj   = makePlumeSprite('#ff8800', 1.30, -1.85);
    const plumeMidMat   = plumeMidObj.mat;   const plumeMid   = plumeMidObj.spr;
    const plumeCoreObj  = makePlumeSprite('#ffdd44', 0.85, -1.70);
    const plumeCoreOuterMat = plumeCoreObj.mat; const plumeCore = plumeCoreObj.spr;
    const plumeInnerObj = makePlumeSprite('#ffffff', 0.45, -1.58);
    const plumeInnerMat = plumeInnerObj.mat; const plumeInner = plumeInnerObj.spr;

    // Engine glow (large bloom disc around bell)
    const engineGlowMat = new THREE.SpriteMaterial({
      map: softSpriteTex, color: '#ff9933', transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const engineGlow = new THREE.Sprite(engineGlowMat);
    engineGlow.scale.set(1.6, 1.6, 1);
    engineGlow.position.y = -1.52;

    // Booster plumes (one stacked pair per booster)
    const boosterPlumeMats: THREE.SpriteMaterial[] = [];
    const boosterGlowMats: THREE.SpriteMaterial[] = [];
    for (let b = 0; b < 2; b++) {
      const bx = b === 0 ? -boosterXOffset : boosterXOffset;
      const bpMat = new THREE.SpriteMaterial({
        map: softSpriteTex, color: '#ff6600', transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const bp = new THREE.Sprite(bpMat);
      bp.scale.set(0.75, 1.25, 1);
      bp.position.set(bx, -1.10, 0);
      const bgMat = new THREE.SpriteMaterial({
        map: softSpriteTex, color: '#ffaa44', transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const bg = new THREE.Sprite(bgMat);
      bg.scale.set(0.95, 0.95, 1);
      bg.position.set(bx, -1.05, 0);
      boosterPlumeMats.push(bpMat);
      boosterGlowMats.push(bgMat);
      rocketGroup.add(bp, bg);
    }
    rocketGroup.add(plumeOuter, plumeMid, plumeCore, plumeInner, engineGlow);
    rocketGroup.visible = false;

    // ── Booster-separation flash sprites (fired when boosters detach) ─────────
    interface FlashSprite { spr: THREE.Sprite; mat: THREE.SpriteMaterial; age: number; maxAge: number; baseScale: number }
    const boosterFlashes: FlashSprite[] = [0, 1].map(() => {
      const mat = new THREE.SpriteMaterial({
        map: softSpriteTex, color: '#ffe488', transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const spr = new THREE.Sprite(mat);
      spr.scale.set(0.1, 0.1, 1);
      spr.visible = false;
      scene.add(spr);
      return { spr, mat, age: 999, maxAge: 0.35, baseScale: 1.6 };
    });
    let boosterFlashFired = false;

    // ── Launch shockwave (flat additive disc that expands at lift-off) ────────
    const launchShockMat = new THREE.MeshBasicMaterial({
      map: ringSpriteTex, color: '#ffe8aa', transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const launchShock = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), launchShockMat);
    launchShock.visible = false;
    scene.add(launchShock);
    let launchShockActive = false;
    let launchShockStart = 0;
    const launchShockOrigin = new THREE.Vector3();
    const launchShockNormal = new THREE.Vector3(0, 1, 0);

    // ── Satellite deploy effects (tractor beam + ring pulse + sparkle burst) ──
    // Fired once per launch when the rocket reaches the deploy slot.
    const deployBeamMat = new THREE.MeshBasicMaterial({
      color: '#67e8f9', transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const deployBeam = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.0, 18, 1, true), deployBeamMat);
    deployBeam.visible = false;
    scene.add(deployBeam);

    const deployRingMat = new THREE.MeshBasicMaterial({
      map: ringSpriteTex, color: '#67e8f9', transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const deployRing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), deployRingMat);
    deployRing.visible = false;
    scene.add(deployRing);

    interface DeploySparkle { spr: THREE.Sprite; mat: THREE.SpriteMaterial; dir: THREE.Vector3; age: number }
    const DEPLOY_SPARKLES = 14;
    const deploySparkles: DeploySparkle[] = Array.from({ length: DEPLOY_SPARKLES }, () => {
      const mat = new THREE.SpriteMaterial({
        map: softSpriteTex, color: '#a5f3fc', transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const spr = new THREE.Sprite(mat);
      spr.scale.set(0.1, 0.1, 1);
      spr.visible = false;
      scene.add(spr);
      return { spr, mat, dir: new THREE.Vector3(), age: 999 };
    });

    // State flags so each cinematic beat fires once per launch.
    let deployBeamFired = false;
    let deployBurstFired = false;
    let deployBurstStart = 0;
    const deployBurstOrigin = new THREE.Vector3();

    // ── Destruction explosion bundle ──────────────────────────────────────────
    // A bright flash + bright shockwave ring + lagging darker smoke ring, all
    // additive sprites / planes. Fired once per destroy at the phase 2→3 edge.
    const destroyFlashMat = new THREE.SpriteMaterial({
      map: softSpriteTex, color: '#ffffff', transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const destroyFlash = new THREE.Sprite(destroyFlashMat);
    destroyFlash.scale.set(0.1, 0.1, 1);
    destroyFlash.visible = false;
    scene.add(destroyFlash);

    const destroyShockMat = new THREE.MeshBasicMaterial({
      map: ringSpriteTex, color: '#ffaa55', transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const destroyShock = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), destroyShockMat);
    destroyShock.visible = false;
    scene.add(destroyShock);

    const destroySmokeRingMat = new THREE.MeshBasicMaterial({
      map: ringSpriteTex, color: '#3b2a1a', transparent: true, opacity: 0,
      depthWrite: false, side: THREE.DoubleSide,
    });
    const destroySmokeRing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), destroySmokeRingMat);
    destroySmokeRing.visible = false;
    scene.add(destroySmokeRing);

    let destroyExplosionActive = false;
    let destroyExplosionStart  = 0;
    const destroyExplosionOrigin = new THREE.Vector3();

    // ── Smoke cloud pool — soft billowing sprites at launch pad ───────────────
    interface SmokeCloud { mesh: THREE.Sprite; mat: THREE.SpriteMaterial; vel: THREE.Vector3; age: number; maxAge: number; baseSize: number }
    const SMOKE_COUNT = 28;
    const smokeClouds: SmokeCloud[] = Array.from({ length: SMOKE_COUNT }, (_, i) => {
      const r   = 1.20 + Math.random() * 1.30;
      const col = i % 3 === 0 ? '#4a4a4a' : i % 3 === 1 ? '#6a6258' : '#8a6d4a';
      const mat = new THREE.SpriteMaterial({
        map: softSpriteTex, color: col, transparent: true, opacity: 0,
        depthWrite: false, // normal blending — smoke should occlude like volume
      });
      const mesh = new THREE.Sprite(mat);
      mesh.scale.set(r, r, 1);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, mat, vel: new THREE.Vector3(), age: 999, maxAge: 4.5, baseSize: r };
    });
    let smokeSpawned = false;

    // ── Fire exhaust trail — 2 layers: flame core (additive) + smoke wake ─────
    const FIRE_COUNT  = 40;   // bright fire particles
    const WAKE_COUNT  = 24;   // dark smoke wake particles
    interface ExhaustPoint { mesh: THREE.Sprite; mat: THREE.SpriteMaterial; age: number; isSmoke: boolean; baseSize: number }
    const exhaustPoints: ExhaustPoint[] = [
      ...Array.from({ length: FIRE_COUNT }, () => {
        const mat  = new THREE.SpriteMaterial({
          map: softSpriteTex, color: '#ffaa00', transparent: true, opacity: 0,
          blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const size = 0.45;
        const mesh = new THREE.Sprite(mat);
        mesh.scale.set(size, size, 1);
        mesh.visible = false; scene.add(mesh);
        return { mesh, mat, age: 999, isSmoke: false, baseSize: size };
      }),
      ...Array.from({ length: WAKE_COUNT }, () => {
        const mat  = new THREE.SpriteMaterial({
          map: softSpriteTex, color: '#332211', transparent: true, opacity: 0,
          depthWrite: false,
        });
        const size = 0.75;
        const mesh = new THREE.Sprite(mat);
        mesh.scale.set(size, size, 1);
        mesh.visible = false; scene.add(mesh);
        return { mesh, mat, age: 999, isSmoke: true, baseSize: size };
      }),
    ];
    let exhaustIdx = 0;
    let exhaustTimer = 0;
    const EXHAUST_INTERVAL = 0.022;  // stamp every 22ms — dense trail

    // Particles: A direction (pulse→orbit, green) — additive sprites so bloom
    // lights them up naturally instead of reading as hard dots.
    const abParticlesA = Array.from({ length: AGENT_BRIDGE_PARTICLES }, (_, i) => {
      const mat = new THREE.SpriteMaterial({
        map: softSpriteTex, color: AGENT_BRIDGE_PULSE_COLOR,
        transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const mesh = new THREE.Sprite(mat);
      mesh.scale.set(0.28, 0.28, 1);
      scene.add(mesh);
      return { mesh, mat, t: i / AGENT_BRIDGE_PARTICLES };
    });
    // Particles: B direction (orbit→pulse, cyan) — additive sprites
    const abParticlesB = Array.from({ length: AGENT_BRIDGE_PARTICLES }, (_, i) => {
      const mat = new THREE.SpriteMaterial({
        map: softSpriteTex, color: AGENT_BRIDGE_ORBIT_COLOR,
        transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const mesh = new THREE.Sprite(mat);
      mesh.scale.set(0.28, 0.28, 1);
      scene.add(mesh);
      return { mesh, mat, t: i / AGENT_BRIDGE_PARTICLES };
    });

    let abDashOffsetA = 0;
    let abDashOffsetB = 0;

    // ── OrbitControls ─────────────────────────────────────────────────────────
    let controls: { update: () => void; dispose: () => void } | null = null;
    import('three/examples/jsm/controls/OrbitControls.js').then(({ OrbitControls }) => {
      const c = new OrbitControls(camera, renderer.domElement);
      (c as any).enableDamping = true;
      (c as any).dampingFactor = 0.06;
      (c as any).minDistance = 8;
      (c as any).maxDistance = 140;
      (c as any).rotateSpeed = 0.55;
      (c as any).zoomSpeed = 0.85;
      controls = c;
    });

    // ── Raycaster ─────────────────────────────────────────────────────────────
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let hoveredId: string | null = null;

    const OVERVIEW_POS = new THREE.Vector3(0, 38, 72);
    const OVERVIEW_LOOK = new THREE.Vector3(0, 0, 0);

    const resetToOverview = () => {
      selectedIdRef.current = null;
      setSelected(null);
      setSunSelected(false);
      setSelectedAgent(null);
      setHoveredPlanet(null);
      setHoverPos(null);
      camTargetRef.current = OVERVIEW_POS.clone();
      camLookRef.current = OVERVIEW_LOOK.clone();
    };

    // Track double-click: two clicks within 300ms anywhere → reset
    let lastClickTime = 0;

    const onClick = (e: MouseEvent) => {
      const now = Date.now();
      const isDoubleClick = now - lastClickTime < 300;
      lastClickTime = now;

      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);

      // Check sun + planets + satellite
      const allTargets = [...planetMeshes, sun, ...agentBridgeMeshes];
      const hits = raycaster.intersectObjects(allTargets);

      // Double-click anywhere → always reset
      if (isDoubleClick) {
        resetToOverview();
        return;
      }

      if (hits.length > 0) {
        const obj = hits[0].object;

        // Sun click → show platform panel, zoom toward sun
        if (obj.userData.isSun) {
          selectedIdRef.current = null;
          setSelected(null);
          setSunSelected(true);
          setSelectedAgent(null);
          setHoveredPlanet(null);
          setHoverPos(null);
          camTargetRef.current = new THREE.Vector3(0, 12, 22);
          camLookRef.current = new THREE.Vector3(0, 0, 0);
          return;
        }

        // Agent satellite click → show this specific agent's panel
        if (obj.userData.isAgentBridge) {
          const slotIdx = (obj.userData.agentSlotIndex as number) ?? 0;
          const clickedAgent = connectedAgentsRef.current[slotIdx] ?? null;
          selectedIdRef.current = null;
          setSelected(null);
          setSunSelected(false);
          setSelectedAgent(clickedAgent);
          setHoveredPlanet(null);
          setHoverPos(null);
          const orBr = planetObjects.find(x => x.data.id === 'orbit');
          const puBr = planetObjects.find(x => x.data.id === 'pulse');
          if (orBr && puBr) {
            const approxPeak = new THREE.Vector3(
              (orBr.group.position.x + puBr.group.position.x) / 2,
              (orBr.group.position.y + puBr.group.position.y) / 2 + 9.5,
              (orBr.group.position.z + puBr.group.position.z) / 2,
            );
            camTargetRef.current = approxPeak.clone().add(new THREE.Vector3(0, 5, 16));
            camLookRef.current = approxPeak;
          }
          return;
        }

        // Planet click
        const id = obj.userData.planetId as string | undefined;
        if (id) {
          selectedIdRef.current = id;
          setSunSelected(false);
          setSelectedAgent(null);
          setSelected(PLANETS.find(p => p.id === id) ?? null);
          setHoveredPlanet(null);
          setHoverPos(null);

          const po = planetObjects.find(x => x.data.id === id);
          if (po) {
            const pPos = po.group.position.clone();
            const dist = Math.max(po.data.orbitRadius * 0.35, 14);
            const dir = pPos.clone().normalize();
            const camPos = pPos.clone().add(dir.multiplyScalar(dist)).add(new THREE.Vector3(0, dist * 0.4, 0));
            camTargetRef.current = camPos;
            camLookRef.current = pPos.clone();
          }
        }
      }
      // Single click on empty space → do nothing (keep selection, let user pan freely)
    };

    const onMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects([...planetMeshes, sun, ...agentBridgeMeshes]);
      const hitObj = hits.length > 0 ? hits[0].object : null;
      const isSunHit = hitObj?.userData?.isSun === true;
      const isAgentHit = hitObj?.userData?.isAgentBridge === true;
      const newHov = (!isSunHit && !isAgentHit && hitObj?.userData?.planetId) ? (hitObj.userData.planetId as string) : null;
      if (newHov !== hoveredId) {
        hoveredId = newHov;
        setHoveredPlanet(newHov ? (PLANETS.find(p => p.id === newHov) ?? null) : null);
        setHoverPos(newHov ? { x: e.clientX, y: e.clientY } : null);
      } else if (newHov && hoverPosRef.current) {
        hoverPosRef.current.x = e.clientX;
        hoverPosRef.current.y = e.clientY;
        setHoverPos({ x: e.clientX, y: e.clientY });
      }
      renderer.domElement.style.cursor = (hoveredId || isSunHit || isAgentHit) ? 'pointer' : 'default';
    };

    // ESC to reset
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') resetToOverview();
    };

    renderer.domElement.addEventListener('click', onClick);
    renderer.domElement.addEventListener('mousemove', onMove);
    window.addEventListener('keydown', onKeyDown);

    const applyInitialPlanetFocus = () => {
      const id = initialPlanetFocusRef.current;
      if (!id || !PLANETS.some(p => p.id === id)) return;
      selectedIdRef.current = id;
      setSunSelected(false);
      setSelectedAgent(null);
      setSelected(PLANETS.find(p => p.id === id) ?? null);
      const po = planetObjects.find(x => x.data.id === id);
      if (po) {
        const pPos = po.group.position.clone();
        const dist = Math.max(po.data.orbitRadius * 0.35, 14);
        const dir = pPos.clone().normalize();
        const camPos = pPos.clone().add(dir.multiplyScalar(dist)).add(new THREE.Vector3(0, dist * 0.4, 0));
        camTargetRef.current = camPos;
        camLookRef.current = pPos.clone();
      }
    };
    requestAnimationFrame(() => requestAnimationFrame(applyInitialPlanetFocus));

    // ── Animation loop ────────────────────────────────────────────────────────
    const clock = new THREE.Clock();
    const _scaleVec = new THREE.Vector3();
    const _colorA = new THREE.Color();
    const _colorB = new THREE.Color();
    const _shakeRestore = new THREE.Vector3();

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      const dt = clock.getDelta();
      const selId = selectedIdRef.current;

      sun.rotation.y += dt * 0.16;
      const elapsed = clock.getElapsedTime();

      // Corona flicker — gentle breathing + tiny high-frequency jitter.
      const coronaBreathe = 1 + Math.sin(elapsed * 0.7) * 0.05 + Math.sin(elapsed * 3.1) * 0.015;
      sunCoronaInner.scale.set(8.5 * coronaBreathe, 8.5 * coronaBreathe, 1);
      sunCoronaOuter.scale.set(14.0 * coronaBreathe, 14.0 * coronaBreathe, 1);
      sunCoronaInnerMat.opacity = 0.50 + Math.sin(elapsed * 2.2) * 0.08;
      sunCoronaOuterMat.opacity = 0.20 + Math.sin(elapsed * 1.1 + 0.7) * 0.05;

      // ── Star twinkling ────────────────────────────────────────────────────
      twinkleLayers.forEach(tl => {
        tl.mat.opacity = 0.22 + Math.sin(elapsed * tl.freq + tl.phase) * 0.50;
      });

      // ── Asteroid belt ─────────────────────────────────────────────────────
      asteroidBelt.rotation.y += dt * 0.007;

      // ── Shooting stars ────────────────────────────────────────────────────
      nextShoot -= dt;
      if (nextShoot <= 0) { spawnShoot(); nextShoot = 3.5 + Math.random() * 8; }
      for (let si = shootingStars.length - 1; si >= 0; si--) {
        const ss = shootingStars[si];
        ss.progress += dt * ss.speed;
        if (ss.progress >= 1.0) {
          scene.remove(ss.line);
          ss.line.geometry.dispose();
          shootingStars.splice(si, 1);
          continue;
        }
        const moved = ss.origin.clone().addScaledVector(ss.dir, ss.progress * 50);
        const trailEnd = moved.clone().addScaledVector(ss.dir, 22);
        const pa = ss.line.geometry.attributes.position as THREE.BufferAttribute;
        pa.setXYZ(0, moved.x, moved.y, moved.z);
        pa.setXYZ(1, trailEnd.x, trailEnd.y, trailEnd.z);
        pa.needsUpdate = true;
        const p = ss.progress;
        ss.mat.opacity = p < 0.25 ? (p / 0.25) * 0.92 : p > 0.70 ? ((1 - p) / 0.30) * 0.92 : 0.92;
      }

      // ── Tumbling asteroids ────────────────────────────────────────────────
      asteroidObjs.forEach(ast => {
        ast.angle += dt * ast.speed;
        ast.mesh.position.x = Math.cos(ast.angle) * ast.r;
        ast.mesh.position.z = Math.sin(ast.angle) * ast.r;
        ast.mesh.rotation.x += dt * ast.rotV.x;
        ast.mesh.rotation.y += dt * ast.rotV.y;
        ast.mesh.rotation.z += dt * ast.rotV.z;
      });

      // ── Kuiper belt slow drift ────────────────────────────────────────────
      kuiperBelt.rotation.y += dt * 0.003;

      // ── Comets ────────────────────────────────────────────────────────────
      comets.forEach(c => {
        c.angle += dt * c.speed;
        const hx = Math.cos(c.angle) * c.a;
        const hz = Math.sin(c.angle) * c.b;
        const hy = Math.sin(c.angle) * c.a * Math.sin(c.inc) * 0.28;
        c.headMesh.position.set(hx, hy, hz);
        // Curved tail — 24 points trailing along the orbit with gradient color
        const breathe = 0.72 + Math.sin(elapsed * 0.4 + c.angle) * 0.18;
        for (let ti = 0; ti < TAIL_PTS; ti++) {
          const ta = c.angle - (ti / TAIL_PTS) * 0.45;
          c.tailPos.setXYZ(ti,
            Math.cos(ta) * c.a,
            Math.sin(ta) * c.a * Math.sin(c.inc) * 0.28,
            Math.sin(ta) * c.b,
          );
          // Gradient: ti=0 is head (bright), ti=TAIL_PTS-1 is tail end (zero)
          const fade = Math.pow(1 - ti / (TAIL_PTS - 1), 1.6) * breathe;
          c.tailCol.setXYZ(ti, c.baseColor.r * fade, c.baseColor.g * fade, c.baseColor.b * fade);
        }
        c.tailPos.needsUpdate = true;
        c.tailCol.needsUpdate = true;
        c.tailLine.geometry.computeBoundingSphere();
      });

      // ── Meteoroids ────────────────────────────────────────────────────────
      nextMeteor -= dt;
      if (nextMeteor <= 0) { spawnMeteor(); nextMeteor = 14 + Math.random() * 10; } // respawn every 14-24s
      for (let mi = meteoroids.length - 1; mi >= 0; mi--) {
        const m = meteoroids[mi];
        m.progress += dt * m.speed;
        if (m.progress >= 1.0) {
          scene.remove(m.line);
          m.line.geometry.dispose();
          meteoroids.splice(mi, 1);
          continue;
        }
        // Short inward flight — burns up after travelling ~10 units toward sun
        const moved = m.origin.clone().addScaledVector(m.dir, m.progress * 10);
        const trailEnd = moved.clone().addScaledVector(m.dir, 3.5);
        const pa = m.line.geometry.attributes.position as THREE.BufferAttribute;
        pa.setXYZ(0, moved.x, moved.y, moved.z);
        pa.setXYZ(1, trailEnd.x, trailEnd.y, trailEnd.z);
        pa.needsUpdate = true;
        const mp = m.progress;
        // Brightest at mid-flight, flares then fades as it burns up near sun
        m.mat.opacity = mp < 0.15 ? (mp / 0.15) * 0.95 : mp > 0.60 ? ((1 - mp) / 0.40) * 0.95 : 0.95;
      }

      coreBalls.forEach(cb => {
        cb.angle += dt * cb.speed;
        cb.mesh.position.x = Math.cos(cb.angle) * cb.radius;
        cb.mesh.position.z = Math.sin(cb.angle) * cb.radius;

        // Core system labels
        const cEl = coreLabelsRef.current[cb.id];
        if (cEl) {
          const pos = cb.mesh.position.clone();
          pos.y += 0.35;
          pos.project(camera);
          cEl.style.left = `${(pos.x * 0.5 + 0.5) * W()}px`;
          cEl.style.top = `${(-pos.y * 0.5 + 0.5) * H()}px`;
          cEl.style.display = pos.z < 1 ? 'flex' : 'none';
        }
      });

      const getPlanetPos = (id: string): THREE.Vector3 | null => {
        const po = planetObjects.find(x => x.data.id === id);
        return po ? po.group.position : null;
      };
      const getCorePos = (id: string): THREE.Vector3 | null => {
        const cb = coreBalls.find(x => x.id === id);
        return cb ? cb.mesh.position : null;
      };

      planetObjects.forEach(po => {
        const isSel = selId === po.data.id;
        const isHov = hoveredId === po.data.id;
        const isDimmed = selId !== null && !isSel;

        if (!isSel) po.angle += dt * po.data.speed * 0.13;
        po.group.position.x = Math.cos(po.angle) * po.data.orbitRadius;
        po.group.position.z = Math.sin(po.angle) * po.data.orbitRadius;

        const targetEmissive = isDimmed ? 0.08 : isSel ? 1.5 : isHov ? 0.9 : 0.35;
        po.sphereMat.emissiveIntensity += (targetEmissive - po.sphereMat.emissiveIntensity) * 0.1;
        po.glowMat.opacity += ((isDimmed ? 0.01 : isSel ? 0.2 : isHov ? 0.13 : 0.04) - po.glowMat.opacity) * 0.1;
        po.selRingMat.opacity += ((isSel ? 0.5 : 0) - po.selRingMat.opacity) * 0.12;

        // Atmosphere fresnel opacity (brighter when selected/hovered)
        po.atmosphereMat.opacity += ((isDimmed ? 0.005 : isSel ? 0.065 : isHov ? 0.042 : 0.018) - po.atmosphereMat.opacity) * 0.1;

        // Health status ring — gentle pulse, visible when not dimmed
        const hPulse = 0.32 + Math.sin(elapsed * 2.0 + po.angle * 2) * 0.14;
        po.healthRingMat.opacity += ((isDimmed ? 0 : isSel ? hPulse * 0.9 : hPulse * 0.38) - po.healthRingMat.opacity) * 0.08;

        _scaleVec.setScalar(isSel ? 1.45 : isHov ? 1.2 : isDimmed ? 0.88 : 1.0);
        po.mesh.scale.lerp(_scaleVec, 0.1);
        po.mesh.rotation.y += dt * 0.22;

        const rm = po.orbitRing.material as THREE.MeshBasicMaterial;
        _colorA.set(po.data.color); _colorB.set('#ffffff');
        rm.color.lerp(isSel ? _colorA : _colorB, 0.1);
        rm.opacity += ((isSel ? 0.55 : isDimmed ? 0.06 : 0.18) - rm.opacity) * 0.1;

        // Planet labels — always visible, pinned directly above the planet in screen space
        const lEl = labelsRef.current[po.data.id];
        if (lEl) {
          // Project the planet's world-space centre to screen
          const worldPos = po.group.position.clone();
          const projected = worldPos.clone().project(camera);

          // Only hide if behind the camera (z > 1)
          if (projected.z > 1) {
            lEl.style.display = 'none';
          } else {
            // Convert NDC → CSS pixels
            const screenX = (projected.x * 0.5 + 0.5) * W();
            const screenY = (-projected.y * 0.5 + 0.5) * H();

            // Compute the planet's radius in pixels so we offset above the sphere edge
            // Project a point offset by size in world Y, diff gives pixel height of radius
            const topWorld = worldPos.clone();
            topWorld.y += po.data.size * (isSel ? 1.45 : isHov ? 1.2 : isDimmed ? 0.88 : 1.0);
            const topProjected = topWorld.clone().project(camera);
            const topY = (-topProjected.y * 0.5 + 0.5) * H();
            const radiusPx = Math.abs(screenY - topY);

            lEl.style.display = 'flex';
            lEl.style.left = `${screenX}px`;
            // Pin label so its bottom edge sits just above the top of the planet sphere
            lEl.style.top = `${topY - radiusPx * 0.1 - 4}px`;
            lEl.style.transform = `translate(-50%, -100%) scale(${isSel ? 1.1 : 1})`;
            lEl.style.opacity = isDimmed ? '0.25' : '1';
            lEl.style.background = isSel ? `${po.data.color}22` : 'rgba(0,0,0,0.65)';
            lEl.style.borderColor = isSel ? `${po.data.color}55` : 'rgba(255,255,255,0.12)';
            lEl.style.color = isSel ? po.data.color : isHov ? '#ffffff' : 'rgba(255,255,255,0.75)';
            lEl.style.fontWeight = isSel ? '700' : '500';
          }
        }
      });

      // ── Satellite animation ───────────────────────────────────────────────
      satelliteObjects.forEach(so => {
        so.angle += dt * so.data.speed * 0.18;
        const po = planetObjects.find(x => x.data.id === so.planetId);
        if (!po) return;

        const px = po.group.position.x;
        const pz = po.group.position.z;
        const r = so.data.orbitRadius;
        const tilt = so.data.tilt;

        // Tilted orbit around the planet
        so.mesh.position.x = px + Math.cos(so.angle) * r;
        so.mesh.position.y = Math.sin(so.angle) * r * Math.sin(tilt);
        so.mesh.position.z = pz + Math.sin(so.angle) * r * Math.cos(tilt);
        so.glowMesh.position.copy(so.mesh.position);

        const isSel = selId === so.planetId;
        const isDimmed = selId !== null && !isSel;

        const targetEI = isDimmed ? 0.0 : isSel ? 1.6 : 0.5;
        so.mat.emissiveIntensity += (targetEI - so.mat.emissiveIntensity) * 0.12;
        const targetGlow = isDimmed ? 0.0 : isSel ? 0.35 : 0.08;
        so.glowMat.opacity += (targetGlow - so.glowMat.opacity) * 0.12;
        so.mesh.visible = !isDimmed;
        so.glowMesh.visible = !isDimmed;

        // Satellite labels — only shown when parent is selected
        const lEl = satLabelsRef.current[so.data.id];
        if (lEl) {
          const pos = so.mesh.position.clone();
          pos.project(camera);
          lEl.style.left = `${(pos.x * 0.5 + 0.5) * W()}px`;
          lEl.style.top = `${(-pos.y * 0.5 + 0.5) * H()}px`;
          lEl.style.display = isSel && pos.z < 1 ? 'flex' : 'none';
          lEl.style.color = so.data.color;
          lEl.style.borderColor = `${so.data.color}40`;
          lEl.style.background = `${so.data.color}12`;
        }
      });

      // ── Connection beams + particles ─────────────────────────────────────
      const selPlanet = selId ? PLANETS.find(p => p.id === selId) : null;
      const beamColor = selPlanet ? selPlanet.color : '#ffffff';

      connLines.forEach((cl, idx) => {
        const { def, line, geo, mat } = cl;
        const fromPos = getPlanetPos(def.from);
        const toPos = def.to.startsWith('core-') ? getCorePos(def.to) : getPlanetPos(def.to);

        const isActiveConn = selId !== null && (def.from === selId || def.to === selId);
        const targetOpacity = isActiveConn ? 0.45 : 0;
        mat.opacity += (targetOpacity - mat.opacity) * 0.12;
        mat.color.set(beamColor);

        const cp = connParticles[idx];

        if (fromPos && toPos && mat.opacity > 0.01) {
          const pos = geo.attributes.position as THREE.BufferAttribute;
          pos.setXYZ(0, fromPos.x, fromPos.y, fromPos.z);
          pos.setXYZ(1, toPos.x, toPos.y, toPos.z);
          pos.needsUpdate = true;
          geo.computeBoundingSphere();
          line.computeLineDistances();
          cl.dashOffset -= dt * 2.0;
          // three's typings don't include dashOffset on LineDashedMaterial in some versions
          (mat as unknown as { dashOffset: number }).dashOffset = cl.dashOffset;

          // Move particles along beam
          const dist = fromPos.distanceTo(toPos);
          const particleSpeed = 1.2 / Math.max(dist, 1); // normalize by distance
          cp.particles.forEach(p => {
            p.t = (p.t + dt * particleSpeed) % 1.0;
            // Position: lerp from → to
            p.mesh.position.lerpVectors(fromPos, toPos, p.t);
            // Fade in/out at ends for smooth trail effect
            const fade = Math.sin(p.t * Math.PI);
            const targetOp = isActiveConn ? fade * 0.9 : 0;
            p.mat.opacity += (targetOp - p.mat.opacity) * 0.15;
            p.mat.color.set(beamColor);
            p.mesh.visible = true;
          });
        } else {
          cp.particles.forEach(p => {
            p.mat.opacity += (0 - p.mat.opacity) * 0.15;
            if (p.mat.opacity < 0.01) p.mesh.visible = false;
          });
        }
      });

      // ── Agent Bridge animation (Orbit ↔ source apps bezier arc) ────────
      const orbitPo = planetObjects.find(x => x.data.id === 'orbit');
      const pulsePo = planetObjects.find(x => x.data.id === 'pulse');
      // Determine bridge target: if any Sense agents exist, use Sense planet; otherwise Pulse
      const hasSenseAgents = connectedAgentsRef.current.some(a => a.sourceApp === 'sense');
      const hasPulseAgents = connectedAgentsRef.current.some(a => a.sourceApp === 'pulse');
      const sensePlanetObj = planetObjects.find(x => x.data.id === 'sense');
      // Bridge draws to the first active source; if both, draw to midpoint
      const bridgeTargetPo = hasSenseAgents && !hasPulseAgents && sensePlanetObj ? sensePlanetObj
        : pulsePo;
      if (orbitPo && bridgeTargetPo) {
        const oPos = orbitPo.group.position;
        const pPos = bridgeTargetPo.group.position;
        const t2 = clock.getElapsedTime();

        // Perpendicular offset so two lanes don't overlap
        const dir = new THREE.Vector3().subVectors(oPos, pPos).normalize();
        const perp = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.38);

        // Bezier control point: above midpoint — creates the vertical arc
        const arcH = 9.5 + Math.sin(t2 * 0.28) * 1.2;
        const ctrl = new THREE.Vector3(
          (oPos.x + pPos.x) / 2,
          (oPos.y + pPos.y) / 2 + arcH,
          (oPos.z + pPos.z) / 2,
        );

        // Bridge visibility: fade in when agents active, fade out when none
        const hasActiveAgents = connectedAgentsRef.current.length > 0 || launchingRef.current !== null;
        const bridgeTarget = hasActiveAgents ? 1.0 : 0.0;
        bridgeOpacityRef.current += (bridgeTarget - bridgeOpacityRef.current) * Math.min(1, dt * 1.2);
        const bAlpha = bridgeOpacityRef.current;

        // Update Lane A geometry (Pulse → Orbit, green, offset +perp) — only when Pulse agents active
        const pulseBridgeAlpha = hasPulseAgents ? bAlpha : 0;
        {
          const posA = abGeoA.attributes.position as THREE.BufferAttribute;
          const fromA = pPos.clone().add(perp);
          const ctrlA = ctrl.clone().add(perp);
          const toA   = oPos.clone().add(perp);
          for (let i = 0; i <= CURVE_SEGS; i++) {
            const st = i / CURVE_SEGS;
            const pt = quadBez(fromA, ctrlA, toA, st);
            posA.setXYZ(i, pt.x, pt.y, pt.z);
          }
          posA.needsUpdate = true;
          abGeoA.computeBoundingSphere();
          abLineA.computeLineDistances();
          abDashOffsetA -= dt * 2.6;
          (abMatA as unknown as { dashOffset: number }).dashOffset = abDashOffsetA;
          abMatA.opacity = 0.70 * pulseBridgeAlpha;
        }

        // Update Lane B geometry (Orbit → Pulse, cyan, offset -perp)
        {
          const posB = abGeoB.attributes.position as THREE.BufferAttribute;
          const fromB = oPos.clone().sub(perp);
          const ctrlB = ctrl.clone().sub(perp);
          const toB   = pPos.clone().sub(perp);
          for (let i = 0; i <= CURVE_SEGS; i++) {
            const st = i / CURVE_SEGS;
            const pt = quadBez(fromB, ctrlB, toB, st);
            posB.setXYZ(i, pt.x, pt.y, pt.z);
          }
          posB.needsUpdate = true;
          abGeoB.computeBoundingSphere();
          abLineB.computeLineDistances();
          abDashOffsetB -= dt * 2.6;
          (abMatB as unknown as { dashOffset: number }).dashOffset = abDashOffsetB;
          abMatB.opacity = 0.70 * pulseBridgeAlpha;
        }

        // ── Sense bridge (Lane C + D): Sense ↔ Orbit ──────────────────────
        const senseBridgePo = planetObjects.find(x => x.data.id === 'sense');
        if (senseBridgePo) {
          const sPos = senseBridgePo.group.position;
          const sDir = new THREE.Vector3().subVectors(oPos, sPos).normalize();
          const sPerp = new THREE.Vector3(-sDir.z, 0, sDir.x).multiplyScalar(0.38);
          const sArcH = 9.5 + Math.sin(t2 * 0.28 + 1.5) * 1.2;
          const sCtrl = new THREE.Vector3((sPos.x + oPos.x) / 2, (sPos.y + oPos.y) / 2 + sArcH, (sPos.z + oPos.z) / 2);

          const senseBridgeAlpha = hasSenseAgents ? bAlpha : 0;

          // Lane C: Sense → Orbit (green)
          {
            const posC = abGeoC.attributes.position as THREE.BufferAttribute;
            const fromC = sPos.clone().add(sPerp);
            const ctrlC = sCtrl.clone().add(sPerp);
            const toC = oPos.clone().add(sPerp);
            for (let si = 0; si <= CURVE_SEGS; si++) {
              const st = si / CURVE_SEGS;
              const pt = quadBez(fromC, ctrlC, toC, st);
              posC.setXYZ(si, pt.x, pt.y, pt.z);
            }
            posC.needsUpdate = true;
            abGeoC.computeBoundingSphere();
            abLineC.computeLineDistances();
            abDashOffsetC -= dt * 2.6;
            (abMatC as unknown as { dashOffset: number }).dashOffset = abDashOffsetC;
            abMatC.opacity = 0.70 * senseBridgeAlpha;
          }
          // Lane D: Orbit → Sense (cyan)
          {
            const posD = abGeoD.attributes.position as THREE.BufferAttribute;
            const fromD = oPos.clone().sub(sPerp);
            const ctrlD = sCtrl.clone().sub(sPerp);
            const toD = sPos.clone().sub(sPerp);
            for (let si = 0; si <= CURVE_SEGS; si++) {
              const st = si / CURVE_SEGS;
              const pt = quadBez(fromD, ctrlD, toD, st);
              posD.setXYZ(si, pt.x, pt.y, pt.z);
            }
            posD.needsUpdate = true;
            abGeoD.computeBoundingSphere();
            abLineD.computeLineDistances();
            abDashOffsetD -= dt * 2.6;
            (abMatD as unknown as { dashOffset: number }).dashOffset = abDashOffsetD;
            abMatD.opacity = 0.70 * senseBridgeAlpha;
          }
        }

        // ── Dynamic satellite slots — one per connected agent ──────
        const agents = connectedAgentsRef.current;
        agentSatSlots.forEach((slot, i) => {
          // Default comms beam off each frame; re-enabled only in the active branch.
          if (slot.commsBeam.visible) {
            slot.commsBeam.visible = false;
            slot.commsBeamMat.opacity = 0;
          }
          if (i >= agents.length) {
            slot.group.visible = false;
            const lblOff = satAgentLabelsRef.current[i];
            if (lblOff) lblOff.style.display = 'none';
            return;
          }
          const agent = agents[i];

          // ── Destruction animation (10-second cinematic orbital breakup) ─────
          const destroying = destroyingRef.current;
          if (destroying && destroying.slotIndex === i) {
            if (destroying.startTime === -1) { destroying.startTime = t2; }
            const age = t2 - destroying.startTime;
            slot.group.visible = true;

            if (age < 1.5) {
              // Phase 1: Warning — pulsing red, beacon strobes, halo pulses (0–1.5s)
              const warnT  = age / 1.5;
              const pulse  = (Math.sin(t2 * (6 + warnT * 16)) + 1) * 0.5;
              slot.group.rotation.y += dt * 0.48;
              slot.group.scale.setScalar(1.0 + Math.sin(warnT * Math.PI) * 0.045);
              slot.bodyMat.color.setHex(0xff2200);
              slot.bodyMat.emissive.setHex(0xff1100);
              slot.bodyMat.emissiveIntensity = 0.6 + pulse * (1.2 + warnT * 2.2);
              slot.panelMat.color.setHex(0xff5500);
              slot.panelMat.emissive.setHex(0xff2200);
              slot.panelMat.emissiveIntensity = 0.8 + pulse * (1.5 + warnT * 2.2);
              slot.beaconMat.opacity = pulse > 0.5 ? 1.0 : 0.0;
              slot.haloMat.opacity = 0.08 + warnT * 0.25 + pulse * 0.18;
              slot.glowMat.opacity = 0.04 + warnT * 0.14;
              // Thermal blankets flare orange — reinforces "critical alert" state.
              slot.goldMat.emissive.setHex(0xff5500);
              slot.goldMat.emissiveIntensity = 0.8 + pulse * (1.5 + warnT * 2.4);

            } else if (age < 3.5) {
              // Phase 2: Fracture — escalating shake and spin (1.5–3.5s)
              const fracT = (age - 1.5) / 2.0;
              const shake = fracT * fracT * 0.38;
              slot.group.position.x += (Math.random() - 0.5) * shake;
              slot.group.position.y += (Math.random() - 0.5) * shake;
              slot.group.position.z += (Math.random() - 0.5) * shake;
              slot.group.rotation.y += dt * (0.48 + fracT * 5.0);
              slot.group.rotation.z += dt * fracT * 3.0;
              slot.group.scale.setScalar(1.0 + fracT * 0.09);
              const strobe = Math.sin(t2 * (14 + fracT * 24)) > 0 ? 1.0 : 0.0;
              slot.bodyMat.emissiveIntensity = 1.5 + strobe * 1.6 + fracT * 1.2;
              slot.panelMat.emissiveIntensity = 1.8 + strobe * 1.8 + fracT * 1.2;
              slot.beaconMat.opacity = strobe;
              slot.haloMat.opacity = 0.26 + fracT * 0.22;
              slot.glowMat.opacity = 0.12 + fracT * 0.12;

            } else if (age < 5.0) {
              // Phase 3: Breakup — spawn all pieces, core body dissolves (3.5–5.0s)
              if (!debrisActive) {
                debrisActive = true;
                debrisStartTime = t2;
                const origin = slot.group.position.clone();

                // ── One-shot explosion flash + shockwave + smoke ring ──
                destroyExplosionActive = true;
                destroyExplosionStart  = t2;
                destroyExplosionOrigin.copy(origin);
                destroyFlash.position.copy(origin);
                destroyFlash.visible = true;
                destroyFlashMat.opacity = 1.0;
                destroyFlash.scale.set(0.4, 0.4, 1);
                // Face rings toward camera for maximum read.
                const ringNormal = camera.position.clone().sub(origin).normalize();
                destroyShock.position.copy(origin);
                destroyShock.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ringNormal);
                destroyShock.scale.set(0.2, 0.2, 1);
                destroyShock.visible = true;
                destroyShockMat.opacity = 1.0;
                destroySmokeRing.position.copy(origin);
                destroySmokeRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ringNormal);
                destroySmokeRing.scale.set(0.2, 0.2, 1);
                destroySmokeRing.visible = true;
                destroySmokeRingMat.opacity = 0;

                // Orbital frame vectors for realistic drift directions
                const toObit  = oPos.clone().sub(pPos).normalize();
                const radial  = origin.clone().normalize();
                const tangent = new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0), radial).normalize();
                debrisParticles.forEach((d, idx) => {
                  d.mesh.position.copy(origin);
                  d.mesh.rotation.set(Math.random()*Math.PI*2, Math.random()*Math.PI*2, Math.random()*Math.PI*2);
                  d.delay = idx * 0.07;   // staggered ejection
                  d.life  = 1.0;
                  d.mat.opacity = 0;
                  d.mesh.visible = true;
                  if (d.isSprite) {
                    const bs = (d.mesh.userData.baseSize as number) ?? 0.2;
                    d.mesh.scale.set(bs, bs, 1);
                  } else {
                    d.mesh.scale.setScalar(1.0);
                  }
                  if (d.trail) {
                    for (let ti = 0; ti < TRAIL_LEN; ti++) {
                      d.trail.positions[ti * 3]     = origin.x;
                      d.trail.positions[ti * 3 + 1] = origin.y;
                      d.trail.positions[ti * 3 + 2] = origin.z;
                    }
                    const attr = d.trail.line.geometry.getAttribute('position') as THREE.BufferAttribute;
                    attr.needsUpdate = true;
                    d.trail.line.visible = true;
                    (d.trail.line.material as THREE.LineBasicMaterial).opacity = 0;
                    d.trail.opacity = 0;
                  }
                  let speed = 0, dir = new THREE.Vector3();
                  switch (d.kind) {
                    case 'chunk':
                      // Drift tangentially along orbit — slow and majestic
                      speed = 0.22 + Math.random() * 0.50;
                      dir.copy(tangent).multiplyScalar((Math.random()>0.5?1:-1)*(0.5+Math.random()*0.5))
                         .add(toObit.clone().multiplyScalar((Math.random()-0.5)*0.4))
                         .add(new THREE.Vector3(0,(Math.random()-0.5)*0.28,0));
                      d.maxLife = 6.5 + Math.random() * 2.0;
                      break;
                    case 'panel':
                      // Flutter outward with slow tumble
                      speed = 0.35 + Math.random() * 0.70;
                      dir.set((Math.random()-0.5)*1.3,(Math.random()-0.2)*0.6,(Math.random()-0.5)*1.3);
                      d.maxLife = 5.5 + Math.random() * 1.5;
                      break;
                    case 'antenna':
                      // Shoot upward/outward fast
                      speed = 0.7 + Math.random() * 1.1;
                      dir.set((Math.random()-0.5),0.5+Math.random()*0.6,(Math.random()-0.5));
                      d.maxLife = 4.0 + Math.random() * 1.5;
                      break;
                    case 'dish':
                      // Radially outward
                      speed = 0.4 + Math.random() * 0.65;
                      dir.copy(radial)
                         .add(new THREE.Vector3((Math.random()-0.5)*0.9,(Math.random()-0.5)*0.9,(Math.random()-0.5)*0.9));
                      d.maxLife = 5.0 + Math.random() * 1.5;
                      break;
                    case 'spark':
                      speed = 1.2 + Math.random() * 2.2;
                      dir.set(Math.random()-0.5, Math.random()-0.5, Math.random()-0.5);
                      d.maxLife = 2.0 + Math.random() * 1.5;
                      break;
                    default: // micro
                      speed = 2.0 + Math.random() * 3.5;
                      dir.set(Math.random()-0.5, Math.random()-0.5, Math.random()-0.5);
                      d.maxLife = 1.0 + Math.random() * 1.2;
                  }
                  d.vel.copy(dir.normalize()).multiplyScalar(speed);
                  const spin = d.kind === 'panel' ? 1.4 : 4.2;
                  d.rotV.set((Math.random()-0.5)*spin,(Math.random()-0.5)*spin,(Math.random()-0.5)*(d.kind==='panel'?2.8:spin));
                });
              }
              // Core body melts away
              const dissolveT = (age - 3.5) / 1.5;
              slot.bodyMat.transparent  = true;
              slot.panelMat.transparent = true;
              slot.group.scale.setScalar(Math.max(0, 1.0 - dissolveT * 0.55));
              slot.bodyMat.opacity  = Math.max(0, 1.0 - dissolveT * 1.3);
              slot.panelMat.opacity = Math.max(0, 1.0 - dissolveT * 1.5);
              slot.bodyMat.emissiveIntensity  = 3.8 * (1.0 - dissolveT);
              slot.panelMat.emissiveIntensity = 3.8 * (1.0 - dissolveT);
              slot.haloMat.opacity   = Math.max(0, 0.38 * (1.0 - dissolveT));
              slot.glowMat.opacity   = Math.max(0, 0.20 * (1.0 - dissolveT));
              slot.beaconMat.opacity = Math.max(0, 1.0 - dissolveT * 2.2);

            } else {
              // Phase 4 (5s+): Core hidden — debris drifts on its own
              slot.group.visible = false;
              slot.group.scale.setScalar(1);
              slot.bodyMat.transparent = false; slot.bodyMat.opacity = 1;
              slot.bodyMat.color.setHex(0x14102a); slot.bodyMat.emissive.setHex(0x312e81); slot.bodyMat.emissiveIntensity = 0.35;
              slot.panelMat.transparent = false; slot.panelMat.opacity = 1;
              slot.panelMat.color.setHex(0x060d24); slot.panelMat.emissive.setHex(0x1e40af); slot.panelMat.emissiveIntensity = 0.65;
              slot.goldMat.emissive.setHex(0xd97706); slot.goldMat.emissiveIntensity = 0.55;
              slot.beaconMat.opacity = 1.0;
            }

            // Hide label during destruction
            const lbl = satAgentLabelsRef.current[i];
            if (lbl) lbl.style.display = 'none';
            return;
          }

          // ── Satellite birth (launch delivery) ─────────────────────────────
          const launching = launchingRef.current;
          const isThisLaunching = launching && launching.slotIndex === i && launching.startTime !== -1;
          if (isThisLaunching) {
            const lAge = t2 - launching!.startTime;
            if (lAge < 6.2) {
              // Rocket still in transit — satellite hidden
              slot.group.visible = false;
              const lblH = satAgentLabelsRef.current[i];
              if (lblH) lblH.style.display = 'none';
              return;
            }
          }

          slot.group.visible = true;
          // Dynamic bridge endpoint: use source app's planet position (Sense or Pulse)
          const sensePo = planetObjects.find(x => x.data.id === 'sense');
          const sourcePos = agent.sourceApp === 'sense' && sensePo ? sensePo.group.position : pPos;
          const sourceCtrl = new THREE.Vector3(
            (sourcePos.x + oPos.x) / 2,
            (sourcePos.y + oPos.y) / 2 + arcH,
            (sourcePos.z + oPos.z) / 2,
          );
          const satPos = quadBez(sourcePos, sourceCtrl, oPos, agent.t);
          slot.group.position.copy(satPos);
          slot.group.position.y += Math.sin(t2 * 1.1 + i * 1.4 + 0.5) * 0.18;
          slot.group.rotation.y += dt * 0.48;
          // Beacon blink — each satellite offset in phase
          const blinkPhase = (Math.sin(t2 * 8.8 + i * 2.1) + 1) / 2;
          const blinkSharp = blinkPhase > 0.55 ? 1.0 : 0.0;
          slot.bodyMat.emissiveIntensity  = 0.35 + blinkSharp * 0.30;
          slot.panelMat.emissiveIntensity = 0.65 + blinkSharp * 0.25;
          slot.beaconMat.opacity = 0.15 + blinkSharp * 0.85;
          slot.haloMat.opacity = 0.06 + blinkSharp * 0.10;
          slot.glowMat.opacity = 0.03 + blinkSharp * 0.05;

          // Birth scale — satellite scales up as rocket deploys it (6.2–8.0s of launch)
          // Back.out easing creates a subtle pop-into-place overshoot that reads
          // much more physical than the old cubic.
          if (isThisLaunching) {
            const lAge = t2 - launching!.startTime;
            if (lAge < 8.2) {
              const birthT = Math.min(1, (lAge - 6.2) / 2.0);
              // back.out(1.6)
              const s = 1.6;
              const t1 = birthT - 1;
              const eased = 1 + t1 * t1 * ((s + 1) * t1 + s);
              slot.group.scale.setScalar(Math.max(0, eased));
              // Bright halo flare during deploy, settles after.
              slot.haloMat.opacity  = (0.06 + blinkSharp * 0.10) * (1 + birthT * 3.0);
              slot.glowMat.opacity  = (0.03 + blinkSharp * 0.05) * (1 + birthT * 3.0);
              const lbl2 = satAgentLabelsRef.current[i];
              if (lbl2) lbl2.style.display = 'none';
              return;
            } else {
              slot.group.scale.setScalar(1);
            }
          } else {
            slot.group.scale.setScalar(1);
          }

          // ── Dish tracking: subtly aim the dish head toward the data source ──
          // Rotate dishHead in slot-local space. slot.group.worldToLocal mutates
          // in place, so we copy sourcePos first.
          {
            const localSource = slot.group.worldToLocal(sourcePos.clone());
            // Only tilt slowly — lerp toward look target to avoid jitter.
            const tmp = new THREE.Object3D();
            tmp.position.copy(slot.dishHead.position);
            tmp.lookAt(localSource);
            slot.dishHead.quaternion.slerp(tmp.quaternion, 0.08);
          }

          // ── Solar panel signal-flow pulse ────────────────────────────────
          // Drives panel emissive intensity with a per-satellite phase, and
          // brightens the grid lines when the bridge is active.
          const flow = 0.5 + 0.5 * Math.sin(t2 * 2.2 + i * 1.3);
          const activeFlow = hasActiveAgents ? bAlpha : 0;
          slot.panelMat.emissiveIntensity = 0.65 + blinkSharp * 0.25 + activeFlow * (0.25 + flow * 0.6);
          slot.gridMat.opacity = 0.22 + flow * 0.35 + activeFlow * 0.25;

          // ── Comms beam: antenna tip → source planet (additive plane) ─────
          if (activeFlow > 0.05) {
            const antennaTipLocal = new THREE.Vector3(0, 1.10, 0);
            const antennaTipWorld = slot.group.localToWorld(antennaTipLocal.clone());
            const beamVec = sourcePos.clone().sub(antennaTipWorld);
            const beamLen = beamVec.length();
            if (beamLen > 0.05) {
              const mid = antennaTipWorld.clone().addScaledVector(beamVec, 0.5);
              slot.commsBeam.position.copy(mid);
              const tmp2 = new THREE.Object3D();
              tmp2.position.copy(mid);
              tmp2.lookAt(sourcePos);
              // After lookAt, +Z faces source; we want +Y to face source instead.
              tmp2.rotateX(Math.PI / 2);
              slot.commsBeam.quaternion.copy(tmp2.quaternion);
              slot.commsBeam.scale.set(0.05 + flow * 0.04, beamLen, 1);
              slot.commsBeamMat.opacity = activeFlow * (0.25 + flow * 0.35);
              slot.commsBeam.visible = true;
            } else {
              slot.commsBeam.visible = false;
            }
          } else if (slot.commsBeam.visible) {
            slot.commsBeam.visible = false;
            slot.commsBeamMat.opacity = 0;
          }

          // Position HTML label above this satellite
          const screenP = satPos.clone();
          screenP.y += Math.sin(t2 * 1.1 + i * 1.4 + 0.5) * 0.18;
          screenP.project(camera);
          const lbl = satAgentLabelsRef.current[i];
          if (lbl && screenP.z < 1) {
            lbl.style.display = 'flex';
            lbl.style.left = `${(screenP.x * 0.5 + 0.5) * W()}px`;
            lbl.style.top  = `${(-screenP.y * 0.5 + 0.5) * H() - 34}px`;
          } else if (lbl) {
            lbl.style.display = 'none';
          }
        });

        // ── Debris particles physics (slow orbital drift) ─────────────────────
        if (debrisActive) {
          let allDead = true;
          debrisParticles.forEach(d => {
            if (!d.mesh.visible) return;
            // Staggered spawn — delay seconds before this piece ejects
            const spawnAge = (t2 - debrisStartTime) - d.delay;
            if (spawnAge < 0) { d.mat.opacity = 0; allDead = false; return; }

            // Life decay — rate = 1/maxLife so lifetime = maxLife seconds
            d.life -= dt / d.maxLife;
            if (d.life <= 0) {
              d.mesh.visible = false; d.mat.opacity = 0;
              if (d.trail) {
                d.trail.line.visible = false;
                (d.trail.line.material as THREE.LineBasicMaterial).opacity = 0;
              }
              return;
            }
            allDead = false;

            // Gentle deceleration (space drag) + slight orbital curve for large pieces
            d.vel.multiplyScalar(0.9988);
            if (d.kind === 'chunk' || d.kind === 'panel' || d.kind === 'dish') {
              // Tiny centripetal nudge — simulates curved orbital path
              const toCenter = new THREE.Vector3().sub(d.mesh.position).normalize();
              d.vel.addScaledVector(toCenter, dt * 0.006);
            }

            // Integrate motion + rotation (rotation silently ignored by sprites)
            d.mesh.position.addScaledVector(d.vel, dt);
            d.mesh.rotation.x += d.rotV.x * dt;
            d.mesh.rotation.y += d.rotV.y * dt;
            d.mesh.rotation.z += d.rotV.z * dt;

            // Scale: sparks shrink (sprites respect baseSize), structural pieces hold then fade
            if (d.kind === 'spark' || d.kind === 'micro') {
              if (d.isSprite) {
                const bs = (d.mesh.userData.baseSize as number) ?? 0.2;
                const sc = bs * Math.max(0.1, 0.5 + d.life * 1.6);
                d.mesh.scale.set(sc, sc, 1);
              } else {
                d.mesh.scale.setScalar(Math.max(0.01, d.life));
              }
            } else {
              d.mesh.scale.setScalar(0.65 + d.life * 0.35);
            }

            // Update trailing line for structural pieces — shift positions back and
            // stamp the current head, creating a short fading motion trail.
            if (d.trail) {
              const p = d.trail.positions;
              for (let ti = TRAIL_LEN - 1; ti > 0; ti--) {
                p[ti * 3]     = p[(ti - 1) * 3];
                p[ti * 3 + 1] = p[(ti - 1) * 3 + 1];
                p[ti * 3 + 2] = p[(ti - 1) * 3 + 2];
              }
              p[0] = d.mesh.position.x;
              p[1] = d.mesh.position.y;
              p[2] = d.mesh.position.z;
              const attr = d.trail.line.geometry.getAttribute('position') as THREE.BufferAttribute;
              attr.needsUpdate = true;
              const trailMat = d.trail.line.material as THREE.LineBasicMaterial;
              trailMat.opacity = Math.max(0, d.life * 0.55);
              // Tint to match debris color phase
              const lifeN2 = 1.0 - d.life;
              if (lifeN2 < 0.22) trailMat.color.setHex(0xff6600);
              else if (lifeN2 < 0.52) trailMat.color.setHex(0xa78bfa);
              else trailMat.color.setHex(0x1e3a5f);
            }

            // Opacity: quick fade-in on spawn, smooth cubic fade at end
            const fadeIn  = Math.min(1, spawnAge * 5.0);
            const fadeOut = d.life < 0.20 ? d.life / 0.20 : 1.0;
            d.mat.opacity = fadeIn * fadeOut;

            // Color temperature over lifetime: hot orange → violet → cold dark blue
            const lifeN = 1.0 - d.life; // 0 = fresh, 1 = near-dead
            // MeshStandardMaterial has .emissive; SpriteMaterial does not.
            const stdMat = d.isSprite ? null : (d.mat as THREE.MeshStandardMaterial);
            if (d.kind === 'spark' || d.kind === 'micro') {
              if (lifeN < 0.25) {
                d.mat.color.setHex(0xffffaa);
                if (stdMat) { stdMat.emissive.setHex(0xffff00); stdMat.emissiveIntensity = 3.5 * d.life; }
              } else if (lifeN < 0.55) {
                d.mat.color.setHex(0xff8800);
                if (stdMat) { stdMat.emissive.setHex(0xff4400); stdMat.emissiveIntensity = 2.2 * d.life; }
              } else {
                d.mat.color.setHex(0xff3300);
                if (stdMat) { stdMat.emissive.setHex(0x991100); stdMat.emissiveIntensity = 1.0 * d.life; }
              }
            } else if (d.kind === 'panel') {
              // Solar panel: brief hot orange → cools to blue glow → dark
              if (lifeN < 0.18) {
                d.mat.color.setHex(0xff5500);
                if (stdMat) { stdMat.emissive.setHex(0xff2200); stdMat.emissiveIntensity = 2.2 * d.life; }
              } else if (lifeN < 0.55) {
                d.mat.color.setHex(0x1e40af);
                if (stdMat) { stdMat.emissive.setHex(0x3b82f6); stdMat.emissiveIntensity = 1.0 * d.life; }
              } else {
                d.mat.color.setHex(0x0f172a);
                if (stdMat) { stdMat.emissive.setHex(0x1e293b); stdMat.emissiveIntensity = 0.3 * d.life; }
              }
            } else {
              // Chunks, antenna, dish: orange → deep violet → cold dead dark
              if (lifeN < 0.22) {
                d.mat.color.setHex(0xff6600);
                if (stdMat) { stdMat.emissive.setHex(0xff3300); stdMat.emissiveIntensity = 2.8 * d.life; }
              } else if (lifeN < 0.52) {
                d.mat.color.setHex(0xa78bfa);
                if (stdMat) { stdMat.emissive.setHex(0x7c3aed); stdMat.emissiveIntensity = 1.4 * d.life; }
              } else {
                d.mat.color.setHex(0x1e3a5f);
                if (stdMat) { stdMat.emissive.setHex(0x0f172a); stdMat.emissiveIntensity = 0.35 * d.life; }
              }
            }
          });
          if (allDead) debrisActive = false;
        }

        // ── Destruction explosion animation (flash + shockwave + smoke ring) ──
        if (destroyExplosionActive) {
          const xAge = t2 - destroyExplosionStart;
          const FLASH_DUR = 0.35;
          const SHOCK_DUR = 0.75;
          const SMOKE_DUR = 1.4;

          // Bright flash — very short
          if (xAge < FLASH_DUR) {
            const k = xAge / FLASH_DUR;
            const sz = 0.4 + k * 6.5;
            destroyFlash.scale.set(sz, sz, 1);
            destroyFlashMat.opacity = Math.max(0, 1 - k * k * 1.2);
            if (!destroyFlash.visible) destroyFlash.visible = true;
          } else if (destroyFlash.visible) {
            destroyFlash.visible = false;
            destroyFlashMat.opacity = 0;
          }

          // Bright shockwave ring — fast expand
          if (xAge < SHOCK_DUR) {
            const k = xAge / SHOCK_DUR;
            const eased = 1 - Math.pow(1 - k, 3);
            const sz = 0.4 + eased * 8.5;
            destroyShock.scale.set(sz, sz, 1);
            destroyShockMat.opacity = Math.max(0, 0.95 * (1 - k * k));
          } else if (destroyShock.visible) {
            destroyShock.visible = false;
            destroyShockMat.opacity = 0;
          }

          // Darker smoke ring — lags the shockwave, fades slower
          if (xAge < SMOKE_DUR) {
            const k = Math.max(0, (xAge - 0.15) / (SMOKE_DUR - 0.15));
            const sz = 0.2 + k * 6.5;
            destroySmokeRing.scale.set(sz, sz, 1);
            destroySmokeRingMat.opacity = xAge < 0.25 ? 0 : Math.max(0, 0.55 * Math.sin(k * Math.PI));
          } else if (destroySmokeRing.visible) {
            destroySmokeRing.visible = false;
            destroySmokeRingMat.opacity = 0;
          }

          if (xAge >= SMOKE_DUR) destroyExplosionActive = false;
        }

        // ── Rocket launch animation ───────────────────────────────────────────
        const launchState = launchingRef.current;

        // Helper: bezier tangent pointing Orbit→Pulse (direction of decreasing t)
        const rktTangent = (rT: number) => quadBez(pPos, ctrl, oPos, Math.max(0, rT - 0.007))
          .clone().sub(quadBez(pPos, ctrl, oPos, Math.min(1, rT + 0.007))).normalize();

        // Plume intensity helper — drives all fire visuals
        const setSpriteScale = (spr: THREE.Sprite, mult: number) => {
          const bx = (spr.userData.baseX as number) ?? 1;
          const by = (spr.userData.baseY as number) ?? 1;
          spr.scale.set(bx * mult, by * mult, 1);
        };
        const setPlumeIntensity = (intensity: number, flicker: number, scale = 1.0) => {
          const f = intensity * (1 + flicker);
          plumeOuterMat.opacity     = Math.min(0.90, f * 0.90);
          plumeMidMat.opacity       = Math.min(0.95, f * 0.95);
          plumeCoreOuterMat.opacity = Math.min(1.00, f * 1.00);
          plumeInnerMat.opacity     = Math.min(1.00, f * 1.00);
          engineGlowMat.opacity     = Math.min(1.00, f * 0.95);
          engineMat.emissiveIntensity = 0.8 + f * 4.5;
          // Plume sprites scale with intensity — preserve aspect ratio
          const ps = 0.85 + scale * 0.5;
          setSpriteScale(plumeOuter, ps);
          setSpriteScale(plumeMid,   ps * 0.95);
          setSpriteScale(plumeCore,  ps * 0.90);
          setSpriteScale(plumeInner, ps * 0.85);
          const eg = 0.85 + scale * 0.6;
          engineGlow.scale.set(1.6 * eg, 1.6 * eg, 1);
          boosterPlumeMats.forEach(m  => { m.opacity = Math.min(0.88, f * 0.88); });
          boosterGlowMats.forEach(m   => { m.opacity = Math.min(0.80, f * 0.80); });
        };

        if (launchState) {
          if (launchState.startTime === -1) launchState.startTime = t2;
          const lAge = t2 - launchState.startTime;

          // ── First-frame capture: freeze surfDir + agentT so they never change ──
          if (!launchState.surfDir) {
            const targetAgentCapture = connectedAgentsRef.current[launchState.slotIndex];
            launchState.capturedAgentT = targetAgentCapture?.t ?? 0.5;
            launchState.surfDir = quadBez(pPos, ctrl, oPos, launchState.capturedAgentT)
              .clone().sub(oPos).normalize();
          }
          const surfDir        = launchState.surfDir;
          const capturedAgentT = launchState.capturedAgentT;
          const surfPos        = oPos.clone().add(surfDir.clone().multiplyScalar(3.02));

          if (lAge < 11.0) {
            rocketGroup.visible = true;
            const flicker = Math.sin(t2 * 32) * 0.14 + Math.sin(t2 * 47) * 0.10;

            if (lAge < 0.6) {
              // Pre-ignition: rocket on pad, engines building (0–0.6s)
              rocketGroup.position.copy(surfPos);
              rocketGroup.quaternion.slerp(
                new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), surfDir), 0.25);
              setPlumeIntensity((lAge / 0.6) * 0.35, 0);
              rocketBodyMat.emissiveIntensity = 0.25;
              rocketGroup.scale.setScalar(1);
              boosterGroup.visible = true;
              boosterGroup.scale.setScalar(1);
              boosterGroup.position.set(0, 0, 0);

            } else if (lAge < 2.2) {
              // Lift-off & climb (0.6–2.2s)
              const ignT       = (lAge - 0.6) / 1.6;
              const liftOffset = ignT * ignT * 2.2;
              rocketGroup.position.copy(surfPos).addScaledVector(surfDir, liftOffset);
              // Shudder fades as it clears pad — use smooth noise, not raw Math.random()
              const shudder = Math.max(0, (0.5 - ignT) * 0.12);
              rocketGroup.position.x += Math.sin(t2 * 73) * shudder;
              rocketGroup.position.z += Math.sin(t2 * 97) * shudder;
              rocketGroup.quaternion.slerp(
                new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), surfDir), 0.22);
              setPlumeIntensity(0.55 + ignT * 0.65, flicker, 0.4 + ignT * 0.7);
              rocketBodyMat.emissiveIntensity = 0.3 + ignT * 0.5;
              rocketGroup.scale.setScalar(1);

              // Spawn launch-pad shockwave (flat ring centred on the pad,
              // oriented perpendicular to the planet's up vector) once at lift-off.
              if (!launchShockActive) {
                launchShockActive = true;
                launchShockStart  = t2;
                launchShockOrigin.copy(surfPos);
                launchShockNormal.copy(surfDir); // surface normal → ring lies flat on pad
                launchShock.position.copy(launchShockOrigin);
                // Orient the plane so its normal aligns with surfDir.
                launchShock.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), launchShockNormal);
                launchShock.scale.set(0.1, 0.1, 1);
                launchShock.visible = true;
                launchShockMat.opacity = 1.0;
              }

              // Spawn launch-pad smoke clouds once
              if (!smokeSpawned) {
                smokeSpawned = true;
                smokeClouds.forEach((s, si) => {
                  const ang = (si / SMOKE_COUNT) * Math.PI * 2;
                  const rad = 0.4 + Math.random() * 1.0;
                  s.mesh.position.copy(surfPos);
                  s.mesh.position.y -= 0.8;
                  s.vel.set(
                    Math.cos(ang) * rad * (0.3 + Math.random() * 0.5),
                    0.08 + Math.random() * 0.28,
                    Math.sin(ang) * rad * (0.3 + Math.random() * 0.5),
                  );
                  s.age = -(si * 0.06);
                  s.maxAge = 4.0 + Math.random() * 2.5;
                  s.mesh.visible = true;
                  const startScale = s.baseSize * (0.35 + Math.random() * 0.30);
                  s.mesh.scale.set(startScale, startScale, 1);
                  s.mat.opacity = 0;
                });
              }

              boosterGroup.visible = true;
              boosterGroup.scale.setScalar(1);
              boosterGroup.position.set(0, 0, 0);

            } else if (lAge < 6.8) {
              // Main flight: arc along bezier Orbit→slot (2.2–6.8s) — capturedAgentT never changes
              const travelProgress = (lAge - 2.2) / 4.6;
              const eased = travelProgress * travelProgress * (3 - 2 * travelProgress);
              const rT    = 1.0 - eased * (1.0 - capturedAgentT);
              rocketGroup.position.copy(quadBez(pPos, ctrl, oPos, rT));
              rocketGroup.quaternion.slerp(
                new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), rktTangent(rT)), 0.12);
              rocketGroup.scale.setScalar(1);
              const thrustPulse = 1.0 + Math.sin(t2 * 18) * 0.12 + Math.sin(t2 * 31) * 0.08;
              setPlumeIntensity(1.15, flicker, thrustPulse);
              rocketBodyMat.emissiveIntensity = 0.70 + Math.sin(t2 * 22) * 0.15;

              // Booster separation at ~3.5s
              if (lAge < 3.5) {
                boosterGroup.visible = true;
                boosterGroup.scale.setScalar(1);
                boosterGroup.position.set(0, 0, 0);
              } else {
                const sepT = Math.min(1, (lAge - 3.5) / 1.2);
                boosterGroup.position.set(Math.sin(sepT * Math.PI * 0.5) * 0.8, -sepT * 0.6, 0);
                boosterGroup.rotation.z = sepT * 0.5;
                boosterGroup.scale.setScalar(Math.max(0, 1 - sepT * 0.7));
                boosterPlumeMats.forEach(m => { m.opacity = Math.max(0, 0.72 * (1 - sepT)); });
                boosterGlowMats.forEach(m  => { m.opacity = Math.max(0, 0.65 * (1 - sepT)); });
                if (sepT >= 1) boosterGroup.visible = false;

                // One-shot separation flash at each booster nose (additive burst)
                if (!boosterFlashFired) {
                  boosterFlashFired = true;
                  [-boosterXOffset, boosterXOffset].forEach((bx, fi) => {
                    const flash = boosterFlashes[fi];
                    if (!flash) return;
                    const localPos = new THREE.Vector3(bx, -0.15, 0).applyQuaternion(rocketGroup.quaternion);
                    flash.spr.position.copy(rocketGroup.position).add(localPos);
                    flash.spr.visible = true;
                    flash.age = 0;
                    flash.mat.opacity = 1.0;
                    flash.spr.scale.set(0.2, 0.2, 1);
                  });
                }
              }

            } else if (lAge < 8.5) {
              // Deploy hover at slot (6.8–8.5s)
              const hoverT   = (lAge - 6.8) / 1.7;
              const slotPos3 = quadBez(pPos, ctrl, oPos, capturedAgentT);
              rocketGroup.position.lerp(slotPos3, 0.07);
              rocketGroup.rotation.y += dt * 0.9;
              rocketGroup.scale.setScalar(1);
              setPlumeIntensity(Math.max(0, 1.0 - hoverT * 0.85), flicker * (1 - hoverT));
              rocketBodyMat.emissiveIntensity = 0.55 * (1 - hoverT);
              boosterGroup.visible = false;

              // ── Tractor beam: connects rocket engine to deploy point ──
              // Active during the first half of the hover (6.8 → 7.5s).
              if (hoverT < 0.4) {
                if (!deployBeamFired) deployBeamFired = true;
                const beamTop = rocketGroup.position.clone()
                  .add(new THREE.Vector3(0, -1.5, 0).applyQuaternion(rocketGroup.quaternion));
                const beamBot = slotPos3.clone();
                const beamMid = beamTop.clone().add(beamBot).multiplyScalar(0.5);
                const beamLen = beamTop.distanceTo(beamBot);
                deployBeam.position.copy(beamMid);
                // Align the cone's +Y with the beam direction (top → bottom).
                const beamDir = beamBot.clone().sub(beamTop).normalize();
                deployBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), beamDir);
                deployBeam.scale.set(1, Math.max(0.1, beamLen), 1);
                deployBeam.visible = true;
                // Opacity breathes while beam is active, fades out at end.
                const beamK = hoverT / 0.4;
                const breathe = 0.45 + Math.sin(t2 * 18) * 0.15;
                deployBeamMat.opacity = breathe * (1 - Math.max(0, beamK - 0.8) * 5);
              } else if (deployBeamFired && deployBeam.visible) {
                deployBeam.visible = false;
                deployBeamMat.opacity = 0;
              }

              // ── Ring pulse + sparkle burst at mid-hover (lAge ≈ 7.5s) ──
              if (!deployBurstFired && hoverT >= 0.4) {
                deployBurstFired = true;
                deployBurstStart = t2;
                deployBurstOrigin.copy(slotPos3);

                deployRing.position.copy(deployBurstOrigin);
                // Face the ring toward the camera for maximum read.
                const ringNormal = camera.position.clone().sub(deployBurstOrigin).normalize();
                deployRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ringNormal);
                deployRing.scale.set(0.1, 0.1, 1);
                deployRing.visible = true;
                deployRingMat.opacity = 1.0;

                deploySparkles.forEach((sp, si) => {
                  const ang = (si / DEPLOY_SPARKLES) * Math.PI * 2;
                  const el  = (Math.random() - 0.5) * 0.8;
                  sp.dir.set(Math.cos(ang), el, Math.sin(ang)).normalize();
                  sp.spr.position.copy(deployBurstOrigin);
                  sp.spr.visible = true;
                  sp.age = 0;
                  sp.mat.opacity = 1.0;
                  sp.spr.scale.set(0.2, 0.2, 1);
                });
              }

            } else {
              // Escape burn into deep space (8.5–11s)
              const escT    = (lAge - 8.5) / 2.5;
              const escRktT = Math.max(0, capturedAgentT - escT * (capturedAgentT + 0.4));
              if (escRktT > 0.01) {
                rocketGroup.position.lerp(quadBez(pPos, ctrl, oPos, escRktT), 0.12 + escT * 0.10);
                rocketGroup.quaternion.slerp(
                  new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), rktTangent(escRktT)), 0.12);
              } else {
                rocketGroup.position.addScaledVector(rktTangent(0.01), dt * (4 + escT * 12));
              }
              rocketGroup.scale.setScalar(Math.max(0, 1 - escT * 0.9));
              setPlumeIntensity(Math.min(1.5, 0.7 + escT * 1.6), flicker, 0.8 + escT * 0.6);
              boosterGroup.visible = false;
            }

            // ── Exhaust trail stamping ──────────────────────────────────────
            if (lAge > 0.62 && lAge < 9.5) {
              exhaustTimer += dt;
              if (exhaustTimer >= EXHAUST_INTERVAL) {
                exhaustTimer = 0;
                const engineOffset   = new THREE.Vector3(0, -1.52, 0).applyQuaternion(rocketGroup.quaternion);
                const engineWorldPos = rocketGroup.position.clone().add(engineOffset);
                engineWorldPos.addScaledVector(
                  rocketGroup.position.clone().sub(engineWorldPos).normalize(),
                  (Math.random() - 0.5) * 0.15,
                );
                const fp = exhaustPoints[exhaustIdx % FIRE_COUNT];
                fp.mesh.position.copy(engineWorldPos).add(new THREE.Vector3((Math.random()-0.5)*0.12,(Math.random()-0.5)*0.12,(Math.random()-0.5)*0.12));
                const fps = fp.baseSize * (0.8 + Math.random() * 0.4);
                fp.mesh.scale.set(fps, fps, 1);
                fp.mesh.visible = true; fp.age = 0; fp.mat.opacity = 0.95;
                fp.mat.color.setHex(0xffffee);
                const sp      = exhaustPoints[FIRE_COUNT + (exhaustIdx % WAKE_COUNT)];
                const sOffset = new THREE.Vector3(0, -1.9, 0).applyQuaternion(rocketGroup.quaternion);
                sp.mesh.position.copy(rocketGroup.position.clone().add(sOffset));
                const sps = sp.baseSize * (0.7 + Math.random() * 0.5);
                sp.mesh.scale.set(sps, sps, 1);
                sp.mesh.visible = true;
                sp.age = Math.random() * 0.1; sp.mat.opacity = 0.60;
                exhaustIdx++;
              }
            }

          } else {
            // Launch complete — clean up
            rocketGroup.visible = false;
            rocketGroup.scale.setScalar(1);
            boosterGroup.visible = true; boosterGroup.scale.setScalar(1);
            boosterGroup.position.set(0,0,0); boosterGroup.rotation.set(0,0,0);
            smokeSpawned = false;
            exhaustTimer = 0;
            setPlumeIntensity(0, 0);
            exhaustPoints.forEach(ep => { ep.mesh.visible = false; ep.age = 999; });
            boosterFlashFired = false;
            deployBeamFired  = false;
            deployBurstFired = false;
            deployBeam.visible = false; deployBeamMat.opacity = 0;
            deployRing.visible = false; deployRingMat.opacity = 0;
            deploySparkles.forEach(s => { s.spr.visible = false; s.mat.opacity = 0; });
            launchingRef.current = null;
          }
        } else {
          rocketGroup.visible = false;
        }

        // ── Launch shockwave animation (expand + fade) ───────────────────────
        if (launchShockActive) {
          const shockAge = t2 - launchShockStart;
          const SHOCK_DUR = 0.75;
          if (shockAge >= SHOCK_DUR) {
            launchShockActive = false;
            launchShock.visible = false;
            launchShockMat.opacity = 0;
          } else {
            const k  = shockAge / SHOCK_DUR;
            const eased = 1 - Math.pow(1 - k, 3); // ease-out cubic
            const size = 0.4 + eased * 6.5;
            launchShock.scale.set(size, size, 1);
            launchShockMat.opacity = Math.max(0, 1 - k * k);
          }
        }

        // ── Booster separation flash animation ────────────────────────────────
        boosterFlashes.forEach(flash => {
          if (!flash.spr.visible) return;
          flash.age += dt;
          if (flash.age >= flash.maxAge) {
            flash.spr.visible = false;
            flash.mat.opacity = 0;
            return;
          }
          const k = flash.age / flash.maxAge;
          const s = flash.baseScale * (0.2 + k * 1.8);
          flash.spr.scale.set(s, s, 1);
          flash.mat.opacity = Math.max(0, 1 - k * k * 1.2);
        });

        // ── Deploy ring + sparkle burst animation ─────────────────────────────
        if (deployBurstFired && deployRing.visible) {
          const burstAge = t2 - deployBurstStart;
          const RING_DUR = 0.9;
          if (burstAge >= RING_DUR) {
            deployRing.visible = false;
            deployRingMat.opacity = 0;
          } else {
            const k = burstAge / RING_DUR;
            const eased = 1 - Math.pow(1 - k, 3);
            const sz = 0.3 + eased * 5.0;
            deployRing.scale.set(sz, sz, 1);
            deployRingMat.opacity = Math.max(0, 0.95 * (1 - k * k));
          }
        }
        deploySparkles.forEach(sp => {
          if (!sp.spr.visible) return;
          sp.age += dt;
          const LIFE = 0.9;
          if (sp.age >= LIFE) {
            sp.spr.visible = false;
            sp.mat.opacity = 0;
            return;
          }
          const k = sp.age / LIFE;
          const dist = k * 2.2;
          sp.spr.position.copy(deployBurstOrigin).addScaledVector(sp.dir, dist);
          const s = 0.15 + (1 - k) * 0.35;
          sp.spr.scale.set(s, s, 1);
          sp.mat.opacity = Math.max(0, 1 - k * k);
        });


        // ── Smoke cloud physics ──────────────────────────────────────────────
        smokeClouds.forEach(s => {
          if (!s.mesh.visible) return;
          s.age += dt;
          if (s.age < 0) return; // stagger delay
          if (s.age > s.maxAge) { s.mesh.visible = false; return; }
          const lifeN = s.age / s.maxAge;
          s.vel.y += dt * 0.025;        // slight buoyancy
          s.vel.multiplyScalar(0.9985); // drag
          s.mesh.position.addScaledVector(s.vel, dt);
          const gs = s.mesh.scale.x * (1 + dt * 0.28);
          s.mesh.scale.set(gs, gs, 1);
          // Opacity: fade in quickly, hold, then slow fade out
          s.mat.opacity = lifeN < 0.12
            ? lifeN / 0.12 * 0.70
            : 0.70 * (1 - (lifeN - 0.12) / 0.88);
        });

        // ── Fire + smoke exhaust aging ───────────────────────────────────────
        exhaustPoints.forEach(ep => {
          if (!ep.mesh.visible) return;
          ep.age += dt;
          const maxAge = ep.isSmoke ? 1.8 : 0.55;
          if (ep.age >= maxAge) { ep.mesh.visible = false; ep.mat.opacity = 0; return; }
          const lifeN = ep.age / maxAge;
          if (ep.isSmoke) {
            ep.mat.opacity = 0.55 * Math.sin(lifeN * Math.PI); // bell curve
            const grow = ep.mesh.scale.x * (1 + dt * 0.55);
            ep.mesh.scale.set(grow, grow, 1);
            // Color: warm dark → cooler gray
            ep.mat.color.setHex(lifeN < 0.4 ? 0x221100 : 0x1a1a1a);
          } else {
            ep.mat.opacity = 0.95 * (1 - lifeN * lifeN * lifeN);
            const s = ep.baseSize * (0.8 + lifeN * 1.8);
            ep.mesh.scale.set(s, s, 1);
            // Fire color: white core → yellow → orange → red → dark
            if (lifeN < 0.20) ep.mat.color.setHex(0xffffff);
            else if (lifeN < 0.40) ep.mat.color.setHex(0xffee44);
            else if (lifeN < 0.62) ep.mat.color.setHex(0xff8800);
            else ep.mat.color.setHex(0xff2200);
          }
        });

        // Particles A: Pulse → Orbit along bezier arc
        const speedA = 0.58 / Math.max(pPos.distanceTo(oPos), 1);
        abParticlesA.forEach(p => {
          p.t = (p.t + dt * speedA) % 1.0;
          const fromA = pPos.clone().add(perp);
          const ctrlA = ctrl.clone().add(perp);
          const toA   = oPos.clone().add(perp);
          const pt = quadBez(fromA, ctrlA, toA, p.t);
          p.mesh.position.copy(pt);
          p.mat.opacity = Math.sin(p.t * Math.PI) * 0.95 * bAlpha;
          p.mesh.visible = bAlpha > 0.01;
        });

        // Particles B: Orbit → Pulse along bezier arc
        const speedB = 0.58 / Math.max(oPos.distanceTo(pPos), 1);
        abParticlesB.forEach(p => {
          p.t = (p.t + dt * speedB) % 1.0;
          const fromB = oPos.clone().sub(perp);
          const ctrlB = ctrl.clone().sub(perp);
          const toB   = pPos.clone().sub(perp);
          const pt = quadBez(fromB, ctrlB, toB, p.t);
          p.mesh.position.copy(pt);
          p.mat.opacity = Math.sin(p.t * Math.PI) * 0.95 * bAlpha;
          p.mesh.visible = bAlpha > 0.01;
        });

      }

      // ── Camera fly-to ────────────────────────────────────────────────────
      if (camTargetRef.current) {
        camera.position.lerp(camTargetRef.current, 0.045);
        if (camLookRef.current) {
          const currentLook = new THREE.Vector3();
          camera.getWorldDirection(currentLook);
          const desiredDir = camLookRef.current.clone().sub(camera.position).normalize();
          // Align controls target too so damping works correctly after fly
          if (controls) (controls as any).target?.lerp(camLookRef.current, 0.045);
        }
        // Snap when close enough
        if (camera.position.distanceTo(camTargetRef.current) < 0.15) {
          camera.position.copy(camTargetRef.current);
          camTargetRef.current = null;
        }
      }

      controls?.update();

      // ── Camera shake during destroy phase 2 + early phase 3 ───────────────
      // Applied per-frame then restored so it composes with fly-to lerp and
      // OrbitControls without drifting.
      const destroyingNow = destroyingRef.current;
      let didShake = false;
      if (destroyingNow && destroyingNow.startTime !== -1) {
        const sAge = clock.getElapsedTime() - destroyingNow.startTime;
        if (sAge > 1.4 && sAge < 3.9) {
          // 0 @ 1.4s → peak 1 @ 3.5s → 0 @ 3.9s
          const ramp = Math.min(1, (sAge - 1.4) / 2.1);
          const decay = sAge > 3.5 ? Math.max(0, 1 - (sAge - 3.5) / 0.4) : 1;
          const intensity = ramp * decay * 0.55;
          if (intensity > 0.002) {
            const shakeX = (Math.random() - 0.5) * intensity;
            const shakeY = (Math.random() - 0.5) * intensity;
            const shakeZ = (Math.random() - 0.5) * intensity;
            camera.position.x += shakeX;
            camera.position.y += shakeY;
            camera.position.z += shakeZ;
            _shakeRestore.set(shakeX, shakeY, shakeZ);
            didShake = true;
          }
        }
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
      if (didShake) {
        camera.position.x -= _shakeRestore.x;
        camera.position.y -= _shakeRestore.y;
        camera.position.z -= _shakeRestore.z;
      }
    };
    animate();

    const onResize = () => {
      camera.aspect = W() / H();
      camera.updateProjectionMatrix();
      renderer.setSize(W(), H());
      if (composer) composer.setSize(W(), H());
      if (bloomPass?.resolution) {
        bloomPass.resolution.set(Math.max(1, Math.floor(W() * 0.5)), Math.max(1, Math.floor(H() * 0.5)));
      }
    };
    window.addEventListener('resize', onResize);

    // Also fire onResize when the container itself changes size (e.g. sidebar collapse)
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      cancelAnimationFrame(animFrameId);
      renderer.domElement.removeEventListener('click', onClick);
      renderer.domElement.removeEventListener('mousemove', onMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      ro.disconnect();
      controls?.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
    };
  }, []);

  // Fetch live stats — small delay ensures session cookie is present
  useEffect(() => {
    const t = setTimeout(() => {
      fetchAllStats().then(setStats).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, []);

  // Fetch connected Pulse↔Orbit agents for dynamic satellites
  useEffect(() => {
    const t = setTimeout(() => {
      fetchConnectedAgents().then(agents => {
        setConnectedAgents(agents);
        connectedAgentsRef.current = agents;
      }).catch(() => {});
    }, 1200);
    return () => clearTimeout(t);
  }, []);

  // Launch a satellite: called after API enables ask_button_enabled for a project
  const handleLaunchSatellite = (newAgents: ConnectedAgent[], slotIndex: number) => {
    setConnectedAgents(newAgents);
    connectedAgentsRef.current = newAgents;
    launchingRef.current = { slotIndex, startTime: -1, surfDir: null, capturedAgentT: 0 };
  };

  // Auto-detect newly activated agents every 30s → trigger launch animation
  useEffect(() => {
    const interval = setInterval(() => {
      fetchConnectedAgents().then(newAgents => {
        const currentIds = new Set(connectedAgentsRef.current.map(a => a.agentId));
        const added = newAgents.filter(a => !currentIds.has(a.agentId));
        if (added.length > 0 && !launchingRef.current) {
          const firstNew = added[0];
          const slotIndex = newAgents.findIndex(a => a.agentId === firstNew.agentId);
          handleLaunchSatellite(newAgents, slotIndex);
        } else if (added.length === 0) {
          // Check for removals too (in case external deactivation)
          const newIds = new Set(newAgents.map(a => a.agentId));
          const removed = connectedAgentsRef.current.filter(a => !newIds.has(a.agentId));
          if (removed.length > 0) {
            setConnectedAgents(newAgents);
            connectedAgentsRef.current = newAgents;
          }
        }
      }).catch(() => {});
    }, 30_000);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deactivate a connected agent: triggers satellite destruction animation then removes it
  const handleDeactivateAgent = (agent: ConnectedAgent) => {
    const slotIndex = connectedAgentsRef.current.findIndex(a => a.agentId === agent.agentId);
    if (slotIndex === -1) return;
    // Set destroyingRef so the animation loop picks it up immediately.
    // startTime is approximate — the loop will read clock.getElapsedTime() for t2,
    // so we piggyback on that by recording Date.now() and offsetting in the loop.
    // Simpler: store a sentinel that loop replaces with real elapsed on first frame.
    destroyingRef.current = { agentId: agent.agentId, slotIndex, startTime: -1 };
    setSelectedAgent(null);
    // After 11.5s all debris has faded — remove from state
    setTimeout(() => {
      setConnectedAgents(prev => prev.filter(a => a.agentId !== agent.agentId));
      connectedAgentsRef.current = connectedAgentsRef.current.filter(a => a.agentId !== agent.agentId);
      destroyingRef.current = null;
    }, 11500);
  };

  // Sync stat spans into label DOM whenever stats change
  useEffect(() => {
    PLANETS.forEach(p => {
      const span = statSpansRef.current[p.id];
      if (!span) return;
      const s = stats[p.id];
      span.textContent = s ? s.primary : '';
      span.style.display = s ? 'inline' : 'none';
    });
  }, [stats]);

  // Keep hoverPosRef in sync
  hoverPosRef.current = hoverPos;

  // All satellite IDs for label refs
  const allSatellites = PLANETS.flatMap(p => p.satellites);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#000008', overflow: 'hidden' }}>
      {/* Transmitting dot keyframe */}
      <style>{`@keyframes txDot { from { left: -6px } to { left: 38px } }`}</style>
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

      {initialPlanetId === 'physiq' && initialSiteId ? <PhysiqCosmosLayoutPreview siteId={initialSiteId} /> : null}

      {/* Planet labels */}
      {PLANETS.map(p => (
        <div
          key={p.id}
          ref={el => { labelsRef.current[p.id] = el; }}
          style={{ position: 'absolute', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, padding: '3px 9px', borderRadius: 20, border: '1px solid rgba(255,255,255,0.1)', backdropFilter: 'blur(6px)', pointerEvents: 'none', whiteSpace: 'nowrap', letterSpacing: '0.04em', fontSize: 10, fontWeight: 500, transition: 'color 0.15s, background 0.15s, border-color 0.15s, opacity 0.2s' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <PlanetIcon id={p.id} size={14} />
            {p.name}
          </div>
          <span
            ref={el => { statSpansRef.current[p.id] = el; }}
            style={{ display: 'none', fontSize: 8, opacity: 0.6, letterSpacing: '0.03em', fontWeight: 400 }}
          />
        </div>
      ))}

      {/* Satellite labels — tiny, only visible when parent planet selected */}
      {allSatellites.map(sat => (
        <div
          key={sat.id}
          ref={el => { satLabelsRef.current[sat.id] = el; }}
          style={{ position: 'absolute', display: 'none', alignItems: 'center', gap: 3, padding: '1px 6px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.1)', backdropFilter: 'blur(4px)', pointerEvents: 'none', whiteSpace: 'nowrap', fontSize: 8.5, fontWeight: 500, letterSpacing: '0.03em', transform: 'translate(-50%, -50%)' }}
        >
          {sat.name}
        </div>
      ))}

      {/* Header */}
      <div style={{ position: 'absolute', top: 14, left: 0, right: 0, display: 'flex', justifyContent: 'center', pointerEvents: 'none', zIndex: 50 }}>
        <div style={{ background: 'rgba(0,0,5,0.7)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 28, padding: '7px 22px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#FFD700', boxShadow: '0 0 10px #FFD700' }} />
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'rgba(255,255,255,0.9)', letterSpacing: '0.14em', textTransform: 'uppercase' }}>Gruveon Cosmos</span>
          </div>
          <div style={{ width: 1, height: 14, background: 'rgba(255,255,255,0.1)' }} />
          <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.06em' }}>
            {PLANETS.length} apps · {CORE_SYSTEMS.length} core systems
            {(() => {
              const agentSec = stats['orbit']?.secondary ?? '';
              const am = agentSec.match(/^(\d+)/);
              return am ? ` · ${am[1]} agent${Number(am[1]) !== 1 ? 's' : ''}` : '';
            })()}
            {(() => {
              const connPrimary = stats['connectors']?.primary ?? '';
              const cm = connPrimary.match(/^(\d+)/);
              return cm ? ` · ${cm[1]} connector${Number(cm[1]) !== 1 ? 's' : ''}` : '';
            })()}
          </span>
        </div>
      </div>

      {/* Per-agent satellite labels — one per connected agent (Pulse or Sense) */}
      {Array.from({ length: MAX_AGENT_SATS }, (_, i) => {
        const agent = connectedAgents[i];
        const isSense = agent?.sourceApp === 'sense';
        const appColor = isSense ? '#a78bfa' : '#34d399';
        const appLabel = isSense ? 'Sense' : 'Pulse';
        return (
          <div
            key={i}
            ref={el => { satAgentLabelsRef.current[i] = el; }}
            style={{
              position: 'absolute', display: 'none', flexDirection: 'column', alignItems: 'center', gap: 2,
              transform: 'translate(-50%, -100%)', pointerEvents: 'none', zIndex: 60,
            }}
          >
            <div style={{
              display: 'flex', alignItems: 'center', gap: 5,
              background: 'rgba(5,5,18,0.92)', backdropFilter: 'blur(10px)',
              border: '1px solid rgba(167,139,250,0.40)', borderRadius: 20,
              padding: '4px 11px', whiteSpace: 'nowrap',
              boxShadow: '0 0 18px rgba(167,139,250,0.30)',
            }}>
              <SatelliteIcon size={18} />
              <span style={{ fontSize: 10, fontWeight: 700, color: '#c4b5fd', letterSpacing: '0.04em' }}>
                {agent?.name ?? 'Orbit Agent'}
              </span>
              <span style={{ fontSize: 7, fontWeight: 700, padding: '1px 5px', borderRadius: 4, textTransform: 'uppercase', background: `${appColor}20`, color: appColor, border: `1px solid ${appColor}40` }}>{appLabel}</span>
              <span style={{ fontSize: 7.5, color: 'rgba(196,181,253,0.4)' }}>· click</span>
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              <span style={{ fontSize: 7.5, color: '#34d399', background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.25)', borderRadius: 10, padding: '1px 7px', display: 'flex', alignItems: 'center', gap: 3 }}>
                <span style={{ fontSize: 8 }}>↑</span> Outgoing
              </span>
              <span style={{ fontSize: 7.5, color: '#22d3ee', background: 'rgba(34,211,238,0.1)', border: '1px solid rgba(34,211,238,0.25)', borderRadius: 10, padding: '1px 7px', display: 'flex', alignItems: 'center', gap: 3 }}>
                <span style={{ fontSize: 8 }}>↓</span> Incoming
              </span>
            </div>
          </div>
        );
      })}

      {/* Legend */}
      <div style={{ position: 'absolute', bottom: 18, left: 18, zIndex: 50 }}>
        <div style={{ background: 'rgba(0,0,5,0.7)', backdropFilter: 'blur(12px)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 12, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ fontSize: 8.5, color: 'rgba(255,255,255,0.2)', textTransform: 'uppercase', letterSpacing: '0.16em', marginBottom: 2 }}>LEGEND</div>
          {[
            { c: '#FFD700', label: 'Gruveon Core (Sun)', glow: true },
            { c: '#f97316', label: 'PhysIQ (ops intelligence)', glow: false },
          ].map(({ c, label, glow }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <div style={{ width: 7, height: 7, borderRadius: '50%', background: c, boxShadow: glow ? `0 0 6px ${c}` : 'none', flexShrink: 0 }} />
              <span style={{ fontSize: 9.5, color: 'rgba(255,255,255,0.35)' }}>{label}</span>
            </div>
          ))}
          {/* Agent bridge legend */}
          <div style={{ marginTop: 2, paddingTop: 5, borderTop: '1px solid rgba(255,255,255,0.05)', display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <SatelliteIcon size={16} />
              <span style={{ fontSize: 9.5, color: 'rgba(255,255,255,0.35)' }}>Orbit Agent — click to explore</span>
            </div>
            {/* Green outgoing line with animated dots */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <div style={{ position: 'relative', width: 36, height: 6, flexShrink: 0, overflow: 'hidden' }}>
                <div style={{ position: 'absolute', top: 2, left: 0, right: 0, height: 2, background: 'linear-gradient(to right, #34d399aa, #34d399)', borderRadius: 2 }} />
                <div style={{ position: 'absolute', top: 0, width: 5, height: 6, borderRadius: '50%', background: '#34d399', boxShadow: '0 0 4px #34d399', animation: 'txDot 1.1s linear infinite' }} />
              </div>
              <span style={{ fontSize: 9.5, color: '#34d399', opacity: 0.7 }}>Outgoing — App asks Orbit agent</span>
            </div>
            {/* Cyan incoming line with animated dots */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <div style={{ position: 'relative', width: 36, height: 6, flexShrink: 0, overflow: 'hidden' }}>
                <div style={{ position: 'absolute', top: 2, left: 0, right: 0, height: 2, background: 'linear-gradient(to right, #22d3eeaa, #22d3ee)', borderRadius: 2 }} />
                <div style={{ position: 'absolute', top: 0, width: 5, height: 6, borderRadius: '50%', background: '#22d3ee', boxShadow: '0 0 4px #22d3ee', animation: 'txDot 1.1s linear infinite 0.55s' }} />
              </div>
              <span style={{ fontSize: 9.5, color: '#22d3ee', opacity: 0.7 }}>Incoming — Orbit agent responds</span>
            </div>
          </div>
          <div style={{ marginTop: 3, fontSize: 8.5, color: 'rgba(255,255,255,0.15)', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 4 }}>DRAG · SCROLL ZOOM · CLICK PLANET OR <SatelliteIcon size={11} /></div>
        </div>
      </div>

      {/* Core system labels — always visible, tiny */}
      {CORE_SYSTEMS.map(cs => (
        <div
          key={cs.id}
          ref={el => { coreLabelsRef.current[cs.id] = el; }}
          style={{ position: 'absolute', display: 'none', alignItems: 'center', gap: 3, padding: '1px 5px', borderRadius: 10, background: `${cs.color}14`, border: `1px solid ${cs.color}35`, backdropFilter: 'blur(4px)', pointerEvents: 'none', whiteSpace: 'nowrap', fontSize: 8, fontWeight: 600, color: cs.color, letterSpacing: '0.05em', transform: 'translate(-50%, -50%)' }}
        >
          {cs.name}
        </div>
      ))}

      {/* Hover tooltip */}
      {hoveredPlanet && hoverPos && !selected && (
        <div style={{ position: 'fixed', left: hoverPos.x + 14, top: hoverPos.y - 36, pointerEvents: 'none', zIndex: 200, background: 'rgba(5,5,16,0.92)', backdropFilter: 'blur(12px)', border: `1px solid ${hoveredPlanet.color}40`, borderRadius: 10, padding: '6px 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <PlanetIcon id={hoveredPlanet.id} size={16} />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>{hoveredPlanet.name}</span>
            <span style={{ ...hoveredPlanet.badgeStyle, fontSize: 8, padding: '1px 5px', borderRadius: 20, fontWeight: 600, textTransform: 'uppercase' }}>{hoveredPlanet.badge}</span>
          </div>
          <div style={{ fontSize: 10, color: hoveredPlanet.color, opacity: 0.8 }}>{hoveredPlanet.tagline}</div>
          <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', marginTop: 1 }}>
            {stats[hoveredPlanet.id]?.primary ?? `${hoveredPlanet.satellites.length} agents · ${hoveredPlanet.features.length} features`}
            {' · '}click to explore
          </div>
        </div>
      )}

      {sunSelected && (
        <SunPanel onClose={() => { setSunSelected(false); camTargetRef.current = new THREE.Vector3(0, 38, 72); camLookRef.current = new THREE.Vector3(0, 0, 0); }} />
      )}
      {selected && !sunSelected && !selectedAgent && (
        <InfoPanel
          planet={selected}
          liveStats={stats[selected.id]}
          onClose={() => { setSelected(null); selectedIdRef.current = null; }}
          onDeploy={selected.id === 'orbit' ? () => setShowDeployModal(true) : undefined}
          extra={
            selected.id === 'physiq' ? (
              <PhysiqIndustryGameSection accentColor={selected.color} highlightSiteId={initialSiteId} />
            ) : undefined
          }
        />
      )}
      {selectedAgent && (
        <AgentBridgePanel agent={selectedAgent} onClose={() => { setSelectedAgent(null); camTargetRef.current = new THREE.Vector3(0, 38, 72); camLookRef.current = new THREE.Vector3(0, 0, 0); }} onDeactivate={handleDeactivateAgent} />
      )}
      {showDeployModal && (
        <DeployModal
          onClose={() => setShowDeployModal(false)}
          onLaunched={(projectId) => {
            setShowDeployModal(false);
            setSelected(null);
            selectedIdRef.current = null;
            // Re-fetch agents and launch animation for the new slot
            fetchConnectedAgents().then(newAgents => {
              const slotIndex = newAgents.findIndex(a => a.projectId === projectId);
              if (slotIndex >= 0) {
                handleLaunchSatellite(newAgents, slotIndex);
              } else {
                setConnectedAgents(newAgents);
                connectedAgentsRef.current = newAgents;
              }
            }).catch(() => {});
          }}
        />
      )}
    </div>
  );
}
