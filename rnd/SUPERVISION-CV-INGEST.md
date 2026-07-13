# supervision (roboflow) — CV ingest + the "Percy sees geometry" plan (2026-07-13)

Master handed 3 funded DeepSeek keys + roboflow/supervision, asking: do more keys make testing
faster? can we do 4D frame-animation checks + CV of scape/scene/UI + user-action to highlight UX
context and feed the wishlist? Study in the context of agent dev.

## What supervision actually is (fetched from the repo, MIT, 48k★)
A **local Python** CV toolkit (Python ≥3.10). Its power is a small set of composable concepts:
- **`Detections`** — ONE model-agnostic data contract `{xyxy, class, confidence, tracker_id}` that
  every detector (YOLO/Transformers/…) normalizes into, so detections flow through the rest with no
  conversion. *This unified contract is the real idea — the same "give the projections their net.js"
  shape we keep rediscovering ([[system-loom]]).*
- **Annotators** — box / label / mask / **trace** (motion trails) / **heatmap** (density) overlays.
- **Trackers** — ByteTrack: persistent object identity + trajectory across frames.
- **Zones** — PolygonZone / LineZone: region occupancy, **dwell time**, directional crossing counts.
- **Video utilities** — frame-sequence processing.

## The doctrine call: adopt the CONCEPTS, refuse the Python engine on prod
Same as every prior ingest ([[quantmind-ingest]], [[graphify-ingest]], [[hermes-agent-ingest]]…): this
is a **Node/root production box** — no `pip install supervision`, no Python CV runtime on prod. But the
concepts are gold, and here's the insight that makes them cheap:

**supervision detects objects in PIXELS because it has no ground truth. We DO.** The DOM is the
authoritative detector of our UI; the Three.js scene graph is the authoritative detector of our 3D
objects; the multiplayer event stream (`eventlog.js`, player-move) is the authoritative tracker of our
users. So for most of what master wants we need **zero ML and zero vision-LLM** — just supervision's
*Detections contract + Zones + Trace/Heatmap + frame-loop* applied to sources we already own, in pure JS.

## The clean 3-layer architecture (this is the agent-dev answer)
```
  SEEING (cheap, local, no LLM)          THINKING (text — the 3 DeepSeek keys)      JUDGING (vision LLM only)
  ────────────────────────────           ─────────────────────────────────         ────────────────────────
  DOM rects      ┐                        percy  ┐  read the detection report,       "does this LOOK broken/
  Three objects  ├─► Detections{xyxy,     drxr   ├─ narrate the UX finding,          ugly/low-contrast?" —
  MP player-move ┤   kind,id,conf}  ─────► alethia┘  write context-stamped WISHES     needs a VISION model
  puppeteer frames┘  + Zones/Trace/diff              (percy-eye + round tags)          (NOT DeepSeek — separate)
```
Geometry/pixel math produces Detections for free → the **text agents reason over them and file wishes**
→ a **vision LLM** is needed ONLY for pixel-judgment we have no ground truth for. Clean separation of
concerns, and it tells us exactly what the keys buy.

## Do more DeepSeek keys help? (direct answer)
- **YES for the THINKING layer.** Verified all 3 keys FUNDED (text). More keys = run the council /
  percy-wake / the narration agents **in parallel** without draining one balance or hitting one key's
  rate limit, + **per-agent attribution/revocation/balance-cap** (each agent's spend is its own). Wired
  this turn: `LLM_KEY_PERCY / LLM_KEY_DRXR / LLM_KEY_ALETHIA` (the second triangle), each answering live
  through its own key (percy→"Kzzzzt.", drxr→"Ozone.", alethia→"Gladly"). This directly speeds up
  agent throughput and the detections→wishes step.
- **NO for the SEEING layer.** Verified all 3 keys **REJECT images** (DeepSeek is text-only:
  400 "Failed to deserialize"). They cannot analyze a screenshot. But — per the architecture above —
  layers SV1–SV4 need **no vision at all**; only the JUDGING layer does, and that still awaits a
  vision key ([[agent-percy]] percy-eye sovereign seam: `LLM_VISION_KEY` via OpenRouter Gemini-Flash).

## Phased plan (SV1–SV6), agent-dev context — reversible, no prod Python
- **SV1 — the JS Detections contract.** `tools/sv-lite.mjs` (or `server/lib/`): the tiny shape
  `{xyxy:[x,y,x,y], kind, id, conf}` + 3 adapters: `domDetections()` (panels/buttons from
  `getBoundingClientRect`), `sceneDetections()` (Three objects projected to screen via camera), and
  `userDetections()` (avatar positions from the MP stream). No deps. The contract everything else reads.
- **SV2 — Zone/overlap analyzer → UX wishes.** Screen zones (corners / HUD band / center-stage) +
  occupancy + **overlap** + dead-space → a "UX zone report." Generalizes the forge's existing
  repulsion/overlap solver ([[refine-systems-ux]]). Output: "top-left zone has 4 overlapping panels" →
  wish. Pure JS, no key.
- **SV3 — 4D frame-animation check.** The "4D" = 3D + time: `tools/framecheck.mjs` captures a puppeteer
  **screenshot SEQUENCE** over N seconds and pixel-diffs consecutive frames → frozen-frame (stall/jank),
  motion magnitude, tearing. Extends `tools/eyecheck.mjs` (single shot → sequence). Catches "the idle
  animation froze / the scene never moves / it stutters" headless. Pure JS, no key, no Python.
- **SV4 — user-attention heatmap.** Replay the MP eventlog (`eventlog.js` player-move) → dwell +
  trajectory + zone-crossing (the ByteTrack/LineZone concept, over data we already log) → "where users
  actually gather / which portals they cross / dead scapes." **Prioritize wishes by REAL usage.** Reads
  existing data, no key.
- **SV5 — agent narration → wishes.** The 3 DeepSeek agents read SV1–SV4 reports and write
  context-stamped wishes (this is percy-eye for *geometry + usage* — needs NO vision key). Ties to the
  round-tagging + boop quest-board flow already built.
- **SV6 — (deferred, OFF-BOX) true ML detection.** If we ever want real pixel-level object detection
  (segmentation, saliency), run **supervision in a Python SIDECAR on a SEPARATE machine/container** and
  talk to it over the bounded-capability bridge ([[trinity-bridge-tetrahedron]] / [[bleevr-bridge]]) —
  **never `pip` on the prod root box.** Only if SV1–SV5 prove we need more than ground-truth geometry.

## Refused / boundaries
- No Python CV runtime on prod (Node/root box). No `pip install supervision`, no YOLO weights on the VPS.
- Key VALUES live only in `.env` (gitignored, never committed/echoed); docs/memory name env vars only.
- Vision (pixel-judgment) is a SEPARATE concern from these keys — it needs a vision model, not DeepSeek.

**One line:** supervision's real gift is the *Detections-as-one-contract + zones/trace/heatmap + frame
loop* — and because our DOM/Three/MP-stream already ARE ground-truth detectors, we get UX-zone reports,
4D animation checks, and a real-usage attention heatmap in pure JS with no vision LLM; the 3 DeepSeek
keys fuel the text agents that turn those detections into wishes, and a vision key is needed only for
"does it LOOK wrong" pixel-judgment.
