---
name: field-ink
description: "Dense-information-display craft for panels, HUDs, outliners, and dashboards — Tufte-school principles (data-ink ratio, smallest effective difference, layering/separation, small multiples, micro/macro) plus game-feel fundamentals for responsive UI. Use when designing or reviewing ANY panel, HUD chip, outliner row, readout, or data display in the Forge, Field Lens, hudl-kit, or dreamfield. Kimi's wished skill. v0.9-COMMONS: compiled from public knowledge of the principles, NOT from the books — upgrade by folding in Tufte's Envisioning Information + Visual Display of Quantitative Information + Swink's Game Feel when acquired."
---

<!-- argument-hint: [principle, checklist, or "review this panel"] -->

# FIELD-INK — the craft of dense, honest, beautiful data display
**School**: Edward Tufte (information design) + Steve Swink (game feel) | **v0.9-commons** 2026-07-23 | **Chapters**: 3 | ⚠ concept-notes from public knowledge; fold in the real books when they arrive

## How to Use This Skill

- **Designing a panel/HUD/outliner?** — load the core laws below, then run [cheatsheet.md](cheatsheet.md) before shipping
- **Reviewing one?** — ask "review this panel against field-ink"; the checklist is the rubric
- **Deep dive** — ch01 (ink laws), ch02 (color/layering/space), ch03 (feel & motion)

---

## The Core Laws (Tufte school)

**1. DATA-INK RATIO.** Ink that shows data ÷ total ink. Maximize it: every pixel that isn't data — borders, gridlines, backgrounds, badges, decoration — must earn its place or die. *Erase non-data-ink; erase redundant data-ink; then iterate.*

**2. CHARTJUNK IS THE ENEMY.** Decoration that pretends to be information: heavy grids, 3D effects on 2D numbers, ornamental frames, moiré patterns, mascot icons beside every label. If removing it loses nothing, it was junk.

**3. SMALLEST EFFECTIVE DIFFERENCE.** Make every visual distinction as subtle as it can be while still doing its job. Don't shout categories with saturated color blocks when a faint hue shift or thin rule suffices. Quiet differences let MANY distinctions coexist — that's how density becomes possible.

**4. LAYERING & SEPARATION.** Dense displays survive by putting information on visually distinct layers: muted ground (context), mid layer (data), bright accent (the few things that matter now). Color and value do the separating, not boxes. *1+1=3 warning*: two elements side by side create a third visual object (the gap/edge between them) — manage the negative space or it becomes noise.

**5. SMALL MULTIPLES.** The same small chart/readout repeated for each item in a set beats one giant configurable chart. Once the eye learns the format, every repeat is nearly free to read. (Outliner rows ARE small multiples — same anatomy per row, differences pop.)

**6. MICRO/MACRO.** Great dense displays read at two distances: a macro pattern at a glance (the shape of the whole), micro detail on approach (every row inspectable). Design both readings deliberately.

**7. DATA DENSITY IS A VIRTUE.** The eye can handle far more than sparse dashboards assume. Shrink, multiply, and layer rather than paginate and hide — clutter is a failure of DESIGN, not a property of information.

**8. SHOW COMPARISONS, CAUSES, AND TIME.** A number alone is mute. Always answer: compared to what? since when? caused by what? Sparklines — word-sized graphics inline with text/labels — carry trend context in almost zero space.

**9. GRAPHICAL INTEGRITY.** The visual size of an effect must match the size of the effect in the data (the "lie factor"). No truncated axes that dramatize, no areas scaling when values scale linearly.

## The Feel Laws (Swink school — for LIVE panels)

**10. REAL-TIME RESPONSE.** Game feel = real-time control of virtual objects with instant, continuous response. For UI: react within ~100ms or acknowledge with motion; input→response latency IS the feel.

**11. POLISH SIGNALS PHYSICALITY.** Micro-animations, easing, sound blips — polish effects make interface objects feel like *things* (mass, springiness). Tiny and consistent beats big and flashy.

**12. TUNE BY FEEL, VERIFY BY METRICS.** Feel is tuned by iterating live (Kimi's instinct: fly the ship), but attention/latency budgets are measured.

---

## Chapter Index

| # | Title | Covers |
|---|-------|--------|
| [ch01](chapters/ch01-ink-laws.md) | The Ink Laws | data-ink, chartjunk, density, integrity, sparklines |
| [ch02](chapters/ch02-color-layer-space.md) | Color, Layers, Space | smallest effective difference, layering, 1+1=3, small multiples, micro/macro |
| [ch03](chapters/ch03-feel-motion.md) | Feel & Motion | response, polish, transitions, live-data motion |

## Supporting Files
- [cheatsheet.md](cheatsheet.md) — the pre-ship panel checklist (Kimi's requested "run against every panel")

---

## Scope & Limits
v0.9-commons: principles from public knowledge of the Tufte/Swink schools — original concept-notes (shareable), reliable on concepts, missing the books' worked examples and exact phrasings. **Upgrade path (Mode 4 fold-in)**: when Mark acquires *Envisioning Information*, *The Visual Display of Quantitative Information*, and *Game Feel*, fold each in — but the BOOK-DERIVED v1.0 then becomes TEAM-PRIVATE (own-copy law); this commons edition stays the public one.
