/* dreamfield1-earth-skin.js — Layer 1.1 + 1.2: the living, dated Earth skin.
 *
 * NASA GIBS serves the whole Earth as ONE equirectangular JPEG per WMS GetMap call (verified live:
 * 2048×1024, CORS:*, no key). Three layers:
 *   day   — MODIS daily true-color (dated; ~1 day behind real-time)   → earth.material.map
 *   night — VIIRS city lights (2012)                                  → earth.material.emissiveMap
 *   relief— BlueMarble shaded relief + bathymetry (static, hi-res)    → a fallback day base
 *
 * The day layer makes the Earth ALIVE (a `?TIME=` date). The night layer makes the dark limb a
 * place (city lights glow where the sun doesn't reach — the emissiveMap reads as black background,
 * so the lights only emit on the night side, washed out under daylight by the existing DirectionalLight).
 *
 * Pure parts (catalog, URL builder, date math) are Node-testable; mount() is the browser half.
 * One source of truth: the SAME skinUrl() the client fetches is what the self-test asserts.
 */
(function (root) {
  'use strict';

  var GIBS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi';

  var LAYERS = {
    day:    { name: 'MODIS_Terra_CorrectedReflectance_TrueColor', label: 'daily true-color',       time: 'daily' },
    night:  { name: 'VIIRS_CityLights_2012',                      label: 'city lights (night limb)', time: '2012-01-01' },
    relief: { name: 'BlueMarble_ShadedRelief_Bathymetry',         label: 'relief + bathymetry',      time: '2020-01-01' }
  };

  // the latest available day — MODIS true-color lags real-time by ~1 day
  function latestDay(now) {
    var d = now ? new Date(now) : new Date();
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }

  function isDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s)); }

  // one WMS GetMap call → one whole-earth equirectangular (2:1). BBOX is y-min,x-min,y-max,x-max
  // (WMS 1.3.0 axis order for EPSG:4326), the full lat/lon span.
  function skinUrl(layer, date, width, height) {
    var l = LAYERS[layer] || LAYERS.day;
    var time = l.time === 'daily' ? (isDate(date) ? date : latestDay()) : l.time;
    var w = width || 2048;
    var h = height || Math.round(w / 2);
    return GIBS + '?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=' + encodeURIComponent(l.name) +
      '&STYLES=&FORMAT=image/jpeg&TIME=' + encodeURIComponent(time) +
      '&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=' + w + '&HEIGHT=' + h;
  }

  // mount — apply the living skin to the existing earth mesh (browser only)
  function mount(earth, opts) {
    opts = opts || {};
    if (!earth || !earth.material) return null;
    var T = (typeof THREE !== 'undefined') ? THREE : (root.THREE);
    if (!T) return null;
    var dayDate = opts.dayDate || latestDay();
    var width = opts.width || 2048;
    var loader = new T.TextureLoader();
    var state = { day: false, night: false, dayDate: dayDate, url: skinUrl('day', dayDate, width, width / 2) };

    loader.load(skinUrl('day', dayDate, width, width / 2), function (t) {
      t.encoding = T.sRGBEncoding;
      earth.material.map = t;
      if (earth.material.color) earth.material.color.set(0xffffff);
      earth.material.needsUpdate = true;
      state.day = true;
    }, undefined, function () { state.day = 'failed'; });

    loader.load(skinUrl('night', null, width, width / 2), function (t) {
      t.encoding = T.sRGBEncoding;
      earth.material.emissiveMap = t;
      if (earth.material.emissive) earth.material.emissive.set(0xffffff);
      earth.material.emissiveIntensity = 0.9;
      earth.material.needsUpdate = true;
      state.night = true;
    }, undefined, function () { state.night = 'failed'; });

    return state;
  }

  var API = { GIBS: GIBS, LAYERS: LAYERS, latestDay: latestDay, isDate: isDate, skinUrl: skinUrl, mount: mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // the URL builder must emit a valid, correctly-ordered WMS GetMap for each layer
      var day = skinUrl('day', '2026-09-04', 2048, 1024);
      assert.ok(day.indexOf(LAYERS.day.name) >= 0, 'day URL names the daily layer');
      assert.ok(day.indexOf('TIME=2026-09-04') >= 0, 'a passed date rides the TIME param');
      assert.ok(day.indexOf('CRS=EPSG:4326') >= 0, 'CRS (WMS 1.3.0) not the old SRS');
      assert.ok(day.indexOf('BBOX=-90,-180,90,180') >= 0, 'BBOX is the full lat/lon span, y-first axis order');
      assert.ok(day.indexOf('WIDTH=2048') >= 0 && day.indexOf('HEIGHT=1024') >= 0, '2:1 equirectangular size');

      var night = skinUrl('night', null, 2048, 1024);
      assert.ok(night.indexOf(LAYERS.night.name) >= 0, 'night URL names the city-lights layer');
      assert.ok(night.indexOf('TIME=2012-01-01') >= 0, 'night is the static 2012 layer, not dated');

      var relief = skinUrl('relief');
      assert.ok(relief.indexOf(LAYERS.relief.name) >= 0, 'relief URL names the bathymetry layer');

      // date math: latestDay is a valid date, one day back, and isDate gates the daily layer
      assert.ok(isDate(latestDay()), 'latestDay returns YYYY-MM-DD');
      assert.ok(isDate('2026-09-04'), 'isDate accepts a real date');
      assert.ok(!isDate('nope'), 'isDate refuses nonsense');
      assert.ok(!isDate('2026-9-4'), 'isDate refuses non-zero-padded');

      // a bad date on the daily layer falls back to latestDay, never a malformed URL
      assert.ok(skinUrl('day', 'garbage').indexOf('TIME=' + latestDay()) >= 0, 'bad date → latestDay fallback');

      // height defaults to half the width (2:1)
      assert.ok(skinUrl('day', '2026-09-04', 4096).indexOf('HEIGHT=2048') >= 0, 'height defaults to width/2');

      console.log('🟢 dreamfield1-earth-skin PASS — GIBS daily + night + relief URLs, date math, 2:1 equirectangular');
      return;
    }
  }

  if (typeof window !== 'undefined') root.Dreamfield1EarthSkin = API;
})(typeof window !== 'undefined' ? window : globalThis);
