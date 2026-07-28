#!/usr/bin/env python3
"""
make-normalmap.py  IN.gray  W H [STRENGTH]  >  OUT.rgb

Turns an equirectangular 8-bit elevation raster into a tangent-space normal map.

Written because there is no numpy or PIL on this box (and no pip), so this is
deliberately plain-Python: two central differences per pixel, no dependencies.

Two things that matter for an equirect DEM on a sphere:

  * Longitude wraps. x-1 at x=0 must sample the far edge, or a seam appears down
    the antimeridian.
  * East-west pixel spacing shrinks with cos(latitude). Without that correction
    the east gradient is under-stated at the equator and explodes at the poles.
    cos is clamped at 0.15 (about 81 degrees) so Antarctica and the Arctic do not
    turn into noise.

Output is (n*0.5+0.5) per channel in OpenGL convention: +R east, +G north, +B out.
"""
import sys
import math

src_path, W, H = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
STRENGTH = float(sys.argv[4]) if len(sys.argv) > 4 else 12.0

src = open(src_path, 'rb').read()
assert len(src) >= W * H, "raster is %d bytes, expected at least %d" % (len(src), W * H)

out = bytearray(W * H * 3)
inv255 = 1.0 / 255.0

for y in range(H):
    lat = 90.0 - (y + 0.5) / H * 180.0
    coslat = math.cos(math.radians(lat))
    if coslat < 0.15:
        coslat = 0.15
    kx = STRENGTH / coslat
    row = y * W
    rowu = (y - 1 if y > 0 else 0) * W
    rowd = (y + 1 if y < H - 1 else H - 1) * W
    base = row * 3
    for x in range(W):
        xl = x - 1
        if xl < 0:
            xl = W - 1
        xr = x + 1
        if xr >= W:
            xr = 0
        dzdx = (src[row + xr] - src[row + xl]) * inv255 * kx
        # image y grows southward, so negate to get a north-up gradient
        dzdy = (src[rowu + x] - src[rowd + x]) * inv255 * STRENGTH
        nx = -dzdx
        ny = -dzdy
        L = math.sqrt(nx * nx + ny * ny + 1.0)
        i = base + x * 3
        out[i] = int((nx / L) * 127.5 + 127.5)
        out[i + 1] = int((ny / L) * 127.5 + 127.5)
        out[i + 2] = int((1.0 / L) * 127.5 + 127.5)

sys.stdout.buffer.write(bytes(out))
