# AVATAR ×10 — Execution Plan

Owner: master · bd: dashboard_v3 · Date: 2026-08-26

---

## 1. THE RENDER HOLE — exact diagnosis

### The hole (what's broken)

`avatarConfig` (`app.js:101`) carries `{displayName, bodyColor, outfit, accessory, modelUrl, modelScale}` and is **broadcast to every peer** on join and update — the transport works end-to-end:

- **Join**: `handler.js:336` stores `avatarConfig` into `ws._playerData.avatar`, then line 344 broadcasts `player-join` with the full `player` object.
- **Live update**: `handler.js:564–569` — `avatar-update` merges `data.avatar` into `ws._playerData.avatar`, updates the roster, and broadcasts `remote-avatar-changed` with the full avatar object.

**But the main-room renderer IGNORES `modelUrl` for peers.**

The original code path was:

1. `onRemotePlayerJoin(player)` at **`app.js:7881`** — reads `player.avatar` into `config`, calls `_buildLightOrbAvatar(bodyColor, …)` (line 7894) which creates a glowing sphere (core + halo + aura + point light) — **always an orb, never a GLB**.
2. `_buildLightOrbAvatar(color, opts)` at **`app.js:8805`** — builds core sphere (r=0.18), halo sphere (r=0.32, transparent+additive), aura sphere (r=0.55, faint), point light, trail. Returns the group. **No modelUrl check exists in this function.**
3. `applyHdriToScene` at **`app.js:10765`** — sets scene environment/lighting. Relevant because avatars loaded as GLB need environment maps to look correct; the PMREM pipeline already exists here.
4. The self-player path had the same hole — `_buildLocalPlayerMesh()` (line 9026) also called `_buildLightOrbAvatar()` with no model path.

### The repair (what now exists — AV0 already closed)

The hole is **already closed** in `app.js` lines 8882–9051. The fix consists of:

- `_applyAvatarLook(group, config)` (line 9020) — orchestrator: if `config.modelUrl` is set, calls `loadAvatarModel()` then `_applyAvatarHead()`; else just `_applyAvatarHead()`.
- `loadAvatarModel(group, url, opts, onDone)` (line 9000) — uses `_avatarLoader()` (THREE.GLTFLoader + optional DRACOLoader) to load a GLB/VRM, then `_applyAvatarModel()` to normalize and insert.
- `_applyAvatarModel(group, root, opts)` (line 8977) — strips orb visuals (core/halo/aura), normalizes model to 1.7m×scale, centers, applies hidden/blend overrides.
- `_applyAvatarHead(group, opts)` (line 8912) — AV5 dreamball-as-head: adds a `HeadSocket` Group at head height, loads `opts.headUrl` GLB into it.
- `_avatarOpts(c)` (line 8905) — extracts `{scale, offsetY, rotY, hidden, blend, headUrl, headScale}` from an avatarConfig.
- `onRemotePlayerJoin` (line 7881) now calls `_applyAvatarLook(avatarGroup, config)` at line 7932.
- `_buildLocalPlayerMesh` (line 9026) calls `_applyAvatarLook(group, avatarConfig)` at line 9031.
- `rebuildLocalPlayerModel()` (line 9037) — live-swap for the self player without rejoin.
- `_applyAvatarHidden` (line 8944) — AV3 per-part visibility by node name.
- `_applyAvatarBlend` (line 8955) — AV4 per-part blend mode + opacity.

**The render hole is CLOSED.** The remaining work is the UI/UX layers (P1–P6).

---

## 2. THE WORKING SOLUTION — FarmForge proven parts

These are the battle-tested implementations that AV0 adapted. They remain the reference for future phases:

| FarmForge file | What it does | Lines | Key API |
|---|---|---|---|
| `public/farmforge/lib/avatar.js` | `makePeer(THREE, group, id, name)` builds body+head+eyes+halo+hand-pools+label+voice-ring. `setFace(THREE, p, texture, aspect)` swaps head orb for a face Sprite (webcam or still). `clearFace(p)` restores the orb. Snapshot interpolation (`interpPeer`, 150ms buffer) for smooth remote movement. | 13–34 (makePeer), 95–112 (setFace/clearFace) | `Avatar.makePeer`, `Avatar.setFace`, `Avatar.clearFace`, `Avatar.interpPeer` |
| `public/farmforge/lib/glb.js` | `GLB.loadURL(THREE, url, onScene, onErr)` — loads a .glb/.gltf from URL into a `THREE.Object3D`. `GLB.importFile` for drag-drop. `GLB.exportGroup`/`exportBuffer` for export. | 51–58 (`loadURL`) | `GLB.loadURL`, `GLB.importFile` |
| `public/farmforge/lib/facecam.js` | `Facecam.mount(THREE, opts)` — captures webcam → canvas → `THREE.CanvasTexture`. Effects pipeline: 'raw', 'frame' (circular alpha), 'cutout' (MediaPipe selfie-seg). `.texture()` for avatar face, `.stream()` for WebRTC video, `.outStream()` for processed video, `.update()` each frame. | 43–141 (`mount`) | `Facecam.mount()`, `.start()`, `.stop()`, `.texture()`, `.update()` |

**How AV0 used them**: `app.js` inlines the `GLB.loadURL` pattern via `_avatarLoader()` + `loader.load()` (lines 8890–9016), adapts `setFace`/`clearFace` into `_applyAvatarHead` (lines 8912–8942), and does NOT yet port `Facecam` (face webcam on head is P5 scope).

---

## 3. Feature → Existing Owner map

Every requested feature maps to an existing module to **extend**, never duplicate:

| # | Feature | Existing owner (extend this) | Location | What's there | What's needed |
|---|---|---|---|---|---|
| AV0 | **Render foundation** (model appears instead of orb) | `_buildLightOrbAvatar` / `onRemotePlayerJoin` / `_buildLocalPlayerMesh` | `app.js:8805`, `:7881`, `:9026` | **DONE** — `_applyAvatarLook`, `loadAvatarModel`, `_applyAvatarModel`, `rebuildLocalPlayerModel` are all live. | Verify + close bd. |
| AV1 | **Module tab** (Avatar Studio panel) | `room-chat-v3.js` tab array `:94` OR `jelly-forge.js` belt `:72` OR `Panel.create` from `panel-factory.js:14` / `ScapeShell.registerPanel` from `scape-shell.js:94` | `public/js/room-chat-v3.js`, `public/js/panel-factory.js`, `public/js/scape-shell.js` | Chat has a tab strip; panel-factory creates `.scape-ui` panels; ScapeShell registers them. | Pick ONE framework. Add `#avatar-studio` to `body:not(.room-open)` gate in `index.html:103-124`. Fold `openAvatarSettings` modal fields in. |
| AV2 | **Edit modes** (load model, scale/offset/pose) | `spawnAssetIntoRoom` + `openAvatarModelPicker` | `app.js:12914`, `app.js:12744` | Model picker UI exists for scene objects. `Edit.mount` gizmo at `farmforge/lib/edit.js:23`. | Route model picker output to the avatar rig (not the scene). Reuse `Edit.mount` for gizmo. Broadcast via `avatar-update`. |
| AV3 | **Mini outliner** (show/hide avatar parts) | `jelly-outliner.js` eye-toggle `:578` + `_collections {visible,locked,solo}` `:17` | `public/js/jelly-outliner.js` | Full Blender-collections/C4D-layers system with visibility toggle per node. | Register avatar sub-parts (head/face/body/attached-GLB) as outliner nodes. Wire `node._obj.visible` eye-toggle. |
| AV4 | **Layers + blending** | `jelly-outliner.js` `_collections` + `env-layers.js` `BLENDS=['normal','add','multiply','screen','difference']` `:14` + `_applyAvatarBlend` | `public/js/jelly-outliner.js`, `public/js/env-layers.js`, `app.js:8955` | AV4 blend code (`_applyAvatarBlend`) already works on loaded GLB meshes. `env-layers` has the blend dropdown pattern. | Add blend-mode dropdown into `renderProperties` (`jelly-forge.js:187`). Wire `_applyAvatarBlend` to outliner node selection. |
| AV5 | **Dreamball-as-head** | `head` mesh handle (`avatar.js:16` / `app.js:7783`) + `GLB.loadURL` / `_avatarLoader` + `_applyAvatarHead` + dreamball fingerprint rehydrate `forge-dreamball.js:154` | `public/farmforge/lib/avatar.js`, `public/farmforge/lib/glb.js`, `app.js:8912`, `public/js/forge-dreamball.js` | `_applyAvatarHead` (app.js:8912) creates a `HeadSocket` Group at head height, loads `opts.headUrl` GLB. `forge-dreamball.js` can rehydrate a dreamball from fingerprint. | Wire "use Dreamball as head" UI → set `avatarConfig.headUrl` → broadcast `avatar-update`. Rehydrate from forge-dreamball fingerprint for authored dreamballs. |
| AV6 | **Profile fields** (name, pronouns, bio, links) | `server/services/passport.js` editable set `{displayName,role,bio,portrait,handle}` `:66` + `openAvatarSettings` modal `app.js:12660` | `server/services/passport.js`, `public/js/app.js` | Server-side editable profile store (owner-signed). `openAvatarSettings` is the current edit UI. | Extend passport editable set with avatar fields. Mirror into `avatarConfig`. Edit UI moves into Avatar Studio tab. Makes profile cross-device (fixes localStorage-only). |
| AV7 | **Head billboard + peer info card** | Name-sprite `app.js:7919-7922` (billboarded) + `Avatar.setFace` / `Facecam` + `remoteAvatars` `app.js:91` + `GET /api/passport` `passport.js:82` + `peer-card.js` | `public/js/app.js`, `public/farmforge/lib/avatar.js`, `public/farmforge/lib/facecam.js`, `public/js/peer-card.js` | Billboard name sprite exists. Peer card (`peer-card.js`) is a separate file. | Richer billboard (face + name + pronoun chip). Click billboard → show peer info card from `remoteAvatars` + `GET /api/passport`. Port `Facecam.mount` for live face on self-avatar head. |
| AV8 | **Wishlist button** | `POST /api/wishlist` `wishlist.js:21` + `councilask.js:76` fetch pattern + outliner `★` `jelly-outliner.js:231` | `server/services/wishlist.js` (via index.js route), `public/js/councilask.js`, `public/js/jelly-outliner.js` | Wishlist endpoint exists. CouncilAsk has the fetch pattern. Outliner has `★` icon precedent. | Add `★ "I wish my avatar could…"` input to Avatar Studio. POST to `/api/wishlist` with `context:{module:'avatar-ui', scape, by:<wt1>, ui:'avatar-studio'}`. No new endpoint. |

---

## 4. Phasing (keystone first; each phase = small, gated, verified commits)

### P0 — RENDER FOUNDATION ✅ DONE
AV0 render hole is closed. `_applyAvatarLook` + `loadAvatarModel` + `_applyAvatarModel` + `_applyAvatarHead` + `rebuildLocalPlayerModel` are all in `app.js` lines 8882–9051. Both `onRemotePlayerJoin` (line 7932) and `_buildLocalPlayerMesh` (line 9031) call `_applyAvatarLook`. **Verify live and close the bd.**

### P1 — Avatar Studio shell (the module tab) · bd dashboard_v3-8xg
- Create `#avatar-studio` panel via ONE existing framework (room-chat-v3 tab strip or Panel.create/ScapeShell).
- Add `#avatar-studio` to `body:not(.room-open)` CSS gate (`index.html:103-124`).
- Fold `openAvatarSettings` modal fields into this panel. Class `.scape-ui`.
- **Do NOT create a 5th panel framework.**

### P2 — Model-load edit modes · bd dashboard_v3-dv9
- Route `openAvatarModelPicker` output to the avatar rig (not the scene).
- Add scale/offset/rotation/head-socket-offset controls; reuse `Edit.mount` gizmo (`farmforge/lib/edit.js:23`).
- Set `avatarConfig.modelUrl`/`modelScale`/`modelOffsetY`/`modelRotY` → broadcast `avatar-update`.
- Reuse `rebuildLocalPlayerModel()` for live preview.

### P3 — Mini outliner + layers + blend · bd AV3/AV4
- Register avatar sub-parts as `jelly-outliner` nodes (head/face/body/attached-GLB).
- Wire eye-toggle (`jelly-outliner.js:578`) ↔ `node._obj.visible` ↔ `_applyAvatarHidden`.
- Add blend dropdown from `env-layers.BLENDS` pattern → `_applyAvatarBlend`.
- Broadcast `avatarConfig.modelHidden`/`modelBlend` via `avatar-update`.

### P4 — Dreamball-as-head · bd dashboard_v3-9xb
- Wire "use a Dreamball as my head" UI → `avatarConfig.headUrl` → `avatar-update`.
- `_applyAvatarHead` (line 8912) already renders `headUrl` into a `HeadSocket` Group.
- Rehydrate authored dreamballs from `forge-dreamball.js:154` fingerprint.
- Live preview via `rebuildLocalPlayerModel()`.

### P5 — Profile fields + peer info card + billboard · bd AV6/AV7
- Extend `passport.js:66` editable set with `pronouns`, `bio`, `links`, `portrait`.
- Mirror passport fields into `avatarConfig` for broadcast.
- Port `Facecam.mount` for live face on self-avatar head → `Avatar.setFace` pattern.
- Enrich billboard: face + name + pronoun/role chip.
- Click peer billboard → peer info card (`peer-card.js` + `GET /api/passport`).

### P6 — Wishlist button · bd dashboard_v3-egr
- Add `★ "I wish my avatar could…"` textarea + submit in Avatar Studio.
- POST `/api/wishlist` with `{context:{module:'avatar-ui', scape:currentRoomSlug, by:wt1, ui:'avatar-studio'}, wish: text}`.
- Copy fetch pattern from `councilask.js:76`. No new endpoint.

---

## 5. Guardrails (non-negotiable)

- **No new module for anything that exists** — extend the owners in the table. No 5th camera/menu/panel.
- **Null-guard engine globals** — `if(!builderScene) return;` never `typeof … !== 'undefined'` (CLAUDE.md rule 2).
- **Gate the UI** — new panel `#id` into `body:not(.room-open)` list; class `.scape-ui`.
- **Don't spam the main loop** — billboard `lookAt` is per-frame; any new per-frame avatar work throttles + gates on `body.room-open`.
- **Scope**: `server/**` + `public/**` only. Never `web/`.
- Each phase: verify live (console clean + feature works), `/archimedes` before commit.