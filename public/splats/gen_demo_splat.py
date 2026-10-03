# gen_demo_splat.py — synthesize a dreamballz demo splat (CPU, numpy only)
# Writes antimatter15 .splat rows: xyz f32 | xyz scale f32 (LINEAR) | rgba u8 | quat u8(128-centered)
# Clusters echo the toy2d target (red blob + blue cube) around a golden sphere — the dojo's amber.
import struct, numpy as np

rng = np.random.default_rng(0)
rows = []  # each: (x,y,z, sx,sy,sz, r,g,b,a, qi,qj,qk,ql)

def add(positions, scale, color, alpha=255, scale_jitter=0.0):
    n = len(positions)
    s = np.tile(np.asarray(scale, np.float64), (n, 1))
    if scale_jitter:
        s = s * (1.0 + rng.uniform(-scale_jitter, scale_jitter, (n, 3)))
    c = np.asarray(color, np.float64)
    if c.ndim == 1:  # single color for all points; per-point (n,3) passes through
        c = np.tile(c, (n, 1))
    q = np.tile(np.array([128, 128, 128, 128], np.float64), (n, 1))  # identity quat
    blob = np.concatenate([positions.astype(np.float64), s, c, q,
                           np.full((n, 1), alpha, np.float64)], 1)  # f64 keeps sub-1.0 scales alive
    rows.append(blob)

# ── 1. golden sphere shell (radius 1.4) — the dreamball ──
n_shell = 45000
dirs = rng.normal(size=(n_shell, 3))
dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
r = 1.4 + rng.uniform(-0.010, 0.010, (n_shell, 1))
shell = dirs * r
# amber→gold shimmer by latitude so the ball reads 3D
lat = dirs[:, 1]
base = np.stack([np.full(n_shell, 232), 200 + (lat*0.5+0.5)*45, 60 + (lat*0.5+0.5)*40], 1)
add(shell, [0.0125, 0.0125, 0.0125], base, alpha=230, scale_jitter=0.3)

# ── 2. red heart (Taubin implicit, scaled 0.55) at [-2.3, 0.55, 0.2] ──
pts = []
while len(pts) < 2600:
    p = rng.uniform([-1.4, -1.4, -1.3], [1.4, 1.4, 1.3], (8192, 3))
    x, y, z = p.T
    f = (x**2 + 2.25*y**2 + z**2 - 1)**3 - x**2*z**3 - 0.1125*y**2  # 9/80→0.1125
    pts.append(p[f <= 0])
pts = np.concatenate(pts)[:5000] * 0.62 + np.array([-2.35, 0.55, 0.2])
add(pts, [0.020, 0.020, 0.020], [225, 45, 70], alpha=240, scale_jitter=0.25)

# ── 3. blue cube (surface lattice) at [2.3, 0.55, 0] ──
pts = []
for axis in range(3):
    for face in (-1.0, 1.0):
        uv = rng.uniform(-1.15, 1.15, (1600, 2))
        xyz = np.ones((1600, 3)) * face * 1.15
        idx = [i for i in range(3) if i != axis]
        xyz[:, idx[0]], xyz[:, idx[1]] = uv[:, 0], uv[:, 1]
        pts.append(xyz)
pts = np.concatenate(pts) * 0.62 + np.array([2.35, 0.55, 0])
add(pts, [0.015, 0.015, 0.015], [55, 90, 250], alpha=240, scale_jitter=0.15)

# ── 4. dark ground disk under the ball ──
n_floor = 3000
rr = 2.6 * np.sqrt(rng.uniform(0, 1, (n_floor, 1)))
th = rng.uniform(0, 2*np.pi, (n_floor, 1))
floor = np.concatenate([rr*np.cos(th), np.full((n_floor,1), -1.9), rr*np.sin(th)], 1)
add(floor, [0.05, 0.008, 0.05], [40, 42, 48])

data = np.concatenate(rows)
n = len(data)
inter = np.empty((n, 32), np.uint8)          # interleaved rows: xyz|scale|rgba|quat
inter[:, 0:12]   = data[:, 0:3].astype('<f4').view(np.uint8).reshape(n, 12)
inter[:, 12:24]  = data[:, 3:6].astype('<f4').view(np.uint8).reshape(n, 12)
inter[:, 24:27]  = data[:, 6:9].clip(0, 255).astype(np.uint8)    # r,g,b
inter[:, 27]     = data[:, 13].clip(0, 255).astype(np.uint8)     # a (last col)
inter[:, 28:32]  = data[:, 9:13].clip(0, 255).astype(np.uint8)   # quat
out = inter.tobytes()

path = '/root/dashboard_v3/public/splats/dreamballz.splat'
open(path, 'wb').write(out)
print(f'dreamballz.splat: {n} splats, {len(out)/1024:.0f} KB -> {path}')