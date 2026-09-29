# The Editors System (Blender Manual)

## Core Idea

One window contains: a **Topbar** (menus + workspace tabs), a tiled grid of **Areas**, and a **Status Bar** (contextual key hints, running-task progress, stats). Each area hosts one **Editor** (3D Viewport, Outliner, Graph Editor…), swappable via a dropdown. **Workspaces** are named saved layouts (Modeling, Shading, Animation) — tabs that swap the whole area arrangement per task. Every editor decomposes into the same **regions**: Header (menus/controls strip), Main region, optional Toolbar (left, `T`), Sidebar (right, `N`, tabbed panels), Tool Settings strip, Footer, Adjust Last Operation, Asset Shelf. Panels collapse, reorder by drag-grip, and can be **pinned** to stay visible across tabs.

## The Layout Laws

- **Resize** areas by dragging borders (Ctrl snaps sizes, Shift moves aligned borders together). **Split/join** by dragging from a corner: drag inward joins neighbors, drag across splits; Esc/RMB cancels. Ctrl-drag a corner **swaps** two areas' contents.
- **Maximize** (Ctrl-Space) fills the window with one area; **Focus Mode** also hides all secondary regions. Areas can be duplicated into floating OS windows for multi-monitor.
- Regions hide by resizing to zero, leaving a small arrow to restore. Region scale adjusts with Ctrl-MMB drag / Numpad+−, Home resets.
- Editors are *siblings, not modes*: any area can become any editor, and shortcuts route to whichever the cursor hovers.

## The 3D Viewport Interaction Model

**Modes gate everything.** Object / Edit / Sculpt / Pose etc. (Tab toggles Edit; Ctrl-Tab pie menu). A mode swap replaces the header menus, toolbar, shortcuts, and even viewport drawing. Edit and Pose Modes support **multi-object editing**; the Outliner dot lets you jump objects without leaving the mode.

**Navigation.** Orbit = MMB drag, Pan = Shift-MMB, Zoom = Wheel / Ctrl-MMB, Dolly = Shift-Ctrl-MMB (moves the point of interest itself when zoom bottoms out). RMB cancels any in-flight navigation. **Alt-MMB click re-anchors the orbit pivot** to the clicked point; Alt-drag snaps view to the nearest axis. Numpad = discrete viewpoints (Top/Front/Right, +Shift for the selection's local axes); Numpad5 toggles perspective/orthographic. `Home` frames all, `NumpadPeriod` frames selected — the universal "I'm lost" recovery. A corner **navigation gizmo** mirrors all of this clickably. Fly/Walk modes give WASD first-person travel (and can drive the camera). **Local View** (`/`) isolates selected objects; **Quad View** shows Top/Front/Right/User as one viewport sharing display settings.

**The 3D Cursor.** A scene-wide reference *point with orientation* (Shift-RMB to place, snappable to selection/grid/origin). New objects spawn at it; it can be the transform pivot, a snap base, a custom axis system, and a view anchor. It's the cheap, disposable "temporary coordinate frame" primitive.

**Transforms.** `G/R/S` start modal transforms; pressing `X/Y/Z` locks the axis, pressing it **twice switches global→local** orientation; Shift+axis locks to the perpendicular plane. **Gizmos** use the fixed color code X=red, Y=green, Z=blue, with plane-handles for two-axis drags, a white circle for view-plane moves, and the same Ctrl-snap / Shift-precision modifiers as everything else.

**Pivot Point** (what transforms happen *around*): Median Point, Bounding Box Center, Active Element, Individual Origins (each item spins around itself), or 3D Cursor. **Transform Orientation** (which way the axes point): Global, Local, Normal (average of selected geometry), View, Cursor, Parent, Gimbal — plus **user-created custom orientations** captured from any object or face. Pivot × orientation is the whole transform-reference matrix; expose both as one-click header selectors.

**Snapping** is split into **Snap Base** (which point of the moving thing snaps: Closest / Center / Median / Active) and **Snap Target** (what it snaps to: Increment, Grid, Vertex, Edge, Face, Face-Center, Edge-Perpendicular, Volume). Toggled in the header, or held **temporarily with Ctrl** mid-drag; multiple targets combine via Shift-click; options include align-rotation-to-target-normal and backface culling.

**Proportional Editing** (`O`): transforms bleed to nearby unselected elements within a falloff radius, adjusted live with the scroll wheel *during* the transform; falloff curves selectable; "Connected Only" follows topology instead of raw distance.

**Display is layered, independently toggleable:** Shading mode (Wireframe / Solid+MatCap / Material Preview / Rendered, `Z` pie) × Overlays (grid, axes, origins, wireframe-on-shaded, measurements, normals — one master toggle) × Gizmos × per-type visibility/selectability × X-Ray (Alt-Z, see and select through geometry). Interactive **Add-primitive tools** are two-stage drags (drag base, then height) with Ctrl/Alt/Shift live-toggling snap/origin/aspect — then every dimension remains editable in the redo panel.

## What Carries to a Browser Forge

1. Tiled areas + swappable editor types + saved workspace layouts — not floating windows.
2. Same region skeleton in every editor (header / main / T-toolbar / N-sidebar) so muscle memory transfers.
3. One recoverable camera grammar: orbit/pan/zoom/dolly + frame-selected + clickable axis gizmo + re-anchorable pivot.
4. A 3D-cursor-style placeable reference frame; spawn, pivot, and snap against it.
5. Pivot and orientation as separate, always-visible selectors; axis-lock keys inside modal transforms.
6. Snap = base × target, with a hold-key temporary toggle rather than a buried setting.
7. Shading, overlays, and gizmos as independent layers with master toggles.
8. Modes that swap the toolset visibly and completely, rather than hiding capabilities in menus.

## Key Takeaways

Blender's editor system is a fractal: window → workspaces → areas → editors → regions → panels, each level draggable, splittable, and hideable by direct manipulation. The viewport is not "a camera plus buttons" — it's a stack of orthogonal systems (mode, navigation, cursor, pivot, orientation, snapping, falloff, display layers) that all obey the interface laws from the previous chapter. Build the stack, keep the layers orthogonal, and any 3D editor inherits Blender's fluency.

Source: Blender Manual, CC-BY-SA 4.0, blender.org
