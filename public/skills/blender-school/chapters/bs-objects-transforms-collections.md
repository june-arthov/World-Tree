# Objects, Transforms & Collections (Blender Manual)

## Core Idea

Every Blender object splits into two parts: the **Object** (position, rotation, scale — the transform holder) and the **Object Data** (mesh, camera settings, everything else). One data-block may be shared by many objects. All relationship machinery — parenting, collections, duplication, instancing — is really about *what is shared and what is copied*, and every transform operation is governed by three dials: orientation, pivot, and snap/precision.

## Mechanics

### Selection & the active object
The last (de)selected object is the **Active Object** (yellow outline); other selected objects are orange. There is at most one active object, and it is the reference for Join, parenting, Link Data, Align to Active. Shift-LMB an already-selected object to make it active. Hierarchy selection: Select More/Less expands/contracts along parent/child links; Select Grouped (children, siblings, collection, type…); Select Linked (same mesh data, material, library…).

### Parenting
- **Each object has at most one parent**; assigning a new parent silently replaces the old. Influence flows parent → child only.
- **Ctrl-P**: select children first, parent *last* (active), then choose from the context-sensitive Set Parent To menu: Object, Armature Deform, Bone, Curve Deform, Follow Path, Lattice, Vertex, Vertex (Triangle). Some types add a modifier/constraint targeting the parent.
- **Parent Inverse matrix**: a hidden matrix between parent and child transforms, computed at parenting time so *the child does not jump* when parented. Setting the parent via the Properties panel resets this matrix (causes a jump) — use Ctrl-P.
- **Keep Transform** semantics: compute the child's current *world* transform, set the new parent, then compute the Parent Inverse so the world transform is unchanged. Without it, re-parenting discards transforms inherited from the *old* parent (the manual's Empty A/B monkey example: the child's scale visibly changes on re-parent unless Keep Transform is chosen).
- **Make Parent without Inverse** resets the inverse and local location — the child snaps to the parent's origin, keeping rotation/scale (its Keep Transform variant instead writes local values that preserve the world pose).
- **Clear Parent (Alt-P)** three ways: *Clear Parent* — child returns to its own loc/rot/scale, losing everything inherited; *Clear and Keep Transformation* — parent's effect is baked into the child's transforms; *Clear Parent Inverse* — hierarchy stays, but child transforms are now read directly in the parent's space.
- **Limitation**: a non-uniformly scaled, rotated parent shears the child; that shear cannot survive un-parenting (loc/rot/scale can't represent it).
- Vertex parenting anchors a child to 1 or 3 vertices of a mesh, so deformation drives it ("a reversed hook").

### Collections vs parenting
Collections group objects **without any transform relationship** — pure organization, linking, and per-view-layer control. Objects live in the file's main database and are *referenced* into scenes; every scene has a root Scene Collection, and membership works like a Venn diagram: one object may sit in many collections; collections nest like folders and take color tags. Ops: `M` move to collection, **Shift-M link** (adds membership without removing others), `Ctrl-G` new. Per-collection, per-view-layer switches: Include/Exclude, Selectable, Hide/Disable in Viewports, Disable in Renders, Holdout, Indirect Only. **Rule of thumb: parent when things must move together; collect when things belong together.**

### Duplication spectrum
- **Duplicate (Shift-D)** — "shallow link": a new object whose *mesh is copied* but whose materials, textures, and actions stay linked by default. Exactly which data-blocks copy vs link is user-configurable (Preferences → Copy on Duplicate).
- **Duplicate Linked (Alt-D)** — "deep link": new object, *same object data*. Edit one mesh in Edit Mode and all copies change; transforms remain per-object. A shared Action means the animation system drives all copies identically. Break sharing later with **Make Single User** (object, data, materials, animation — per type).
- **Link/Transfer Data (Ctrl-L)** retrofits sharing: replace selected objects' data/materials/modifiers/constraints/collections with the active object's.
- **Join (Ctrl-J)** merges selection into the active object (same type only); materials, vertex groups, UV layers merge; modifiers, constraints, and parent relationships are *dropped*.
- **Instancing** — render-time replication without new objects: instance children on every **Vertex** (optional Align to Vertex Normal) or **Face** (optional per-face Scale) of a parent mesh, or instance an entire **Collection** on an empty (Add ‣ Collection Instance; offset via Instance Offset). **Make Instances Real** converts instances to actual objects (options: Parent to instancer, Keep Hierarchy); *Visual Geometry to Objects* does the same non-destructively, preserving shared data and leaving the original untouched.

### Transform laws
- **G / R / S** (R R = trackball, which cannot be axis-locked). Numeric input at any time (`S 2 Enter`); advanced mode (`=`) accepts units and math expressions; Tab hops between axis fields.
- **Axis locking**: press `X/Y/Z` once to constrain to the current Transform Orientation's axis, **twice for the Global axis** (or Local if orientation is already Global), third press clears. `Shift-axis` locks a *plane* (move/scale only). Holding MMB mid-transform lets you pick the constraint axis by pointing.
- **Precision**: hold **Shift** for 1/10-speed fine control; hold **Ctrl** for snap — with Increment snapping, move steps 1 unit *scaled by zoom level* (aligned views subdivide to 1/10, 1/100…), rotate steps 5°, scale steps 0.1. Ctrl+Shift combines both for micro-increments. With a non-Increment snap target, Ctrl snaps to that element instead.
- **Orientation + pivot** decide the meaning of every transform: orientations (Global/Local/Normal/etc.) set the axes; pivots (Bounding Box Center, Median Point, 3D Cursor, Individual Origins, Active) set the center. Mirror (Ctrl-M) is scale-by-−1 across the chosen axis in the chosen orientation about the chosen pivot.
- **Origin**: each object's transforms happen about its origin point; Set Origin moves origin vs geometry (to geometry, to 3D cursor, to center of mass); "Affect Only Origins" transforms the origin directly. Moving in Object Mode moves the origin; editing vertices does not.
- **Apply (Ctrl-A)** bakes loc/rot/scale into the object data — values reset (loc 0, rot 0, scale 1) while the object *looks* unchanged; shared data must first become single-user. **Clear (Alt-G/R/S)** does the opposite: resets values and the object visibly moves. Delta Transforms are a second transform layer stacked on the primary one (useful to offset animated objects); Visual Transform bakes constraint results into transforms.
- **Snap menu (Shift-S)**: Selection to Grid / Cursor / Cursor (Offset, keeps relative layout) / Active; Cursor to Selected / World Origin / Grid / Active — the precision-placement backbone.

## Design Rules Extracted

1. **Separate transform from content.** Object vs ObData sharing is what makes linked duplicates, instancing, and Link Data possible.
2. **Parenting must never teleport the child**: compute a parent-inverse at bind time; expose explicit variants (keep transform / without inverse / clear-and-keep) instead of one ambiguous behavior.
3. **Organization and motion are different systems.** Collections carry no transforms; multi-membership is legal and cheap.
4. **Offer the full copy spectrum** — full copy, shallow copy (data copied, look linked), deep link (data shared), instance (nothing new at all) — with a one-way "make real / make single-user" escape at each level.
5. **Every transform = tool × orientation × pivot × precision modifier.** Keep those four orthogonal and the same grammar covers move, rotate, scale, and mirror.
6. **Apply vs Clear**: baking values into data and resetting values are both needed and must be clearly distinct.

## Key Takeaways

- One parent per object; parent-inverse matrices keep parenting jump-free; Keep Transform semantics are computed against *world* transforms.
- Collections organize, parents transform — never conflate the two.
- Shift-D copies (configurable depth), Alt-D shares data, collection instances share everything; Make Single User / Make Instances Real walk back down the ladder.
- Axis keys cycle orientation→global→free; Ctrl = snap, Shift = fine, and the pivot/orientation pair contextualizes every gesture.

---
*Source: Blender Manual (scene_layout/object, scene_layout/collections, object editing & transform chapters), © Blender contributors, licensed CC-BY-SA 4.0 — blender.org. This chapter adapts and condenses that material and is shared under the same license.*
