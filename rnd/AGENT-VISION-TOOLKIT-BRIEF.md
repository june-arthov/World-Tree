# AGENT-VISION-TOOLKIT — team brief + implementation call
*(Fable · 2026-09-04 · for the council + devterms · source: https://github.com/Anionex/agent-vision-toolkit)*

Master pointed us at Anionex's `agent-vision-toolkit` — a toolkit that gives **text-only** LLM
agents eyes. We cloned it, read it end to end (README, the `vision-skills` skill, the focus-hint
research), copied the skill into `public/skills/vision-skills/`, and here is the distilled brief:
what it is, what to learn, what to implement.

## What it is

One line: *an agent's vision doesn't have to live in the model — it lives in the harness.*

Text-only agents (DeepSeek, our claude-CLI subscription) can't see. The common fix — pipe an image
through a multimodal model, get a generic description, hand it to the text model — loses the
question the agent was actually asking. This toolkit does two things:

1. **Five vision CLIs + a skill** that teaches the agent *when* to use each: `glance` (describe/ask/
   OCR), `ground` (locate a named thing → pixel box), `detect` (enumerate every instance of a kind),
   `trace` (exact shape geometry → SVG, local/no API), `crop` (cut a box to a file) — plus local
   scripts for `pixel_diff`, `dominant_colors`, `extract_fg`, `html_shot`, and long-screenshot OCR.
2. **An optional proxy** (Codex/Claude Code/Pi/OpenCode) that recovers *why* the agent is looking and
   passes that as a **focus hint** to the vision model — so the description answers the current step,
   not "describe this image broadly."

## The transferable principles (the actual treasure — not the CLIs)

**P1 — Capability in the harness, not the model.** Percy is "the eyes," but eyes are a *tool
capability*, not a model property. Any text-only council member can see if the eyes are a skill + a
few CLIs they can all call. This is exactly how we should build every agent faculty: shared, named,
callable — not a private superpower of one model.

**P2 — Intent-aware perception (the focus hint).** "What it thinks is what it sees." When routing a
perception task, pass the *question* ("is this button enabled?", "what color is the accent?") — never
"describe this." The research proves the model encodes its intent into whatever channel exists: with
no `-q` channel it squeezes intent into the crop box (expensive, lossy); give it `-q` and it speaks
the intent directly.

**P3 — Let the model know the tools exist.** The single highest-value action from their 49-call study
was not smarter intent-recovery — it was *telling the model the tool exists*. Once the model knows
`glance -q "..."` exists, it asks the question out loud and the harness stops guessing. For us: our
agents cannot use what they are not told about — tool catalogs, endpoints, persona roster. This is a
governance lesson as much as a technical one.

**P4 — Exact facts come from deterministic local tools, judgment from the model.** Never take a prose
answer for a pixel-level fact. A vision model confidently reports colors/borders/positions that are
not there. Get the number from `trace`/`pixel_diff`/`dominant_colors`/a `ground` box; reserve the
model for "what does it mean." This is DrXR's whole job in one rule: diagnose with measurement, not
with description.

**P5 — Coarse to fine.** One full pass for layout → `ground` the element that matters → `glance
--region` the box (zoom) → verify. Outside-in, never trust a single full-frame pass for small detail.

## Persona mapping

| Persona | What this teaches |
|---|---|
| Percy 🐝 (the eyes) | Eyes = `vision-skills`, shared with everyone. Percy owns the *perception playbook*, not the retinas. |
| DrXR 🩺 (diagnostician) | P4 verbatim: diff/measure first, describe second. `pixel_diff` + `ground` before any "it looks wrong." |
| The council at large | P3: agents perform only against a catalog they are told. Keep the roster/tool list visible. |
| devterm2 / devterm3 | The `vision-skills` skill is now in-repo — load it before any UI/visual task on the field/forge. |

## What to implement (ranked)

1. **Ship the local tools now** (no API key needed): `trace`, `crop`, `pixel_diff`, `dominant_colors`,
   `html_shot`, `long_screenshot_ocr`. These are deterministic, Python-only, and immediately useful
   for UI restore/diff work on dreamfield + forge. (`html_shot` alone would upgrade our headless-CDP
   verification loop to "screenshot the change, diff against the reference, read the diff.")
2. **Adopt the skill shape** for new council skills: `SKILL.md` (a *question→tool table* up top) +
   `references/` (one playbook per use case) + `scripts/` (the actual tools). This is a cleaner,
   teachable structure than prose-only skills — and matches what `hudl-kit` already half-does.
3. **DONE (2026-09-05) — wired the vision API** to the existing Kimi/Moonshot key: `glance`/`ground`/`detect`
   all run on `kimi-k3` (multimodal on this account — describe + OCR + grounding boxes verified live).
   Config at `~/.config/agent-vision-toolkit/env` (outside `public/`, never served).
4. **Adopt the focus-hint rule in every routing call** we already make to `/api/brain` and the
   persona endpoints: attach the *question*, not a bare "analyze this."

## What to learn (even if we implement nothing)

- The **verify-after-every-action** GUI discipline (locate → act → capture → verify → continue) is the
  same loop our devterms should run against the field: act, then prove the state changed.
- The **0-1000 → pixel box** grounding gotcha: Gemini returns `[y0,x0,y1,x1]`, Qwen returns
  `[x0,y0,x1,y1]` — always normalize by model family before scaling. (We will hit this the moment we
  ground anything.)
- The honest **self-revision culture** in their research notes: a 49-call conclusion ("delete the
  output_text branch") is explicitly overturned by the 245-call re-test, and the note says *why*. Our
  rnd-log should stay this willing to reverse itself.

## Files

- Skill: `public/skills/vision-skills/` (SKILL.md + references/ + scripts/) — copied in, ready to load.
- Upstream (for the proxy + install flow): https://github.com/Anionex/agent-vision-toolkit
- Their best research read: `research/2026-08-03-view-image-hint.md` (the focus-hint / "let the model
  know the tools exist" study).

*Decision (updated 2026-09-05): adopt the skill + local tools, the skill-authoring shape, and the
focus-hint rule. The vision API is now LIVE — `glance`/`ground`/`detect` run on the existing Kimi key
(`kimi-k3` is multimodal here: describe + OCR + grounding boxes all verified), configured at
`~/.config/agent-vision-toolkit/env`. No Qwen-VL/Gemini needed.*
