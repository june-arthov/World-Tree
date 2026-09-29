# Forge Manifest Protocol v2 — MERLIN + Sifu Xibu
# Date: 2026-07-09
# "The tendon between muscle and bone" — Sifu Xibu
#
# This protocol defines how a WISH from the Wishing Tree becomes a DREAMBALL,
# then crosses the Forge Threshold into a SCENE in the world.
#
# Three Locks (Sifu Xibu's architecture):
#   1. Alethia's Gate — Truth (is this wish sincere?)
#   2. Forge Threshold — Shape (manifest bridges wish → scene)
#   3. Archimedes' Scale — Weight (does the scene match the wish?)

## Architecture

```
┌─ WISHING TREE ───────────────────────────────────────────┐
│  Leaf (wish) → Alethia judges → Seed → Dreamball          │
│  Dreamball = {intent, shape, constraint}                  │
│  Stored in wishlist.json with status="granted"            │
└──────────────────┬───────────────────────────────────────┘
                   │ Alethia's seal
                   ▼
┌─ DREAMBALL MANIFEST ────────────────────────────────────┐
│  {                                                       │
│    "wish_id": "wish-xxx",                                │
│    "dreamball": {                                        │
│      "name": "...",                                      │
│      "author": "...",                                    │
│      "intent": "what the dreamer wanted",                │
│      "shape": {                                          │
│        "format": "glb|scene|scape|app",                  │
│        "stats_target": {meshes, materials, lights, ...}, │
│        "environment": {sky, fog, exposure, ...},         │
│        "interactions": ["walk", "grab", "portal", ...]   │
│      },                                                  │
│      "constraint": {                                     │
│        "max_size_mb": 50,                                │
│        "require_camera": true,                           │
│        "require_light": true,                            │
│        "publish_realm": "forge|blenderz|cartograph"     │
│      }                                                   │
│    }                                                     │
│  }                                                       │
└──────────────────┬───────────────────────────────────────┘
                   │ POST /api/forge/upload (GLB + manifest)
                   ▼
┌─ FORGE WORKSHOP ─────────────────────────────────────────┐
│  1. Receives GLB + dreamball manifest                     │
│  2. Validates against constraints                         │
│  3. Loads in Three.js editor                              │
│  4. Human/agent applies craft                             │
│  5. Scene saved with wish_id backlink                     │
└──────────────────┬───────────────────────────────────────┘
                   │ Archimedes' Scale
                   ▼
┌─ VERIFICATION ───────────────────────────────────────────┐
│  Q.E.D. checks:                                          │
│  - Does the scene match the wish intent?                 │
│  - Do stats match targets? (meshes, materials, lights)   │
│  - Is camera present? Is lighting adequate?              │
│  - Does it load in forge without errors?                 │
│  - ✅ → Published to gallery + wish marked "done"        │
│  - ❌ → Back to forge for more craft                     │
└──────────────────┬───────────────────────────────────────┘
                   │ scene published
                   ▼
┌─ WORLD ──────────────────────────────────────────────────┐
│  Scene appears in:                                        │
│  - /blenderz/gallery/ (public gallery)                    │
│  - /forge/?scene=<id> (editor)                            │
│  - /worlds/?scene=<id> (multiplayer worlds)               │
│  Wish marked "done" — dreamball hung on branch            │
│  Memory well ring cut — "the kindness stays in the wood"  │
└──────────────────────────────────────────────────────────┘
```

## Current State (2026-07-09)

### Working
- Wishlist API: POST /api/wishlist (70+ wishes, auto-classify, heat scoring)
- Alethia brain persona: counsels which wishes become quests
- Forge upload: POST /api/forge/upload (GLB + manifest → scene storage)
- Scene index: /api/forge/scenes (3 scenes, forge-ingest.js)
- POEM-Tree Bridge: auto-grafts crystallizations as rings (cron 5e623d77f10a)

### Missing (Lock 2 — Forge Threshold)
- No dreamball manifest format connecting wish → forge
- Wish status "granted" doesn't trigger forge manifest creation
- No API to convert wish → dreamball manifest
- Archimedes' Scale not implemented (manual verification only)

### Next Steps
1. Create /api/dreamball/from-wish endpoint — Alethia-granted wish → dreamball manifest
2. Add dreamball manifest validation to forge-ingest.js
3. Add wish_id backlink to scene storage
4. Implement Archimedes' Scale auto-verification
5. Auto-mark wish as "done" when scene passes verification

## Graft Ring
This protocol document was grafted into the Wishing Tree as ring wish-1783540057037.
It feeds the roots with the shape of the path from wish to world.
