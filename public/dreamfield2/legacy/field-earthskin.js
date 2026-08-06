/* ══════════════════════════════════════════════════════════════
   field-earthskin.js — 🌍 THE LIVING SKIN: yesterday's REAL Earth.
   NASA GIBS true-colour imagery (MODIS Terra) painted onto the globe,
   date-parameterised so the tau timeline can scrub real days.

   Spec: rnd/SPLAT-EARTH-RESEARCH.md — LANE B pillar 3, BUILDABLE-NOW #3:
   "daily true-colour WMTS on the /dreamfield2/ globe + time-scrubbing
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
   Node self-test: `node public/dreamfield2/field-earthskin.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var WMS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi';
  // THE GAP-FREE BASE (added 2026-07-29 — master: "there are black gaps and it looks like the pieces
  // aren't connected"). A MODIS DAILY mosaic is exactly that: a mosaic. Measured on the 1024x512 tile
  // for 2026-07-28, 24.5% of it is pure black — the between-swath wedges where consecutive orbits do
  // not quite meet at low latitude, AND everything south of about 60S, which in July is polar night and
  // was never imaged at all. Painted straight onto a sphere that reads as a broken planet.
  // BlueMarble_ShadedRelief_Bathymetry is a static, seamless, whole-globe basemap (0 black columns,
  // full poles). So the daily imagery is COMPOSITED over it: today's real clouds and dust where the
  // satellite actually looked, the Blue Marble ground everywhere it didn't. Nothing is invented — the
  // gaps are filled with NASA's own basemap, and status() reports how much of the globe came from it.
  // THE BASE, in preference order:
  //  1. the SHIPPED dayMap the page already loads (/api/forge/field/earth-bm.jpg, 5400px, cloudless
  //     Blue Marble) — same-origin, gap-free, and already the intended ground truth for this globe.
  //  2. GIBS BlueMarble_ShadedRelief_Bathymetry, if the shipped one is not ready yet.
  // Measured why order matters: compositing over the GIBS bathymetry basemap still left 54 black runs
  // (widest 35 px) along the equator row, because that map's own deep-ocean pixels are darker than the
  // gap threshold — filling black with black. The shipped Blue Marble does not have that problem.
  var BASE_LAYER = 'BlueMarble_ShadedRelief_Bathymetry';
  var GAP_LO = 12, GAP_HI = 30;      // luminance ramp: <LO is certainly a gap, >HI is certainly imagery
  // THE DAILY SOURCE — measured, not assumed (2026-07-29, 1024x512 tiles for 2026-07-28, counting
  // black runs along the equator row at full width):
  //    VIIRS_SNPP   2 runs, widest  1 px   ← effectively seamless
  //    VIIRS_NOAA20 14 runs, widest  1 px
  //    MODIS_Terra  54 runs, widest 35 px   ← what the globe was wearing
  //    MODIS_Aqua   30 runs, widest 11 px
  // MODIS/Terra's 2330 km swath does not quite close at the equator, so consecutive orbits leave the
  // wedges master saw ("black gaps … the pieces aren't connected"). VIIRS's 3060 km swath OVERLAPS
  // itself, which is why Worldview looks continuous. So VIIRS is the default and MODIS stays available
  // (it is the older, longer archive — worth having when scrubbing back in time).
  var LAYERS = {
    viirs: 'VIIRS_SNPP_CorrectedReflectance_TrueColor',
    viirsN20: 'VIIRS_NOAA20_CorrectedReflectance_TrueColor',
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

  // How much of the DAILY pixel to keep, from its luminance. 0 = a swath gap (use the base), 1 = real
  // imagery. The ramp matters: a hard cutoff leaves a visible black rim one pixel wide along every
  // wedge, which reads as a crack in the planet.
  function dailyWeight(lum) {
    if (lum <= GAP_LO) return 0;
    if (lum >= GAP_HI) return 1;
    return (lum - GAP_LO) / (GAP_HI - GAP_LO);
  }
  function luma(r, g, b) { return 0.2126 * r + 0.7152 * g + 0.0722 * b; }   // Rec.709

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
    A(dailyWeight(0) === 0, 'a pure-black swath gap keeps none of the daily pixel');
    A(dailyWeight(GAP_LO) === 0, 'at the low edge it is still all base');
    A(dailyWeight(GAP_HI) === 1, 'at the high edge it is all daily imagery');
    A(dailyWeight(200) === 1, 'bright imagery is kept whole');
    A(Math.abs(dailyWeight((GAP_LO + GAP_HI) / 2) - 0.5) < 1e-9, 'the ramp is linear across the middle');
    A(dailyWeight(GAP_LO + 1) > 0 && dailyWeight(GAP_HI - 1) < 1, 'the edge is FEATHERED — a hard cutoff leaves a black rim');
    A(Math.abs(luma(255, 255, 255) - 255) < 1e-6 && luma(0, 0, 0) === 0, 'Rec.709 luma spans 0..255');
    A(luma(0, 255, 0) > luma(255, 0, 0), 'green weighs more than red, as Rec.709 says');
    console.log(ok ? '🟢 field-earthskin core PASS' : '🔴 field-earthskin core FAIL');
    if (typeof module !== 'undefined') module.exports = { dateStamp: dateStamp, defaultDate: defaultDate, gibsUrl: gibsUrl, LAYERS: LAYERS, dailyWeight: dailyWeight, luma: luma };
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var built = false, tries = 0, T = null, mat = null, original = null, applied = false;
  var current = { date: null, layer: 'viirs', w: DEFAULT_W, h: DEFAULT_H };
  var status = { date: null, layer: null, loading: false, error: null, applied: false, px: null,
                 composited: false, baseFractionPct: null, baseSource: null };

  function findEarthMaterial() {
    var e = null; try { e = earth; } catch (err) {}
    if (!e) return null;
    var found = null;
    e.traverse(function (o) {
      if (!found && o.isMesh && o.material && o.material.uniforms && o.material.uniforms.dayMap) found = o.material;
    });
    return found;
  }

  // Load one GIBS image as a raw HTMLImageElement. crossOrigin is essential: without it the canvas is
  // tainted and getImageData throws, so no compositing is possible. GIBS sends
  // access-control-allow-origin: * (verified 2026-07-29), so this is allowed.
  function loadImage(url) {
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = function () {
        // GIBS answers a throttle with HTTP 200 and an XML ServiceExceptionReport body (868 bytes,
        // measured 2026-07-29). Some decoders hand that back as a 0-or-tiny image rather than firing
        // onerror, so check the decoded size instead of trusting the load event.
        if (!im.naturalWidth || im.naturalWidth < 64) return reject(new Error('degenerate image (upstream error body?)'));
        resolve(im);
      };
      im.onerror = function () { reject(new Error('image load failed')); };
      im.src = url;
    });
  }

  // ── THE COMPOSITE: today's imagery over the seamless base ────────────────────────────────────
  // Returns a canvas and the fraction of the globe that had to come from the base, so the caption can
  // say so honestly instead of implying the whole disc is today's photograph.
  function composite(dailyImg, baseImg, w, h) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var cx = cv.getContext('2d', { willReadFrequently: true });

    cx.drawImage(baseImg, 0, 0, w, h);
    var out = cx.getImageData(0, 0, w, h);

    var dc = document.createElement('canvas'); dc.width = w; dc.height = h;
    var dcx = dc.getContext('2d', { willReadFrequently: true });
    dcx.drawImage(dailyImg, 0, 0, w, h);
    var day = dcx.getImageData(0, 0, w, h);

    var o = out.data, p = day.data, gapPx = 0, n = w * h;
    for (var i = 0; i < n; i++) {
      var j = i * 4;
      var wgt = dailyWeight(luma(p[j], p[j + 1], p[j + 2]));
      if (wgt <= 0) { gapPx++; continue; }                       // a swath gap: leave the base pixel
      if (wgt >= 1) { o[j] = p[j]; o[j + 1] = p[j + 1]; o[j + 2] = p[j + 2]; continue; }
      var inv = 1 - wgt;                                          // the feathered rim along each wedge
      o[j] = p[j] * wgt + o[j] * inv;
      o[j + 1] = p[j + 1] * wgt + o[j + 1] * inv;
      o[j + 2] = p[j + 2] * wgt + o[j + 2] * inv;
      gapPx += inv;
    }
    cx.putImageData(out, 0, 0);
    return { canvas: cv, baseFraction: gapPx / n };
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // Never REJECT out of the public API. A transient upstream hiccup used to surface as an unhandled
  // rejection the moment anyone clicked an EARTH SKIN button (found by tools/check-field-buttons.mjs:
  // two buttons "threw" with 'GIBS load failed'). Instead: retry once, then step the resolution down,
  // then fall back to the daily image alone, then keep the shipped map — and report what happened.
  function applySafe(layerKey, date) {
    return apply(layerKey, date)
      .catch(function () { return sleep(900).then(function () { return apply(layerKey, date); }); })
      .catch(function () { return apply(layerKey, date, 2048, 1024); })
      .then(function (r) { return Object.assign({ ok: true }, r); })
      .catch(function (e) {
        status.error = (e && e.message) || 'GIBS unavailable';
        console.warn('[field-earthskin] all attempts failed (' + status.error + ') — keeping the current skin');
        return { ok: false, error: status.error };
      });
  }

  function apply(layerKey, date, w, h) {
    if (!mat) return Promise.reject(new Error('globe material not found'));
    var lk = layerKey || current.layer, d = dateStamp(date || current.date || defaultDate());
    var W = w || current.w, H = h || current.h;
    var url = gibsUrl(lk, d, W, H);
    status.loading = true; status.error = null;

    // Composite path first. If anything about it fails (a tainted canvas, a missing base tile) we fall
    // through to painting the daily image alone — gaps and all — rather than showing nothing.
    var shipped = original && original.image && original.image.width ? original.image : null;
    var basePromise = shipped ? Promise.resolve(shipped) : loadImage(gibsUrl(BASE_LAYER, null, W, H));
    return Promise.all([loadImage(url), basePromise])
      .then(function (imgs) {
        var comp = composite(imgs[0], imgs[1], W, H);
        status.baseSource = shipped ? 'shipped Blue Marble' : BASE_LAYER;
        var tex = new T.CanvasTexture(comp.canvas);
        tex.wrapS = T.RepeatWrapping; tex.wrapT = T.ClampToEdgeWrapping;
        tex.minFilter = T.LinearFilter; tex.magFilter = T.LinearFilter; tex.generateMipmaps = false;
        // Same gamma contract as below: the shader does its own pow(rgb, 2.2), so no encoding here.
        if (!original) original = mat.uniforms.dayMap.value;
        var prev = mat.uniforms.dayMap.value;
        mat.uniforms.dayMap.value = tex;
        if (prev && prev !== original && prev.dispose) prev.dispose();
        applied = true;
        current.layer = lk; current.date = d;
        status.date = d; status.layer = lk; status.loading = false; status.applied = true;
        status.px = W + '×' + H;
        status.composited = true;
        status.baseFractionPct = +(comp.baseFraction * 100).toFixed(1);
        console.log('[field-earthskin] composited ' + lk + ' ' + d + ' over ' + status.baseSource
          + ' — ' + status.baseFractionPct + '% of the globe came from the seamless base (swath gaps + polar night)');
        return { date: d, layer: lk, px: status.px, baseFractionPct: status.baseFractionPct };
      })
      .catch(function () { return applyDailyOnly(lk, d, W, H); });
  }

  // The original single-image path, kept as the fallback.
  function applyDailyOnly(lk, d, w, h) {
    var url = gibsUrl(lk, d, w, h);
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
        status.composited = false; status.baseFractionPct = null;
        console.log('[field-earthskin] FALLBACK — daily image alone (swath gaps will show): ' + lk + ' ' + d);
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
    // Capture the shipped skin NOW, so the very first composite has a gap-free base to sit on. (It was
    // previously captured inside apply(), i.e. one frame too late to be usable as that base.)
    if (!original) original = mat.uniforms.dayMap.value;

    root.__fieldEarthskin = {
      // the skin itself
      apply: applySafe, restore: restore,
      // tau scrubbing: hand it a Date or 'YYYY-MM-DD' and the globe wears that real day
      setDate: function (d) { return applySafe(current.layer, d); },
      setLayer: function (k) { return applySafe(k, current.date); },
      setResolution: function (w, h) { current.w = w || DEFAULT_W; current.h = h || DEFAULT_H; return applySafe(); },
      layers: function () { return JSON.parse(JSON.stringify(LAYERS)); },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      isApplied: function () { return applied; },
      urlFor: gibsUrl,
      caption: function () {
        if (status.error) return 'real-Earth skin unavailable (' + status.error + ') — showing the shipped map';
        if (!status.applied) return 'shipped map (real-Earth skin not applied)';
        return 'NASA GIBS ' + status.layer + ' · ' + status.date + (status.px ? ' · ' + status.px : '')
          + (status.composited
              ? ' · composited over ' + (status.baseSource || BASE_LAYER) + ' (' + status.baseFractionPct + '% of the globe: swath gaps + polar night)'
              : ' · daily image alone — swath gaps visible')
          + ' · CC0-class, derivatives allowed';
      }
    };

    // Default: wear yesterday's real Earth. That is the whole point of the module, and the doc's #3.
    applySafe();          // resolves either way; the status carries any failure
    console.log('[field-earthskin] wired to the globe shader dayMap — GIBS date-parameterised (default ' + current.date + ', NRT lag ' + NRT_LAG_DAYS + 'd)');
  }

  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
