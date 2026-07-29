/* ══════════════════════════════════════════════════════════════
   field-earthskin.js — 🌍 THE LIVING SKIN: yesterday's REAL Earth.
   NASA GIBS true-colour imagery (MODIS Terra) painted onto the globe,
   date-parameterised so the tau timeline can scrub real days.

   Spec: rnd/SPLAT-EARTH-RESEARCH.md — LANE B pillar 3, BUILDABLE-NOW #3:
   "daily true-colour WMTS on the /dreamfield/ globe + time-scrubbing
   cloud/fire layers on tau". Licence: GIBS is effectively CC0 and
   derivatives are explicitly allowed (doc LANE B) — which is why the doc
   calls the open stack the only LAWFUL foundation for a sovereign Earth.

   REBUILT 2026-07-29 (original lost uncommitted — bd bug filed).

   HOW IT ATTACHES (measured, not assumed): the globe is a custom
   ShaderMaterial whose uniforms are dayMap / nightMap / waterMask /
   reliefMap / normalMapT. So the skin SWAPS THE dayMap UNIFORM and keeps
   the original texture for restore() — no second sphere (z-fighting), no
   shader surgery, night lights + relief + water mask all keep working.

   DATA (verified live 2026-07-29): GIBS WMS GetMap, EPSG:4326,
   BBOX=-180,-90,180,90 → a single equirectangular JPEG, exactly the
   projection a UV sphere wants. 2048×1024 ≈ 545 KB, HTTP 200.
   NRT lag is 3-5 h, so the default date is YESTERDAY (today's tile is
   often half-built — a black wedge across the Pacific).

   Direct client fetch is correct here: the doc clears SWPC + GIBS for it
   and reserves the cache-proxy rule for CelesTrak.

   Exposes window.__fieldEarthskin. No panel → no LAYOUT CHARTER slot.
   Node self-test: `node public/dreamfield/field-earthskin.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var WMS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi';
  var LAYERS = {
    truecolor: 'MODIS_Terra_CorrectedReflectance_TrueColor',
    truecolorAqua: 'MODIS_Aqua_CorrectedReflectance_TrueColor',
    bands721: 'MODIS_Terra_CorrectedReflectance_Bands721',   // fire/burn-scar emphasis
    clouds: 'MODIS_Terra_Cloud_Top_Temp_Day'
  };
  var DEFAULT_W = 4096, DEFAULT_H = 2048;   // 2:1 equirectangular — a UV sphere's native layout
  var NRT_LAG_DAYS = 1;                     // GIBS near-real-time lag is 3-5 h; yesterday is always whole

  // ── pure helpers (node-tested below) ────────────────────────────────────────────────────────
  function dateStamp(d) {
    var t = (d instanceof Date) ? d : new Date(d || Date.now());
    if (isNaN(t.getTime())) t = new Date();
    return t.toISOString().slice(0, 10);
  }
  function defaultDate(now) {
    var t = (now instanceof Date) ? new Date(now.getTime()) : new Date();
    t.setUTCDate(t.getUTCDate() - NRT_LAG_DAYS);
    return dateStamp(t);
  }
  // Build a GIBS WMS GetMap URL for a full-globe equirectangular image.
  function gibsUrl(layerKey, date, w, h, format) {
    var layer = LAYERS[layerKey] || layerKey;
    var q = [
      'SERVICE=WMS', 'VERSION=1.1.1', 'REQUEST=GetMap',
      'LAYERS=' + encodeURIComponent(layer),
      'SRS=EPSG:4326', 'BBOX=-180,-90,180,90',
      'WIDTH=' + (w || DEFAULT_W), 'HEIGHT=' + (h || DEFAULT_H),
      'FORMAT=' + encodeURIComponent(format || 'image/jpeg'),
      'TIME=' + dateStamp(date)
    ];
    return WMS + '?' + q.join('&');
  }

  if (typeof window === 'undefined') {                        // ── node self-test ──
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    A(dateStamp('2026-07-28T22:00:00Z') === '2026-07-28', 'dateStamp from ISO');
    A(dateStamp(new Date(Date.UTC(2026, 0, 5))) === '2026-01-05', 'dateStamp pads month/day');
    A(dateStamp('not a date').length === 10, 'bad date falls back to today, still well-formed');
    A(defaultDate(new Date(Date.UTC(2026, 6, 29))) === '2026-07-28', 'default is yesterday (NRT lag)');
    A(defaultDate(new Date(Date.UTC(2026, 0, 1))) === '2025-12-31', 'yesterday crosses the year boundary');
    var u = gibsUrl('truecolor', '2026-07-28', 2048, 1024);
    A(u.indexOf('LAYERS=MODIS_Terra_CorrectedReflectance_TrueColor') > 0, 'layer key resolves to the GIBS id');
    A(u.indexOf('BBOX=-180,-90,180,90') > 0, 'full-globe bbox (equirectangular)');
    A(u.indexOf('WIDTH=2048') > 0 && u.indexOf('HEIGHT=1024') > 0, '2:1 aspect for a UV sphere');
    A(u.indexOf('TIME=2026-07-28') > 0, 'date parameterised — this is what tau scrubs');
    A(gibsUrl('clouds', '2026-07-28', 512, 256, 'image/png').indexOf('FORMAT=image%2Fpng') > 0, 'format override');
    A(gibsUrl('SOME_OTHER_GIBS_LAYER', '2026-07-28').indexOf('LAYERS=SOME_OTHER_GIBS_LAYER') > 0, 'raw layer ids pass through');
    console.log(ok ? '🟢 field-earthskin core PASS' : '🔴 field-earthskin core FAIL');
    if (typeof module !== 'undefined') module.exports = { dateStamp: dateStamp, defaultDate: defaultDate, gibsUrl: gibsUrl, LAYERS: LAYERS };
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var built = false, tries = 0, T = null, mat = null, original = null, applied = false;
  var current = { date: null, layer: 'truecolor', w: DEFAULT_W, h: DEFAULT_H };
  var status = { date: null, layer: null, loading: false, error: null, applied: false, px: null };

  function findEarthMaterial() {
    var e = null; try { e = earth; } catch (err) {}
    if (!e) return null;
    var found = null;
    e.traverse(function (o) {
      if (!found && o.isMesh && o.material && o.material.uniforms && o.material.uniforms.dayMap) found = o.material;
    });
    return found;
  }

  function apply(layerKey, date, w, h) {
    if (!mat) return Promise.reject(new Error('globe material not found'));
    var lk = layerKey || current.layer, d = dateStamp(date || current.date || defaultDate());
    var url = gibsUrl(lk, d, w || current.w, h || current.h);
    status.loading = true; status.error = null;
    return new Promise(function (resolve, reject) {
      new T.TextureLoader().setCrossOrigin('anonymous').load(url, function (tex) {
        // Equirectangular → UV sphere: clamp vertically, wrap horizontally, sRGB for a photo.
        tex.wrapS = T.RepeatWrapping; tex.wrapT = T.ClampToEdgeWrapping;
        tex.minFilter = T.LinearFilter; tex.magFilter = T.LinearFilter;
        tex.generateMipmaps = false;
        // DO NOT set an sRGB encoding here. The globe shader converts the texture itself —
        // field-dreams.js:92 does `pow(texture2D(dayMap, vUv).rgb, vec3(2.2))`. Letting three.js
        // ALSO decode sRGB applies gamma twice (c^2.2 twice = c^4.84): mid-grey 0.44 renders as
        // 0.016 and the Earth goes BLACK. Master caught this live; the shipped dayMap is likewise
        // left in the default (undecoded) encoding, which is the contract this shader expects.
        if (!original) original = mat.uniforms.dayMap.value;    // keep the shipped skin for restore()
        var prev = mat.uniforms.dayMap.value;
        mat.uniforms.dayMap.value = tex;
        if (prev && prev !== original && prev.dispose) prev.dispose();   // never leak a previous day
        applied = true;
        current.layer = lk; current.date = d;
        status.date = d; status.layer = lk; status.loading = false; status.applied = true;
        status.px = (tex.image && tex.image.width) ? (tex.image.width + '×' + tex.image.height) : null;
        console.log('[field-earthskin] real Earth applied — ' + lk + ' ' + d + (status.px ? ' (' + status.px + ')' : ''));
        resolve({ date: d, layer: lk, px: status.px });
      }, undefined, function (err) {
        status.loading = false;
        status.error = 'GIBS load failed';
        // The shipped skin stays. We never paint a guess of what Earth looked like.
        console.warn('[field-earthskin] GIBS ' + lk + ' ' + d + ' failed — keeping the existing skin', err && err.message ? err.message : '');
        reject(new Error('GIBS load failed'));
      });
    });
  }

  function restore() {
    if (!mat || !original) return false;
    var cur = mat.uniforms.dayMap.value;
    mat.uniforms.dayMap.value = original;
    if (cur && cur !== original && cur.dispose) cur.dispose();
    applied = false; status.applied = false;
    return true;
  }

  function boot() {
    if (built) return;
    T = root.THREE;
    mat = findEarthMaterial();
    if (!T || !mat) { if (tries++ < 240) setTimeout(boot, 250); return; }
    built = true;
    current.date = defaultDate();

    root.__fieldEarthskin = {
      // the skin itself
      apply: apply, restore: restore,
      // tau scrubbing: hand it a Date or 'YYYY-MM-DD' and the globe wears that real day
      setDate: function (d) { return apply(current.layer, d); },
      setLayer: function (k) { return apply(k, current.date); },
      setResolution: function (w, h) { current.w = w || DEFAULT_W; current.h = h || DEFAULT_H; return apply(); },
      layers: function () { return JSON.parse(JSON.stringify(LAYERS)); },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      isApplied: function () { return applied; },
      urlFor: gibsUrl,
      caption: function () {
        if (status.error) return 'real-Earth skin unavailable (' + status.error + ') — showing the shipped map';
        if (!status.applied) return 'shipped map (real-Earth skin not applied)';
        return 'NASA GIBS ' + status.layer + ' · ' + status.date + (status.px ? ' · ' + status.px : '') + ' · CC0-class, derivatives allowed';
      }
    };

    // Default: wear yesterday's real Earth. That is the whole point of the module, and the doc's #3.
    apply().catch(function () {});
    console.log('[field-earthskin] wired to the globe shader dayMap — GIBS date-parameterised (default ' + current.date + ', NRT lag ' + NRT_LAG_DAYS + 'd)');
  }

  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
