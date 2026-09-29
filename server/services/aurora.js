// aurora.js — the LIVING SKY: real-time auroral oval from NOAA SWPC OVATION.
//
// Keyless public data (https://services.swpc.noaa.gov/json/ovation_aurora_latest.json).
// The feed is a full 1°×1° grid [longitude, latitude, aurora-intensity] (~65k cells) over the
// globe; the aurora only ever lights the high-latitude ovals, so we filter to the lit cells,
// downsample to a bounded cloud, and map each cell to the R=100 field sphere exactly like
// earth-events.js (geoToField) so it rides the same globe the spatial markers sit on.
//
// Returns: { success, R, kp, observed, forecast, count, points:[{x,y,z,i}] } where i is the
// normalised 0..1 intensity. Cached + rate-bounded; no keys, no recon — the sovereign Earth only.
const http = require('http');
const https = require('https');

const R = 100;                       // field sphere radius (the scale doctrine)
const CACHE_MS = 10 * 60 * 1000;     // the sky does not need hammering (10 min)
const MIN_I = 2;                     // drop the near-zero cells (they are noise)
const STEP = 3;                      // downsample: every Nth lit cell survives
const MAX_PTS = 4000;                // hard cap on the returned cloud
let _cache = { at: 0, body: null };

// pure — lat/lon (degrees) → a point on the field sphere (radius R). Same contract as earth-events.
function geoToField(lat, lon, Rr) {
  Rr = Rr || R;
  const la = (Number(lat) || 0) * Math.PI / 180, lo = (Number(lon) || 0) * Math.PI / 180;
  return { x: Rr * Math.cos(la) * Math.cos(lo), y: Rr * Math.sin(la), z: Rr * Math.cos(la) * Math.sin(lo) };
}

function getJSON(url, cb) {
  const lib = url.startsWith('https') ? https : http;
  const rq = lib.get(url, { timeout: 10000, headers: { 'User-Agent': 'dreamballz-aurora/1.0' } }, (r) => {
    let d = ''; r.on('data', (c) => d += c); r.on('end', () => { try { cb(null, JSON.parse(d)); } catch (e) { cb(e); } });
  });
  rq.on('error', cb); rq.on('timeout', () => { rq.destroy(); cb(new Error('timeout')); });
}

// pure — turn the OVATION grid into a bounded, projected cloud of lit cells
function compose(j) {
  const cells = (j && j.coordinates) || [];
  const out = [];
  let maxI = 1, n = 0;
  // first pass: find the max intensity so we can normalise to 0..1
  for (let k = 0; k < cells.length; k += STEP) {
    const c = cells[k]; if (!c || !(c[2] > MIN_I)) continue;
    if (c[2] > maxI) maxI = c[2];
  }
  // second pass: project the surviving cells onto the field sphere
  for (let k = 0; k < cells.length; k += STEP) {
    const c = cells[k]; if (!c || !(c[2] > MIN_I)) continue;
    if (n >= MAX_PTS) break;
    const pos = geoToField(c[1], c[0]);   // [lon, lat, i] → (lat, lon)
    out.push({ x: +pos.x.toFixed(3), y: +pos.y.toFixed(3), z: +pos.z.toFixed(3), i: +(c[2] / maxI).toFixed(3) });
    n++;
  }
  return {
    success: true, R: R, count: out.length,
    kp: null,                                  // OVATION feed has no Kp field (the 3-day forecast does)
    observed: j && j['Observation Time'] || null,
    forecast: j && j['Forecast Time'] || null,
    points: out
  };
}

module.exports = function (app) {
  app.get('/api/earth/aurora', (req, res) => {
    const now = Date.now();
    if (_cache.body && now - _cache.at < CACHE_MS) return res.json(Object.assign({}, _cache.body, { cached: true }));
    getJSON('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', (err, j) => {
      if (err || !j) {
        // serve the last good frame, or an empty sky — the aurora is never a reason to 500
        if (_cache.body) return res.json(Object.assign({}, _cache.body, { cached: true, stale: true }));
        return res.json({ success: false, R: R, count: 0, error: 'aurora unavailable', points: [] });
      }
      const body = compose(j);
      _cache = { at: now, body: body };
      res.json(body);
    });
  });

  console.log('[aurora] /api/earth/aurora ready — the living sky (NOAA OVATION oval, keyless, cached)');
};

module.exports.geoToField = geoToField;
module.exports.compose = compose;

// self-test (pure compose over a synthetic grid)
if (require.main === module) {
  const assert = require('assert');
  // a tiny synthetic grid: lit aurora at the north pole, quiet everywhere else
  const grid = [];
  for (let lat = -90; lat <= 90; lat++) {
    for (let lon = 0; lon < 360; lon++) {
      grid.push([lon, lat, Math.abs(lat) > 75 ? 30 : 0]);
    }
  }
  const c = compose({ coordinates: grid, 'Observation Time': 't', 'Forecast Time': 't' });
  assert.strictEqual(c.success, true, 'success');
  assert.ok(c.count > 0 && c.count <= MAX_PTS, 'bounded count (' + c.count + ')');
  assert.ok(c.points.every(p => p.i >= 0 && p.i <= 1), 'normalised 0..1');
  // the north-pole cell must land on +y
  const north = c.points.find(p => Math.abs(p.y - R) < 0.1);
  assert.ok(north, 'north-pole aurora maps to +y');
  console.log('aurora self-test: 4/4 OK (' + c.count + ' points)');
}
