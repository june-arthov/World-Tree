/* ══════════════════════════════════════════════════════════════
   field-hdri.js — 🌅 HDRI ENVIRONMENTS: upload one, light the field with it.

   Master: "I want to be able to upload HDRI files there."

   WHAT ALREADY EXISTED, and is therefore NOT rebuilt here. Checking first turned this from a server job
   into a client one:
     POST /api/public/upload      already accepts .hdr/.exr — the code says so in its own comment,
                                  "HDRI equirect env maps (mime is often octet-stream)". 80 MB, rate-limited,
                                  written to game-workspace/uploads/, served at /uploads/<file>.
     GET  /api/public/env-library already lists every uploaded environment PLUS seven curated on-box skies
                                  (Tree, Blue Nebulae, Nebula 2k + four backdrops), with kind and source.
                                  Its header records why it exists: "Uploaded HDRIs/skies were write-only."
     RGBELoader                   already vendored at farmforge/lib/vendor/ as a PLAIN GLOBAL SCRIPT, the
                                  same form this page already loads GLTFLoader and meshopt from.
   So there is no new endpoint, no new storage, and no new loader. This module is the client half that was
   missing: a picker, and the code that turns a chosen file into light.

   VERIFIED IN r128 BEFORE ANY UI WAS WRITTEN — three.js 128 has PMREMGenerator and DataTextureLoader in
   core, the vendored loader sets THREE.RGBELoader, and a real .hdr written by hand and pushed through the
   real endpoint loaded at 64×32 with EquirectangularReflectionMapping and generated a PMREM texture.

   WHAT AN HDRI IS FOR HERE. XELA's materials are PBR with clearcoat, transmission, ior and specular — they
   are designed to be lit by an environment and were getting a DirectionalLight and a little ambient. An
   HDRI as scene.environment is image-based lighting: it is the thing that makes her hull look like metal
   instead of like paint. That is the default use.
   USING ONE AS THE SKY IS SEPARATE, AND OFF BY DEFAULT. This field's sky is a real star catalogue — 9,096
   catalogued stars at their published coordinates. Replacing it with a photograph is a legitimate thing to
   want and a lie about where the stars are, so it is a deliberate switch that says what it does.

   HONEST LIMIT: .exr UPLOADS but cannot be shown. The only EXRLoader on the box is an ES module, which
   cannot be used alongside the r128 global build without vendoring a global copy. The picker says so on the
   row rather than failing silently when tapped.

   Exposes window.__fieldHdri. Node self-test: `node public/dreamfield/field-hdri.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var UPLOAD_URL = '/api/public/upload';
  var LIBRARY_URL = '/api/public/env-library';
  var MAX_UPLOAD = 80 * 1024 * 1024;          // the server's own cap, checked here so a 90 MB pick fails fast
  var STORE_KEY = 'df_hdri_v1';
  var PICKER_MAX = 40;                        // there are already 105 uploads; a picker is not an archive

  // ── pure helpers (node-tested) ────────────────────────────────────────────────────────────────
  function envKindOf(name) {
    var n = String(name || '').toLowerCase();
    if (/\.hdr$/.test(n)) return 'hdr';
    if (/\.exr$/.test(n)) return 'exr';
    if (/\.(jpg|jpeg|png|webp)$/.test(n)) return 'image';
    if (/\.(mp4|webm|mov)$/.test(n)) return 'video';
    return null;
  }
  // What THIS page can decode. EXR joined the list once a loader was vendored: the only copy on the box is an
  // ES module importing the bare specifier 'three', which cannot be satisfied by the page's r128 GLOBAL build
  // without either loading a second three.js (two THREE instances, silent breakage) or re-exporting r128's own
  // symbols to it. The second was done — see vendor/three-r128-shim.module.js — so .exr now works.
  // Video is still listed by the server and still not wired here.
  function canDecode(kind) {
    return kind === 'hdr' || kind === 'exr' || kind === 'image' || kind === 'video';
  }
  function whyNot(kind) { return canDecode(kind) ? null : 'not an environment this page can show'; }
  // ── VIDEO IS SKY-ONLY, AND THAT IS A LIMIT WITH A REASON ──────────────────────────────────────
  // Image-based lighting needs a PMREM, and generating one is measured at ~1.3 SECONDS. A moving sky would
  // need that every frame, which is not a tuning problem, it is three orders of magnitude out. So a video
  // drives the DOME and does not touch scene.environment; a still is what lights the craft.
  // And because a video is only visible on the dome, applying one has to switch the sky ON, or the action
  // does nothing at all and looks broken.
  function videoIsSkyOnly(kind) { return kind === 'video'; }
  function videoNeedsSkyOn(kind) { return kind === 'video'; }
  // A video texture uploads a frame to the GPU on every render, so it must not play when nothing can see it:
  // not with the sky off, and not in a hidden tab.
  function videoShouldPlay(kind, skyOn, docVisible) {
    return kind === 'video' && !!skyOn && docVisible !== false;
  }
  // A .webm OR .mp4 MAY CARRY NO VIDEO TRACK. The server's env-library lists anything with a video extension,
  // and this box has audio recordings saved as .webm — "mix-2026-07-22.webm" is opus audio and nothing else.
  // Handed to a sky, it produces a silently BLANK dome. videoWidth is 0 once metadata has arrived when there
  // is no picture, so that is the test, and it is a refusal with a reason rather than an empty sky.
  function videoHasPicture(videoWidth, videoHeight) {
    return videoWidth > 0 && videoHeight > 0;
  }
  // An equirectangular sky expects 2:1. Anything else is stretched onto the sphere — which is the source's
  // shape, not a defect, so it is REPORTED rather than corrected or refused.
  function equirectAspectNote(w, h) {
    if (!videoHasPicture(w, h)) return null;
    var a = w / h;
    if (Math.abs(a - 2) < 0.08) return null;
    return w + '×' + h + ' is ' + a.toFixed(2) + ':1, not the 2:1 an equirect sky expects — it will stretch';
  }
  // Decoded byte length of a base64 payload, so an oversized file is refused before it is sent.
  function base64Bytes(b64) {
    var s = String(b64 || '');
    if (!s.length) return 0;
    var pad = s.charCodeAt(s.length - 1) === 61 ? (s.charCodeAt(s.length - 2) === 61 ? 2 : 1) : 0;
    return Math.floor(s.length * 3 / 4) - pad;
  }
  function withinCap(bytes, cap) { return bytes > 0 && bytes <= (cap || MAX_UPLOAD); }
  function clampIntensity(v) {
    var n = +v;
    if (!isFinite(n)) return 1;
    return Math.max(0, Math.min(8, n));
  }
  // A library row's kind comes from its NAME or, failing that, its URL. The distinction is not academic:
  // the curated skies are called "Nebula 2k" and "Tree (default)" — friendly names with NO extension — so
  // reading the name alone returned null and every curated sky was silently dropped from the picker. The
  // self-test caught it before the UI was ever opened.
  function kindOfItem(i) {
    if (!i) return null;
    return envKindOf(i.name) || envKindOf(i.url);
  }
  // The picker's order: what you can use, curated skies ahead of the pile of uploads, most recent first —
  // and capped, because 105 rows is not a chooser.
  function rankEnvItems(items, max) {
    var list = (items || []).filter(function (i) { return i && i.url && kindOfItem(i); });
    var usable = list.filter(function (i) { return canDecode(kindOfItem(i)); });
    var rest = list.filter(function (i) { return !canDecode(kindOfItem(i)); });
    var score = function (i) {
      var s = 0;
      if (i.source === 'library') s += 1000;                       // curated first
      if (kindOfItem(i) === 'hdr') s += 500;                       // true HDR before a jpg backdrop
      return s;
    };
    usable.sort(function (a, b) { return score(b) - score(a) || (b.at || 0) - (a.at || 0); });
    return usable.concat(rest).slice(0, max || PICKER_MAX);
  }
  // ── ZOOM, AND WHAT IT DOES TO PIXELS ──────────────────────────────────────────────────────────
  // Master: "zoom in and out on the HDRI so I can adjust the scale and pixel size."
  // scene.background cannot do this: r128 renders it through a fixed equirect shader with no UV control. So
  // the image goes on a real inverted SKYDOME whose texture wrapping IS controllable, and zoom becomes
  // texture.repeat — magnify by showing LESS of the image across the same sphere.
  //
  // "Pixel size" is the honest half of the request. An HDRI has a fixed resolution; magnifying it cannot
  // invent detail, so zooming in makes its TEXELS bigger. That is not a defect to hide — it is the thing
  // being asked for — so the panel reports the texel size in degrees at the current zoom, and offers the
  // filter choice that decides whether those texels are blurred together or shown as crisp squares.
  function clampZoom(z) {
    var n = +z;
    if (!isFinite(n) || n <= 0) return 1;
    return Math.max(0.25, Math.min(16, n));
  }
  // repeat = 1/zoom: at zoom 2 only half the image wraps the sphere, so everything is twice the size.
  function repeatForZoom(zoom) { return 1 / clampZoom(zoom); }
  // Keep the magnified window CENTRED on the chosen pan point rather than anchored at a corner, or zooming
  // appears to slide the sky sideways.
  function offsetForZoom(zoom, panU, panV) {
    var r = repeatForZoom(zoom);
    return { u: (panU == null ? 0.5 : panU) - r / 2, v: (panV == null ? 0.5 : panV) - r / 2 };
  }
  // How big one texel of the source image is on the sky, in DEGREES, at this zoom.
  // I first wrote 360/(width·zoom), which is backwards, and the self-test caught it: at zoom 2 only HALF the
  // image wraps the full 360°, so each texel covers MORE sky, not less. The visible texel count is
  // width/zoom, so the degrees per texel is 360·zoom/width. The wrong form happened to agree at zoom 1,
  // which is exactly how a sign error survives a casual check.
  function texelDegrees(sourceWidth, zoom) {
    if (!(sourceWidth > 0)) return null;
    return 360 * clampZoom(zoom) / sourceWidth;
  }
  // Whether magnification has passed the point where texels read as squares. This page is ~69° horizontal
  // across ~1000 px, so a screen pixel is ~0.069°; a texel wider than about two of those shows as a block.
  var TEXEL_VISIBLE_DEG = 0.14;
  function texelsVisible(sourceWidth, zoom) {
    var d = texelDegrees(sourceWidth, zoom);
    return d != null && d > TEXEL_VISIBLE_DEG;
  }

  function prettyBytes(n) {
    if (!(n > 0)) return '';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  // ── node self-test ────────────────────────────────────────────────────────────────────────────
  if (typeof window === 'undefined') {
    var bad = 0;
    var A = function (ok, m) { if (!ok) { console.log('FAIL ' + m); bad++; } };
    A(envKindOf('sky.hdr') === 'hdr' && envKindOf('SKY.HDR') === 'hdr', 'hdr, either case');
    A(envKindOf('a.exr') === 'exr', 'exr is recognised even though it cannot be shown');
    A(envKindOf('bg.jpg') === 'image' && envKindOf('b.webp') === 'image', 'equirect stills');
    A(envKindOf('clip.mp4') === 'video', 'video is recognised');
    A(envKindOf('notes.txt') === null && envKindOf('') === null && envKindOf(null) === null,
      'anything else is not an environment');
    A(envKindOf('/uploads/1785791383034-test-env.hdr') === 'hdr', 'a full URL works too');
    A(canDecode('hdr') && canDecode('image'), 'hdr and stills can be decoded here');
    A(canDecode('exr'), 'EXR can be decoded now that a loader is vendored with an r128 shim');
    A(canDecode('video'), 'and video now too');
    A(whyNot('hdr') === null && whyNot('exr') === null && whyNot('video') === null,
      'nothing the server offers is refused any more');
    A(whyNot('zip') !== null, 'but something genuinely unsupported still gets a reason');
    // ── VIDEO: SKY ONLY, AND ONLY WHEN VISIBLE ─────────────────────────────────────────────────
    A(videoIsSkyOnly('video'), 'a video drives the sky');
    A(!videoIsSkyOnly('hdr') && !videoIsSkyOnly('exr') && !videoIsSkyOnly('image'),
      'stills can also light the craft, so they are not sky-only');
    A(videoNeedsSkyOn('video'), 'applying a video must switch the sky on');
    A(!videoNeedsSkyOn('hdr'), 'applying an HDR must not — it may be wanted for lighting alone');
    A(videoShouldPlay('video', true, true), 'sky on and tab visible: play');
    A(!videoShouldPlay('video', false, true), 'sky OFF: nothing can see it, so do not decode frames');
    A(!videoShouldPlay('video', true, false), 'tab hidden: same');
    A(!videoShouldPlay('hdr', true, true), 'a still never needs playing');
    A(videoShouldPlay('video', true, undefined),
      'an unknown visibility is treated as visible rather than silently freezing the sky');
    // THE AUDIO-ONLY TRAP, found by a real file on this box
    A(videoHasPicture(1920, 960), 'a real video has a picture');
    A(!videoHasPicture(0, 0),
      'an audio-only .webm reports 0×0 — this box has one named "mix-…webm" that is opus and nothing else, '
      + 'and as a sky it produced a silently blank dome');
    A(!videoHasPicture(1920, 0) && !videoHasPicture(undefined, undefined),
      'a half-known or unknown size is not a picture either');
    A(equirectAspectNote(2048, 1024) === null, 'a 2:1 source needs no warning');
    A(equirectAspectNote(1920, 960) === null, 'nor any other exact 2:1');
    A(equirectAspectNote(360, 360) !== null,
      'but a square video is 1:1 and WILL stretch on a sphere, so it says so');
    A(/1\.00:1/.test(equirectAspectNote(360, 360)), 'and it states the actual ratio');
    A(equirectAspectNote(0, 0) === null, 'with no picture there is no aspect to comment on');

    // the size guard, which must agree with real base64
    var payload = Buffer.from('hello world, this is a test payload').toString('base64');
    A(base64Bytes(payload) === 35, 'base64 length decodes to the real byte count (' + base64Bytes(payload) + ')');
    A(base64Bytes(Buffer.from('a').toString('base64')) === 1, 'one byte, two pad chars');
    A(base64Bytes(Buffer.from('ab').toString('base64')) === 2, 'two bytes, one pad char');
    A(base64Bytes(Buffer.from('abc').toString('base64')) === 3, 'three bytes, no padding');
    A(base64Bytes('') === 0 && base64Bytes(null) === 0, 'an empty payload is zero, not NaN');
    A(withinCap(1024) && !withinCap(0) && !withinCap(90 * 1024 * 1024),
      'the 80 MB cap is enforced before anything is sent');
    A(withinCap(80 * 1024 * 1024) && !withinCap(80 * 1024 * 1024 + 1), 'and the boundary is exact');

    A(clampIntensity(1) === 1 && clampIntensity(0) === 0, 'intensity passes through in range');
    A(clampIntensity(-3) === 0 && clampIntensity(999) === 8, 'and is clamped at both ends');
    A(clampIntensity('x') === 1 && clampIntensity(undefined) === 1, 'garbage falls back to 1, not NaN');

    // the picker's ordering — the property that matters is that a usable row is never buried
    var items = [
      { name: 'old.jpg', url: '/u/a.jpg', source: 'upload', at: 1 },
      { name: 'broken.exr', url: '/u/b.exr', source: 'upload', at: 9 },
      { name: 'Nebula 2k', url: '/l/n.hdr', source: 'library' },
      { name: 'mine.hdr', url: '/u/c.hdr', source: 'upload', at: 5 },
      { name: 'notes.txt', url: '/u/d.txt', source: 'upload', at: 8 }
    ];
    // the exact fault: a curated row named without an extension must still be recognised
    A(kindOfItem({ name: 'Nebula 2k', url: '/l/n.hdr' }) === 'hdr',
      'a curated sky named "Nebula 2k" is found by its URL — reading the name alone dropped every one');
    A(kindOfItem({ name: 'mine.hdr', url: '/u/c.hdr' }) === 'hdr', 'and a real filename still works');
    A(kindOfItem({ name: 'Tree (default)', url: '/x/test tree 3.hdr' }) === 'hdr',
      'even with spaces and brackets, as the on-box curated list actually has');
    A(kindOfItem({ name: 'notes', url: '/u/d.txt' }) === null, 'and a non-environment is still rejected');
    A(kindOfItem(null) === null, 'a missing row is not a kind');

    var ranked = rankEnvItems(items, 10);
    A(ranked.length === 4, 'the .txt is dropped entirely, the other four remain');
    A(ranked[0].name === 'Nebula 2k', 'a curated HDR sorts first');
    A(ranked[1].name === 'mine.hdr', 'then an uploaded HDR, ahead of a jpg');
    // EXR IS NOW A FIRST-CLASS OPTION, so it joins the usable list and sorts by recency among the
    // non-HDR entries — which puts the newer .exr (at 9) ahead of the older .jpg (at 1). Before the loader
    // was vendored it sank to the bottom as undecodable; that assertion was correct then and is stale now.
    A(ranked[2].name === 'broken.exr', 'the newer EXR sorts ahead of the older still');
    A(ranked[3].name === 'old.jpg', 'and the older still comes last');
    A(canDecode(kindOfItem({ name: 'broken.exr', url: '/u/b.exr' })),
      'and nothing in the picker dims it any more');
    A(rankEnvItems([{ name: 'a.exr', url: '/u/a.exr', at: 1 },
                    { name: 'b.hdr', url: '/u/b.hdr', at: 0 }], 5)[0].name === 'b.hdr',
      'a true HDR still outranks an EXR regardless of age — HDR is the format this field was built on');
    A(rankEnvItems(items, 2).length === 2, 'the cap is honoured — 105 uploads is not a chooser');
    A(rankEnvItems(null, 5).length === 0 && rankEnvItems([], 5).length === 0, 'no items, no rows');
    A(rankEnvItems([{ name: 'x.hdr' }], 5).length === 0, 'a row with no url is not offerable');

    // ── ZOOM ────────────────────────────────────────────────────────────────────────────────────
    A(clampZoom(1) === 1 && clampZoom(4) === 4, 'a sane zoom passes through');
    A(clampZoom(0.01) === 0.25 && clampZoom(999) === 16, 'and is clamped at both ends');
    A(clampZoom(0) === 1 && clampZoom(-2) === 1 && clampZoom('x') === 1,
      'zero, negative and garbage fall back to 1 rather than dividing by zero downstream');
    A(repeatForZoom(1) === 1, 'at zoom 1 the whole image wraps the sphere exactly once');
    A(repeatForZoom(2) === 0.5, 'at zoom 2 only half of it does — that IS the magnification');
    A(repeatForZoom(4) === 0.25 && repeatForZoom(0.5) === 2,
      'and zooming out past 1 tiles the image rather than leaving a gap');
    // the window must stay CENTRED, or zooming slides the sky sideways
    var o1 = offsetForZoom(2, 0.5, 0.5);
    A(Math.abs(o1.u - 0.25) < 1e-12 && Math.abs(o1.v - 0.25) < 1e-12,
      'at zoom 2 the half-size window is centred at 0.25, not anchored at 0');
    A(Math.abs(offsetForZoom(1, 0.5, 0.5).u) < 1e-12, 'at zoom 1 there is nothing to offset');
    var o2 = offsetForZoom(4, 0.75, 0.25);
    A(Math.abs(o2.u - (0.75 - 0.125)) < 1e-12 && Math.abs(o2.v - (0.25 - 0.125)) < 1e-12,
      'and panning moves the centre of the window, not its edge');
    A(offsetForZoom(2).u === 0.25, 'a missing pan defaults to the middle of the image');
    // TEXEL SIZE — the honest consequence of magnifying a fixed-resolution image
    A(Math.abs(texelDegrees(2048, 1) - 0.17578125) < 1e-9,
      'a 2048-wide HDRI has 0.176° texels at zoom 1 (360/2048)');
    // THE DIRECTION, which I had inverted: magnifying makes each texel cover MORE sky
    A(texelDegrees(2048, 4) > texelDegrees(2048, 1),
      'zooming IN makes texels BIGGER — the whole point of the request, and the thing I first got backwards');
    A(Math.abs(texelDegrees(2048, 4) / texelDegrees(2048, 1) - 4) < 1e-12,
      'and exactly proportionally: zoom 4 gives texels four times wider');
    A(texelDegrees(2048, 0.5) < texelDegrees(2048, 1), 'zooming out makes them smaller again');
    A(texelDegrees(4096, 1) < texelDegrees(2048, 1), 'a bigger source has smaller texels, as it must');
    A(texelDegrees(0, 1) === null && texelDegrees(-5, 1) === null,
      'an unknown source width reports nothing rather than a made-up number');
    A(!texelsVisible(4096, 1), 'a 4K sky at zoom 1 does not show its pixels — 0.088°, about one screen pixel');
    // AND A 2K ONE ALREADY DOES, which I did not expect and which is worth knowing: 2048 texels across 360°
    // is only 5.7 per degree, so each is 0.176° — roughly 2.5 screen pixels — before any zoom at all. The
    // number said so and the assumption was corrected to it, not the other way round.
    A(texelsVisible(2048, 1),
      'a 2K sky is ALREADY blocky at zoom 1 (0.176°, ~2.5 screen px) — resolution matters more than zoom does');
    A(texelsVisible(2048, 4), 'and magnified four times it is unmistakable (0.70°)');
    A(!texelsVisible(4096, 1) && texelsVisible(4096, 2),
      'so 4K is the first resolution that survives zoom 1, and even it shows by zoom 2');
    A(texelsVisible(64, 1), 'and the 64-wide test file shows them at any zoom');
    A(!texelsVisible(0, 4), 'with no source width, no claim is made');

    A(prettyBytes(512) === '512 B' && prettyBytes(2048) === '2 KB' && prettyBytes(3145728) === '3.0 MB',
      'sizes read as sizes');
    A(prettyBytes(0) === '' && prettyBytes(-1) === '', 'and nothing is printed for nothing');

    console.log(bad ? '🔴 field-hdri core FAIL' : '🟢 field-hdri core PASS');
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = { envKindOf: envKindOf, kindOfItem: kindOfItem, canDecode: canDecode, whyNot: whyNot,
        base64Bytes: base64Bytes, withinCap: withinCap, clampIntensity: clampIntensity,
        rankEnvItems: rankEnvItems, prettyBytes: prettyBytes, MAX_UPLOAD: MAX_UPLOAD,
        videoIsSkyOnly: videoIsSkyOnly, videoNeedsSkyOn: videoNeedsSkyOn,
        videoShouldPlay: videoShouldPlay, videoHasPicture: videoHasPicture,
        equirectAspectNote: equirectAspectNote,
        clampZoom: clampZoom, repeatForZoom: repeatForZoom, offsetForZoom: offsetForZoom,
        texelDegrees: texelDegrees, texelsVisible: texelsVisible };
    }
    if (bad) process.exitCode = 1;
    return;
  }

  // ── browser ──────────────────────────────────────────────────────────────────────────────────
  var T = null, tries = 0, panel = null, loaderReady = false;
  var state = { applied: null, kind: null, lighting: true, asSky: false, intensity: 1,
    zoom: 1, panU: 0.5, panV: 0.5, crisp: false,
    pmremMs: null, sourceSize: null, sourceW: null, sourceH: null, error: null };
  var current = { pmrem: null, raw: null, dome: null, domeTex: null, video: null };
  var DOME_R = 900;                    // the same reference radius the star dome uses, refitted per rung

  function saved() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { return null; }
  }
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ url: state.applied, kind: state.kind,
        zoom: state.zoom, panU: state.panU, panV: state.panV, crisp: state.crisp,
        lighting: state.lighting, asSky: state.asSky, intensity: state.intensity }));
    } catch (e) { /* private mode: the choice simply does not persist */ }
  }

  // The vendored RGBE loader is a plain global script, fetched only when an HDR is actually chosen — no
  // reason to spend it on every page load.
  function ensureLoader() {
    if (loaderReady || root.THREE.RGBELoader) { loaderReady = true; return Promise.resolve(true); }
    return new Promise(function (res) {
      var s = document.createElement('script');
      s.src = '/farmforge/lib/vendor/RGBELoader.js?v=1';
      s.onload = function () { loaderReady = !!root.THREE.RGBELoader; res(loaderReady); };
      s.onerror = function () { res(false); };
      document.head.appendChild(s);
    });
  }

  // ── THE EXR LOADER ────────────────────────────────────────────────────────────────────────────
  // It is an ES MODULE, and this file is a classic script — so it is brought in with a dynamic import(),
  // which is available to classic scripts and returns the module's exports. Fetched on first EXR only:
  // EXRLoader is 86 KB and fflate another 89 KB, and an HDR-only session should not pay for them.
  var exrCtor = null;
  function ensureExrLoader() {
    if (exrCtor) return Promise.resolve(exrCtor);
    return import('/dreamfield/vendor/EXRLoader.module.js?v=1').then(function (m) {
      exrCtor = m.EXRLoader;
      return exrCtor;
    });
  }

  // ── APPLY ONE ────────────────────────────────────────────────────────────────────────────────
  // PMREM (prefiltered mipmapped radiance environment map) is what turns an equirect image into something
  // a PBR material can be lit by. It is generated ONCE per choice, not per frame.
  function apply(url, kindHint) {
    var kind = kindHint || envKindOf(url);
    state.error = null;
    if (!canDecode(kind)) {
      state.error = whyNot(kind) || 'unsupported';
      render();
      return Promise.resolve(false);
    }
    var scene = root.__dfScene, ren = root.__dfRenderer || root.__dfRen;
    if (!scene || !ren) { state.error = 'no renderer'; return Promise.resolve(false); }

    var loadIt = (kind === 'hdr')
      ? ensureLoader().then(function (ok) {
          if (!ok) throw new Error('RGBELoader failed to load');
          return new Promise(function (res, rej) { new T.RGBELoader().load(url, res, undefined, rej); });
        })
      : (kind === 'exr')
      ? ensureExrLoader().then(function (Ctor) {
          if (!Ctor) throw new Error('EXRLoader failed to load');
          return new Promise(function (res, rej) { new Ctor().load(url, res, undefined, rej); });
        }).then(function (tex) {
          // r128 reads texture.ENCODING, not the .colorSpace the newer loader sets. EXR data is linear, so
          // it is declared linear — without this r128 treats it as sRGB and the sky comes out washed.
          if (T.LinearEncoding !== undefined) tex.encoding = T.LinearEncoding;
          tex.mapping = T.EquirectangularReflectionMapping;
          return tex;
        })
      : (kind === 'video')
      ? new Promise(function (res, rej) {
          // FOLLOWING farmforge/lib/env-layers.js:93, which already had the recipe that satisfies browser
          // autoplay policy: MUTED and playsInline are what make an unprompted play() legal, loop is what
          // makes it a sky rather than a clip, and crossOrigin keeps the texture readable.
          var v = document.createElement('video');
          v.src = url; v.loop = true; v.muted = true; v.crossOrigin = 'anonymous';
          v.playsInline = true; v.setAttribute('playsinline', '');
          v.preload = 'auto';
          var settled = false;
          var done = function () {
            if (settled) return;
            if (!videoHasPicture(v.videoWidth, v.videoHeight)) {
              settled = true;
              try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
              rej(new Error('that file has no video track — it is audio only, and would be a blank sky'));
              return;
            }
            settled = true;
            if (current.video && current.video !== v) {
              try { current.video.pause(); current.video.src = ''; } catch (e) {}
            }
            current.video = v;
            var vt = new T.VideoTexture(v);
            vt.minFilter = T.LinearFilter; vt.magFilter = T.LinearFilter;
            vt.generateMipmaps = false;              // a video frame changes every tick; mipmaps are waste
            res(vt);
          };
          v.addEventListener('loadeddata', done);
          v.addEventListener('error', function () {
            if (!settled) { settled = true; rej(new Error('the video could not be decoded')); }
          });
          v.play().catch(function () { /* policy may defer it; the tick retries once the sky is on */ });
          setTimeout(function () {
            if (!settled && v.readyState >= 2) done();
            else if (!settled) { settled = true; rej(new Error('the video did not become ready')); }
          }, 12000);
        })
      : new Promise(function (res, rej) {
          new T.TextureLoader().load(url, function (tx) {
            tx.mapping = T.EquirectangularReflectionMapping;
            res(tx);
          }, undefined, rej);
        });

    return loadIt.then(function (tex) {
      // NO PMREM FOR A VIDEO. It costs ~1.3 s to build; a moving sky would need one per frame. So a video
      // becomes the dome only, and whatever was lighting the scene is released rather than left stale.
      var skyOnly = videoIsSkyOnly(kind);
      var rt = null, t0 = 0, t1 = 0;
      if (!skyOnly) {
        t0 = (root.performance && root.performance.now) ? root.performance.now() : 0;
        var pm = new T.PMREMGenerator(ren);
        pm.compileEquirectangularShader();
        rt = pm.fromEquirectangular(tex);
        pm.dispose();
        t1 = (root.performance && root.performance.now) ? root.performance.now() : 0;
      }
      // release whatever was mounted before, or every choice leaks a render target
      if (current.pmrem) { try { current.pmrem.dispose(); } catch (e) {} }
      if (current.raw) { try { current.raw.dispose(); } catch (e) {} }
      current.pmrem = rt; current.raw = tex;
      // applying a video with the sky off would do nothing visible at all, so it turns the sky on
      if (videoNeedsSkyOn(kind)) state.asSky = true;
      state.applied = url; state.kind = kind;
      state.pmremMs = skyOnly ? null : +(t1 - t0).toFixed(1);
      // THE SOURCE RESOLUTION IS RECORDED HERE, at load. It used to be captured inside domeTexture(), which
      // only runs when the sky is switched on — so with an image applied for LIGHTING only, the zoom panel
      // said "source size unknown" while a 4096×2048 file sat right there. The texel readout is the honest
      // part of the zoom feature and it should never be blank when the answer is known.
      // a VideoTexture's "image" is the <video>, whose intrinsic size is videoWidth/videoHeight
      if (tex.image) {
        state.sourceW = tex.image.videoWidth || tex.image.width || null;
        state.sourceH = tex.image.videoHeight || tex.image.height || null;
      }
      mount();
      save(); render();
      return true;
    }).catch(function (e) {
      state.error = String((e && e.message) || e);
      render();
      return false;
    });
  }

  // ── THE SKYDOME ─────────────────────────────────────────────────────────────────────────────────
  // scene.background renders an equirect through a FIXED shader in r128 — no UV control, so no zoom. The
  // image therefore goes on a real inverted sphere, where texture.repeat and .offset are ordinary properties
  // and zoom is just arithmetic. It also gets us pan and the filter choice for free.
  // Built on the star dome's own pattern (field-stars.js): a reference radius, refitted to whatever far plane
  // the rung uses, and re-centred on the camera every frame so it has no reachable distance.
  function ensureDome() {
    if (current.dome) return current.dome;
    var geo = new T.SphereGeometry(DOME_R, 60, 40);
    var mat = new T.MeshBasicMaterial({ side: T.BackSide, depthWrite: false, depthTest: false });
    var mesh = new T.Mesh(geo, mat);
    mesh.name = 'hdri-skydome';
    mesh.renderOrder = -1000;          // behind everything, including the star dome
    mesh.frustumCulled = false;
    current.dome = mesh;
    return mesh;
  }

  // A SEPARATE texture for the dome. The PMREM one drives LIGHTING and must not be re-wrapped; wrapping the
  // lighting map would tile the light itself, which is not what zoom means.
  function domeTexture() {
    if (!current.raw) return null;
    if (current.domeTex && current.domeTex.__srcUrl === state.applied) return current.domeTex;
    if (current.domeTex) { try { current.domeTex.dispose(); } catch (e) {} }
    var src = current.raw;
    // A VIDEOTEXTURE MUST NOT BE CLONED. The clone keeps the same <video> but three.js only auto-updates the
    // texture it created, so a cloned video texture shows frame one forever. The original is used directly,
    // which is safe here because a video is sky-only and nothing else is sampling it.
    var tex = (state.kind === 'video') ? src : src.clone();
    tex.__srcUrl = state.applied;
    tex.mapping = T.UVMapping;         // it is a plain texture on a mesh now, not an env map
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.ClampToEdgeWrapping; // repeating vertically would mirror the sky at the poles
    tex.needsUpdate = true;
    current.domeTex = tex;
    // remember the source resolution, because the texel-size readout is meaningless without it
    if (src.image) { state.sourceW = src.image.width || null; state.sourceH = src.image.height || null; }
    return tex;
  }

  function applyZoom() {
    var tex = current.domeTex;
    if (!tex) return null;
    var r = repeatForZoom(state.zoom);
    var o = offsetForZoom(state.zoom, state.panU, state.panV);
    tex.repeat.set(r, r);
    tex.offset.set(o.u, o.v);
    // THE FILTER IS THE "PIXEL SIZE" CONTROL. Linear blends texels into a smooth gradient; Nearest shows
    // them as the hard squares they are. Magnifying cannot add detail, so this decides how the shortfall
    // LOOKS — blurred or blocky — and blocky is a legitimate choice, not a failure.
    tex.magFilter = state.crisp ? T.NearestFilter : T.LinearFilter;
    tex.minFilter = state.crisp ? T.NearestFilter : T.LinearFilter;
    tex.generateMipmaps = !state.crisp;
    tex.needsUpdate = true;
    return { repeat: r, offset: o };
  }

  function fitDome() {
    var cam = root.__dfCam, frames = root.__dfFrames;
    if (!current.dome || !cam || !frames) return;
    var rung = root.__dfRung || 'system';
    var frame = frames[rung] || frames.system;
    if (current.dome.parent !== frame) frame.add(current.dome);
    // just inside this rung's far plane, exactly as the star dome does it
    var want = cam.far * 0.80;
    current.dome.scale.setScalar(want / DOME_R);
  }

  function mount() {
    var scene = root.__dfScene;
    if (!scene) return;
    scene.environment = (state.lighting && current.pmrem) ? current.pmrem.texture : null;
    // THE SKY IS A REAL STAR CATALOGUE. Replacing it is opt-in, and when it is on the catalogue is stood
    // down rather than left fighting the backdrop for the same pixels.
    // The backdrop is the DOME, not scene.background, because only the dome can be zoomed.
    scene.background = null;
    if (state.asSky && current.raw) {
      var dome = ensureDome();
      var tex = domeTexture();
      if (tex) { dome.material.map = tex; dome.material.needsUpdate = true; }
      dome.visible = true;
      fitDome();
      applyZoom();
    } else if (current.dome) {
      current.dome.visible = false;
    }
    try {
      if (root.__fieldStars && root.__fieldStars.points) {
        var pts = root.__fieldStars.points();
        if (pts) pts.visible = !state.asSky;
      }
    } catch (e) { /* the dome is not load-bearing here */ }
    applyIntensity();
    syncVideo();
  }

  // A VIDEO TEXTURE COSTS A GPU UPLOAD EVERY RENDER, so it plays only when something can see it. Not with the
  // sky off, and not in a hidden tab — a background tab decoding a 4K sky for nobody is exactly the kind of
  // waste CLAUDE.md's rule 5 is about.
  function syncVideo() {
    var v = current.video;
    if (!v) return null;
    var want = videoShouldPlay(state.kind, state.asSky, !document.hidden);
    try {
      if (want && v.paused) v.play().catch(function () {});
      else if (!want && !v.paused) v.pause();
    } catch (e) { /* a detached element is not worth throwing over */ }
    return want;
  }

  // envMapIntensity is per-material in r128 — there is no scene-wide exposure for the environment — so the
  // craft's materials are walked. Only the craft: the planets are lit by the real Sun and must stay that way.
  function applyIntensity() {
    var k = clampIntensity(state.intensity);
    ['__fieldXela', '__fieldJelbean'].forEach(function (mod) {
      try {
        var m = root[mod] && root[mod].model && root[mod].model();
        if (!m) return;
        m.traverse(function (o) {
          if (o.isMesh && o.material && 'envMapIntensity' in o.material) {
            o.material.envMapIntensity = k;
            o.material.needsUpdate = true;
          }
        });
      } catch (e) { /* a craft that is not loaded has nothing to light */ }
    });
  }

  function clear() {
    var scene = root.__dfScene;
    if (scene) { scene.environment = null; scene.background = null; }
    try {
      if (root.__fieldStars && root.__fieldStars.points()) root.__fieldStars.points().visible = true;
    } catch (e) {}
    if (current.pmrem) { try { current.pmrem.dispose(); } catch (e) {} current.pmrem = null; }
    if (current.raw) { try { current.raw.dispose(); } catch (e) {} current.raw = null; }
    if (current.domeTex) { try { current.domeTex.dispose(); } catch (e) {} current.domeTex = null; }
    // a paused video still holds its decoder; clearing the source is what actually releases it
    if (current.video) {
      try { current.video.pause(); current.video.removeAttribute('src'); current.video.load(); } catch (e) {}
      current.video = null;
    }
    if (current.dome) { current.dome.visible = false; current.dome.material.map = null; }
    state.applied = null; state.kind = null; state.error = null; state.sourceW = null;
    save(); render();
  }

  // ── UPLOAD ───────────────────────────────────────────────────────────────────────────────────
  function upload(file) {
    if (!file) return Promise.resolve(null);
    var kind = envKindOf(file.name);
    if (!kind) { state.error = 'not an environment file'; render(); return Promise.resolve(null); }
    if (file.size > MAX_UPLOAD) {
      state.error = 'too big: ' + prettyBytes(file.size) + ' (cap ' + prettyBytes(MAX_UPLOAD) + ')';
      render(); return Promise.resolve(null);
    }
    state.error = null; state.uploading = file.name; render();
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result).split(',')[1] || ''); };
      fr.onerror = function () { rej(new Error('could not read the file')); };
      fr.readAsDataURL(file);
    }).then(function (b64) {
      // the cap is checked again on the DECODED length, because that is what the server will store
      if (!withinCap(base64Bytes(b64))) throw new Error('too big once decoded');
      return fetch(UPLOAD_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: file.name, mime: file.type || 'application/octet-stream',
          dataBase64: b64 }) }).then(function (r) { return r.json(); });
    }).then(function (j) {
      state.uploading = null;
      if (!j || !j.url) throw new Error((j && j.error) || 'upload refused');
      state.sourceSize = j.size;
      return refreshLibrary().then(function () { return apply(j.url, envKindOf(j.url)); })
        .then(function () { return j; });
    }).catch(function (e) {
      state.uploading = null;
      state.error = String((e && e.message) || e);
      render();
      return null;
    });
  }

  var library = [];
  function refreshLibrary() {
    return fetch(LIBRARY_URL).then(function (r) { return r.json(); }).then(function (j) {
      library = rankEnvItems((j && j.items) || [], PICKER_MAX);
      render();
      return library;
    }).catch(function () { library = []; return []; });
  }

  // ── THE PANEL ────────────────────────────────────────────────────────────────────────────────
  function css() {
    return '#df-hdri{position:fixed;z-index:62;right:16px;top:calc(env(safe-area-inset-top,0px) + 172px);'
      + 'width:min(330px,calc(100vw - 32px));max-height:min(62vh,540px);overflow-y:auto;display:none;'
      + 'background:rgba(5,10,13,.96);border:1px solid var(--hair);border-radius:12px;padding:12px;'
      + 'box-shadow:0 24px 60px rgba(0,0,0,.65);backdrop-filter:blur(8px);font-size:10px}'
      + '#df-hdri.on{display:block}'
      + 'body.df-phone #df-hdri{right:8px;left:8px;width:auto;top:auto;'
      + '  bottom:calc(env(safe-area-inset-bottom,0px) + 120px);max-height:52vh}'
      + '#df-hdri h4{margin:0 0 8px;font-size:9px;letter-spacing:.2em;color:var(--dim);font-weight:400}'
      + '#df-hdri .df-drop{border:1px dashed var(--hair);border-radius:9px;padding:14px 10px;'
      + '  text-align:center;color:var(--dim);cursor:pointer;transition:border-color .18s,color .18s}'
      + '#df-hdri .df-drop:hover,#df-hdri .df-drop.hot{border-color:var(--ink);color:var(--ink)}'
      + '#df-hdri .df-row{display:flex;align-items:center;gap:7px;padding:7px 6px;border-radius:7px;'
      + '  cursor:pointer;min-height:38px}'
      + '#df-hdri .df-row:hover{background:rgba(94,230,216,.09)}'
      + '#df-hdri .df-row.on{background:rgba(94,230,216,.17);color:var(--ink)}'
      + '#df-hdri .df-row.dim{opacity:.42;cursor:not-allowed}'
      + '#df-hdri .df-tag{font-size:7.5px;letter-spacing:.14em;color:var(--dim);flex:0 0 auto}'
      + '#df-hdri .df-nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '#df-hdri label{display:flex;align-items:center;gap:7px;padding:7px 2px;cursor:pointer;'
      + '  min-height:36px}'
      + '#df-hdri input[type=range]{width:100%;accent-color:var(--ink)}'
      + '#df-hdri .df-err{color:#ff9f9f;padding:6px 2px;line-height:1.5}'
      + '#df-hdri .df-note{color:var(--dim);opacity:.8;line-height:1.55;padding:4px 2px}'

      /* ── TOUCH TARGETS ───────────────────────────────────────────────────────────────────────────
         The phone model forces 44 px on BUTTON elements. This panel is built from divs, labels and inputs,
         which that rule never covered — so on a phone 51 of its 52 controls measured under 44 px: range
         sliders at SIXTEEN, checkboxes at 13, rows at 38. My own rule, broken by my own markup, and only
         found by measuring the panel rather than the page.
         44 px is the Apple HIG floor and WCAG 2.5.5. A checkbox may stay visually small because its LABEL is
         the target and wraps it — tapping anywhere in the row toggles it — but a slider genuinely needs a
         grabbable track, so those get real height and a bigger thumb. */
      + 'body.df-phone #df-hdri .df-row{min-height:44px}'
      + 'body.df-phone #df-hdri label{min-height:44px;padding:10px 4px}'
      + 'body.df-phone #df-hdri input[type=checkbox]{width:22px;height:22px;flex:0 0 auto}'
      + 'body.df-phone #df-hdri input[type=range]{height:44px;margin:0}'
      + 'body.df-phone #df-hdri input[type=range]::-webkit-slider-thumb{width:26px;height:26px}'
      + 'body.df-phone #df-hdri input[type=range]::-webkit-slider-runnable-track{height:6px}'
      + 'body.df-phone #df-hdri .df-drop{padding:20px 10px;min-height:64px}'
      /* landscape has 828 px of width and only 390 of height, so the two pan sliders share a row rather
         than each costing 44 px of the scarce axis */
      + 'body.df-phone.df-land #df-hdri .df-pans{display:flex;gap:8px}'
      + 'body.df-phone.df-land #df-hdri .df-pans input[type=range]{flex:1}';
  }

  // The readout that makes the trade visible: how big a source texel is on the sky right now, and whether
  // that is past the point of showing as squares. Without the source width there is no honest number, so it
  // says so instead of inventing one.
  function zoomLabel() {
    var z = clampZoom(state.zoom);
    var d = texelDegrees(state.sourceW, z);
    var base = 'zoom ' + z.toFixed(2) + '×';
    if (!state.sourceW) return base + ' · source size unknown until one is applied';
    return base + ' · ' + state.sourceW + '×' + (state.sourceH || '?') + ' source · texel '
      + d.toFixed(3) + '°' + (texelsVisible(state.sourceW, z) ? ' — pixels show' : ' — smooth');
  }

  function render() {
    if (!panel) return;
    var rows = library.map(function (i) {
      var k = kindOfItem(i);
      var ok = canDecode(k);
      var on = (i.url === state.applied);
      return '<div class="df-row' + (on ? ' on' : '') + (ok ? '' : ' dim') + '" data-url="'
        + encodeURI(i.url) + '" data-kind="' + k + '"'
        + (ok ? '' : ' title="' + whyNot(k) + '"') + '>'
        + '<span class="df-tag">' + (i.source === 'library' ? '◈' : '↑') + ' ' + k.toUpperCase() + '</span>'
        + '<span class="df-nm">' + String(i.name || i.url).replace(/[<>&]/g, '') + '</span>'
        + '<span class="df-tag">' + (ok ? prettyBytes(i.size) : 'n/a') + '</span></div>';
    }).join('');
    panel.innerHTML =
      '<h4>ENVIRONMENT · HDRI</h4>'
      + '<div class="df-drop" id="df-hdri-drop">'
      + (state.uploading ? 'uploading ' + state.uploading + '…'
          : 'drop a <b>.hdr</b>, <b>.exr</b> or <b>video</b> here, or tap to choose<br><span class="df-tag">up to '
            + prettyBytes(MAX_UPLOAD) + '</span>')
      + '</div>'
      + '<input type="file" id="df-hdri-file" accept=".hdr,.exr,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mov" style="display:none">'
      + (state.error ? '<div class="df-err">⚠ ' + String(state.error).replace(/[<>&]/g, '') + '</div>' : '')
      + (state.kind === 'video' && state.sourceW
          ? (function () { var n = equirectAspectNote(state.sourceW, state.sourceH);
              return n ? '<div class="df-note">⚠ ' + n + '</div>' : ''; })()
          : '')
      + '<h4 style="margin-top:12px">LIGHT THE CRAFT WITH IT</h4>'
      + (state.kind === 'video'
          ? '<div class="df-note">a video drives the SKY only — lighting needs a still, because a PMREM '
            + 'costs ~1.3 s and a moving sky would need one per frame</div>'
          : '<label><input type="checkbox" id="df-hdri-ibl"' + (state.lighting ? ' checked' : '') + '>'
            + '<span>image-based lighting <span class="df-tag">PBR hulls</span></span></label>')
      + '<label><input type="checkbox" id="df-hdri-sky"' + (state.asSky ? ' checked' : '') + '>'
      + '<span>replace the sky <span class="df-tag">hides 9,096 real stars</span></span></label>'
      + '<div class="df-note" id="df-hdri-intlab">intensity ' + clampIntensity(state.intensity).toFixed(2) + '</div>'
      + '<input type="range" id="df-hdri-int" min="0" max="4" step="0.05" value="'
      + clampIntensity(state.intensity) + '">'
      // ── ZOOM ──────────────────────────────────────────────────────────────────────────────────
      + '<h4 style="margin-top:12px">ZOOM &amp; PIXEL SIZE</h4>'
      + '<div class="df-note" id="df-hdri-zlab">' + zoomLabel() + '</div>'
      + '<input type="range" id="df-hdri-zoom" min="0.25" max="16" step="0.05" value="'
      + clampZoom(state.zoom) + '">'
      + '<div class="df-note">pan across ' + Math.round(state.panU * 100) + '% · up '
      + Math.round(state.panV * 100) + '%</div>'
      + '<div class="df-pans">'
      + '<input type="range" id="df-hdri-panu" min="0" max="1" step="0.005" value="' + state.panU + '">'
      + '<input type="range" id="df-hdri-panv" min="0" max="1" step="0.005" value="' + state.panV + '">'
      + '</div>'
      + '<label><input type="checkbox" id="df-hdri-crisp"' + (state.crisp ? ' checked' : '') + '>'
      + '<span>crisp pixels <span class="df-tag">nearest, not blurred</span></span></label>'
      + '<div class="df-row" id="df-hdri-zreset" style="justify-content:center">⟲ reset zoom</div>'
      + (state.applied
          ? '<div class="df-note">on: ' + String(state.applied).split('/').pop().replace(/[<>&]/g, '')
            + (state.pmremMs != null ? ' · PMREM ' + state.pmremMs + ' ms' : '') + '</div>'
            + '<div class="df-row" id="df-hdri-clear" style="justify-content:center">✕ remove</div>'
          : '')
      + '<h4 style="margin-top:10px">ON THE BOX</h4>' + (rows || '<div class="df-note">nothing yet</div>');

    var f = panel.querySelector('#df-hdri-file');
    panel.querySelector('#df-hdri-drop').onclick = function () { f.click(); };
    f.onchange = function () { if (f.files && f.files[0]) upload(f.files[0]); };
    var ibl = panel.querySelector('#df-hdri-ibl');
    if (ibl) ibl.onchange = function () { state.lighting = this.checked; mount(); save(); };
    panel.querySelector('#df-hdri-sky').onchange = function () {
      state.asSky = this.checked; mount(); save();
    };
    panel.querySelector('#df-hdri-int').oninput = function () {
      state.intensity = clampIntensity(this.value); applyIntensity();
      var n = panel.querySelector('.df-note'); if (n) n.textContent = 'intensity ' + state.intensity.toFixed(2);
      save();
    };
    var zs = panel.querySelector('#df-hdri-zoom');
    if (zs) zs.oninput = function () {
      state.zoom = clampZoom(this.value); applyZoom(); save();
      var l = panel.querySelector('#df-hdri-zlab'); if (l) l.textContent = zoomLabel();
    };
    var pu = panel.querySelector('#df-hdri-panu');
    if (pu) pu.oninput = function () { state.panU = +this.value; applyZoom(); save(); };
    var pv = panel.querySelector('#df-hdri-panv');
    if (pv) pv.oninput = function () { state.panV = +this.value; applyZoom(); save(); };
    var cr = panel.querySelector('#df-hdri-crisp');
    if (cr) cr.onchange = function () {
      state.crisp = this.checked; applyZoom(); save();
      var l = panel.querySelector('#df-hdri-zlab'); if (l) l.textContent = zoomLabel();
    };
    var zr = panel.querySelector('#df-hdri-zreset');
    if (zr) zr.onclick = function () {
      state.zoom = 1; state.panU = 0.5; state.panV = 0.5; applyZoom(); save(); render();
    };
    var cl = panel.querySelector('#df-hdri-clear');
    if (cl) cl.onclick = clear;
    [].forEach.call(panel.querySelectorAll('.df-row[data-url]'), function (r) {
      r.onclick = function () {
        var k = r.getAttribute('data-kind');
        if (!canDecode(k)) { state.error = whyNot(k); render(); return; }
        apply(decodeURI(r.getAttribute('data-url')), k);
      };
    });
  }

  function build() {
    var st = document.createElement('style'); st.textContent = css(); document.head.appendChild(st);
    panel = document.createElement('div'); panel.id = 'df-hdri';
    document.body.appendChild(panel);
    // drag and drop onto the panel, because dragging a 40 MB sky onto a page is the natural gesture
    ['dragenter', 'dragover'].forEach(function (ev) {
      panel.addEventListener(ev, function (e) {
        e.preventDefault(); var d = panel.querySelector('#df-hdri-drop'); if (d) d.classList.add('hot');
      });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      panel.addEventListener(ev, function (e) {
        e.preventDefault(); var d = panel.querySelector('#df-hdri-drop'); if (d) d.classList.remove('hot');
      });
    });
    panel.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]);
    });
    render();
  }

  function boot() {
    T = root.THREE;
    if (!T || !root.__dfScene) { if (tries++ < 300) setTimeout(boot, 120); return; }
    build();
    refreshLibrary();

    root.__fieldHdri = {
      open: function (want) {
        var on = (want == null) ? !panel.classList.contains('on') : !!want;
        // ── ONE BOTTOM OVERLAY AT A TIME ON A PHONE ──────────────────────────────────────────
        // Master's own screenshot showed the fault my audit missed: the sheet and this panel were both open,
        // both anchored to the bottom of a 390 px screen, and the panel covered the sheet's rate row with
        // "1 wk/s" poking out at the edge. Each measured as fitting, because each fits on its own — the
        // collision only exists between them. So on a phone, opening this closes the sheet.
        if (on && root.__fieldMobile && root.__fieldMobile.isPhone()) {
          try { root.__fieldMobile.toggleSheet(false); } catch (e) {}
        }
        // and the cockpit, which is also bottom-anchored — guarded here as well as there, so neither
        // module depends on the other having been polite
        if (on && root.__fieldCockpit && root.__fieldCockpit.isOpen && root.__fieldCockpit.isOpen()) {
          try { root.__fieldCockpit.open(false); } catch (e) {}
        }
        // AND COMMS. The guard was one-directional: comms closed this panel but this panel never closed
        // comms, so opening HDRI last left BOTH open and overlapping. Measured as two panels carrying the
        // 'on' class at once. Every pair now guards in both directions.
        if (on && root.__fieldComms && root.__fieldComms.isOpen && root.__fieldComms.isOpen()) {
          try { root.__fieldComms.open(false); } catch (e) {}
        }
        panel.classList.toggle('on', on);
        if (on) refreshLibrary();
        var b = document.getElementById('btn-hdri');
        if (b) b.classList.toggle('on', on);
        return on;
      },
      isOpen: function () { return !!(panel && panel.classList.contains('on')); },
      apply: apply,
      clear: clear,
      upload: upload,
      library: function () { return library.slice(); },
      refresh: refreshLibrary,
      setLighting: function (v) { state.lighting = v !== false; mount(); save(); return state.lighting; },
      setAsSky: function (v) { state.asSky = !!v; mount(); save(); return state.asSky; },
      setZoom: function (v) {
        state.zoom = clampZoom(v);
        applyZoom(); save(); render();
        return { zoom: state.zoom, repeat: repeatForZoom(state.zoom),
          texelDeg: texelDegrees(state.sourceW, state.zoom),
          pixelsShow: texelsVisible(state.sourceW, state.zoom) };
      },
      setPan: function (u, v) {
        if (u != null) state.panU = Math.max(0, Math.min(1, +u));
        if (v != null) state.panV = Math.max(0, Math.min(1, +v));
        applyZoom(); save(); render();
        return { panU: state.panU, panV: state.panV };
      },
      setCrisp: function (v) { state.crisp = !!v; applyZoom(); save(); render(); return state.crisp; },
      // everything the zoom does, measured from the LIVE texture rather than from the state object
      videoReport: function () {
        var v = current.video;
        if (!v) return null;
        // read the intrinsic size from the LIVE element: videoWidth is only populated once metadata has
        // arrived, so a value cached at load time can be null when the answer is known moments later
        if (state.kind === 'video' && v.videoWidth > 0) {
          state.sourceW = v.videoWidth; state.sourceH = v.videoHeight;
        }
        return { src: (v.currentSrc || v.src || '').split('/').pop(),
          paused: v.paused, readyState: v.readyState, muted: v.muted, loop: v.loop,
          size: [v.videoWidth || null, v.videoHeight || null],
          currentTime: +(v.currentTime || 0).toFixed(2),
          shouldPlay: videoShouldPlay(state.kind, state.asSky, !document.hidden),
          hasPicture: videoHasPicture(v.videoWidth, v.videoHeight),
          aspectNote: equirectAspectNote(v.videoWidth, v.videoHeight),
          drivesLightingToo: !videoIsSkyOnly(state.kind) };
      },
      zoomReport: function () {
        var t = current.domeTex;
        return { zoom: clampZoom(state.zoom), crisp: state.crisp,
          sourceW: state.sourceW, sourceH: state.sourceH,
          texelDeg: state.sourceW ? +texelDegrees(state.sourceW, state.zoom).toFixed(4) : null,
          pixelsShow: texelsVisible(state.sourceW, state.zoom),
          liveRepeat: t ? [+t.repeat.x.toFixed(4), +t.repeat.y.toFixed(4)] : null,
          liveOffset: t ? [+t.offset.x.toFixed(4), +t.offset.y.toFixed(4)] : null,
          liveMagFilter: t ? (t.magFilter === T.NearestFilter ? 'Nearest' : 'Linear') : null,
          domeVisible: !!(current.dome && current.dome.visible),
          domeRadiusUnits: current.dome ? +(DOME_R * current.dome.scale.x).toFixed(1) : null };
      },
      setIntensity: function (v) {
        state.intensity = clampIntensity(v); applyIntensity(); save(); render();
        return state.intensity;
      },
      state: function () {
        var scene = root.__dfScene;
        return { applied: state.applied, kind: state.kind, lighting: state.lighting, asSky: state.asSky,
          intensity: clampIntensity(state.intensity), pmremMs: state.pmremMs, error: state.error,
          sceneEnvironmentSet: !!(scene && scene.environment),
          sceneBackgroundSet: !!(scene && scene.background),
          starDomeVisible: (function () {
            try { var p = root.__fieldStars && root.__fieldStars.points(); return p ? p.visible : null; }
            catch (e) { return null; }
          })(),
          libraryCount: library.length };
      }
    };

    document.addEventListener('visibilitychange', syncVideo);

    // THE DOME RIDES THE CAMERA, so it has no reachable distance — the star dome's own reasoning. Cheap:
    // one position copy and, on a rung change, a refit. No per-frame texture work.
    var prevTick = root.__dfTick;
    var lastRung = null;
    root.__dfTick = function (dt, nowMs) {
      if (prevTick) prevTick(dt, nowMs);
      if (!current.dome || !current.dome.visible) return;
      var cam = root.__dfCam;
      if (cam) current.dome.position.copy(cam.position);
      var r = root.__dfRung || 'system';
      if (r !== lastRung) { lastRung = r; fitDome(); }
    };

    // restore the last choice, so a sky survives a reload
    var s = saved();
    if (s && s.url) {
      state.lighting = s.lighting !== false;
      state.asSky = !!s.asSky;
      state.intensity = clampIntensity(s.intensity);
      apply(s.url, s.kind);
    }
    console.log('[field-hdri] ready — upload or pick an HDRI to light the field');
  }

  boot();
})(typeof window !== 'undefined' ? window : globalThis);
