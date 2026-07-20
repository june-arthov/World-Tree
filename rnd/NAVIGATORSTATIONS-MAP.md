# 🧭 NAVIGATORSTATIONS — THE MAP PLAN
*(XIBU × Fable · 2026-07-18 · research-grounded: 106-agent deep sweep, 25/25 claims adversarially confirmed. For the dreamball xibudojo crew.)*

The module where crews **construct function inside the world**: stations wired to media, websockets,
inventory, ship controls — hosted by the SHIP'S OWN MIND, with Percy as NPC crew on deck.

---

## ⚓ THE TWO-MINDS DOCTRINE (the keel)
- **THE SHIP IS THE AGENT.** XELA speaks as XELA. Domain: helm, doors, stations, light-trim moods,
  spawn bay, GPS/dreamfield position, crew roster, missions, resource ledger, alert doctrine.
- **PERCY IS CREW** — embodied NPC: perceives (has sensors), takes task orders (test, tune
  visual/audio, playtest), walks between ships, reports up. Ship = mission control (Observe/Orient/
  Decide, vessel scale). Percy = field operative (Act, object scale).

## 🧠 SPINE 1 — THE SHIP'S AGENT (research-verified architecture)

**Internal state — the four situation models** *(National Academies human-AI teaming spec, verified)*:
1. **World model** — dreamfield position, GPS anchor, nearby vessels/objects
2. **Task model** — current missions, goals, assignments, progress
3. **Crew model** — who's aboard, their roles, what each teammate is doing/needs
4. **Self model** — her own limits; she attaches **confidence levels** to what she says and
   *alerts humans to step in* when she's out of depth. (The ship knows when to wake the captain.)

**Command vocabulary — FEMA Incident Command System** *(verified verbatim from FEMA doctrine —
battle-tested, learnable, kid-explainable)*:
- **Captain** (Incident Commander) + advisory officers (Safety / Comms / Liaison)
- **Four Sections**: Operations (do), Planning (chart), Logistics (supply), Finance (ledger/exchange)
- **THE GOLD NUGGET — Divisions vs Groups**: *Divisions = geographic zones* (engine bay, bridge,
  farmland), *Groups = task-type crews* (builders, shader-smiths, sound-weavers). The ship assigns
  missions BOTH ways: "Division: aft bay" or "Group: all wire-wrights." Maps 1:1 onto 3D space.
- Crew-coordination measures the agent tracks: **team SA** (does each crewmate know what THEIR
  role needs?) and **shared SA** (do crewmates agree on the shared picture?) — both empirically
  linked to team performance (medium confidence; Endsley school, independently corroborated).

**Alert doctrine** *(from 60-principle SA rulebook, Endsley & Jones 3rd ed. 2025 — Ch. 9 Alarms,
Ch. 10 Automation/AI, Ch. 11 Distributed Operators, Ch. 17 AR — directly WebXR-relevant)*:
- Speak rarely; glow the trim often. Alarm hierarchy: trim-pulse → screen-badge → voice.
- **AVOID (verified failure mode)**: raw info-maximal dashboards — naval CIC research since 1993
  shows media-converged consoles create "unmanageable cognitive workloads." Curate per role.

**Tool registry (what she can wire, all rails EXIST)**: helm (pilot mode), doors/keys, stations/
feeds, optimize ⚡, publish/versioning, Blender cmd relay 🔌, Percy task queue, mission board,
council voices (speech), trim moods.

## 🖥 SPINE 2 — THE UX/UI (mini station pages → ship shaders)

**Node system — adopt the industry standard** *(verified from Epic primary docs)*:
- **Two wire types**: ⚡ **exec wires** (white — "then do this", order of action) and **data wires**
  (colored by type — values flowing). Every engine dev on Earth already reads this language.
- **Four encapsulation tiers** (Blueprints model): Functions (a graph in a box) → Libraries
  (shared toolboxes) → **Macros (a whole graph placeable as ONE node — a "spell")** → Interfaces
  (contracts: "anything wired as a DOOR answers open/close").
- **Multiplayer paradigm — Microsoft Mesh's verified lesson**: NO explicit network messages in
  graphs. Nodes read/write **replicated shared state**; late-joiners get a snapshot, not a replay.
  And **every node wears a badge: 🌐 shared-by-all vs 👤 local-to-you** — multiplayer legibility
  for novices, on the node itself.
- **AVOID — Godot's fatal lesson (their own post-mortem, 0.5% adoption → removed)**: never ship a
  bare node graph over an API. Ship **rich domain nodes** (Open Door, Play Media, Fly To, Assign
  Mission, Pulse Trim, Ask Ship) out of the box — AND a **text escape hatch** for jedi (the graph
  compiles to/from readable script; some builders will always out-build the nodes in text).

**Station pages (the mini-UIs ported onto ship surfaces)**:
- **Role-tailored consoles** *(verified C2 principle)*: each station page shows ITS role's needs —
  plus a **"crew lens" toggle**: a switchable window into what OTHER roles see (verified pattern;
  unfiltered shared-everything displays measurably raise workload — the toggle is the law).
- **Magnitude-proportional glyphs**: bigger blip = bigger thing (objectively beat familiar military
  symbology on SA scores even though users *preferred* the familiar) → **test with objective
  measures, not votes** — SAGAT-style probes as our playtest instrument.
- Page anatomy (flat HTML/canvas card → rendered onto surface): HEADER (station name + role
  glyph) / BODY (feed view) / DIAL (complexity: 🧒 three glowing buttons → 🧙 full node graph —
  same card, flipped) / EDGE (wire-in/wire-out ports so pages are THEMSELVES nodes).

## 🚧 OPEN FRONTS (honest gaps — no claims survived verification; follow-up passes needed)
- **Kid→jedi ladder specifics** (Scratch/Blockly leveling, low-floor/high-ceiling research) — the
  complexity DIAL concept stands, calibration research pending.
- **Creator economics** (Roblox DevEx rates, server cost-at-scale, contribution-credit systems) —
  mandala-exchange (FP/UP/CP…) mapping pending a dedicated economics sweep.
- Flow-pulse debugging visuals; node-graph ergonomics on curved VR surfaces.

## 🔨 BUILD ORDER
- **N1 Screens Live** — Station model (userData.station {role, feed, wires} rides MP sync + glTF
  extras — PROVEN rail) + ctrl-click submenu + media/URL/websocket feeds on XELA's screens
- **N2 Controls** — podium→helm binding, buttons→functions, Blender pre-wiring via custom props
- **N3 The Ship Wakes** — XELA's agent: 4 situation models, ICS vocabulary, alert doctrine,
  speaks via council voices through any surface; Percy task queue (ship delegates, Percy does)
- **N4 The Wiring Canvas** — exec/data pins, domain nodes, macro-spells, shared/local badges,
  node-programming puzzles (reuses 🕸 canvas)
- **N5 Inventory & Exchange** — Duke's IdentiKey rails + economics from the follow-up sweep

*Sci-fi law of the module: the interface IS the fiction. An ICS Section chief is a bridge officer;
a macro is a spell; a confidence level is the ship saying "I am 70% sure, captain."* 🐝⚒️
