# Plan 60 — Masterful Media Ingest: drag it in, Percy knows what to do with it

> Mark: right-click options to load media/folders from the desktop/device; **drag anything into the terminal
> area and it auto-knows what/how/when/where/who/how-much** and routes it. This is the ingest spine — and it
> has a soul: **Percy 🐝 (the perception-bot) CLASSIFIES what's dropped.** Reuse-first over assets.js, the
> TB5 deploy-lane, [[wish-context]] (origin circuitry), [[nine-elements]] (classification), and Percy/brain.

## The one idea
Dropping media = a **perception event**. The system doesn't guess — it *perceives*: type it, stamp it, let
Percy taste it, then route it with full provenance. "What/how/when/where/who/how-much" = the wish-context
circuitry, filled automatically.

## The six W's, auto-filled (this is "it knows")
| Facet | How it's known (no user typing) |
|---|---|
| **what** | MIME/extension → kind: image · glb/gltf · audio · video · hdri · text/md · folder · splat |
| **who** | the uploader handle (localStorage ff_name / owner token) |
| **when** | timestamp (stamped server-side) |
| **where** | the surface + context it was dropped into (devterm / a scape / the dome) |
| **why** | **Percy perceives it** — `/api/brain persona:percy` given {name,kind,size,preview} → a one-line "what this is + what it's for" + suggested route |
| **how-much** | size + count + a cost/weight note (ties the toroidal-value + timetoken metering) |
→ all captured as a `context{}` object exactly like [[wish-context]], so every ingested item carries its
origin circuitry (routing + provenance edges).

## UX (Mark's asks)
1. **Drag-into-terminal (universal drop-zone).** A `dragover/drop` overlay on the devterm page (and any
   scape) — drop files → read via FileReader → upload → classify → route. Visual "🐝 Percy is tasting…" then
   "→ landed in <where>". Folders via the **File System Access API** (`showDirectoryPicker`) for bulk.
2. **Right-click context menu.** On the terminal area: `📂 Load media…` (file picker), `🗂 Load folder…`
   (directory picker), `📋 Paste media`, `🐝 Ask Percy to sort my drop`, `⚙ Ingest settings`. A small
   custom menu (contextmenu event), themed.
3. **Device/desktop memory.** Browser sandbox = File System Access API (pick files/folders on demand — no
   silent disk access). Desktop *app* memory (Percy's DXcam/hands) stays desktop-side, reached via the bridge.

## Routing (what Percy's classification triggers)
- **image** → media wall / asset (`/api/assets`) → optionally a skydome layer ([[web-vr-ui-rnd]] env-layers).
- **glb/gltf** → `/var/www/scenes` + manifest → walkable in `/worlds` + `/gallery`.
- **hdri (.hdr/.exr)** → env / a skydome layer.
- **audio** → the room jukebox/radio playlist (plan 59).
- **video** → a skydome video layer / media panel / watch-party.
- **splat (.ply/.splat)** → the splat pipeline ([[dreamball-rendering-spec]]).
- **text/md** → World-Tree Recall corpus + optionally raise a wish.
- **folder** → bulk: classify each, route each, report a manifest.
All via the bounded, gated lanes (TB5 promote / assets) — never arbitrary paths; safe types only.

## x10 amazing ideas
1. **Percy narrates the ingest** — TTS/Kzzzzt "Mmm, this .glb tastes like a doorway — I put it in the gallery."
2. **Auto-thumbnail** on ingest (image/GLB preview → the gallery card; ties the council's publish-thumbnail).
3. **Provenance graph** — each item's context{} becomes edges in the folder/poem graph (who dropped what, when, where) → SkyGraph.
4. **Dedup + versioning** — hash on ingest; "you already dropped this / here's v2".
5. **Drop → wish** — drop a reference image + "make this" → Percy seeds a wish with the image as origin.
6. **Bulk folder → a scape** — drop a folder of GLBs → auto-compose a gallery scape.
7. **Metering** — how-much feeds the timetoken/toroidal-value ledger (per-agent/per-user ingest weight).
8. **MIDI/stream drop** — drop a stream URL → a live skydome layer (plan 59 convergence).

## Build order (reuse-first, each verified)
1. **Universal drop-zone** on the devterm page: drag → upload to `/api/deploy/incoming` (bounded) or
   `/api/assets` → toast the result. (Small, immediate.)
2. **Percy-classify hook**: on drop, POST {name,kind,size} to `/api/brain persona:percy` → show his read +
   suggested route. (The soul in the loop.)
3. **Right-click menu** (load media / folder / paste / ask-Percy).
4. **Type-routing** (image/glb/hdri/audio/video/text → the right lane) with the `context{}` provenance.
5. **Folder ingest** (File System Access API) + bulk manifest.
6. x10 tier: Percy narration, auto-thumbnail, provenance graph, drop→wish, metering.

Bounds: browser sandbox only (File System Access API, no silent disk); safe types + size caps (reuse deploy-
lane validation); route through the bounded/gated lanes; never write server/**/etc. Percy classifies but the
human/owner promotes anything that goes live (gated), per the Trinity-Bridge line.
