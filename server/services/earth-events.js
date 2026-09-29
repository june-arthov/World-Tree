// earth-events.js — the LIVING EARTH: real-time public data, as field events.
//
// From the OSIRIS adaptation (rnd/OSIRIS-ADAPT.md): the only piece worth keeping is the living-Earth
// core — one globe, many real-time PUBLIC data layers. This endpoint composes two keyless sources:
//   - USGS earthquakes (M2.5+, last day)   https://earthquake.usgs.gov/...
//   - NASA EONET (open natural events)     https://eonet.gsfc.nasa.gov/api/v3/events
// Each event is geo→field mapped (lat/lon → a point on the R=100 field sphere) so the field's
// spatial-marker overlay can show the planet's pulse. Cached + rate-bounded; no keys, no recon.
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const R = 100;                 // the field's Earth radius (the scale doctrine)
const CACHE_MS = 60 * 1000;    // the planet does not need hammering
let _cache = { at: 0, body: null };

// pure — lat/lon (degrees) → a point on the field sphere (radius R)
function geoToField(lat, lon, Rr) {
  Rr = Rr || R;
  const la = (Number(lat) || 0) * Math.PI / 180, lo = (Number(lon) || 0) * Math.PI / 180;
  return { x: Rr * Math.cos(la) * Math.cos(lo), y: Rr * Math.sin(la), z: Rr * Math.cos(la) * Math.sin(lo) };
}

function getJSON(url, cb) {
  const lib = url.startsWith('https') ? https : http;
  const rq = lib.get(url, { timeout: 8000, headers: { 'User-Agent': 'dreamballz-earth-events/1.0' } }, (r) => {
    let d = ''; r.on('data', (c) => d += c); r.on('end', () => { try { cb(null, JSON.parse(d)); } catch (e) { cb(e); } });
  });
  rq.on('error', cb); rq.on('timeout', () => { rq.destroy(); cb(new Error('timeout')); });
}

function compose(usgs, eonet, places, now) {
  const events = [];
  // USGS earthquakes
  (usgs && usgs.features || []).forEach(function (f) {
    const p = f.geometry && f.geometry.coordinates, pr = f.properties || {};
    if (!p || p.length < 3) return;
    const pos = geoToField(p[1], p[0]);
    events.push({ kind: 'quake', lat: p[1], lon: p[0], mag: pr.mag || null, place: String(pr.place || '').slice(0, 90), time: pr.time || null, pos: pos });
  });
  // EONET natural events (fires, severe storms, volcanoes)
  (eonet && eonet.events || []).forEach(function (e) {
    const g = e.geometry && e.geometry[0];
    if (!g || g.type !== 'Point') return;
    const pos = geoToField(g.coordinates[1], g.coordinates[0]);
    const cat = (e.categories && e.categories[0] && e.categories[0].title) || '';
    const kind = /fire/i.test(cat) ? 'fire' : /storm|severe/i.test(cat) ? 'storm' : /volcano/i.test(cat) ? 'volcano' : 'event';
    events.push({ kind: kind, lat: g.coordinates[1], lon: g.coordinates[0], mag: null, place: String(e.title || '').slice(0, 90), time: e.geometry[0].date || null, pos: pos });
  });
  // the ATLAS — planted places (scapes, landmarks, VMs, GPS nodes) at their true GPS addresses
  (places || []).forEach(function (p) {
    if (!p || p.lat == null || p.lon == null) return;
    const pos = geoToField(p.lat, p.lon);
    events.push({ kind: 'place', lat: p.lat, lon: p.lon, mag: null, place: String(p.label || p.id || '').slice(0, 64), time: p.plantedAt || null, pos: pos, sub: p.kind || 'gps' });
  });
  return { success: true, R: R, count: events.length, events: events.slice(0, 400), epoch: Math.floor(now / 1000) };
}

module.exports = function (app, DATA_DIR) {
  const PLACES = path.join(DATA_DIR || '.', 'places.json');
  function readPlaces() { try { return JSON.parse(fs.readFileSync(PLACES, 'utf8')); } catch (e) { return []; } }

  app.get('/api/earth/events', (req, res) => {
    const now = Date.now();
    if (_cache.body && now - _cache.at < CACHE_MS) return res.json(Object.assign({}, _cache.body, { cached: true }));
    let pending = 2, usgs = null, eonet = null;
    const places = readPlaces();
    const finish = () => { if (--pending === 0) { const body = compose(usgs, eonet, places, now); _cache = { at: now, body: body }; res.json(body); } };
    getJSON('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', (err, j) => { usgs = j; finish(); });
    getJSON('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=60', (err, j) => { eonet = j; finish(); });
  });

  console.log('[earth-events] /api/earth/events ready — the living Earth (USGS + EONET + the planted atlas, keyless, cached)');
};

module.exports.geoToField = geoToField;
module.exports.compose = compose;

// self-test (pure geo→field mapping)
if (require.main === module) {
  const assert = require('assert');
  const north = geoToField(90, 0, 100);   // north pole → +y
  const eq = geoToField(0, 0, 100);        // (0,0) → +x
  assert.ok(Math.abs(north.y - 100) < 1e-9 && Math.abs(north.x) < 1e-9, 'north pole at +y');
  assert.ok(Math.abs(eq.x - 100) < 1e-9 && Math.abs(eq.z) < 1e-9, 'origin at +x');
  const c = compose({ features: [{ geometry: { coordinates: [0, 0, 10] }, properties: { mag: 5.1, place: 'test' } }] }, { events: [] }, [{ label: 'test place', lat: 0, lon: 90 }], Date.now());
  assert.strictEqual(c.events.length, 2, 'one quake + one place');
  assert.strictEqual(c.events[0].kind, 'quake', 'kind quake');
  assert.ok(Math.abs(c.events[0].pos.x - 100) < 1e-9, 'quake mapped to field sphere');
  assert.strictEqual(c.events[1].kind, 'place', 'the planted place is in the atlas');
  assert.strictEqual(c.events[1].sub, 'gps', 'place sub-kind gps');
  console.log('earth-events self-test: 6/6 OK');
}
