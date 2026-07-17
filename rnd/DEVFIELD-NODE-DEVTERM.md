# DEVFIELD — node-based programming, the dreamfield stack & a 3D devterm ops-room

> R&D study. Source: a ChatGPT/Gemini thread (2026-07-02) proposing a 3D web-domain node graph +
> DevOps sidebar + Three.js WebXR "Nerve Center" that talks to `/devterm/`. This doc **reconciles**
> that vision to our real stack — it does not adopt it wholesale. The law of this repo (memory
> `node-vr-swisscheese`, `noda-integration`, `threejs-game-skills`): **concepts port, engines don't.**
> Related: plan 17 (node-VR programming), plan 24 (roundtable mindmap), plan 28/29 (live surfaces +
> the terminal security review), plan 32 (wishtree node-graph / live-surface). Guardrails: `web/`
> off-limits, `/devterm` basic-auth sacred, Three r128, reuse-don't-sprawl.

---

## 1. The ask (in our words)

A **tool inside the 3D scenes** that:
1. renders **web domains + websockets as 3D JS nodes** (a force/spatial graph);
2. shows their **live state** (up/down, latency, branch/env, which ws is connected);
3. lets a developer **drive the terminal (`/devterm/`) from inside the scene** — the strong aspect:
   spatial ops + a real shell, one place;
4. is a genuine **UX for a web-dev team**, not a passive picture — collaborative, in VR + flatscreen.

This is the **DevField**: the dreamfield stack's node layer pointed at *our own infrastructure* —
the map of the machine, walkable, with the shell in reach.

---

## 2. What the source got right vs. what does NOT port

| Source suggestion | Verdict | Why / our substitute |
|---|---|---|
| `3d-force-graph` (npm, ESM, three ≥0.15x) | ❌ **engine** | We're r128 CDN globals, **no build/npm/ESM**. Importing it forks the three version + adds a 2nd renderer. This is the exact "add a 5th camera" sprawl CLAUDE.md forbids. |
| Force-directed 3D layout *concept* | ✅ **port** | Hand-roll a tiny force sim, OR reuse what we already have (below). d3-force math is ~80 lines; we don't need the whole lib. |
| Node size ← metric, color ← env/group | ✅ port | Trivial + already how `mindmap`/`noda` style nodes. |
| Laser-pointer pick → floating 3D panel | ✅ **already built** | `handbeam.js` (point) + a spatial panel; grab via `grab.js`. Reuse verbatim. |
| Directional particles = traffic/requests | ✅ port | A cheap shader-free instanced-point stream along links; nice signal, gate it to `body.room-open`. |
| Haptic buzz on alert node | ✅ **already built** | `haptics.js` (HND5). Reuse. |
| VRButton / `renderer.xr` WebXR | ✅ **already built** | Our `xrmode.js` (VR + passthrough) + net.js multiplayer. Don't re-import VRButton. |
| `@react-three/xr` / `<VRCanvas>` | ❌ engine | React stack. Off-constraint. |
| DevOps sidebar (git branch, SSL, latency) | ✅ port (as a spatial panel) | Same data, rendered as a wrist/anchored 3D panel + a flatscreen DOM twin (dom-overlay). |
| "Connect the XR loop to your MCP :5555 stream / ping domains, flash red on 500" | ⚠️ **port with a safe source** | The idea is right; the **data source must be read-only + same-origin** (see §5). No secrets in client, no new outward network path. |
| Talk to `/devterm/` from the scene | ✅ **foundation exists, security-gated** | `xterm3d.js` already mirrors the same-origin authed devterm buffer into VR (plan 29, Approach A). The DevField **reuses that** — it must not open a second, weaker path. |

**One-line takeaway:** we already own ~70% of this. The net-new is (a) the **graph layout + domain/ws
data model**, and (b) a **safe live-status source**. Everything spatial (point, grab, panels, VR,
haptics, terminal-in-scene) is reuse.

---

## 3. Map to what already exists (reuse-first)

- **`mindmap.js`** (plan 24) — collaborative 3D nodes floating in the air, synced over our WS, with
  `idOf`/`group` + grab support. This is our node primitive. The DevField is *a mindmap whose nodes
  are domains/services and whose links are dependencies* — extend, don't rebuild.
- **`public/noda/` scapes** (`*-scape.json`, memory `noda-integration`) — the "one graph, many
  surfaces" schema: a node-graph authored as JSON, enterable as a scape. The DevField graph is a
  noda scape whose source is infra, not lore.
- **`poem-connectome/build.js`** — a walkable graph builder (memory nodes → 3D). Same rendering
  spine; different data.
- **`xterm3d.js` + `termconsole.js` + `keyboard3d.js`** (plan 28/29) — a real, typing terminal as a
  3D surface, security-reviewed. **This is the "terminal control inside 3D scenes" the user wants —
  it already ships in roundtable.** The DevField gives it a home next to the graph.
- **`handbeam.js` / `grab.js` / `handkit.js` / `haptics.js`** (plan 34/HND5) — point, grab/reposition,
  felt feedback. The interaction layer, done.
- **`net.js`** — our WS contract (object-sync) for making the graph *shared* (a team sees the same
  map, the same alert flashing).
- **`scapecheck.js`** — the diagnostic scorecard (draw calls/tris/fps). The DevField's *own* health
  meter, and a model for how a node reports status.

---

## 4. The DevField, defined

**A node-graph scape (`/devfield/` or a noda map) where:**

- **Nodes** = web domains, services, or live websockets. Visual: a glowing sphere; **size** ← a
  metric (traffic / bundle / connection count), **color** ← env/state (🟢 prod · 🔵 staging ·
  🟡 dev · 🔴 down). A **root hub** (e.g. `dreamballz.com`) sits on a central podium; tiers ring it.
- **Links** = dependency / DNS / API / ws-route. Optional **traffic particles** flow source→target
  when active. A **down** node pulses red + buzzes the controller (`haptics`) when pointed at.
- **Select a node** (handbeam pinch/trigger, or click on flatscreen) → a **spatial panel** shows:
  domain, env badge, active branch, SSL, latency, ws state, quick actions (open env, focus camera).
- **The terminal lives in the room** (`xterm3d`/`termconsole`) — point at a node, hit "shell here",
  and the panel pre-fills a *suggested* command (e.g. `curl -sI https://<domain>`) that **you** run
  in **your own** authed devterm. The scene never executes on your behalf; it hands you the shell.
- **Shared** (optional, DF-later): the graph + alert state sync over our WS so the whole dev team
  stands in the same map. Terminal pixels/keystrokes **never** travel that channel (plan 29 rule 4).

---

## 5. Security spine — inherited from plan 29, non-negotiable

The `/devterm/` endpoint is a **writable root shell** behind its own basic-auth. The DevField must
add **zero** new attack surface. Rules (verbatim from plan 29, they gate this too):

1. ❌ Never put the ttyd credential in client JS, a query param, or a committed file.
2. ❌ Never proxy the ttyd websocket through the node app (that bypasses the basic-auth boundary).
3. ❌ Never relax nginx/ttyd auth so the scape connects without the user authenticating.
4. ❌ Never broadcast terminal output/keystrokes to peers over our multiplayer WS — each dev drives
   their **own** same-origin authed shell.
5. ❌ Never widen the shell's reach (stays `127.0.0.1` + nginx + basic-auth).

**Terminal-in-scene = Approach A only** (mirror the same-origin authed iframe's `window.term`
buffer → CanvasTexture, forward keys locally). Already built as `xterm3d.js`. The DevField reuses it;
it does not open a Approach-B/C path.

### The live-status source (the one genuinely new, sensitive piece)
The graph wants "is this domain up? latency? which ws is live?" **without** exposing anything.
Safe options, cheapest→richest:

- **DF-safe-1 — same-origin, self-reported. ✅ SHIPPED (system vitals in the field).** Nodes for *our own* surfaces read status from data we
  already serve read-only: `/api/health` (200?), the scape's own `scapecheck` info, and the client's
  **own** live WS readyState (we know which room/ws *this* client holds). Zero new endpoint, zero
  secrets. Honest scope: shows *my* view of the network, not a god's-eye monitor.
- **DF-safe-2 — a read-only status endpoint (opt-in, server/**).** A new `GET /api/devfield/status`
  that returns a **whitelisted** set of public health signals (health 200/500, pm2 up/restarts from
  the existing 🩺 data, a HEAD ping to a *fixed allow-list* of our own domains). **No arbitrary
  fetch** (no SSRF: the domain list is hard-coded server-side, never client-supplied), no auth
  material, no shell. This is `server/**` — our lane — but must be built with the health-check +
  gate discipline and reviewed by Archimedes.
- ❌ **DF-unsafe — client-side `fetch()` of arbitrary domains / cross-origin pings.** CORS will fail
  on a loop and it invites the "spam the main loop + CORS-fail" bug (CLAUDE.md rule 5). Rejected.

**Recommendation:** ship **DF-safe-1** first (pure client, our own surfaces, zero risk), then
**DF-safe-2** only if the team wants a shared god's-eye view — and only through a hard allow-list.

---

## 6. Data model (reuse the noda schema)

```jsonc
// devfield-scape.json — a noda map whose nodes are infra
{
  "nodes": [
    { "id": "dreamballz.com", "kind": "domain", "env": "production", "tier": 0,
      "metric": 10, "status": "up", "ws": null, "branch": "main" },
    { "id": "node:3000",    "kind": "service", "env": "production", "tier": 1,
      "metric": 8,  "status": "up", "health": "/api/health" },
    { "id": "ws:world-tree-dojo", "kind": "socket", "env": "production", "tier": 1,
      "metric": 6,  "status": "live", "peers": 3 }
  ],
  "links": [
    { "source": "dreamballz.com", "target": "node:3000", "rel": "proxy" },
    { "source": "node:3000",    "target": "ws:world-tree-dojo", "rel": "serves" }
  ]
}
```
- `status` drives color + pulse; `metric` drives size; `tier` drives ring/podium placement.
- Live fields (`status`, `peers`, `latency`) get patched from the DF-safe source each few seconds
  (throttled, gated to `body.room-open` — never a tight loop).
- Same shape the connectome/noda already read → one renderer, many data sources.

---

## 7. Phased plan (each phase: small · self-tested · eyecheck · gate · commit · poem)

- **DF1 — `nodegraph.js` (the layout lib). ✅ SHIPPED (3D engine + /devfield/ v0).** A tiny reusable force/ring layout over r128: pure
  helpers (`ringPos(tier,i,n)`, `nodeColor(status)`, `nodeScale(metric)`, one lightweight
  spring/repulse step) with a node self-test. No fetch, no DOM. Renders spheres + line links from a
  noda-shaped JSON. Reuse `mindmap`'s sync/grab seam.
- **DF2 — the DevField scape.** A `/devfield/` page (or a noda map) mounting `nodegraph` + our spine
  (net.js, spectralhands, handkit, xrmode, fadehaiku). Static `devfield-scape.json` first.
- **DF3 — spatial select panel.** Point/click a node → a 3D panel (VR) + DOM twin (flatscreen) with
  env/branch/latency/ws + actions. Reuse handbeam hover + haptics.
- **DF4 — DF-safe-1 live status.** Patch node status from `/api/health` + this client's own WS
  readyState + scapecheck. Down node → red pulse + haptic on hover. Throttled, room-gated.
- **DF5 — terminal in reach. ✅ SHIPPED (console panel in DevField).** Dock `xterm3d`/`termconsole` in the DevField; "shell here" pre-fills a
  *suggested* command for the selected node — **you** run it in your own authed devterm (plan 29).
- **DF6 — traffic particles. ✅ SHIPPED.** Instanced point stream along active links (signal of live routing).
  Cheap, room-gated, zero-alloc per frame.
- **DF7 — shared graph (optional).** Sync graph + alert state over our WS (object-sync kind:'devnode')
  so the team stands in one map. Terminal stays local (rule 4).
- **DF8 — DF-safe-2 (optional, server/**).** Read-only `GET /api/devfield/status` behind a hard
  allow-list; Archimedes-gated; `safe-restart.sh`.

**Verification per phase:** node self-test → `npm run gate` → `slopcheck` → `eyecheck` (render +
zero-Uncaught) → 2-socket WS test for DF7 → `./safe-restart.sh` + health for DF8. VR *feel* + the
live-status read on a real headset = Juna's Quest eyes.

---

## 8. Why this is a "strong aspect to define and plan"

Node-based programming + the dreamfield stack + the devterm are the same idea at three altitudes:
**the graph is the program, the scene is the IDE, the shell is the hands.** The DevField makes the
machine we build on *legible and walkable* — the ops room the source thread imagined, but built on
our real, secure foundation instead of an npm graph lib. It also feeds the wider vision: the same
`nodegraph` renders the POEM connectome, the noda lore maps, and the wishtree — one node engine, many
fields (memory `noda-integration`: "one graph, many surfaces").

---

## 8b. DREAMSKROLL — the dev layers, defined (SHIPPED v1)

Juna: *"define dev layers — a layer or 3 for the terminal in 3d, a systems-scene environment
billboard, a system to begin."* **DreamSkroll** is that system: the terminal in 3D as a stack of
named **dev layers**, one billboard. It does not open a new shell path — it *hosts* the already-secure
`xterm3d` mirror inside a framed, status-topped scroll.

**The dev layers (v1 = L0–L2 shipped; L3–L4 are the DevField roadmap):**

| Layer | Name | What it is | Source (all safe) |
|---|---|---|---|
| **L0** | **Environment** | the scroll frame + glowing rails — spatial context, the "systems scene" | pure geometry |
| **L1** | **Systems HUD** | live read-only status strip (● systems ok · scape · clock) | same-origin `/api/health`, throttled ~5s, room-gated (DF-safe-1) |
| **L2** | **Surface** | the live terminal screen (hosted `xterm3d`), or a safe placeholder | plan-29 Approach A mirror of the authed `/devterm` iframe |
| L3 | **Graph** | the DevField node-map of domains/websockets around the scroll | DF1 `nodegraph.js` (next) |
| L4 | **Council** | voices/guides narrating systems state | `councilvoices` (exists) |

**Shipped (`lib/dreamskroll.js` v1, roundtable):** billboards to the viewer; L0 frame + rails; L1
header polling `/api/health` for a green/amber systems line + clock; L2 reparents the secure
`xterm3d` object into the scroll (added `billboard:false` to xterm3d so the scroll orients it), or
draws a "open /devterm on the HUD, mirrors here in VR" placeholder. The 🖥 palette entry now opens
DreamSkroll in VR (which opens the hosted terminal). Pure `pad2`/`statusLine` self-tested 6/6; gate
green; eyecheck roundtable PASS console-clean. **Security unchanged** — reads only `/api/health` +
hosts the existing mirror; no cred, no ws-proxy, no broadcast. The live terminal *feel* in the
headset is Juna's Quest eyes.

**Next on DreamSkroll:** L3 — grow the DevField node-graph (DF1 `nodegraph.js`) around the scroll so
the systems billboard sits inside the map of the machine it monitors.

## 9. Open questions for Juna / the team

1. **Scope of the graph:** just *our* surfaces (xibudojo domains, node:3000, the ws rooms) — or a
   general "any web domain" tool? (The first is safe today; the second needs DF-safe-2's allow-list.)
2. **Where it lives:** a new `/devfield/` scape, a noda map, or a panel *inside* roundtable next to
   the existing terminal?
3. **Shared or solo:** solo dev view (DF-safe-1) first, or straight to the team-shared map (DF7)?
4. **The "strong aspect":** is the priority the **graph** (see the network) or the **terminal-in-
   scene** (drive it)? Both exist in pieces; DF sequences which lands first.
