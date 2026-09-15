/* field-orrery.js — the LIVING ORRERY (bd 2nt, T2 space-game, rnd/SPACE-GAME-UPGRADES.md). The
 * dreamfield already places the Sun + Moon at their TRUE Bali positions for one frozen instant; this
 * makes TIME FLOW. A timewarp control drives a warped clock; every tick we recompute the real
 * ephemeris (window.Celestial — NOAA solar + ELP-2000 lunar) and move the sun light, sun disc + corona,
 * the Moon (its phase follows automatically — MeshStandard lit by the sun), and the sidereal sky
 * rotation. Sun+Moon both span ~0.53°, so at new moon they can ECLIPSE — we detect the alignment and
 * announce it as a crew event (the social hook Kimi/Hermes named: gather for the eclipse).
 *
 *   FieldOrrery.mount(THREE, { refs, skyDir, bali, getSkyGroup, onEclipse })  -> { setRate, dispose }
 *   refs = { sunLight, moonMesh, baliPos, MOON_DIST, SUN_DIST, R }  (window.__orreryRefs)
 *
 * Self-contained, .scape-ui, node-safe stub + pure sep() self-test. Reads window.Celestial; degrades
 * to "no orrery" if the engine or refs are absent (never throws into the scene).
 */
(function (root) {
  'use strict';

  // pure: angular separation (deg) between two az/alt sky points — the eclipse test. Exported.
  function sepDeg(az1, alt1, az2, alt2) {
    var d = Math.PI / 180, a1 = alt1 * d, a2 = alt2 * d, dA = (az1 - az2) * d;
    var c = Math.sin(a1) * Math.sin(a2) + Math.cos(a1) * Math.cos(a2) * Math.cos(dA);
    return Math.acos(Math.max(-1, Math.min(1, c))) / d;
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.FieldOrrery = { mount: function () { return { setRate: function () {}, dispose: function () {} }; }, _sepDeg: sepDeg };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldOrrery;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.ok(sepDeg(90, 30, 90, 30) < 1e-6, 'same point → 0°');
      assert.ok(Math.abs(sepDeg(0, 0, 90, 0) - 90) < 1e-6, '90° apart in az');
      assert.ok(Math.abs(sepDeg(0, 0, 0, 45) - 45) < 1e-6, '45° apart in alt');
      assert.ok(module.exports.mount(null, {}).dispose, 'headless stub');
      console.log('field-orrery self-test: 4/4 OK');
    }
    return;
  }

  // real-seconds per warp step, keyed to human-legible labels
  var RATES = [
    { label: '⏸ real', s: 1 },
    { label: '⏩ 1min/s', s: 60 },
    { label: '⏩⏩ 1hr/s', s: 3600 },
    { label: '⏩⏩⏩ 1day/s', s: 86400 },
    { label: '🌙 1mo/s', s: 86400 * 30 }
  ];

  function mount(THREE, opts) {
    opts = opts || {};
    if (!THREE) return { setRate: function () {}, dispose: function () {} };
    var refs = opts.refs, skyDir = opts.skyDir, bali = opts.bali || { lat: -8.525, lon: 115.256 };
    var Cel = root.Celestial;
    if (!refs || !refs.sunLight || !refs.moonMesh || typeof skyDir !== 'function' || !Cel) {
      return { setRate: function () {}, dispose: function () {} };   // engine/handles absent — stand down
    }
    var getSky = opts.getSkyGroup || function () { return null; };
    var onEclipse = opts.onEclipse || function () {};

    // ── UI: timewarp strip + live clock (charter slot: bottom-center, above the view presets) ──
    var el = document.createElement('div'); el.id = 'orrery'; el.className = 'scape-ui hudl-panel';
    el.style.cssText = 'position:fixed;left:50%;bottom:104px;transform:translateX(-50%);z-index:12;display:flex;gap:6px;align-items:center;'
      + 'background:rgba(6,12,22,.82);border:1px solid #33557755;border-radius:11px;padding:5px 9px;font:10px ui-monospace,monospace;color:#aaccff;backdrop-filter:blur(6px);user-select:none';
    var clock = document.createElement('span'); clock.style.cssText = 'color:#ffd86a;min-width:150px;text-align:center;letter-spacing:.3px';
    el.appendChild(clock);
    var idx = 0, btns = [];
    RATES.forEach(function (r, i) {
      var b = document.createElement('span'); b.textContent = r.label;
      b.style.cssText = 'cursor:pointer;padding:3px 7px;border-radius:7px;border:1px solid transparent';
      b.onclick = function () { setRate(i); };
      el.appendChild(b); btns.push(b);
    });
    function paint() { btns.forEach(function (b, i) { b.style.borderColor = i === idx ? '#ffd86a' : 'transparent'; b.style.color = i === idx ? '#ffe9b0' : '#8fb2d8'; }); }
    document.body.appendChild(el);

    // ── warped clock: warped = base + Σ(realΔ · rate) ──
    var base = Date.now(), warped = base, rate = 1, _lt = base, raf = 0, lastHDRI = 0, wasEclipse = false;
    function setRate(i) { idx = Math.max(0, Math.min(RATES.length - 1, i)); rate = RATES[idx].s; paint(); }
    setRate(0);

    var _sp = new THREE.Vector3();
    function place(mesh, dir, dist) { _sp.copy(refs.baliPos).addScaledVector(dir, dist); mesh.position.copy(_sp); }

    function tick() {
      raf = requestAnimationFrame(tick);
      var now = Date.now(), dt = (now - _lt) / 1000; _lt = now;
      warped += dt * rate * 1000;
      var when = new Date(warped);
      var sun, moon;
      try { sun = Cel.sunData(when, bali.lat, bali.lon); moon = Cel.moonData(when, bali.lat, bali.lon); } catch (e) { return; }

      var sd = skyDir(sun.azimuth, sun.altitude), md = skyDir(moon.azimuth, moon.altitude);
      // sun light + intensity + the disc/corona ride the true direction
      refs.sunLight.position.copy(refs.baliPos).addScaledVector(sd, refs.R * 40);
      refs.sunLight.intensity = sun.altitude > 0 ? 2.4 : 0.05;
      if (root.__sun) place(root.__sun, sd, refs.SUN_DIST);
      if (root.__sunCorona) place(root.__sunCorona, sd, refs.SUN_DIST);
      root.__sunDir = sd;
      // THE MOON — geocentric, at its TRUE range. This line used to read
      //   place(refs.moonMesh, md, refs.MOON_DIST)
      // i.e. Bali's LOCAL sky bearing from Bali's surface point, at a CONSTANT 384,400 km, rewritten every
      // frame — which is why it also silently overrode a correct placement made elsewhere. Measured
      // 2026-07-30 against JPL Horizons: 384,395 km rendered against 397,259 km true (12,900 km too close,
      // never varying, so no perigee/apogee and a constant apparent size) and 0.95° off in direction,
      // because a topocentric bearing was being used as a scene direction. Celestial.moonScenePos supplies
      // the Earth-fixed position from the RA/Dec and varying range celestial.js computes — now verified
      // against Horizons to 0.001° and 11 km. The local bearing is still right for the eclipse test below,
      // which is a Bali-observer question.
      var mgeo = null;
      try { mgeo = Cel.moonScenePos ? Cel.moonScenePos(moon, when, refs.R) : null; } catch (e) { mgeo = null; }
      if (mgeo) refs.moonMesh.position.set(mgeo.x, mgeo.y, mgeo.z);
      else place(refs.moonMesh, md, refs.MOON_DIST);
      // the sidereal sky turns (GMST) — same formula as field-dreams
      var sky = getSky();
      if (sky) { var JD = warped / 86400000 + 2440587.5; var gmst = (((280.46061837 + 360.98564736629 * (JD - 2451545.0)) % 360) + 360) % 360; sky.rotation.y = -gmst * Math.PI / 180; }
      // refresh the sun-HDRI at most ~2 Hz while warping (PMREM is not free)
      if (rate > 1 && root.__fieldSkyEnv && now - lastHDRI > 500) { lastHDRI = now; try { root.__fieldSkyEnv.refresh(); } catch (e) {} }

      // eclipse watch: Sun & Moon within ~0.6° AND both above the horizon → a solar eclipse is on
      var sep = sepDeg(sun.azimuth, sun.altitude, moon.azimuth, moon.altitude);
      var eclipse = sep < 0.6 && sun.altitude > -1 && moon.altitude > -1;
      if (eclipse && !wasEclipse) { try { onEclipse({ sep: sep, when: when }); } catch (e) {} }
      wasEclipse = eclipse;

      clock.textContent = when.toUTCString().slice(5, 22) + ' · ☀' + sun.altitude.toFixed(0) + '° 🌙' + moon.altitude.toFixed(0) + '°'
        + (eclipse ? ' · 🌑 ECLIPSE' : '');
    }
    raf = requestAnimationFrame(tick);

    var api = { setRate: setRate, now: function () { return new Date(warped); }, dispose: function () { try { cancelAnimationFrame(raf); el.remove(); } catch (e) {} } };
    root.__orrery = api; return api;
  }

  root.FieldOrrery = { mount: mount, _sepDeg: sepDeg };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldOrrery;
})(typeof window !== 'undefined' ? window : this);
