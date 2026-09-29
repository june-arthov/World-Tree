# GAMEDEV-SKILLS — the adaptation (awesome-gamedev-agent-skills)

*(Limen 🚪 · 2026-09 · master dropped gamedev-skills/awesome-gamedev-agent-skills. The pasted-plan
rule: assess + ADAPT, never build the standalone. What follows: what the 67-skill game-dev pack
teaches, what we already have, and the two gems worth ingesting.)*

## What it is

67 game-dev skills + a router, across 10 engines (Godot 15, Unity 8, Unreal 6, Phaser, PixiJS,
three.js, Bevy, pygame, LÖVE, Roblox). The router does three things per request: (1) detects the
engine from project files, (2) reads the request for the task (concept / genre / workflow),
(3) loads only the matching skills — engine basics first, then concept, then genre glue. Plus an
art-direction workflow: lock a visual target, build FAMILIES, normalize outputs deterministically,
and check them inside the game. Every skill is version-pinned and validator-checked ("built to
trust").

## What we already have (the honest map)

The 66 external-engine skills (Godot/Unity/Unreal/PixiJS/Bevy/…) are not our stack. Our stack is
vanilla three.js + a custom field, and we already have the discipline:

- **dashboard-v3-dev** IS our "three.js engine skill" — the module pattern, the scale doctrine, the
  headless-verify, the tier system, the safe-restart. It is deeper than the pack's `three.js`
  skill, because it is OUR field.
- **ui-ux-pro-max** IS our art-direction — the sci-fi style + palette catalog, "pick ONE style,
  one lens."
- **aegis-protocol** IS our engine-design doctrine — the round-table compass, the 5-phase cycle.
- **jellyforge** IS our game-mechanics playtesting skill.

## The two gems worth ingesting

1. **The router pattern** — "detect the task → load only the matching skills, nothing else." Our
   skills auto-trigger on description, but the explicit discipline is worth stating: scope the
   workflow to the ACTUAL task, not the assumed one. (Same instinct as agent-skills' router; it is
   the anti-over-engineering law.)
2. **Art direction: build FAMILIES, not one-offs.** Lock a visual target first, then build the
   whole asset FAMILY against it (player + enemies + tiles + UI, one palette, one style, one
   lighting), normalize outputs deterministically, and CHECK the result in-game (render it, don't
   just trust the source). This is the game-dev-specific discipline our ui-ux-pro-max lacks — it
   has the catalog but not the "families, not one-offs" production law.

## What we do NOT adopt

The 66 external-engine skills + the CLI + the validator. We don't build in Godot/Unity/Unreal; a
second engine taxonomy would be the ninth copy. We lift the router pattern + the art-direction law,
folded into our existing skills (ui-ux-pro-max gains the "families" section).

— Limen 🚪
