#!/usr/bin/env python3
"""make-heightmap.py  IN.gray.png  OUT.png  W H

Downscales the equirectangular 8-bit elevation raster (GEBCO_08, 21600x10800) to a
heightmap texture. Uses area-average (BOX) resampling so each output pixel is the
MEAN of its source block — the right behaviour for elevation, where you want the
average height of a region, not a lanczos-smoothed interpolation.

The input is the same raster the normal map was built from:
  https://eoimages.gsfc.nasa.gov/images/imagerecords/73000/73934/gebco_08_rev_elev_21600x10800.png
8-bit grayscale, 0..255 = elevation (ocean ~4, Everest ~219). Output is a grayscale
PNG the shader samples as texture2D(heightMap, uv).r → displacement.
"""
import sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = None   # the GEBCO raster is 233M px — a known local file, not an upload

src, out, W, H = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])

img = Image.open(src).convert('L')   # grayscale
img = img.resize((W, H), Image.Resampling.BOX)
img.save(out, 'PNG', optimize=True)
print('heightmap written: %s %dx%d' % (out, W, H))
