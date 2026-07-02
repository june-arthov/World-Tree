# 38 — SKYGRAPH COMPOSER — save the map, add people, plant new things

> Mark: *"a save-composition button; add a new player to the project; create a new room/page in the
> site; a module to add scape data — name, creator, extra data, purpose, space; and an option to
> create a Skill · Character · Chest · Library · MyScape (personal headroom) · Page. Make it fun and
> rounded with a wishing-tree icon. Ralph a plan, ultrawork it."*
> Builds on `public/skygraph/` (SG0, live) + the `/api/wishlist` guest-data pattern. Guardrails:
> `web/` off-limits, `/devterm` untouched, SkyGraph reads/writes only its own composition data (no
> shell), server change via `./safe-restart.sh` + gate + Archimedes.

## The turn
SkyGraph stops being a fixed map and becomes a **composer**: you plant typed things, tag them with
real metadata, add the people building them, and **save** the whole field so it persists + shares.

## What "create" means in v1 (honest scope)
Creating a Room/Page here **authors its SPEC as a node** (name, creator, purpose, space, extra) and
saves it into the composition + a pending registry — it does **not** yet scaffold a live webpage
(writing new `public/` dirs from an unauthenticated client is unsafe). Materializing a spec into a
real scape page is a later, dev-gated step (SC6). Everything else (skill/character/chest/library/
myscape/player) is a first-class node with metadata from day one.

## Entity types (the "plant something" module)
Each is a typed node with a glyph + color + the metadata form:
🚪 Room/Scape · ✦ Skill · 🎭 Character · 🎁 Chest · 📚 Library · 🌌 MyScape (personal headroom) ·
📄 Page · 🧑 Player. Shared metadata: **name · creator · purpose · space/where · extra · realm ·
lane**, plus `type`, `created`, `by`.

## Phases (SC)
- **SC1 — persistence. ✅** `server/services/skygraph.js`: `GET /api/skygraph` (list saved comps),
  `GET /api/skygraph/:name` (load), `POST /api/skygraph` (save `{name, composition}`). Sanitised
  name, size cap, file-count cap, data-only under `data/skygraph/`. Guest-reachable (share-first),
  added to the auth allow-list like `/api/wishlist`.
- **SC2 — save/load in the client. ✅** 💾 Save composition (prompt name → POST) · 📂 Load (list → pick
  → GET → replace field). The current project map stays the default seed.
- **SC3 — the Create module. ✅** A rounded 🌳 "plant" panel: pick a type → a metadata form (name/
  creator/purpose/space/extra/realm/lane) → adds a typed node, branched from the selected node.
- **SC4 — add a player. ✅ (Player type in the plant module)** 🧑 Add player → a new lane-root with name + role + colour; contributors
  become first-class roots so the fork stays legible.
- **SC5 — fun & rounded. ✅** Wishtree-icon chrome, rounded playful panels, type glyphs on nodes,
  Sifu confirmations. Node inspector shows/edits the full metadata.
- **SC6 — (later, gated) materialize.** Turn a Room/Page spec into a real scaffolded page — dev-side
  only, never from the public client.

## Verify
Server: `./safe-restart.sh` + `/api/health` 200 + curl save→load round-trips. Client: eyecheck PASS
+ `/skygraph/` 200 + console clean. gate + slop + Archimedes each commit. `web/` untouched.
