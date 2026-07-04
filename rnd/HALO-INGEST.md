# R&D — context-labs/halo (ingested, reconciled) — "learn from our own execution"

> Ingested 2026-07-04 (read-only, via the repo README — NOTHING installed; ships a `curl -fsSL
> inference.net/halo/install.sh | sh` installer + an Electron desktop app + a Python `halo-engine`,
> treated as untrusted per our law). Source: `context-labs/halo` — **HALO = Hierarchical Agent Loop
> Optimizer.** It mines an agent's execution **traces** (OpenTelemetry/OpenInference) with RLMs to find
> *systemic* failure patterns (not one-off errors) and iteratively improve the agent **harness**.
> Integrates with coding agents (Claude Code, Cursor). OpenAI-compatible. MIT.

## The uncanny mirror (the sharpest one yet)
Every prior ingest gave us an organ we lacked. HALO names the one we'd been missing: we study *others'*
code obsessively but never systematically learn from *our own* execution. We already emit the exact traces
HALO wants and never read them — the POEM `SESSION-LOG`, `boop-log`, `git log`, and the hand-written
"PAST INCIDENTS" taxonomy in CLAUDE.md. HALO is our self-upgrading loop ([[skill-selfupgrade]],
`15_self_upgrading_loop`) made **evidence-based** instead of vibes-based.

## The answer: YES — nest the concept, refuse the engine (built + shipped)
Do NOT run the `curl|bash` installer / Electron app / Python engine on prod (untrusted, a whole separate
stack). Instead we built the *pattern* as a tiny sovereign tool: **`tools/harness-retro.mjs`**.
- Reads our own local traces (SESSION-LOG + boop-log + git log).
- Tallies recurring failure **classes** against a taxonomy seeded from CLAUDE.md's PAST INCIDENTS
  (gate-hang, crash-loop, null-guard, WS field-mismatch, GLB-magic, billing-wall, no-verify, eyes-owed).
- Optionally asks the sovereign brain (`/api/brain`, DeepSeek — [[hermes-agent-ingest]]) to name "what keeps
  breaking · why · the one next fix", grounded ONLY in the measured tallies; graceful-fallback to the pure
  report when unwired (brain.js law). Read-only on the repo; writes one report to `game-workspace/retro/`.
- **First run found the real systemic issue:** *eyes-owed backlog (102 hits)* — headless-chromium flakiness
  keeps deferring visual proof, so unverified work piles up. That's HALO working: a systemic pattern, not a
  one-off. (Next: WS field-mismatch 10, billing-wall 6, gate-hang 3, GLB-magic 3.)

## Verdict table
| HALO idea | ours | action |
|---|---|---|
| mine execution traces for systemic failures | SESSION-LOG + boop-log + git + PAST INCIDENTS (unread) | ✅ **shipped** — tools/harness-retro.mjs |
| RLM analyzes / summarizes findings | brain.js (DeepSeek), grounded + graceful | ✅ reused as the analyzer |
| iterative harness-improvement loop | self-upgrading loop + BOOP | ♻️ have it; retro now feeds it evidence |
| OpenAI-compatible, local-first | brain.js LLM_* seam, sovereign | ✅ aligned |
| Electron app · `curl\|bash` installer · Python engine | r128 web + node + express | ⛔ refuse — never on prod |

## Refuse / reaffirm
Refuse the installer + Electron + Python engine (our no-installer-on-prod law). Reaffirm sovereignty: the
retro runs offline (pure pass) and only *enriches* via our own brain — no SaaS, no `inference.net` hosted
dependency. MIT — nothing lifted, concept only.

## Next
- Run `npm run retro` at session-wrap; act on the top row. The top finding NOW = kill the eyes-owed backlog
  (a reliable headless-eyecheck path, or a human eyes-pass ritual).
- LATER: grow the signature taxonomy as new incident classes appear (the loop learns); optional `--wish`
  drops the top finding to BOOP; consider OpenTelemetry-style structured traces if we ever need finer signal.
Ties [[hermes-agent-ingest]] (the analyzer brain), [[threejs-game-skills]] (evidence-based QA), [[boop-wish-curator]] (circulate the fix).
