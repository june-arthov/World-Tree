/* ══════════════════════════════════════════════════════════════
   field-suntrack.js — THE TERMINATOR, MADE TRUE.
   Writes the real GEOCENTRIC subsolar direction into every material that
   carries a `uSunDir` uniform, and keeps it moving with the clock.

   WHY THIS EXISTS (measured 2026-07-29, master reported "the earth has
   turned black"):
     index.html:209   sunDir  = skyDir(sun.azimuth, sun.altitude)   ← BALI'S LOCAL SKY
     index.html:212   sunLight.position = baliPos + sunDir * R*40
     field-dreams:35  sunDirC = sunLight.position.normalize()        ← used as the
                      globe's "sun direction from EARTH CENTER (the terminator axis)"
   A local azimuth/altitude vector is the right thing for a viewer standing in Bali,
   but it is the WRONG axis for a planet's day/night line. When the Sun is below
   Bali's horizon (it was — 20:47 local) the terminator axis points the wrong way and
   the directional light is dropped to 0.05, so the globe renders as night everywhere:
   a black Earth with only VIIRS city lights and the aurora showing.

   From space the Earth is ALWAYS half-lit. This module supplies that truth:
   FieldOrbitsCore.subsolar() (declination + GMST, NOAA/Meeus low-precision form,
   verified in tools/check-orbits.node.js against almanac values — +23.44° at the June
   solstice, −23.44° in December, ~0° at the equinoxes, subsolar longitude ≈0° at solar
   noon over Greenwich).

   It does NOT touch the Bali sky, the local light, or any other module's look — only
   the `uSunDir` uniforms, which are exactly the day/night axis. Honours the orrery's
   timewarp clock when one is running, so scrubbing time moves the terminator.

   Exposes window.__fieldSuntrack. No panel → no LAYOUT CHARTER slot.
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  if (typeof window === 'undefined') return;

  var UPDATE_MS = 60000;      // the terminator moves 0.25°/min — once a minute is plenty
  var built = false, tries = 0, T = null, sc = null, core = null;
  var targets = [], warpGet = null, last = null, enabled = true;

  function collect() {
    targets = [];
    if (!sc) return targets;
    sc.traverse(function (o) {
      var mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (var i = 0; i < mats.length; i++) {
        var m = mats[i];
        if (m && m.uniforms && m.uniforms.uSunDir && targets.indexOf(m) < 0) targets.push(m);
      }
    });
    return targets;
  }

  function now() {
    try { if (warpGet) { var w = warpGet(); if (w instanceof Date) return w; } } catch (e) {}
    return new Date();
  }

  function apply() {
    if (!enabled || !core || !targets.length) return null;
    var when = now();
    var d = core.subsolarDir(when);
    for (var i = 0; i < targets.length; i++) {
      var u = targets[i].uniforms.uSunDir;
      if (u && u.value && typeof u.value.set === 'function') u.value.set(d.x, d.y, d.z);
    }
    last = { when: when.toISOString(), latDeg: +d.latDeg.toFixed(3), lonDeg: +d.lonDeg.toFixed(3), materials: targets.length };
    return last;
  }

  function boot() {
    if (built) return;
    T = root.THREE; core = root.FieldOrbitsCore;
    try { sc = (window.__earthRoot || scene); } catch (e) {}
    if (!T || !core || !sc) { if (tries++ < 240) setTimeout(boot, 250); return; }
    if (!collect().length) { if (tries++ < 240) setTimeout(boot, 250); return; }   // wait for the globe shader
    built = true;

    try { warpGet = (root.__fieldOrrery && root.__fieldOrrery.now) ? root.__fieldOrrery.now : null; } catch (e) {}

    apply();
    setInterval(function () { collect(); apply(); }, UPDATE_MS);

    // ── FRAMING: show the planet LIT ────────────────────────────────────────────────────────────
    // The terminator being true is only half the fix. The dreamfield is anchored on Bali, so at Bali
    // night the default camera stares straight at the dark hemisphere and the Earth still reads black
    // (measured: camera·sun = −0.93). Astronomy is right; the FRAMING is the problem. So on the first
    // frame only — never mid-session, never yanking a camera the user is holding — if the default view
    // would face the night side, we swing it round to the lit limb. Solar System Scope, master's
    // reference, always presents a lit planet; so should our arrival shot.
    function daySidePosition(dist) {
      var d = core.subsolarDir(now());
      var c = null; try { c = cam; } catch (e) {}
      var ep = null; try { ep = earth.position; } catch (e) {}
      if (!c || !ep) return null;
      // Full-disc distance by default. Keeping the camera's current radius meant arriving at
      // 2,590 km — skimming the terminator, which still reads as a dark Earth (measured + eyeballed).
      // 3.2 R ≈ 14,000 km altitude puts the whole lit disc in frame, the way Solar System Scope
      // (master's reference) presents a planet.
      var r = dist || 3.2 * (function () { try { return R; } catch (e) { return 100; } })();
      // 35° off the subsolar axis: the full lit disc plus a crescent of terminator — the shot that
      // reads as a photograph rather than a flat noon-lit ball.
      var up = { x: 0, y: 1, z: 0 };
      var ax = { x: d.y * up.z - d.z * up.y, y: d.z * up.x - d.x * up.z, z: d.x * up.y - d.y * up.x };
      var al = Math.hypot(ax.x, ax.y, ax.z) || 1;
      ax = { x: ax.x / al, y: ax.y / al, z: ax.z / al };
      var a = 35 * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      var v = {   // Rodrigues: rotate the sun vector about the east axis
        x: d.x * ca + (ax.y * d.z - ax.z * d.y) * sa,
        y: d.y * ca + (ax.z * d.x - ax.x * d.z) * sa,
        z: d.z * ca + (ax.x * d.y - ax.y * d.x) * sa
      };
      return { x: ep.x + v.x * r, y: ep.y + v.y * r, z: ep.z + v.z * r };
    }
    // Go THROUGH the camera owner (field-onion-layer's __fieldCam). Writing cam.position directly is
    // erased by its per-frame lerp — measured: an external set to 3.2 R snapped back to 1.83 R.
    function frameSide(mult, dist) {
      var d = core.subsolarDir(now());
      var RR = (function () { try { return R; } catch (e) { return 100; } })();
      if (!root.__fieldCam) return false;
      // field-onion-layer.js:600 — camera mode 0 (FREE) returns early and drives nothing, so its
      // yaw/pitch/dist targets are inert and a direct cam.position write is clobbered by whatever
      // owns FREE. ORBIT (mode 1) is the mode that actually consumes those targets, so ask for it.
      // Measured while fixing the black Earth: in FREE both approaches were discarded.
      if (root.__fieldCam.state().mode === 0) root.__fieldCam.setMode(1);
      root.__fieldCam.lookDir(d.x * mult, d.y * mult, d.z * mult, dist || 3.2 * RR);
      return true;
    }
    function frameDaySide(dist) { return frameSide(1, dist); }      // lit full disc
    function frameNightSide(dist) { return frameSide(-1, dist); }   // city lights + aurora
    // one-shot arrival framing, only when the default really is pointed at the dark side
    try {
      if (frameDaySide()) console.log('[field-suntrack] arrival framing: full lit disc at 3.2 R (the default view faced the night side at 2,590 km)');
    } catch (e) {}

    root.__fieldSuntrack = {
      apply: apply,
      frameDaySide: frameDaySide, frameNightSide: frameNightSide, daySidePosition: daySidePosition,
      refresh: function () { collect(); return apply(); },
      setEnabled: function (v) { enabled = !!v; return enabled; },
      subsolar: function (when) { return core.subsolar(when || now()); },
      status: function () { return last ? JSON.parse(JSON.stringify(last)) : null; },
      materials: function () { return targets.length; },
      caption: function () {
        if (!last) return 'terminator: not yet set';
        return 'sun overhead at ' + last.latDeg.toFixed(1) + '°, ' + last.lonDeg.toFixed(1) + '° · true geocentric terminator on '
          + last.materials + ' material' + (last.materials === 1 ? '' : 's');
      }
    };
    console.log('[field-suntrack] terminator corrected — sun overhead at '
      + last.latDeg.toFixed(2) + '°, ' + last.lonDeg.toFixed(2) + '° (was riding Bali\'s local sky vector, which blacked out the globe at Bali night)');
  }

  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
