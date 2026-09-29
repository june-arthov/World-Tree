# Agent Key Vault — per-agent API key drop

Owner-directive build (fable, 2026-09). The brain already carried per-persona keys
(`LLM_KEY_<PERSONA>` in `.env`, read by `cfgFor` in `server/services/brain.js`), but there was
no way to DROP a key onto an agent from the UI — and the write path's auth was dead. This closes
both gaps so any persona / ship / bot / subagent can be given its own model+key, and it survives
restart.

## What shipped

1. **`POST /api/brain/agent-key`** (`server/services/brain.js`) — the "drop a key" verb.
   - `{name, key}` → set that persona's own key (write-only, never echoed back).
   - `{name, key, model?}` → optional model override; `{name, remove:true}` → clear its key.
   - Persists to `.env` (`LLM_KEY_<NAME>` / `LLM_MODEL_<NAME>`) AND sets `process.env` live —
     no restart needed, survives restart via `.env`.
   - Returns `{ok, name, ownKey, masked}` — masked form only (e.g. `sk-501…a1af`).

2. **Auth gate fixed** (`server/index.js`). The old `requireAuth()` is dead since the Supabase
   decommission (`verifySupabaseToken` always returns null). The brain writers
   (`/api/brain/config|persona|agent-key`) now use the SAME owner-token lane agent-brain.js
   already trusts: header `x-agent-owner` === `process.env.AGENT_OWNER_TOKEN`. No new secret.

3. **Key-drop UI** (`public/hermterm/index.html`, Agents panel). Every agent row now shows an
   own/shared badge (`🔑 own` vs `shared`) + a `🔑 key` button that expands an inline
   write-only key input with assign / remove. Auth uses the `xagent_owner` localStorage token
   (same lane as agent-orb's dev unlock), sent as `x-agent-owner`.

4. **`GET /api/brain/personas` now returns `ownKey` + `model`** per agent (boolean only, never
   the key) so the UI can badge key ownership.

## What's wired right now

- **Alethia** (wishing-tree oracle): own key (DeepSeek) — verified live (`/api/brain` persona
  alethia → `brain:"llm"`, answers correctly).
- **Global brain** (`LLM_KEY`): fresh DeepSeek key — verified live (persona tars → llm).
- **Percy / DrXR**: already carried their own keys (unchanged).

## Use cases this unlocks

- **Ships & bots**: a scout body or ship gets its own `LLM_KEY_<name>` so its onboard voice
  doesn't compete with the global brain's budget.
- **Personas**: each council member (Percy/Alethia/DrXR/Xibu/…) can hold a distinct key/model.
- **Subagents**: any `delegation.js`-style worker loop can be pinned to a persona's key.
- **Self-upgrading wishlist quests**: a granted wish's VERIFY step can run on the granter's own
  key, isolating spend per quest.

## Honest caveats

- DeepSeek is **text-only** — the vision/perception layer (Percy's eyes) still needs a
  *multimodal* key (Qwen-VL/Gemini) which this vault does not supply.
- Keys are per-call billed, so this complements (not replaces) the claude subscription per
  AGENTS.md rule 2.
- The owner token is a secret: it lives in `.env` + the owner's browser `localStorage`
  (`xagent_owner`), never in the repo or logs.
