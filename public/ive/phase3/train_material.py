#!/usr/bin/env python3
"""train_material.py — bake the Phase-3 neural-material MLP (4 layers x 16 neurons -> 869 f32).

Trains the tiny shared-weight network to reproduce a synthetic, view-dependent BRDF family so each
latent code becomes a *real* material genre (brick stays matte-warm at grazing angles, roof metal
glints, wood sheens along one axis). Exports `material_mlp.bin` — 869 little-endian float32 in the
EXACT layout check_hybrid.node.js verifies and index.html loads (it falls back to seeded weights if
this file is absent, so training is an upgrade, never a dependency).

Requires numpy only (import-guarded). Run:  python3 train_material.py  [--steps 4000] [--out material_mlp.bin]
"""
import argparse, struct, sys

try:
    import numpy as np
except ImportError:
    sys.exit("numpy required: pip install numpy   (the demo runs WITHOUT this file — seeded weights)")

SIZES = [(16, 14), (16, 16), (16, 16), (5, 16)]
MLP_LEN = sum(o * i + o for o, i in SIZES)   # 869

# the four latent genres from index.html (family 1..4) — training binds MEANING to these codes
LATENTS = np.array([
    [0.9, -0.3, 0.2, 0.7, -0.5, 0.1, 0.8, -0.2],    # brick
    [-0.4, 0.6, -0.7, 0.1, 0.3, -0.8, 0.2, 0.5],    # ground
    [0.2, 0.9, 0.4, -0.6, 0.7, 0.3, -0.1, 0.8],     # wood
    [-0.8, -0.2, 0.6, 0.3, -0.4, 0.7, 0.5, -0.9],   # roof metal
], dtype=np.float64)
BASE = np.array([[0.62, 0.32, 0.22], [0.30, 0.42, 0.22], [0.45, 0.30, 0.16], [0.55, 0.58, 0.62]])
ROUGH = np.array([0.85, 0.95, 0.7, 0.25]);  METAL = np.array([0.02, 0.0, 0.05, 0.9])


def target(fam, view, light):
    """Synthetic view-dependent ground truth: fresnel-brightened albedo + genre rough/metal."""
    ndotv = np.clip(view[:, 1], 0.02, 1.0)                       # grazing ≈ small y
    fres = (1 - ndotv)[:, None] ** 3
    alb = BASE[fam] * (1 + fres * (0.15 + METAL[fam][:, None]))  # metals brighten hard at grazing
    alb = np.clip(alb, 0, 1)
    return np.concatenate([alb, ROUGH[fam][:, None], METAL[fam][:, None]], axis=1)


def init(rng):
    ws = []
    for o, i in SIZES:
        ws.append((rng.normal(0, np.sqrt(2 / i), (o, i)), np.zeros(o)))
    return ws


def forward(ws, x):
    acts = [x]
    for k, (W, b) in enumerate(ws):
        z = acts[-1] @ W.T + b
        acts.append(np.maximum(0, z) if k < len(ws) - 1 else 1 / (1 + np.exp(-z)))
    return acts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", type=int, default=4000)
    ap.add_argument("--lr", type=float, default=0.02)
    ap.add_argument("--out", default="material_mlp.bin")
    a = ap.parse_args()
    rng = np.random.default_rng(7)
    ws = init(rng)
    for step in range(a.steps):
        fam = rng.integers(0, 4, 256)
        view = rng.normal(size=(256, 3)); view /= np.linalg.norm(view, axis=1, keepdims=True)
        light = rng.normal(size=(256, 3)); light /= np.linalg.norm(light, axis=1, keepdims=True)
        x = np.concatenate([LATENTS[fam], view, light], axis=1)
        y = target(fam, view, light)
        acts = forward(ws, x)
        # backprop (MSE)
        delta = (acts[-1] - y) * acts[-1] * (1 - acts[-1])
        grads = []
        for k in range(len(ws) - 1, -1, -1):
            gW = delta.T @ acts[k] / len(x); gb = delta.mean(0)
            grads.append((gW, gb))
            if k: delta = (delta @ ws[k][0]) * (acts[k] > 0)
        for k, (gW, gb) in enumerate(reversed(grads)):
            ws[k] = (ws[k][0] - a.lr * gW, ws[k][1] - a.lr * gb)
        if step % 500 == 0:
            loss = float(((acts[-1] - y) ** 2).mean())
            print(f"step {step:5d}  loss {loss:.5f}")
    flat = []
    for W, b in ws: flat += list(W.flatten()) + list(b)
    assert len(flat) == MLP_LEN, len(flat)
    with open(a.out, "wb") as f: f.write(struct.pack("<%df" % MLP_LEN, *flat))
    print(f"baked {MLP_LEN} weights -> {a.out}")


if __name__ == "__main__":
    main()
