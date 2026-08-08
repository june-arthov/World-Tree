# Perception Guide — RnD note

Master's ask: mind-map game-sim of a Mirror-persona, aspects vs aims/inspiration, "shamanic
interface for humanity," plus a perception AI agent that talks + guides. Traced against real
assets already live — not invented from scratch.

## What already exists (verified)
- **The map**: `the-threshold.js` — 9-node constellation of the real Mirror domains
  (origin/shadow/polarities/vessel/flow/fire/values/capabilities/telos). This IS the mind-map.
- **The guide voice**: Merlin — real Claude API, `POST /api/merlin/ask` (`server/services/merlin.js`).
  Already the dojo's "Mythos Holder" per `rnd/STORY-WARS-INGEST.md`'s mentor work — the shamanic
  voice slot is already cast, not new.
- **Aims/inspiration**: Telos (Hypersigil) + the four Unconcealing prompts (Ren/Telos/Shadow/Origin).
- **The "game" loop**: fork-scape's quest → medallion → Coherence chain is the closest real
  existing "sim" — walking quests changes a measured score. A literal game engine layer is a much
  bigger build; not attempted this pass.

## Gap closed this pass
Merlin had a voice but no reach into the map. Wired: tapping a Threshold node now offers "🔮 Ask
the Guide" — sends the node's real blurb to `/api/merlin/ask`, framed as the Threshold's guide,
asking for one short invitation/reflection (not a diagnosis). This is the actual "perception AI
agent with tool to communicate and guide" — grounded in the existing endpoint, not a new agent.

## Known real constraint (checked live, not assumed)
`pm2 logs dashboard` shows the Anthropic client is erroring: *"Your credit balance is too low."*
So `/api/merlin/ask` is currently serving `merlinFallback()` — a real, safe, generic response, not
a per-domain one. The wiring is correct and will start returning tailored guidance the moment
billing is topped up; no code change needed then. Flagging honestly rather than claiming it's
fully live today.

## Not built this pass (real scope, not a stub)
- A literal "game simulation" (movement, scoring, win-state) — needs its own design pass; the
  Coherence score is the honest existing analogue.
- Voice/TTS for the "shamanic" framing — text-only guide for now.
