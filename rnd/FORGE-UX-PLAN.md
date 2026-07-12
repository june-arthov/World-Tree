# Forge UX round-2 — plan (2026-07-12)

Juna's asks: (1) F-key focuses camera on the selected object; (2) each user gets a billboard so
builders see each other in the forge; (3) a proper menu bar with camera / material / world tabs, and
inside it an avatar module to upload/select an avatar (PNG or 3D); (4) a New-Scape button on the top
bar; (5) deleting an audio object makes it reappear on share — make scene objects save consistently
(auto or a SaveScape button). "Go deep, research githubs if needed."

**No external GitHub research is needed** — every one of these reuses a lib WE ALREADY HAVE (avatar.js,
net.js, audionode/kinded-store, the upload endpoint, an unused save endpoint). This is composition +
one real bug fix, not new engine. The "concepts port, engines don't" doctrine already paid for it.

**ALL of this touches `public/forge/index.html`, which Merlin is actively editing — do NOT start until
his forge edits land + my anim op is re-applied.** This is the ready-to-execute plan for that moment.

---

## Phase FX1 — F-key: frame the selected object (quick win, self-contained)
- The forge already has `OrbitControls` (`controls`, index.html:1243), `selected` (:1270), and uses
  `new THREE.Box3().setFromObject(editRoot)` for "frame all" (:1700) + a "fly to object" snippet
  (`controls.target.copy(p); camera.position.set(...)`, :1001/:1618).
- Add to the central keydown handler (:2342): on `F` (not while typing in an input, not ctrl/meta):
  if `selected`, compute `box = Box3().setFromObject(selected)`, `center = box.getCenter()`,
  `radius = box.getBoundingSphere().radius`, place the camera back along its current direction at
  `dist = radius / tan(fov/2) * 1.4`, set `controls.target = center`, tween over ~0.3s (or snap +
  `controls.update()`). Blender's `.`-numpad / F behaviour. No selection → frame all (reuse :1700).
- ~15 lines, no deps, no MP. Verifiable by driving the key + reading camera state.

## Phase FX2 — audio delete consistency (THE BUG — real, one-line root cause)
**Root cause (confirmed, cited):** `deleteSel` (:1659) branches for Ear/audio objects and calls
`ear.api.remove(ear.id)` then `return`s — it **never calls `MP.remove`**, so no `room-object-sync
remove` is broadcast. `audionode.js`'s `broadcast()` (:182) is **add-only**. So the server's
kinded-store record is **never tombstoned** (`server/ws/kinded-store.js` tombstone logic is correct),
and the object is **replayed as `add` (playerId:'persist')** to any joiner / rejoin / deploy-reconnect
(`handler.js:328-333`) → the forge routes non-`forgeobj` kinds to `__suite.onObject` (:2521) → it
respawns. "Reappears when I share" = snapshot replay; "moments later" = a co-builder who also never got
the remove, or a reconnect replay. (Ruled out: demo re-seed, id/kind mismatch, stale echo.)

**Fix (forge-local first — smallest blast radius):** in every audio-delete site (deleteSel ear-branch
:1665, the outliner 🗑 :1622, the mixer delete), after `ear.api.remove(ear.id)` also broadcast:
```
MP.sendRaw(Net.buildObjectSync('remove', { id: ear.id, scape: MP.scape(), kind: ear.kind==='audio'?'audionode':'vizwave' }));
```
The kinded-store's `apply('remove',{id})` reads `cur.kind` for the tombstone (id alone tombstones
server-side); carrying `kind` also lets peers dispatch it through `audionode.onObject` so it vanishes
for everyone live. **Follow-up (shared-lib, all 6 scapes benefit):** add a broadcasting
`anodes.removeAndBroadcast(id)` verb to audionode/earsuite so call sites don't duplicate the wire
shape; guard against echo (inbound `onObject` remove must not re-broadcast — it sends nothing today, so
no loop). **Verifiable headless** via `tools/audiohashcheck.mjs` (place → delete → confirm it's gone +
a fresh joiner does NOT get it).

## Phase FX3 — SaveScape (durability; makes deletes stick by omission)
- **The seam already exists but is dead:** `POST /api/forge/scene/:id/save` → writes a whole-scene
  `state.json` (`forge-ingest.js:597`), and **no client ever calls it**. Today durability is scattered:
  object graph in the append-only kinded event log (with the FX2 hole), textures/audio settings in
  per-browser `localStorage` (`saveSceneOverlay` :2779 — not shared, not cross-device).
- Build: a `saveScape()` that snapshots the FULL composition — `editRoot` objects (ser()) + world
  (`worldSnapshot()`) + **audio nodes/zones** (from `__earObjects`/`audionode`) + FX + media — into one
  authoritative record via the save endpoint. Wire it to (a) a **💾 SaveScape button** on the top bar
  and (b) a **debounced auto-save** (e.g. 20s after the last edit) with a subtle "saved ✓" indicator.
- On scene open, prefer the snapshot as the canonical load (over replaying an ever-growing tombstoned
  log). Benefits: deletes stick even if an incremental tombstone is missing; textures/audio become
  shared + cross-device; versioning/rollback. **Complements FX2, doesn't replace it** — a snapshot
  won't pull a stone from a peer's live session; the FX2 remove-broadcast is still required.

## Phase FX4 — peer billboards (embodied presence)
**Gap:** the forge shows a roster COUNT + a claim-box on the one object a peer is dragging + a flat 2D
cursor — but **no avatar at a peer's 3D position**, because (1) it never broadcasts its camera pose and
(2) it never loads `avatar.js`.
- **Reuse `public/farmforge/lib/avatar.js`** — the ONE peer rig (body+head+eyes+halo + spectral hands +
  **floating name-label sprite** + voice speak-ring; `Avatar.makePeer/interpPeer/speak/setFace`). It's
  **THREE-injected** (works on the forge's 0.168 ESM exactly like EarSuite/Audionode already do — the
  "r128-global" memory note is wrong; it's injected). 12 scapes use it; roundtable is the reference.
- Build: load avatar.js as a 13th UMD `<script>`; add `MP.move(cam)` that throttle-sends
  `Net.buildMove({position, rotation:{y:yaw,x:pitch}, animState:MP.scape(), xr})` (mirror
  roundtable:518); route inbound `n.kind==='move'` (already normalized by `net.js:24`; forge's
  ws.onmessage :2511 just ignores it) → `movePeer` → `Avatar.makePeer/interpPeer` in a `peersGroup`.
- **Free wins wiring the same hooks:** forge already runs `voice.js` (:2657) → `voice.onLevel` →
  `Avatar.speak` (speak-ring); and `Avatar.setFace` gives a **webcam-face billboard** (plan-62). This
  is the `[[dr-xr-avatar-rig]]` inherited wholesale. Verify with 2 real WS clients (a `movecheck` like
  facecheck/audiohashcheck).

## Phase FX5 — menu bar + avatar module (UI + feeds FX4)
- The forge already has the `#topbar` (:415) and the `npanel` **camera/material/world tabs** (:460).
  This phase makes the top bar a proper **menu bar**: 📷 Camera · 🎨 Material · 🌍 World (route to the
  existing tabs) + the FX6 New-Scape + FX3 SaveScape buttons, cohesive with the Panel Composer.
- **Avatar module** (a new tab/panel): upload a **PNG** (→ `Avatar.setFace` image billboard for FX4) OR
  a **3D file** (glb → a custom head mesh), OR **select from folder assets** via a picker like the
  sky-library grid I built (reuse `/api/public/upload` — already accepts image AND glb/3D — + a
  `/api/public/avatars`-style list, or the existing `/api/assets`). Chosen avatar is stored per-user
  (localStorage + IdentiKey) and broadcast so peers render YOUR face/avatar on your billboard.
- Dependency: FX4 gives a default billboard; FX5's avatar module upgrades it to a custom face/image.
  Ship FX4 with a default first, then FX5 personalizes.

## Phase FX6 — New Scape button
- A top-bar **✨ New Scape** button: mint a fresh scene id, clear `editRoot` + reset world to defaults
  (reuse the clear path + `setEnvironment('none')`), and switch the forge to the new scape id (so MP +
  DreamBall auto-mint apply to it). Confirm-guard so it doesn't nuke unsaved work (offer SaveScape
  first — ties to FX3). Small; mostly wiring existing clear + a new scene-id.

---

## Suggested order + why
1. **FX1** (F-key) — trivial, immediate feel-good.
2. **FX2** (audio delete fix) — a real reported BUG, one-liner, headless-verifiable. Highest value/effort.
3. **FX3** (SaveScape) — durability the delete-bug exposed; unlocks the dead save endpoint.
4. **FX4** (peer billboards) — the presence the co-edit space is missing; reuses avatar.js.
5. **FX5** (menu bar + avatar module) — UI cohesion + personalizes FX4's billboards.
6. **FX6** (New Scape) — small, rides FX3's save.

## Laws honored
- **No 5th of anything** — reuse avatar.js / net.js / audionode / the save endpoint / the upload
  endpoint. Zero new engine, zero external repo.
- **Null-guard engine globals; gate UI to the forge; verify after each** (CLAUDE.md).
- **Shared-lib caution:** FX2's follow-up + FX4 touch farmforge libs used by 6-12 scapes — keep those
  changes additive + hash/2-client verified (audiohashcheck / a movecheck).
- **Blocked on Merlin:** all edits land in `public/forge/index.html` — hold until his forge work is
  committed and my anim op (a8009b5) is re-applied.
- Ties: `[[MP-AUDIO-CONSISTENCY]]` (FX2 is its gap #ha — local-delete), `[[Plan 61 …scene consistency]]`
  (FX3 = the SceneState snapshot), `[[dr-xr-avatar-rig]]` (FX4/FX5), `[[composable-ui-xhardware]]`
  (FX5 menu bar), `[[facecheck-2client-verify]]` (FX4 verify pattern).
