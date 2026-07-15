#!/usr/bin/env python3
"""brick_bake.py — bake a world into a directory of IVE Phase-2 bricks + a manifest.

Two sources:
  1. --obj model.obj   : voxelize a mesh via OpenVDB (level set -> inner-band shell), then dice into
                         32^3 bricks. OpenVDB is import-guarded; if it is missing the script explains
                         how to install it and exits (never crashes mysteriously).
  2. (default)         : bake the SAME deterministic procedural world the demo generates in JS, so you
                         can stream pre-baked bricks over fetch instead of generating them on the fly
                         (useful to profile the streaming path without CPU generation cost).

Output layout (under --out, default ./baked):
    manifest.json           {world, brick, bg, bricks:[{key,bx,by,bz,file,nonempty}], format}
    b_<key>.bin             1024 little-endian u32 = a 32^3 occupancy bitset (bit = x + y*32 + z*1024)

The .bin brick format is byte-identical to what index.html uploads to a GPU pool slot, and to what
check_bricks.node.js validates — one format across bake, verify, and render.
"""
import argparse, json, math, os, struct, sys

WORLD = 128
BRICK = 32
BG = WORLD // BRICK
U32_PER_BRICK = (BRICK * BRICK * BRICK) // 32   # 1024


# ── the procedural world — a faithful port of solid(x,y,z) in index.html / check_bricks.node.js ──
def _hash3(x, y, z):
    h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791)
    h = (h ^ (h >> 13)) & 0xFFFFFFFF
    return h / 4294967295.0


def solid_proc(x, y, z):
    if x < 0 or y < 0 or z < 0 or x >= WORLD or y >= WORLD or z >= WORLD:
        return False
    hgt = 40 + 22 * math.sin(x * 0.09) * math.cos(z * 0.075) + 10 * _hash3(x >> 3, 0, z >> 3)
    s = y < hgt
    dz, dy = z - 64, y - 30
    if dz * dz + dy * dy < 90:
        s = False
    return s


def pack_brick(bx, by, bz, solid_fn):
    """Return (bytes, nonempty) for a brick: 1024 u32 occupancy bitset, LE."""
    words = [0] * U32_PER_BRICK
    nonempty = False
    for z in range(BRICK):
        for y in range(BRICK):
            for x in range(BRICK):
                if solid_fn(bx * BRICK + x, by * BRICK + y, bz * BRICK + z):
                    bit = x + y * BRICK + z * BRICK * BRICK
                    words[bit >> 5] |= (1 << (bit & 31))
                    nonempty = True
    return struct.pack("<%dI" % U32_PER_BRICK, *words), nonempty


# ── OpenVDB path: OBJ -> level set -> a solid(x,y,z) test over the WORLD grid ──
def build_obj_solid(obj_path):
    try:
        try:
            import openvdb as vdb            # some builds expose it as `openvdb`
        except ImportError:
            import pyopenvdb as vdb          # others as `pyopenvdb`
    except ImportError:
        sys.exit(
            "OpenVDB python bindings not found. Install e.g.:\n"
            "  conda install -c conda-forge openvdb   (brings the python module)\n"
            "or build openvdb with -DOPENVDB_BUILD_PYTHON_MODULE=ON.\n"
            "Or run without --obj to bake the built-in procedural world."
        )
    # minimal OBJ reader (v / f) — no deps
    verts, faces = [], []
    with open(obj_path) as f:
        for line in f:
            if line.startswith("v "):
                verts.append([float(c) for c in line.split()[1:4]])
            elif line.startswith("f "):
                faces.append([int(p.split("/")[0]) - 1 for p in line.split()[1:]])
    if not verts or not faces:
        sys.exit("OBJ has no vertices/faces: " + obj_path)
    # normalize mesh into [2, WORLD-2]^3
    mn = [min(v[i] for v in verts) for i in range(3)]
    mx = [max(v[i] for v in verts) for i in range(3)]
    scale = (WORLD - 4) / max(1e-6, max(mx[i] - mn[i] for i in range(3)))
    tris = []
    for face in faces:
        for k in range(1, len(face) - 1):
            tris.append([[ (verts[idx][i] - mn[i]) * scale + 2 for i in range(3)]
                         for idx in (face[0], face[k], face[k + 1])])
    # OpenVDB: mesh -> signed level set -> dense grid we sample
    import numpy as np  # openvdb builds ship numpy
    grid = vdb.FloatGrid() if hasattr(vdb, "FloatGrid") else vdb.createLevelSetSphere(1)
    # meshToLevelSet lives at module level in most builds
    pts = np.array([p for t in tris for p in t], dtype=float)
    idx = np.arange(len(pts), dtype=np.uint32).reshape(-1, 3)
    ls = vdb.FloatGrid.createLevelSetFromPolygons(pts, triangles=idx) \
        if hasattr(vdb.FloatGrid, "createLevelSetFromPolygons") \
        else vdb.meshToLevelSet(vdb.Transform(), pts, idx)
    acc = ls.getConstAccessor()

    def solid_obj(x, y, z):
        try:
            return acc.probeValue((x, y, z))[0] < 0.0   # inside the level set
        except Exception:
            return False
    return solid_obj


def main():
    ap = argparse.ArgumentParser(description="Bake IVE Phase-2 voxel bricks + manifest.")
    ap.add_argument("--obj", help="OBJ mesh to voxelize via OpenVDB (else bake the procedural world)")
    ap.add_argument("--out", default="baked", help="output directory (default ./baked)")
    args = ap.parse_args()

    solid_fn = build_obj_solid(args.obj) if args.obj else solid_proc
    os.makedirs(args.out, exist_ok=True)
    bricks = []
    for bz in range(BG):
        for by in range(BG):
            for bx in range(BG):
                key = bx + by * BG + bz * BG * BG
                data, nonempty = pack_brick(bx, by, bz, solid_fn)
                fname = "b_%d.bin" % key
                if nonempty:
                    with open(os.path.join(args.out, fname), "wb") as fh:
                        fh.write(data)
                bricks.append({"key": key, "bx": bx, "by": by, "bz": bz,
                               "file": fname if nonempty else None, "nonempty": nonempty})
    manifest = {"world": WORLD, "brick": BRICK, "bg": BG, "u32PerBrick": U32_PER_BRICK,
                "format": "LE u32 occupancy bitset, bit = x + y*32 + z*1024",
                "source": args.obj or "procedural", "bricks": bricks}
    with open(os.path.join(args.out, "manifest.json"), "w") as fh:
        json.dump(manifest, fh, indent=1)
    ne = sum(1 for b in bricks if b["nonempty"])
    print("baked %d bricks (%d non-empty) → %s/manifest.json" % (len(bricks), ne, args.out))


if __name__ == "__main__":
    main()
