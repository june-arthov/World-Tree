/* dreamfield1-graticule.js — the altitude GRATICULE: where you are, relative to Earth, as tone.
 *
 * The anti-"lost in space" spine. Space is isotropic (no up, no down, no landmarks) — lost is the
 * DEFAULT. This module makes Earth the permanent reference: a ladder of named altitude BANDS from
 * sea level to far out, each a musical note, so position becomes TONE (you can hear where you are)
 * and a build-tier HUD shows it as a ruler with a live distance readout.
 *
 * The bands are the same ladder the field-shells octave already plays, made continuous + nameable:
 *
 *   0 km        C2  65.41  the living Earth — weather · sea · breath
 *   100 km      G2  98.00  Kármán line — space begins
 *   400 km      C3 130.81  low orbit — face against glass
 *   6,371 km    G3 196.00  THE MARBLE BAND — Earth fills half the view · HOME  (the spawn sweet spot)
 *   35,786 km   C4 261.63  geostationary — Earth is a coin
 *   384,400 km  G4 392.00  the Moon's orbit — Earth is a bright marble
 *   1,000,000 km C5 523.25 far out — Earth is a star
 *
 * A spiral of fifths (C→G→C→G…) — the same "musical octave" the shells already use, so it is an
 * ALIGNMENT, not a new system. Scale law (field-lexicon): 1 unit = 63.71 km, Earth R = 100 units.
 *
 * Pure (node-testable): BANDS, bandFor, toneFor, readout, spawnAt.
 * Node self-test: `node public/dreamfield1/dreamfield1-graticule.js`
 */
(function (root) {
  'use strict';

  var KM_PER_UNIT = 63.71;         // 6371 km / 100 units
  var EARTH_R_KM = 6371;           // mean radius
  var R_UNITS = 100;

  var BANDS = [
    { key: 'ground',    name: 'the living Earth', glyph: '🌍', altKm: 0,        note: 'C2', freq: 65.41,  ch: 'weather · sea · breath' },
    { key: 'karman',    name: 'Kármán line',      glyph: '🌫', altKm: 100,      note: 'G2', freq: 98.00,  ch: 'space begins — the atmosphere ends' },
    { key: 'orbit',     name: 'low orbit',        glyph: '🛰', altKm: 400,      note: 'C3', freq: 130.81, ch: 'face against glass — flat horizon' },
    { key: 'marble',    name: 'the marble band',  glyph: '🜨', altKm: 6371,     note: 'G3', freq: 196.00, ch: 'Earth fills half the view — HOME' },
    { key: 'geo',       name: 'geostationary',    glyph: '📡', altKm: 35786,    note: 'C4', freq: 261.63, ch: 'Earth is a coin' },
    { key: 'cislunar',  name: "the Moon's orbit", glyph: '🌙', altKm: 384400,   note: 'G4', freq: 392.00, ch: 'Earth is a bright marble' },
    { key: 'deep',      name: 'far out',          glyph: '✨', altKm: 1000000,  note: 'C5', freq: 523.25, ch: 'Earth is a star' },
  ];

  function bandFor(altKm) {
    var a = +altKm || 0;
    var b = BANDS[0];
    for (var i = 0; i < BANDS.length; i++) if (a >= BANDS[i].altKm) b = BANDS[i];
    return b;
  }

  // continuous tone: log-glide between band notes (linear near the ground, where log(0) breaks).
  // Rising altitude = rising pitch, always — the "you are here" you can hear without looking.
  function toneFor(altKm) {
    var a = Math.max(0, +altKm || 0);
    if (a <= 0) return BANDS[0].freq;
    for (var i = 1; i < BANDS.length; i++) {
      if (a <= BANDS[i].altKm) {
        var lo = BANDS[i - 1], hi = BANDS[i];
        var t = lo.altKm > 0 ? Math.log(a / lo.altKm) / Math.log(hi.altKm / lo.altKm) : a / hi.altKm;
        return lo.freq * Math.pow(hi.freq / lo.freq, t);
      }
    }
    return BANDS[BANDS.length - 1].freq;
  }

  // the full "you are here" readout in every register a pilot thinks in
  function readout(altKm) {
    var km = +altKm || 0;
    var b = bandFor(km);
    var units = km / KM_PER_UNIT;
    return {
      band: b,
      note: b.note,
      freq: +toneFor(km).toFixed(2),
      altKm: km,
      altUnits: +units.toFixed(3),
      distFromCenterKm: km + EARTH_R_KM,
      distFromCenterUnits: +(km + EARTH_R_KM) / KM_PER_UNIT,
      earthRadii: +((km + EARTH_R_KM) / EARTH_R_KM).toFixed(4),
      glyph: b.glyph,
      name: b.name,
      ch: b.ch
    };
  }

  // HOME BEARING — how far are you turned away from facing Earth? 0° = facing home, 180° = Earth
  // directly behind you. The one number that makes "lost" impossible: turn until this reads 0°.
  function bearingToEarth(camPos, camForward, earthCenter) {
    camPos = camPos || { x: 0, y: 0, z: 0 };
    earthCenter = earthCenter || { x: 0, y: 0, z: 0 };
    var tx = earthCenter.x - camPos.x, ty = earthCenter.y - camPos.y, tz = earthCenter.z - camPos.z;
    var len = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (!len) return null;   // at Earth's centre there is no direction home
    var f = camForward || { x: 0, y: 0, z: -1 };
    var fl = Math.sqrt(f.x * f.x + f.y * f.y + f.z * f.z) || 1;
    var dot = (tx * f.x + ty * f.y + tz * f.z) / (len * fl);
    var deg = Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
    return { deg: deg, distUnits: len, facing: deg < 20 };
  }

  // the spawn control: where a named band puts the pilot (altitude above surface)
  function spawnAt(key) {
    var b = null;
    for (var i = 0; i < BANDS.length; i++) if (BANDS[i].key === key) b = BANDS[i];
    if (!b) return null;
    return { key: b.key, name: b.name, altKm: b.altKm, altUnits: b.altKm / KM_PER_UNIT, note: b.note, freq: b.freq };
  }

  var API = { BANDS: BANDS, KM_PER_UNIT: KM_PER_UNIT, EARTH_R_KM: EARTH_R_KM, R_UNITS: R_UNITS,
    bandFor: bandFor, toneFor: toneFor, readout: readout, spawnAt: spawnAt, bearingToEarth: bearingToEarth };

  // ── browser: build-tier altitude ruler + live readout + optional tone ──
  API.mount = function (opts) {
    if (typeof document === 'undefined') return null;
    opts = opts || {};
    var getAltKm = opts.getAltKm || function () { return null; };
    var getCam = opts.getCam || null;
    var onSpawn = opts.onSpawn || function () {};
    var onBandChange = opts.onBandChange || function () {};   // fires when the altitude band changes (HOME reveal, etc.)

    var el = document.createElement('div');
    el.id = 'df1-graticule';
    el.className = 'hudl-panel';
    el.setAttribute('data-tier', 'build');
    el.style.cssText = 'position:fixed;left:10px;top:120px;z-index:46;background:rgba(6,10,18,.88);border:1px solid #24405c;border-radius:10px;padding:8px 10px;color:#7fa8c8;font:10px ui-monospace,monospace;pointer-events:auto;min-width:170px;max-width:210px';
    var rows = BANDS.slice().reverse().map(function (b, idx) {
      return '<div data-band="' + b.key + '" style="display:flex;align-items:center;gap:6px;padding:2px 4px;border-radius:5px;cursor:pointer" title="' + b.ch + '">' +
        '<span style="width:14px">' + b.glyph + '</span>' +
        '<span style="flex:1;color:#9fd0e8">' + b.name + '</span>' +
        '<span style="color:#5a8a9a">' + b.note + '</span></div>';
    }).join('');
    el.innerHTML = '<div style="font-size:9px;letter-spacing:.6px;color:#f5792a;text-transform:uppercase;font-weight:700;margin-bottom:5px">🜨 altitude · graticule</div>' +
      rows +
      '<div id="df1-grat-readout" style="margin-top:6px;padding-top:5px;border-top:1px solid #1c3040;color:#bfe9f5;line-height:1.5">—</div>';
    document.body.appendChild(el);

    var read = el.querySelector('#df1-grat-readout');
    var lastBand = null;
    el.querySelectorAll('[data-band]').forEach(function (r) {
      r.addEventListener('click', function () { onSpawn(this.getAttribute('data-band')); });
    });

    // optional tone — off by default (same gesture-unlock law as the compass audible clouds)
    var actx = null, osc = null, toneOn = false;
    var toneBtn = document.createElement('div');
    toneBtn.style.cssText = 'margin-top:5px;padding:3px 6px;border:1px solid #2b4050;border-radius:6px;cursor:pointer;text-align:center;color:#7fd7c0';
    toneBtn.textContent = '🔊 tone: off';
    toneBtn.addEventListener('click', function () {
      toneOn = !toneOn;
      if (toneOn) {
        try {
          actx = actx || new (root.AudioContext || root.webkitAudioContext)();
          osc = osc || actx.createOscillator(); osc.type = 'sine';
          var g = actx.createGain(); g.gain.value = 0.05; osc.connect(g); g.connect(actx.destination); osc.start();
        } catch (e) { toneOn = false; }
      }
      if (osc) { try { if (!toneOn) { osc.stop(); osc.disconnect(); osc = null; } } catch (e) {} }
      toneBtn.textContent = '🔊 tone: ' + (toneOn ? 'on' : 'off');
    });
    el.appendChild(toneBtn);

    function update() {
      var km = getAltKm();
      if (km == null || !isFinite(km)) { if (read) read.textContent = '—'; return; }
      var r = readout(km);
      if (r.band.key !== lastBand) { lastBand = r.band.key; onBandChange(r.band.key, r); }   // a band crossing is a story beat
      if (read) read.innerHTML = r.glyph + ' <b style="color:#58e6ff">' + r.name + '</b><br>' +
        '<span style="color:#8ab4d8">' + (r.altKm >= 1000 ? (r.altKm / 1000).toFixed(1) + 'k km' : Math.round(r.altKm) + ' km') +
        ' · ' + r.earthRadii + ' R⊕ · ' + r.note + ' (' + r.freq.toFixed(1) + ' Hz)</span>';
      if (getCam) {
        var cp = getCam();
        if (cp && cp.pos && cp.forward) {
          var b = bearingToEarth(cp.pos, cp.forward, cp.earthCenter || { x: 0, y: 0, z: 0 });
          if (b) read.innerHTML += '<br><span style="color:#7fd7c0">🜨 ' + (b.facing ? 'facing home' : Math.round(b.deg) + '° off home') + '</span>';
        }
      }
      // highlight the current band row + glide the tone
      el.querySelectorAll('[data-band]').forEach(function (row) {
        row.style.background = row.getAttribute('data-band') === r.band.key ? 'rgba(0,212,255,.15)' : 'transparent';
      });
      if (toneOn && osc) { try { osc.frequency.setTargetAtTime(r.freq, actx.currentTime, 0.2); } catch (e) {} }
    }

    root.__graticule = { update: update, readout: readout, toneFor: toneFor, spawnAt: spawnAt, bands: BANDS };
    return root.__graticule;
  };

  root.Dreamfield1Graticule = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── self-test ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    assert.strictEqual(BANDS.length, 7, 'seven bands, sea level to far out');
    assert.strictEqual(bandFor(0).key, 'ground');
    assert.strictEqual(bandFor(99).key, 'ground');
    assert.strictEqual(bandFor(100).key, 'karman');
    assert.strictEqual(bandFor(6371).key, 'marble', 'the marble band is the 1R sweet spot');
    assert.strictEqual(bandFor(400000).key, 'cislunar');
    assert.strictEqual(bandFor(5e6).key, 'deep');

    // tone: exact at each band base, monotonic, rising
    assert.ok(Math.abs(toneFor(0) - 65.41) < 0.01, 'ground is C2');
    assert.ok(Math.abs(toneFor(6371) - 196.0) < 0.01, 'the marble band is G3 = 196 Hz — the home tone');
    assert.ok(Math.abs(toneFor(384400) - 392.0) < 0.01, 'the Moon band is G4');
    assert.ok(toneFor(1000) > toneFor(10), 'pitch rises with altitude');
    assert.ok(toneFor(1e6) >= toneFor(384400), 'still rising far out');
    assert.strictEqual(toneFor(-5), toneFor(0), 'below sea level clamps to ground');

    // readout carries every register
    var r = readout(6371);
    assert.strictEqual(r.band.key, 'marble');
    assert.ok(Math.abs(r.altUnits - 100) < 0.01, 'marble band = 100 units altitude');
    assert.ok(Math.abs(r.distFromCenterKm - 12742) < 1, '12,742 km from centre (1 diameter)');
    assert.ok(Math.abs(r.earthRadii - 2) < 0.001, '2 Earth radii from centre');
    assert.strictEqual(readout(-100).band.key, 'ground', 'negative altitude is still ground');

    // spawn control resolves named bands
    var s = spawnAt('marble');
    assert.ok(s && Math.abs(s.altUnits - 100) < 0.01 && s.note === 'G3', 'spawnAt("marble") = 100 units / G3');
    assert.strictEqual(spawnAt('nonsense'), null, 'unknown band refused');

    // home bearing: facing Earth = 0°, away = 180°, sideways = 90°
    var b0 = bearingToEarth({ x: 0, y: 0, z: 100 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 0 });
    assert.ok(b0.deg < 1 && b0.facing, 'facing Earth → ~0°, facing home');
    var b180 = bearingToEarth({ x: 0, y: 0, z: 100 }, { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 0 });
    assert.ok(Math.abs(b180.deg - 180) < 1 && !b180.facing, 'facing away → 180°');
    var b90 = bearingToEarth({ x: 0, y: 0, z: 100 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
    assert.ok(Math.abs(b90.deg - 90) < 1, 'sideways → 90°');
    assert.strictEqual(bearingToEarth({ x: 0, y: 0, z: 0 }, null, { x: 0, y: 0, z: 0 }), null, 'at centre → no bearing');

    console.log('🟢 dreamfield1-graticule PASS — 7 bands C→G spiral, marble=G3/196Hz home, tone rises, readout carries km/units/R⊕, bearing 0°=home 180°=away');
  }
})(typeof window !== 'undefined' ? window : globalThis);
