// ═══ field.js — 🌍 THE DREAMFIELD, E0: the Globe Rises (2026-07-19) ═══════════════════════
// The mother scene's first organs:
//   GET  /api/forge/field/earth.jpg — NASA GIBS Blue Marble equirect, proxied + disk-cached
//   POST /api/forge/field/ping      — a soul touches the field: IP → coarse city geo (BLURRED
//                                     to ~11km, proofs-not-tracks law) → blue pillar pin
//   GET  /api/forge/field/pins      — recent presence pillars (last 500)
// Launch gate doctrine: dreamballs enter the field 108 miles above the North Pole.
//
// ═══ WORLDSCALE (canonical, see rnd/WORLDSCALE.md) ═══
//   FORGE / WORLDS / LAB : 1 unit = 1 metre       (glTF convention; avatars ~1.7 units tall)
//   DREAMFIELD           : 1 unit = 63.71 km      (Earth R=100 units ↔ 6371 km)
//   Bridge: FIELD_UNITS_PER_METER = 100/6371000 ≈ 1.5696e-5
//   A dreamball carries its REAL size as `sizeM` (bounding diameter in metres) from export →
//   launch → field. The field renders TRUE scale when visible and clamps to a minimum apparent
//   size for legibility — the data stays honest, only the view is clamped.
const fs = require('fs');
const path = require('path');
let express; try { express = require('express'); } catch (_) { express = null; }

const PINS = path.join(__dirname, '..', 'field-pins.json');
const TEX = path.join(__dirname, '..', 'field-earth-4k.jpg');       // 4096×2048 Blue Marble (was 2048 — the low-res skin was the globe's main quality ceiling)
const TEXN = path.join(__dirname, '..', 'field-earth-night.jpg');   // VIIRS night lights for the dark-side emissive
const cleanSizeM = (v) => (typeof v === 'number' && isFinite(v) && v > 0) ? Math.max(0.01, Math.min(100000, v)) : null;
const geoCache = {};   // ip -> {lat,lon,city,country,ts}

function loadPins() { try { return JSON.parse(fs.readFileSync(PINS, 'utf8')); } catch (_) { return []; } }
function savePins(p) { try { fs.writeFileSync(PINS, JSON.stringify(p.slice(-500))); } catch (_) {} }

module.exports = function (app) {
  // the Earth's skin — fetched once from NASA GIBS, then served from our own soil
  app.get('/api/forge/field/earth.jpg', async (req, res) => {
    try {
      if (!fs.existsSync(TEX) || fs.statSync(TEX).size < 50000) {
        const url = 'https://wvs.earthdata.nasa.gov/api/v1/snapshot?REQUEST=GetSnapshot&LAYERS=BlueMarble_NextGeneration&CRS=EPSG:4326&FORMAT=image/jpeg&WIDTH=4096&HEIGHT=2048&BBOX=-90,-180,90,180';
        const r = await fetch(url);
        if (!r.ok) throw new Error('gibs ' + r.status);
        const buf = Buffer.from(await r.arrayBuffer());
        fs.writeFileSync(TEX, buf);
      }
      res.type('image/jpeg').send(fs.readFileSync(TEX));
    } catch (e) { res.status(502).json({ error: 'earth skin unreachable: ' + String(e.message).slice(0, 80) }); }
  });

  // 🌌 THE REAL SKY — NASA SVS "Deep Star Maps 2020" (1.7B Gaia DR2 stars + Hipparcos/Tycho,
  // J2000 equatorial equirect, true-HDR EXR) tone-mapped once to a web JPEG and cached forever
  // (static archive — never re-fetch on a timer). Credit (required by Gaia DR2 terms, shown
  // client-side): NASA/GSFC SVS · Gaia DR2: ESA/Gaia/DPAC.
  const STARSKY = path.join(__dirname, '..', 'field-starsky.jpg');
  let _skyBuilding = false;
  app.get('/api/forge/field/starsky.jpg', async (req, res) => {
    try {
      if (!fs.existsSync(STARSKY) || fs.statSync(STARSKY).size < 100000) {
        if (_skyBuilding) return res.status(503).json({ error: 'star map is being fetched — retry shortly' });
        _skyBuilding = true;
        try {
          const url = 'https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/starmap_2020_4k.exr';
          const r = await fetch(url);
          if (!r.ok) throw new Error('svs ' + r.status);
          const exr = STARSKY + '.exr.tmp';
          fs.writeFileSync(exr, Buffer.from(await r.arrayBuffer()));
          // linear half-float EXR → sRGB JPEG (the EXR decoder applies the transfer curve)
          await new Promise((resolve, reject) => {
            require('child_process').execFile('ffmpeg', ['-y', '-loglevel', 'error', '-apply_trc', 'iec61966_2_1',
              '-i', exr, '-frames:v', '1', '-q:v', '3', STARSKY],
              { timeout: 120000 }, (err) => err ? reject(err) : resolve());
          });
          try { fs.unlinkSync(exr); } catch (_) {}
        } finally { _skyBuilding = false; }
      }
      res.set('Cache-Control', 'public, max-age=604800');
      res.type('image/jpeg').send(fs.readFileSync(STARSKY));
    } catch (e) { res.status(502).json({ error: 'star sky unreachable: ' + String(e.message).slice(0, 80) }); }
  });

  // ✧ CONSTELLATION FIGURES — NASA SVS IAU constellation line-figures (grayscale on black), the same
  // J2000 equatorial frame as the star dome, tone-mapped to a web JPEG once + cached. White lines on
  // black → drawn ADDITIVE, only the figures show. Credit: IAU / Alan MacRobert (Sky & Telescope).
  const CONST = path.join(__dirname, '..', 'field-constellations.jpg');
  let _conBuilding = false;
  app.get('/api/forge/field/constellations.jpg', async (req, res) => {
    try {
      if (!fs.existsSync(CONST) || fs.statSync(CONST).size < 20000) {
        if (_conBuilding) return res.status(503).json({ error: 'building — retry shortly' });
        _conBuilding = true;
        try {
          const r = await fetch('https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/constellation_figures_8k.tif');
          if (!r.ok) throw new Error('svs ' + r.status);
          const tif = CONST + '.tif.tmp';
          fs.writeFileSync(tif, Buffer.from(await r.arrayBuffer()));
          await new Promise((resolve, reject) => {
            require('child_process').execFile('ffmpeg', ['-y', '-loglevel', 'error', '-i', tif, '-vf', 'scale=4096:2048', '-q:v', '4', CONST],
              { timeout: 60000 }, (err) => err ? reject(err) : resolve());
          });
          try { fs.unlinkSync(tif); } catch (_) {}
        } finally { _conBuilding = false; }
      }
      res.set('Cache-Control', 'public, max-age=604800');
      res.type('image/jpeg').send(fs.readFileSync(CONST));
    } catch (e) { res.status(502).json({ error: 'constellations unreachable: ' + String(e.message).slice(0, 80) }); }
  });

  // the Earth's night face — VIIRS city lights, for the dark-side emissive (day/night terminator)
  app.get('/api/forge/field/earth-night.jpg', async (req, res) => {
    try {
      // VIIRS_Black_Marble returns a UNIFORMLY BLACK frame from this endpoint — measured
      // 2026-07-28: mean 4.9, max 5 of 255, zero bright pixels, always exactly 49,436
      // bytes. The dark-side emissive was fully wired in field-dreams.js (nightMap,
      // uNightIntensity 7) but fed that blank frame, so Earth's night side rendered
      // dead black with no cities at all. VIIRS_CityLights_2012 is the real composite:
      // 463 KB, mean 12.3, max 153, ~2% bright pixels - the sparse-lights signature.
      // The floor is 100000 because the blank frame cleared the old 20000 guard, so it
      // was cached on 2026-07-21 and never refreshed itself.
      if (!fs.existsSync(TEXN) || fs.statSync(TEXN).size < 100000) {
        const url = 'https://wvs.earthdata.nasa.gov/api/v1/snapshot?REQUEST=GetSnapshot&LAYERS=VIIRS_CityLights_2012&CRS=EPSG:4326&FORMAT=image/jpeg&WIDTH=4096&HEIGHT=2048&BBOX=-90,-180,90,180';
        const r = await fetch(url);
        if (!r.ok) throw new Error('gibs ' + r.status);
        const buf = Buffer.from(await r.arrayBuffer());
        fs.writeFileSync(TEXN, buf);
      }
      res.type('image/jpeg').send(fs.readFileSync(TEXN));
    } catch (e) { res.status(502).json({ error: 'night skin unreachable: ' + String(e.message).slice(0, 80) }); }
  });

  // ── 🌊 LAND/WATER MASK — OSM_Land_Water_Map via GIBS WMS ────────────────────
  // The dreamfield shader used to guess water from the albedo's colour
  // (step(0.05, day.b - day.r) etc). That misfires both ways: dark forest and
  // shadowed terrain read as water and pick up a false sun glint, while shallow
  // turquoise shelf seas fail the test and go matte.
  // Verified 2026-07-28 by sampling known points: this layer is cleanly bimodal,
  // 128/255 = water, 75/255 = land (3/3 ocean points and 4/4 land points correct).
  // Served as PNG on purpose - JPEG would blur the binary coastline.
  // Note this uses the WMS endpoint, not wvs.earthdata's snapshot API: snapshot was
  // returning 503 under repeated calls and has no entry for this layer.
  const TEXLW = path.join(__dirname, '..', 'field-landwater.png');
  app.get('/api/forge/field/landwater.png', async (req, res) => {
    try {
      if (!fs.existsSync(TEXLW) || fs.statSync(TEXLW).size < 40000) {
        const url = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi'
          + '?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=OSM_Land_Water_Map'
          + '&CRS=CRS:84&BBOX=-180,-90,180,90&WIDTH=2048&HEIGHT=1024&FORMAT=image/png';
        const r = await fetch(url);
        if (!r.ok) throw new Error('gibs ' + r.status);
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length < 40000) throw new Error('mask too small (' + buf.length + 'B) - refusing to cache');
        fs.writeFileSync(TEXLW, buf);
      }
      res.type('image/png').send(fs.readFileSync(TEXLW));
    } catch (e) { res.status(502).json({ error: 'land/water mask unreachable: ' + String(e.message).slice(0, 80) }); }
  });

  // ── ⛰ SHADED RELIEF — BlueMarble_ShadedRelief via GIBS WMS ─────────────────
  // Used as a subtle detail multiply on the LAND albedo, not as a normal map.
  // Being honest about the limit: this is pre-shaded imagery, not elevation, so its
  // light direction is baked in and cannot track our sun. GIBS' actual elevation
  // layers (GMTED2010, ASTER_GDEM_*) return XML errors on both the WMS and snapshot
  // endpoints, and there is no heightmap on disk, so a true normal map is not
  // reachable today. A gentle albedo modulation still reads as terrain at globe
  // scale without pretending to be lighting.
  const TEXRL = path.join(__dirname, '..', 'field-relief.jpg');
  app.get('/api/forge/field/relief.jpg', async (req, res) => {
    try {
      if (!fs.existsSync(TEXRL) || fs.statSync(TEXRL).size < 80000) {
        const url = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi'
          + '?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=BlueMarble_ShadedRelief'
          + '&CRS=CRS:84&BBOX=-180,-90,180,90&WIDTH=2048&HEIGHT=1024&FORMAT=image/jpeg';
        const r = await fetch(url);
        if (!r.ok) throw new Error('gibs ' + r.status);
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length < 80000) throw new Error('relief too small (' + buf.length + 'B) - refusing to cache');
        fs.writeFileSync(TEXRL, buf);
      }
      res.type('image/jpeg').send(fs.readFileSync(TEXRL));
    } catch (e) { res.status(502).json({ error: 'relief unreachable: ' + String(e.message).slice(0, 80) }); }
  });

  // ── ⛰ TRUE NORMAL MAP — derived from real elevation ────────────────────────
  // Unlike the shaded-relief detail (relief.jpg), this one carries actual surface
  // orientation, so mountains shade from OUR sun and their shadows swing as the
  // terminator crosses them.
  //
  // Built from NASA Visible Earth's GEBCO_08 revised elevation raster
  // (gebco_08_rev_elev_21600x10800.png, 18.4 MB, already equirectangular so no
  // reprojection is needed). Verified as genuine elevation before use by sampling
  // known ground: Everest 219, Tibet 207, ocean a flat 4 - high ground exceeds
  // ocean by 166.
  //
  // Why not the obvious sources: GIBS' GMTED2010 and ASTER_GDEM_* return XML
  // errors on both the WMS and snapshot endpoints, and every GEBCO WMS layer is a
  // rendered product rather than a DEM (GEBCO_LATEST is only 10% grayscale; the
  // 100%-grayscale GEBCO_LATEST_TID encodes source-type IDs, not height). AWS
  // terrarium tiles are real elevation but Web Mercator, needing reprojection and
  // 64+ stitched tiles.
  //
  // This asset is DERIVED, not fetched, so there is no auto-download here - a
  // silent re-fetch could not reproduce it anyway. Regenerate with
  // tools/make-normalmap.py (see tools/backup/../README or the header there).
  //
  // Note the DEM clamps all ocean to a single value, so coastlines are a hard step.
  // The shader therefore masks this map to land via waterMask, or every shoreline
  // on Earth would wear a cliff-shaped ridge.
  const TEXNM = path.join(__dirname, '..', 'field-earth-normal.png');
  app.get('/api/forge/field/earth-normal.png', (req, res) => {
    try {
      if (!fs.existsSync(TEXNM) || fs.statSync(TEXNM).size < 200000) {
        return res.status(404).json({ error: 'normal map not built - run tools/make-normalmap.py' });
      }
      res.set('Cache-Control', 'public, max-age=604800');
      res.type('image/png').send(fs.readFileSync(TEXNM));
    } catch (e) { res.status(500).json({ error: 'normal map unreadable: ' + String(e.message).slice(0, 80) }); }
  });

  // ── ⛰ HEIGHTMAP — the GEBCO_08 elevation raster, downscaled for vertex displacement ──
  // The same GEBCO_08 source the normal map was built from (gebco_08_rev_elev_21600x10800.png),
  // downscaled to 4096x2048 grayscale via tools/make-heightmap.py. Feeds the shader's heightMap
  // uniform → real 3D terrain (vertex displacement), not just shaded relief. Verified real
  // elevation: Everest 239, Tibet 208, ocean 0, Bali 10.
  const TEXHM = path.join(__dirname, '..', 'field-height.png');
  app.get('/api/forge/field/height.png', (req, res) => {
    try {
      if (!fs.existsSync(TEXHM) || fs.statSync(TEXHM).size < 100000) {
        return res.status(404).json({ error: 'heightmap not built - run tools/make-heightmap.py' });
      }
      res.set('Cache-Control', 'public, max-age=604800');
      res.type('image/png').send(fs.readFileSync(TEXHM));
    } catch (e) { res.status(500).json({ error: 'heightmap unreadable: ' + String(e.message).slice(0, 80) }); }
  });

  // the CLOUDLESS base skin — NASA Blue Marble Next Generation (topo+bathy, July composite).
  // The GIBS daily snapshot bakes that day's clouds into the surface (double-clouding against the
  // live cloud veil) and its ocean is a dark navy that ACES crushes to black; BMNG is the classic
  // vivid cloud-free earth. Percy's photo audit (2026-07-21) drove this swap.
  const TEXBM = path.join(__dirname, '..', 'field-earth-bm.jpg');
  app.get('/api/forge/field/earth-bm.jpg', async (req, res) => {
    try {
      if (!fs.existsSync(TEXBM) || fs.statSync(TEXBM).size < 100000) {
        const r = await fetch('https://eoimages.gsfc.nasa.gov/images/imagerecords/73000/73751/world.topo.bathy.200407.3x5400x2700.jpg');
        if (!r.ok) throw new Error('visible-earth ' + r.status);
        fs.writeFileSync(TEXBM, Buffer.from(await r.arrayBuffer()));
      }
      res.type('image/jpeg').send(fs.readFileSync(TEXBM));
    } catch (e) { res.status(502).json({ error: 'blue marble unreachable: ' + String(e.message).slice(0, 80) }); }
  });

  // the cloud veil — NASA Blue Marble combined cloud fraction (grayscale → client alphaMap).
  // Living-Earth layer (bd 3jd): a translucent cloud sphere drifting over the day skin.
  const TEXC = path.join(__dirname, '..', 'field-clouds.jpg');
  app.get('/api/forge/field/clouds.jpg', async (req, res) => {
    try {
      if (!fs.existsSync(TEXC) || fs.statSync(TEXC).size < 20000) {
        const r = await fetch('https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/cloud_combined_2048.jpg');
        if (!r.ok) throw new Error('visible-earth ' + r.status);
        fs.writeFileSync(TEXC, Buffer.from(await r.arrayBuffer()));
      }
      res.type('image/jpeg').send(fs.readFileSync(TEXC));
    } catch (e) { res.status(502).json({ error: 'cloud skin unreachable: ' + String(e.message).slice(0, 80) }); }
  });

  // a soul touches the field
  app.post('/api/forge/field/ping', express ? express.json({ limit: '4kb' }) : (rq, rs, nx) => nx(), async (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();
    if (!ip) return res.status(400).json({ error: 'no address' });
    try {
      let g = geoCache[ip];
      if (!g || Date.now() - g.ts > 6 * 3600e3) {
        const r = await fetch('http://ip-api.com/json/' + encodeURIComponent(ip) + '?fields=status,lat,lon,city,country');
        const j = await r.json();
        if (j.status !== 'success') return res.json({ success: false, reason: 'unlocatable' });
        // BLUR to ~11 km — presence proof, never a track
        g = { lat: Math.round(j.lat * 10) / 10, lon: Math.round(j.lon * 10) / 10,
              city: String(j.city || '').slice(0, 40), country: String(j.country || '').slice(0, 40), ts: Date.now() };
        geoCache[ip] = g;
      }
      const name = String((req.body && req.body.name) || 'wanderer').slice(0, 24);
      const pins = loadPins().filter((p) => !(p.lat === g.lat && p.lon === g.lon && p.name === name));
      pins.push({ lat: g.lat, lon: g.lon, city: g.city, country: g.country, name, ts: Date.now() });
      savePins(pins);
      res.json({ success: true, lat: g.lat, lon: g.lon, city: g.city });
    } catch (e) { res.status(502).json({ error: 'geo failed' }); }
  });

  app.get('/api/forge/field/pins', (req, res) => {
    const cutoff = Date.now() - 7 * 24 * 3600e3;   // pillars burn for seven days
    res.json({ pins: loadPins().filter((p) => p.ts > cutoff) });
  });

  // ⚡ SPACE WEATHER — NOAA SWPC planetary K-index (the real geomagnetic activity level, 0–9).
  // Drives the live aurora oval: higher Kp → the oval expands equatorward + brightens. Cached 15 min
  // (SWPC updates every ~3 h). The plasma-physics tie-in — the aurora responds to the actual Sun.
  let _kpCache = null;
  app.get('/api/forge/field/spaceweather', async (req, res) => {
    try {
      if (_kpCache && Date.now() - _kpCache.ts < 15 * 60000) return res.json(_kpCache.data);
      const r = await fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json');
      if (!r.ok) throw new Error('swpc ' + r.status);
      const rows = await r.json();
      let latest = null;
      // format is either [[headers],[row]...] or [{time_tag,Kp}...] — handle both
      if (Array.isArray(rows) && rows.length) {
        const last = rows[rows.length - 1];
        if (Array.isArray(last)) { latest = { time: last[0], kp: parseFloat(last[1]) }; }
        else if (last && typeof last === 'object') { latest = { time: last.time_tag, kp: parseFloat(last.Kp), a: last.a_running }; }
      }
      if (!latest || !isFinite(latest.kp)) throw new Error('no Kp in feed');
      const data = { ok: true, kp: latest.kp, time: latest.time, a: latest.a || null,
        level: latest.kp >= 7 ? 'severe storm' : latest.kp >= 5 ? 'storm' : latest.kp >= 4 ? 'active' : 'quiet',
        source: 'NOAA SWPC' };
      _kpCache = { ts: Date.now(), data };
      res.json(data);
    } catch (e) {
      if (_kpCache) return res.json(_kpCache.data);   // serve stale rather than fail the aurora
      res.json({ ok: false, kp: 2, level: 'quiet', error: String(e.message).slice(0, 80) });   // sane quiet default
    }
  });

  // 🚀 THE LAUNCH RITUAL — a saved dreamball leaves the inventory and is BORN into the field
  // at the 108-mile gate above the pole; if given a home (lat/lon), it drifts there and settles.
  const BALLS = path.join(__dirname, '..', 'field-balls.json');
  const loadBalls = () => { try { return JSON.parse(fs.readFileSync(BALLS, 'utf8')); } catch (_) { return []; } };
  app.post('/api/forge/field/launch', express ? express.json({ limit: '8kb' }) : (rq, rs, nx) => nx(), (req, res) => {
    const b = req.body || {};
    const name = String(b.name || 'dreamball').slice(0, 40);
    const sceneId = String(b.sceneId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
    const balls = loadBalls();
    if (sceneId && balls.some((x) => x.sceneId === sceneId)) return res.json({ success: true, already: true });
    const ball = { id: 'db' + Date.now().toString(36), name, sceneId,
      lat: (typeof b.lat === 'number') ? Math.max(-90, Math.min(90, b.lat)) : null,
      lon: (typeof b.lon === 'number') ? Math.max(-180, Math.min(180, b.lon)) : null,
      altKm: (typeof b.altKm === 'number') ? Math.max(50, Math.min(2000, b.altKm)) : 173.8,
      sizeM: cleanSizeM(b.sizeM),   // WORLDSCALE: real bounding diameter in metres (from the forge export), null if unknown
      by: String(b.by || 'dreamer').slice(0, 24), ts: Date.now() };
    balls.push(ball);
    try { fs.writeFileSync(BALLS, JSON.stringify(balls.slice(-300))); } catch (e) { return res.status(500).json({ error: 'write failed' }); }
    res.json({ success: true, ball });
  });
  app.get('/api/forge/field/balls', (req, res) => { res.json({ balls: loadBalls() }); });

  // 🝔 DREAM PERSISTENCE — a painted lab-field saved as a dreamball's SOUL, then launched
  // through the 108-mile gate. Quantized splats (pos/color/size/alpha/tau) as compact JSON.
  app.post('/api/forge/field/dream', express ? express.json({ limit: '48mb' }) : (rq, rs, nx) => nx(), (req, res) => {
    const b = req.body || {};
    const name = String(b.name || 'dream').slice(0, 40);
    const by = String(b.by || 'dreamer').slice(0, 24);
    if (!Array.isArray(b.splats) || !b.splats.length) return res.status(400).json({ error: 'no splats' });
    const id = 'dream' + Date.now().toString(36);
    const splats = b.splats.slice(0, 150000);
    const sizeM = cleanSizeM(b.sizeM);   // WORLDSCALE: the painted dream's real bounding diameter (lab units = metres)
    try { fs.writeFileSync(path.join(__dirname, '..', '..', 'public', 'live', id + '.json'),
      JSON.stringify({ name, by, ts: Date.now(), count: splats.length, sizeM, splats })); }
    catch (e) { return res.status(500).json({ error: 'vault write failed' }); }
    // launch it as a ball at the gate
    try {
      const BALLSF = path.join(__dirname, '..', 'field-balls.json');
      let balls = []; try { balls = JSON.parse(fs.readFileSync(BALLSF, 'utf8')); } catch (_) {}
      balls.push({ id: 'db' + id, name, dreamId: id, sceneId: '', lat: null, lon: null, altKm: 173.8, sizeM, by, ts: Date.now() });
      fs.writeFileSync(BALLSF, JSON.stringify(balls.slice(-300)));
    } catch (_) {}
    res.json({ success: true, id, count: splats.length, url: '/field/lab/?dream=' + id });
  });

  // 🤝 CO-PAINTING — brushstrokes as a shared river. In-memory ring per room; every Dreamer
  // posts strokes and drinks the others' since their last sip. Ephemeral by design (the field
  // itself is saved via /dream) — the RIVER is the session, the VAULT is the keepsake.
  const room = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
  const RIVERS = {};   // room -> { seq, strokes: [ [seq,x,y,z,r,g,b,inf,name] ] , souls: {name:ts} }
  app.post('/api/forge/field/strokes/:room', express ? express.json({ limit: '256kb' }) : (rq, rs, nx) => nx(), (req, res) => {
    const r = room(req.params.room) || 'commons';
    const b = req.body || {};
    const name = String(b.name || 'dreamer').slice(0, 20);
    const R = (RIVERS[r] = RIVERS[r] || { seq: 0, strokes: [], souls: {} });
    R.souls[name] = Date.now();
    if (Array.isArray(b.strokes)) for (const s of b.strokes.slice(0, 60)) {
      if (!Array.isArray(s) || s.length < 7) continue;
      R.seq++;
      R.strokes.push([R.seq, +s[0] || 0, +s[1] || 0, +s[2] || 0, +s[3] || 0, +s[4] || 0, +s[5] || 0, Math.min(1, +s[6] || 0.3), name]);
    }
    if (R.strokes.length > 3000) R.strokes = R.strokes.slice(-3000);
    res.json({ seq: R.seq });
  });
  app.get('/api/forge/field/strokes/:room', (req, res) => {
    const r = room(req.params.room) || 'commons';
    const R = RIVERS[r]; if (!R) return res.json({ seq: 0, strokes: [], souls: [] });
    const since = parseInt(req.query.since) || 0;
    const cutoff = Date.now() - 90e3;
    const souls = Object.entries(R.souls).filter(([, t]) => t > cutoff).map(([n]) => n);
    res.json({ seq: R.seq, strokes: R.strokes.filter((s) => s[0] > since).slice(-400), souls });
  });

  console.log('[field] ready — the Dreamfield E0 (earth skin, presence pillars, 108-mile gate)');
};
