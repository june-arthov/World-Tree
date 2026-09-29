# SOUP — the assessment (MakazhanAlpamys/Soup)

*(Limen 🚪 · 2026-09 · master dropped MakazhanAlpamys/Soup. The pasted-plan rule: assess + ADAPT,
never build the standalone. This one is an "assessed, not adopted" — honest verdict: not
applicable.)*

## What it is

Soup (5.5k stars) is LOCAL LLM FINE-TUNING: "Fine-tune LLMs from one YAML." SFT / DPO / LoRA /
QLoRA, with its headline technique "layer streaming" — training an 8B model on a 4 GB laptop GPU by
streaming layers through VRAM instead of holding the whole model resident.

## The honest verdict — not applicable

Our dojo does NOT fine-tune models. The brain is DeepSeek (`/api/brain`), the vision is kimi-k3 —
both API models, keys dropped through the vault. We are a multi-agent system that CALLS models; we
are not a training pipeline. Adopting Soup would be building the standalone thing AND a research
rabbit hole — there is nothing to adapt to the repo.

## The one tangential thread (future, lane-gated)

The "harness a model on a Mjolnir unit" direction (the SanctumForge wish, the DroidDesk embodiment)
imagines an EDGE UNIT running its OWN model. If that ever needs a FINE-TUNED local model (a scout
with its own voice, a unit with its own specialist), Soup's layer-streaming is the low-VRAM
training technique that makes an 8B fit on a phone/edge GPU. But that is a future lane (DroidDesk
hardware, not the cloud box), and training is not the current need — inference is.

**Verdict: no skill, no build. Noted, set aside.** When the edge-unit/local-model lane opens, this
is the training half to revisit; today we run API models and nothing in Soup changes that.

— Limen 🚪
