// weather.js — the LIVING WEATHER: current conditions at the dreamfield's anchor cities.
//
// Open-Meteo is keyless (no API key) and public. We sample a fixed ring of real cities +
// the dreamfield's own anchors (Bali, the World-Tree at the North Pole) and return each as
// a field-sphere point (geoToField, same contract as earth-events.js) with temperature, wind,
// and a WMO weather-code → condition label. Cached 15 min — weather is slow, the planet is not
// a hammer target.
const http = require('http');
const https = require('https');

const R = 100;
const CACHE_MS = 15 * 60 * 1000;
const FETCH_MS = 9000;
let _cache = { at: 0, body: null };

// lat/lon → field sphere (same projection as earth-events.js so layers align)
function geoToField(lat, lon, Rr) {
  Rr = Rr || R;
  const la = (Number(lat) || 0) * Math.PI / 180, lo = (Number(lon) || 0) * Math.PI / 180;
  return { x: Rr * Math.cos(la) * Math.cos(lo), y: Rr * Math.sin(la), z: Rr * Math.cos(la) * Math.sin(lo) };
}

// a ring of real cities + the dreamfield's anchors (name, lat, lon)
const CITIES = [
  ['Bali', -8.5, 115.2],
  ['World Tree', 90, 0],
  ['Reykjavík', 64.1, -21.9],
  ['Ushuaia', -54.8, -68.3],
  ['New York', 40.7, -74.0],
  ['London', 51.5, -0.1],
  ['Paris', 48.9, 2.35],
  ['Moscow', 55.8, 37.6],
  ['Cairo', 30.0, 31.2],
  ['Nairobi', -1.3, 36.8],
  ['Cape Town', -33.9, 18.4],
  ['Dubai', 25.2, 55.3],
  ['Delhi', 28.6, 77.2],
  ['Shanghai', 31.2, 121.5],
  ['Tokyo', 35.7, 139.7],
  ['Singapore', 1.35, 103.8],
  ['Sydney', -33.9, 151.2],
  ['Honolulu', 21.3, -157.9],
  ['Los Angeles', 34.0, -118.2],
  ['Rio de Janeiro', -22.9, -43.2]
];

// WMO weather-code → { glyph, label }
function wmo(code) {
  code = Number(code) || 0;
  if (code === 0) return { glyph: '☀', label: 'clear' };
  if (code <= 2) return { glyph: '⛅', label: 'partly cloudy' };
  if (code === 3) return { glyph: '☁', label: 'overcast' };
  if (code === 45 || code === 48) return { glyph: '🌫', label: 'fog' };
  if (code >= 51 && code <= 57) return { glyph: '🌦', label: 'drizzle' };
  if (code >= 61 && code <= 67) return { glyph: '🌧', label: 'rain' };
  if (code >= 71 && code <= 77) return { glyph: '🌨', label: 'snow' };
  if (code >= 80 && code <= 82) return { glyph: '🌧', label: 'showers' };
  if (code >= 95) return { glyph: '⛈', label: 'thunderstorm' };
  return { glyph: '◌', label: 'unknown' };
}

function getJSON(url, cb) {
  const lib = url.startsWith('https') ? https : http;
  const rq = lib.get(url, { timeout: FETCH_MS, headers: { 'User-Agent': 'dreamballz-weather/1.0' } }, (r) => {
    let d = ''; r.on('data', (c) => d += c); r.on('end', () => { try { cb(null, JSON.parse(d)); } catch (e) { cb(e); } });
  });
  rq.on('error', cb); rq.on('timeout', () => { rq.destroy(); cb(new Error('timeout')); });
}

function fetchCity(c) {
  return new Promise(function (resolve) {
    const [name, lat, lon] = c;
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&current=temperature_2m,wind_speed_10m,wind_direction_10m,weather_code&timezone=auto';
    getJSON(url, function (err, j) {
      if (err || !j || !j.current) return resolve({ name: name, lat: lat, lon: lon, temp: null, wind: null, windDir: null, code: null, cond: { glyph: '·', label: 'offline' }, pos: geoToField(lat, lon) });
      const cu = j.current;
      resolve({
        name: name, lat: lat, lon: lon,
        temp: Math.round(Number(cu.temperature_2m)),
        wind: Math.round(Number(cu.wind_speed_10m)),
        windDir: Math.round(Number(cu.wind_direction_10m)),
        code: Number(cu.weather_code),
        cond: wmo(cu.weather_code),
        pos: geoToField(lat, lon)
      });
    });
  });
}

function compose(cities) {
  return { success: true, R: R, count: cities.length, epoch: Math.floor(Date.now() / 1000), cities: cities };
}

module.exports = function (app) {
  app.get('/api/earth/weather', function (req, res) {
    const now = Date.now();
    if (_cache.body && now - _cache.at < CACHE_MS) return res.json(Object.assign({}, _cache.body, { cached: true }));
    Promise.all(CITIES.map(fetchCity)).then(function (cities) {
      const body = compose(cities);
      _cache = { at: now, body: body };
      res.json(body);
    }).catch(function () {
      if (_cache.body) return res.json(Object.assign({}, _cache.body, { cached: true, stale: true }));
      res.json({ success: false, R: R, count: 0, cities: [] });
    });
  });

  console.log('[weather] /api/earth/weather ready — the living weather (Open-Meteo, keyless, cached)');
};

module.exports.geoToField = geoToField;
module.exports.wmo = wmo;
module.exports.CITIES = CITIES;

// self-test (pure geo→field + WMO mapping)
if (require.main === module) {
  const assert = require('assert');
  const north = geoToField(90, 0, 100);
  assert.ok(Math.abs(north.y - 100) < 1e-9 && Math.abs(north.x) < 1e-9, 'north pole at +y');
  assert.strictEqual(wmo(0).label, 'clear', 'wmo 0 clear');
  assert.strictEqual(wmo(61).label, 'rain', 'wmo 61 rain');
  assert.strictEqual(wmo(95).label, 'thunderstorm', 'wmo 95 thunderstorm');
  assert.strictEqual(CITIES.length >= 15, true, 'enough cities');
  console.log('weather self-test: 5/5 OK (' + CITIES.length + ' cities)');
}
