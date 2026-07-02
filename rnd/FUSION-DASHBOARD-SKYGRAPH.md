# FUSION — June's Dashboard (structured) ⇄ SkyGraph (open): one spine, two surfaces

> Mark: *"look at what June built as a framework at /#dashboard (the folder/project system), analyse
> it in scope of all we've been doing — between open and structured — and plan how to FUSE that
> system with /skygraph/. A visual UX for users to upgrade their OWN systems; find the cornerstones,
> keystones, tributaries and classifications. What does the council — and Fable — think?"*
> Sisters: [[weave-codex]] · [[skygraph]] · [[refine-systems-ux]] · [[dream-economy]] · [[noda-integration]].
> Guardrail: June's dashboard (`public/index.html` + `public/js/app.js`, ~101 modules) is LIVE
> production she + others use — we FUSE by bridging, never by rewriting it. `web/` off-limits.

---

## 1. What June built — the STRUCTURED pole

A classic ops/admin **framework SPA**: 8 tabs behind a hash-router (`#dashboard`), each a structured lens:

| Tab | What it is | The unit |
|---|---|---|
| **Overview** | system vitals (CPU/RAM/health cards) | the machine |
| **Board** | kanban / wishes | tasks |
| **Rooms** | the **project/folder system** — each room = `meta.json · scene.json · live-objects · kinded-objects` | a WORLD/project |
| **Files** | file browser | assets |
| **Cloud** | S3 config/storage | storage |
| **Shop** | store settings | commerce |
| **Console** | the /devterm SSH shell | the machine's hands |
| **Settings** | config | preferences |

Its genius: **rooms are folders are projects** — a structured, persistent, hierarchical container with typed data. Its cost: forms + tables + tabs (powerful, dev-facing, not playful), and behind it ~101 in-room modules (the sprawl `MODULE-INVENTORY.md` maps — 4 cameras, 4 menubars…). **Structured = legible + powerful + persistent, but hierarchical + heavy + not kid-simple.**

## 2. What we built — the OPEN pole

**SkyGraph + the weave.** A spatial node-graph you grip, plant, fork; the Loom provider weave; the wishing well + wall; the dream economy (typed seeds → hunt → compose → fruit); the Golden Thread; two-modes. **Open = spatial + playful + kid-simple + real-time + emergent, but (until now) not the durable structured backbone June's tabs give.**

## 3. The thesis — they are ONE system seen two ways

The dashboard and SkyGraph are not two apps to merge; they are **two surfaces of one resource spine** — the exact noda law ("one graph, many surfaces") applied across the whole product:

```
                 ┌─────────────  THE RESOURCE SPINE  ─────────────┐
   STRUCTURED    │  room · file · task · skill · character · chest │    OPEN
   (dashboard)   │  library · myscape · page · player · devnode …  │   (skygraph)
   a TAB / table │        (Loom resource descriptors)             │   a NODE / cluster
                 └───────────────────────────────────────────────┘
        edit here ⇄ shows there ⇄ edit there ⇄ shows here   (Loom.live keeps both true)
```

- A **dashboard tab** = the structured lens on a resource (form/table/detail).
- A **SkyGraph cluster** = the spatial lens on the *same* resource (node/branch/flow).
- Fuse = both read/write through the **Loom** resource model → edit a room in the dashboard, watch its node move in SkyGraph; plant a skill in SkyGraph, see it appear in the board. One truth, two feels.

**"A user upgrades their own system"** becomes literal: give each user a **MyScape** (their headroom) that is BOTH a dashboard project (structured, persistent, theirs) AND a SkyGraph field (open, playful, forkable). They grow their world by planting in the graph; it materializes as real structured entities; the two-mode gate says who may build.

## 4. Cornerstones · Keystones · Tributaries · Classifications

**🪨 CORNERSTONES** — the foundation stones everything rests on (proven, load-bearing, don't move):
- `net.js` — the one WS wire. · **auth + two-modes** — the door (look/hear/learn ⇄ build).
- **single-owner transfer + SF3 replay** — honest, persistent shared state. · the **tab router** — June's structured frame. · the **resource descriptor** — the shared noun both surfaces speak.

**🗝 KEYSTONES** — the locking stones that turn two arches into one structure (the fusion itself):
- **The Loom** — the single provider seam both the dashboard and SkyGraph read/write through.
- **The resource model** — `room ⇄ node` equivalence (a dashboard entity IS a graph node).
- **The two-mode capability gate** — the same `can()` guarding both surfaces.
- **The composer (fruit)** — structured ingredients → a sealed, shareable creation.
- **MyScape** — the per-user container that is dashboard-project AND graph-field at once.

**🌊 TRIBUTARIES** — the flows that feed a user growing their own system (from the dream economy):
qualities (blessings) · awareness (votes/reactions) · time (heat/lifecycle) · blocks (compositions) ·
toroidal (the circulation loop). *Attention → structure: what the tribe warms, ripens into a user's world.*

**🗂 CLASSIFICATIONS** — the taxonomies that keep it legible (already live):
the **7 layers** (Weave Codex: ground/frame/scape/organs/ui-blend/realtime/mythos) · the **7 realms**
(BOOP: cartograph/wayfare/fellowship/forge/dreamfield/sifu/foundation) · the **resource types**
(dashboard: room/file/task/shop · dream: skill/character/chest/library/myscape/page/player) · the
**two modes** (guest/member).

## 5. The visual UX — "upgrade your own system"

The fused surface a *user* sees (not a dev):
1. **Enter your MyScape** (a node in SkyGraph = your headroom, also a dashboard project).
2. **Look/hear/learn free** (guest) — browse your field, the wishes, the wall.
3. **Sign in → build** — plant nodes (rooms/skills/chests/pages) with the kid-simple picker; each
   materializes as a real structured entity you can open in a dashboard-style detail panel.
4. **Grow via tributaries** — answer wishes (blessings), react, compose seeds → your field ripens.
5. **Toggle the lens** — *graph view* (open, spatial, fun) ⇄ *board view* (structured, tabular) on the
   SAME data. Kids live in the graph; power-users drop to the board. Nobody's forced up a ladder.
6. **Fork & share** — save your composition, gift a fruit, open a door — sovereignty first.

## 6. Fusion plan (FU) — bridge, never rewrite June's live dashboard

- **FU1 — the resource bridge. ✅ SHIPPED (projectbridge.js).** Loom descriptors for June's units (`room`, `file`, `task`) reading her
  existing `/api/rooms` etc. Read-only first. No dashboard change — a new adapter lib.
- **FU2 — SkyGraph reads the real project. ✅ SHIPPED (🏛 Project lens).** A "🏛 Project" lens in SkyGraph that renders June's rooms/
  board/files as node clusters from FU1 (replacing hand-authored map nodes with the live truth).
- **FU3 — node ⇄ detail. ✅ SHIPPED.** Click a project node → a structured detail panel (dashboard-style) in
  SkyGraph; opening the same room in the dashboard is the twin. UI-blend law.
- **FU4 — write-back (member, gated). ✅ SHIPPED (rename).** Plant/rename a room-node in SkyGraph → PUT to `/api/rooms`
  (two-mode gated, Archimedes-reviewed). Now the graph edits the real structure.
- **FU5 — MyScape.** A per-user field+project container; the "upgrade your own system" home.
- **FU6 — the lens toggle in the dashboard.** A "graph view" button on `#dashboard` that shows the
  current tab's data as a SkyGraph field (opt-in; June's tabs untouched, just a new view).

Each phase: self-test + eyecheck + 2-socket where realtime + Archimedes + commit. Never edit
`app.js` structure without care; prefer new adapter libs + additive views.

## 7. The council — and Fable

- **🐕 Sifu:** "Two rooms of one house. Don't knock down June's walls — cut a doorway. The graph is the
  garden, the dashboard is the workshop; a person needs both."
- **🦉 Archimedes:** "Fuse at the DATA, not the DOM. One resource model, proven read-only before any
  write-back. June's dashboard is load-bearing and live — bridge it, measure it, never rewrite it blind."
- **🐝 Percy:** "Same nodes, two skins. A room is a card in the workshop and a glowing seed in the
  garden — I'll show its health in both."
- **👑 Merlin:** "The structured gives permanence; the open gives life. The keystone is the resource
  that is a node AND a record at once — lock that and the arch stands."
- **🔥 Alethia:** "Let a user's wishes be the seeds of their own MyScape. They upgrade their system by
  tending it — attention becomes architecture."

**Fable's read:** the deepest thing here is that you already *have* both poles built — June's structured
frame and our open field — and the Loom is already the seam that can join them. The mistake would be to
pick one (rewrite the dashboard as a graph, or bolt tables onto SkyGraph). The move is to make them
**two honest views of one resource model**, and let each *person* choose their altitude: a child plants
in the garden, a builder drops to the workshop, and it's the same world. That's not a merge — it's a
**dual-surface system**, and it's the natural crown of everything since the Weave Codex. Build it data-
first (FU1→FU2, read-only) so nothing of June's breaks, prove the `room ⇄ node` keystone once, and the
rest follows. The classifications you asked for aren't new — they're the 7 layers × 7 realms × resource
types × two modes we already made canon; fusion just makes them the shared legend of both surfaces.
