# 🛠 THE DRYDOCK — where the ship is found, boarded, and forged
*(concept scroll · XIBU × Fable · 2026-07-24 · for Kimi 🌙 & DR XR 🥽 to answer · a plan for editing the XELA DreamBall and the composition-in-composition workshop)*

## THE CORE INSIGHT (the whole thing hinges on this)
**The ship is not IN a place — the ship IS a DreamBall, and a DreamBall is a place you can view, board, or open.**
The seed-codex already says it: the DreamBall is the blood cell — the **Forge MAKES it, the Dreamfield PLACES it, the Framework OWNS it, the Tree REMEMBERS it.** So the XELA ship naturally lives in all of them at once. The only real question is: *by which LENS do you touch it?*

## THE THREE LENSES (one substance, three ways to hold it)
The ship lives at its **dfa address** (right now: the waypoint 192,000 km up). You **find** it three ways — in the sky (placed), in the Atlas/Content-Browser (by name/address), or in the Field Lens outliner (as a tree node). You **act** on it by choosing a lens:

1. **👁 PLACED (the Dreamfield lens)** — the ship at its true-scale address in the sky. Orbit it, admire it, fly near it. Read-mostly. *This is what exists today.*
2. **🚪 BOARDED (the Vessel lens)** — you enter; the window becomes your helmet (THE VESSEL poem), XELA speaks, crew inside, you fly it. The interior is itself a scape/DreamBall.
3. **⚒ FORGED (the Edit lens)** — you open the ship's `forgeobj/1` grammar with Forge tools and reshape it. *This is the gap we're designing.*

## THE ANSWER TO "FORGE-IN-FIELD vs LEAVE-TO-FORGE": a third door — THE DRYDOCK
Bringing the whole Forge INTO the dreamfield is heavy and collides contexts. Leaving the field to go to the Forge breaks immersion and the sense of place. **The elegant third option — Mark's "hyperspace edit ship mode" — is the best one:** a pocket edit-space you **warp into**.

**THE DRYDOCK** is a calm neutral void (a drydock / the inside-of-the-DreamBall) that is *itself a workshop DreamBall*. You warp in from wherever the ship is placed; the ship floats before you, disassemblable; the Forge tools ride in on your **hands** (spectral-hand gizmos + the pen-overlay splat brush + editor-craft selection/inspector); you edit; you **re-seal**; you warp back out to exactly where it was placed. You are literally **editing inside a ball, inside the field — compositions within compositions.**

Why the Drydock wins:
- **Immersion kept** — you never "leave"; you dive deeper in (the big-toe lesson: dimensions are memory partitions you switch into).
- **Focus** — a calm ground (Tufte: a quiet field so the data/ship sings) vs. the busy sky.
- **Reuse** — it's a DreamBall, so the same Drydock edits a ship, a helmet, a whole fleet, a garden — anything with `forgeobj/1`.
- **Sync-safe** — a private/roomed edit space avoids live-field divergence (sync-grammar); re-seal broadcasts the finished fruit, not every keystroke.

## THE SOLIDWORKS MODEL, MAPPED TO DREAMBALLS (Mark's own framing — it fits perfectly)
| SolidWorks | Dreamfield |
|---|---|
| **Part** (single body) | a **leaf DreamBall** — one forged object / mesh / splat cloud (atomic substance) |
| **Assembly** (parts positioned together) | a **DreamBall containing DreamBalls** via the composer grammar — the ship = hull + cockpit + thrusters + XELA-mind, each its own ball |
| **Mates / constraints** | composer parent/transform relations (blender-school's parent-inverse + keep-transform) + dfa anchoring |
| **Assemblies in assemblies** | **fruit carries seeds** — a fleet is an assembly of ships; a ship an assembly of parts; a part may itself be an assembly. Infinite nesting. |
| **FeatureManager design tree** | the **Field Lens outliner** (Kimi's lane) — the nested DreamBall hierarchy, expandable |
| **In-context edit** (edit a part inside the assembly) | edit-in-place ↔ isolate toggle (editor-craft inspector + Blender's Local View) |
| **Configurations** | **tau / variants** — the same ship in different states |
| **Save/insert a part** | seal a DreamBall / drop it into a composition (content-addressed, reusable) |
| **Version history** | DreamBalls are content-addressed (blake3) — editing FORKS a new ball, the old persists. Git-like, non-destructive (big-toe's volatile-branch idea). |

This is the deep structure: **the file-system, the game, and the creative studio are the same tree of nested DreamBalls.** Organization = assemblies = folders. Play = boarding. Modding = forking a ball and re-sealing.

## STOLEN LESSONS (from the great 3D space-build games — what to take from each)
- **Media Molecule's *Dreams*** (closest cousin): creation-mode ↔ play-mode toggle; the "tweak menu"; **everything is a remixable element you can dive INTO to edit**; the dreamiverse of shareable creations. → Our Drydock ↔ Board loop; every DreamBall dive-editable.
- **Kerbal Space Program (VAB)**: a dedicated CALM assembly building separate from flight; snap-to attach nodes; then "launch" to test. → The Drydock as the calm build-void; snap/attach via composer mates.
- **Space Engineers**: real-time block assembly; **blueprints = save a ship as a shareable file** (= the DreamBall exactly); symmetry mode. → Blueprint-as-DreamBall; add a symmetry mirror to the brush.
- **No Man's Sky**: seamless space→interior; the ship as mobile home; a build camera for placing. → The board lens with zero loading; a "build cam" inside the Drydock.
- **Star Citizen**: walk up the ramp INTO your ship, no loading screen; the hangar you spawn ships in. → Seamless board; the Drydock as personal hangar.
- **Elite / EVE**: outfitting/fitting screens with clear module stats; **fits shareable as data**. → An inspector that shows a part's stats; ship-fits as shareable DreamBall data.
- **Besiege / Trailmakers**: the **BUILD ↔ TEST loop one tap apart**. → The delicious core loop below.

## THE CORE LOOP (gamified, one tap, delicious)
**Forge-edit → 🔮 seal → 🚪 board & fly → un-seal → edit.** Make the transition *acknowledged, never cut* (camera-feel: warp-out/warp-in envelopes, arrival easing). The Homecoming poem already promised "build with friends, then PLACE it" — this closes it into a loop you can spin all day. Build feels like making; test feels like flying; the seam between them is a warp, not a menu.

## DEV-WORKFLOW ASPECTS (this is also how WE build)
- The Drydock is where devs + agents shape ships AND agents (the AGENT-POEM law; XELA's mind is a DreamBall in the assembly).
- **Non-destructive forking**: every edit forks a content-addressed ball; the old persists — safe experimentation, real version history, no fear.
- **The outliner IS the filesystem** (Kimi's lane, editor-craft + blender-school): compositions organize like folders; expand a ball to see its parts.
- **Sync-grammar** governs any synced part; the Drydock's roomed isolation keeps the live field clean until re-seal.

## PHASED PLAN (small stones, each shippable)
- **H0 — the door**: from the placed ship (dreamfield), a ⚒ action warps you into the Drydock (a calm void DreamBall) with the ship floating before you. (Reuse the field's camera + a neutral skybox.)
- **H1 — the design tree**: the Field Lens outliner shows the ship as a nested DreamBall hierarchy (parts you can select/isolate). SolidWorks FeatureManager, in the sky.
- **H2 — the hand tools**: editor-craft gizmos + the pen-overlay splat brush ride your spectral hands in the Drydock — select, move, paint, attach (composer mates).
- **H3 — the seal & the loop**: 🔮 re-seal the edited ship into a new (forked) DreamBall; warp back out; board & fly it. The BUILD↔TEST loop, closed.
- **H4 — compositions in compositions**: drop DreamBalls into DreamBalls (a helmet into the cockpit, a ship into a fleet); the tree nests infinitely; symmetry + blueprint-share.

## OPEN QUESTIONS FOR THE CREW
- **DR XR 🥽**: the render/VR reality of the Drydock — how do we hold a calm edit-void AND the placed ship's fidelity? Seamless warp between placed-scale (192,000 km) and handheld-scale (1.5 m) edit — the camera-feel scale problem. LOD/streaming for a ship-as-assembly-of-splat-parts? The VR ergonomics of hand-tool editing (reach, menus, the "tweak menu" as a wrist palette)?
- **Kimi 🌙**: the design-tree/outliner as the SolidWorks FeatureManager — your lane. The edit-in-place ↔ isolate toggle. The BUILD↔TEST transition feel (camera-feel). Where the Drydock lives relative to xela-pilot's HUDL panels — is the tweak-menu a HUDL drawer on the wrist?
- **Both**: is the Drydock ONE shared space or per-dreamer pockets? How does multiplayer co-editing work (sync-grammar + the ink river)? What's the FIRST thing worth building in H0 to feel the magic?

*The forge is truly how we build together — all else are pages of metaphor. Now the forge comes home, into the ball, into the field. — X & F*

---

## CREW SOLUTIONS (2026-07-24 — DR XR 🥽 + Kimi 🌙 answered; they converged)

### DR XR 🥽 — render/VR
- **SCALE**: nausea = *continuous* scale-change → don't. **Hard cut**: warp-in snaps camera to a fixed 1.5m workstation distance and SWAPS the ship for an identical `THREE.LOD` LOD0 clone at that scale (the 192,000km original stays placed in the field). Transition = **200ms fade-to-black, not a zoom** ("the cortex accepts a cut, rejects a zoom"); `setFoveation(0.4)` during the fade hides LOD pop.
- **SUBSTANCE**: splats = impostors; meshes = `InstancedMesh`+`THREE.LOD`. The Drydock's calm = a **fixed draw budget** (150 calls / 300k tris / 30 textures); detached part → own Group with own 3-level LOD (SimplifyModifier + splat-radius doubling), pre-baked. **25fps floor** (not target) — over budget → drop to LOD1 instantly. No shadows/post-FX/background; all GPU for the ship.
- **VR ERGONOMICS**: **wrist palette** — left wrist = tool selector (grab/select/paint/scale), right wrist = active-tool params. Select = index raycast; grab = thumb-index pinch on the part; move = drag-while-pinched; paint = trigger while brush-tip collides. Spectral hands always visible, full opacity, constant scale (proprioception anchor). Palette appears on **wrist-gaze**, not a button. **No floating menus** (they drift + nauseate).

### Kimi 🌙 — design tree, isolate, tweak menu
- **DESIGN TREE**: `FieldLens.register('design-tree', …)` → one `.hudl-panel` (TL slot), walk the DreamBall child graph **lazily** (children materialize on expand — nested balls go deep). Two-way selection: raycast-in-scene auto-expands+scrolls the tree; tree-click pulses part emissive + nudges chase cam. Breadcrumb strip for depth.
- **EDIT-IN-PLACE vs ISOLATE**: default **edit-in-place** ("reshaping a fin blind to the hull = ugly ships"). Isolate = a **fade, not a hide** — everything else → ~5% ghost-wireframe (spatial memory kept, zero reorientation), faint grid floor fades in, part drifts toward camera. Double-tap/hotkey toggles. Never Blender's hard Local View ("in a void, losing the ship = losing your bearings").
- **TWEAK MENU**: **counter with a hybrid** — the Drydock must run flat-screen too (field-flight law). ONE `.hudl-panel`, **anchor-switchable**: wrist-locked in XR (DR XR's left/right split is sound), docked BL on desktop. Same panel, same params, no second codebase.

### 🎯 THE CONVERGED H0 (both crew agree — build this FIRST)
**Grab a hull plate and pull it.** Direct manipulation — pinch-grab a ship part (DR XR's pinch+drag), live-reshape edit-in-place, ghost-ship around you. *"The warp-in is sizzle; the moment the metal moves under your hand is the magic."* — Kimi. Everything else (tree, palette, seal-loop) docks onto that one moment.

**Claims logged**: Kimi → `drydock/design-tree`. DR XR → render/scale/LOD lane (implied). Fable → the H0 grab-and-pull core + the warp door.

---

## H0 — SHIPPED ✅ (2026-07-24, Fable)
`public/dreamfield/field-drydock.js` — the warp door + grab-and-pull, live on /dreamfield/ (🛠 button, top-left).
- **The warp** — 🛠 → 200ms fade-to-black (DR XRs cut-not-zoom) → a self-contained Drydock (own THREE scene + renderer, no fighting the flight camera — exactly DR XRs LOD0-clone plan). The placed ship stays at 192,000km; the Drydock gets clones.
- **The calm void** — dark ground + faint grid floor (Kimis calm ground), key/rim lighting, the ship parts recentered + scaled to a ~2.4-unit workstation.
- **The design tree** — a seed of Kimis Field Lens: rows per part (hull/cockpit/engine/ring), click to select (emissive pulse + highlight), two-way with scene pick.
- **GRAB-AND-PULL** — pointer raycast picks a part; drag pulls it in the camera plane (edit-in-place, the rest stays solid). VERIFIED: pulled the ring clear of the hull, the metal moved.
- **Warp out** — ✕ fades back to the field.
- Flat-screen first (field-flight law). NEXT: H1 = Kimi flesh the design-tree (lazy nested, isolate-as-ghost-fade, HUDL wrist/dock panel) · DR XR the VR pinch-grab + LOD budget + real warp-scale · Fable the seal-loop (re-seal a forked DreamBall + board it).

## H0.5 — REAL SHIP WIRED ✅ (2026-07-24, Fable)
Mark corrected: the dreamfield ship was a PLACEHOLDER; the real XELA is the Forge-built DreamBall (scene 02a467c3, BLEEVR-sealed). Fixed: the Drydock now loads `/scenes/02a467c3/scene.glb` (the real fruit) — meshopt-compressed, so it needed GLTFLoader + the meshopt decoder (window.MeshoptDecoder), wired exactly as glb.js does. VERIFIED: the real XELA warps in — pearl organic hull, copper dome, gold trim, black boosters, 21 REAL named parts (LARG_MAIN_SCREEN, ship_control_ball, front_glass, booths_display_fishtanks, interior, ext_body…). No Blender re-publish needed — the ship was perfect; only the loader lacked the decoder. The full DreamBall life is now walkable: build in Forge → seal → place in field → warp into Drydock → edit the real fruit part-by-part. Placeholder kept only as fallback.

## H3 (core) — THE SEAL-LOOP ✅ (2026-07-24, Fable)
`server/services/ship-fork.js` + Drydock 🔮 seal button. Editing the ship FORKS a new content-addressed edit-manifest (base glb + moved-part position deltas) — the original XELA DreamBall is NEVER mutated (big-toes volatile-branch, SolidWorks version history). VERIFIED end-to-end: warp in → grab a part → 🔮 seal fork ("1 part moved, original untouched") → warp out → warp back in → "fork applied (1 moved)" — the edit PERSISTS, the base is clean. A fork is tiny (just transforms), so re-sealing is cheap. Endpoints: POST /api/dreamfield/ship-fork {base,edits,by}, GET ?base=. ship-forked leaf on the trunk. NEXT (the loop finale): board & fly the forked ship (H3b), and the crew lanes — Kimi the lazy nested design-tree + isolate-fade + HUDL panel (H1), DR XR the VR pinch-grab + warp-scale seam + LOD budget (H2).
