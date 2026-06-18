# Xibudojo — In-Room Module Inventory & Consolidation Plan
Trace 2026-06-18. 101 client modules in `public/js/`. Goal: plan a clean, professional in-room UI.

## The core problem: massive duplication ("asal taro")
The team built the same thing many times. Redundant groups:

| What | Duplicate modules | Keep |
|---|---|---|
| Camera | the-one-camera, cam-switcher, camera-transitions, hudl-master | the-one-camera (cam-switcher = debug only) |
| Menu bar | cc1-menubar, menu-bar, menu-bar-clean, cc2-cc8 | cc1-menubar (one) |
| Panel framework | jelly-panels, panel-factory, composable-ui, layered-ui | jelly-panels (widget) + panel-factory (factory) |
| Perf optimizer | perf-suite, perf-recovery, heven-optimizer | perf-suite (heven = opt-in) |
| Scene analyze | scene-inspector, slop-check, clean-slate | scene-inspector (slop-check dupe) |
| Floor | floor-system, floor-object-map | merge into floor-system |
| History/undo | timeline, history-tab, cc2-cc8 cmdline | timeline |
| Theme/tokens | theme-override, ui-polish | merge |
| Audio | spatial-audio, voice-proximity, ux6-ux10 | spatial-audio (low) + voice-proximity |

## CORE KEEP (~30 — what a shipping room needs)
room-chat-v3, room-hud-bar, room-layout, room-sharing, room-export, room-ui-gate,
voice-proximity, p2p-network, spatial-audio, game-loop-quest,
jelly-forge, jelly-outliner, forge-importer, wireframe-select, scene-inspector, floor-system,
the-one-camera, jelly-panels, panel-factory, theme-override, mode-system, cc1-menubar,
bot-swarm, sovrian-npcs, sovrian-spawner, navmesh-pathfinder, speech-bubbles,
deep-ai, wishing-tree, wishlist-pipeline, task-status-bar, visual-settings, physics-engine, vr-system

## EXPERIMENTAL / OFF-BY-DEFAULT (~30 — lore/research, don't belong in shipping room UI)
dm2-dm4, dm5-dm7, dm8-dm10 (Triforce/Mirror Law/Lattice), morton-index,
scape-s3s4s5, scape-s7s8a1, scape-s9-memory, scape-x17x20, scape-myscape, scape-library,
gate-bridge, axiohm-meters, dreamseed-registry, crdt-webgpu, pub-eco,
g1-g5, h1-h5, j1-j5, k1-k5, ux3-ux5, ux6-ux10, ultrawork-10, f1-f3, f1-f5,
mindmap, persona-card, spring-engine, gaussian-shader, splat-tools, anim-terrain-social,
cc2-cc8, menu-bar, menu-bar-clean, layered-ui, legacy-collector, composable-ui,
perf-recovery, heven-optimizer, clean-slate, clean-i5, slop-check, diagnostic, ui-polish, quick-upgrades,
focus-mode, sky-achieve-inv, jelly-environment, pmndrs-fx, scene-transitions, camera-transitions, cam-switcher,
floor-object-map, history-tab, npc-bots, bot-possession, gaussian-splat-loader, room layout extras

## Plan (reversible, respects teammate — nothing deleted)
1. In `public/index.html`, comment out the EXPERIMENTAL `<script>` tags so they don't auto-load in-room. Room instantly ~3x cleaner.
2. For the remaining CORE, design ONE clean UI: a single top menu bar (cc1) + one collapsible side panel + one icon dock; route features through it; style to the dark theme.
3. Merge each duplicate group into the single "Keep" module over time.
4. Re-enable any experimental module behind a feature flag / dev toggle when wanted.

Discuss CORE-vs-OFF split with the teammate (their modules) before trimming.
