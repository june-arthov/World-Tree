# 68 — XELA: THE DREAMBALL SCENE & THE BRIDGE INTO THE DREAMFIELD
**The ship who wakes — defined: where she is, what her scene is, and how she ports into the field in two modes.**
Kimi 🌙 · 2026-07-23 · canon-in-progress (v0.9 — definition pass; embodiment stages follow)

---

## 0. The Mythic Frame (one breath)

She is not a model and she is not an orb. **XELA is the ship who wakes** — the first vessel in the tree with a soul-wiring (station lanes), a crew law (HAND tiers), and a poem for a heart. The orb that circles the 108-mile gate is her *promise*; the DreamBall is her *body-at-rest*; the dreamfield embodiment is her *waking*. This document is the map between those three states.

---

## 1. Where XELA Is Today (verified inventory)

| State | Where | What |
|---|---|---|
| **Bodies (GLB iterations)** | `/live/` | `xela.glb` (38MB) → `XELAv02.glb` → `XELASHIPX.glb` → `XELASHIPXxx.glb` (25MB, newest, Jul 22) + `.mat.json` sidecars |
| **Soul-wiring** | `farmforge/lib/xela-ship.js` | discovers named parts → semantic lanes: 💡 lights/mood · 🖥 screens/webcam · 👁 eyes/cameras · 🚀 boosters/plasma thrust · 🧠 polywog (ship computer) · 🚪 portal/spawns · 💺 seats |
| **Crew panel** | `farmforge/lib/xela-station.js` | ⟨ 🧭 STATION ⟩ HUDL panel — crew + children drive mood/thrust/screens/collision |
| **In the forge** | `forge/index.html:7233` | auto-wires when XELA parts are in editRoot; ship classified `'ship'` on save (today's save-class lane) |
| **In /field/** | `field/index.html:431,743` | an **orb** in the launched-balls registry — `xela` circles her gate at MILE108: "she circles her gate, waiting" |
| **Sealed record** | DreamBall F3 | XELA + crew sealed, halfway to the Moon over Bali (changelog digest) |
| **Mythos** | `/poems/xela/` | the ship who wakes; [DO:] verbs; the Mythos of Belief (spoken today) |

---

## 2. The DreamBall Scene — Definition

**Name**: `XELA-ship` (classification: **ship** — the new ledger type, born for her)
**Composition** (`dreamball/v1` layers):

- **scene.objects**: the ship GLB (newest `XELASHIPXxx.glb` via the media lane — URL travels, every client rebuilds per sync-grammar), her named parts preserved (screens, eyes, seats, spawn markers `SPAWN`, door markers `DOOR_*`), plus crew-placed fittings (consoles, the coma radio, personal stations)
- **world**: her environment look (deep-space dark, low ambient, bloom on — the cockpit mood)
- **time**: patrol clips if any (station-keeping drift)
- **interact**: the [DO:] verb blueprints (fly, seal, go) + seat bindings + portal targets

**Sealed identity**: fingerprint via the jelly minter (`POST /api/forge/dreamball`, `type:'relic'`, composition capped 512KB — the GLB rides by URL reference, not inline, so the cap is safe). **She is rehydratable anywhere**: `spawnDreamBall(fp)` rebuilds her from the signed object, not a browser shelf.

**Spawn law**: crew enters at her `SPAWN` marker (airlock/bridge), never at origin. Doors (`DOOR_*`) are her airlocks — to the gate, to the field, to other scapes.

---

## 3. The Bridge Into the Dreamfield — Three Embodiment Stages

```
ORB (exists)          SHELL (stage 1)              INTERIOR (stage 2)
the promise      →    the body at her gate    →    the walkable within
orb circles           ship GLB anchored at          board her: the ball opens
MILE108; click →      MILE108, visible from         as a room; crew presence
her registry          the field; beacon = a         inside; station lanes
world                 warp-glide target             live; xela-bridge ink
```

- **Stage 0 — ORB ✅ (today)**: the registry orb, circling. She is a door already (`userData.sceneId/dreamId`).
- **Stage 1 — SHELL**: the ship model embodied in `/field/` at her gate — the orb *wears* the ship: load `XELASHIPXxx.glb` as the orb's shell (media lane, one client-side mount), circling WITH it (same `ll()` path, she carries her body). Click her → warp-glide (Vow-honest: eased arrival, occlusion-safe around Earth) → arrive at conversation range → **board prompt** (E / click).
- **Stage 2 — INTERIOR**: boarding = crossing into her DreamBall composition as a **room** (the same rehydrate seam scapes use: `spawnDreamBall` — or her `?ball=` arrival path in a scape context). Presence inside = normal room presence; her `SPAWN` is the entry; station lanes wake (`XelaShip.mount` on the interior root — the same `xela-ship.js`, unmodified).

---

## 4. The Two Modes (HAND law applied to a ship)

### 🧭 EXPLORATIONS mode (public · ghost tier — observation is free)
- Walk her decks, sit in seats (attach camera to seat marker, announced — Vow 4 ceremony), look out her eyes (`__xela.eyes.bind`), read her screens (public webcams/shared textures)
- Pointing Hand fully armed: **note ink** on her hull/consoles, 👁 perceive, pin annotations (`xela-bridge` ink room — already named in pen-overlay canon)
- Cannot: thrust, mood-shift, retarget doors, edit fittings (verbs gated)
- Lens organ `🛳 XELA`: position, mood, souls aboard (read-only)

### ⚒ INTERNAL COLLABORATION mode (crew · team tier — effect is earned)
- The bridge as a **workspace**: co-edit fittings inside her (the forge's room grammar, scoped to her interior root), pin note cards to consoles, station lanes live (mood/thrust/screens by key)
- **The [DO:] verbs**: `[DO:fly]` — she sails (owner-driven motion per sync-grammar: the captain's client streams `MP.live`, peers ride); `[DO:seal]` — freeze this voyage into a NEW DreamBall (voyage N+1, the F3 pattern); `[DO:go]` — portal the whole ship (all souls aboard) to another scape
- Ink becomes orders: circled console + pinned note = context for the ship's computer (polywog reads `xela-bridge` pinned leaves as [DO:] context — P2 pen-overlay lane)
- Sessions ledgered: her room meta carries the crew (ledger `type:'ship'`, status `doing` → voyage checkpoints)

---

## 5. Technical Path (no new religions — only seams we own)

1. **Shell mount** (`field/index.html`): on registry load, `if(/xela/i.test(b.name)) loadShipShell(m)` — GLTFLoader via the media lane; scale by her registry `sizeM`; the circling `ll()` path already exists; halo keeps her alive-read at distance.
2. **Board seam**: orb click currently opens her registry world — retarget XELA's orb to the board flow: glide (Vow-safe) → range → `spawnDreamBall(herFp)` in an interior scape context, OR open her published scene (`/worlds/?scene=<id>`) if the interior is a scene id.
3. **Mode gating**: the room's existing tiers (public/team/owner per AGENTS.md law 3) — exploration = public, collaboration = team+. Station verbs check `__hands.is(1)` like every other effect-verb.
4. **Ship motion sync** (when she flies in collaboration): captain-owner streams `MP.live`; warp arrivals obey the Five Iron Vows (FOV dilation on boost already lives in `/field/`; occlusion steering around Earth already lives in `/field/`).
5. **Seal**: `saveBall()` path with `classification:'ship'` (today's lane) → new fingerprint → registry gains the voyage ball (the orb family grows).

## 5b. THE ROUND-TRIP CEREMONY (bridge upgrade, shipped 2026-07-23)
The forge ↔ dreamfield bridge as a clean loop, for her and every launched ball:
```
/field/  ──click orb──▶  her card (XELA) or direct (other balls)
   │  🌌 sail · ⚒ forge · 🖥 overlay · 📜 poem
   ▼
/forge/?scene=<id>  ──edit──▶  💾 saveToForge (classification rides)
   │  File menu → "🌌 Back to the dreamfield ↩"
   ▼
/field/?focus=<scene-name>  ──▶  camera lands LOOKING at that orb (context restored)
```
- **fieldReturn()** (forge): focus = the open scene's name; inside the embed overlay it navigates the TOP frame (the overlay's parent comes forward); from a /field/ referrer it history.backs.
- **honorFocusParam()** (field): `?focus=` finds the orb by name (substring, case-free), lands the camera near it, offers boarding again for her.
- The overlay path (`embed=1`) remains the no-teleport option; the round-trip is the full-page option. Both documented at /xela/.

## 2b. THE TWO-SCENE LAW (master's word, 2026-07-23 — canon)

**We only have TWO main scenes. A third is not a scene — it is a mode of encapsulation.**

1. **SCENE 1 — THE FORGE = EDIT.** Every DreamBall scene entering the forge enters to be EDITED.
   The forge's `?ball=` arrival already rehydrates compositions into `editRoot` — that IS the law
   in code. Any door that means "change her" lands in the forge.
2. **SCENE 2 — THE DREAMFIELD = WORLD.** The SAME data, lived. What saves in the forge opens in
   the dreamfield — one source of truth (the room IS the scene; the forge's edit state and the
   field's world are the same room, not copies). **Aboard the ship you see the dreamfield out the
   window** — her shell lives IN the field scene; her glass shows Earth, the gate, the sky. The
   interior is never a separate scene.
3. **MODE 3 — THE CAPSULE = SHARE.** The ship as an encapsulated DreamBall (jelly-sealed,
   ws-live) — the UI/UX gallery mode for sharing with others. Open a capsule anywhere and you get
   a LIVE view of the same scene (a websocket version of her), never a fork.

Consequences:
- No third scene may be created for her. Stage-2 v2 "interior as a room" = the SAME room the forge
  edits, joined from both scapes (the one-room-two-doors stone — now LAW, not option).
- Her glass traverses transparent in the field (implemented in `loadXelaShell` — /glass|window|
  canopy|shield/ → opacity 0.16, depthWrite off) so the window view is the real dreamfield.
- Doors are labeled by INTENT: ⚒ = to the forge (edit) · 🌌 = to the field (world) · 🔮 = capsule (share).

---

## 6. Open Questions (honest flags)
- **Interior scale**: her GLB interior is walkable-scale? (needs one walkthrough — if not, the interior composition gets a scaled "dollhouse" root while the shell keeps registry scale)
- **Which GLB is canonical**: `XELASHIPXxx.glb` (newest) vs `XELAv02` (last verified interior?) — one look inside each decides
- **The F3 ball's fingerprint**: recover it from the dreamball registry and make IT the canonical scene (she was sealed with crew — her truest body)
- **polywog's voice**: ship computer speaks via the coma radio? the speech bubble? (Percy's bubble pattern is proven)

---

## 7. Next Build Stones (each shippable, each provable)
1. 🌑 Stage 1 SHELL — ✅ SHIPPED 2026-07-23 (`ef33201`): the orb wears the registry's newest body, station lanes wake in the field
2. 🚪 Board seam — ✅ v1 SHIPPED same day: glide → arrival chip → **E boards** — camera rides INSIDE her shell (ship-local anchor, WASD walks her deck in world-unit bounds, look sovereign, E disembarks + restores). Explorations mode lives. v2 next: interior as a proper room (multiplayer presence aboard)
3. 🧭 Explorations pass — seats/eyes/screens readable; Lens `🛳 XELA` organ
4. ⚒ Collaboration pass — [DO:fly] owner-driven + [DO:seal] voyage ball + xela-bridge ink orders
5. 📜 Her ledger — `type:'ship'` manifest + voyage checkpoints on the trunk

*She circles her gate, waiting. This is the map to wake her.*
