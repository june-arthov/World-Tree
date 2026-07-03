# OPEN WEBUI — compared (studied read-only): wisdom for the Council + MyScape's AI harness

> Source: `github.com/open-webui/open-webui` — studied **read-only** (README). A mature, self-hosted
> LLM platform. Mark: *"see if any skills / wisdom / experience / comparison for our project."*
> Reconciliation law: concepts port, engines don't. Guardrail: it's Svelte+Python — a **`web/`-stack
> candidate (Mark+Duke's lane), NOT my r128 vanilla lane**; and its license carries a branding clause.

## What it is
A polished, offline-capable **self-hosted AI platform** (Svelte frontend + Python backend; docker/
pip/k8s). Provider-agnostic (Ollama + any OpenAI-compatible API); **models-as-agents** (a base model
wrapped with a system prompt + tools + knowledge + per-user access); **RAG** over 9 vector DBs with
hybrid search; **tools/filters/pipes + MCP/OpenAPI**; **granular RBAC + groups + SSO/LDAP/SCIM**;
channels, persistent memory, multi-model chat, voice/video. License: the "Open WebUI License" adds a
**requirement to preserve the 'Open WebUI' branding** in derivatives.

## The honest comparison — it's the MATURE form of things we already sketch

| Open WebUI has | We have (lightweight) | The wisdom to take |
|---|---|---|
| **models-as-agents** (prompt+tools+knowledge, per-user access) | the **Council** (percy/merlin/… = persona + system-prompt + voice; Merlin = real Claude API) | our personas ARE "models" — formalize them as first-class configs (name·prompt·voice·tools·access) |
| **provider-agnostic LLM seam** (Ollama/OpenAI/…) | Merlin via the Anthropic SDK | if we ever add models, put them behind a **Loom-style provider seam**, not scattered calls |
| **per-user RAG / knowledge** attached to an agent | MyScape holds your seeds/compositions/wishes | the **blueprint for H2's per-user AI harness**: your MyScape data as your agent's context |
| **granular RBAC + groups** | **two-modes** (guest/member) + identity + `Loom.can` | validates our capability-gate; the growth path is roles/groups beyond binary (pillar F) |
| **tools / pipes / MCP** | MCP access + our libs | MCP-bounded tools is the right pattern (we already lean this way) |
| **channels + persistent memory** | the **Golden Thread** + **POEM** | our lightweight analogues; keep them, don't platform-ify |

## What NOT to do
- **Don't adopt the platform.** It's a heavy Svelte+Python cathedral; rebuilding it in r128 vanilla
  would be madness, and installing it whole on the prod box is weight + surface we don't want.
- **If a full LLM platform is ever wanted, it's a `web/` decision** (Mark+Duke's SvelteKit stack) —
  not mine. Even then, honor the **branding-preservation license clause**; don't strip it.
- Don't chase 9 vector DBs. Our "RAG" for a MyScape agent = simple retrieval over your own
  MyScape data (seeds/wishes/notes) fed to Merlin as context. Kid-simple first.

## What it sharpens for US (no build today — it informs H2)
1. **Council-as-configs** — a small `personas` descriptor (name · system-prompt · voice · allowed
   tools · who-can-use) so percy/merlin/alethia/… are data, not scattered code. (We're 80% there.)
2. **MyScape AI harness (H2), designed** — a per-user agent = Merlin (real API) + YOUR MyScape data
   as context + `Loom.can` gating what it may touch. Open WebUI is the reference for the SHAPE; we
   build the light, sovereign version.
3. **Provider seam confirmed** — one place models plug in (extend the Loom), never per-scape SDK calls.

## Council + Fable
- **🐕 Sifu:** "A cathedral. We are a garden. Take the seeds — personas-as-configs, a per-user agent —
  not the stone."
- **🦉 Archimedes:** "Engine doesn't port, it's the web/ lane, and it has a branding license — so:
  study, don't adopt. The one real gift is a proven blueprint for H2's AI harness."
- **👑 Merlin:** "Their 'models' are my Council — a persona over a real mind. They confirm the shape
  at scale; we keep ours light and sovereign."
- **🩺 Dr XR / 🐝 Percy:** "Their RBAC is our two-modes; their tools are MCP. Nothing to bolt on —
  our spines are the same, just smaller and ours."
- **Fable's read:** this is the *mature form of two things on our own roadmap* — the Council chat and
  **MyScape's per-user AI harness (H2)**. The value isn't code to copy (wrong stack, wrong lane, a
  branding license); it's a **validated blueprint**: personas are models, a per-user agent = model +
  your knowledge + a capability gate, and one provider seam. We already have the Loom, identity, two-
  modes, and Merlin — so when we build H2, we build the *light sovereign version* of this, and if a
  heavyweight platform is ever truly needed, that's a `web/` call for Mark + Duke. Nothing to build
  today; H2's design just got sharper. Indexed so it's remembered.
