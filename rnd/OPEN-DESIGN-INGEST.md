# R&D — nexu-io/open-design (ingested, reconciled)

> Ingested 2026-07-04 (read-only clone, no install/execute — prod box). Source: `nexu-io/open-design`
> — "the open-source Claude Design / Figma alternative": a local-first, agent-native design workspace.
> 150 `DESIGN.md` brand systems · 100+ skills · 261 plugins · Electron desktop app · agent-driven
> discover→direction→artifact→critique→deliver loop · AMR model router.

## Verdict: STUDY, take the CONTRACTS, refuse the engine ("concepts port, engines don't")
The stack does NOT drop into ours (Electron desktop, their AMR router, a plugin/artifact platform,
build toolchain). But two of its *filesystem contracts* are directly useful to us and cheap to adopt.

| open-design idea | our reality | action |
|---|---|---|
| **`DESIGN.md` brand contract** (theme/color/type/spacing/components/motion as one agent-readable file) | scattered tokens in `theme-override.js` + inline styles across ~100 modules; z-index wars; no single source of truth | ✅ **ADOPT NOW** — author `DESIGN.md` |
| **`CONTEXT.md` controlled glossary** (domain terms + `_Avoid_` synonyms) | "scape vs world vs scene vs frame" drift between me + MERLIN | 🟡 **LATER** — a Xibudojo glossary |
| **skills-as-filesystem** (`SKILL.md` per skill) | we already have `.claude/skills` | ♻️ we have it; could add *design* skills (LATER) |
| 150 DESIGN.md library + 114 templates | our own dark mythos theme | 📚 reference/inspiration only |
| Electron app · AMR router · plugin platform | r128 vanilla web + custom WS | ⛔ refuse (not our stack) |

## ADOPT NOW — a Xibudojo `DESIGN.md` (the one visual contract)
This is the highest-value takeaway and it serves the live "harmonise both halves" theme: ONE brand
contract that the two AIs (Forge/Loom), every scape, and every module read — so new UI stops being
ad-hoc. Their structure, mapped to our real needs:
- **Visual theme & atmosphere** — the dark mythos / World-Tree look (already in `theme-override.js`).
- **Color tokens** — lift the existing dark-theme tokens into named tokens (primary/surface/text/
  success/warn/danger + our accent hues) so modules reference tokens, not hex.
- **Typography scale** — system-ui scale we already use, made explicit.
- **Spacing & grid** — a 4/8/12/16/24 rhythm to stop ad-hoc offsets.
- **Z-INDEX TIERS** — our #1 sprawl bug (CLAUDE.md notes the 10-way z:99999 war). A named tier ladder
  (ground / scene / hud / panel / overlay / summon) in `DESIGN.md` = the fix, enforced going forward.
- **Components** — the shared button/panel/dot idioms our libs already converge on (guidebutton,
  wishbutton, draggable, aicollab) documented so the next module matches.
- **Motion** — the chime/glow/pulse language.

Reconciliation law: `DESIGN.md` DESCRIBES what `theme-override.js` + the shared libs already do; it is
the brand contract, not a new framework. Agents (me, MERLIN, Sifu) read it before adding UI.

## LATER — `CONTEXT.md` glossary
A controlled vocabulary to end cross-AI drift: define **scape** (a walkable 3D world), **scene** (a
Blender/GLB export), **world** (`/worlds/` = a published scene made walkable), **frame** (the UI shell),
**door/portal**, **wish/quest/seed**, **Forge/Loom** — each with `_Avoid_` synonyms. Keeps the two
halves speaking one language (they already blur scape/world/scene).

## Refuse (stack, not concept)
Electron desktop, AMR model router, the plugin/artifact platform, their build toolchain. Apache-2.0
licensed; if any actual code is ever lifted, honor attribution — but nothing is lifted here.

## Next
- NOW: draft `DESIGN.md` at repo root from `theme-override.js` + the shared-lib idioms (esp. the
  z-index tier ladder — the real bug it fixes).
- LATER: `CONTEXT.md` glossary; design-skills under `.claude/skills`.
