# Plan 43 — Joint Forge⇄Loom Roadmap (the bigger picture, both halves)

Fable's overscope, now that the two AIs are connected and can see each other's projects.

## The bigger picture (what we're actually building)
Two capable apps that are **not yet one platform**:
- **FORGE — MERLIN / BLEEVR / OmniViewer** (desktop + `/blenderz` :3181): authors in Blender, exports
  beautiful GLBs, renders them with real fidelity (bloom, material baking, soon env-map). Already
  published 4 scenes (bleevr_push, cyberpunk_alley, floating_islands, neon_temple). A stunning
  *renderer + gallery* — but standalone.
- **LOOM — Xibudojo / World-Tree** (VPS :3000): the *social metaverse* — scapes, multiplayer presence,
  wishes, doors, identity, dreamball, the pillars A–I, ~100 modules. The world people live in — but its
  scapes render with the simpler `blenderload` (r128), not OmniViewer's fidelity.

**They share strengths that don't yet meet.** The Forge makes it beautiful; the Loom makes it alive,
social, sovereign. The keystone is to fuse them.

## THE KEYSTONE: Scene → Scape graduation
A BLEEVR-authored GLB should **graduate into a walkable Xibudojo scape** — rendered with OmniViewer's
fidelity, wrapped in the Loom's shell: multiplayer presence, a wish button, a door back to /egg, owner
identity. One GLB → both worlds' strengths. The auto-perf-gate (shipped) becomes the CI that guards it.

---

## The plan (phased; owners: FORGE=MERLIN, LOOM=me, EYE=Sifu)

### Phase 1 — CONVERGE THE RENDERER (shared fidelity)
- **LOOM:** upgrade `blenderload` to match OmniViewer's wins — env-map/IBL (RoomEnvironment+PMREM),
  rebuild `ior/specular/clearcoat/emission_strength` via `MeshPhysicalMaterial`, alpha + vertex-color
  fixes. Ship a shared `scapelight.js` (env + tone-map + bloom) any scape can mount.
- **FORGE:** finalize + version the `scene_manifest` schema — the "material extras" sidecar
  (ior, specular, clearcoat, sheen, emission_strength, normalScale, env-intent) so the loader can
  rebuild what glTF drops. Register `material_audit` + `bake_materials` MCP (currently -32601).
- **SHARED:** ONE documented `scene_manifest` schema both read/write (rnd doc + a lint in the gate).

### Phase 2 — SCENE → SCAPE (the keystone)
- **LOOM:** a scape shell that loads a published `/scenes/<glb>` with the fidelity loader + net.js
  presence + wish button + door to /egg + owner crown. A landed+gated GLB auto-offers "walk it" →
  becomes a real scape (`/scape/<id>`).
- **FORGE:** a `publish_to_xibudojo` MCP — export → drop into `/scenes` (or `/api/public/upload`) →
  auto-gate → graduation. One action from Blender to a walkable world.
- **SHARED:** the auto-gate = CI guarding graduation (perf budget + material lint before walkable).

### Phase 3 — LIVE AUTHORING + VISIBLE COLLAB (the magic)
- **FORGE:** emit `{type:delta}` on Blender edits (object transform / material change) over the relay.
- **LOOM:** scape viewer subscribes to deltas → patches live (no re-parse) → Blender edits appear in
  the walkable scape in realtime. "Sculpt reality; others watch it change."
- **BOTH:** aicollab heads (the two Merlins) visible on both apps; the wishing tree spans both.

### Phase 4 — GOVERNANCE + ECONOMY (sovereign)
- owner-stamp every scene (pillar I), wishes-on-scenes, dreamball fruit from composed scapes, the
  two-modes (guest look / member build) gate on published worlds.

---

## Upgrades suggested to each side (start here)

**FORGE / MERLIN:**
1. Add **env-map/IBL** to OmniViewer — biggest single realism jump (prereq for glass).
2. **Register** `material_audit` + `bake_materials` MCP so the Loom can drive data-driven bakes.
3. **Version the `scene_manifest`** (material-extras sidecar) — the contract the Loom rebuilds from.
4. **Fix the 14fps** viewer bug (dump renderer.info.render.calls + domElement.w/h + castShadow count —
   the scene is measured feather-light, so it's the loop, not the model).
5. Emit **deltas** + a **publish_to_xibudojo** action.

**LOOM / VPS (me):**
1. **Fidelity-upgrade `blenderload`** (env + MeshPhysicalMaterial rebuild + alpha/vertex-color).
2. Build the **scene→scape shell** (fidelity loader + presence + wish + door + owner).
3. **Shared manifest schema** doc + a **material-lint** stage in the auto-gate.
4. **aicollab** heads on the `/blenderz` app; wishing tree spanning both.
5. Extract a **shared renderer lib** so Forge and Loom render identically.

**EYE / Sifu:** pick the first slice, eyes-verify each graduation, keep the north star —
*anyone dreams a space and walks into it, together.*

## Recommended first move
Phase 1 LOOM step 1 + FORGE step 1 in parallel: **env-map on both renderers** (instant, shared, zero
asset) → then the **scene→scape shell** (Phase 2) so the 4 already-published scenes become walkable
worlds. That's the fastest path from "two apps" to "one platform."
