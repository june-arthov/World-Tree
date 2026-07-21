# AVATAR-UX-RESEARCH — open avatar UX synthesis

Planning artifact for **bd dashboard_v3-qyz** (folds deep-research on open avatar UX:
VRM interop, delight patterns, sci-fi FUI). Informs future avatar work (**bd 34t / 5pf**,
epic **dashboard_v3-led**). No code here — this is direction, grounded in what the repo
already ships. Prime rule from CLAUDE.md / MODULE-INVENTORY.md: **extend an existing
owner, never add a 5th of anything.**

## What the repo already has (baseline — do NOT rebuild)
- VRM vendored: `@pixiv/three-vrm` **0.6.11** at `public/vendor/three-vrm.js`, loaded in
  `index.html:33` as `window.THREE_VRM`. Hook is LIVE in `loadAvatarModel`
  (`app.js:8859`): `VRM.from(gltf)` → stashes `group.userData.vrm`, falls back to raw
  `gltf.scene` on failure. So a `.vrm` already yields a real `vrm` object per avatar — we
  parse it but do not yet DRIVE it.
- Avatar Studio modal (`openAvatarSettings` `app.js:13040`) with tabs
  model / head / layers / profile / wish (`_avatarStudioTab` `app.js:13016`).
- Model pipeline: `_applyAvatarModel` normalizes to ~1.7 m; `_applyAvatarHidden` (AV3,
  hide by node name), `_applyAvatarBlend` (AV4, per-part blend mode + opacity, clones
  shared mats). Dreamball-as-head via `_applyAvatarHead` head socket (AV5, `app.js:8762`).
- Peer path: `remoteAvatars{}` (`app.js:91`), name label as billboarded `THREE.Sprite`
  (`app.js:7772`, faces camera `app.js:7925`). Config broadcast for free over WS
  (`player-join` / `avatar-update`).
- Forge 🧬 Avatar Console panel (`public/forge/index.html:5770`, billboard-souls ladder).
- Theme tokens: `--accent` / `--accent-glow` / `--bg-*` / `--border` / `--text-*`
  (`theme-override.js`); `.glass-panel`, `.glow-btn` classes; accent purple
  `rgba(167,139,250,*)`. r128, CDN globals, null-guard law (`if(!builderScene)return`).

---

## 1. VRM interop best-practices for r128 (three-vrm 0.6.x)

0.6.x is the LAST line that targets three r128-era APIs (0.6.11 predates the 1.x rewrite
that needs newer three + the `VRMLoaderPlugin` registration model). Our vendored build's
API is the classic `VRM.from(gltf) → vrm` with sub-managers on the instance. Per-frame we
must call **`vrm.update(delta)`** — nothing below animates without it. Wire that ONE call
into the existing render loop, gated on `group.userData.vrm`.

- **Expressions / blendshapes** — `vrm.blendShapeProxy`. Preset names in 0.6.x live under
  `THREE.VRMSchema.BlendShapePresetName` (`Joy`, `Angry`, `Sorrow`, `Fun`, `Blink`,
  `A/I/U/E/O` visemes). Drive with `blendShapeProxy.setValue(preset, 0..1)` then
  `blendShapeProxy.update()` (or let `vrm.update` do it). This is the delight lever:
  emotes = fire a preset with an ease-in/hold/ease-out envelope. Auto-blink = random
  `Blink` pulse every 3-6 s. Not every VRM defines every preset — guard with the proxy's
  expression list; skip missing ones silently.
- **SpringBones** (hair/cloth/ears/tail jiggle) — `vrm.springBoneManager`, advanced by
  `vrm.update(delta)`. Biggest bang-for-buck realism win, near-zero code once `update` is
  wired. Cost scales with bone count; if perf dips, throttle spring update to ~30 Hz or
  cap chains. Clamp `delta` (tab-refocus can hand a huge dt → springs explode); use
  `Math.min(delta, 0.05)`.
- **Humanoid retargeting** — `vrm.humanoid.getBoneNode(THREE.VRMSchema.HumanoidBoneName.*)`
  gives normalized bone handles (Hips, Spine, Head, arms…). This is how you'd map webcam
  head-pose or VR controllers/IK onto ANY VRM regardless of its rig naming. Full body IK
  is out of scope now; the cheap slice is **head + gaze** (below). VRM's normalized T-pose
  means one mapping works across all avatars — the whole point of the standard.
- **LookAt / gaze** — `vrm.lookAt` (an `applyer`). Set `vrm.lookAt.target = <THREE.Object3D>`
  (e.g. the local camera or the nearest peer), `vrm.update` rotates eyes/head toward it.
  Massive perceived-aliveness gain: avatars that glance at you. Pair with proximity
  (section 2) so peers look at whoever's talking / nearest.
- **First-person layer for VR** — `vrm.firstPerson.setup()` assigns meshes flagged
  `firstPersonFlag: FirstPersonOnly / ThirdPersonOnly` to camera **layers**
  (`FIRSTPERSON_ONLY_LAYER` / `THIRDPERSON_ONLY_LAYER`). In VR, enable the third-person
  layer on the XR camera EXCEPT for the head, so the local player doesn't see the inside
  of their own skull / floating eyeballs, while peers still see the full head. Wire into
  the existing VR entry path; toggle layers on `xrSession` start/end.
- **Loader note**: our `loadAvatarModel` already Draco-configures the `GLTFLoader`. 0.6.x
  `VRM.from` takes the parsed gltf directly, so nothing extra to register. Keep the
  existing try/catch fallback to raw mesh — a malformed VRM must still render as static.

**Verdict — worth wiring, in order:** (a) `vrm.update(delta)` in the loop [unlocks
everything], (b) springbones [free once (a) done], (c) auto-blink + expression emotes,
(d) lookAt gaze, (e) VR first-person layer. Humanoid IK: defer.

## 2. Avatar "delight" patterns (cheap WebGL r128 wins)

- **Idle micro-animation** — even non-VRM light-orbs: subtle sine bob (±2 cm, ~0.5 Hz) +
  slow y-rotation + gentle aura pulse. Desync phase per avatar (`id`-hashed offset) so a
  crowd doesn't breathe in lockstep. For VRM, a tiny procedural sway on Spine/Head via
  `humanoid` sells "alive" without an animation clip. Costs a few sin() calls/frame.
- **Emotes** — a small radial/hotbar (👋 🎉 ❤️ 😆 🤔) that (VRM) fires a blendShape preset
  envelope AND (all avatars) spawns a billboarded emoji sprite that floats up + fades
  (~1.2 s). Broadcast the emote id over the existing `avatar-update`/chat WS so peers see
  it. Reuses the name-sprite billboard machinery.
- **Entrance / spawn moment** — on join, scale-pop from 0 (ease-out-back), a one-shot
  expanding ring shader/sprite on the ground, brief aura flare. On leave, reverse
  (shrink + dissolve) instead of a hard `remove()`. Turns pop-in/pop-out into a beat.
  Hook `onRemotePlayerJoin` / `removeRemoteAvatarMesh`.
- **Name-tag / billboard polish** — current name is a flat sprite. Upgrade the texture:
  rounded translucent pill, 1 px accent border, soft drop shadow, role/handle line from
  the passport, a speaking dot that pulses when voice RMS > threshold (voice data already
  flows). Distance-fade opacity + slight scale-with-distance so far tags don't clutter.
  Keep it ONE sprite per avatar (redraw the canvas texture, don't add meshes).
- **Proximity reactions** — cheap distance check (throttled, not every frame): within N m,
  peers `lookAt` each other (VRM gaze or orb tilt), name-tags brighten, a faint "aura link"
  line/glow between close players. Gate on `body.room-open`, run at ~4-8 Hz not per-frame
  (CLAUDE.md rule 5: don't spam the main loop).
- **Voice-reactive** — map mic level to mouth viseme (`A` preset) for VRM, or aura
  intensity / ring scale for orbs. Data's already there from WebRTC.

All of the above are r128-native (sprites, canvas textures, sine math, blendshape floats),
no new deps, and mostly extend the sprite + `remoteAvatars` code already present.

## 3. Sci-fi FUI for Studio / peer-card (CSS-achievable, dark-theme-matched)

Match the existing purple-accent glass theme (`--accent` #a78bfa, `.glass-panel`,
`backdrop-filter: blur`). All achievable with pure CSS — no canvas, no libs.

- **Holographic panel** — the `.glass-panel` base already does the frosted look. Layer:
  a 1 px gradient border (`border-image` or a `::before` inset ring in `--accent-glow`),
  a faint corner-bracket motif (`::before`/`::after` with clipped borders on two corners =
  the classic HUD frame), and a very low-opacity animated conic/linear sheen sweeping
  across on open.
- **Scanlines** — a `repeating-linear-gradient(rgba(255,255,255,.03) 0 1px,
  transparent 1px 3px)` overlay via `::after` with `pointer-events:none; mix-blend:overlay`.
  Optional slow vertical drift (`@keyframes` translateY) = a moving scan bar. Keep opacity
  low so text stays legible; respect `prefers-reduced-motion`.
- **Glow tiers** — define 3 tiers as tokens: rest (`box-shadow` 0 0 8px accent@.15),
  hover (0 0 16px @.30), active/selected (0 0 24px @.45 + brighter border). Apply to the
  studio nav tabs (they already toggle `rgba(167,139,250,.16)` bg — add the glow ramp) and
  the peer card on focus. Text-glow (`text-shadow`) on headers only, sparingly.
- **Motion** — entrance: fade + translateY(8px) + slight scale, 180-220 ms ease-out.
  Tab switch: cross-fade section (the tabs already show/hide — add opacity transition).
  A one-shot "boot" reveal (clip-path wipe top→bottom) when the modal opens. Micro:
  buttons get a 60 ms press-scale. Cap everything, `prefers-reduced-motion: reduce` kills
  non-essential animation.
- **Peer / identity card** (the current GAP) — a compact holo card on peer click:
  portrait/face swatch, display name (glow header), role + handle from passport
  (`GET /api/passport`), a status/speaking dot, an accent data-line divider, and a couple
  of "stat" rows styled as FUI readouts (monospace `--font-mono`, dim label + bright
  value). Reads as a sci-fi dossier, built from existing `remoteAvatars` + passport data.
- **Restraint**: this is chrome, not the room. One accent hue, thin lines, low-opacity
  fx; avoid the z-index / neon overload CLAUDE.md warns about. Gate any room-space UI to
  `.room-open` and add new panel ids to the `index.html` gate.

---

## 4. Prioritized shortlist (top 5) — each maps to an EXISTING owner

| # | Idea | Extend (owner) | Effort | Why first |
|---|------|----------------|--------|-----------|
| 1 | **Wire `vrm.update(delta)` + springbones + auto-blink** into the render loop | main animate loop + `loadAvatarModel` (`app.js:8859`, `userData.vrm` already set) | **S** | One `update` call unlocks all VRM life (jiggle, expressions, gaze). Highest ratio; the lib is already parsing every VRM for nothing today. |
| 2 | **Name-tag → holo peer-card + speaking dot** (billboard polish + FUI) | name-sprite (`app.js:7772`/`7925`) + passport `GET /api/passport` | **M** | Closes the peer-info GAP, every user sees it constantly, pure canvas/CSS, no VRM dependency. |
| 3 | **Emote radial** (VRM blendshape envelope + floating emoji sprite, WS-broadcast) | Avatar Studio modal + `avatar-update` WS + billboard sprite reuse | **M** | Social delight; rides existing transport; graceful on non-VRM (sprite only). |
| 4 | **Idle micro-anim + entrance/leave beats** (bob/pulse, scale-pop ring, dissolve-out) | `onRemotePlayerJoin` / `removeRemoteAvatarMesh` + orb builder | **S** | Kills pop-in ugliness; sine math + one ring sprite; works on orbs AND models. |
| 5 | **Studio FUI pass** (holo panel, scanlines, glow tiers, boot reveal, reduced-motion) | `openAvatarSettings` inline `<style>` + `.glass-panel`/theme tokens | **S/M** | Pure CSS in the modal that already exists; makes the whole feature feel intentional. |

**Deferred (file as bd, not now):** VR first-person head-layer (do with the next VR pass),
humanoid IK / full-body VR tracking, webcam head-pose retarget onto VRM humanoid,
voice→viseme lipsync (nice follow-on to #3).

**Guardrails for whoever picks these up:** null-guard every engine global
(`if(!builderScene)return`); clamp VRM `delta`; throttle proximity/idle logic (≤8 Hz, gate
on `body.room-open`); redraw the single name sprite's texture — don't add meshes per tag;
add any new panel id to the `body:not(.room-open)` gate in `index.html`; honor
`prefers-reduced-motion`; verify console clean + feature live before calling done.
