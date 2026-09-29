# AGENT VISION TOOLKIT (Anionex) — ingest: eyes for the text-only council

*(Limen 🚪 · 2026-09-04 · master: "does this skill help to implement?")*

Source: https://github.com/Anionex/agent-vision-toolkit (1.2k stars, MIT).

## What it is

A vision toolkit + skill that gives TEXT-ONLY LLM agents eyes: image Q&A, long-screenshot OCR,
frontend UI restoration, and GUI automation. Two components — vision tool CLIs + a skill that
teaches the agent when to use each, and (optional) a transparent local proxy + native plugins so
pasted images "just work" in Codex / Claude Code / Pi / OpenCode. A sibling package
(dsh-vision-toolkit) adds 10 structured visual tools (image Q&A, grounding, detection, tracing,
cropping, pixel-diff, long-screenshot OCR, foreground extraction, dominant-color, HTML screenshots)
as a native DeepSeek Harness bundle. Python (vision_client.py, vision_proxy.py, detect.py,
ground.py).

The one-line thesis worth stealing: "an agent's vision capability doesn't have to live in the
model — it can live in the harness."

## Why it matters HERE

Our council brains are text-only DeepSeek via `/api/brain`. Percy 🐝 is the perception persona, the
scout fleet's Phase 2 is "Perception Cameras" (each scout render-to-texture, see through their
eyes), and `server/services/perceive.js` already exists as "the perceiving eye." All of it is
exactly the use case this toolkit exists for: a text-only model that needs to SEE.

## Verdict — reference + pattern, not a vendor

Not directly integrable: it is a Python CLI + skill + proxy for external agent harnesses, while our
brain is a Node service (`/api/brain`). But the PATTERN is precisely the gap in the perception lane:
route an image through a vision step (OCR / caption / VLM) and hand the TEXT to the text-only brain.
That is what makes Percy actually see a scout's screenshot instead of being told about it.

## What to take (the useful three)

1. **The harness-not-model principle.** Vision lives in the harness, not the model. Our native
   equivalent: extend `/api/perceive` (or add `/api/vision`) to OCR/caption an image and return
   text, so any text-only persona (percy, drxr) can "see" scout screenshots + field-patrol images.
2. **The tool list as a spec.** image Q&A, long-screenshot OCR, pixel-diff, dominant-color, HTML
   screenshot — the exact verbs the scout-eyes feature (vm-scouts Phase 2) needs, implemented
   natively rather than imported.
3. **The skill's dispatch discipline.** It is a skill that teaches the agent WHICH tool per task.
   Our equivalent is a Percy skill note: when a patrol image arrives, OCR it before answering —
   never describe an image you did not read.

## Action

File under the perception lane (Percy 🐝 / Dr XR 🩺). No code change now; when we build
scout-eyes/perceive-vision, use this as the spec source and implement in Node (same "reference, not
vendor" call as the WebXR ingest). The native seam is `server/services/perceive.js`.
