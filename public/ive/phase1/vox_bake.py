#!/usr/bin/env python3
"""
vox_bake.py — bake an OBJ mesh into an IVE Phase-1 sparse voxel octree (.vox).

Pipeline
--------
1. Parse the OBJ (vertices + faces; polygons are fan-triangulated).
2. Normalize the mesh into the voxel grid's index space so the model fills
   the octree's [-1,1]^3 world cube in the viewer.
3. Use OpenVDB's `createLevelSetFromPolygons` to convert the triangle soup
   into a narrow-band signed distance field — this is the heavy lifting and
   the reason we use OpenVDB instead of hand-rolling a rasterizer: it is
   robust against cracks, self-intersections and non-manifold edges.
4. Collect every active voxel whose SDF value is <= 0 (the *inner* half of
   the narrow band). That yields a watertight, ~1.5-voxel-thick surface
   shell — exactly what a first-hit raycaster needs. (Deep interior voxels
   are inactive background in a level set, so they are skipped naturally;
   the viewer never sees them anyway.)
5. Build the sparse octree bottom-up from the occupied-voxel set and emit
   the flat node array in the exact binary format `index.html` parses.

.vox binary format (little-endian, shared with index.html — keep in sync!)
---------------------------------------------------------------------------
    bytes 0..3   magic  b"IVE1"
    bytes 4..7   u32    version = 1
    bytes 8..11  u32    maxDepth (grid resolution = 2**maxDepth per axis)
    bytes 12..15 u32    nodeCount
    then nodeCount * 2 u32 words, two per node:
      word0: bits 0..7  validMask (child i exists: solid leaf OR internal)
             bits 8..15 leafMask  (child i is a solid leaf — stores no node)
      word1: index of this node's first INTERNAL child; internal children
             are contiguous, in octant order. Octant bits: 0=+x, 1=+y, 2=+z.

Usage
-----
    python3 vox_bake.py model.obj scene.vox --depth 8

Then drop scene.vox next to index.html (it is fetched automatically) or
drag-and-drop it onto the running page.

Requires the OpenVDB Python bindings:
    pip install openvdb            # ASWF wheels (imports as `openvdb`)
    # or a distro/conda pyopenvdb build (imports as `pyopenvdb`)
"""

import argparse
import struct
import sys


# ---------------------------------------------------------------------------
# OpenVDB import guard — the bindings ship under two different module names
# depending on how they were built. We soft-fail with install instructions
# instead of a raw ImportError so the script is safe to invoke blindly.
# ---------------------------------------------------------------------------
def import_openvdb():
    for name in ("openvdb", "pyopenvdb"):
        try:
            return __import__(name)
        except ImportError:
            continue
    return None


def load_obj(path):
    """Minimal OBJ reader: returns (verts, tris).

    Only `v` and `f` records matter for voxelization; normals/UVs/materials
    are ignored. Faces with >3 vertices are fan-triangulated, and negative
    OBJ indices (relative addressing) are supported.
    """
    verts, tris = [], []
    with open(path, "r", encoding="utf-8", errors="replace") as fh:
        for line in fh:
            parts = line.split()
            if not parts:
                continue
            if parts[0] == "v" and len(parts) >= 4:
                verts.append((float(parts[1]), float(parts[2]), float(parts[3])))
            elif parts[0] == "f" and len(parts) >= 4:
                idx = []
                for tok in parts[1:]:
                    i = int(tok.split("/")[0])  # "v/vt/vn" -> v
                    idx.append(i - 1 if i > 0 else len(verts) + i)
                for k in range(1, len(idx) - 1):  # fan triangulation
                    tris.append((idx[0], idx[k], idx[k + 1]))
    if not verts or not tris:
        sys.exit(f"error: {path} contains no usable geometry (v/f records)")
    return verts, tris


def normalize_to_grid(verts, res, margin=0.04):
    """Uniformly scale + center the mesh into index space [0, res)^3.

    Uniform scale (single factor for all axes) preserves the model's aspect
    ratio; `margin` keeps a small border so the narrow band never gets
    clipped by the octree bounds.
    """
    lo = [min(v[i] for v in verts) for i in range(3)]
    hi = [max(v[i] for v in verts) for i in range(3)]
    extent = max(hi[i] - lo[i] for i in range(3)) or 1.0
    scale = res * (1.0 - 2.0 * margin) / extent
    center = [(lo[i] + hi[i]) * 0.5 for i in range(3)]
    half = res * 0.5
    return [
        tuple((v[i] - center[i]) * scale + half for i in range(3))
        for v in verts
    ]


def voxelize(vdb, verts, tris, res, half_width=3.0):
    """Mesh -> set of occupied (x, y, z) voxel coordinates via OpenVDB.

    The transform is identity (voxel size 1.0) because the vertices are
    already in index space. Active voxels with value <= 0 form the inner
    half of the narrow band: a closed one-to-two voxel shell of the surface.
    """
    # The converter lives at module level in pyopenvdb but on FloatGrid in
    # some ASWF wheel builds — accept either.
    make = getattr(vdb, "createLevelSetFromPolygons", None) \
        or getattr(vdb.FloatGrid, "createLevelSetFromPolygons", None)
    if make is None:
        sys.exit("error: this OpenVDB build lacks createLevelSetFromPolygons")
    grid = make(
        verts, triangles=tris,
        transform=vdb.createLinearTransform(voxelSize=1.0),
        halfWidth=half_width,
    )
    solid = set()
    for item in grid.iterOnValues():
        if item.value > 0.0:
            continue  # outer half of the band — outside the surface
        # iterOnValues yields voxels AND tiles; a tile covers a coordinate
        # range. Level-set narrow bands are voxel-only in practice, but we
        # expand defensively so a tile can never silently drop geometry.
        (x0, y0, z0), (x1, y1, z1) = item.min, item.max
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                for z in range(z0, z1 + 1):
                    if 0 <= x < res and 0 <= y < res and 0 <= z < res:
                        solid.add((x, y, z))
    if not solid:
        sys.exit("error: voxelization produced no solid voxels "
                 "(mesh may be degenerate, unclosed, or too small for --depth)")
    return solid


def build_octree(solid, depth):
    """Occupied-voxel set -> flat node list [(descriptor, firstChild), ...].

    Two passes:
      1. Bottom-up occupancy pyramid: levels[d] is the set of node coords at
         depth d that contain at least one solid voxel. Building coarse from
         fine means empty space costs nothing — that is the 'sparse' in SVO.
      2. Breadth-first emission from the root. BFS is what guarantees each
         node's internal children occupy a contiguous block starting at
         `firstChild`, which is the invariant the WGSL traversal's
         popcount-indexing relies on.
    """
    levels = [None] * (depth + 1)
    levels[depth] = solid
    for d in range(depth - 1, -1, -1):
        levels[d] = {(x >> 1, y >> 1, z >> 1) for (x, y, z) in levels[d + 1]}

    nodes = []
    queue = [((0, 0, 0), 0)]  # (node coord at its level, level)
    qi = 0
    while qi < len(queue):
        (x, y, z), d = queue[qi]
        qi += 1
        valid = 0
        leaf = 0
        for i in range(8):
            cc = (x * 2 + (i & 1), y * 2 + ((i >> 1) & 1), z * 2 + ((i >> 2) & 1))
            if cc in levels[d + 1]:
                valid |= 1 << i
                if d + 1 == depth:
                    leaf |= 1 << i  # finest level: children are solid voxels
        # firstChild = where this node's internal children will land. Since
        # queue order IS node order, that's simply the queue length *before*
        # we append them.
        nodes.append((valid | (leaf << 8), len(queue)))
        if d + 1 < depth:
            for i in range(8):
                if valid & (1 << i):
                    cc = (x * 2 + (i & 1), y * 2 + ((i >> 1) & 1),
                          z * 2 + ((i >> 2) & 1))
                    queue.append((cc, d + 1))
    return nodes


def write_vox(path, nodes, depth):
    with open(path, "wb") as fh:
        fh.write(b"IVE1")
        fh.write(struct.pack("<III", 1, depth, len(nodes)))
        for desc, first in nodes:
            fh.write(struct.pack("<II", desc, first))


def main():
    ap = argparse.ArgumentParser(
        description="Voxelize an OBJ into an IVE Phase-1 .vox octree via OpenVDB.")
    ap.add_argument("obj", help="input mesh (.obj, triangles/polygons)")
    ap.add_argument("out", help="output .vox path (e.g. scene.vox)")
    ap.add_argument("--depth", type=int, default=8,
                    help="octree depth; grid = 2^depth per axis (default 8 = 256^3)")
    ap.add_argument("--half-width", type=float, default=3.0,
                    help="level-set narrow band half width in voxels (default 3)")
    args = ap.parse_args()

    if not (1 <= args.depth <= 12):
        sys.exit("error: --depth must be 1..12 (the viewer's traversal stack "
                 "budgets for depth <= 14, but >12 explodes bake memory)")

    vdb = import_openvdb()
    if vdb is None:
        sys.exit(
            "error: OpenVDB Python bindings not found.\n"
            "  Install one of:\n"
            "    pip install openvdb        (ASWF wheels)\n"
            "    conda install -c conda-forge pyopenvdb\n"
            "  then re-run this script.")

    res = 1 << args.depth
    print(f"[vox_bake] loading {args.obj} …")
    verts, tris = load_obj(args.obj)
    print(f"[vox_bake] {len(verts)} verts, {len(tris)} tris "
          f"-> voxelizing at {res}^3 …")
    verts = normalize_to_grid(verts, res)
    solid = voxelize(vdb, verts, tris, res, args.half_width)
    print(f"[vox_bake] {len(solid)} surface voxels -> building octree …")
    nodes = build_octree(solid, args.depth)
    write_vox(args.out, nodes, args.depth)
    size_kib = (16 + len(nodes) * 8) / 1024
    print(f"[vox_bake] wrote {args.out}: {len(nodes)} nodes, "
          f"depth {args.depth}, {size_kib:.1f} KiB")
    print("[vox_bake] place it next to index.html as scene.vox, "
          "or drag-and-drop it onto the page.")


if __name__ == "__main__":
    main()
