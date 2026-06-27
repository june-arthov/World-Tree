# 19 — WEBVRX DEMO — the experiential tool canvas (3-page delivery)

Juna's brief: a polished **demo** that encapsulates the best — spectral-blue hands · dreamball
**layered media framework** · the **Swiss-Cheese node composer** · and an experiential **tool
canvas** in multiplayer (place / translate / rotate / scale with consistency · a **splat-brush**
· save-scene menus). Delivered as a **3-page flow** (intro → sub-options → launch) into the
open-sky multiplayer WebVR.

## ═══ GROUNDED — most of "the best" is already real ═══
| Demo piece | What we have | Verdict |
|---|---|---|
| Spectral-blue hands | `lib/avatar.js` (6-joint hand pools) + `handtest.js` (capability baseline) | 🟢 |
| Dreamball layered media | `/dreamballforge` skysphere (onion shells + media-on-layer) + save | 🟢 |
| Node-based composer | `/ballroomdevterm` (nodes + wires + MP) | 🟢 |
| Object place/move/rotate/scale, MP-consistent | `lib/edit.js` (synced `update`) + block/dreamball/node sync | 🟢 |
| Save scenes | `/api/public/composition` save/load (proven round-trip) | 🟢 (menu polish wanted) |
| **Gaussian splats** | — particles stand in; real splats not built | 🌒 NORTH (don't fake) |

## ⚠️ The splat truth (hold the line)
We do **not** have real Gaussian splatting. Real = **GaussianSplats3D** (mkkellogg, ESM/newer-three)
→ **isolate-first** page, like GLTF. For the demo NOW, a **particle brush is an honest stand-in**
(clearly labelled "particles · splats = NORTH"), not faked splats. The brush *interface* (size /
color / density / place) is built now so it's ready when the real splat tier lands.

## ⏭ The ralph plan (WX)
- **WX1 — `/webvrx` 3-page delivery.** Page 1 intro (what the open-sky WebVR is) → Page 2 sub-options
  (🌌 Explore · 🔮 Compose · 🧩 Node-program) → Page 3 the chosen path's launch card (what you'll do
  + who's online + ENTER → the scape). Mobile-first, dark theme. *(cold-verifiable.)*
- **WX2 — Splat-brush tool (`lib/splatbrush.js`, particle stand-in).** A brush you paint in 3D:
  size / color / density properties; places a particle cluster; MP via `room-object-sync`
  (`kind:'splat'`); movable/scalable via `edit.js`. Honest label. *(cold: pure params + MP harness.)*
- **WX3 — Save-scene menu.** Replace the `prompt()` save/load with a real in-scape menu (list +
  name + load/delete) over the proven composition endpoint. *(cold-verifiable.)*
- **WX4 — Real Gaussian splats (🌒 NORTH).** Isolate page loads `.splat`/`.ksplat` via
  GaussianSplats3D; the WX2 brush edits real splat properties (scale/opacity/color). Heavy, gated.
- **WX5 — The demo scape (optional unify).** A best-of showcase scape: hands + dreamball layers +
  node composer + splat-brush + save — the single "wow" room the 3-page flow can also open into.

## The experiential law
T/R/S stays **consistent in multiplayer** (one `room-object-sync` contract, harness-proven) ·
every tool reuses the proven spine · **don't fake splats** (particle stand-in, labelled, real = NORTH)
· save round-trips proven cold · isolate-first for any ESM framework · `web/` untouched.

## Next
Build **WX1 (/webvrx 3-page delivery)** + **WX2 (splat-brush stand-in)** now; WX3 menu next; WX4
real splats when we commit an isolate page. WX5 unify if the demo wants one room.

Scrolls: `lib/{avatar,handtest,edit,glb}.js`, `/dreamballforge`, `/ballroomdevterm`,
`farmforge/rnd/OPEN-SOURCE-UPGRADES.md` (GaussianSplats3D scouting), `17_node_vr_programming`.
