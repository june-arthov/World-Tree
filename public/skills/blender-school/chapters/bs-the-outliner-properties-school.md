# The Outliner & Properties School (Blender Manual)

## Core Idea

The Outliner is the truth-view of the data tree: every scene, collection, object, and data-block in the file, shown as an expandable hierarchy with per-row state toggles. It is not just a list — it is a full editing surface (select, rename, reparent, re-collection, reorder modifier stacks) driven by click grammar and drag-and-drop. The Properties editor is its context-sensitive twin: a tabbed inspector that always shows settings for *the active thing*, unless deliberately pinned. The two sync in both directions.

## Mechanics

### Outliner selection model
- **LMB on a row selects it and makes it active.** Selected rows highlight blue; the active one is a lighter blue. Clicking empty space below the list deselects all.
- **Ctrl-LMB** extends one item at a time — and each item added this way *becomes the new active*. **Shift-LMB** selects a range from the active item; **Shift-Ctrl-LMB** range-selects without dropping the prior selection.
- **Double-click an item's icon** selects all its children. Clicking the small icon to the right of a parent's name also selects children.
- **Drag in empty space** starts box select (also `B`); Shift adds, Ctrl subtracts. `A` selects all, `Alt-A` none.
- **Keyboard navigation starts from the active item**: Up/Down move selection (Shift extends); Left closes the item or jumps to its parent; Right opens it or jumps to first child; Shift-Left/Right close/open recursively.
- **Sync Selection** (filter popover, on by default): Outliner selection mirrors to the 3D Viewport and Video Sequencer and back. With it off, selection is local and the context menu offers explicit Select/Deselect into the viewport.

### Expansion grammar
Click the arrow to expand one item; drag across arrows to expand many; **Shift-click expands recursively**. `Shift-A` expands/collapses everything; `Home` expands only objects that have children; NumpadPlus/Minus open/close one tree level globally.

### Drag-and-drop rules (apply to the whole current selection; incompatible items are left unchanged)
- Object/collection **onto a collection = move** there. **Ctrl-drag = link** instead — the same object can live in multiple collections at once.
- Object **onto another object = parent** it. Hold **Alt while dropping** to drop the transform relationship so the child keeps its world position. Drag a child out of its parent to **clear parenting** (Alt preserves the parent's transform on the child). Hold **Shift** to parent across collections.
- **Modifiers/constraints/effects**: drag individual entries to reorder within the stack or copy to another object; drag the group header ("Modifiers") to copy the *whole stack*, replacing the target's.
- **Drag into the 3D Viewport**: dragging an *object* creates a duplicate with its own data copy; dragging its *object data* creates a linked duplicate sharing that data.

### Delete vs Unlink
Context-menu **Delete removes every usage** of a data-block (from all scenes/meshes). **Unlink removes only the current usage.** The same `X` key over the 3D Viewport merely unlinks from the current scene. **Delete Hierarchy** cascades to children — but children also belonging to another collection survive.

### Restriction toggles (right-hand icon columns)
Only a few show by default; the Filter popover enables the rest. Per collection/object/bone/modifier:
- **Exclude from View Layer** (collections) — contents vanish from viewport, render, and Outliner for that layer.
- **Disable Selection** — visible but unclickable (reference imagery).
- **Hide in Viewports** (eye) — *temporary*, per view layer, `H`/`Alt-H`; does not carry into linked files; hidden objects are **still evaluated** (playback cost remains).
- **Disable in Viewports** (monitor) — "long-term invisibility," all view layers, survives Alt-H, carries over on link/append, and the object is **no longer evaluated**. An object must pass *both* eye and monitor to be visible.
- **Disable in Renders** — render only; viewport untouched.
- **Holdout / Indirect Only** — collection-level render masking.

Modifier clicks: **Shift-LMB** toggles an icon for the item *and all children*; **Ctrl-LMB** on a collection isolates it (enables for it plus parents/children, disables all others; click again to restore).

### Mode column
Objects in a non-Object mode show a mode icon; same-type objects show a dot — click the dot to hop to that object *staying in the mode*, Ctrl-LMB to add it to multi-object editing, click the active object's icon to drop back to Object Mode.

### Filtering & display modes
Search (`Ctrl-F` / clear `Alt-F`) with Exact Match and Case Sensitive options. Filters: show/hide collections, objects, object *contents* (materials, mesh data as children), object children (off = children render as siblings), by object state (All/Visible/Selected/Active/Selectable, invertible), and by type. Display modes switch the whole tree's subject: Scenes, View Layer, Blender File, Data API, Library Overrides, Unused Data (with Purge for orphans; shield icon = fake user pin).

### Properties editor anatomy
- **Tabs are a vertical icon rail** (flippable/hidable), grouped by scope: Tool/Workspace → Scene group (Render, Output, View Layer, Scene, World) → Collection → Object group (Object, Modifiers, Effects, Particles, Physics, Constraints) → **Object Data** (constant tab, icon changes with object type) → Shading (Material, Texture) → Strips. Tabs appear *only when relevant*; a Visible Tabs filter can hide tabs per workflow.
- **Header breadcrumb** shows the data context path: `Cube (Object) → Mesh → Material`.
- **Pin ID**: the pin icon locks the editor to the current data-block so selection changes stop retargeting it; unpin to return to context-following.
- **Search** (`Ctrl-F`) grays out non-matching properties, highlights the first match, and auto-switches to the tab containing it.
- **Sync with Outliner**: clicking an item's *icon* (not name) in the Outliner switches the Properties editor to the matching tab. Modes: Always / Never / Auto (Auto only syncs when the two editors share a border).

### Timeline (companion editor)
X axis = frames; the blue Playhead is the current frame, synchronized across *all* editors. Keyframes are shown per selected item by default (View ‣ Only Show Selected). Click selects a key, Shift-click toggles, box-drag multi-selects; drag or `G` moves, `S` scales keys around the Playhead. Frame range (Start/End) lives in the header; Sync Visible Range locks horizontal pan/zoom with other time editors.

## Design Rules Extracted

1. **One tree, many lenses.** The same widget serves scene hierarchy, raw file data, and orphan management by swapping display mode — don't build separate panels.
2. **Selection is stateful and ordered**: selected set + one *active* item, and extend-clicks move the active. Every "relative-to" operation depends on this.
3. **Row icon vs row name are different click targets** (icon = children-select / properties-sync; name = plain select/rename).
4. **Two-tier visibility**: a cheap, temporary hide (still evaluated, local to file) vs a hard disable (excluded from evaluation, persists through linking). Both must be on to render/see.
5. **Drag semantics are modifier-keyed**: plain = move, Ctrl = link, Alt = transform-preservation variant, Shift = cross-boundary. One gesture, four contracts.
6. **Delete vs Unlink must stay distinct** in a shared-data world.
7. **The inspector follows context by default but can be pinned** — pinning is the escape hatch that makes side-by-side comparison possible.

## Key Takeaways

- Sync between tree, viewport, and inspector is default-on and *bidirectional*, with explicit opt-outs (Sync Selection toggle; Always/Never/Auto inspector sync).
- Restriction toggles are per-row columns with recursive (Shift) and isolate (Ctrl) modifiers — a tiny grammar that scales to thousands of rows.
- Drag-and-drop is the primary re-hierarchy tool and always acts on the whole selection, skipping incompatible members instead of failing.
- The Properties editor is a breadcrumbed, searchable, pinnable, tab-filtered inspector whose tab set is derived from what the active object *is*.

---
*Source: Blender Manual (editors/outliner, editors/properties_editor, editors/timeline), © Blender contributors, licensed CC-BY-SA 4.0 — blender.org. This chapter adapts and condenses that material and is shared under the same license.*
