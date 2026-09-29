/* field-forcefield.js — Plan 23 P4: POSITIONING TENSORS + VOLUMETRIC FORCE FIELDS.
 *
 * Defines a force-field system on earthRoot (the "gravity well" owner). Objects
 * inside earthRoot's influence sphere (Hill sphere boundary ~ 50 R) feel Earth
 * gravity. Each moving object carries {position, velocity, acceleration} in the
 * earthRoot frame, updated each tick by the force field.
 *
 * Forces modelled (honest labels — first-order, not N-body):
 *   • Gravity: g = MU / r² (Newtonian, Earth gravitational parameter MU = 398600.4418 km³/s²)
 *   • Atmospheric drag: exponential density model above Kármán line (100 km)
 *   • Solar radiation pressure: solar flux · cross-section / mass (Cannonball model)
 *
 * Exposes window.__fieldForcefield.
 *   ForceField.register(obj, { mass, crossSection, dragCoeff, solarArea })
 *   ForceField.unregister(obj)
 *   ForceField.tick(dt)  — call from the render loop
 *   ForceField.gravity(lat, altKm) — g at a surface point (for HUD/cockpit)
 */
;(function (root) {
  'use strict';
  if (typeof window === 'undefined') return;

  var T = root.THREE;
  if (!T) { console.warn('[ForceField] THREE not found'); return; }

  // ── Physical constants (same as field-orbits-core.js) ──
  var MU = 398600.4418;        // Earth gravitational parameter, km³/s²
  var RE_KM = 6378.137;       // WGS-84 equatorial radius, km
  var RHO0 = 1.225;            // sea-level air density, kg/m³
  var H_SCALE = 8.5;           // scale height, km (exponential atmosphere)
  var KARMAN_KM = 100;         // Kármán line — drag starts here
  var SOLAR_FLUX = 1361;       // W/m² at 1 AU (solar constant)
  var C_LIGHT = 299792458;     // m/s
  var SUN_DIST_KM = 149597870.7; // 1 AU, km

  var bodies = [];              // registered dynamic objects
  var earthRoot = null;
  var R = 100;                  // scene units per Earth radius

  // ── init: wait for earthRoot ──
  function init() {
    earthRoot = root.__earthRoot;
    if (!earthRoot) { setTimeout(init, 250); return; }
    try { R = (typeof R !== 'undefined') ? R : 100; } catch (e) {}
    root.__fieldForcefield = api;
    console.log('[ForceField] earthRoot acquired — gravity well active');
  }

  // ── register a dynamic body ──
  // obj: THREE.Object3D (must have .position)
  // opts: { mass (kg), crossSection (m², for drag), dragCoeff (default 2.2), solarArea (m², for SRP), enabled (default true) }
  function register(obj, opts) {
    if (!obj || !obj.position) return null;
    opts = opts || {};
    var body = {
      obj: obj,
      mass: opts.mass || 1000,             // kg
      crossSection: opts.crossSection || 10, // m²
      dragCoeff: opts.dragCoeff || 2.2,     // sphere
      solarArea: opts.solarArea || 10,      // m²
      velocity: opts.velocity ? new T.Vector3(opts.velocity.x, opts.velocity.y, opts.velocity.z) : new T.Vector3(),
      acceleration: new T.Vector3(),
      enabled: opts.enabled !== false,
      dragOn: opts.dragOn !== false,
      srpOn: opts.srpOn !== false
    };
    bodies.push(body);
    return body;
  }

  function unregister(obj) {
    for (var i = 0; i < bodies.length; i++) {
      if (bodies[i].obj === obj) { bodies.splice(i, 1); return; }
    }
  }

  // ── scene units → km ──
  function unitsToKm(units) { return units / R * RE_KM; }
  function kmToUnits(km) { return km / RE_KM * R; }

  // ── gravity at a point (scene units from earthRoot origin) → m/s² ──
  function gravityAt(posScene) {
    var rKm = unitsToKm(posScene.length());
    if (rKm < RE_KM) rKm = RE_KM;  // clamp to surface
    var g = MU / (rKm * rKm);       // km/s²
    return g * 1000;                // m/s²
  }

  // ── gravity at lat/alt (for HUD) → m/s² ──
  function gravity(latDeg, altKm) {
    var r = RE_KM + (altKm || 0);
    return (MU / (r * r)) * 1000;  // m/s²
  }

  // ── atmospheric density at altitude (exponential model) → kg/m³ ──
  function densityAt(altKm) {
    if (altKm < 0) altKm = 0;
    if (altKm > 1000) return 0;    // effectively zero above 1000 km
    return RHO0 * Math.exp(-altKm / H_SCALE);
  }

  // ── tick: apply forces to all registered bodies ──
  function tick(dt) {
    if (!earthRoot) return;
    var sunDir = root.__sunDir;
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (!b.enabled) continue;

      var pos = b.obj.position;
      var rUnits = pos.length();
      var rKm = unitsToKm(rUnits);
      if (rKm < RE_KM * 0.5) continue;  // inside Earth — skip

      var altKm = rKm - RE_KM;

      // ── 1. GRAVITY (always, radially inward) ──
      var gKmS2 = MU / (rKm * rKm);  // km/s²
      var gMS2 = gKmS2 * 1000;       // m/s²
      var dir = pos.clone().normalize().negate();  // toward Earth center

      // scene-units acceleration: a_scene = a_ms2 * (R / RE_KM*1000) * dt
      // Actually we work in mixed units: velocity in scene units/sec
      // Convert g (m/s²) to scene units/s²: g_scene = g_ms2 / (RE_KM*1000) * R
      var gScene = gMS2 / (RE_KM * 1000) * R;
      b.acceleration.copy(dir).multiplyScalar(gScene);

      // ── 2. ATMOSPHERIC DRAG (only below Kármán + exponential tail) ──
      if (b.dragOn && altKm < 1000) {
        var rho = densityAt(altKm);  // kg/m³
        if (rho > 1e-10) {
          var vMag = b.velocity.length();  // scene units/sec
          if (vMag > 0.001) {
            // drag force: F = 0.5 * ρ * v² * Cd * A
            // convert velocity to m/s: v_ms = v_scene / R * RE_KM * 1000
            var vMS = vMag / R * RE_KM * 1000;
            var Fdrag = 0.5 * rho * vMS * vMS * b.dragCoeff * b.crossSection;  // N
            var aDrag = Fdrag / b.mass;  // m/s²
            var aDragScene = aDrag / (RE_KM * 1000) * R;  // scene units/s²
            // drag opposes velocity
            var vDir = b.velocity.clone().normalize().negate();
            b.acceleration.add(vDir.multiplyScalar(aDragScene));
          }
        }
      }

      // ── 3. SOLAR RADIATION PRESSURE (only above Kármán) ──
      if (b.srpOn && altKm > KARMAN_KM && sunDir) {
        // SRP: F = (SolarFlux / c) * A
        var pressure = SOLAR_FLUX / C_LIGHT;  // N/m² (~4.56 µPa at 1 AU)
        var Fsrp = pressure * b.solarArea;    // N
        var aSrp = Fsrp / b.mass;             // m/s²
        var aSrpScene = aSrp / (RE_KM * 1000) * R;
        // direction: along sunDir (away from Sun)
        var srpDir = sunDir.clone ? sunDir.clone() : new T.Vector3(sunDir.x, sunDir.y, sunDir.z);
        if (srpDir.normalize) srpDir.normalize();
        else srpDir = new T.Vector3(sunDir.x, sunDir.y, sunDir.z).normalize();
        b.acceleration.add(srpDir.multiplyScalar(aSrpScene));
      }

      // ── integrate (semi-implicit Euler) ──
      b.velocity.add(b.acceleration.clone().multiplyScalar(dt));
      pos.add(b.velocity.clone().multiplyScalar(dt));
    }
  }

  // ── get the velocity of a body (for HUD) ──
  function getVelocity(obj) {
    for (var i = 0; i < bodies.length; i++) {
      if (bodies[i].obj === obj) return bodies[i].velocity;
    }
    return null;
  }

  // ── list all bodies (for debugging) ──
  function list() {
    return bodies.map(function (b) {
      var rKm = unitsToKm(b.obj.position.length());
      return {
        altKm: rKm - RE_KM,
        velocity: b.velocity.length(),
        gravity: gravityAt(b.obj.position),
        mass: b.mass
      };
    });
  }

  var api = {
    register: register,
    unregister: unregister,
    tick: tick,
    gravity: gravity,
    gravityAt: gravityAt,
    densityAt: densityAt,
    getVelocity: getVelocity,
    list: list,
    MU: MU,
    RE_KM: RE_KM
  };

  // self-boot
  init();
})(window);