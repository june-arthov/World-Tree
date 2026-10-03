# gen_tetra_splat.py — TETRAHEXEL demo: 4D gaussians (x,y,z,tau) in antimatter15 rows
# tauPhase -> quat[k] lane, tauAmp -> quat[l] lane (viewer reads them as 4D channels)
import struct, numpy as np

rng = np.random.default_rng(7)
rows = []

def add(positions, scale, color, alpha=255, phase=0.0, amp=0.35):
    n = len(positions)
    s = np.tile(np.asarray(scale, np.float64), (n, 1))
    c = np.asarray(color, np.float64)
    if c.ndim == 1: c = np.tile(c, (n, 1))
    ph = rng.uniform(0, 1, (n, 1)) + phase          # per-splat tau phase
    am = np.full((n, 1), amp, np.float64) * rng.uniform(0.5, 1.0, (n, 1))
    blob = np.concatenate([positions.astype(np.float64), s,
                           c, np.full((n,1), alpha, np.float64),
                           ph, am], 1)               # cols: xyz(3) s(3) rgb(3) a(1) ph(1) am(1)
    rows.append(blob)

# ── the DREAMBALL: golden sphere, breathing tau (the heartbeat) ──
n_shell = 45000
dirs = rng.normal(size=(n_shell, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
shell = dirs * (1.4 + rng.uniform(-0.010, 0.010, (n_shell, 1)))
lat = dirs[:, 1]
base = np.stack([np.full(n_shell, 232), 200 + (lat*0.5+0.5)*45, 60 + (lat*0.5+0.5)*40], 1)
add(shell, [0.0125]*3, base, alpha=230, phase=0.0, amp=0.55)     # slow global breath

# ── AETHER currents: emissive ribbons circling the ball ──
n_rib = 6000
t = rng.uniform(0, 2*np.pi, (n_rib, 1))
for k, (rr, tilt, col) in enumerate([(1.8, 0.35, (255,200,80)), (2.05, -0.6, (160,255,220)), (1.65, 1.1, (255,140,190))]):
    m = n_rib // 3
    tt = t[:m] + k * 2.1
    x = (rr * np.cos(tt)).ravel(); z = (rr * np.sin(tt)).ravel()
    y = (0.35 * np.sin(3*tt + k) * tilt).ravel() + 0.1*k
    add(np.stack([x, y, z], 1), [0.010]*3, col, alpha=200, phase=0.25+0.2*k, amp=0.9)  # fast flicker

# ── UMBRA shell: the receptive dark membrane (r 2.35, sparse, big & soft) ──
n_umb = 3000
dirs2 = rng.normal(size=(n_umb, 3)); dirs2 /= np.linalg.norm(dirs2, axis=1, keepdims=True)
umb = dirs2 * 2.35
add(umb, [0.05]*3, [12, 14, 22], alpha=40, phase=0.5, amp=0.2)

# ── NEXUS nodes: 6 portal anchors on the umbra + connecting spine sparks ──
nexus_pts = []
for i in range(6):
    a = i * np.pi/3
    nexus_pts.append([2.35*np.cos(a)*0.9, 2.35*np.sin(a)*0.9, 0.5*np.sin(a*2)])
nexus_pts = np.array(nexus_pts)
add(nexus_pts, [0.06]*3, [120,240,255], alpha=255, phase=0.75, amp=0.15)   # steady beacons
# spine: lerp between consecutive nexus anchors
spine = []
for i in range(6):
    a, b = nexus_pts[i], nexus_pts[(i+1) % 6]
    for tt2 in np.linspace(0.1, 0.9, 90):
        p = a + (b-a)*tt2 + rng.normal(0, 0.03, 3)
        spine.append(p)
add(np.array(spine), [0.008]*3, [80,200,255], alpha=170, phase=0.8, amp=0.8)  # travelling sparks

# ── the red heart + blue cube (tau-quiet keepers of the toy lineage) ──
pts = []
while len(pts) < 5000:
    p = rng.uniform([-1.4,-1.4,-1.3],[1.4,1.4,1.3], (8192,3))
    x,y,z = p.T
    f = (x**2 + 2.25*y**2 + z**2 - 1)**3 - x**2*z**3 - 0.1125*y**2
    pts.append(p[f <= 0])
pts = np.concatenate(pts)[:5000] * 0.62 + np.array([-2.35, 0.55, 0.2])
add(pts, [0.020]*3, [225,45,70], alpha=240, phase=0.45, amp=0.3)
cube = []
for axis in range(3):
    for face in (-1.0, 1.0):
        uv = rng.uniform(-1.15, 1.15, (1600, 2))
        xyz = np.ones((1600, 3)) * face * 1.15
        idx = [i for i in range(3) if i != axis]
        xyz[:, idx[0]], xyz[:, idx[1]] = uv[:, 0], uv[:, 1]
        cube.append(xyz)
cube = np.concatenate(cube) * 0.62 + np.array([2.35, 0.55, 0])
add(cube, [0.015]*3, [55,90,250], alpha=240, phase=0.6, amp=0.3)

# ── ground ──
n_floor = 3000
rr = 2.6 * np.sqrt(rng.uniform(0, 1, (n_floor, 1))); th = rng.uniform(0, 2*np.pi, (n_floor, 1))
add(np.concatenate([rr*np.cos(th), np.full((n_floor,1), -1.9), rr*np.sin(th)], 1),
    [0.05, 0.008, 0.05], [40,42,48], alpha=200, phase=0.9, amp=0.1)

data = np.concatenate(rows)
n = len(data)
inter = np.empty((n, 32), np.uint8)
inter[:, 0:12]  = data[:, 0:3].astype('<f4').view(np.uint8).reshape(n, 12)
inter[:, 12:24] = data[:, 3:6].astype('<f4').view(np.uint8).reshape(n, 12)
inter[:, 24:27] = data[:, 6:9].clip(0, 255).astype(np.uint8)
inter[:, 27]    = data[:, 9].clip(0, 255).astype(np.uint8)      # alpha
inter[:, 28:30] = np.full((n, 2), 128, np.uint8)                # quat i,j = identity
inter[:, 30]    = data[:, 10].clip(0, 255).astype(np.uint8)     # tau phase -> k lane
inter[:, 31]    = data[:, 11].clip(0, 255).astype(np.uint8)     # tau amp   -> l lane
out = inter.tobytes()
open('/root/dashboard_v3/public/splats/dreamballz.splat', 'wb').write(out)
print(f'tetrahexel demo: {n} splats, {len(out)//1024} KB')