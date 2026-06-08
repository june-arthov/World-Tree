# World-Tree Bridge — Blender add-on
# Runs a tiny local server inside Blender so the World-Tree OS website
# (https://xibudojo.com) can pull your current scene as glTF — rendered on YOUR
# GPU, no server-side GPU needed.
#
# INSTALL:
#   Blender → Edit → Preferences → Add-ons → Install… → pick this file →
#   tick "World-Tree Bridge". A "World-Tree" tab appears in the 3D View sidebar (press N).
#   The bridge auto-starts on localhost:8777. On the website, click "Local GPU"
#   (it flips to CONNECTED) then "Blender → Scene" to import.
#
# License: MIT (this add-on). It only talks to 127.0.0.1 — nothing leaves your PC
# except when the website (which you control) pulls the exported .glb.

bl_info = {
    "name": "World-Tree Bridge",
    "author": "World-Tree OS",
    "version": (1, 0, 0),
    "blender": (3, 0, 0),
    "location": "View3D > Sidebar (N) > World-Tree",
    "description": "Serve the current scene as glTF over localhost so World-Tree OS can pull it onto your GPU.",
    "category": "Import-Export",
}

import bpy
import os
import json
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 8777

_httpd = None
_thread = None
_export_event = threading.Event()   # set by HTTP thread to request an export
_export_done = threading.Event()    # set by main thread when export finished
_last_glb = [None]                  # path to the most recent .glb
_status = {"running": False, "version": "", "scene": None}


def _tick():
    """Runs on Blender's MAIN thread via timer. bpy is not thread-safe, so all
    bpy access happens here, never in the HTTP worker threads."""
    try:
        _status["version"] = bpy.app.version_string
        _status["scene"] = bpy.context.scene.name if bpy.context.scene else None
    except Exception:
        pass
    if _export_event.is_set():
        try:
            path = os.path.join(tempfile.gettempdir(), "worldtree_export.glb")
            bpy.ops.export_scene.gltf(
                filepath=path,
                export_format='GLB',
                use_selection=False,
                export_apply=True,        # apply modifiers
                export_animations=True,   # bake actions
            )
            _last_glb[0] = path
        except Exception as e:
            print("[WorldTree Bridge] export failed:", e)
            _last_glb[0] = None
        _export_event.clear()
        _export_done.set()
    return 0.3  # seconds until next tick


class _Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', '*')

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path.startswith('/worldtree-bridge'):
            body = json.dumps({
                "ok": True,
                "app": "blender",
                "version": _status.get("version", ""),
                "scene": _status.get("scene"),
            }).encode()
            self.send_response(200)
            self._cors()
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if self.path.startswith('/export.glb'):
            # Ask the main thread to export a fresh .glb, then serve it.
            _export_done.clear()
            _export_event.set()
            ok = _export_done.wait(timeout=30)
            glb = _last_glb[0]
            if ok and glb and os.path.exists(glb):
                with open(glb, 'rb') as f:
                    data = f.read()
                self.send_response(200)
                self._cors()
                self.send_header('Content-Type', 'model/gltf-binary')
                self.send_header('Content-Disposition', 'attachment; filename="worldtree_export.glb"')
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            else:
                self.send_response(500)
                self._cors()
                self.end_headers()
                self.wfile.write(b'export failed (is a scene open?)')
            return

        self.send_response(404)
        self._cors()
        self.end_headers()

    def log_message(self, *args):
        pass  # keep Blender's console quiet


def _start_server():
    global _httpd, _thread
    if _httpd:
        return True
    try:
        _httpd = ThreadingHTTPServer(('127.0.0.1', PORT), _Handler)
    except OSError as e:
        print("[WorldTree Bridge] cannot bind port %d: %s" % (PORT, e))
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
            _httpd.shutdown()
            _httpd.server_close()
        except Exception:
            pass
        _httpd = None
        _thread = None
    _status["running"] = False


class WT_OT_toggle(bpy.types.Operator):
    bl_idname = "worldtree.toggle_server"
    bl_label = "Toggle World-Tree Bridge"

    def execute(self, context):
        if _status["running"]:
            _stop_server()
            self.report({'INFO'}, "World-Tree Bridge stopped")
        else:
            if _start_server():
                self.report({'INFO'}, "World-Tree Bridge running on localhost:8777")
            else:
                self.report({'ERROR'}, "Port 8777 busy — close the other bridge")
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
        col.label(text="On xibudojo.com:")
        col.label(text="1. click 'Local GPU' → CONNECTED")
        col.label(text="2. click 'Blender -> Scene'")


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
