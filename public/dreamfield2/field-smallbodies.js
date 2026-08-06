/* ══════════════════════════════════════════════════════════════
   field-smallbodies.js — ☄ THE BELT AND THE SHOWERS.
   Master asked for "floating meteors" and "shooting stars". Both exist for real, and they are different
   things, so they are built from different data.

   ── FLOATING METEORS = THE ASTEROID BELT ─────────────────────────────────────────────────────
   Real rocks on real orbits between Mars and Jupiter. Six are named with their published elements —
   Ceres, Vesta, Pallas, Hygiea, Juno and the near-Earth Eros for contrast — and the rest of the
   population is SAMPLED from the belt's measured shape: semi-major axes 2.06–3.28 AU, eccentricities
   around 0.14, inclinations around 10°.
   THE STRUCTURE THAT MATTERS: the KIRKWOOD GAPS. The belt is not a smooth ring — it has cleared lanes at
   2.06, 2.50, 2.82, 2.96 and 3.27 AU, where an asteroid's period would be a simple fraction of Jupiter's
   (4:1, 3:1, 5:2, 7:3, 2:1) and repeated tugs throw it out. Those gaps are computed from Jupiter's own
   period here, not typed in as positions, so they land where resonance puts them.

   ── SHOOTING STARS = METEOR SHOWERS ──────────────────────────────────────────────────────────
   A shooting star is not a rock drifting in space; it is a grain of comet debris burning up in an
   atmosphere at 40-70 km/s. So these are drawn where they actually happen — as streaks entering Earth's
   air — and they come from the RADIANT of whichever shower is genuinely active on the simulated date:
   eight published showers with their real radiant coordinates, activity windows, peak dates and ZHR
   (zenithal hourly rate). On a quiet date you see almost nothing, which is correct; in mid-August the
   Perseids pour out of Perseus at 100 an hour.

   Exposes window.__fieldSmallBodies. Node self-test: `node public/dreamfield2/field-smallbodies.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── NAMED ASTEROIDS, published orbital elements (JPL SBDB) ──────────────────────────────────
  var NAMED = [
    { name: '1 Ceres',    aAU: 2.7658, ecc: 0.0785, incDeg: 10.59, radiusKm: 469.7, colour: 0x9a958c },
    { name: '4 Vesta',    aAU: 2.3617, ecc: 0.0887, incDeg: 7.14,  radiusKm: 262.7, colour: 0xa8a094 },
    { name: '2 Pallas',   aAU: 2.7727, ecc: 0.2313, incDeg: 34.83, radiusKm: 256.0, colour: 0x8e9296 },
    { name: '10 Hygiea',  aAU: 3.1415, ecc: 0.1125, incDeg: 3.83,  radiusKm: 216.5, colour: 0x76736e },
    { name: '3 Juno',     aAU: 2.6702, ecc: 0.2563, incDeg: 12.99, radiusKm: 116.0, colour: 0xa3968a },
    { name: '433 Eros',   aAU: 1.4580, ecc: 0.2229, incDeg: 10.83, radiusKm: 8.4,   colour: 0xb6a68f }
  ];

  // ── METEOR SHOWERS, published radiants and rates (IMO) ──────────────────────────────────────
  // radiant in J2000 RA/Dec, activity window and peak as day-of-year, zhr at maximum, and the parent body.
  var SHOWERS = [
    { name: 'Quadrantids',   raDeg: 230, decDeg: 49,  peakDoy: 3,   startDoy: 1,   endDoy: 10,  zhr: 110, parent: '2003 EH1',            speedKmS: 41 },
    { name: 'Lyrids',        raDeg: 271, decDeg: 34,  peakDoy: 112, startDoy: 106, endDoy: 115, zhr: 18,  parent: 'C/1861 G1 Thatcher',  speedKmS: 49 },
    { name: 'Eta Aquariids', raDeg: 338, decDeg: -1,  peakDoy: 126, startDoy: 109, endDoy: 148, zhr: 50,  parent: '1P/Halley',           speedKmS: 66 },
    { name: 'Perseids',      raDeg: 46,  decDeg: 58,  peakDoy: 224, startDoy: 198, endDoy: 236, zhr: 100, parent: '109P/Swift-Tuttle',   speedKmS: 59 },
    { name: 'Orionids',      raDeg: 95,  decDeg: 16,  peakDoy: 294, startDoy: 275, endDoy: 311, zhr: 20,  parent: '1P/Halley',           speedKmS: 66 },
    { name: 'Taurids',       raDeg: 58,  decDeg: 22,  peakDoy: 309, startDoy: 280, endDoy: 340, zhr: 5,   parent: '2P/Encke',            speedKmS: 27 },
    { name: 'Leonids',       raDeg: 152, decDeg: 22,  peakDoy: 321, startDoy: 300, endDoy: 335, zhr: 15,  parent: '55P/Tempel-Tuttle',   speedKmS: 71 },
    { name: 'Geminids',      raDeg: 112, decDeg: 33,  peakDoy: 348, startDoy: 337, endDoy: 352, zhr: 120, parent: '3200 Phaethon',       speedKmS: 35 }
  ];

  var JUPITER_A_AU = 5.2029, JUPITER_PERIOD_YR = 11.862;

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  // Where a mean-motion resonance with Jupiter falls, in AU. n:m means the asteroid completes n orbits
  // while Jupiter completes m, so its period is (m/n) of Jupiter's and Kepler gives the distance.
  function resonanceAU(n, m) {
    var periodYr = JUPITER_PERIOD_YR * (m / n);
    return Math.pow(periodYr * periodYr, 1 / 3);      // a³ = T² in AU and years
  }
  // How strongly the belt is depleted at a given distance: a product of dips at each real resonance.
  function kirkwoodDepletion(aAU) {
    var gaps = [[4, 1], [3, 1], [5, 2], [7, 3], [2, 1]];
    var keep = 1;
    for (var i = 0; i < gaps.length; i++) {
      var g = resonanceAU(gaps[i][0], gaps[i][1]);
      var w = 0.018 + 0.012 * (i === 1 ? 1 : 0);      // the 3:1 gap is the widest
      keep *= 1 - 0.92 * Math.exp(-Math.pow((aAU - g) / w, 2));
    }
    return keep;
  }
  // Day of year, 1-366.
  function dayOfYear(date) {
    var start = Date.UTC(date.getUTCFullYear(), 0, 1);
    return Math.floor((date.getTime() - start) / 86400000) + 1;
  }
  // The rate of a shower on a given date: zero outside its window, peaking at its maximum. A gaussian in
  // days, which is what the observed profiles look like.
  function showerRate(shower, date) {
    var d = dayOfYear(date);
    if (d < shower.startDoy || d > shower.endDoy) return 0;
    var width = Math.max(1.5, (shower.endDoy - shower.startDoy) / 5);
    return shower.zhr * Math.exp(-Math.pow((d - shower.peakDoy) / width, 2));
  }
  // Which shower is strongest right now, and how strong.
  function activeShower(date) {
    var best = null, bestRate = 0;
    for (var i = 0; i < SHOWERS.length; i++) {
      var r = showerRate(SHOWERS[i], date);
      if (r > bestRate) { bestRate = r; best = SHOWERS[i]; }
    }
    return best ? { shower: best, zhrNow: +bestRate.toFixed(1) } : null;
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    // THE KIRKWOOD GAPS must land where resonance puts them, not where I might have typed them
    A(Math.abs(resonanceAU(4, 1) - 2.064) < 0.01, 'the 4:1 resonance is at 2.06 AU (got ' + resonanceAU(4, 1).toFixed(3) + ')');
    A(Math.abs(resonanceAU(3, 1) - 2.501) < 0.01, 'the 3:1 gap is at 2.50 AU (got ' + resonanceAU(3, 1).toFixed(3) + ')');
    A(Math.abs(resonanceAU(5, 2) - 2.824) < 0.02, 'the 5:2 gap is at 2.82 AU (got ' + resonanceAU(5, 2).toFixed(3) + ')');
    A(Math.abs(resonanceAU(7, 3) - 2.957) < 0.02, 'the 7:3 gap is at 2.96 AU (got ' + resonanceAU(7, 3).toFixed(3) + ')');
    A(Math.abs(resonanceAU(2, 1) - 3.278) < 0.02, 'the 2:1 gap is at 3.28 AU (got ' + resonanceAU(2, 1).toFixed(3) + ')');
    A(kirkwoodDepletion(2.501) < 0.15, 'the belt is nearly empty AT the 3:1 gap');
    A(kirkwoodDepletion(2.70) > 0.85, '…and full between gaps');
    A(kirkwoodDepletion(2.824) < 0.2, 'the 5:2 gap is depleted too');
    // named asteroids must actually sit in the belt (Eros excepted — it is a near-Earth object)
    NAMED.forEach(function (n) {
      if (n.name.indexOf('Eros') >= 0) { A(n.aAU < 2.0, 'Eros is a NEAR-EARTH asteroid, inside the belt'); return; }
      A(n.aAU > 2.0 && n.aAU < 3.3, n.name + ' lies in the main belt at ' + n.aAU + ' AU');
    });
    A(NAMED[0].radiusKm > NAMED[1].radiusKm, 'Ceres is the largest of them');
    A(Math.abs(NAMED[0].radiusKm - 469.7) < 0.1, "Ceres's radius is 469.7 km");
    // SHOWERS: dates and rates
    A(dayOfYear(new Date(Date.UTC(2026, 0, 1))) === 1, 'January 1 is day 1');
    A(dayOfYear(new Date(Date.UTC(2026, 7, 12))) === 224, 'August 12 is day 224 — the Perseid peak');
    var perseids = SHOWERS.filter(function (s) { return s.name === 'Perseids'; })[0];
    A(Math.abs(showerRate(perseids, new Date(Date.UTC(2026, 7, 12))) - 100) < 1, 'the Perseids peak at ZHR 100');
    A(showerRate(perseids, new Date(Date.UTC(2026, 2, 1))) === 0, '…and are silent in March');
    A(showerRate(perseids, new Date(Date.UTC(2026, 6, 31))) > 0, '…but already running in late July');
    var aug = activeShower(new Date(Date.UTC(2026, 7, 12)));
    A(aug && aug.shower.name === 'Perseids', 'on August 12 the Perseids are the strongest shower');
    var dec = activeShower(new Date(Date.UTC(2026, 11, 14)));
    A(dec && dec.shower.name === 'Geminids', 'on December 14 it is the Geminids');
    var mar = activeShower(new Date(Date.UTC(2026, 2, 10)));
    A(!mar, 'in mid-March no major shower is active — and nothing should be drawn');
    A(perseids.speedKmS === 59, 'Perseid meteors arrive at 59 km/s');
    A(SHOWERS.filter(function (s) { return s.parent === '1P/Halley'; }).length === 2,
      "Halley's comet feeds TWO showers — the Eta Aquariids and the Orionids");
    console.log(ok ? '🟢 field-smallbodies core PASS' : '🔴 field-smallbodies core FAIL');
    if (typeof module !== 'undefined') module.exports = { NAMED: NAMED, SHOWERS: SHOWERS, rng: rng,
      resonanceAU: resonanceAU, kirkwoodDepletion: kirkwoodDepletion, dayOfYear: dayOfYear,
      showerRate: showerRate, activeShower: activeShower };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var T = null, C = null, built = false, tries = 0;
  var belt = null, beltData = [], named = [], meteors = null, meteorState = [];
  var BELT_COUNT = 9000;
  var status = { belt: 0, named: 0, activeShower: null, zhrNow: 0 };

  function buildBelt() {
    var gen = rng(20260731);
    var pos = new Float32Array(BELT_COUNT * 3), col = new Float32Array(BELT_COUNT * 3), siz = new Float32Array(BELT_COUNT);
    var orb = new Float32Array(BELT_COUNT * 3);        // a, initial angle, inclination
    var n = 0, guard = 0;
    while (n < BELT_COUNT && guard++ < BELT_COUNT * 60) {
      var a = 2.06 + gen() * (3.28 - 2.06);
      // rejection-sample against the real resonance structure, so the gaps ARE the gaps
      if (gen() > kirkwoodDepletion(a)) continue;
      var e = Math.abs(gen() + gen() - 1) * 0.28;
      var inc = Math.abs(gen() + gen() - 1) * 24 * Math.PI / 180;
      var node = gen() * Math.PI * 2, phase = gen() * Math.PI * 2;
      var r = a * (1 - e * Math.cos(phase));
      var x = r * Math.cos(phase + node), y = r * Math.sin(phase + node);
      var i3 = n * 3;
      pos[i3] = x; pos[i3 + 1] = y * Math.sin(inc); pos[i3 + 2] = -y * Math.cos(inc);
      // the orbit itself, handed to the shader so 9,000 rocks can move without touching the CPU
      orb[i3] = a; orb[i3 + 1] = phase + node; orb[i3 + 2] = inc;
      var g = 0.45 + gen() * 0.35;
      col[i3] = g * 1.0; col[i3 + 1] = g * 0.93; col[i3 + 2] = g * 0.82;
      siz[n] = 0.9 + gen() * 1.4;
      beltData.push({ a: a, e: e, inc: inc, node: node, phase: phase });
      n++;
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos.subarray(0, n * 3), 3));
    geo.setAttribute('color', new T.BufferAttribute(col.subarray(0, n * 3), 3));
    geo.setAttribute('aSize', new T.BufferAttribute(siz.subarray(0, n), 1));
    geo.setAttribute('aOrbit', new T.BufferAttribute(orb.subarray(0, n * 3), 3));
    var mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, vertexColors: true,
      uniforms: { uYears: { value: 0 } },
      vertexShader: ['attribute float aSize; attribute vec3 aOrbit; uniform float uYears; varying vec3 vC;',
        'void main(){ vC = color;',
        // KEPLER, PER ROCK. a³ = T² in AU and years, so each asteroid carries its own period and the belt
        // shears: the inner edge laps the outer one. That differential motion is the belt's real behaviour
        // and it is what makes it look alive rather than painted on.
        '  float a = aOrbit.x;',
        '  float period = pow(a, 1.5);',
        '  float ang = aOrbit.y + 6.28318530718 * (uYears / period);',
        '  float inc = aOrbit.z;',
        '  float r = length(position);',
        '  vec3 P = vec3(r * cos(ang), r * sin(ang) * sin(inc), -r * sin(ang) * cos(inc));',
        '  vec4 mv = modelViewMatrix * vec4(P, 1.0);',
        // An asteroid is a few hundred km across at best — from 1 AU that is a thousandth of a pixel, so
        // these are MARKERS and the honest thing is to keep them marker-sized. At 26/distance they grew to
        // 9 px when the camera sat inside the belt and the screen filled with what looked like snow.
        '  gl_PointSize = clamp(aSize * 2.2 / max(0.35, -mv.z * 0.28), 0.55, 1.9);',
        '  gl_Position = projectionMatrix * mv; }'].join('\n'),
      fragmentShader: ['varying vec3 vC;',
        'void main(){ vec2 d = gl_PointCoord - 0.5; if (dot(d,d) > 0.25) discard;',
        '  gl_FragColor = vec4(vC, 0.85); }'].join('\n')
    });
    belt = new T.Points(geo, mat);
    belt.name = 'asteroid-belt';
    belt.frustumCulled = false;
    // A Points object's raycast threshold defaults to ONE WORLD UNIT — one AU here — so every ray in the
    // scene "hit" the belt at distance 0 and any click or diagnostic probe was swallowed by it. The belt
    // is scenery, not a click target, so it opts out of raycasting entirely.
    belt.raycast = function () {};
    status.belt = n;
    return belt;
  }

  function buildNamed(group) {
    NAMED.forEach(function (a) {
      // drawn with the same magnification the planets use, so it can be compared with them honestly
      var mag = root.__fieldPlanets ? root.__fieldPlanets.magnify() : 50;
      var rAU = Math.max((a.radiusKm / C.AU_KM) * mag, 0.0016);
      var m = new T.Mesh(new T.SphereGeometry(rAU, 20, 14),
        new T.MeshStandardMaterial({ color: a.colour, roughness: 0.95 }));
      m.name = 'asteroid-' + a.name;
      var r = a.aAU * (1 - a.ecc * 0.3);
      var th = (a.aAU * 7.13) % (Math.PI * 2);
      var inc = a.incDeg * Math.PI / 180;
      m.position.set(r * Math.cos(th), r * Math.sin(th) * Math.sin(inc), -r * Math.sin(th) * Math.cos(inc));
      group.add(m);
      named.push({ data: a, mesh: m });
    });
    status.named = named.length;
  }

  // ── SHOOTING STARS: streaks from the active shower's radiant, at its real rate ────────────────
  var METEOR_MAX = 120;
  function buildMeteors(group) {
    var pos = new Float32Array(METEOR_MAX * 6);          // a line segment each
    var col = new Float32Array(METEOR_MAX * 6);
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    meteors = new T.LineSegments(geo, new T.LineBasicMaterial({ vertexColors: true, transparent: true,
      blending: T.AdditiveBlending, depthWrite: false, opacity: 0.95 }));
    meteors.name = 'shooting-stars';
    meteors.frustumCulled = false;
    for (var i = 0; i < METEOR_MAX; i++) meteorState.push(null);
    group.add(meteors);
  }

  function radiantVector(shower) {
    var ra = shower.raDeg * Math.PI / 180, dec = shower.decDeg * Math.PI / 180, cd = Math.cos(dec);
    return new T.Vector3(cd * Math.cos(ra), Math.sin(dec), -cd * Math.sin(ra));
  }

  function stepMeteors(dt, when, originUnits, sizeUnits) {
    if (!meteors) return;
    var act = activeShower(when);
    status.activeShower = act ? act.shower.name : null;
    status.zhrNow = act ? act.zhrNow : 0;
    var pa = meteors.geometry.attributes.position, ca = meteors.geometry.attributes.color;
    // Spawn rate from the REAL ZHR. Sped up to be watchable and the factor is stated in the caption:
    // 100 an hour is one every 36 seconds, which nobody would wait for on a screen.
    var perSecond = act ? (act.zhrNow / 3600) * 90 : 0;
    for (var i = 0; i < METEOR_MAX; i++) {
      var m = meteorState[i];
      if (!m) {
        if (Math.random() < perSecond * dt / METEOR_MAX * 12) {
          var dir = radiantVector(act.shower);
          // enter from the radiant direction, offset randomly across the sky above the planet
          var jitter = new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.9);
          var start = dir.clone().multiplyScalar(sizeUnits * 2.6).add(jitter.multiplyScalar(sizeUnits * 1.6)).add(originUnits);
          meteorState[i] = { p: start, v: dir.clone().negate().multiplyScalar(sizeUnits * (0.9 + Math.random() * 0.7)), life: 1 };
        }
      } else {
        m.p.addScaledVector(m.v, dt);
        m.life -= dt * 1.5;
        if (m.life <= 0) meteorState[i] = null;
      }
      var s = meteorState[i], j = i * 6;
      if (!s) {
        pa.array[j] = pa.array[j + 3] = 0; pa.array[j + 1] = pa.array[j + 4] = 0; pa.array[j + 2] = pa.array[j + 5] = 0;
        ca.array[j] = ca.array[j + 1] = ca.array[j + 2] = 0;
        ca.array[j + 3] = ca.array[j + 4] = ca.array[j + 5] = 0;
      } else {
        var tail = s.p.clone().addScaledVector(s.v, -0.16);
        pa.array[j] = s.p.x; pa.array[j + 1] = s.p.y; pa.array[j + 2] = s.p.z;
        pa.array[j + 3] = tail.x; pa.array[j + 4] = tail.y; pa.array[j + 5] = tail.z;
        var b = Math.max(0, s.life);
        ca.array[j] = b; ca.array[j + 1] = b * 0.94; ca.array[j + 2] = b * 0.78;
        ca.array[j + 3] = 0; ca.array[j + 4] = 0; ca.array[j + 5] = 0;
      }
    }
    pa.needsUpdate = true; ca.needsUpdate = true;
  }

  function boot() {
    if (built) return;
    T = root.THREE; C = root.FieldPlanetsCore;
    var frames = root.__dfFrames;
    if (!T || !C || !frames || !root.__fieldPlanets) { if (tries++ < 400) setTimeout(boot, 150); return; }
    built = true;

    var group = new T.Group(); group.name = 'small-bodies';
    group.add(buildBelt());
    buildNamed(group);
    buildMeteors(group);
    frames.system.add(group);

    var prev = root.__dfTick;
    root.__dfTick = function (dt, nowMs) {
      if (prev) prev(dt, nowMs);
      var when = root.__fieldPlanets.placedTime();
      // drive the belt from the same clock the planets use, in years since J2000
      if (belt) belt.material.uniforms.uYears.value = (when.getTime() - 946728000000) / (365.25 * 86400000);
      // shooting stars happen at a PLANET, so they are anchored on Earth
      var earth = root.__fieldPlanets.group.getObjectByName('planet-earth');
      stepMeteors(dt, when, earth ? earth.position : new T.Vector3(), 0.06);
    };

    root.__fieldSmallBodies = {
      group: group, belt: belt,
      status: function () { return JSON.parse(JSON.stringify(status)); },
      showers: function () { return SHOWERS.map(function (s) { return s.name; }); },
      activeShower: function (when) { return activeShower(when || new Date()); },
      // where the gaps are, derived rather than typed
      kirkwoodGaps: function () {
        return [[4, 1], [3, 1], [5, 2], [7, 3], [2, 1]].map(function (g) {
          return { resonance: g[0] + ':' + g[1], aAU: +resonanceAU(g[0], g[1]).toFixed(3) };
        });
      },
      caption: function () {
        var a = activeShower(root.__fieldPlanets ? root.__fieldPlanets.placedTime() : new Date());
        return '☄ ' + status.belt.toLocaleString() + ' belt asteroids with the real Kirkwood gaps (sampled '
          + 'from the measured distribution) + ' + status.named + ' named with published elements · '
          + (a ? ('shooting stars: ' + a.shower.name + ' from its real radiant, ZHR ' + a.zhrNow
                  + ' — spawn rate ×90 so they are watchable')
               : 'no major shower active on this date, so no shooting stars');
      }
    };
    console.log('[field-smallbodies] ' + root.__fieldSmallBodies.caption());
  }

  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
