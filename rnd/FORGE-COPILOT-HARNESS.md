# The Forge Copilot Harness — tiers, editability, upgrade path (2026-07-10)

Juna's ask: define the LAYERS of the copilot's harness; add an ✎ Edit panel in the Copilot UI to
edit its prime directive (persona), memory (POEM), skills/functions/capabilities, add tools, switch
models/tokens/harness (Hermes/Claude/…), talk to the dojo characters, and — the north star — let
the copilot **affect the interface + tools, upgrade itself, and perceive the scene like Percy**.
Most of this already exists in `/api/brain` (model-agnostic, personas, per-persona models, token
config) — the forge Copilot just needs to RIDE it and expose it.

## The 7 tiers of the harness (soul → law)
1. **PERSONA (soul)** — the prime directive / identity / voice. `/api/brain` personas: Merlin,
   Sifu 🐕, Percy 🐝, Alethia ✶, Dr XR 🩺, default. Editable text. In the forge, whichever persona
   you pick, we WRAP its voice with the build-action schema so any character can shape the scene.
2. **BRAIN (harness/model)** — the LLM behind the voice: provider + model + token. `/api/brain`
   supports a global config (LLM_BASE_URL/KEY/MODEL — DeepSeek now) AND per-persona creds
   (LLM_KEY_<PERSONA>/LLM_MODEL_<PERSONA>) — so "switch to Claude/Hermes" = point a persona at a
   different endpoint+key. Hermes = a persona; Claude = a base+key. Same seam.
3. **MEMORY (POEM)** — what it remembers + grounds on. Two halves: the council's rolling memory
   (`councilRemember`) + the World-Tree notes the brain retrieves. Editable = which notes ground it.
4. **SKILLS / FUNCTIONS (hands)** — the ACTION SCHEMA it may emit. Declarative verbs, never code;
   each is applied through the SAME path as a human edit, so it is undoable + broadcast to co-builders.
   Shipped: `add` · `material` · `delete` · `clear` · `ui` (open panels) · **`transform`** (move/
   rotate/scale an existing object by index — the missing G/R/S) · **`duplicate`** (array-clone N
   with an offset — rows/stacks in one action) · **`select`** (focus an object) · **`look`** (light +
   colour-grade the world: tone-map / env / exposure / bloom / sun / ambient / sky / bg) · **`wish`**
   (governed self-upgrade — propose a power it lacks; a human grants it, it never self-executes) ·
   **`compose`** (a PARAMETRIC structure — wall/stairs/arch — in one action instead of many `add`s).
   Each verb is capability-gated in the ✎ panel (the leash). Next: clip/interact (dreamball time layer).
5. **TOOLS (reach)** — callable tools beyond building: inspect_scene, world_tree, list_scenes… (the
   MCP tool set). The panel lists them + toggles; "add tool" = register a verb (like the terminal's
   tool-add).
6. **CAPABILITIES / GUARDRAILS (law)** — what it CAN and CANNOT do. Per-capability toggles
   (can-delete? can-clear? can-touch-UI?) — the user holds the leash. No code exec, no secrets, ever.
   Big builds (>6 actions in one reply) now preview as a checklist with Run/Cancel instead of landing
   silently — the user confirms scale before it happens, not after.
7. **PERCEPTION (eyes)** — Percy's gift: it SEES the scene (object list + world + peers) before it
   acts — deepened twice this pass: (a) **real vision** — a downscaled screenshot rides the request as
   an Anthropic multimodal image block, so it looks at the actual render, not just a text list (④
   toggle, Anthropic-key-gated, off falls back to text-only); (b) **recall grounding** — a best-effort
   snippet from our own POEM/rnd corpus (`/api/recall`) is appended to its system prompt so it stays
   on-canon with established style/decisions instead of inventing from nothing.

## The ✎ Edit panel (this build)
A sub-panel in the 🧞 Copilot: persona picker (talk to any dojo character) · prime-directive
textarea (local override, no auth needed; owner can persist to /api/brain/persona) · model/harness
readout (from /api/brain/status) · capability checkboxes (add/material/delete/clear/ui) · tools list
· 💾 Save (localStorage). Fun, immediate, reversible.

## Self-affect + self-upgrade (the north star, staged)
- **Affect the interface** (this build, first slice): a `ui` action — the copilot opens/closes the
  forge's own tabs/panels ("open the material tab"). The agent touching its own UI.
- **Perceive like Percy** (this build): route the Copilot through Percy's persona option → build
  actions + Percy's warm/cold read of the scene.
- **Upgrade itself** (staged): the copilot can PROPOSE new skills/capabilities as wishes on the
  tree (Wish.raise) → human reviews → promoted. NEVER self-executes code (the law). The "self-
  upgrade" is a governed loop, not autonomy — same as /selfupgrade.

## Upgrade path — cutting-edge to steal (PhD / mil-funded / OSS)
- **Voyager (NVIDIA, Minecraft)** — LLM agent that writes + saves reusable SKILLS to a library and
  grows. Steal: the copilot proposes skills → the skill library (we have `skills-library.json`) →
  human-gated promotion. Governed Voyager.
- **Generative Agents (Stanford)** — memory stream + reflection + retrieval. Steal: the POEM tier's
  reflection pass (already have recall/brainmap) feeding the copilot's grounding.
- **DERA / debate & self-critique (mil/health RnD)** — a critic persona (Archimedes 🦉!) reviews the
  copilot's plan before it applies. Steal: optional "critique before build" using our Archimedes.
- **ReAct / Toolformer** — reason+act+tool loop. We already do act (build) + tools (MCP); add the
  reason trace in the reply.
- **OSS**: OpenDevin/Aider (agent-edits-codebase — but READ-ONLY proposals here), CrewAI/AutoGen
  (multi-persona councils — we have the council!), Ollama/vLLM (self-host the brain — sovereign).
- Our own convergence: Mixar (agent-drives-app, done), rowboat (POEM-as-graph), HALO (trace→improve).

## Who on the team should be the Forge Copilot?
- **Dr XR 🩺** — render/geometry/XR diagnostician. THE builder-copilot: knows meshes, materials,
  performance. Recommended DEFAULT for a 3D forge.
- **Percy 🐝** — perception. The EYES: "this scene is warm/cold, this is off." Recommended for the
  perceive/critique role.
- **Sifu 🐕** — the teacher: explains WHY, mentors the cadet building.
- **Merlin / Alethia** — architect / oracle for big-picture scene composition.
Verdict: default **Dr XR** (builds), with **Percy** one click away (perceives) — and the picker lets
you summon any. The council, in the forge.
