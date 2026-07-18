# AVATAR ×10 — user avatar UI/UX overhaul

Owner ask (master, 2026-07-18): make the user avatar experience 10× better —
- additional **edit modes** to load in a model,
- a **mini outliner** to show/hide,
- **layers + blending modes**,
- ability to **load a dreamball as a head** (and grow an avatar system as we develop),
- **profile data fields** (edit name + more) — *what others see when they view deeper into a user in scapes/forges*,
- the **head billboard**,
- a **module tab**,
- a **wishlist button**.

bd epic: **dashboard_v3-led**.

---

## The one fact that shapes everything

**The config and the transport are already built. The RENDER side in the main room is the hole.**

- `avatarConfig` (`public/js/app.js:101`) already carries `{displayName, bodyColor, outfit, accessory, modelUrl, modelScale}`, is saved to `localStorage['worldtree_avatar']`, and is **broadcast to peers** on `player-join` and `avatar-update` (`server/ws/handler.js:318,326,533`). Any new field added to `avatarConfig` reaches peers **for free**.
- BUT the main-room renderer **ignores `modelUrl`**: peers and self are drawn by `_buildLightOrbAvatar()` (`app.js:8654`) — a light-orb, no GLB, no face. `onRemotePlayerJoin` (`app.js:7736`) builds only an orb + a name `THREE.Sprite` (`app.js:7772`). So today you *can* pick a custom model — it just never appears.
- **FarmForge already solved this, verified:** `farmforge/lib/avatar.js` (`makePeer`, `setFace`/`clearFace` `avatar.js:95`), `facecam.js` (webcam→texture `facecam.js:43`), `glb.js` (`GLB.loadURL` `glb.js:46`). These are the ready-made parts. **Mount them into the app.js peer path — do NOT write a second rig** (MODULE-INVENTORY.md: no 5th of anything).

Everything master asked for is either (a) closing that render hole, or (b) extending an existing owner. No new frameworks.

---

## Existing owners to EXTEND (never duplicate)

| Feature | Existing owner (extend this) |
|---|---|
| Model-load + edit modes | `spawnAssetIntoRoom` `app.js:12595` + `openAvatarModelPicker` `app.js:12744` + `Edit.mount` gizmo `farmforge/lib/edit.js:23` |
| Mini outliner show/hide | `jelly-outliner.js` eye-toggle `:578` + `_collections` `:17` (Blender-collections/C4D-layers already built) |
| Layers | `jelly-outliner.js` `_collections {visible,locked,solo}` `:17`; dome layers `env-layers.js` `setLayer` `:96` |
| Blend modes | `env-layers.js` `BLENDS=['normal','add','multiply','screen','difference']` `:14` + `THREE.AdditiveBlending` pattern `avatar.js:33`; dropdown into `renderProperties` `jelly-forge.js:187` |
| Dreamball-as-head | `head` mesh handle (`avatar.js:16` / `app.js:7783`) + `GLB.loadURL` `glb.js:46` + dreamball fingerprint rehydrate `forge-dreamball.js:154`; model the swap on `setFace` `avatar.js:95` (`head.add()` — no bone system exists, none needed) |
| Profile fields | `server/services/passport.js` editable set `{displayName,role,bio,portrait,handle}` `:66` (owner-signed) — the ONLY server-side editable profile store; edit UI `openAvatarSettings` modal `app.js:12660` |
| Head billboard + peer card | name-sprite `app.js:7772` (billboarded `:7921`); port `setFace`/`Facecam`; peer-info card is a GAP — wire to `remoteAvatars` `app.js:91` + passport roster `GET /api/passport` `passport.js:82` |
| Module tab | chat-tab array `room-chat-v3.js:94` OR jelly-forge belt `jelly-forge.js:72` OR `Panel.create` `panel-factory.js:14` / `ScapeShell.registerPanel` `scape-shell.js:94` — pick ONE, add `#id` to the `body:not(.room-open)` gate `index.html:103-124` |
| Wishlist button | `POST /api/wishlist` `wishlist.js:21` (already exists); copy `councilask.js:76` fetch pattern + outliner `★` `jelly-outliner.js:231`; pass `context:{module:'avatar-ui', by:<wt1>}` |

**Known adjacent gaps (not ours to fully solve, but we touch them):** identity is fractured 4 ways (`identity-map.js:4`); the canonical join-table is a tracked gap (`loom.js:43`, bd `dashboard_v3-981`). `avatarConfig` is localStorage-only — P5 wires it to passport for durable, cross-device profile.

---

## Design — "Avatar Studio" (one module, one tab)

A single cohesive **Avatar Studio** panel (one tab in an existing framework, CSS-gated), with stacked sections — it absorbs the scattered avatar UI (`openAvatarSettings` modal) rather than adding another floating panel:

```
┌ 🧑 AVATAR STUDIO (module tab) ───────────────┐
│ ▸ Model      load GLB/VRM · scale/offset/pose │  ← edit modes
│ ▸ Outliner   👁 head · face · body · +attached │  ← mini outliner show/hide
│ ▸ Layers     base / clothing / fx  · blend ▾  │  ← layers + blend modes
│ ▸ Head       [use a Dreamball as my head] 🔮   │  ← dreamball-as-head
│ ▸ Profile    name · pronouns · bio · links    │  ← profile fields (peers see this)
│              (saved to passport, cross-device) │
│ ▸ ★ Wish     "I wish my avatar could…"         │  ← wishlist button
└───────────────────────────────────────────────┘
```

And in-scene: click a peer's **head billboard** → a **peer info card** (their name, face, pronouns, bio, rank/wishes) — "viewing deeper into another user."

---

## Phasing (keystone first; each phase = small, gated, verified commits)

### P0 — RENDER FOUNDATION (the keystone) · bd dashboard_v3-<AV0>
Make the main room actually render what `avatarConfig` already carries. **Without this the other 8 are invisible.**
- Add a `loadAvatarModel(group, url, scale)` path (port `GLB.loadURL` `glb.js:46`) consumed by `_buildLightOrbAvatar` `app.js:8654` (self, `:8732`) and `onRemotePlayerJoin` `app.js:7736` (peers, `:7749`) — GLB replaces the orb when `modelUrl` is set, else orb.
- Port `Avatar.setFace`/`clearFace` (`avatar.js:95`) + optional `Facecam` (`facecam.js:43`) into the peer path so an uploaded face / webcam shows on the head. `player.avatar` already carries the data (`handler.js:326`).
- Verify: a peer with a `modelUrl` renders their GLB to others; no orb; console clean; null-guard `builderScene`/`builderCamera` per CLAUDE.md rule 2.

### P1 — Avatar Studio shell (the module tab) · AV1 (dashboard_v3-8xg)
One panel via an existing framework; add `#avatar-studio` to the `body:not(.room-open)` gate; class `.scape-ui`. Fold the `openAvatarSettings` modal fields in. No 5th panel framework.

### P2 — Model-load edit modes · AV2 (dashboard_v3-dv9)
Load GLB/VRM into the avatar rig (route `openAvatarModelPicker` `app.js:12744` output to the rig, not the scene); edit modes: scale, vertical offset, rotation, head-socket offset; reuse `Edit.mount` gizmo `edit.js:23`. Broadcast via existing `avatar-update`.

### P3 — Mini outliner + layers + blend · AV3 (biz) · AV4 (q30)
Register avatar sub-parts (head/face/body/attached-GLB) as `jelly-outliner` nodes; reuse the `node._obj.visible` eye-toggle `jelly-outliner.js:578`. Layers = `_collections {visible,locked,solo}` `:17`. Blend dropdown from `env-layers` `BLENDS` `:14` + `THREE.AdditiveBlending`; wire into `renderProperties` `jelly-forge.js:187`.

### P4 — Dreamball-as-head · AV5 (dashboard_v3-9xb)
`attachToHead(headMesh, glbGroup, {offset,scale})` built new but hung on: `head` handle (`app.js:7783`), `GLB.loadURL`, dreamball fingerprint rehydrate `forge-dreamball.js:154`. Model on `setFace` (hide orb-head, `head.add(glb)`). Broadcast the head ref via `avatarConfig.headDreamball` (rides `avatar-update` for free).

### P5 — Profile fields + peer info card + billboard · AV6 (ff3) · AV7 (5pf)
Extend passport editable set (`passport.js:66`) with avatar/profile fields (name, pronouns, bio, links) — **owner-signed, cross-device** (fixes localStorage-only). Mirror into `avatarConfig`. Peer info card: click a billboard → card from `remoteAvatars` + `GET /api/passport`. Richer head billboard (face + name + pronoun/role chip).

### P6 — Wishlist button · AV8 (dashboard_v3-egr)
`★ "I wish my avatar could…"` in the Studio → `POST /api/wishlist` with `context:{module:'avatar-ui', scape, by:<wt1>, ui:'avatar-studio'}` (copy `councilask.js:76`). No new endpoint.

---

## Guardrails (CLAUDE.md / MODULE-INVENTORY.md — non-negotiable)
- **No new module for anything that exists** — extend the owners in the table. No 5th camera/menu/panel.
- **Null-guard engine globals** — `if(!builderScene) return;` never `typeof … !== 'undefined'` (rule 2).
- **Gate the UI** — new panel `#id` into the `body:not(.room-open)` list; class `.scape-ui`; append to `#room-hud-overlay` where possible. Never leak onto landing/dashboard.
- **Don't spam the main loop** — billboard `lookAt` is per-frame already; any new per-frame avatar work throttles + gates on `body.room-open`.
- **Scope:** `server/**` + `public/**` only. Never `web/`. Coordinate with Fable on any `public/forge/**` overlap (backup→attic, merge don't clobber).
- Each phase: verify live (console clean + feature works), `/archimedes` before commit.

## Open questions for master (before P2+)
- **VRM support?** Real avatars are usually VRM (humanoid rig, blendshapes). Add a VRM loader (`three-vrm`) for proper avatars, or keep it GLB-only for now (simpler, no bones)?
- **Where should the Avatar Studio live** — a tab in the room chat strip, a button on the forge/jelly tool belt, or its own floating `.scape-ui` panel?
- **Profile privacy** — is everything on the peer card public to anyone in the scape, or should some fields (links, bio) be opt-in visible?
- **Face source** — allow live webcam (Facecam) on the head, or uploaded still image only, to start?
