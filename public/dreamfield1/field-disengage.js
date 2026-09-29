/* field-disengage.js — Plan 23 P5: FLOATING ORIGIN SWAP / DISENGAGEMENT.
 *
 * When the player travels beyond Earth's influence sphere (~50 R), the camera
 * reparents from earthRoot to solarRoot. earthRoot.position is set to the
 * heliocentric Earth position (from field-planets-core), and other planets
 * become visible and positioned. The zero point shifts from geocentric to
 * heliocentric — a floating origin swap.
 *
 * When the player returns within Earth's influence sphere, reparent back to
 * earthRoot, reset earthRoot.position to (0,0,0).
 *
 * The transition is smooth: no visual jump because the camera's world-space
 * position is preserved across the reparent.
 *
 * Exposes window.__fieldDisengage.
 *   Disengage.tick()  — call from the render loop
 *   Disengage.state() — 'geocentric' | 'heliocentric'
 *   Disengage.threshold — distance in R units (default 50)
 */
;(function (root) {
  'use strict';
  if (typeof window === 'undefined') return;

  var T = root.THREE;
  if (!T) { console.warn('[Disengage] THREE not found'); return; }

  var D2R = Math.PI / 180, R2D = 180 / Math.PI;

  // ── the influence boundary (Hill sphere ≈ 1.5M km = 235 R, but we disengage earlier) ──
  var THRESHOLD_R = 50;     // disengage at 50 Earth radii (~319,000 km)
  var THRESHOLD_RETURN_R = 45;  // re-engage slightly inside to avoid hysteresis

  var state = 'geocentric';  // 'geocentric' | 'heliocentric'
  var earthRoot = null, solarRoot = null, cam = null, dolly = null;
  var planetsCore = null;
  var R = 100;
  var AU_TO_UNITS = 10000;   // 1 AU = 10000 scene units in heliocentric mode
  var built = false;

  function init() {
    earthRoot = root.__earthRoot;
    solarRoot = root.__solarRoot;
    cam = root.__dfCam;
    dolly = root.__dfDolly;
    planetsCore = root.FieldPlanetsCore;
    try { R = (typeof R !== 'undefined') ? R : 100; } catch (e) {}
    if (!earthRoot || !solarRoot || !cam) { setTimeout(init, 500); return; }
    built = true;
    root.__fieldDisengage = api;
    console.log('[Disengage] initialised — threshold ' + THRESHOLD_R + ' R (' + (THRESHOLD_R * 6371 / 1000).toFixed(0) + 'k km)');
  }

  // ── heliocentric Earth position in scene units ──
  function earthHeliocentricPos(when) {
    if (!planetsCore) return new T.Vector3(0, 0, 0);
    var p = planetsCore.heliocentricEcliptic('earth', when || new Date());
    if (!p) return new T.Vector3(0, 0, 0);
    // ecliptic → equatorial (same convention as field-planets-core)
    var e = planetsCore.OBLIQ_J2000 ? planetsCore.OBLIQ_J2000 : 23.4392911;
    var er = e * D2R, c = Math.cos(er), s = Math.sin(er);
    var x = p.x, y = p.y * c - p.z * s, z = p.y * s + p.z * c;
    return new T.Vector3(x * AU_TO_UNITS, y * AU_TO_UNITS, z * AU_TO_UNITS);
  }

  // ── get the camera's distance from earthRoot origin (in R units) ──
  function camDistanceR() {
    if (!cam || !earthRoot) return 0;
    // camera world position
    var wp = new T.Vector3();
    cam.getWorldPosition(wp);
    // earthRoot world position
    var ep = new T.Vector3();
    earthRoot.getWorldPosition(ep);
    return wp.distanceTo(ep) / R;
  }

  // ── reparent the dolly (camera) preserving world transform ──
  function reparentDolly(newParent) {
    if (!dolly || !newParent) return;
    // preserve world position
    var wp = new T.Vector3();
    dolly.getWorldPosition(wp);
    var wq = new T.Quaternion();
    dolly.getWorldQuaternion(wq);
    var ws = new T.Vector3();
    dolly.getWorldScale(ws);

    // detach from current parent
    if (dolly.parent) dolly.parent.remove(dolly);

    // attach to new parent
    newParent.add(dolly);

    // restore world transform (compute inverse parent matrix)
    if (newParent === earthRoot) {
      // earthRoot is at origin in geocentric mode
      dolly.position.copy(wp);
    } else {
      // solarRoot — earthRoot is offset, so dolly local = world - earthRoot offset
      // but in heliocentric mode earthRoot is child of solarRoot, so we need
      // dolly local = solarRoot.worldToLocal(wp)
      var local = new T.Vector3();
      solarRoot.worldToLocal(local.copy(wp));
      dolly.position.copy(local);
    }
    dolly.quaternion.copy(wq);
    dolly.scale.copy(ws);
  }

  // ── tick: check distance and swap frames ──
  function tick() {
    if (!built) return;

    var distR = camDistanceR();

    if (state === 'geocentric' && distR > THRESHOLD_R) {
      // ── DISENGAGE: geocentric → heliocentric ──
      var now = (root.__fieldOrrery && root.__fieldOrrery.now) ? root.__fieldOrrery.now() : new Date();

      // set earthRoot to heliocentric position
      var earthPos = earthHeliocentricPos(now);
      earthRoot.position.copy(earthPos);

      // reparent dolly to solarRoot (preserve world position)
      reparentDolly(solarRoot);

      state = 'heliocentric';
      try { if (root.HUDL && HUDL.toast) HUDL.toast('DISENGAGED — heliocentric frame', 0x58e6ff); } catch (e) {}
      console.log('[Disengage] → heliocentric at ' + distR.toFixed(1) + ' R');
    } else if (state === 'heliocentric' && distR < THRESHOLD_RETURN_R) {
      // ── RE-ENGAGE: heliocentric → geocentric ──
      // reset earthRoot to origin
      earthRoot.position.set(0, 0, 0);

      // reparent dolly back to earthRoot (preserve world position)
      reparentDolly(earthRoot);

      state = 'geocentric';
      try { if (root.HUDL && HUDL.toast) HUDL.toast('RE-ENGAGED — geocentric frame', 0x58e6ff); } catch (e) {}
      console.log('[Disengage] → geocentric at ' + distR.toFixed(1) + ' R');
    }

    // ── in heliocentric mode, keep earthRoot at the current heliocentric position ──
    if (state === 'heliocentric') {
      var now2 = (root.__fieldOrrery && root.__fieldOrrery.now) ? root.__fieldOrrery.now() : new Date();
      var ep = earthHeliocentricPos(now2);
      earthRoot.position.copy(ep);
    }
  }

  var api = {
    tick: tick,
    state: function () { return state; },
    threshold: THRESHOLD_R,
    isHeliocentric: function () { return state === 'heliocentric'; }
  };

  // self-boot
  init();
})(window);