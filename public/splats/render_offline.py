# render_offline.py — CPU software render of the .splat for pose ground-truth (stdlib numpy only)
import struct, numpy as np, zlib

W, H, FX, FY = 800, 450, 1164.0, 1164.0
NEAR, FAR = 0.2, 200.0

def load_splat(path):
    raw = open(path, 'rb').read()
    n = len(raw) // 32
    a = np.frombuffer(raw[:n*32], np.uint8).reshape(n, 32)
    pos = a[:, 0:12].copy().view('<f4').reshape(n, 3)
    scale = a[:, 12:24].copy().view('<f4').reshape(n, 3)
    rgba = a[:, 24:28].astype(np.float32)
    quat = (a[:, 28:32].astype(np.float32) - 128.0) / 128.0
    return pos, scale, rgba, quat

def quat_to_R(q):
    # q = (w,x,y,z), normalized
    w,x,y,z = q
    R = np.array([
        [1-2*(y*y+z*z), 2*(x*y-w*z),   2*(x*z+w*y)],
        [2*(x*y+w*z),   1-2*(x*x+z*z), 2*(y*z-w*x)],
        [2*(x*z-w*y),   2*(y*z+w*x),   1-2*(x*x+y*y)],
    ], np.float64)
    return (R @ np.diag(scale_of(q))) if False else R

def render(path, campos, pitch_deg, out_png):
    pos, scale, rgba, quat = load_splat(path)
    t = np.deg2rad(pitch_deg)
    # camera basis: looks along fwd; rows of R = camera axes in world (viewer convention)
    fwd = np.array([0, -np.sin(t), -np.cos(t)])
    up  = np.array([0,  np.cos(t), -np.sin(t)]) * -1  # camera +Y points up-ish
    up  = np.array([0, np.cos(t), np.sin(t)])  # +Y up when pitched down (row1)
    right = np.array([1.0, 0, 0])
    # camera Z axis = -fwd
    camz = -fwd
    proj = np.array([
        [2*FX/W, 0, 0, 0],
        [0, -2*FY/H, 0, 0],
        [0, 0, FAR/(FAR-NEAR), 1],
        [0, 0, -(FAR*NEAR)/(FAR-NEAR), 0],
    ])
    # view (world->cam): rows = axes; p_cam[i] = axis_i · (p - campos)
    Rinv = np.vstack([right, up, camz])
    V = np.eye(4); V[:3,:3] = Rinv; V[:3,3] = -Rinv @ np.asarray(campos)
    # their convention: viewMatrix = camToWorld; proj applied as projection @ view
    cam2world = np.eye(4); cam2world[:3,:3] = Rinv.T; cam2world[:3,3] = np.asarray(campos)
    VP = proj @ np.linalg.inv(cam2world)

    d = pos - np.asarray(campos)
    depth = d @ fwd
    front = depth > NEAR
    pos, scale, rgba, quat, depth = pos[front], scale[front], rgba[front], quat[front], depth[front]
    order = np.argsort(depth)[::-1]  # painter: far -> near, composite back-to-front

    img = np.zeros((H, W, 3), np.float32)
    ones = np.ones((H, W, 1), np.float32)
    # clip space
    pc = np.concatenate([pos, np.ones((len(pos),1))], 1) @ VP.T
    z = pc[:, 3]; valid = np.abs(z) > 1e-9
    ndc = np.zeros((len(pos), 2)); ndc[valid,0] = pc[valid,0]/z[valid]; ndc[valid,1] = pc[valid,1]/z[valid]
    sx = (ndc[:,0]*0.5+0.5)*W
    sy = (0.5-ndc[:,1]*0.5)*H

    for i in order:
        if not valid[i]: continue
        px, py = sx[i], sy[i]
        if px < -60 or px > W+60 or py < -60 or py > H+60: continue
        sxyz = scale[i] * 3.0  # ~3 sigma coverage
        # screen-space gaussian footprint ~ scale * fx / depth
        rx = max(1.0, sxyz[0]*FX/depth[i]); ry = max(1.0, sxyz[1]*FY/depth[i])
        x0, x1 = max(0,int(px-3*rx)), min(W,int(px+3*rx)+1)
        y0, y1 = max(0,int(py-3*ry)), min(H,int(py+3*ry)+1)
        if x1 <= x0 or y1 <= y0: continue
        xs = np.arange(x0, x1)+0.5; ys = np.arange(y0, y1)+0.5
        dx = (xs-px)[None,:]/rx; dy = (ys-py)[:,None]/ry
        g = np.exp(-0.5*(dx*dx+dy*dy))
        a = (rgba[i,3]/255.0)*g
        c = rgba[i,:3]/255.0
        a3 = a[...,None]
        img_region = img[y0:y1, x0:x1]
        img[y0:y1, x0:x1] = img_region*(1-a3) + c*a3   # back-to-front over
        ones[y0:y1, x0:x1] = ones[y0:y1,x0:x1]*(1-a3)

    img = (np.clip(img,0,1)*255).astype(np.uint8)
    # encode PNG (RGB8)
    raw = b''.join(b'\x00'+img[y].tobytes() for y in range(H))
    def chunk(tag, data):
        c = tag+data
        return struct.pack('>I',len(data))+c+struct.pack('>I', zlib.crc32(c)&0xffffffff)
    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', struct.pack('>IIBBBBB', W,H,8,2,0,0,0))
           + chunk(b'IDAT', zlib.compress(raw,6))
           + chunk(b'IEND', b''))
    open(out_png,'wb').write(png)
    print(f'{out_png}: {len(pos)} splats considered ({H}x{W})')

render('/root/dashboard_v3/public/splats/dreamballz.splat',
       campos=(0.0, 1.5, 14.0), pitch_deg=6.0,
       out_png='/root/.merlin/cache/scratch/splat_gt.png')