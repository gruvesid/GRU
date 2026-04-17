## Gruveon PhysIQ — Physical & Predictive AI Platform

**Working name**: Gruveon PhysIQ  
**One-line**: Physical+predictive AI co‑pilot that connects Gruveon (Pulse, Sense, Orbit) to the physical world — machines, factories, assets, and environments — for real‑time insight, prediction, and closed‑loop action.

### 1. Vision

Build a **horizontal Physical AI platform** on top of Gruveon that:

- Connects OT/IoT data (sensors, PLCs, robots, cameras) with IT/enterprise data (HR, CRM, ERP) already modeled in **Sense**, signals and conversations in **Pulse**, and workflows in **Orbit**.
- Provides **predictive intelligence** (failures, quality drift, throughput, safety, energy) and **prescriptive actions** (alerts, recommendations, automated workflows) as “agents”.
- Is deployable across multiple industries (manufacturing, logistics, healthcare, smart buildings, energy) with **industry packs** and demo scenarios.

Think of PhysIQ as Gruveon’s equivalent to:

- **Quartic**: industrial DataOps + MVDA for manufacturing quality and yield.  
- **Allie / FactoryGPT**: conversational factory co‑pilot on top of real‑time OT and MES/ERP data.  
- **AWS Physical AI**: continuous loop from physical sensors → cloud intelligence → edge autonomy.  
- **Omniverse Digital Twin services**: optional 3D/digital twin visualisation for high‑value sites (future phase).  

### 2. Relationship to existing Gruveon apps

- **Sense**: PhysIQ uses Sense as the **data foundation** for IT/enterprise tables (employees, tickets, orders, assets, HRMS, CRM) and for unified filters / ER graphs.
- **Pulse**: PhysIQ uses Pulse signals to understand **human and customer context** (escalations, risk, sentiment) around physical incidents or downtime.
- **Orbit**: PhysIQ uses Orbit workflows to **orchestrate actions** (e.g., open ticket, schedule maintenance, notify manager, adjust process parameters via API).

PhysIQ is **not** another vertical app; it is a **cross‑cutting layer** that:

- Adds **“physical context”** (machines, lines, plants, sites, rooms, devices) as first‑class entities.
- Introduces **Physical AI agents** (Factory agent, Building agent, Fleet agent, Lab agent) that can answer and act on questions that span Pulse+Sense+Orbit plus OT data.

### 3. Core value proposition

Across industries (manufacturing, logistics, healthcare, smart buildings, energy), PhysIQ aims to:

- **Reduce unplanned downtime** via predictive maintenance and anomaly detection on assets.
- **Improve yield and quality** using multivariate analysis and continuous process monitoring.
- **Increase workforce and asset productivity** by combining people signals (Pulse) + data signals (Sense + sensors).
- **Provide a natural language “physical co‑pilot”** that can answer “what is happening, why, and what should we do now?” for any line/asset/site.

### 4. Target industries & hero scenarios (high level)

- **Industrial & Manufacturing**
  - Predictive maintenance and failure risk scoring for critical machines.
  - Process & quality drift detection (similar to Quartic’s MVDA / batch MVDA).
  - “FactoryGPT” style agent that explains throughput, bottlenecks, scrap, and root causes.
- **Logistics & Warehousing**
  - Fleet and conveyor reliability, dock/door utilization, SLA breaches, cold‑chain temperature anomalies.
- **Smart Buildings & Campuses**
  - HVAC, occupancy, and energy optimisation; safety & access anomalies.
- **Healthcare & Labs**
  - Lab equipment uptime, cold storage monitoring, OR/ICU environment monitoring, predictive alarms.
- **Energy / Utilities**
  - Substation and grid asset monitoring, transformer / pump health, renewable generation anomalies.

Detailed scenario lists, data examples, and demo storyboards are in `06-SCENARIOS.md` (including **when the app is ready** to rehearse vs. pilot scenarios).

### 5. Research alignment (autonomous systems & embedded AI)

PhysIQ is **industry‑horizontal**; we still learn from **robotics and autonomous‑vehicle** practice (e.g., modular pipelines, perception stacks, edge tiers) and from **embedded ML** (on‑device triage, compressed models). We **do not** ship a ROS runtime or an AV stack; we **abstract** compatible patterns: logical sensor streams, staged “perceive → understand → predict → plan → act (governed)”, and optional edge adapters. See `10-REFERENCE-RESEARCH-AND-PATTERNS.md` for mappings to the IKA **A‑model**, ROS‑style modularity, Jetson‑class vs TinyML edge, and multimodal gaps.

### 6. Document set for PhysIQ (this folder)

This folder will contain phase‑wise, separable documents:

- `00-OVERVIEW.md` (this file): Vision, scope, positioning.
- `01-PRD.md`: Product Requirements Document — user personas, jobs‑to‑be‑done, capabilities, release slices.
- `02-DESIGN.md`: UX and solution design — information architecture, UX flows, high‑level interaction model.
- `03-TECHNICAL-ARCHITECTURE.md`: Technical architecture — data flows, services, infra, AI/ML patterns, edge vs cloud.
- `04-IMPLEMENTATION-PHASES.md`: Phase‑wise implementation plan, milestones, dependencies.
- `05-INDUSTRY-PACKS.md`: Industry‑specific adaptations (manufacturing, logistics, healthcare, buildings, energy).
- `06-SCENARIOS.md`: Detailed demo scenarios and narratives for clients and internal teams.
- `07-TESTING-AND-ACCURACY.md`: Backend validation & accuracy strategy (predictive models, agents, simulations).
- `14-TESTING-SCENARIOS.md`: **E2E testing & demo scenarios** (progress tracker, UI paths, **Scenario 31** Sense→PhysIQ bridge).
- `08-COSMOS-INTEGRATION.md`: How PhysIQ data and agents show up in **Cosmos** as a 3D, game‑like industry view (planets, plants, assets, live operations).
- `09-PROGRESS-TRACKER.md`: Living status and **next development phase** ordering.
- `10-REFERENCE-RESEARCH-AND-PATTERNS.md`: External research (ROS ecosystem, IKA A‑model, edge AI, embedded medical ML) mapped to PhysIQ capabilities and **documented gaps**.
- `11-CONNECTOR-METADATA.md`: Tag / reading metadata contract for **connectors** (edge tier, modality, multimodal‑lite URIs).
- `12-EDGE-RUNTIME-REFERENCE.md`: Edge gateway pattern, smoke tests (`pnpm physiq:edge-smoke`).
- `13-SCENARIO-IMPLEMENTATION-GUIDE.md`: **Physical AI & Predictive AI** — how the app works, scenario→API mapping, UI walkthrough, testing (`pnpm physiq:accuracy`, manual checklist).
- `15-REAL-EXAMPLE-IMPLEMENTATION.md`: Real integrations — batch APIs, MQTT, **Sense → PhysIQ bridge** (CSV in Sense).
- `16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md`: **Phased roadmap** (Phases 1–4 shipped, Phase 4 as MVP; 5–8 next).
- `17-SENSE-PHYSIQ-BRIDGE-DESIGN.md`: **Bridge + readiness** — schema, APIs, `/physiq` Setup card, E2E notes.
- `18-ONBOARDING-WIZARD-UX.md`: **Phase 3 UX** — setup wizard steps, route behavior, and UI test flow.
- `19-3D-LAYOUT-AUTOGENERATION.md`: **Phase 4 MVP** — auto-layout API, persisted positions, Cosmos validation.
- `../Vision-PhysIQ-UI-TEST-GUIDE.md` (repo `docs/Gruveon/`): **Vision + PhysIQ** — single manual UI test entry (with links to scenarios **14** / **19**).

Each file is a **separate phase** in the conversation with stakeholders: PRD → Design → Tech → Implementation → Industry packs → Scenarios → Testing → Progress → Research reference → Connectors → Edge reference → Scenario implementation guide → Roadmap & bridge.

