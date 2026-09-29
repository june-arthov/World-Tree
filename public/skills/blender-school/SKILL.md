---
name: blender-school
description: "The Blender Manual's editor MECHANICS distilled — the interface laws (non-blocking/non-modal/non-overlapping, operators + redo panel, one modal grammar), the editors/regions system, the outliner's full click-and-drag grammar, properties/inspector anatomy, and objects/transforms/collections semantics (parent-inverse, keep-transform, the duplication spectrum, orientation × pivot × snap). Use when building or reviewing any Forge/dreamfield editor mechanic — this is the source-of-truth school editor-craft points at. Compiled from the OFFICIAL Blender Manual, CC-BY-SA 4.0 — this skill is shared under the same license, attribution: Blender Manual, blender.org."
---

# 📘 BLENDER-SCHOOL — the manual's mechanics, distilled
**Source**: Official Blender Manual (v5.2 LTS edition) · © Blender contributors · **CC-BY-SA 4.0** — this skill adapts and condenses that material and is shared under the same license | **Compiled**: 2026-07-24 | **Chapters**: 4 | Public, publishable, tribute = attribution ✓

## How to Use This Skill
Kimi's `editor-craft` gives the cross-engine school; THIS gives Blender's exact answers with the mechanics spelled out. Building an editor mechanic? Read editor-craft's law, then check here for how the reference implementation actually behaves.

## The Laws in One Breath
- **Three refusals**: non-overlapping (tile, never float) · non-blocking (no freezing dialogs) · non-modal (consistent input). Everything is an **operator** — a named, parameterized, replayable command; undo, redo-panel, search, repeat, and scripting all fall out of that ONE abstraction.
- **Execute first, negotiate after**: operators run instantly with defaults; the Adjust-Last-Operation panel re-runs live as you tweak.
- **One modal grammar everywhere**: LMB/Enter confirm · RMB/Esc cancel · Ctrl snap · Shift precision — during every drag, slider, scrub, gizmo.
- **Hover is context**: shortcuts act on the editor under the cursor, no click-to-focus.
- **Selection = a set + ONE active element** (the reference for join/parent/inspector); extend-clicks move the active.
- **Parenting must never teleport the child** — the hidden parent-inverse matrix, computed at bind time; explicit keep-transform variants.
- **Collections organize, parents transform** — never conflate; multi-membership is legal.
- **The duplication spectrum**: full copy → shallow copy (Shift-D) → deep link (Alt-D, shared data) → instance (nothing new) — with make-single-user/make-real ladders back down.
- **Every transform = tool × orientation × pivot × precision** — four orthogonal dials, one grammar for move/rotate/scale/mirror.
- **Two-tier visibility**: temporary hide (still evaluated) vs hard disable (not evaluated, survives linking).

## Chapter Index
| # | File | Covers |
|---|---|---|
| 1 | [interface school](chapters/bs-the-blender-interface-school.md) | the three refusals, operators + redo panel, modal grammar, selection/undo mechanics, number-field trinity |
| 2 | [editors system](chapters/bs-the-editors-system.md) | areas/regions/workspaces, viewport navigation + 3D cursor + pivots/orientations/snapping, what carries to a browser forge |
| 3 | [outliner & properties](chapters/bs-the-outliner-properties-school.md) | the full outliner click/drag/filter grammar, restriction toggles, inspector anatomy + pinning + sync |
| 4 | [objects, transforms, collections](chapters/bs-objects-transforms-collections.md) | parent-inverse + keep-transform semantics, collections vs parenting, duplication spectrum, apply vs clear |

## Attribution & License
Compiled from the Blender Manual (docs.blender.org), © Blender contributors, **CC-BY-SA 4.0**. This derivative is licensed CC-BY-SA 4.0. The tribute here is attribution and share-alike — paid in full, forever. 🌳
