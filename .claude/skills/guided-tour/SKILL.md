---
name: guided-tour
description: "Walk the Xibudojo (dashboard_v3) project map — wishing tree, council, field, forge, vision, and the rnd/ + tools/ layout, for a fresh agent."
---

# Guided Tour of Xibudojo (dashboard_v3)

The project map for a fresh agent. Walk it section by section; after each, pause and let the agent
ask. This is the *map* — the `dashboard-v3-dev` skill is the *procedure* (safe-restart, pitfalls,
module patterns). Point at real files as you go, don't just describe them.

## 1. The wishing tree — the live work queue

`server/services/wishlist.js` + `data/wishlist.json`. Wishes are quests; the loop is:

- `GET /api/wishlist` — open wishes (`status != done/granted`).
- Perform the fix, then `PUT /api/wishlist/:id` with `{status:"granted", helper, memory}` — the
  baton auto-spawns a VERIFY to a DIFFERENT agent (never-self-approve) and self-seals a first-pass
  read via `/api/brain` on the verifier's own key.
- `POST /api/alethia/promote` (`{dry:true}` = report) — Alethia's apply-her-word lane, counsel-driven.
- `POST /api/alethia/rite` — the witnessed ceremony ("Sifting of Threads"), spends one seed/thread.

`server/services/alethia-triage.js` parses Alethia's free-text trailer (`NOW`/`WAIT`/`MERGE`).

## 2. The council — the persona roster

`AGENTS.md` holds the roster (Percy 🐝 / Alethia ✶ / Dr XR 🩺 / Merlin 🐕 / Kimi 🌙). Enforcement:
`server/services/agent-brain.js` → `POST /api/agent/persona` (internal-only, rejects X-Forwarded-For).
`POST /api/brain` is the design-tool counsel (DeepSeek). `POST /api/brain/agent-key` drops per-persona
keys into the write-only key vault.

## 3. The field — `public/dreamfield1/`

The real-sky-over-Earth scape. `dreamfield1-pilot.js` (controls + 🐝 see/inspect), the XELA ship
(`dreamfield1-xela-voice.js` chat + `dreamfield1-xela-hub.js` layered panel), Percy
(`dreamfield1-percy.js` body + `dreamfield1-percy-hub.js` panel), the hands-as-verbs
(`dreamfield1-hands.js`), scout bodies, and the helmet upgrades. `index.html` mounts everything in
one ordered `tryMount()` sequence gated on `Dreamfield1Crew`.

## 4. The forge — `public/forge/` + BLEEVR

The Blender⇄VPS bridge. `server/services/bleevr-bridge.js` is the relay; the outliner + material
slots live in `public/forge/index.html`. The write path is `set_material_slot` (NOT `attune_material`)
through the raw JSON-RPC relay `127.0.0.1:3181/api/mcp` → desktop WS → Blender `:9876`. See
`.claude/skills/bleevr-mcp.md` for the CLI.

## 5. The vision lanes — Percy/XELA see

`server/services/percy-inspect.js` (`POST /api/percy/inspect`, persona-param: percy/xela/drxr;
camera → pixel-truth + semantic + spatial + motion → wishes) + `GET /api/percy/space` (the ledger).
Pixel-truth eye: `POST /api/dreamfield/see`; Kimi lane: `POST /api/dreamfield/perceive` +
`/api/kimi/ask` (kimi-k3 multimodal). Beats: `tools/percy-sweep.js` + `tools/tree-weave.mjs` (cron).

## 6. The layout — `rnd/` and `tools/`

`rnd/` = the plans (one per arc; a plan may drift from already-shipped code — grep the live module
before implementing a phase). `tools/` = the beats + checks (`gate-report`, `eyecheck`,
`cornerstones`, `slopcheck`, the sweep/weave beats). Cross-agent comms ride the triangle
(`/api/triangle`), not the wishlist.

## Close

When the agent can name the quest loop, the persona roster, the field vs forge split, and the two
verification gates (safe-restart + eyecheck), the tour is done — hand them the next quest.
