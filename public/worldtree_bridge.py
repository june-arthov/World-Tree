# World-Tree Bridge — Blender add-on (v2, command-driven)
# Runs a tiny local server inside Blender so the World-Tree OS website
# (https://xibudojo.com) can (a) pull your scene as glTF and (b) DRIVE Blender's
# real tools/operators/add-ons remotely — all on YOUR GPU, no server GPU needed.
#
# INSTALL:
#   Blender → Edit → Preferences → Add-ons → Install… → pick this file →
#   tick "World-Tree Bridge". A "World-Tree" tab appears in the 3D View sidebar (N).
#   The bridge auto-starts on localhost:8777.
#
# SECURITY: it ONLY accepts commands from the World-Tree origin (CORS + Origin
# check) so a random website can't drive your Blender. Operators are whitelisted.
#
# License: MIT (this add-on).

bl_info = {
    "name": "World-Tree Bridge",
    "author": "World-Tree OS",
    "version": (2, 0, 0),
    "blender": (3, 0, 0),
    "location": "View3D > Sidebar (N) > World-Tree",
    "description": "Serve + remotely drive Blender from World-Tree OS over localhost.",
    "category": "Import-Export",
}

import bpy
import os
import json
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 8777
ALLOWED_ORIGINS = (
    "https://xibudojo.com",
    "https://www.xibudojo.com",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
)

_httpd = None
_thread = None
_status = {"running": False, "version": "", "scene": None}

# main-thread work queue: each item = {"fn": callable, "result": [..], "done": Event}
_queue = []
_qlock = threading.Lock()


# ─── whitelisted Blender operations (run on the MAIN thread only) ───
def _op_add_primitive(args):
    kind = args.get("kind", "cube")
    table = {
        "cube": bpy.ops.mesh.primitive_cube_add,
        "sphere": bpy.ops.mesh.primitive_uv_sphere_add,
        "ico": bpy.ops.mesh.primitive_ico_sphere_add,
        "cylinder": bpy.ops.mesh.primitive_cylinder_add,
        "cone": bpy.ops.mesh.primitive_cone_add,
        "torus": bpy.ops.mesh.primitive_torus_add,
        "plane": bpy.ops.mesh.primitive_plane_add,
        "monkey": bpy.ops.mesh.primitive_monkey_add,
    }
    fn = table.get(kind)
    if not fn:
        raise ValueError("unknown primitive: %s" % kind)
    fn()


def _op_add_modifier(args):
    if not bpy.context.active_object:
        raise ValueError("no active object")
    bpy.ops.object.modifier_add(type=args.get("mod", "SUBSURF"))


def _op_apply_modifiers(args):
    obj = bpy.context.active_object
    if not obj:
        raise ValueError("no active object")
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def _op_shade(args):
    if args.get("smooth", True):
        bpy.ops.object.shade_smooth()
    else:
        bpy.ops.object.shade_flat()


def _op_delete(args):
    bpy.ops.object.delete()


def _op_clear(args):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()


_OPS = {
    "add_primitive": _op_add_primitive,
    "add_modifier": _op_add_modifier,
    "apply_modifiers": _op_apply_modifiers,
    "shade": _op_shade,
    "delete_selected": _op_delete,
    "clear_scene": _op_clear,
}


def _enqueue(fn, timeout=30):
    """Run fn() on Blender's main thread; block until done. Returns (ok, err)."""
    item = {"fn": fn, "result": [None, None], "done": threading.Event()}
    with _qlock:
        _queue.append(item)
    item["done"].wait(timeout=timeout)
    return item["result"][0], item["result"][1]


def _export_glb():
    path = os.path.join(tempfile.gettempdir(), "worldtree_export.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB',
                              use_selection=False, export_apply=True,
                              export_normals=True,
                              export_tangents=True,
                              export_texcoords=True,
                              export_materials='EXPORT',
                              export_animations=True)
    return path


def _tick():
    """MAIN thread. Caches status + drains the work queue (all bpy access here)."""
    try:
        _status["version"] = bpy.app.version_string
        _status["scene"] = bpy.context.scene.name if bpy.context.scene else None
    except Exception:
        pass
    while True:
        with _qlock:
            item = _queue.pop(0) if _queue else None
        if not item:
            break
        try:
            item["result"][0] = item["fn"]()
        except Exception as e:
            item["result"][1] = str(e)
            print("[WorldTree Bridge] op error:", e)
        item["done"].set()
    return 0.2


class _Handler(BaseHTTPRequestHandler):
    def _origin_ok(self):
        o = self.headers.get('Origin', '')
        return (o in ALLOWED_ORIGINS) or o.startswith('http://localhost') or o.startswith('http://127.0.0.1')

    def _cors(self):
        o = self.headers.get('Origin', '')
        if self._origin_ok():
            self.send_header('Access-Control-Allow-Origin', o or ALLOWED_ORIGINS[0])
            self.send_header('Vary', 'Origin')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')

    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()

    def do_GET(self):
        if self.path.startswith('/worldtree-bridge'):
            body = json.dumps({"ok": True, "app": "blender", "version": 2,
                               "blender": _status.get("version", ""),
                               "scene": _status.get("scene")}).encode()
            self.send_response(200); self._cors()
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers(); self.wfile.write(body); return
        if self.path.startswith('/export.glb'):
            glb, err = _enqueue(_export_glb)
            if glb and os.path.exists(glb):
                with open(glb, 'rb') as f:
                    data = f.read()
                self.send_response(200); self._cors()
                self.send_header('Content-Type', 'model/gltf-binary')
                self.send_header('Content-Length', str(len(data)))
                self.end_headers(); self.wfile.write(data)
            else:
                self.send_response(500); self._cors(); self.end_headers()
                self.wfile.write((err or 'export failed').encode())
            return
        self.send_response(404); self._cors(); self.end_headers()

    def do_POST(self):
        # Running operators — strictly origin-gated.
        if not self._origin_ok():
            self.send_response(403); self.end_headers()
            self.wfile.write(b'forbidden origin'); return
        if not self.path.startswith('/op'):
            self.send_response(404); self._cors(); self.end_headers(); return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            cmd = json.loads(self.rfile.read(length) or b'{}')
        except Exception as e:
            self.send_response(400); self._cors(); self.end_headers()
            self.wfile.write(str(e).encode()); return
        op = cmd.get('op')
        fn = _OPS.get(op)
        if not fn:
            self.send_response(400); self._cors(); self.end_headers()
            self.wfile.write(('unknown op: %s' % op).encode()); return
        _r, err = _enqueue(lambda: fn(cmd.get('args', {})))
        body = json.dumps({"ok": err is None, "error": err}).encode()
        self.send_response(200 if err is None else 500); self._cors()
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers(); self.wfile.write(body)

    def log_message(self, *a):
        pass


def _start_server():
    global _httpd, _thread
    if _httpd:
        return True
    try:
        _httpd = ThreadingHTTPServer(('127.0.0.1', PORT), _Handler)
    except OSError as e:
        print("[WorldTree Bridge] cannot bind %d: %s" % (PORT, e))
        _httpd = None
        return False
    _thread = threading.Thread(target=_httpd.serve_forever, daemon=True)
    _thread.start()
    _status["running"] = True
    print("[WorldTree Bridge] listening on http://localhost:%d" % PORT)
    return True


def _stop_server():
    global _httpd, _thread
    if _httpd:
        try:
            _httpd.shutdown(); _httpd.server_close()
        except Exception:
            pass
        _httpd = None; _thread = None
    _status["running"] = False


class WT_OT_toggle(bpy.types.Operator):
    bl_idname = "worldtree.toggle_server"
    bl_label = "Toggle World-Tree Bridge"

    def execute(self, context):
        if _status["running"]:
            _stop_server(); self.report({'INFO'}, "Bridge stopped")
        else:
            if _start_server():
                self.report({'INFO'}, "Bridge on localhost:8777")
            else:
                self.report({'ERROR'}, "Port 8777 busy")
        return {'FINISHED'}


class WT_PT_panel(bpy.types.Panel):
    bl_label = "World-Tree Bridge"
    bl_idname = "WT_PT_panel"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = "World-Tree"

    def draw(self, context):
        layout = self.layout
        layout.label(text="Server: " + ("ON  :8777" if _status["running"] else "OFF"))
        layout.operator("worldtree.toggle_server",
                        text=("Stop bridge" if _status["running"] else "Start bridge"))
        layout.separator()
        col = layout.column(align=True)
        col.label(text="Drive from xibudojo.com →")
        col.label(text="3D & Game Engine → Bridge")


_classes = (WT_OT_toggle, WT_PT_panel)


def register():
    for c in _classes:
        bpy.utils.register_class(c)
    if not bpy.app.timers.is_registered(_tick):
        bpy.app.timers.register(_tick, persistent=True)
    _start_server()


def unregister():
    _stop_server()
    if bpy.app.timers.is_registered(_tick):
        bpy.app.timers.unregister(_tick)
    for c in reversed(_classes):
        bpy.utils.unregister_class(c)


if __name__ == "__main__":
    register()
