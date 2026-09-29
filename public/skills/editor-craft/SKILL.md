---
name: editor-craft
description: "The Blender/Unreal school of 3D editor MECHANICS — selection models, hierarchy operations (reparent/attach/collection semantics), undo/redo command-stack architecture, gizmo conventions, inspector anatomy, add-menu ergonomics. Use when building or reviewing any editor mechanic in the Forge or dreamfield tools. v0.9-commons."
---

# EDITOR-CRAFT — The School of 3D Editor Mechanics

Thirty years of Blender, Maya, Unreal, Unity, and Godot converged on the same answers to the same problems. This skill compiles the convergent mechanics — not the panel layouts, the *semantics underneath them*. When a Forge lane is about to invent a selection model or an undo stack, it should be reading this instead.

## Selection Models

**Selection is a set; active is a pointer.** Blender's key insight, and the one every homegrown editor misses: `selected` is a Set of objects, and `active` is a *single* object that is also (usually) in that set. Active is the last thing you clicked. Every operation that needs a "reference" object uses active: parent-to (children = selected minus active, parent = active), align-to-active, copy-attributes-from-active, join-into-active. If your editor stores only a flat selection array, you cannot express "parent these three to that one" without a second modal pick — that friction is the smell of a missing active pointer. Render them differently: Blender uses bright outline for active, dimmer outline for selected. Do the same.

**Click semantics (the universal contract):**
- Plain click → select only this, make it active (replace selection).
- Shift/Ctrl+click → toggle membership; if adding, the new one becomes active; if you shift-click the active object, deactivate-or-deselect it (Blender: first shift-click makes it active if it wasn't, second removes it).
- Click empty space → deselect all. This must be undoable or at minimum cheap to recover (see command stack — Blender makes selection changes undo steps for exactly this reason).
- Double-click → drill in: enter edit mode (Blender), enter the group/prefab (Unity/Unreal), or frame the object. Pick one meaning and keep it.

**Box/lasso:** drag on empty space = box select. Default replaces; Shift extends; Ctrl (or drag with a different modifier) subtracts. Two sub-modes matter: *contain* (fully inside) vs *touch* (any intersection) — Maya touches, Blender touches, CAD tools often offer both via drag direction (left-to-right contain, right-to-left touch). For a browser editor, touch is the friendlier default.

**Select-through:** by default, clicking selects the front-most object under the cursor. But repeated clicks in the same spot should *cycle depth* (Blender alt-click / repeated click cycles overlapping candidates). Without this, dense scenes make back objects unreachable except via outliner. Implementation: raycast all hits, sort by depth, and if the cursor hasn't moved since last click, advance an index instead of re-picking hit[0].

**Outliner↔viewport sync is one selection, two views.** There is exactly one selection state in the store; the outliner and the viewport are both renderers of it and both editors of it. Clicking a row selects in the viewport; selecting in the viewport highlights *and scrolls-to-reveal* the row. Outliner adds range semantics: Shift+click = contiguous range, Ctrl+click = toggle. Never let the outliner keep a private "highlighted row" separate from scene selection — that fork is the classic reinvention bug.

## Hierarchy Operations

**The attach() law: reparenting preserves world transform.** When an object is reparented, its world-space pose must not visibly change. The mechanic: `newLocal = inverse(newParentWorld) * childWorld`. Blender calls this "keep transform," Unreal's `AttachToComponent` has KeepWorld vs KeepRelative rules, Three.js ships it as `scene.attach(child)`. This is the default a user always expects from drag-and-drop in an outliner. The variant — snap child to parent's frame (KeepRelative / "without inverse") — is a deliberate, separately-invoked operation, never the default. If objects jump when reparented, the editor is broken, full stop.

**Collections are organization; parenting is transform.** Blender's second great insight. A *parent* propagates transform (move the parent, children follow). A *collection* is a membership tag — grouping for visibility, selection sets, instancing, export — with **no** transform influence, and an object can be in multiple collections. Homegrown editors constantly conflate these into one tree and then can't express "these 40 lights are the 'night lighting' group but live all over the hierarchy." Ship both: a transform hierarchy (single parent) and a tag/collection system (many-to-many). Collection operations: move-to (exclusive), link-to (additive), and collection-level solo/hide/lock that cascades to members at render time without touching per-object flags.

**Drag-reparent rules (outliner):** drop *onto* a row = make child of it; drop *between* rows = reorder among siblings (or reparent to the between-gap's parent); modifier key (Ctrl or a "link" cursor) switches to collection-link instead of parent. Show the insertion line or highlight the drop target — ambiguous drops are how users destroy hierarchies. Dropping onto empty space = unparent to root (keep world transform, per the law).

**Cycle guards, always.** Before any reparent: walk up from the proposed parent; if you encounter the child, refuse. Do this in the command layer, not just the UI — multiplayer means an op can arrive that was legal when issued and cyclic on arrival. Also guard: parenting an object to itself, and parenting across containers that don't permit it (e.g., into a locked or foreign-owned subtree).

**Multi-object hierarchy ops use active:** "Parent selected to active" (Blender Ctrl+P) is the canonical shape. Unparent = Alt+P, "clear parent keep transform" as default flavor.

## The Command Stack

**A command is a discrete user intent, not a data mutation.** "Move Cube 2m on X," "Delete 3 objects," "Rename." Not "set position.x=0.31," "set position.x=0.34," … The unit of undo is the unit of *regret* — what a user would want to take back in one keystroke.

**The drag rule (the single most-reinvented mistake):** a gizmo drag is ONE command, created on *release*, capturing before-state (grabbed at pointer-down) and after-state (at pointer-up). During the drag, mutate the scene live — that's the interactive preview, and in a shared scene it can stream over live-sync — but the undo stack sees nothing until commit. Escape or right-click during drag = cancel: restore before-state, push nothing. Per-frame undo entries make undo useless (500 steps per drag) and multiplayer chatty. Same rule for slider scrubs, color-picker drags, and any continuous interaction.

**What rides live-sync vs what is a command:** ephemeral, high-frequency, self-superseding state rides sync raw — drag previews, cursors, camera pose, selection broadcast (presence). Committed intents become commands: transform commits, add/delete, reparent, property sets, rename. Litmus test: *if the user disconnected mid-action, should the half-state persist?* No → sync-only ephemeral. Yes → command.

**Command anatomy:** `{ label, do(), undo(), (optional) mergeWith(next) }` — or equivalently, before/after snapshots of the touched slice. Commands must be *self-contained*: undo() cannot depend on current selection, current mode, or any state outside what it captured. Reference objects by stable ID, never by live pointer — the object a delete removed must be resurrectable with the *same ID* so later commands in the stack still resolve.

**Merging:** consecutive commands of the same type on the same target within a short window collapse (typing in a name field = one rename; repeated nudge-arrow-key = optionally one move). Merge in the stack, not by suppressing commands.

**Selection as undo step:** Blender records selection changes in the undo stack (cheap, snapshot the ID set). This makes "I clicked empty space and lost my careful 20-object selection" recoverable. Strongly recommended; at minimum, restore selection as part of each command's undo so undoing a delete reselects what died.

**Multiplayer undo is per-user.** Each user undoes *their own* operations only — Figma's model, and the only sane one. Undoing another's work is a social act, not a keystroke. Mechanically: each client keeps its own stack of its own committed commands; undo issues a new *inverse operation* into the shared stream (undo is a do), rebased against anything that landed since. If the target was since modified or deleted by someone else, the undo either no-ops with a toast or restores best-effort — never corrupts. Redo = re-issuing the original op the same way.

**Memory bounds & labels:** cap the stack (Blender defaults to 32 steps; 64–256 with delta-based commands is fine — snapshots are what get expensive). Evict oldest. Every command carries a human label ("Move 3 objects," "Reparent Lamp → Table") shown in Edit-menu undo history; the label discipline forces you to notice when a "command" is actually noise.

## Gizmos & Direct Manipulation

**Conventions users' hands already know:** W/E/R or G/R/S switch translate/rotate/scale. Axis colors X=red, Y=green, Z=blue, universally. Translate = arrows + plane-quads (two-axis) + center free-move; rotate = rings + outer trackball ring; scale = boxes + center uniform-scale. Hover-highlight the handle (turn it yellow/white) before drag begins.

**Axis constraints:** dragging a handle constrains implicitly. Blender adds keyboard constraint mid-drag: press X/Y/Z to lock an axis, twice for local space, Shift+X for "the plane excluding X." Even if you only ship handles, support Escape-cancel and numeric entry mid-drag (type "2" while dragging = exactly 2 units) — that's the pro tier.

**Snapping:** hold Ctrl for increment snap during drag (translate: grid step; rotate: 5° or 15°; scale: 0.1). Shift = precision mode (10× finer motion). Snap-to-element (vertex/face/surface) is a mode toggle, not a modifier. Snap settings live in one place, apply to all tools.

**Screen-space sizing:** gizmo handles render at constant *screen* size regardless of camera distance (scale by distance-to-camera). Handles have fat invisible hit zones (~8–12px) beyond their visual line width. Local vs global orientation is a persistent toggle affecting all gizmos; pivot options (median of selection / active object / individual origins / 3D cursor) are the second toggle. Median-of-selection is the default multi-object pivot.

## Inspector Anatomy

**Section order, per object, always the same skeleton:** Identity (name, kind icon, tags/collections) → Transform (position/rotation/scale, always second, always collapsible-but-open) → Kind-specific (light: color/intensity/radius; camera: fov/near/far; mesh: material slots; splat: density/blend) → Advanced/rarely-touched (custom props, render flags) at the bottom, collapsed. Users build muscle memory on *position*, not on searching.

**Numeric fields are draggable.** Every number field is a drag-to-scrub slider (horizontal drag adjusts, Shift = fine, Ctrl = snapped) *and* a click-to-type field, *and* accepts math ("90/4", "1.5*3" — Blender evaluates expressions). Unit-aware display: store meters and radians internally, display "2 m," "45°," parse "3cm" on input. Never make the user do unit math.

**Multi-object editing:** inspector shows the *active* object's values; fields where selected objects differ show a dash or mixed-state marker. Editing a field applies to all selected (Blender: Alt+edit applies to all; Unity applies to all by default with "—" for mixed). Pick Unity's default for the Forge — it matches expectation. Each field edit = one command covering all touched objects.

**Live-preview, commit-on-release:** scrubbing a light's intensity updates the viewport per-frame (and may stream ephemeral over sync) but commits one command on release — the drag rule again, everywhere.

## Add-Menu Ergonomics

**Spawn placement:** Blender spawns at the 3D cursor; apps without a cursor concept spawn at world origin (bad — piles at 0,0,0) or, better, at the point on the ground/surface under the viewport center or mouse. Best browser default: raycast from the invocation point (where the user right-clicked, or viewport center for menu-bar adds), place on first hit surface, else on the ground plane at a sane distance. New objects arrive *selected and active*, so the user can immediately move/rename.

**Last-used memory:** the add menu remembers the last-added type for instant repeat (Shift+A, Enter = another one). Post-add, show an "adjust last operation" affordance — Blender's operator-redo panel (change segment count of the sphere you just added *without* re-adding) is the gold standard; even a minimal version (tweak the add's parameters while the command is the newest stack entry, mutating it in place) transforms usability.

**Search-first (the F3 lesson):** every action reachable by menu must be reachable by fuzzy text search — a command palette (Ctrl+K in web-land). Blender resisted this for a decade and its search became the most-loved 2.8 feature. Wire the palette to the *command registry*, not to a hand-maintained list: if it's a command, it's searchable, with its keybinding shown inline. This is also your discoverability layer for hidden mechanics.

## The Ten Editor Laws

1. Selection is a Set; active is a pointer into it. Render them differently.
2. Reparent keeps world transform. Objects never jump unless explicitly asked.
3. Parenting moves things; collections organize things. Ship both, conflate never.
4. One drag = one undo step, committed on release. Escape cancels clean.
5. A command is a unit of regret, labeled in human words, self-contained, ID-referenced.
6. In multiplayer, undo is per-user, and undo is itself an op in the stream.
7. Every number field scrubs, types, evaluates math, and speaks units.
8. Outliner and viewport render one selection; neither owns a private copy.
9. Guard cycles at the command layer — the UI is not a validator.
10. Everything invocable is searchable; the palette reads the command registry.

## Applies To The Forge

The Forge is browser-native and live-shared, which bends the school in specific places:

- **Two lanes, one boundary:** ephemeral lane (drag previews, remote cursors, per-user selection presence, camera pose) over the sub-websocket channels, unthrottled-but-coalesced, never persisted; command lane (the ops that build the scene) ordered, persisted, per-user-undoable. Every mechanic above declares which lane it commits to — that declaration *is* the design review question.
- **Selection is per-user state**, broadcast as presence (tint remote users' selections in their user color), never merged into one shared selection. Active-object is likewise per-user.
- **IDs over pointers, ruthlessly:** every object gets a stable ID at creation (creator-scoped to avoid collisions); all commands, sync messages, and undo records speak IDs. Deletion tombstones rather than hard-frees while any user's undo stack could resurrect.
- **Conflict posture:** last-write-wins per property is fine for transforms; hierarchy ops (reparent, delete) need the cycle/existence guards re-checked on *apply*, not just on issue.
- **Keyboard reality:** the browser eats some chords (Ctrl+W, Ctrl+N); keep every keyboard mechanic mouse-reachable, and put the palette on a safe chord.
- **The outliner, gizmo, and undo lanes share this file.** When a lane needs a behavior not covered here, the answer is "what does Blender do, and which law does it fall under" — then add it to this skill, don't fork the school.

*v0.9-commons: original synthesis of publicly practiced editor-design craft (Blender, Unreal, Maya, Unity, Godot, Figma-multiplayer lineage). No proprietary or book sources. Upgrade path: fold in lane-specific case law from Forge post-mortems as they accumulate.*
