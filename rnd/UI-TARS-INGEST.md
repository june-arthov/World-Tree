# R&D — bytedance/UI-TARS-desktop + Agent-TARS (ingested, reconciled) — "integrate this"

> Ingested 2026-07-04 (read-only, via the repo README — NOTHING installed; ships an Electron app +
> `npx @agent-tars/cli` global install + pnpm/Turbo monorepo, treated as untrusted per our law).
> Source: `bytedance/UI-TARS-desktop`. What it is: a **vision-grounded GUI agent** — it screenshots the
> screen, a VLM reads it, and it acts (click / type / scroll / hotkey) with visual grounding. Agent-TARS
> is the broader stack (CLI + Web UI: terminal + computer + browser automation).

## The core loop
`screenshot → VLM visual-recognition → action`. Action space = mouse-click (precise xy), keyboard
type/hotkey, scroll, visual element targeting. Models: **UI-TARS-1.5 (7B, on HF)** + Seed-VL series,
**local or remote deploy**. Agent-TARS CLI takes `--provider/--model/--apiKey` (Anthropic, Doubao…).
**The kernel is built on MCP** and can mount external MCP servers as tools. Stack: Electron + Node≥22 +
TypeScript + pnpm + Turbo.

## The uncanny mirror (again)
Their kernel = **MCP + mountable tool-servers + a provider/model/key seam**. We already have all three:
the BLEEVR **MCP relay** (:3181 desktop⇄web), the **brain.js LLM_* seam** (provider/model/key, just
shipped), and the council. UI-TARS validates the architecture and shows the one thing we don't have:
a **vision-grounded agent that ACTS on a GUI**. That capability belongs on the desktop, not the VPS.

## The answer: YES — nest the CONCEPTS, refuse the engine (and one HARD boundary)
1. **brain.js can already point at a UI-TARS / Seed model (NOW-ish).** UI-TARS-1.5 self-hosted behind
   vLLM/SGLang exposes an OpenAI-compatible `/v1/chat/completions`. Our brain.js seam points
   `LLM_BASE_URL` at any such endpoint — so the council could run on a **GUI-grounded VLM** the same way
   it now runs on DeepSeek. Zero new code; just an endpoint. (A vision brain for the merlin/vision path.)
2. **Expose OUR scape tools as MCP servers (LATER).** Their kernel mounts external MCP servers. We
   already relay MCP to the desktop; the next step is publishing world/scape actions (spawn, move, wire,
   portal, drop-wish) as MCP tools an agent can mount. One tool schema, many callers ([[bleevr-bridge]]).
3. **A typed "scape action space" (LATER, concept).** Their click/type/scroll typed action set is the
   model for a typed set of primitives the brain emits to act *inside a scape* — mirrors our object-sync
   + the Keystone-3 authoritative DROP/PICKUP ([[dreamballs-master-keystones]]).
4. **UI-TARS-desktop is MERLIN's lane, not the VPS.** A vision→click→type agent driving Blender/desktop
   apps runs on MERLIN's WSL2 desktop and bridges results over MCP — exactly the [[bleevr-bridge]] shape.
   Suggest it to MERLIN; we consume the results, we do not host the agent.

## Verdict table
| UI-TARS idea | ours | action |
|---|---|---|
| provider/model/key seam | brain.js LLM_* (shipped) | ✅ point LLM_BASE_URL at a self-hosted UI-TARS/Seed OpenAI-compat endpoint = a vision brain |
| MCP kernel + mount tool-servers | BLEEVR MCP relay :3181 | ♻️ have the relay; LATER publish scape tools as MCP servers |
| typed GUI action space (click/type/scroll) | object-sync + Keystone-3 DROP/PICKUP | 🟡 LATER — a typed *scape* action space the brain emits |
| vision-grounded GUI agent (screenshot→act) | merlin/vision + desktop MERLIN | 🟡 MERLIN's lane — runs on the desktop, bridges over MCP |
| Electron app · npx/npm global · pnpm/Turbo | r128 vanilla web + node + express | ⛔ refuse — never installed on prod |
| **computer-use agent controlling the host** | — | ⛔⛔ **HARD REFUSE on the production root VPS** |

## Refuse / the hard boundary
Refuse the Electron/installer/monorepo engine on prod (untrusted, a whole separate stack to babysit).
**The hard line:** never give a computer-use / GUI-control agent control of the production root box.
A screenshot→click→type loop with root on the live server is a catastrophic blast radius — it belongs on
MERLIN's sandboxed desktop, never on dreamballz.com. This is stronger than the usual "no installer" rule.

## Next
- NOW (optional, owner-set): if a UI-TARS/Seed model is served OpenAI-compat somewhere, set `LLM_*` to it
  in the /hermterm CONFIG panel → the council gains a vision-grounded brain, sovereign, zero new code.
- LATER: publish scape actions as MCP tool-servers; design a typed scape action space.
- MERLIN: consider UI-TARS-desktop on the desktop to drive Blender; bridge results over MCP (their lane).
Ties [[hermes-agent-ingest]] (the brain seam), [[bleevr-bridge]] (MCP relay), [[rowboat-ingest]] (one
graph/many surfaces), [[dreamballs-master-keystones]] (authoritative action log).
