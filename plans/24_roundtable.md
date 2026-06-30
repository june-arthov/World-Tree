# 24 — THE ROUND TABLE — xibudojo.com/roundtable

> *Every world we built was a rehearsal for one room: a circle where dreamers sit as equals,
> blue hands of light reaching toward a shared center, and together they grow a living map of
> what they know. The table is round so no one is at its head. The map in the middle is the
> meeting made visible. This is the summary scene — the best of every RND skill, in one seat.*

The collaborative cornerstone. A **DreamBall scene** that folds every interaction skill we have
into one place: a round table where seated dreamers co-build **3D mind-maps of data & media**,
with spectral blue hands, hand-tracking↔controller choice, spatial voice, and the whole lib spine.

---

## The scene (what the user asked for)
- **Circular floor** under an **HDRI field background** (an equirect HDR sky — new: `lib/env.js`).
- A **podium of 3 steps** (a central stepped dais) with a **small circular table** on top.
- **Parametric seating ring**: N seats evenly placed around the podium, each a *perspective onto the
  center*. A dreamer **sits** at a seat → the seat becomes their vantage + their toolset.
- From a seat: a **"vehicle of interfaces"** (a seat-local radial/wrist menu) to **construct mind-maps
  of data & media in 3D together**, consistently, with everyone.
- **Spectral blue hands** for all; **switch hand-tracking ↔ wand controllers** from a headset UI option.
- All the RND upgrades + wishes-on-everything.

---

## ═══ RESEARCH — our RND + the communities on this path ═══

### What we already have (reuse — the 33-lib spine; do NOT rebuild)
| Need | Our lib (verified) |
|---|---|
| Multiplayer contract | `net.js` (parse + buildAuth/Join/Move/Chat/**ObjectSync**/**Claim**/**Release**/Emote) |
| Peer presence (blue body+head+hands) | `avatar.js` (`makePeer`/`interpPeer`) |
| Self blue hands (25-joint XRHand) | `spectralhands.js` |
| VR locomotion | `flymode.js` (thumbstick thrust + boost) · mobile `touch.js` |
| Input auto-check / mode poll | `scapecheck.js` (`inputMode()` hand↔controller) + `handtest.js` (`capabilities`) |
| 3D node-graph + tap-to-wire | **`ballroomdevterm`** node/wire pattern (kind `node`/`wire`, CubicBezier) — generalize |
| Move/rotate/scale a placed object | `edit.js` (gizmo, broadcasts `update`) |
| Travel in/out | `doors.js` + `portals.js` (PM1) |
| Shared chat + real AI | `chat.js` (`@merlin`) |
| Spatial voice | the WebRTC spatial-audio block in every scape |
| Camera FX (the "view") | `lens.js` (bloom/fisheye/chroma) |
| Council, upgrade loop, reactions | `guides.js` · `pulse.js` (BOOP quests in-world) · `emotes.js` · `chime.js` |
| In-scene console + VR keyboard | `devpanel.js` + `vrkeys.js` |
| Tool inventory / stability / verify | `dock.js` · `scapecheck.js` · `verify.js` |
| 3D wrist menu | `wristmenu.js` (rides controller, grip-ray select) |

### Net-new (we have NONE of these today — must build)
- **HDRI environment** → `lib/env.js` (vendor `RGBELoader` like we vendored `GLTFLoader`;
  `PMREMGenerator.fromEquirectangular` → `scene.environment` + `scene.background`; **procedural
  gradient-sky fallback** if no `.hdr` asset, so it never hard-depends on a big/remote file).
- **Parametric seating** → `lib/seating.js` (pure seat-transform math + sit/stand + seat claim).
- **Reusable mind-map builder** → `lib/mindmap.js` (generalize the devterm node/wire into a mountable
  lib: text + **media** nodes, tap-to-wire, layout, net-synced).

### The communities on the same path (what to borrow)
- **Noda** (noda.io — the direct ancestor): map & connect nodes in immersive 3D; **multiplayer
  avatars**; **spatialized audio with concurrent breakout groups on the same map**; speech-to-text to
  capture ideas fast; Miro bi-directional sync. → Borrow: breakout-by-position voice (we have spatial
  voice), speak-to-make-a-node (later: tie chat/voice → node), one-map-many-builders.
- **Mozilla Hubs** (lineage): **near-zero-friction join** (URL → you're in), customizable avatars,
  **spatial audio by position**, teleport locomotion. → We already match (guest auth + doors + spatial
  voice). Keep the friction near zero; a seat should be one tap.
- **WebXR input** (Apple Vision Pro natural input + W3C Hand Input + Babylon): apps **cannot force**
  hand-vs-controller — the device decides; you **detect** via `inputsourceschange` + connected/
  disconnected and **abstract** so swapping is seamless. **`transient-pointer` (pinch)** is the
  universal select on hands. → Our "switch from a headset UI option" = a panel that *reports* the live
  mode (scapecheck) + lets you pick a *preferred targeting* (ray / pinch / poke) and shows how to swap
  (set controllers down → hands), honestly: we adapt, we don't override the runtime.
- **Immersive analytics research** (shared pointers to direct attention, annotation, session capture).
  → Borrow a **shared focus pointer** so a speaker can point the table at a node (RT7).
- **Unity Asset-Store OpenXR demo rooms (honest read).** Unity packages (C#/UPM, Unity engine + the
  OpenXR plugin + XR Interaction Toolkit) **do NOT port** to our stack (Three r128, vanilla JS, browser
  WebXR) — there is no drop-in. What DOES transfer is the **interaction vocabulary** those demo rooms
  standardised, which becomes our parity backlog: ray-interactor + **poke/near-interactor** + grab,
  **socket/snap placement**, teleport + **snap-turn**, **hand-menu/wrist-menu**, hover/select states,
  haptics. We already mirror several (spectralhands, wristmenu, flymode, edit-gizmo, scapecheck input-
  detect); the gaps to mirror → **poke/near-touch UI, snap-sockets for seats/nodes, snap-turn comfort,
  haptic pulses** (RT5/RT6). Reconciled, not imported — see [[webxr-sandbox-rnd]] [[node-vr-swisscheese]].

*Sources:* [noda.io](https://noda.io/) · [Noda multiplayer (RoadToVR)](https://www.roadtovr.com/noda-vr-mind-mapping-multiplayer-quest-release-date/) · [Mozilla Hubs](https://hacks.mozilla.org/tag/mixed-reality/feed/) · [WebKit: Natural Input for WebXR (transient-pointer)](https://webkit.org/blog/15162/introducing-natural-input-for-webxr-in-apple-vision-pro/) · [W3C WebXR Hand Input](https://www.w3.org/TR/webxr-hand-input-1/) · [Babylon WebXR controller support](https://doc.babylonjs.com/features/featuresDeepDive/webXR/webXRInputControllerSupport) · [three.js PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html) · [Collaborative immersive analytics (MDPI)](https://www.mdpi.com/1999-5903/16/5/147) · [yFiles AR/VR graph viz](https://www.yfiles.com/solutions/use-cases/ar-vr-graph-visualization)

---

## The net contract (consistency = reuse the proven verbs)
- **Seat** = the `room-object-claim` / `room-object-release` verbs (already in `net.js` + `handler.js`),
  uuid `rt-seat-<n>` → a seat is **exclusive** (one occupant) for free; peers render the claimer in
  that seat; release on stand/leave. Sitting snaps your `dolly` to the seat transform, facing center.
- **Mind-map node** = `room-object-sync` `kind:'node'` `{scape:'roundtable', id, pos:[x,y,z], label,
  nodeType, media?}` (media = image/GLB URL → textured plane / model). **Wire** = `kind:'wire'`
  `{id, from, to}`. Move/scale via `edit.js` `update`. This is the devterm pattern, generalized — so
  the same skill we proved in the cockpit now serves the table.

---

## ⏭ The ralph plan (RT — round table)
- **RT0 — Research + plan. ✅ (this doc.)**
- **RT1 — The room shell. ✅ SHIPPED `9891f43`.** `public/roundtable/index.html` on the ballroom
  template: circular floor, 3-step podium + central table, parametric seat ring (8 cushions), **`lib/
  env.js` HDRI sky (procedural gradient fallback — field/dusk/void)**, fog, full spine (net/avatar/
  doors/portals/chat+voice/spectralhands/flymode/touch/scapecheck/dock/guides/emotes/pulse/devpanel/
  invite/verify). `/roundtable` alias added. Archimedes caught 2 bugs (emotes.bar()→fire; env throw
  abort→guarded). Cold-verified: serve 200, env 5/5, parse, 2-socket MP join (animState=roundtable),
  slop🟢 cornerstones🟢. *Eyes/Quest pass owed.*
- **RT2 — Parametric seating ✅ SHIPPED `f9ca25e`** (`lib/seating.js`). Pure `seatTransforms(n, radius, seatY, center)` math
  (node-testable) + sit/stand (snap dolly, face podium) + **seat claim/release** over the claim verbs +
  render peer occupants in their seats. *2-client verify: a claimed seat is exclusive + visible to the
  other client.*
- **RT3 — The collaborative mind-map (`lib/mindmap.js`) — Noda/Obsidian in the air above the table. ✅ SHIPPED `b86de12`.**
  3D floating note-nodes that **parent to each other with lines** (directed edges), graph-style, like
  the GitHub canon ([vasturiano/3d-force-graph](https://github.com/vasturiano/3d-force-graph),
  [akasha](https://github.com/chntnm/akasha) = Obsidian-vault→3D, the Obsidian 3D-Graph plugins).
  Generalize the `ballroomdevterm` node/wire pattern into a mountable lib:
  - **Node** = a floating card above the podium: title + body text (Obsidian-note flavour; markdown-ish
    later), a colour by type, in/out pins. Place with the wrist-palette 🧠 Mind-node or a + button.
  - **Edge / parent** = a line (straight or CubicBezier) from node→node; **tap-to-wire** (devterm
    pattern): tap A → tap B → linked. Directed = parent/child; bi = association (Obsidian backlink).
  - **Sync** = `room-object-sync` `kind:'node'` `{id,pos,title,body,nodeType}` + `kind:'wire'`
    `{id,from,to}` — the proven verbs; **move/scale via `edit.js`** (`update`). Everyone sees the same
    graph grow.
  - **Layout** = manual placement first (grab & set, RT/HW); **optional gentle force-directed** pass
    (d3-force-3d-style, throttled — NOT every frame) as a toggle, since per-frame physics janks.
  - *2-client verify: a node + an edge A makes appear for B intact; B can re-parent it.*
- **RT4 — Media nodes. ✅ SHIPPED `01d332f`.** Drop an image → textured-plane node; drop a `.glb` → model node (reuse
  `glb.js`). A node can carry data *or* media. *Honest on where the media is hosted (our uploads dir).*
- **RT5 — Hands & the input-mode option.** Spectral blue hands for self + every peer; a **headset UI
  panel** that reports the live mode (scapecheck `inputMode`) and lets you pick preferred targeting
  (ray/pinch/poke), pinch = universal select; honest note that the runtime owns hand-vs-controller.
- **RT6 — The "vehicle of interfaces" (per seat).** A seat-local radial/`wristmenu` toolset: add
  node · add media · wire · emote · voice · summon · focus. One tap from sitting to building.
- **RT7 — Perspectives & consistency.** Per-seat camera framing (`lens`), a **shared focus pointer**
  (point the table at a node to direct attention — from the immersive-analytics research), spatial-voice
  breakouts (Noda-style) so two pairs can work the same map without colliding.
- **RT8 — Council, wishes & the dance.** `guides` narrate the table; `pulse` surfaces the round-table's
  BOOP quests; `portals`/`doors` link it to every world; **wishlist hook on every UI** (the wishes-on-
  everything directive) so the table keeps upgrading itself.

*Each phase also owes the live eyes/Quest pass (button render + in-headset feel) — only the crew can do it.*

## 📻 Subspace Radio (audio themes) — `lib/radio.js` ✅
A sci-fi jukebox: a 3D console object by the table (glowing screen + EQ bars) + a 2D control frame —
both layers of one radio (reached via 📻 tool button, the wrist-palette 📻 door, or pointing at the
console). Default station = **"North Star Compass"** (the Suno link). Play/pause · prev/next · volume ·
**add a song by direct URL** · **upload audio/video** · live **waveform/signal** indicator. Video
sources also paint the console screen (VideoTexture). HONEST: a `suno.com/s/<code>` page is HTML, not
a stream — Radio tries to play it and falls back to OPENING the page; paste a direct `.mp3`/`.mp4`
(or upload) for true in-scene streaming + a REAL analyser waveform (decorative sweep otherwise, never
faked). Reusable in any scape.

## The law
Reuse the proven spine; build only `env`/`seating`/`mindmap` new · seats = the claim verb (exclusive
for free) · mind-map = the devterm node/wire generalized · don't force the XR input mode (detect +
adapt) · HDRI must fall back gracefully (no hard remote dep) · verify the meeting with two clients ·
wishes-on-everything · `web/` untouched · null-guard every engine global.

## Next
~~RT1~~ ✅ shipped (`9891f43`). Build **RT2 (parametric seating — `lib/seating.js`)** so the circle is
real (sit/stand, seat = claim verb), then **RT3 (the shared mind-map)**, the heart of the table.

Scrolls: `ballroom/index.html` (template) · `ballroomdevterm` (node/wire) · `lib/{net,avatar,edit,
spectralhands,flymode,scapecheck,wristmenu,lens,doors,portals,glb}.js` · [[noda-integration]] ·
[[poem-connectome]] · `15_self_upgrading_loop` · `23_portal_mask_mythos`.
