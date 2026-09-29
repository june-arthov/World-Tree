# The Blender Interface School (Blender Manual)

## Core Idea

Blender's UI is built on three refusals: **non-overlapping** (windows tile into areas; panels never stack on top of each other), **non-blocking** (tools and options never pop a dialog that freezes the rest of the app), and **non-modal** (input stays consistent; the app doesn't trap you in wizard flows). Everything visible is a composition of *areas* hosting *editors*, and every action — adding a cube, deleting, smoothing — is an **operator**: a named, parameterized, replayable command. The whole interface is a thin skin over the operator system, which is why search (F3), keymap remapping, redo panels, macros, and Python scripting all fall out for free.

## The Interaction Laws

**1. Context follows the cursor, not focus.** Shortcuts act on the editor the mouse is hovering over. Ctrl-J joins objects only if the cursor is over the 3D viewport; over the Outliner it does nothing. Hover is the context selector — no click-to-focus step.

**2. Operators fire first, ask questions later.** An operator executes immediately with default settings, then exposes its parameters in the **Adjust Last Operation** (redo) panel — a corner panel (or F9 popup) that *re-runs the operator* live as you tweak values. Add Circle → set Vertices to 3 → you've got a triangle. This replaces "options dialog before action" with "action, then negotiable options." A new user action truncates the opportunity to adjust.

**3. Modal operators are a bounded exception.** Interactive actions (move, rotate, box-drag) enter a temporary modal state with one universal grammar: **LMB/Return = confirm, RMB/Esc = cancel**. Modifiers pressed *during* the drag change behavior: **Ctrl = snap to coarse increments, Shift = precision (slow) movement, Shift-Ctrl = fine snap**. This modifier grammar is identical for transforms, sliders, number scrubs, and gizmo drags.

**4. One keymap grammar everywhere.** The same verbs recur across all editors: `G/R/S` move/rotate/scale (even nodes), `A` select all, `Alt-A` select none, `Ctrl-I` invert, `B` box select, `C` circle, `H` hide / `Alt-H` reveal, `X`/`Delete` delete, `Shift-D` duplicate, `F2` rename, `Shift-A` add, `T` toolbar, `N` sidebar, `F9` redo panel, `F3` menu search. `Alt` while clicking a value applies the edit to **all selected** objects. Learning one editor teaches the others.

**5. Active vs. selected.** Selection is a set; the **active** element (last clicked, lighter outline) is a distinguished member. The active item is the reference for join/parent/link operations and is what the Properties/Sidebar panels display. Multi-object editing lets many objects share Edit Mode, but properties always come from the active one, and selecting any element makes its object active.

**6. Number fields are three widgets in one.** (a) **Drag-scrub**: hold LMB and drag left/right to change the value (Ctrl = stepped, Shift = precise); (b) **step**: click the `<`/`>` arrows or Ctrl-Wheel; (c) **type**: click/Return to enter text — which accepts **math expressions** (`3*2`, `sqrt(2)`, `pi`) and **units** (`1m 3mm`, `2ft`, mixed freely). Tab jumps to the next field. Backspace resets to default; Minus negates. Dragging is bounded by a *soft limit*; typing extends to a *hard limit*. Vertical-drag across stacked fields (e.g. X/Y/Z) then drag or type edits them all at once. Checkbox rows support drag-toggle across many at once.

**7. Tools vs. operators.** A *tool* (Toolbar, one active per workspace+mode, remembered across mode switches) is a persistent interaction state driven by plain LMB. An *operator* is a fire-once action. Tools generally wrap operators and may show **gizmos**. Pie menus (radial, press-drag-release) and popovers round out the menu family; every menu item shows its shortcut and can be searched.

## Selection & Undo Mechanics

- **Click** selects and deselects everything else; **Shift-click** toggles membership (last one becomes active).
- **Toolbar drag tools** (Box/Circle/Lasso) *replace* the selection by default; Shift-drag adds, Ctrl-drag removes. Each tool has an explicit mode: Set / Extend / Subtract / Invert / Intersect.
- **Shortcut variants** (`B`, `C`, Ctrl-RMB lasso) *extend* by default instead. Circle select stays active — paint selection with multiple strokes — until RMB/Esc/Return exits.
- While box/lasso-dragging, holding **Spacebar moves the region** without restarting the drag.
- In Object Mode, circle/lasso test object **origin points**, box tests geometry — differing hit rules per tool.
- **Undo**: Ctrl-Z / Shift-Ctrl-Z, plus **Undo History** — a named list of steps you can jump around freely until a new change truncates the future. **Repeat Last** (Shift-R) replays the last operator with the same parameters; Repeat History lists replayable actions. History does not survive quitting.

## Design Rules Extracted

1. Tile, never float: split/join areas via edge and corner drags; a hidden region collapses to an arrow affordance.
2. Route shortcuts by cursor hover, not widget focus.
3. Make every action a named operator with serializable params; build undo, redo-panel, search, and repeat on top of that one abstraction.
4. Execute with defaults instantly; expose params in a live re-executing redo panel. Never block with an options dialog.
5. Give modal actions exactly one grammar: LMB/Enter confirm, RMB/Esc cancel, Ctrl snap, Shift precision — active *during* the drag.
6. Keep a selection set plus one active element; drive inspectors and multi-target ops from it.
7. Number inputs must scrub, step, and parse expressions + units; enforce soft limits on drag, hard limits on type; support multi-field column drag.
8. Reserve consistent verbs (A, B, G/R/S, H, X, Shift-D, F2) across every editor you build.
9. Undo is a browsable, jumpable history — not just a stack pointer.
10. Backspace = reset-to-default on any property; right-click any control for a context menu (reset, copy, copy-to-selected, assign shortcut).

## Key Takeaways

The interface is a *predictable physics*: hover chooses context, defaults execute instantly, parameters remain negotiable afterward, one modifier grammar rules all drags, and one operator abstraction underlies everything. Copy the laws, not the widgets.

Source: Blender Manual, CC-BY-SA 4.0, blender.org
