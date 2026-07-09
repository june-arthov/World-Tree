# BLEEVR desktop → forge → walk-it (one flow)

The bridge is **armed and idle**. The Docker Blender (server convert), the MCP relay on
`:3181`, and the `bleevr` CLI are all up — the only missing piece is the desktop app being
connected. This is the exact sequence to run the moment it comes online.

**Prereqs (on the PC):** BLEEVR desktop running · Blender open with the BLEEVR Bridge addon
enabled · connected to the VPS relay `:3181`.

**Path:** DevTerm → `:3181/api/mcp` → WS relay → BLEEVR desktop → `:9876` → Blender.

---

## 0 · Is the desktop connected?

```bash
# reliable health read (the `bleevr status` subtool currently 404s — use this API instead)
curl -s https://xibudojo.com/api/bleevr/bridge-status | jq '.checks[] | select(.key=="bleevr-desktop")'
#   ok:true  → connected;  ok:false "offline — no desktop connected" → not yet

bleevr ping            # connected → scene info;  not → {"error":"No BLEEVR desktop connected"}
```

## 1 · See what's in Blender

```bash
bleevr get_scene_info
bleevr list_objects
```

## 2 · Capture a viewport render (the fidelity reference)

```bash
bleevr capture_viewport '{"path":"/tmp/shot.png"}'
```
Keep this shot next to what `/worlds` shows — that side-by-side **is** the render-fidelity
diff loop (Blender's own render vs our r128 walkable). Where they differ is the work list.

## 3 · Publish to the forge (export + thumbnail + push + manifest, one call)

```bash
bleevr publish_scene '{"name":"My Scene","author":"mark","tags":"test"}'
#   → exports GLB, renders a thumbnail, pushes to /var/www/scenes/<id>/, updates scenes.json
#   → returns the scene id
```

## 4 · Walk it

```
https://xibudojo.com/worlds/?scene=<id>      (or /blenderz/scape/<id> — same viewer)
```
- Camera auto-frames to the scene bounds (`frameTo`).
- Multiplayer: same-scene dreamers see each other (shared guest room `world-tree-worlds`).
- **Audio:** if the scene's manifest carries `audio[]`, it now spawns in-world — the forge
  manifest is wired to `/worlds` as of commit `e91309a`. A full-glb Blender export (materials +
  lights baked in the glb) renders from the glb; the manifest never overrides it.

---

## Notes / gotchas

- Export takes 3–60s by scene complexity. `publish_scene` is the auto-register path; a raw
  `export_glb` drops to Blender's temp dir and won't appear in the gallery.
- Per-scene manifest lives at `/var/www/scenes/<id>/manifest.json`; `/api/scenes` now exposes
  it (flat scenes use `/scenes/<name>.manifest.json`).
- **No desktop needed for a convert:** `POST /api/bleevr/convert` (multipart .blend/.glb) runs
  through the Docker Blender container (5.1.2, up 11d).
- Heavy scenes (18MB / ~290k tris) can't be verified headless (software GL / swiftshader chokes
  on the parse) — confirm those on a real GPU browser. The glbs themselves are valid glTF 2.0.
- Current forge scenes on disk: `cd92fab8`, `8da75b0d` (byte-identical dup), `622abc9a`,
  `test_*`, `bleevr_push`. `cd92fab8` = a detailed mechanical/organic scene (1587 meshes, 41
  lights, 15 anims) — good first walk-test.
