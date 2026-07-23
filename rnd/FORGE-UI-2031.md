# FORGE-UI-2031 — tool classification & the five-year UI
### Deep R&D: C4D · Blender · UE5 patterns → an AI-native browser editor (master directive, 2026-07-23)

_Research fleet: forge current-state inventory (VPS) + DCC/futures web research (sources: Maxon, Blender
dev/docs, Epic, NN/g, arXiv GenUI, NVIDIA Omniverse, World Labs, Bezi/Spline, BlenderMCP) + Kimi 🌙
council counsel. Companion docs: MODULE-INVENTORY.md (the sprawl), rnd/FORGE-PIVOT-AXIS.md (pivot epic),
FORGE-RULES.md (editing law — lib-first, merge-don't-overwrite)._

---

## 0. Thesis — what the Forge becomes by 2031

**A shared command graph with three clients: human GUI, human VR, and AI agents.**
Every edit — human click, VR gesture, or agent act — is the *same command object* (id, params, do/undo,
description). The outliner is a semantic database view over the scene. The command palette is the
natural-language front door. Chrome is assembled per task. Multiplayer presence shows humans and agents
in one system. Everything below serves this thesis; the keystone is the **command registry**, and
nothing else stacks without it.

## 1. Where we are (2026 inventory — the honest baseline)

- `public/forge/index.html` = 7,539 lines. One top menubar (`#drxr-menubar`: File/Scenes/Edit/View/
  Tree/Collab), floating `.hudl-panel`s, **no dock framework** — fixed positions + auto-arrange
  band-aid + an overlap auditor.
- **`FORGE_UI` registry exists** (`{id,label,category,type,surfaces,…}`, categories system/scene/edit/
  create/ai/collab/view/xr) **but is decorative**: the real toolbar + menus are hand-coded `onclick`
  HTML. Classification metadata ≠ what renders. Shader-nodes/TSL panels aren't registered at all.
- **Outliner**: solid base + `outliner-x.js` pro layer (multi-select, drag-reparent, collections-as-
  THREE.Groups, isolate, context menu). Debts: collections are transform Groups (organization ≡
  hierarchy — wrong, see §4), **two selection models** (forge single + outliner-x Set), no persisted
  folder state.
- **Properties** `#npanel`: 7 tabs (object/material/world/audio/camfx/video/door) — already close to a
  tab rail; no property search, no favorites, no advanced-expander.
- **Pivot**: P1 shipped lib-first (`pivot-axis.js`); P2 gizmo blocked on `window.__forge.gizmo`
  (Fable); P3 persistence/sync open (bd 1yy, bmz).
- **Debt**: 4 menubar attempts, 4 panel frameworks, history/undo split across three modules.

## 2. The canonical patterns (what every serious editor converges on)

| # | Pattern | Best-in-class |
|---|---------|---------------|
| 1 | Hierarchical outliner as home base (drag-reparent, inline vis/lock, folders) | C4D Object Manager |
| 2 | Selection-driven properties panel | UE5 Details |
| 3 | Command palette / searchable-everything | C4D Commander (⇧C), Blender F3, UE ⌃P |
| 4 | Task workspaces (named saved layouts as top tabs) | Blender |
| 5 | Modal tool modes w/ dedicated toolsets | UE Modes toolbar |
| 6 | Tags/components as chips on the tree row (drag chip → copy behavior) | C4D tags |
| 7 | Layers orthogonal to hierarchy (hierarchy=ownership, layers=cross-cutting vis/color/lock) | C4D Layer Manager |
| 8 | **Command-object undo** (every edit = do/undo command → history, macros, agent API) | Game-programming Command pattern |
| 9 | Cursor-local quick menus (pie/context) | Blender pies |
| 10 | Dockable persistable panels (tab groups, layout JSON) | web: Dockview/GoldenLayout |

## 3. Tool classification taxonomy — THE core deliverable

Classify every tool on **four axes**; its UI slot then falls out automatically:

1. **Kind** — `verb` (one-shot command → palette + menu) · `mode` (persistent interaction state →
   left mode rail, exclusive radio) · `toggle` (view option → viewport overflow) · `panel`
   (inspector/browser → dockable right/bottom).
2. **Target** — scene · selected object(s) · sub-object · UI-only. The palette greys verbs whose
   target predicate fails.
3. **Frequency tier** — cursor (pie/context) → toolbar → menu → palette-only. *Everything* is
   palette-reachable; chrome pixels are **earned by frequency**.
4. **Modality** — prefer modeless verbs + quasimodes (act-while-held) over sticky modes; when modal,
   persistent indicator + one-key escape (NN/g).

**Kimi's five laws** (council counsel, grounded): ① group by *object acted on*, not tech stack;
② tabs only for mutually-exclusive workspaces — things needed simultaneously (outliner+properties+
viewport) stay modeless; ③ **one tool, one home** — aliases point at the canonical, never a second
implementation (the 4-menubar disease); ④ frequency gradient viewport-chrome→tabs→palette;
⑤ fixed spatial charter — spatial memory beats labels (we already run this law in the dreamfield).

**Concretely**: extend `FORGE_UI` entries with `{kind, target, tier, exec, undo}` and make it the
SINGLE registry that *renders* the menubar, toolbar, palette, hotkeys — and feeds the undo history
and the agent API. The registry stops being decoration and becomes the constitution.

## 4. Outliner-as-folders spec (C4D-inspired, ranked by value)

1. **True folders ≠ transform hierarchy** (UE5 semantics, not C4D nulls): a folder organizes rows
   without reparenting transforms. Kinded record gains `folder: "path/like/this"`. (Fixes today's
   collections-are-Groups debt.)
2. **Per-row dot strip** — *Kimi's #1 steal*: C4D's tri-state visibility dots. Ours: 👁 visible ·
   🔒 locked · ⚡ physics · 🌐 synced — one click, no dialogs.
3. **Search tokens** (UE grammar): partial, `-exclude`, `+exact`, `type:light`, `tag:door`.
4. **Tag chips** right of the name (materials, audio, doors, AI-behaviors — kinded components);
   drag chip → other row copies the component.
5. **Color labels / layer swatch** column; layer drives color/solo/lock globally.
6. **Pinned rows** (cheap, high value), solo (alt-click 👁), F2 rename, unified multi-select
   (**kill the two-selection-model split** — outliner-x adopts forge selection as source of truth).
7. Later: Blender-style collections (object in multiple collections, per-view exclude) — high value,
   high cost; wait for the folder model to settle first.

## 5. Properties module spec

**Winner: vertical icon tab rail + per-tab collapsible categories + cross-tab property SEARCH +
favorites** (Blender rail × UE Details search/favorites). Pure accordion scales worst.
- `#npanel`'s 7 tabs are already a rail — keep, regroup as: **Transform · Appearance · Behavior ·
  Physics · World · Meta** (tabs = object-of-operation, per Kimi law ①).
- Add: type-ahead search filtering properties across all tabs; ⭐ favorites section pinned on top;
  "advanced" expander per category (progressive disclosure: common 20% visible).

## 6. Menu-bar doctrine

- **Top bar** = global verbs (File/Edit/Create/View) + **workspace tabs** (Build/Shade/Play as
  Blender-style task layouts) — rarely changes, discoverability layer. `#drxr-menubar` grows
  workspace tabs; the other 3 menubar attempts are retired (MODULE-INVENTORY cleanup).
- **Left edge** = active-mode toolbox (UE Modes): Select/Build/Paint/Splat as exclusive modes.
- **Right edge** = outliner over properties (all three DCCs converge on exactly this stack).
- **Bottom bar** = status + contextual hotkey hints (Blender status bar — huge learnability win)
  + asset drawer (UE Ctrl+Space content browser slide-up).
- **Cursor** = pie/context/palette. **Doctrine: frequency inversely proportional to distance from
  cursor.**

## 7. The 2031 AI-native layer (ordered by feasibility on our stack)

1. **LLM-backed palette** *(now)* — fuzzy search falls back to NL → agent resolves to registry
   commands → previews diff → executes through the undo stack. (BlenderMCP proves the loop; we
   already run live server agents.)
2. **Agent-as-peer on the command graph** *(now–1y)* — Merlin/Kimi issue the *same* command objects;
   every AI edit undoable, attributable, ghost-cursor presence. **The single most important
   architectural bet.**
3. **Semantic outliner search** *(1–2y)* — "all lights brighter than X" → LLM compiles to filter
   tokens (Omniverse DeepSearch precedent).
4. **Unified human+agent presence** *(1–2y)* — Figma-grade 3D cursors/follow (Bezi/Spline); we
   already have room WS multiplayer — cheapest big win.
5. **Generative asset drop-in** *(1–2y)* — prompt → mesh/splat placed as scene object (Meshy-style;
   the forge already paints splats; Docker Blender does server-side conversion).
6. **Voice+deixis in VR** *(2–3y)* — point-with-ray + "make *that* taller" (WebXR + WebSpeech).
7. **Agent-authored layout presets** *(3–5y)* — "checking lighting" → agent composes a light-list +
   exposure layout. Ship as presets, not free-form DOM (arXiv 2508.19227: 72% prefer task UIs).
8. **World-model infill** *(4–5y)* — block out coarse geometry, model fills detail (World Labs
   Marble/Chisel → splats; our splat pipeline is already native).

## 8. Phased plan (lib-first per FORGE-RULES; coordinate with Fable on the bridge)

- **P0 — Command Registry v2** *(keystone)*: extend FORGE_UI with kind/target/tier/exec/undo; one
  registry renders menubar+toolbar+hotkeys and feeds undo + agent API. New lib `forge-commands.js`;
  index.html surgery limited to swapping hand-coded onclicks → registry lookups (coordinate w/ Fable).
- **P1 — Command Palette**: ⇧C/Ctrl+P fuzzy over the registry; NL fallback via /api/forge/ai. Lib.
- **P2 — Outliner v2**: true folders (kinded `folder` path) + dot strip + search tokens + tag chips
  + selection unification. Extends outliner-x.js (its author-pattern already lib-first).
- **P3 — Properties rail**: regroup tabs + property search + favorites + advanced expanders. Lib.
- **P4 — Menu doctrine**: workspace tabs on the ONE menubar; bottom status bar w/ hotkey hints;
  retire duplicate menubars (MODULE-INVENTORY debt).
- **P5 — Agent-as-peer**: agents drive the P0 command objects; presence rows + ghost cursors;
  every AI edit lands in the same undo history.

## 9. The mistake NOT to make (Kimi's warning + FORGE-RULES)

Do **not** retrofit by bolting a 5th menubar or a parallel "new UI" next to the old one — that is
the disease itself. The path is: registry first (P0), then each surface (palette, outliner,
properties, bars) re-reads the registry, and the old hand-coded chrome is deleted surface by surface.
One tool, one home, one registry. All forge-core edits: current-live-file, diff-before-write,
merge-don't-overwrite, commit-what-you-ship, coordinate on the bridge.
