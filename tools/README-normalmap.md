# Earth normal map

`/api/forge/field/earth-normal.png` — real surface orientation for the dreamfield globe,
so mountains shade from OUR sun and their shadows swing as the terminator crosses them.
This is not the same thing as `relief.jpg`, which is pre-shaded imagery with a fixed
baked light direction.

## Regenerating

    U=https://eoimages.gsfc.nasa.gov/images/imagerecords/73000/73934/gebco_08_rev_elev_21600x10800.png
    curl -C - --retry 3 -o /tmp/dem.png "$U"          # 18414843 bytes - CHECK THIS
    ffmpeg -i /tmp/dem.png -vf scale=2048:1024 -f rawvideo -pix_fmt gray /tmp/dem.gray -y
    python3 tools/make-normalmap.py /tmp/dem.gray 2048 1024 8.0 > /tmp/nrm.rgb
    ffmpeg -f rawvideo -pix_fmt rgb24 -s 2048x1024 -i /tmp/nrm.rgb -frames:v 1 \
      server/field-earth-normal.png -y

Verify the byte count of the DEM before decoding. A truncated download decodes as
"chunk too big" and silently yields a 0-byte raster; that happened on the first attempt.

## Why this source

GIBS `GMTED2010` and `ASTER_GDEM_*` return XML errors on both the WMS and snapshot
endpoints. Every GEBCO WMS layer is a rendered product, not a DEM — `GEBCO_LATEST` is
only 10% grayscale, and the 100%-grayscale `GEBCO_LATEST_TID` encodes source-type IDs
rather than height. AWS `elevation-tiles-prod` terrarium tiles are genuine elevation but
Web Mercator, so they would need reprojection plus 64+ stitched tiles. The NASA Visible
Earth GEBCO_08 raster is already equirectangular, so it drops straight in.

## Verified before use

Sampled against known ground rather than trusting the "elev" in the filename:

    Everest/Himalaya 219    Mariana Trench 4
    Tibet            207    mid Pacific    4
    Andes             84    S Atlantic     4
    Amazon basin       0    Netherlands    2

High ground exceeds ocean by 166, so it is elevation. Note every ocean pixel is the
same value — there is no bathymetry, and consequently each coastline is a hard step.
The shader masks the normal perturbation to land via `waterMask` for exactly that
reason; unmasked, every shore on Earth wears a cliff-shaped ridge.

Output check: ocean reads (127,127,255) — dead flat. Himalaya (168,163,242),
Andes (206,148,224), Alps (139,37,217). Antimeridian seam average |diff| 3.12 across
channels, so the longitude wrap in the generator is working.

## No numpy, no PIL, no pip on this box

Hence plain-Python central differences. 2048x1024 takes about 5 seconds.
