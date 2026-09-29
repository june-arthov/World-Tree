# BLEEVR MCP Bridge — Claude Skill

You have access to the BLEEVR MCP bridge via the `bleevr` CLI command.
This lets you control Blender running on the user's desktop machine.

## Quick Reference

```bash
# Scene info
bleevr ping
bleevr get_scene_info
bleevr scene_sync

# Export
bleevr export_glb '{"path":"/tmp/scene.glb"}'
bleevr publish_scene '{"name":"Scene Name","author":"xibu","tags":"tag1,tag2"}'

# VR
bleevr headset_check
bleevr vr_status

# Objects
bleevr list_objects
bleevr get_selection
bleevr add_primitive '{"type":"cube"}'

# Bridge status
bleevr bridge_status
```

## Available MCP Methods

Scene: ping, get_scene_info, list_objects, get_object, get_selection, scene_sync
Transform: add_primitive, delete_object, move_object, rotate_object, scale_object
Materials: set_material_color
Export: export_glb, export_scape_bundle, publish_scene, batch_export_gltf
VR: vr_start, vr_stop, vr_status, headset_check, enable_vr_addon
Utility: run_python, capture_viewport, percy_capture, bridge_status, health

## Important Notes

- The BLEEVR desktop must be running on the user's machine
- Blender must be open with the BLEEVR Bridge addon enabled
- MCP commands go: DevTerm → HTTP :3181 → WebSocket relay → BLEEVR Desktop → TCP :9876 → Blender
- Export operations may take 3-60 seconds depending on scene complexity
- GLB files export to Blender's temp directory; use publish_scene for auto-registration
- The shared scenes directory is /var/www/scenes/ — push GLBs here for gallery auto-discovery
- Manifest is at /var/www/scenes/scenes.json — update with update_scene_manifest.py

## Scene Publishing Workflow

1. User creates scene in Blender, sets name/author/tags in BLEEVR panel
2. User clicks "Publish to xibudojo" in Blender addon (or you call publish_scene)
3. GLB is exported + thumbnail rendered
4. GLB is pushed to /var/www/scenes/ via SCP
5. Manifest is updated automatically
6. Scene appears in gallery at https://xibudojo.com/blenderz/
7. Scape room at https://xibudojo.com/blenderz/scape/<id>
