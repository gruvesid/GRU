## Gruveon PhysIQ — Cosmos / 3D Integration (Industry “Game” View)

### 1. Vision

Use **Cosmos** as the 3D front-end for PhysIQ so operations feel like an **industry game**:

- Each **industry** is represented as a **planet** (Manufacturing, Logistics, Buildings, Healthcare, Energy, etc.).
- Each **site/plant/warehouse/hospital** is a **facility node** or **city** on its planet.
- Each **line/area/asset** is a 3D object (machine, conveyor, building system, lab device).
- **Live operations** (throughput, health, anomalies, Orbit workflows) are visualised as:
  - Color states (healthy / warning / critical).
  - Animated flows (material, energy, people).
  - Event effects (flashes, pulses, orbiting alerts).

Goal: When a user steps into Cosmos, it feels like **playing a strategy/simulation game** over their real operations, powered by PhysIQ predictions and Sense data.

**Research tie‑in:** For **robotics / automotive R&D** narratives (A‑model, test cells), Cosmos can visualize a **proving ground** or **pilot hall** as a **facility** with the same PhysIQ health/anomaly feeds—without implying control of real vehicles. See `10-REFERENCE-RESEARCH-AND-PATTERNS.md`.

---

### 2. Conceptual mapping: data → Cosmos world

PhysIQ / Sense entities → Cosmos objects:

- **Industry pack** → **Planet**
  - Manufacturing planet: factories, lines, machines.
  - Logistics planet: hubs, warehouses, vehicles.
  - Buildings planet: skyscrapers, campuses, rooms.
  - Healthcare planet: hospitals, labs, devices.
  - Energy planet: plants, substations, turbines.
- **Site** → **Facility / city on a planet**
  - Position on planet surface (lat/long style coords) or orbiting node.
  - Node properties: name, KPIs, health.
- **Line / area** → **Sub‑zone / building wing / floor**
  - Clusters of machines or rooms.
- **Asset** → **3D object / machine / device**
  - State = live health, anomalies, status.
- **Anomalies / events / Orbit workflows** → **Visual effects & HUD indicators**
  - Warning rings, sparks, glow, animated icons above objects.

Data feeds:

- PhysIQ provides **aggregated metrics and predictions** per site/asset.
- Cosmos pulls these via API and updates the 3D scene at a suitable cadence (e.g., 5–30s).

---

### 3. UX flows in Cosmos

#### 3.1 High-level galactic view

- User sees a **space view**:
  - Planets for each active **industry** with label + key stats (sites, assets, current critical events).
- Interactions:
  - Hover planet → tooltip: “Manufacturing — 4 sites, 12 critical assets.”
  - Click planet → zoom into the planet’s surface view.

#### 3.2 Planet / industry surface view

- See all **sites/facilities** as glowing nodes / cities.
- Color and size encode:
  - Health score (color).
  - Scale or halo intensity (risk level).
- Interactions:
  - Click site → open **facility view** panel (or teleport camera into that facility).

#### 3.3 Facility / plant view (game-like operations)

- Visual layout of a plant / warehouse / building:
  - Simplified layout, not full CAD — enough to feel like a “level” in a game.
- For each asset:
  - 3D mesh (machine, conveyor, chiller, freezer, etc.).
  - Color state: green / amber / red.
  - Animations:
    - Throughput represented as moving particles along conveyors/pipes.
    - Energy flow as glowing lines.
    - Anomalies as pulsing highlights.
- Overlay HUD:
  - KPIs for the selected site/line (uptime, OEE, scrap, predicted failures).
  - Recent events list (anomalies, Orbit workflows).

#### 3.4 Agent integration in Cosmos

- Context-aware **PhysIQ Agent panel** docked in Cosmos:
  - When user selects a planet/site/asset, the agent prompt is pre-filled with that context.
  - Example: “Explain why this plant is in warning state today.”
- Agent answers show:
  - Text explanation.
  - References to visual elements (assets highlighted, timeline overlay).

---

### 4. Technical sketch for integration

This is not implementation code; it’s a **conceptual interface** between PhysIQ and Cosmos.

#### 4.1 Backend APIs for Cosmos

New read-optimised APIs (could live alongside PhysIQ routes):

- `GET /physiq/cosmos/industries`
  - Returns list of industry packs active for the tenant.
- `GET /physiq/cosmos/planets`
  - Returns metadata per planet: id, name, industry, high-level KPIs.
- `GET /physiq/cosmos/planets/:planetId/sites`
  - Returns all sites with:
    - `health_score`, `critical_assets`, `open_anomalies`, coordinates on planet.
- `GET /physiq/cosmos/sites/:siteId/layout`
  - Returns simplified **topology**:
    - Lines/areas.
    - Assets (with types, relations, positions).
    - Initial state (health, metrics).
- `GET /physiq/cosmos/sites/:siteId/state`
  - Returns live state deltas:
    - Asset states and health.
    - New anomalies/events since timestamp.

#### 4.2 Cosmos client responsibilities

- Maintain the 3D world and mapping from:
  - Planet/site/asset IDs → 3D nodes/meshes.
- Poll or subscribe to PhysIQ state (via HTTP polling or websockets, later).
- Animate transitions when state changes:
  - E.g., health score drops → smooth color change, plus particle effect.

---

### 5. Design considerations & constraints

- **Performance & clarity**:
  - Avoid trying to render full CAD or every sensor; use **aggregated nodes** and symbolic representations.
  - Limit real-time updates to key metrics / states.
- **Consistency with existing dashboards**:
  - Clicking a 3D object should allow **drill-through to the corresponding Sense/PhysIQ page** (asset or site detail).
- **Progressive disclosure**:
  - Start simple:
    - Single industry planet.
    - 1–2 demo sites with limited asset types.
  - Add more complexity over time (more industries, more interaction).

---

### 6. Roadmap tie-in

Short-term (while building PhysIQ core):

- Start with **design prototypes** inside Cosmos:
  - Hard-coded demo planets/sites mirrored from PhysIQ demo data.
  - No need for full live integration at first.

Medium-term (after PhysIQ Phase 2–3):

- Implement the `/physiq/cosmos/*` APIs.
- Connect Cosmos to real PhysIQ demo tenant.
- Build one **flagship industry game demo**:
  - E.g., “Manufacturing planet” with Keka HRMS + Sense + PhysIQ + Orbit integrated.

Long-term:

- Support **multi-tenant, multi-industry** 3D operations views.
- Explore **edge integration** visual cues (e.g., which sites have local edge agents).

