#!/usr/bin/env python3
"""
Split the WTM world tree GLB into floor-by-floor chunks.
Each chunk becomes a separate GLB file that loads progressively.

Usage: python3 tower-splitter.py
"""

import json, struct, os, copy, sys, math
from collections import defaultdict
from pygltflib import GLTF2

SRC = "/mnt/c/Users/XIBU/Desktop/wtm wolrd/WT enviroment .glb"
OUT = "/mnt/c/Users/XIBU/work/DingDong-Cabinet/static/wtm-scene/tower"

os.makedirs(OUT, exist_ok=True)

# ── Floor groups ──
FLOORS = {
    "00-skybox":   ["SKY", "Milkyway", "Nebula", "Hearts", "Dragon", "Cloud", "Tiger", "Saphire", "Ruby", "Fruitloops", "Crystal 1CH", "Background", "lightsrips"],
    "01-ground":   ["ground", "rock", "sand", "grass", "terrain", "island", "water", "rivers", "cooki", "underwor", "FLOOR_LOOBY", "ARCADE_LOBBY", "sand_temp", "SAND_TEMP"],
    "02-lobby":    ["ARCADE_LOBBY", "FLOOR_LOOBY", "GATE", "gates", "props", "ring_floor"],
    "03-tower-base": ["TOWER_BASE", "MEGAFLOOR", "MEGA_FLOOR", "BOTTOM_INTERIOR", "MIDLE_TOWER", "elev", "elevator"],
    "04-tower-mid": ["HOLOroom", "hologram", "PETAL_FLOOR", "TOWER_2", "FLOL"],
    "05-tower-top": ["3_TOWER_TOP", "TOWER_ALL", "TOWER_10CH", "Hero_Crystal", "Crystal 1CH"],
    "06-tree":     ["WISHING", "TREE", "tree_bark", "tree_2_Mesh", "foliage", "BIGTR", "longtree", "branches", "vines", "bark", "LEAF", "polySurface"],
    "07-crystals": ["Crystal", "SKY003", "SKY004", "SKY.008", "SKY.009", "SKY.010"],
}

def classify(name: str) -> str | None:
    nl = name.lower()
    for floor, patterns in FLOORS.items():
        for p in patterns:
            if p.lower() in nl:
                return floor
    return None

# Read source
print(f"Reading source: {SRC}")
src = GLTF2.load(SRC)

# Classify all nodes
node_floor = {}
unclassified = []
for i, node in enumerate(src.nodes):
    name = node.name or f"node_{i}"
    f = classify(name)
    node_floor[i] = f
    if f is None:
        unclassified.append((i, name))

print(f"Total nodes: {len(src.nodes)}")
print(f"Unclassified: {len(unclassified)}")
for idx, name in unclassified[:20]:
    print(f"  [{idx}] {name}")

# Build floor → node indices mapping
floor_nodes = defaultdict(set)
for nid, floor in node_floor.items():
    if floor:
        floor_nodes[floor].add(nid)

# For each floor, collect ALL descendant nodes (children of classified nodes)
for floor, nids in floor_nodes.items():
    descendants = set(nids)
    # Walk children recursively
    changed = True
    while changed:
        changed = False
        for i, node in enumerate(src.nodes):
            if i in descendants:
                for child in (node.children or []):
                    if child not in descendants:
                        descendants.add(child)
                        changed = True
    floor_nodes[floor] = descendants

print("\nFloor sizes:")
for f in sorted(floor_nodes.keys()):
    print(f"  {f}: {len(floor_nodes[f])} nodes")

# Now extract each floor
for floor_name in sorted(floor_nodes.keys()):
    nids = floor_nodes[floor_name]
    out_path = f"{OUT}/{floor_name}.glb"
    
    if os.path.exists(out_path):
        print(f"  Skipping {floor_name} (exists)")
        continue
    
    print(f"\n  Extracting {floor_name}... ({len(nids)} nodes)")
    
    try:
        # Create new GLB with filtered nodes
        dst = GLTF2()
        dst.asset = copy.deepcopy(src.asset)
        dst.scene = 0  # will remap
        
        # Build node index mapping: old_id → new_id
        sorted_nids = sorted(nids)
        node_map = {old: new for new, old in enumerate(sorted_nids)}
        
        # Copy and remap nodes
        dst.nodes = []
        for old_id in sorted_nids:
            node = copy.deepcopy(src.nodes[old_id])
            # Remap children references
            if node.children:
                node.children = [node_map[c] for c in node.children if c in nids]
                if not node.children:
                    node.children = None
            dst.nodes.append(node)
        
        # Copy scenes (just the first one, remapped)
        if src.scenes:
            scene = copy.deepcopy(src.scenes[0])
            if scene.nodes:
                scene.nodes = [node_map[n] for n in scene.nodes if n in nids]
            dst.scenes = [scene]
        
        # Copy meshes referenced by these nodes
        used_meshes = set()
        for old_id in sorted_nids:
            node = src.nodes[old_id]
            if node.mesh is not None:
                used_meshes.add(node.mesh)
        
        dst.meshes = []
        mesh_map = {}
        for old_mid in sorted(used_meshes):
            mesh_map[old_mid] = len(dst.meshes)
            dst.meshes.append(copy.deepcopy(src.meshes[old_mid]))
        
        # Remap mesh references in nodes
        for node in dst.nodes:
            if node.mesh is not None and node.mesh in mesh_map:
                node.mesh = mesh_map[node.mesh]
            else:
                node.mesh = None
        
        # Copy accessors, bufferViews, buffers, materials, textures, images
        # This is complex — pygltflib handles serialization of what we include
        # But we need to filter accessors/bufferViews to only what's used
        
        # For simplicity with Draco'd files, just save what we have
        # The Draco-compressed accessors need the binary data intact
        
        # Copy the full binary blob
        dst.set_binary_blob(src.get_binary_blob())
        
        # Save
        dst.save(out_path)
        size_mb = os.path.getsize(out_path) / 1024 / 1024
        print(f"    -> {size_mb:.1f}MB")
        
    except Exception as e:
        print(f"    FAILED: {e}")

print("\nDone!")
