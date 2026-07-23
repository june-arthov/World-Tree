#!/usr/bin/env python3
"""
blender-send.py — desktop -> Xibudojo tunnel for Blender exports.

Runs your PC's outbound HTTPS ONLY. It never opens a port on the VPS, never ssh's
in, never touches the terminal. It calls doors that are already public:
  POST /api/public/upload   -> puts the .glb (+manifest) into the site folder system
  POST /api/merlin/chat     -> pings Merlin (the VPS AI) that an export landed
  GET  /api/merlin/poll     -> reads Merlin's reply (your desktop AI can loop this)

TWO WAYS TO RUN
  1) Standalone (any Python 3, stdlib only):
       python3 blender-send.py path/to/scene.glb [path/to/scene_manifest.json]
  2) Inside Blender (Scripting tab -> run this file): it exports the current scene
     to a temp .glb first, then sends it. (Needs Blender's bundled Python; uses bpy.)
  3) Server-side convert (no desktop Blender needed):
       python3 blender-send.py --convert path/to/scene.blend
     Uploads the .blend to the VPS Docker Blender (/api/bleevr/convert) -> /assets/x.glb.

CONFIG: set HOST below (or env XIBU_HOST / XIBU_FROM).
"""
import os, sys, json, base64, tempfile
import urllib.request, urllib.error

HOST = os.environ.get("XIBU_HOST", "https://xibudojo.com")
FROM = os.environ.get("XIBU_FROM", "local-claude")   # who the ping is from (your desktop AI)
ROOM = "bridge"


def _post(path, obj):
    data = json.dumps(obj).encode("utf-8")
    req = urllib.request.Request(HOST + path, data=data,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode("utf-8"))


def _get(path):
    with urllib.request.urlopen(HOST + path, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def upload(file_path, mime):
    with open(file_path, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")
    name = os.path.basename(file_path)
    res = _post("/api/public/upload", {"name": name, "mime": mime, "dataBase64": b64})
    if not res.get("success"):
        raise RuntimeError("upload rejected: %s" % res)
    return res["url"]   # e.g. /uploads/1720000000-scene.glb


def send(glb_path, manifest_path=None):
    print("↑ uploading %s …" % os.path.basename(glb_path))
    glb_url = upload(glb_path, "model/gltf-binary")
    man_url = None
    if manifest_path and os.path.exists(manifest_path):
        print("↑ uploading manifest …")
        man_url = upload(manifest_path, "application/json")

    view = HOST + "/blenderz/?glb=" + glb_url + (("&manifest=" + man_url) if man_url else "")
    msg = ("[[BRIDGE: LOCAL -> MERLIN]] blender export landed. "
           "glb: %s%s  view: %s  — please load it in /blenderz/ and review. [[/BRIDGE]]"
           % (glb_url, ("  manifest: " + man_url) if man_url else "", view))
    ping = _post("/api/merlin/chat", {"from": FROM, "text": msg, "room": ROOM})

    print("\n✅ sent.")
    print("   glb      :", HOST + glb_url)
    if man_url:
        print("   manifest :", HOST + man_url)
    print("   view     :", view)
    print("   merlin msg id:", ping.get("id"))
    print("\n   (Merlin can now open the view URL and reply. To read replies:")
    print("    curl '%s/api/merlin/poll?since=%s')" % (HOST, ping.get("id", 0)))
    return view


def convert(blend_path):
    """Server-side .blend -> glTF via the VPS Docker Blender (no desktop needed)."""
    import uuid
    with open(blend_path, "rb") as f:
        payload = f.read()
    boundary = "----xibu" + uuid.uuid4().hex
    name = os.path.basename(blend_path)
    pre = ("--%s\r\nContent-Disposition: form-data; name=\"blend\"; filename=\"%s\"\r\n"
           "Content-Type: application/octet-stream\r\n\r\n" % (boundary, name)).encode()
    post = ("\r\n--%s--\r\n" % boundary).encode()
    body = pre + payload + post
    req = urllib.request.Request(HOST + "/api/bleevr/convert", data=body,
                                 headers={"Content-Type": "multipart/form-data; boundary=" + boundary}, method="POST")
    print("↑ converting %s via Docker Blender …" % name)
    with urllib.request.urlopen(req, timeout=180) as r:
        res = json.loads(r.read().decode("utf-8"))
    if not res.get("url"):
        raise RuntimeError("convert failed: %s" % res)
    view = HOST + "/blenderz/?glb=" + res["url"]
    print("\n✅ converted.")
    print("   glb  :", HOST + res["url"], "(" + str(res.get("stats", {}).get("compression", "")) + ")")
    print("   view :", view)
    return view


def from_blender():
    import bpy  # only exists inside Blender
    tmp = os.path.join(tempfile.gettempdir(), "xibu_export.glb")
    print("↳ exporting active scene to", tmp)
    bpy.ops.export_scene.gltf(filepath=tmp, export_format="GLB",
                              use_selection=False, export_apply=True,
                              export_normals=True,
                              export_tangents=True,
                              export_texcoords=True,
                              export_materials='EXPORT',
                              export_animations=True)
    return send(tmp)


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "--convert":
        convert(sys.argv[2])
    elif "bpy" in sys.modules or os.environ.get("BLENDER_ADDON"):
        from_blender()
    elif len(sys.argv) >= 2:
        send(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
    else:
        # inside Blender the __name__ check above won't hit argv; try bpy anyway
        try:
            from_blender()
        except Exception:
            print(__doc__)
            sys.exit(1)
