#!/usr/bin/env python3
"""subset-ply.py  IN.ply  OUT.ply  STRIDE

Byte-level subset of a binary_little_endian PLY: keeps every STRIDE-th vertex, rewrites the
header's vertex count. No re-encoding — the raw record bytes (x,y,z,nx,ny,nz,f_dc,f_rest,
opacity,log-scales,quat) pass through unchanged, so SH coefficients survive exactly.

Used to shrink the 773K-gaussian MipNeRF-360 garden scene to a browser-loadable size.
"""
import sys, struct

src, out, stride = sys.argv[1], sys.argv[2], int(sys.argv[3])

data = open(src, 'rb').read()
hdr_end = data.index(b'end_header\n') + len(b'end_header\n')
header = data[:hdr_end].decode('ascii')
data_start = hdr_end

# parse the vertex properties + stride
props = []
for line in header.split('\n'):
    p = line.split()
    if len(p) == 3 and p[0] == 'property' and p[1] == 'float':
        props.append(p[2])
    if line.startswith('element vertex'):
        n = int(line.split()[-1])

SIZE = 4  # all float
stride_bytes = len(props) * SIZE
body = data[data_start:]

keep = []
for i in range(0, n, stride):
    keep.append(body[i*stride_bytes:(i+1)*stride_bytes])

new_header = header.replace('element vertex %d' % n, 'element vertex %d' % len(keep))
open(out, 'wb').write(new_header.encode('ascii') + b''.join(keep))
print('wrote %s: %d vertices (kept every %dth of %d), %d properties, stride %dB'
      % (out, len(keep), stride, n, len(props), stride_bytes))
