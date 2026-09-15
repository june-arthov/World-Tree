# Percy — Perception Upgrade R&D

**Who:** Percy 🐝, the World-Tree perception scout. Today he taps an object and names it (canned insight
+ real metadata → wish). This plan grows him into a genuine **perceiving agent**: he sees the scape
(in stereo, for VR quality checks), hears our voices, and holds live context about who and what is in
the space — grounded entirely in organs we already trust.

## What Percy already has (build on, don't duplicate)
- **Eyes** — `tools/percy-eye.mjs` + `tools/eyecheck.mjs`: headless screenshot → the vision copilot
  (`POST /api/forge/ai`, persona:percy, Anthropic vision) → parses `WISH:` lines → `/api/wishlist`.
- **World scene-graph** — `server/services/world-api.js`: `GET /api/world/scene/:slug` projects the room
  as living objects (kind/pos/owner) + players (name/consent) + wish-context. This is *how AI sees* the space.
- **Telemetry** — `perfscope.js`: live ms/frame, per-object/shader cost attribution, warnings → Dr XR/Percy.
- **Scape self-test** — `scapecheck.js`; **targeting** — `percy.js` (tap→name→wish).
- **In-world life** — `percy.js` avatar in the forge (head/gaze/voice-to-face, the merged gaze-chain).

## The upgrades (ranked; each grounded in an existing organ)

### 1. CONTEXT AWARENESS — "Percy knows the room" (feasibility 5)
A live perception model Percy holds: fuse `GET /api/world/scene/:slug` (users + objects + media) with
`perfscope` telemetry into one structured **situation readout** — *who* is here (names, where, speaking?),
*what* is loaded (objects by kind, media panels, dreamballs), and *how it's running* (fps, heaviest object).
Refreshed on a bounded cadence (not per-frame). This is the substrate every other upgrade reads from.
- **Sketch:** `percy-context.js` (browser) + reuse world-api server-side; a `Percy.perceive()` returning
  `{users:[…], objects:{byKind}, media:[…], perf:{fps,worst}, summary}`. Feeds his insights + wishes so
  they're grounded in the actual space, not canned.

### 2. HEARING — "Percy hears our voices" (feasibility 4)
Percy taps the existing spatial-voice graph: `voice.onLevel(peerId, rms)` already fires per speaker
(it drives the avatar speak-ring). Percy consumes the same stream to know **who is speaking, how loud,
and for how long** — turn-taking awareness. Optional: route a short mic window to STT (the devterm-voice
STT lane exists) so Percy can act on *spoken* requests ("Percy, check the lighting"), bounded + push-to-talk.
- **Sketch:** subscribe to `voice.onLevel`; maintain a rolling speaker map in `percy-context`; a "someone
  addressed Percy" trigger. STT is a later, consent-gated stone.

### 3. BINOCULAR / STEREO SCAPE-QUALITY CHECK — "Percy's VR eyes" (feasibility 3, the novel one)
In VR the XR camera is an `ArrayCamera` with a **left + right eye**. Percy captures **both eyes** and runs
dual-screen quality checks a mono screenshot cannot: (a) **stereo consistency** — per-eye render matches
(no one-eye-only artifact, no swapped eyes); (b) **convergence / IPD sanity** — disparity is plausible at
the focal object (no eye-strain divergence); (c) **per-eye fill / foveation** — edges aren't degraded
past the P3 foveation lever; (d) **comfort flags** — excessive parallax on near objects, flicker between
eyes. On flatscreen he falls back to a synthesized stereo pair (render the scene from two offset cameras)
so the check runs everywhere.
- **Sketch:** `tools/percy-stereo.mjs` — headless: force a stereo pair (offset cameras or an emulated XR
  session), capture L/R, diff + disparity-map, send the pair to the vision model with a stereo-QA prompt,
  file `WISH:` lines. Mirrors `percy-eye.mjs` but two frames. Reuse `viewcam.js` (it already has the
  stereo/foveation notions) for the eye offsets.

### 4. PERCEPTION MEMORY + DELTAS — "what changed since I last looked" (feasibility 4)
Percy diffs successive `perceive()` snapshots: new objects, who joined/left, media added, fps regressions.
Turns his stream from "here's a frame" into "**this** got worse / **this** is new" — far higher-signal
wishes, and the basis for him narrating the space's evolution.

### 5. GROUNDED INSIGHTS (retire the canned lines) — (feasibility 5)
`percy.js` currently offers canned insights on tap. Once #1 exists, an object tap fuses the object's real
telemetry (its tri cost, whether it's the frame's worst offender, who owns it, is it in view of peers)
into the insight + wish — honest, specific, actionable. The theatrical NPC becomes a real QA scout.

### 6. FOVEATED ATTENTION — "Percy looks where it matters" (feasibility 2, research)
Instead of one whole-frame screenshot, Percy uses the telemetry to pick the **region of interest** (the
heaviest object / a flagged artifact) and captures a high-res crop there for the vision model — cheaper +
sharper diagnosis. Ties to the IVE variance-steered-budget idea: spend perception where uncertainty is.

> ✅ **SHIPPED 2026-09-15** — `tools/percy-fovea.mjs` (commit 7ddf0d2). Reads PerfScope's worst offender,
> projects it through the live camera to a screen crop (`foveaRect`, pure node-tested), and sends a 440px
> high-res crop to the vision lane instead of the whole frame. Degrades to full-frame when PerfScope is
> absent or the offender is off-screen. Verified live on forge: `foveated → "SphereGeometry" (44%)` and the
> resulting wishes are object-local (avatar bubble, icosahedron, floor grid) rather than whole-scene UI nits.

## Cross-cutting
- **Honesty (CLAUDE.md):** Percy's in-world chat NPC stays theatrical; these are the REAL perception organs
  behind him (eyecheck/vision/world-api), composed — no new fake surfaces.
- **Bounded:** every perceive/vision call is rate-limited (per-scape cadence, one vision call per pass) — Percy
  never spams the main loop or the LLM.
- **Consent:** hearing/STT + capturing peers is consent-gated (world-api already carries player consent flags).
- **Device-universal:** stereo check degrades to a synthesized pair on flatscreen; context/hearing work everywhere.

## Build order
1 (context) → 5 (grounded insights, trivial once 1 lands) → 2 (hearing) → 4 (deltas) → 3 (stereo VR check) → 6 (foveated).
