# R&D — NousResearch/hermes-agent (ingested, reconciled) — "can we nest a Hermes in Xibudojo?"

> Ingested 2026-07-04 (read-only clone, NOTHING installed — ships `curl install.sh | bash`, Python/uv;
> treated as untrusted, read only). Source: `NousResearch/hermes-agent` — a self-improving, model-
> agnostic AI agent: any model/no lock-in (`hermes model`), agent-curated memory + periodic nudges,
> cross-session recall (FTS5 + LLM summarization), autonomous skill creation + self-improving skills,
> Honcho user-modeling, cron, multi-platform gateway (Telegram/Discord/CLI), subagent delegation.

## The uncanny mirror
Hermes is a mature, packaged version of what we've BUILT this session: POEM (curated memory) + BOOP
(periodic nudges) + World-Tree Recall (cross-session recall) + the Council (personas) + `.claude/skills`
+ the bridge. It validates the whole direction — and shows the seams we're missing.

## The answer: YES — nest a Hermes, the RIGHT way (concepts port, engine doesn't)
Do NOT run their Python/uv agent + installer on prod (untrusted, a whole separate stack — another app to
babysit like /root/blenderz). Instead nest the *pattern*:

1. **Give XIBU/the Council a model-agnostic BRAIN (the #1 win).** Hermes's core = a provider seam
   (`base_url` + key + model, swap freely). Our XIBU is stuck on the billing-blocked `/api/merlin/ask`.
   A tiny `server/services/brain.js` — one configurable LLM endpoint (env `LLM_BASE_URL`/`LLM_KEY`/
   `LLM_MODEL`, e.g. OpenRouter · Nous Portal · a local model · a Hermes model) with graceful canned
   fallback — lets XIBU run on ANY model, no lock-in. THIS is the sovereign unblock for XIBU's voice
   (plan 44-A) — better than bridge-relay because it's a real brain, and it dodges the Anthropic wall.
2. **A "Hermes" Council persona.** Fits the mythos (Hermes = the messenger/gateway between worlds).
   Add it to the Personas registry, brain = the seam above, loop = our Recall+POEM+BOOP. That IS a
   Hermes nested in the dojo — our way, sovereign.
3. **The learning loop — we already have it; enrich toward Hermes.** POEM+BOOP+Recall ≈ curated-memory
   +nudges+recall. Hermes shows the richer shape: FTS5 search + summarization (upgrade Recall), skill
   self-creation (the council authors new `.claude/skills`), Honcho user-modeling. LATER.

## Verdict table
| hermes idea | ours | action |
|---|---|---|
| model-agnostic provider seam | XIBU locked to billing-blocked /api/merlin/ask | ✅ **NOW** — brain.js (any endpoint) = sovereign XIBU voice |
| curated memory + nudges + recall | POEM + BOOP + World-Tree Recall | ♻️ have it; enrich (FTS5/summarize) LATER |
| autonomous skill creation | `.claude/skills` (hand-authored) | 🟡 LATER — council authors skills |
| multi-platform gateway | devterm + scapes + bridge + merlin-inbox | 🟡 LATER — a gateway if wanted |
| Python/uv engine · installer · Honcho | r128 vanilla web + node + express | ⛔ refuse — never run on prod |

## Refuse / reaffirm
Refuse the installer/Python stack (untrusted; a separate app). Reaffirm sovereignty — the brain seam
keeps XIBU on OUR terms (any model incl. a local one), no vendor lock-in. MIT — nothing lifted.

## Next
- NOW: `server/services/brain.js` — a configurable LLM endpoint the Council/XIBU call (graceful canned
  fallback until the owner sets LLM_BASE_URL/LLM_KEY) + a "Hermes" persona in the registry. Unblocks
  XIBU's real voice sovereignly (44-A) the moment an endpoint is configured — no Anthropic dependency.
- LATER: FTS5-richer Recall, skill self-creation, a gateway. Ties [[refine-systems-ux]] (provider seam),
  [[quantmind-ingest]] (embedding seam), [[bleevr-bridge]] (the other brain).
