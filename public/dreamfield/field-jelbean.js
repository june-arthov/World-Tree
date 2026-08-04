/* ══════════════════════════════════════════════════════════════
   field-jelbean.js — 🫘 THE JELBEAN SHIP, from master's Blender export.

   Master dropped jelbean_ship.glb into /inventory/ and asked me to check it. Read before loading, and it
   holds more than its name suggests:

     glTF 2.0, 17.8 MB · 32 meshes · 33 nodes · 15 materials · 4 images · 25,548 triangles · no animations

   WHAT IS ACTUALLY IN IT, measured per node rather than assumed:
     · THE SHIP — 29 parts at 0.0-4.0 m: BACKBOOSTER, back boosters L/R, backwings L/R, backheadfin,
       EARWING L/R, Ltopwing/Rtopwing, SHOUDLE L/R, tophead, FACE LIP, GLASFACE, SCREENFACE, EYES, mouth,
       DOOR, SEAT, BELLYBUTTON, bellybutonport, SOCKETS…
     · AND A WHOLE SECOND SOLAR SYSTEM: `earth sphre.001` at 13,298 km, `EARTH.002` at 12,496 km, `moon_1`
       at 3,405 km, plus `moon orbit.001` and a 4 m plane carrying an 8K starmap. Its textures are
       starmap-GRID-_8k, earth_diff.jpg and earth_norm.jpg, and those are what make the file 17.8 MB —
       25,548 triangles is nothing.

   SO THE SHIP IS LOADED AND THE REST IS NOT, deliberately. The dreamfield already has an Earth and a Moon
   whose positions, radii and rotations are checked against JPL Horizons (0 km error on the Moon's range,
   0.00° on every planet's spin) and a sky of 9,096 catalogued stars. Dropping a second unverified Earth,
   a second Moon and a painted starmap on top of them would replace measured astronomy with a texture. The
   non-ship nodes are therefore hidden, NOT deleted, and status() lists exactly what was set aside so the
   decision is visible and reversible with showScene(true).

   ANOTHER MEASURED FACT WORTH KNOWING: the file mixes scales by a factor of ~10⁸. The ship is modelled at
   decimetre scale while the Earth beside it is at true astronomical scale, so loaded raw the ship would be
   invisible. It is therefore normalised to a STATED size and the factor is reported.

   MATERIALS, honestly: the export uses KHR_materials_clearcoat, transmission, emissive_strength, specular,
   anisotropy and ior. The vendored r128 loader supports clearcoat and transmission; the other four it
   ignores. So the ship will render slightly flatter than Blender showed — no anisotropic streaks on the
   car paint, no emissive boost on the fixture balls — and that is a loader limitation, not a lost export.

   17.8 MB is not loaded on page open. It is fetched on demand.

   Exposes window.__fieldJelbean. Node self-test: `node public/dreamfield/field-jelbean.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var URL_GLB = '/library-files/1785435987961-jelbean_ship.glb';
  // the nodes that are NOT the ship — a second Earth, a second Moon, its orbit ring and a starmap plane
  var NOT_THE_SHIP = ['earth sphre.001', 'EARTH.002', 'moon_1', 'moon orbit.001', 'Plane.001', 'Symmetry_1.001'];

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // SEPARATE BY SIZE, NOT BY NAME. Matching names was the obvious approach and it FAILED in the browser:
  // three.js sanitises glTF node names, so `back boosters_L` arrives as `back_boosters_L`, `earth sphre.001`
  // is mangled beyond my list, and multi-primitive meshes are renamed `Mesh055`, `Mesh055_1`. The filter
  // matched only `moon_1` and the measured ship size came back as 36,402 km — the file's Earth setting the
  // scale, exactly the failure the split existed to prevent.
  // Size cannot be mangled. The ship's parts are all under 4 m and the scenery is 3,405-13,298 KM, a gap of
  // six orders of magnitude, so one threshold separates them with no ambiguity whatsoever. The name list is
  // kept only as a label for the report.
  var SCENERY_MIN_METRES = 100;
  var CLUSTER_RADIUS_METRES = 200;   // the ship is 4 m across; anything 50× that away is not part of it
  function isSceneryNode(name) {
    return NOT_THE_SHIP.indexOf(String(name || '')) >= 0;
  }
  // the real test: anything this big in a file whose ship is 4 m across is not part of the ship
  function isScenerySize(maxDimensionMetres) {
    return maxDimensionMetres >= SCENERY_MIN_METRES;
  }
  // …AND A SECOND PASS, because size alone was not enough either. After the Earth and Moon were correctly
  // caught by size, the measured ship was still 29,753 km across: a SMALL mesh — the moon's orbit ring —
  // sits a third of the way to the Moon, and a world-space union with it inflates the box just as badly.
  // So the ship is found as a CLUSTER: take the median centre of the small meshes, then keep only those
  // near it. Median rather than mean, because a mean is dragged by exactly the outlier being rejected.
  function median(values) {
    if (!values.length) return 0;
    var v = values.slice().sort(function (a, b) { return a - b; });
    var m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }
  function isInCluster(distanceFromMedian) {
    return distanceFromMedian <= CLUSTER_RADIUS_METRES;
  }
  // Normalise a model of measured size to a target size, and report the factor honestly.
  // ── LANDING, the pure parts ────────────────────────────────────────────────────────────────────
  // Gravity in the rung's units. GM is published in km³/s² and this rung is 1 unit = 1000 km, so
  // GM_units = GM_km / 1000³. At Earth's surface that must come out at 9.8 m/s²; the self-test checks it.
  function gravityUnits(gmKm3) { return gmKm3 / 1e9; }
  function gravityAccel(gmKm3, rUnits) {
    if (!(rUnits > 0)) return 0;
    return gravityUnits(gmKm3) / (rUnits * rUnits);        // units/s²
  }
  // TOUCHDOWN SPEED. Real landers touch down slowly: Apollo's LM at 0.5-1.0 m/s, Curiosity at 0.75,
  // Chang'e-4 under 4. Above the limit the craft does not vanish — it BOUNCES, which is what actually
  // happens (Philae bounced twice off a comet and flew for two hours), losing energy to the impact.
  var TOUCHDOWN_LIMIT_MPS = 5;
  function isSoftLanding(speedMps) { return speedMps <= TOUCHDOWN_LIMIT_MPS; }
  function restitution(speedMps) {
    // faster impacts lose proportionally more: a 5 m/s graze keeps a third, a 50 m/s slam keeps almost none
    return Math.max(0.02, 0.34 * Math.exp(-(speedMps - TOUCHDOWN_LIMIT_MPS) / 26));
  }
  // APOLLO P66's rate-of-descent law, which is why a guided landing is possible at all: hold a descent
  // rate PROPORTIONAL to altitude, so the craft slows as it closes and arrives at nearly zero.
  //
  // The ceiling on that rate is NOT a taste value. A craft may only fall as fast as its own thrust can
  // still stop it: braking from v needs v²/(2·a_net) of altitude, so the feasible rate is
  //     v <= sqrt(2 · a_net · h)      with a_net = a_max − g
  // which is the same suicide-burn bound a real landing burn is planned against. 0.7 of it leaves margin.
  // My first version capped at a made-up 220 m/s and the test showed the consequence plainly: the throttle
  // read 0% the whole way down, because a number pulled from the air has no idea what the craft can do.
  // Above the knee this bound governs and the descent is as fast as the engines allow; below it the
  // proportional term governs and the craft settles. The two cross by themselves.
  function targetDescentMps(altitudeMetres, maxAccelMps2, gravityMps2) {
    if (!(altitudeMetres > 0)) return 0;
    var proportional = altitudeMetres * 0.08;
    var net = (maxAccelMps2 || 0) - (gravityMps2 || 0);
    var stoppable = net > 0 ? 0.7 * Math.sqrt(2 * net * altitudeMetres) : Infinity;
    return Math.max(0.6, Math.min(proportional, stoppable));
  }
  // The throttle that holds that rate. Positive when falling too fast, zero when already slower than target.
  function descentThrottle(speedMps, targetMps, maxAccelMps2, gravityMps2, dt) {
    if (!(maxAccelMps2 > 0)) return 0;
    var excess = speedMps - targetMps;
    if (excess <= 0) return 0;
    // the burn must cancel the excess over the coming second AND hold up against gravity meanwhile
    var need = excess / Math.max(dt, 0.05) * 0.35 + gravityMps2;
    return Math.max(0, Math.min(1, need / maxAccelMps2));
  }
  // Planetocentric latitude of a point, for the ellipsoid radius under it.
  function latitudeOf(x, y, z) {
    var h = Math.sqrt(x * x + z * z);
    return Math.atan2(y, h);
  }

  // ── WHERE A SHIP PARKS WHEN IT ORBITS THE SUN ──────────────────────────────────────────────────
  // Master: put it back where it began, ORBITING THE SUN. Sixty degrees ahead of Earth on Earth's own orbit
  // is the Earth-Sun L4 Lagrange point — a real parking place, not a decorative one: Earth's first known
  // trojan, 2010 TK7, librates around L4. Taking the position by ROTATING Earth's own heliocentric position
  // by 60° means the craft inherits Earth's real distance and real phase, eccentricity included, and its
  // period is Earth's exactly, which is what co-orbital means. Kepler agrees: a = 1 AU gives 1.0000
  // sidereal years against the Sun's published GM.
  var L4_LEAD_DEG = 60;
  function rotateAboutEclipticNormal(pos, deg) {
    // the system frame lays the ecliptic in the XZ plane, so its normal is Y
    var a = deg * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
    return { x: pos.x * c - pos.z * sn, y: pos.y, z: pos.x * sn + pos.z * c };
  }
  function lagrangeL4(earthSystemPos) {
    if (!earthSystemPos) return null;
    return rotateAboutEclipticNormal(earthSystemPos, L4_LEAD_DEG);
  }

  // ── HOW BIG IT IS DRAWN, PER RUNG, EACH STATED ─────────────────────────────────────────────────
  // On the local rung the craft is TRUE scale: 24 m, magnification 1, as master asked for. On the SYSTEM
  // rung that is 1.6e-10 AU and there is no honest size available at all — the planets there are themselves
  // drawn ×50, and a 24 m ship beside a magnified Earth cannot be both visible and proportional. So on that
  // rung it is drawn at a stated fraction of Earth's OWN drawn radius and the factor is REPORTED. This is
  // the same tension the moons rung exists to escape, and it is named here rather than glossed over.
  var SYSTEM_FRACTION_OF_EARTH = 0.30;

  // ── FORMATION GEOMETRY: A CIRCUIT THAT CANNOT FLY THROUGH THE OTHER SHIP ──────────────────────
  // Parking the jelbean 120 m off XELA's beam looked right in a screenshot and was wrong: the jelbean flies
  // a CIRCUIT of radius 4.2 of its own spans, which is 2.19 of XELA's, while the standoff is only 2.61 and
  // their hulls account for 0.76 between them. Clearance: MINUS 0.34 spans — the circuit passed straight
  // through her. A single frame happened to show them apart, which is exactly why this is computed.
  // The station distance is therefore DERIVED from the geometry: whatever is asked for, it is widened until
  // the whole circuit clears both hulls plus a margin, and the widening is reported rather than hidden.
  // ── A BODY IN ANOTHER FRAME IS NOT NEARBY ─────────────────────────────────────────────────────
  // The ladder gives each rung its own unit and SCALES the frames against each other. On the system rung
  // frames.local is scaled by 6.68e-6, so a local-frame body's world position is not comparable to a
  // system-frame ship's as a distance. Measured consequence: targets() reported Earth at altitude
  // MINUS 5,362 km while the jelbean sat happily at L4 — and a negative altitude is what the touchdown
  // test looks for, so it could register a landing in interplanetary space.
  // This is the same class as the "-6,378 km" bug fixed earlier, resurfacing ACROSS rungs instead of within
  // one. The fix is to compare frames before comparing positions.
  function frameRootOf(obj, scene) {
    if (!obj) return null;
    var n = obj;
    while (n && n.parent && n.parent !== scene) n = n.parent;
    return n || null;
  }
  function inSameFrame(a, b, scene) {
    var ra = frameRootOf(a, scene), rb = frameRootOf(b, scene);
    return !!ra && !!rb && ra === rb;
  }

  function formationClearance(standoff, loopRadius, ownSpan, otherSpan) {
    return standoff - loopRadius - (ownSpan * 0.5 + otherSpan * 0.5);
  }
  function safeStandoff(wanted, loopRadius, ownSpan, otherSpan, marginSpans) {
    var need = loopRadius + ownSpan * 0.5 + otherSpan * 0.5
      + (marginSpans == null ? 0.5 : marginSpans) * otherSpan;
    return Math.max(wanted, need);
  }

  function fitFactor(measuredMax, targetMax) {
    if (!(measuredMax > 0) || !(targetMax > 0)) return 1;
    return targetMax / measuredMax;
  }
  // Which loader extensions the r128 GLTFLoader will actually honour, so the report can say so.
  function supportedExtensions(used) {
    var ok = ['KHR_materials_clearcoat', 'KHR_materials_transmission', 'KHR_texture_transform',
      'KHR_mesh_quantization', 'EXT_meshopt_compression', 'KHR_materials_unlit', 'KHR_lights_punctual'];
    var honoured = [], ignored = [];
    (used || []).forEach(function (e) { (ok.indexOf(e) >= 0 ? honoured : ignored).push(e); });
    return { honoured: honoured, ignored: ignored };
  }

  // ── THE FLYING LOOP ─────────────────────────────────────────────────────────────────────────
  // Master: "test flying loop." A loop is not a circle the ship is dragged around — it is a manoeuvre, and
  // what makes it read as flight rather than as an object on a wire is that the ATTITUDE follows the path:
  // the nose points along the velocity, and the craft rolls into the turn the way anything with wings must.
  // So the path is parametrised, the tangent is taken analytically, and the orientation is built from it.
  //
  // The path is a vertical loop with a little lateral drift, so it is a loop being FLOWN rather than a
  // perfect circle retraced forever — and it closes exactly, which the test asserts.
  function loopPosition(t, radius) {
    var R = radius || 1;
    var a = t * Math.PI * 2;
    return {
      x: R * 0.42 * Math.sin(a * 2),          // a lateral figure that closes on itself every cycle
      y: R * (1 - Math.cos(a)) * 0.5,         // up and over: zero at the start, 2R·0.5 at the top
      z: R * Math.sin(a)
    };
  }
  // the analytic derivative — the velocity, which is the direction the nose must point
  function loopTangent(t, radius) {
    var R = radius || 1;
    var a = t * Math.PI * 2, k = Math.PI * 2;
    var v = {
      x: R * 0.42 * Math.cos(a * 2) * 2 * k,
      y: R * 0.5 * Math.sin(a) * k,
      z: R * Math.cos(a) * k
    };
    var l = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / l, y: v.y / l, z: v.z / l };
  }
  // BANK ANGLE. A craft turning at rate ω with speed v must roll so that lift's horizontal component
  // supplies the centripetal force: tan φ = v·ω / g. Here the loop's curvature stands in for v·ω, which
  // gives a bank that peaks in the tightest part of the turn — the same reason an aircraft banks harder in
  // a tighter circuit.
  function bankAngle(t, maxRad) {
    var a = t * Math.PI * 2;
    return (maxRad == null ? 0.9 : maxRad) * Math.sin(a * 2);
  }

  // ── THROTTLE, DERIVED FROM THE MANOEUVRE ────────────────────────────────────────────────────
  // A plume that simply pulses is decoration. Thrust has a job: it fights gravity and it accelerates the
  // craft, so it should be hardest where the ship is CLIMBING and eased where it is coming over the top and
  // falling. That is available analytically — the vertical component of the tangent — so the throttle is the
  // climb rate mapped to 0..1, with a floor because an engine at idle still burns.
  function throttleAt(t, radius) {
    var g = loopTangent(t, radius);
    return Math.max(0.18, Math.min(1, 0.5 + g.y * 0.85));
  }

  // ── THE DOOR ────────────────────────────────────────────────────────────────────────────────
  // A hatch does not snap. It accelerates off the seal, swings, and eases into the stop, so the angle is
  // eased rather than linear — smootherstep, which has zero first AND second derivative at both ends, so
  // there is no visible jerk at either the seal or the stop.
  function doorEase(u) {
    var t = Math.max(0, Math.min(1, u));
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function doorAngle(u, maxRad) {
    return doorEase(u) * (maxRad == null ? 1.35 : maxRad);
  }
  // ── THE SEAT AND THE CHASE ──────────────────────────────────────────────────────────────────
  // Offsets in the SHIP's own frame, so both views inherit its attitude and roll with the bank — which is the
  // whole point: from the seat a loop should feel like a loop, and from the chase you should see the craft
  // bank away from you.
  function seatOffset(span) {
    // just outside the face glass, so the hull is behind the eye rather than in front of it
    return { x: 0, y: span * 0.02, z: span * 0.09 };
  }
  function chaseOffset(span) {
    // behind and above, the classic third-person rig
    return { x: 0, y: span * 0.55, z: -span * 1.9 };
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    A(isSceneryNode('earth sphre.001'), "the file's own Earth is recognised as scenery");
    A(isSceneryNode('moon_1') && isSceneryNode('moon orbit.001'), '…as are its Moon and the orbit ring');
    A(isSceneryNode('Plane.001'), '…and the starmap plane');
    A(!isSceneryNode('BACKBOOSTER') && !isSceneryNode('GLASFACE') && !isSceneryNode('SEAT'),
      'ship parts are NOT scenery');
    A(!isSceneryNode(''), 'an empty name is not scenery');
    A(NOT_THE_SHIP.length === 6, 'six nodes are named in the module as a label for the report');
    // the discriminator that actually works, because a loader cannot rewrite a size
    A(isScenerySize(13298000) && isScenerySize(3405000), "the file's Earth and Moon are scenery by size");
    A(!isScenerySize(4.0) && !isScenerySize(0.1) && !isScenerySize(0.0),
      'every ship part is far below the threshold');
    A(isScenerySize(100) && !isScenerySize(99.9), 'the threshold sits at 100 m');
    A(13298000 / 4.0 > 1e6, 'the gap between scenery and ship is six orders of magnitude — no ambiguity');
    // the clustering pass, which size alone could not replace
    A(median([1, 2, 3]) === 2 && median([1, 2, 3, 4]) === 2.5, 'the median handles odd and even counts');
    A(median([0, 0, 0, 0, 29753244]) === 0,
      'and a single far outlier does NOT move it — a mean would have been dragged to 5,950 km');
    A(median([]) === 0, 'an empty set is zero, not NaN');
    A(isInCluster(0) && isInCluster(4) && isInCluster(200), 'the ship parts are all inside the cluster');
    A(!isInCluster(29753244) && !isInCluster(384400000),
      'the orbit ring a third of the way to the Moon is not, and neither is the Moon');
    A(Math.abs(fitFactor(4.0, 0.4) - 0.1) < 1e-12, 'a 4 m model fitted to 0.4 units scales by 0.1');
    // ── FRAME IDENTITY, before any distance is trusted ──────────────────────────────────────────
    var scene = { n: 'scene' };
    var fA = { n: 'frame-system', parent: scene }, fB = { n: 'frame-local', parent: scene };
    var shipInA = { n: 'ship', parent: fA }, deepInA = { n: 'deep', parent: { n: 'mid', parent: fA } };
    var bodyInB = { n: 'earth', parent: fB };
    A(frameRootOf(shipInA, scene) === fA, 'a direct child resolves to its frame');
    A(frameRootOf(deepInA, scene) === fA, 'and so does something nested several levels down');
    A(frameRootOf(null, scene) === null, 'nothing has no frame');
    A(inSameFrame(shipInA, deepInA, scene), 'two objects under the same frame ARE comparable');
    A(!inSameFrame(shipInA, bodyInB, scene),
      'a system-frame ship and a local-frame Earth are NOT — this is the check that stops an altitude of '
      + 'minus 5,362 km being read as a landing');
    A(!inSameFrame(shipInA, null, scene) && !inSameFrame(null, null, scene),
      'a missing object is never in the same frame as anything');

    // ── THE FORMATION MUST NOT INTERSECT ────────────────────────────────────────────────────────
    // XELA's drawn span is the unit here; the jelbean's is 24/46 of it, and its circuit is 4.2 of its own.
    var XS = 1, JS = 24 / 46, LOOP = JS * 4.2;
    A(Math.abs(LOOP - 2.1913) < 1e-3, 'the circuit is 2.19 XELA-spans across its radius');
    // the 120 m standoff that looked fine
    var S120 = 120 / 46;
    A(Math.abs(S120 - 2.6087) < 1e-3, '120 m is 2.61 XELA-spans');
    A(formationClearance(S120, LOOP, JS, XS) < 0,
      'and at that distance the clearance is NEGATIVE — the circuit flies through her hull');
    // the derived distance must always clear
    var safe = safeStandoff(S120, LOOP, JS, XS, 0.5);
    A(safe > S120, 'so the station distance is widened');
    A(formationClearance(safe, LOOP, JS, XS) > 0, 'and the clearance becomes positive');
    A(Math.abs(formationClearance(safe, LOOP, JS, XS) - 0.5) < 1e-9,
      'landing exactly on the requested half-span margin, not somewhere arbitrary');
    // a request that is ALREADY generous must be left alone
    var big = safeStandoff(20, LOOP, JS, XS, 0.5);
    A(big === 20, 'a standoff that already clears everything is not moved');
    // and it must respond to the pieces
    A(safeStandoff(0, LOOP * 2, JS, XS, 0.5) > safeStandoff(0, LOOP, JS, XS, 0.5),
      'a wider circuit needs a wider station');
    A(safeStandoff(0, LOOP, JS, XS, 2) > safeStandoff(0, LOOP, JS, XS, 0.5),
      'and a bigger margin needs more room');
    A(formationClearance(10, 0, 0, 0) === 10, 'with no hulls and no circuit the clearance is the distance');

    // ── THE HELIOCENTRIC PARKING PLACE ──────────────────────────────────────────────────────────
    var e1 = { x: 1, y: 0, z: 0 }, l4 = lagrangeL4(e1);
    A(Math.abs(Math.sqrt(l4.x * l4.x + l4.y * l4.y + l4.z * l4.z) - 1) < 1e-12,
      'L4 sits at the SAME distance from the Sun as Earth — same orbit, same period');
    var dot = (l4.x * e1.x + l4.y * e1.y + l4.z * e1.z);
    A(Math.abs(Math.acos(dot) * 180 / Math.PI - 60) < 1e-9, 'and exactly 60° away from Earth along it');
    A(l4.y === 0, 'it stays in the ecliptic, because Earth-Sun L4 does');
    // the rotation must be a rotation: an arbitrary vector keeps its length and its Y
    var v = { x: 0.3, y: -0.7, z: 1.1 }, r = rotateAboutEclipticNormal(v, 137);
    A(Math.abs(Math.sqrt(r.x * r.x + r.y * r.y + r.z * r.z)
      - Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z)) < 1e-12, 'the L4 rotation preserves length');
    A(r.y === v.y, 'and preserves the out-of-plane component');
    A(lagrangeL4(null) === null, 'with no Earth position there is no L4 to offer');
    // ── LANDING PHYSICS ─────────────────────────────────────────────────────────────────────────
    // The unit conversion is the part most likely to be silently wrong — a 10^9 slip here would give
    // Earth a gravity of 9.8 metres per second per second times a billion — so it is pinned to the
    // published surface gravity of three very different bodies.
    var gE = gravityAccel(398600.4418, 6.378137) * 1e6;     // units/s² → m/s²
    A(Math.abs(gE - 9.798) < 0.01, "Earth's surface gravity comes out at " + gE.toFixed(3) + ' m/s²');
    var gM = gravityAccel(4902.800118, 1.7374) * 1e6;
    A(Math.abs(gM - 1.624) < 0.01, "the Moon's comes out at " + gM.toFixed(3) + ' m/s² (published 1.62)');
    var gT = gravityAccel(8978.1382, 2.5747) * 1e6;
    A(Math.abs(gT - 1.354) < 0.01, "Titan's comes out at " + gT.toFixed(3) + ' m/s² (published 1.352)');
    // gravity falls as 1/r²: at two radii it must be a quarter
    A(Math.abs(gravityAccel(398600.4418, 12.756274) / gravityAccel(398600.4418, 6.378137) - 0.25) < 1e-12,
      'at twice the radius gravity is exactly a quarter — the inverse square, not an approximation');
    A(gravityAccel(398600.4418, 0) === 0, 'gravity at r=0 never divides by zero');
    // touchdown gate
    A(isSoftLanding(0.75) && isSoftLanding(5), "Curiosity's 0.75 m/s and the 5 m/s limit are both soft");
    A(!isSoftLanding(5.01) && !isSoftLanding(80), 'above the limit is a bounce, not a landing');
    A(restitution(6) > restitution(40) && restitution(1e4) >= 0.02,
      'a faster impact keeps less of its speed, and the floor never goes negative');
    A(restitution(40) < 0.34, 'a hard slam keeps well under a third');
    // the descent law
    // the descent law, with the jelbean's real numbers: 124.8 m/s² of thrust against Earth's 9.8
    var AM = 124.8, GE = 9.8, NET = AM - GE;
    var TD = function (h) { return targetDescentMps(h, AM, GE); };
    A(TD(0) === 0, 'on the ground the target rate is zero');
    A(Math.abs(TD(1000) - 80) < 1e-9, 'at 1 km up the proportional term governs: 80 m/s');
    A(Math.abs(TD(100) - 8) < 1e-9, 'at 100 m it aims for 8 m/s');
    A(Math.abs(TD(5) - 0.6) < 1e-9, 'at 5 m it aims for the 0.6 m/s floor — a real touchdown');
    A(TD(1e6) < 1e6 * 0.08, 'from 1000 km the THRUST BOUND governs, not the proportional term');
    A(Math.abs(TD(1e6) - 0.7 * Math.sqrt(2 * NET * 1e6)) < 1e-6,
      'and it is exactly 0.7·sqrt(2·a_net·h) — the bound a real landing burn is planned against');
    // THE BOUND MUST ACTUALLY BE STOPPABLE: the braking distance at the target rate cannot exceed the
    // altitude available, or the craft is committed to an impact it cannot avoid.
    [10, 100, 1e3, 1e4, 1e5, 4e5].forEach(function (h) {
      var v = TD(h), needed = v * v / (2 * NET);
      A(needed <= h, 'at ' + h + ' m the target ' + v.toFixed(1) + ' m/s needs '
        + needed.toFixed(1) + ' m to stop, and ' + h + ' m is available');
    });
    A(TD(400) > TD(40), 'the target rate falls MONOTONICALLY with altitude — the whole point of P66');
    A(targetDescentMps(1000, 0, 9.8) === 80,
      'a craft with no thrust figure falls back to the proportional term rather than to Infinity');
    A(descentThrottle(2, 10, 4, 1.6, 0.1) === 0, 'already slower than target: no burn, which saves fuel');
    A(descentThrottle(100, 6, 4, 1.6, 0.1) === 1, 'far too fast: full throttle');
    var mid = descentThrottle(8, 6, 40, 1.6, 0.1);
    A(mid > 0 && mid < 1, 'a small excess gives a partial burn (' + mid.toFixed(3) + '), not all-or-nothing');
    A(descentThrottle(8, 6, 0, 1.6, 0.1) === 0, 'a craft with no thrust cannot pretend to brake');
    // latitude, for the ellipsoid under the touchdown point
    A(Math.abs(latitudeOf(1, 0, 0)) < 1e-12, 'a point on the equator is at latitude 0');
    A(Math.abs(latitudeOf(0, 1, 0) - Math.PI / 2) < 1e-12, 'straight up the axis is the north pole');
    A(Math.abs(latitudeOf(0, -1, 0) + Math.PI / 2) < 1e-12, 'and straight down is the south pole');
    A(Math.abs(latitudeOf(1, 1, 0) - Math.PI / 4) < 1e-12, 'equal parts up and out is 45°');
    A(fitFactor(0, 1) === 1 && fitFactor(1, 0) === 1, 'a degenerate size never divides by zero');
    var ext = supportedExtensions(['KHR_materials_clearcoat', 'KHR_materials_transmission',
      'KHR_materials_emissive_strength', 'KHR_materials_specular', 'KHR_materials_anisotropy', 'KHR_materials_ior']);
    A(ext.honoured.length === 2, 'r128 honours clearcoat and transmission');
    A(ext.ignored.length === 4, '…and ignores emissive_strength, specular, anisotropy and ior');
    A(ext.ignored.indexOf('KHR_materials_anisotropy') >= 0, 'anisotropy is named among the ignored');
    // ── THE FLYING LOOP ──
    var p0 = loopPosition(0, 1), p1 = loopPosition(1, 1);
    A(Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z) < 1e-9, 'the loop CLOSES — t=1 returns to t=0');
    A(Math.abs(p0.x) < 1e-9 && Math.abs(p0.y) < 1e-9 && Math.abs(p0.z) < 1e-9, 'it starts at the origin');
    var top = loopPosition(0.5, 1);
    A(Math.abs(top.y - 1) < 1e-9, 'and reaches the top of the loop at the halfway point');
    A(loopPosition(0.25, 1).y > 0 && loopPosition(0.75, 1).y > 0, 'it stays above the entry through the loop');
    // the tangent must be a unit vector everywhere, or the nose would stretch
    var worstLen = 0, samples = 400;
    for (var i = 0; i < samples; i++) {
      var tg = loopTangent(i / samples, 1);
      worstLen = Math.max(worstLen, Math.abs(Math.hypot(tg.x, tg.y, tg.z) - 1));
    }
    A(worstLen < 1e-9, 'the tangent is unit length at every point of the path');
    // …and it must actually be the derivative: a finite difference has to agree with it
    var worstDir = 0;
    for (var k2 = 1; k2 < samples; k2++) {
      var t = k2 / samples, e = 1e-6;
      var aP = loopPosition(t - e, 1), bP = loopPosition(t + e, 1);
      var fd = { x: bP.x - aP.x, y: bP.y - aP.y, z: bP.z - aP.z };
      var fl = Math.hypot(fd.x, fd.y, fd.z) || 1;
      var tg2 = loopTangent(t, 1);
      var dot = (fd.x / fl) * tg2.x + (fd.y / fl) * tg2.y + (fd.z / fl) * tg2.z;
      worstDir = Math.max(worstDir, 1 - dot);
    }
    A(worstDir < 1e-6, 'the analytic tangent matches a finite difference of the path — the nose is on the velocity');
    // the loop must have real vertical extent, or it is not a loop
    var lo = 1e9, hi = -1e9;
    for (var k3 = 0; k3 <= 200; k3++) { var yy = loopPosition(k3 / 200, 1).y; lo = Math.min(lo, yy); hi = Math.max(hi, yy); }
    A(hi - lo > 0.9, 'the loop climbs a full radius — it is a loop, not a flat circle');
    // banking
    A(Math.abs(bankAngle(0, 0.9)) < 1e-9, 'wings level at the start');
    A(Math.abs(bankAngle(0.125, 0.9) - 0.9) < 1e-9, 'full bank a quarter of the way into the first turn');
    A(bankAngle(0.125, 0.9) * bankAngle(0.375, 0.9) < 0, 'and it banks the OTHER way through the reverse turn');
    A(Math.abs(bankAngle(1, 0.9) - bankAngle(0, 0.9)) < 1e-9, 'the bank closes with the path');
    A(Math.abs(bankAngle(0.5, 0)) < 1e-9, 'a zero maximum means no bank at all');
    // ── THE THROTTLE follows the climb, which is what thrust is for ──
    var thUp = throttleAt(0.125, 1), thOver = throttleAt(0.5, 1), thDown = throttleAt(0.75, 1);
    A(thUp > thDown, 'the throttle is higher climbing than descending (' + thUp.toFixed(2) + ' vs ' + thDown.toFixed(2) + ')');
    A(thOver > 0.15 && thOver < 0.95, 'and eases coming over the top');
    var minTh = 1, maxTh = 0;
    for (var q = 0; q < 400; q++) { var v2 = throttleAt(q / 400, 1); minTh = Math.min(minTh, v2); maxTh = Math.max(maxTh, v2); }
    A(minTh >= 0.18, 'an engine at idle still burns — the floor holds');
    A(maxTh <= 1.0, 'and it never exceeds full throttle');
    A(maxTh - minTh > 0.3, 'the throttle genuinely varies round the circuit rather than sitting still');
    // ── THE DOOR ──
    A(doorEase(0) === 0 && doorEase(1) === 1, 'the door starts shut and ends fully open');
    A(Math.abs(doorEase(0.5) - 0.5) < 1e-12, 'and is halfway at halfway');
    // smootherstep must be flat at BOTH ends — that is what removes the jerk
    A(doorEase(0.02) < 0.0001, 'it eases off the seal rather than snapping');
    A(doorEase(0.98) > 0.9999, 'and eases into the stop');
    var mono = true, prev2 = -1;
    for (var u = 0; u <= 1.0001; u += 0.01) { var e2 = doorEase(u); if (e2 < prev2) mono = false; prev2 = e2; }
    A(mono, 'the door never travels backwards on its way open');
    A(Math.abs(doorAngle(1, 1.35) - 1.35) < 1e-12, 'fully open is the stated 1.35 rad (77°)');
    A(doorAngle(0, 1.35) === 0, 'and closed is exactly zero');
    A(doorEase(-5) === 0 && doorEase(9) === 1, 'the ease clamps outside 0..1');
    // ── SEAT AND CHASE ──
    var so = seatOffset(1), co = chaseOffset(1);
    A(so.z > 0 && co.z < 0, 'the seat looks forward from inside; the chase sits behind');
    A(co.y > so.y, 'and the chase rides higher, so the craft is seen against space');
    A(Math.abs(so.x) < 1e-12 && Math.abs(co.x) < 1e-12, 'both are centred on the ship\'s axis');
    A(Math.hypot(co.x, co.y, co.z) > Math.hypot(so.x, so.y, so.z) * 5,
      'the chase is far enough out to show the whole craft');
    console.log(ok ? '🟢 field-jelbean core PASS' : '🔴 field-jelbean core FAIL');
    if (typeof module !== 'undefined') module.exports = { isSceneryNode: isSceneryNode, fitFactor: fitFactor,
      supportedExtensions: supportedExtensions, NOT_THE_SHIP: NOT_THE_SHIP, isScenerySize: isScenerySize, median: median, isInCluster: isInCluster,
      loopPosition: loopPosition, loopTangent: loopTangent, bankAngle: bankAngle, throttleAt: throttleAt,
      doorEase: doorEase, doorAngle: doorAngle, seatOffset: seatOffset, chaseOffset: chaseOffset };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var T = null, built = false, tries = 0, model = null, parts = {}, setAside = [];
  var flying = false, flyStart = 0, loopSeconds = 12, loopRadius = 1;
  var plumes = [], trail = null, trailPos = null, trailHead = 0, trailFilled = 0, systemMode = false;
  var doorHinge = null, doorU = 0, doorTarget = 0, doorMoving = false, camMode = 'off';
  var piloting = false, vel = null, angVel = null, throttleManual = 0, keys = {};
  var loopVel = null, loopPrev = null, loopAnchor = null, loopAnchorBase = null;
  var landed = null, autoland = false, lastContact = null, gravityOn = true, lastTickMs = 0;
  var TRAIL_N = 240;
  var SHIP_LENGTH_M = 24;        // the craft's real length, in metres — stated, and settable
  var STANDOFF_METRES = 120;     // how far off XELA's beam the jelbean holds station — stated, settable
  var nearXela = false, stationInfo = null;
  var status = { loaded: false, loading: false, error: null, shipParts: 0, sceneryHidden: 0,
    triangles: 0, sizeMB: 17.8, fitFactor: 0, ignoredExtensions: [] };

  function load() {
    if (status.loaded || status.loading) return Promise.resolve(model);
    if (!T.GLTFLoader) { status.error = 'GLTFLoader not mounted'; return Promise.reject(new Error(status.error)); }
    status.loading = true;
    return new Promise(function (resolve, reject) {
      new T.GLTFLoader().load(URL_GLB, function (gltf) {
        var scene = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        if (!scene) { status.loading = false; status.error = 'empty scene'; return reject(new Error(status.error)); }

        // SET THE SCENERY ASIDE BY MEASURED SIZE. Each mesh is measured in its own right, so the file's
        // 13,298 km Earth and 3,405 km Moon are identified by being astronomically large rather than by a
        // name that the loader may have rewritten.
        scene.updateMatrixWorld(true);
        // PASS 1 — measure every mesh in its own right, and reject the astronomically large ones.
        var cand = [], own = new T.Box3(), sz = new T.Vector3(), ctrTmp = new T.Vector3();
        scene.traverse(function (o) {
          if (!o.isMesh || !o.geometry) return;
          o.geometry.computeBoundingBox();
          var bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
          bb.getSize(sz); bb.getCenter(ctrTmp);
          var maxDim = Math.max(sz.x, sz.y, sz.z);
          if (isScenerySize(maxDim)) {
            o.visible = false;
            setAside.push(o.name + ' (' + (maxDim / 1000).toFixed(0) + ' km)');
            return;
          }
          cand.push({ mesh: o, box: bb, centre: ctrTmp.clone(), maxDim: maxDim });
        });
        // PASS 2 — find where the ship IS, by the median of those candidates, and drop the stragglers.
        var med = new T.Vector3(
          median(cand.map(function (c) { return c.centre.x; })),
          median(cand.map(function (c) { return c.centre.y; })),
          median(cand.map(function (c) { return c.centre.z; })));
        var box = new T.Box3(), tri = 0;
        cand.forEach(function (c) {
          var d = c.centre.distanceTo(med);
          if (!isInCluster(d)) {
            c.mesh.visible = false;
            setAside.push(c.mesh.name + ' (' + (d / 1000).toFixed(0) + ' km from the ship)');
            return;
          }
          box.union(c.box);
          parts[c.mesh.name] = c.mesh;
          // ALSO REGISTER THE NAMED ANCESTOR. Four of master's parts are multi-material — DOOR (2
          // primitives), SEAT (2), SOCKETS (2) and tophead (3) — and three.js splits those into a GROUP
          // carrying the node name with children named after the glTF mesh. Recording only meshes therefore
          // lost exactly the parts I most needed: part('door') and part('seat') both returned null while
          // Mesh055 and Mesh092 sat there unnamed. The node name is the one master typed in Blender, so it
          // is the one that has to be reachable.
          var anc = c.mesh.parent;
          while (anc && anc !== scene) {
            if (anc.name && !parts[anc.name]) parts[anc.name] = anc;
            anc = anc.parent;
          }
          var g = c.mesh.geometry;
          if (g.index) tri += g.index.count / 3;
          else if (g.attributes.position) tri += g.attributes.position.count / 3;
        });
        status.sceneryHidden = setAside.length;
        status.shipParts = Object.keys(parts).length;
        status.triangles = Math.round(tri);

        var size = new T.Vector3(), ctr = new T.Vector3();
        box.getSize(size); box.getCenter(ctr);
        var measured = Math.max(size.x, size.y, size.z);

        // ── A REAL SIZE ─────────────────────────────────────────────────────────────────────────
        // Master: the ship is too big and wants a proportional scale. Measured, and master is right: it was
        // drawn at 0.4 local units, and this rung is 1 unit = 1000 km — so the jelbean was 400 KM ACROSS,
        // larger than 11% of the Moon's diameter. Beside Earth or the Moon nothing about it could look
        // proportional at that size.
        // It has a SEAT and a DOOR, so it is a crewed craft, and 24 m is a reasonable length for one — a
        // little longer than a Soyuz stack is wide, a little shorter than the ISS's Zvezda module. At TRUE
        // scale that is 2.4e-5 units, invisible from a distance and correct up close, which is exactly where
        // the CHASE and SEAT cameras sit. The number is stated rather than implied and can be set.
        var target = SHIP_LENGTH_M / 1e6;             // metres → 1000-km units
        var k = fitFactor(measured, target);
        status.fitFactor = +k.toFixed(6);
        status.measuredMetres = +measured.toFixed(3);
        status.drawnSpan = measured * k;                    // the ship's size AFTER scaling, ship-only
        status.lengthMetres = SHIP_LENGTH_M;
        status.trueScale = true;

        var holder = new T.Group();
        holder.name = 'jelbean-ship';
        // LIGHT IT. Standing the moon system down to clear the frame also removed its point light — the only
        // light on this rung — so the ship arrived lit by nothing and only its emissive materials showed
        // (a white blob and some yellow spheres). A subject that borrows a stage has to bring its own lamps.
        // Key light from the side so the modelling reads, a dim fill so nothing goes to pure black, and both
        // parented to the ship so they travel with it.
        var key = new T.DirectionalLight(0xfff4e6, 2.6);
        key.position.set(2.2, 1.6, 1.8);
        key.name = 'jelbean-key';
        holder.add(key);
        var rim = new T.DirectionalLight(0xbcd8ff, 0.9);
        rim.position.set(-1.8, 0.6, -2.0);
        rim.name = 'jelbean-rim';
        holder.add(rim);
        holder.add(new T.AmbientLight(0xffffff, 0.22));
        scene.position.sub(ctr);              // centre on the ship, not on the file's Earth
        holder.add(scene);
        holder.scale.setScalar(k);
        model = holder;

        // ── THRUSTERS ─────────────────────────────────────────────────────────────────────────
        // Attached to the parts master NAMED as boosters in Blender — BACKBOOSTER, back_boosters_L/R,
        // Lbacboost, Rbacboost — so the plumes come out of the actual nozzles rather than a guessed point.
        // Each is a cone pointing back along the ship's own −Z, additive, with a hot core and a cooler
        // outer flame, and its length and brightness follow the derived throttle.
        Object.keys(parts).forEach(function (name) {
          if (!/boost/i.test(name)) return;
          var part = parts[name];
          var pb = new T.Box3().setFromObject(part), psz = new T.Vector3(), pc = new T.Vector3();
          pb.getSize(psz); pb.getCenter(pc);
          var nozzle = Math.max(psz.x, psz.y, psz.z) * 0.5 || 0.004;
          var plume = new T.Mesh(
            new T.ConeGeometry(nozzle * 0.62, nozzle * 5.2, 14, 1, true),
            new T.ShaderMaterial({
              transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
              uniforms: { uThrottle: { value: 0.5 }, uTime: { value: 0 } },
              vertexShader: ['varying float vY; varying vec2 vUv;',
                'void main(){ vY = uv.y; vUv = uv;',
                '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'].join('\n'),
              fragmentShader: [
                'uniform float uThrottle; uniform float uTime; varying float vY; varying vec2 vUv;',
                'void main(){',
                // the flame is hottest at the nozzle and cools along its length: white → blue → orange, which
                // is the order a real exhaust plume runs in as it expands and drops in temperature
                '  float along = clamp(vY, 0.0, 1.0);',
                '  float live = smoothstep(0.0, 0.25, uThrottle);',
                '  if (along > uThrottle * 1.05) discard;',
                '  vec3 core = vec3(1.0, 0.97, 0.92);',
                '  vec3 mid  = vec3(0.55, 0.72, 1.0);',
                '  vec3 tail = vec3(1.0, 0.52, 0.16);',
                '  vec3 col = mix(core, mid, smoothstep(0.0, 0.35, along));',
                '  col = mix(col, tail, smoothstep(0.4, 1.0, along));',
                // flicker: combustion is not steady, and a perfectly smooth plume is the tell of a fake one
                '  float flick = 0.86 + 0.14 * sin(uTime * 47.0 + along * 19.0);',
                '  float a = (1.0 - along) * live * flick * 0.9;',
                '  gl_FragColor = vec4(col * a, a);',
                '}'
              ].join('\n')
            }));
          plume.name = 'plume-' + name;
          // the cone's own axis is +Y, so lay it along the ship's −Z and set it just behind the nozzle
          plume.rotation.x = Math.PI / 2;
          plume.position.copy(pc).add(new T.Vector3(0, 0, -nozzle * 2.9));
          plume.renderOrder = 2;
          scene.add(plume);
          plumes.push(plume);
        });

        // ── THE TRAIL ─────────────────────────────────────────────────────────────────────────
        // A ring buffer of the ship's own past positions, so the trail is where it ACTUALLY went rather than
        // a copy of the ideal path — if the flight ever drifts, the trail shows it. Fades with age.
        var tg = new T.BufferGeometry();
        trailPos = new Float32Array(TRAIL_N * 3);
        var tcol = new Float32Array(TRAIL_N * 3);
        tg.setAttribute('position', new T.BufferAttribute(trailPos, 3));
        tg.setAttribute('color', new T.BufferAttribute(tcol, 3));
        trail = new T.Line(tg, new T.LineBasicMaterial({ vertexColors: true, transparent: true,
          blending: T.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
        trail.name = 'jelbean-trail';
        trail.frustumCulled = false;
        trail.raycast = function () {};

        var used = (gltf.parser && gltf.parser.json && gltf.parser.json.extensionsUsed) || [];
        status.ignoredExtensions = supportedExtensions(used).ignored;
        status.loaded = true; status.loading = false;
        resolve(holder);
      }, undefined, function (err) {
        status.loading = false;
        status.error = (err && err.message) || 'load failed';
        reject(new Error(status.error));
      });
    });
  }

  function boot() {
    if (built) return;
    T = root.THREE;
    if (!T || !root.__dfFrames) { if (tries++ < 400) setTimeout(boot, 150); return; }
    built = true;

    // THE TRAIL, shared by the autopilot and the pilot: where the ship REALLY went, as a ring buffer.
    function recordTrail(intensity) {
      if (!trail || !trailPos || !model) return;
      var wp = model.position;
      trailPos[trailHead * 3] = wp.x; trailPos[trailHead * 3 + 1] = wp.y; trailPos[trailHead * 3 + 2] = wp.z;
      trailHead = (trailHead + 1) % TRAIL_N;
      trailFilled = Math.min(TRAIL_N, trailFilled + 1);
      var ca = trail.geometry.attributes.color;
      for (var ti = 0; ti < TRAIL_N; ti++) {
        var age = ((trailHead - 1 - ti) + TRAIL_N * 2) % TRAIL_N;
        var f = 1 - age / Math.max(1, trailFilled);
        f = Math.max(0, f) * (0.35 + 0.65 * intensity);
        ca.setXYZ(ti, f * 1.0, f * 0.72, f * 0.32);
      }
      ca.needsUpdate = true;
      trail.geometry.attributes.position.needsUpdate = true;
      trail.geometry.setDrawRange(0, trailFilled);
    }

    // ── THE NEAREST LANDABLE BODY ──────────────────────────────────────────────────────────────
    // Asked of the moons module, which owns the bodies and their published GM. Nearest by SURFACE
    // distance rather than centre distance, so a 1737 km Moon 30 units away beats a 6378 km Earth
    // whose centre happens to be marginally closer.
    // Where the parent globe is and how big it is, in this rung's units.
    function parentCentreAndRadius() {
      if (!root.__fieldMoons || !root.__fieldMoons.landables) return null;
      var list;
      try { list = root.__fieldMoons.landables(); } catch (e) { return null; }
      for (var i = 0; i < list.length; i++) {
        if (list[i].isParent && list[i].node && list[i].node.parent) {
          return { centre: list[i].node.getWorldPosition(new T.Vector3()),
            radiusUnits: list[i].radiusKm / 1000 };
        }
      }
      return null;
    }

    function sizeForRung(system) {
      if (!system) return SHIP_LENGTH_M / 1e6;                         // true scale, 1000-km units
      var eb = root.__fieldPlanets && root.__fieldPlanets.body('earth');
      var eR = eb ? eb.drawnRadiusAU : 0.00213;
      // THE SHARED CRAFT SCALE. This module used 0.30 of Earth's drawn radius and XELA used 0.42, so a 46 m
      // ship was drawn 1.40× a 24 m one when it is really 1.92× — 27% wrong, and invisible only while they
      // were 120° apart. Master wants them together, so one scale owns both.
      var GC = root.FieldGalaxyCore;
      if (GC && GC.craftDrawnSpanAU) return GC.craftDrawnSpanAU(SHIP_LENGTH_M, eR);
      return eR * SYSTEM_FRACTION_OF_EARTH;                            // AU
    }

    // WHERE THE JELBEAN HOLDS STATION relative to XELA — derived so its whole circuit clears her hull.
    // Returns null when she is not up, because there is then nothing to be near.
    function xelaStation() {
      var X = root.__fieldXela;
      if (!X || !X.visible || !X.visible() || !X.model()) return null;
      var xm = X.model();
      var xs = (X.status && X.status().drawnSpan) || 0;
      var own = status.drawnSpan || 0;
      var GC = root.FieldGalaxyCore;
      var eb = root.__fieldPlanets && root.__fieldPlanets.body('earth');
      var wanted = (GC && GC.craftStandoffAU)
        ? GC.craftStandoffAU(STANDOFF_METRES, eb ? eb.drawnRadiusAU : 0.00213)
        : own * 2.6;
      var gap = safeStandoff(wanted, loopRadius, own, xs, 0.5);
      var widened = gap > wanted * 1.0000001;
      // off her beam, in HER frame, so the formation holds however she is oriented
      var beam = new T.Vector3(1, 0.22, 0).normalize().applyQuaternion(xm.quaternion);
      return { pos: xm.position.clone().addScaledVector(beam, gap),
        gap: gap, wanted: wanted, widened: widened,
        clearance: formationClearance(gap, loopRadius, own, xs),
        metres: (own > 0 ? gap * SHIP_LENGTH_M / own : 0) };
    }

    function nearestBody() {
      if (!model || !root.__fieldMoons || !root.__fieldMoons.landables) return null;
      var list;
      try { list = root.__fieldMoons.landables(); } catch (e) { return null; }
      var best = null, bestD = Infinity;
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        if (!b.node || !b.node.parent) continue;
        // SAME FRAME OR NOT NEARBY. Across rungs the scales differ by up to 1e6 and a distance is meaningless.
        if (!inSameFrame(b.node, model, root.__dfScene)) continue;
        var centre = b.node.getWorldPosition(new T.Vector3());
        var d = centre.distanceTo(model.position) - b.radiusKm / 1000;
        if (d < bestD) { bestD = d; best = { name: b.name, key: b.key, node: b.node, centre: centre,
          radiusKm: b.radiusKm, flattening: b.flattening, gmKm3: b.gmKm3,
          surfaceGravity: b.surfaceGravity, altitudeUnits: d }; }
      }
      return best;
    }

    // ── TOUCHDOWN: the ground now carries the ship ──────────────────────────────────────────────
    // A landed craft is not a craft at a fixed point in space — it is a craft attached to a TURNING
    // surface, and Earth's equator carries it eastward at 465 m/s whether it likes it or not. So the
    // ship is re-parented into the body's own rotating node and its position recorded THERE. It then
    // stays on its patch of ground for free, and the sunrise arrives on time.
    function touchDown(tgt, downW, impactMps) {
      var q = tgt.node.getWorldQuaternion(new T.Quaternion());
      var localPos = model.position.clone().sub(tgt.centre).applyQuaternion(q.clone().invert());
      var localQuat = q.clone().invert().multiply(model.quaternion);
      // stand it up: -Z (the thrusters) toward the centre, so it rests on its engines like a real lander
      var upLocal = localPos.clone().normalize();
      var m = new T.Matrix4();
      // THE ENGINES GO DOWN. Every thruster exhausts along -Z (measured: all five plumes sit at z = -0.030
      // to -0.041), so resting on them puts -Z on the ground and +Z — the face — at the sky. I had it the
      // other way round and planted the jelbean face-first in the dirt with its engines in the air, which
      // every numeric check happily called a successful landing.
      var zAxis = upLocal.clone();                              // ship forward (+Z, the face) = up
      var xHint = Math.abs(upLocal.y) > 0.99 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
      var xAxis = new T.Vector3().crossVectors(xHint, zAxis).normalize();
      var yAxis = new T.Vector3().crossVectors(zAxis, xAxis).normalize();
      m.makeBasis(xAxis, yAxis, zAxis);
      localQuat.setFromRotationMatrix(m);
      landed = { body: tgt.name, key: tgt.key, node: tgt.node, localPos: localPos, localQuat: localQuat,
        gravity: tgt.surfaceGravity, impactMps: +impactMps.toFixed(2), at: nowMsRef() };
      vel.set(0, 0, 0); angVel.set(0, 0, 0); autoland = false; throttleManual = 0;
      lastContact = { body: tgt.name, impactMps: +impactMps.toFixed(2), soft: true, at: nowMsRef() };
    }
    function nowMsRef() { return lastTickMs; }

    vel = new T.Vector3(); angVel = new T.Vector3();
    loopVel = new T.Vector3(); loopPrev = new T.Vector3();
    // the controls only listen while piloting, so they never steal keys from the page's own WASD
    root.addEventListener('keydown', function (e) {
      if (root.__dfTextFieldFocused && root.__dfTextFieldFocused()) return;   // typing is not flying
      if (!piloting) return;
      keys[e.key.toLowerCase()] = true;
      if (['w','a','s','d','q','e','r','f',' ','shift'].indexOf(e.key.toLowerCase()) >= 0) e.preventDefault();
    });
    root.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });

    // the flight tick: position from the path, attitude from its tangent
    var prevTick = root.__dfTick;
    var _fwd = null, _up = null, _side = null, _m4 = null;
    root.__dfTick = function (dt, nowMs) {
      if (prevTick) prevTick(dt, nowMs);
      // ── PILOTED FLIGHT ────────────────────────────────────────────────────────────────────
      if (piloting && model && model.visible) {
        var span2 = status.drawnSpan || 2.4e-5;
        lastTickMs = nowMs;
        // ── ON THE GROUND ───────────────────────────────────────────────────────────────────────
        // Position and attitude come from the BODY's frame, re-derived every frame, so the ship is
        // carried by the rotating surface instead of hanging in space while the planet slides past.
        if (landed) {
          var qb = landed.node.getWorldQuaternion(new T.Quaternion());
          var cb = landed.node.getWorldPosition(new T.Vector3());
          model.position.copy(landed.localPos.clone().applyQuaternion(qb).add(cb));
          model.quaternion.copy(qb.clone().multiply(landed.localQuat));
          // holding W lifts off: a launch is a real burn against a real weight
          if (keys['w'] || keys['shift']) {
            self.launch();
          } else {
            for (var li = 0; li < plumes.length; li++) {
              plumes[li].material.uniforms.uThrottle.value = 0.06;
              plumes[li].scale.set(1, 0.18, 1);
            }
            var lp = landed.localPos, lh = Math.sqrt(lp.x * lp.x + lp.z * lp.z);
            var latD = Math.atan2(lp.y, lh) * 180 / Math.PI;
            var lonD = Math.atan2(lp.z, lp.x) * 180 / Math.PI;
            // the essentials FIRST, because this line is clipped rather than wrapped
            root.__dfNote('jelbean', 'LANDED on <b>' + landed.body + '</b> '
              + Math.abs(latD).toFixed(2) + '°' + (latD >= -1e-6 ? 'N' : 'S') + ' '
              + Math.abs(lonD).toFixed(2) + '°' + (lonD >= 0 ? 'E' : 'W')
              + ' · <b>W</b> to lift off · gravity <b>' + landed.gravity.toFixed(2) + ' m/s²</b>'
              + ' · touchdown ' + landed.impactMps.toFixed(2) + ' m/s · carried by the turning ground', 9);
            return;
          }
        }
        // rates scaled to the ship's own length, so a 24 m craft and a 240 m one both handle sensibly
        var thrust = span2 * (keys['shift'] ? 5.2 : 1.6);      // per second per second
        var turn = keys['shift'] ? 1.5 : 0.9;                  // radians per second per second
        var q = model.quaternion;
        var fwd2 = new T.Vector3(0, 0, 1).applyQuaternion(q);
        throttleManual = 0;
        if (keys['w']) { vel.addScaledVector(fwd2, thrust * dt); throttleManual = keys['shift'] ? 1 : 0.7; }
        if (keys['s']) { vel.addScaledVector(fwd2, -thrust * 0.7 * dt); throttleManual = 0.45; }
        if (keys[' ']) { vel.multiplyScalar(Math.max(0, 1 - dt * 2.2)); throttleManual = 0.85; }  // all-stop
        // attitude: yaw, pitch and roll as angular ACCELERATIONS in the ship's own axes
        if (keys['a']) angVel.y += turn * dt;
        if (keys['d']) angVel.y -= turn * dt;
        if (keys['r']) angVel.x += turn * dt;
        if (keys['f']) angVel.x -= turn * dt;
        if (keys['q']) angVel.z += turn * dt;
        if (keys['e']) angVel.z -= turn * dt;
        // ── GRAVITY, from the nearest body's published GM ──────────────────────────────────────
        var tgt = nearestBody();
        var gMps2 = 0, altM = Infinity, surfUnits = 0, downW = null;
        if (tgt) {
          var toCentre = new T.Vector3().subVectors(tgt.centre, model.position);
          var r = toCentre.length();
          downW = toCentre.clone().normalize();
          // the surface under THIS point, on the ellipsoid rather than a sphere — 21 km matters
          var local = model.position.clone().sub(tgt.centre).applyQuaternion(
            tgt.node.getWorldQuaternion(new T.Quaternion()).invert());
          var lat = latitudeOf(local.x, local.y, local.z);
          surfUnits = (root.__fieldMoons && root.__fieldMoons.ellipsoidRadiusKm
            ? root.__fieldMoons.ellipsoidRadiusKm(tgt.radiusKm, tgt.flattening, lat) : tgt.radiusKm) / 1000;
          altM = (r - surfUnits - span2 * 0.5) * 1e6;
          var a = gravityAccel(tgt.gmKm3, r);
          gMps2 = a * 1e6;
          if (gravityOn && !landed) vel.addScaledVector(downW, a * dt);
        }

        // ── GUIDED DESCENT: Apollo P66's rate-of-descent law ──────────────────────────────────
        // Landing a craft manually inside 5 m/s from orbit is genuinely hard, so LAND flies the real
        // law: hold a descent rate proportional to altitude and it arrives at nearly zero.
        if (autoland && tgt && !landed && downW) {
          // point the thrusters at the ground: they exhaust along -Z, so -Z must face down
          var wantFwd = downW.clone().negate();
          var curFwd = new T.Vector3(0, 0, 1).applyQuaternion(model.quaternion);
          var axis = new T.Vector3().crossVectors(curFwd, wantFwd);
          var ang = Math.acos(Math.max(-1, Math.min(1, curFwd.dot(wantFwd))));
          if (axis.lengthSq() > 1e-18 && ang > 1e-4) {
            axis.normalize();
            model.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(
              axis, Math.min(ang, dt * 1.6)));
          }
          var closing = vel.dot(downW) * 1e6;                    // m/s toward the surface, positive falling
          var maxA = span2 * 5.2 * 1e6;                          // full boost, in m/s²
          var want = targetDescentMps(Math.max(0, altM), maxA, gMps2);
          var th = descentThrottle(closing, want, maxA, gMps2, dt);
          if (th > 0) {
            vel.addScaledVector(downW, -(th * maxA / 1e6) * dt);          // brake
          } else if (altM > 400 && closing < want * 0.92) {
            // ── DESCEND UNDER POWER ─────────────────────────────────────────────────────────
            // Otherwise the craft FREE-FALLS until gravity alone brings it up to the target rate, which
            // from a 400 km orbit is thirteen minutes of nothing happening — the test showed the throttle
            // at 0% for the entire descent. A craft with 12.7 g of thrust does not wait for gravity; it
            // burns toward the surface, holds the rate the stoppability bound allows, then flips and
            // brakes. Both phases use the same law and the same bound, so it can always still stop.
            var push = Math.min(1, (want - closing) / Math.max(want, 1) * 3.2);
            vel.addScaledVector(downW, (push * maxA / 1e6) * dt);
            th = push;
          }
          throttleManual = Math.max(throttleManual, th);
          // TIME TO TOUCHDOWN, so a long descent is legible rather than looking frozen. Integrating the
          // profile properly is not worth it; at the rate it is actually holding is honest and close.
          var etaS = closing > 0.3 ? altM / closing : null;
          // and kill the sideways drift, or the craft lands while sliding
          var lateral = vel.clone().sub(downW.clone().multiplyScalar(vel.dot(downW)));
          vel.sub(lateral.multiplyScalar(Math.min(1, dt * 0.9)));
          root.__dfNote('jelbean', 'AUTOLAND on ' + tgt.name + ' · alt <b>'
            + (altM > 2000 ? (altM / 1000).toFixed(1) + ' km' : altM.toFixed(0) + ' m')
            + '</b> · descending <b>' + closing.toFixed(1) + ' m/s</b> (target ' + want.toFixed(1) + ')'
            + ' · throttle <b>' + (th * 100).toFixed(0) + '%</b> · gravity ' + gMps2.toFixed(2) + ' m/s²'
            + (etaS ? ' · touchdown in ~' + (etaS > 90 ? (etaS / 60).toFixed(1) + ' min'
                : etaS.toFixed(0) + ' s') : '')
            + ' · P66 rate law, capped by what the thrust can still stop', 9);
        }

        // ── TOUCHDOWN ─────────────────────────────────────────────────────────────────────────
        if (tgt && !landed && altM <= 0 && downW) {
          // SIGN, and it mattered: downW points from the ship TOWARD the centre, so a falling craft has
          // vel·downW POSITIVE. I had written -vel·downW, which is negative while falling, was clamped to
          // zero, and made EVERY arrival soft at any speed — the bounce could never fire. A 60 m/s slam
          // reported "touched down at 0.00 m/s" and the numbers all looked healthy.
          var impact = vel.dot(downW) * 1e6;                     // closing speed, m/s, positive falling
          if (impact < 0) impact = 0;                            // rising through the surface is not an impact
          if (isSoftLanding(impact)) {
            touchDown(tgt, downW, impact);
          } else {
            // BOUNCE, because that is what happens: reflect the normal component and lose energy to it
            var e = restitution(impact);
            var vn = downW.clone().multiplyScalar(vel.dot(downW));
            vel.sub(vn.multiplyScalar(1 + e));
            // and lift clear of the surface so the next frame does not re-collide inside the ground
            model.position.copy(tgt.centre).addScaledVector(
              downW.clone().negate(), surfUnits + span2 * 0.5 + 1e-9);
            lastContact = { body: tgt.name, impactMps: +impact.toFixed(2), soft: false,
              restitution: +e.toFixed(3), at: nowMs };
          }
        }
        // reaction wheels trim the rotation; NOTHING damps the velocity, because a vacuum has no drag
        angVel.multiplyScalar(Math.max(0, 1 - dt * 1.7));
        var dq = new T.Quaternion().setFromEuler(new T.Euler(angVel.x * dt, angVel.y * dt, angVel.z * dt, 'XYZ'));
        model.quaternion.multiply(dq);
        model.position.addScaledVector(vel, dt);
        // the plumes answer the throttle the pilot is actually holding
        for (var qi = 0; qi < plumes.length; qi++) {
          plumes[qi].material.uniforms.uThrottle.value = Math.max(0.12, throttleManual);
          plumes[qi].material.uniforms.uTime.value = nowMs / 1000;
          plumes[qi].scale.set(1, 0.3 + throttleManual * 1.7, 1);
        }
        recordTrail(Math.max(0.25, throttleManual));
        // the autoland readout must survive: it is set above and this generic line ran after it, so the
        // descent reported "PILOTING" the whole way down and the guidance looked like it never engaged
        if (!autoland) root.__dfNote('jelbean', 'PILOTING the jelbean · <b>' + (vel.length() * 1e6).toFixed(1) + ' m/s</b> · '
          + SHIP_LENGTH_M + ' m craft at true scale · <b>W</b> thrust <b>S</b> retro <b>A/D</b> yaw '
          + '<b>R/F</b> pitch <b>Q/E</b> roll <b>shift</b> boost <b>space</b> all-stop'
          + ' · vacuum has no drag, so you coast until you thrust back', 9);
        return;
      }
      if (!flying || !model || !model.visible) return;
      if (!_fwd) { _fwd = new T.Vector3(); _up = new T.Vector3(); _side = new T.Vector3(); _m4 = new T.Matrix4(); }
      var t = ((Date.now() - flyStart) / 1000 / loopSeconds) % 1;
      var p = loopPosition(t, loopRadius);
      var g = loopTangent(t, loopRadius);
      // on the system rung the loop is flown BESIDE EARTH, and Earth is moving 0.0175 AU a day — so the
      // circuit is offset to wherever the planet is now, or the ship would be left behind within seconds
      var ox = 0, oy = 0, oz = 0;
      // ── AND NOT INSIDE THE PLANET ────────────────────────────────────────────────────────────
      // On this rung the origin IS the parent's centre, so a loop flown about the origin was flown
      // through the inside of the Earth. It went unnoticed only because the globe was hidden; the first
      // thing a landing test reported was an altitude of MINUS 6,378 km. The circuit is now flown at
      // 400 km — the ISS's altitude, a real number rather than a comfortable one.
      if (!systemMode) {
        // handing control back mid-course must not TELEPORT the ship to the old circuit, so the loop is
        // re-centred on wherever the pilot left it
        if (loopAnchor) { ox = loopAnchor.x; oy = loopAnchor.y; oz = loopAnchor.z; }
        else {
          var pc = parentCentreAndRadius();
          if (pc) { ox = pc.centre.x; oy = pc.centre.y; oz = pc.centre.z + pc.radiusUnits + 0.400; }
        }
      }
      if (systemMode && root.__fieldPlanets) {
        // ── STATION-KEEPING BESIDE XELA ─────────────────────────────────────────────────────────
        // Master: "i want jelbean to be near XELASHIP". She holds the Earth-Sun L5 point, so the jelbean
        // leaves L4 and takes station off her beam at a stated 120 m — a plausible distance for a tender
        // beside a 46 m ship, drawn at the SAME exaggeration as the hulls so the gap-to-hull ratio on
        // screen is the true one (2.61 of her spans) even though both are magnified.
        // If she is not loaded there is nothing to be near, so it falls back to L4 and says so.
        var stn = xelaStation();
        if (stn) {
          ox = stn.pos.x; oy = stn.pos.y; oz = stn.pos.z;
          nearXela = true;
          stationInfo = stn;
        }
        if (!stn) {
          nearXela = false;
          var eh = root.__fieldPlanets.group.getObjectByName('planet-earth');
          if (eh) {
            var l4p = lagrangeL4({ x: eh.position.x, y: eh.position.y, z: eh.position.z });
            ox = l4p.x; oy = l4p.y; oz = l4p.z;
          }
        }
      }
      // when re-anchored, subtract the path's value AT THE HANDBACK so position is continuous
      if (loopAnchor && !loopAnchorBase) loopAnchorBase = { x: p.x, y: p.y, z: p.z };
      if (loopAnchor && loopAnchorBase) {
        model.position.set(ox + p.x - loopAnchorBase.x, oy + p.y - loopAnchorBase.y,
          oz + p.z - loopAnchorBase.z);
      } else {
        model.position.set(ox + p.x, oy + p.y, oz + p.z);
      }
      // ATTITUDE FROM THE TANGENT: forward along the velocity, then roll about it by the bank angle. Built
      // as an orthonormal basis rather than as Euler angles, because Euler angles gimbal-lock at the top of
      // a loop — which is precisely where this path spends its time.
      _fwd.set(g.x, g.y, g.z).normalize();
      _up.set(0, 1, 0);
      if (Math.abs(_fwd.dot(_up)) > 0.999) _up.set(0, 0, 1);      // degenerate at the vertical
      _side.crossVectors(_up, _fwd).normalize();
      _up.crossVectors(_fwd, _side).normalize();
      var bank = bankAngle(t, 0.9);
      // roll the side and up vectors about the forward axis
      var cb = Math.cos(bank), sb = Math.sin(bank);
      var sx = _side.x * cb + _up.x * sb, sy = _side.y * cb + _up.y * sb, sz = _side.z * cb + _up.z * sb;
      var ux = _up.x * cb - _side.x * sb, uy = _up.y * cb - _side.y * sb, uz = _up.z * cb - _side.z * sb;
      _m4.makeBasis(new T.Vector3(sx, sy, sz), new T.Vector3(ux, uy, uz), _fwd);
      model.quaternion.setFromRotationMatrix(_m4);
      // THE DOOR, eased open or shut over about a second
      if (doorMoving && doorHinge) {
        var step = dt / 1.1;
        doorU += (doorTarget > doorU) ? step : -step;
        if (doorU >= 1) { doorU = 1; doorMoving = doorTarget !== 1; }
        if (doorU <= 0) { doorU = 0; doorMoving = doorTarget !== 0; }
        if (doorU === doorTarget) doorMoving = false;
        doorHinge.rotation.y = doorAngle(doorU, 1.35);
      }
      // THRUSTERS: the throttle comes from the climb, so they flare going up and ease over the top
      var th = throttleAt(t, loopRadius);
      for (var pi = 0; pi < plumes.length; pi++) {
        plumes[pi].material.uniforms.uThrottle.value = th;
        plumes[pi].material.uniforms.uTime.value = nowMs / 1000;
        plumes[pi].scale.set(1, 0.35 + th * 1.5, 1);
      }
      // THE AUTOPILOT'S REAL VELOCITY, measured rather than derived from the path formula — this is what a
      // manual takeover inherits, so the craft carries on at the speed it was actually doing.
      if (loopPrev && dt > 1e-6) {
        loopVel.subVectors(model.position, loopPrev).divideScalar(dt);
      }
      loopPrev.copy(model.position);
      recordTrail(th);
      if (systemMode && nearXela) {
        var si = stationInfo;
        root.__dfNote('jelbean', 'jelbean <b>on station beside XELA</b> — <b>'
          + (si ? Math.round(si.metres) : STANDOFF_METRES) + ' m</b> off her beam at the Earth-Sun <b>L5</b> '
          + 'point, both orbiting the Sun on Earth\u2019s own orbit at Earth\u2019s period'
          + (si && si.widened ? ' (asked for ' + STANDOFF_METRES + ' m and widened so the circuit clears her '
              + 'hull — at ' + STANDOFF_METRES + ' m it flew through her)' : '')
          + ' · both craft drawn at ONE shared ×' + (status.systemExaggeration || 0).toLocaleString()
          + ', so she is exactly <b>1.92×</b> the jelbean on screen as she is in life · jelbean <b>'
          + SHIP_LENGTH_M + ' m</b>, XELA <b>46 m</b>', 6);
      } else if (systemMode) {
        root.__dfNote('jelbean', 'jelbean <b>orbiting the Sun</b> at the Earth-Sun <b>L4</b> point — 60° ahead of '
          + 'Earth on Earth\u2019s own orbit, so its year IS Earth\u2019s (Earth\u2019s trojan 2010 TK7 '
          + 'librates there) · press <b>🛳 XELA</b> and it takes station beside her instead · drawn ×'
          + (status.systemExaggeration || 0).toLocaleString()
          + '; the craft is <b>' + SHIP_LENGTH_M + ' m</b>', 6);
      } else
      // this branch is the MOONS rung only — the two system-rung cases are handled above — so the old
      // "beside Earth" clause here could never fire and has been dropped rather than left reading falsely
      root.__dfNote('jelbean', 'jelbean flying a loop · ' + (t * 100).toFixed(0) + '% round · '
        + loopSeconds + ' s per circuit · nose on the velocity, banking ' + (bank * 57.3).toFixed(0)
        + '° · throttle ' + (th * 100).toFixed(0) + '% (from the climb rate) · ' + plumes.length + ' thrusters'
        + ' · TRUE scale, ' + SHIP_LENGTH_M + ' m'
        + (camMode !== 'off' ? ' · ' + camMode.toUpperCase() + ' view' : '')
        + (doorU > 0.01 ? ' · door ' + (doorU * 100).toFixed(0) + '% open' : ''), 6);
    };

    root.__fieldJelbean = {
      // 17.8 MB is not spent unless asked for
      show: function () {
        var self = this;
        return load().then(function (m) {
          var frames = root.__dfFrames;
          if (m.parent !== frames.local) frames.local.add(m);
          // the trail is parented to the FRAME, not the ship — a trail that inherited the ship's attitude
          // would roll with it through every bank, which is not what a wake does
          if (trail && trail.parent !== frames.local) frames.local.add(trail);
          m.visible = true;
          if (trail) trail.visible = true;
          // A CLEAN STAGE. The moons rung already holds a true-scale Earth and its Moon, and their label
          // sprites are drawn with depthTest off — so on first showing, "Earth" and "6 × 1000 km radius ·
          // true scale" were written straight across the ship. A 7 cm craft and a 12,742 km planet have no
          // business sharing a frame, so the moon system stands down while the ship is up and returns when
          // it is dismissed. Nothing is destroyed; the rung is simply given to one subject at a time.
          // THE MOON SYSTEM STAYS UP. It used to be stood down here to give the ship a clear rung, which
          // was defensible when the ship was 400 km wide and dominated the view — and indefensible the
          // moment it could LAND, because a lander with no world under it has nowhere to go. At 24 m it
          // obscures nothing anyway, and the parent globe is the landing site.
          try { if (root.__fieldMoons) root.__fieldMoons.setVisible(true); } catch (e) {}
          // FRAMED FROM THE SHIP-ONLY SPAN, recorded during the load. Box3.setFromObject includes INVISIBLE
          // children, so re-measuring here pulled in the hidden 13,298 km Earth and put the camera 5.3
          // billion units out. I documented this exact trap on the XELA ship (its COLLISION proxy) and then
          // walked into it again — hence using the box that was already computed from the cluster.
          // ── WHERE IT ARRIVES, AND HOW THE CAMERA FRAMES IT ────────────────────────────────────
          // master asked for the original arrangement back: orbiting the SUN, with the camera where it was
          // when the ship was first created. This block used to hardcode the LOCAL rung — a 400 km Earth
          // orbit — and point the camera at the frame ORIGIN rather than at the craft.
          // attachTo() now decides both the drawn size and the circuit for whichever rung is current.
          self.attachTo(root.__dfRung || 'system');
          if (model) {
            if (systemMode && root.__fieldPlanets) {
              // BESIDE XELA if she is up — master wants them together — otherwise the Earth-Sun L4 point,
              // 60° ahead of Earth on Earth's own orbit. The flight tick re-evaluates this every frame, so
              // if she is loaded later the jelbean closes on her by itself.
              var stn0 = xelaStation();
              if (stn0) {
                model.position.copy(stn0.pos);
                nearXela = true; stationInfo = stn0;
              }
              if (!stn0) {
                var eh0 = root.__fieldPlanets.group.getObjectByName('planet-earth');
                if (eh0) {
                  var l4 = lagrangeL4({ x: eh0.position.x, y: eh0.position.y, z: eh0.position.z });
                  model.position.set(l4.x, l4.y, l4.z);
                }
              }
            } else {
              var pc0 = parentCentreAndRadius();     // on the moons rung, a 400 km orbit — the ISS's altitude
              if (pc0) model.position.set(pc0.centre.x, pc0.centre.y, pc0.centre.z + pc0.radiusUnits + 0.400);
            }
          }
          // THE CAMERA AS IT WAS WHEN THE SHIP WAS FIRST CREATED: the page's own orbit rig, targeting the
          // CRAFT at 2.4 of its spans. No camera driver is imposed — CHASE and SEAT are there when wanted.
          // Any driver left from a previous showing is released first, along with the near/far planes it
          // borrowed, or the rig would inherit a 0.48 m near plane and a wrecked depth range.
          self.view('off');
          // FOLLOW the craft rather than snapshotting where it happens to be: it is flying, and its circuit
          // is wider than this distance. Framed at 2.4 spans, which is the distance the camera was given
          // when the ship was first created.
          // 2.4 SPANS, OR THE NEAREST DISTANCE THIS RUNG CAN ACTUALLY RENDER — whichever is further.
          // The system rung sets near = 0.002 AU (299,000 km) to hold depth precision across 30 AU, and
          // 2.4 spans of this craft is 229,423 km. The ship sat INSIDE the near plane and was clipped away
          // entirely: dead centre on screen, 2.4 spans out, and completely invisible. Framing something
          // closer than the rung can draw is not framing it, so the distance is floored by the clip.
          var wantDist = status.drawnSpan * 2.4;
          var camNear = root.__dfCam ? root.__dfCam.near : 0;
          if (camNear > 0 && wantDist < camNear * 1.6) wantDist = camNear * 1.6;
          status.framedAtSpans = +(wantDist / status.drawnSpan).toFixed(2);
          if (root.__dfFollowObject && model) {
            root.__dfFollowObject(model, wantDist);
          } else if (root.__dfSetTarget && model) {
            root.__dfSetTarget(model.position, wantDist);
          }
          self.fly(true, 12);
          console.log('[field-jelbean] ' + self.caption());
          return status;
        }).catch(function (e) {
          console.warn('[field-jelbean] ' + e.message);
          return status;
        });
      },
      // ── THE DOOR ──────────────────────────────────────────────────────────────────────────────
      // Hinged on its own edge, not spun about its centre: a door pivoted through the middle scissors
      // through the hull. The hinge is placed at the edge of the DOOR part's own bounding box, so it comes
      // from the geometry master modelled rather than from a guess.
      openDoor: function (open) {
        var d = this.part('DOOR');
        if (!d) return null;
        if (!doorHinge) {
          d.updateMatrixWorld(true);
          var bb = new T.Box3().setFromObject(d), sz = new T.Vector3(), c = new T.Vector3();
          bb.getSize(sz); bb.getCenter(c);
          doorHinge = new T.Group();
          doorHinge.name = 'door-hinge';
          // hinge on the −X edge, which is where this door meets the shell
          doorHinge.position.set(c.x - sz.x * 0.5, c.y, c.z);
          d.parent.add(doorHinge);
          d.position.sub(doorHinge.position);
          doorHinge.add(d);
        }
        doorTarget = (open === false) ? 0 : 1;
        doorMoving = true;
        return doorTarget === 1;
      },
      doorOpen: function () { return doorU > 0.5; },
      doorProgress: function () { return +doorU.toFixed(3); },

      // ── THE VIEWS ─────────────────────────────────────────────────────────────────────────────
      // 'seat'  — inside, looking out through the face glass, rolling with every bank
      // 'chase' — behind and above, so master can WATCH the jelbean fly against space
      // 'off'   — hand the camera back to the page's own orbit and WASD
      view: function (mode) {
        var self = this;
        camMode = (mode === 'seat' || mode === 'chase') ? mode : 'off';
        if (camMode === 'off') {
          root.__dfCamDriver = null;
          self.pilot(false);
          // hand the near/far planes back to the rung that owns them
          if (root.__dfRestoreClip) root.__dfRestoreClip();
          return camMode;
        }
        // opening the door for the seat view is the honest thing: you cannot sit in a sealed craft
        if (camMode === 'seat') self.openDoor(true);
        // ── A CAMERA BUTTON DOES NOT TOUCH THE FLIGHT MODE ────────────────────────────────────
        // CHASE used to call pilot(true) here, so a button labelled "watch the jelbean fly, from behind"
        // silently killed the autopilot and seized the stick — master checked and found exactly this: the
        // buttons did not do what they said. Camera and control are separate concerns and now separate
        // buttons. CHASE and SEAT are eyes; PILOT is hands. You can watch the loop from the seat.
        root.__dfCamDriver = function () {
          if (!model || !model.visible) return false;
          var span = status.drawnSpan || 0.4;
          var o = (camMode === 'seat') ? seatOffset(span) : chaseOffset(span);
          // WHERE THE EYE GOES. Measured the ship's own frame first: GLASFACE, SCREENFACE, EYES and mouth all
          // sit at POSITIVE z (0.017-0.030) while BACKBOOSTER, the wings and backheadfin sit at NEGATIVE z —
          // so the face is +Z and the flight, which uses +Z as forward, has the jelbean travelling face-first.
          // That was worth checking rather than assuming; it could as easily have been flying backwards.
          // The SEAT itself is at (0, −0.019, −0.004): below and just behind centre, INSIDE an opaque shell.
          // Sitting the camera exactly there showed the inside of the hull, which is honest but useless — so
          // the eye is placed at the FACE GLASS and looks out through it. That is the view the pilot in that
          // seat actually has, and it is what master asked for.
          var base = new T.Vector3();
          if (camMode === 'seat') {
            var glass = self.part('GLASFACE') || self.part('SEAT');
            if (glass) {
              glass.updateMatrixWorld(true);
              new T.Box3().setFromObject(glass).getCenter(base);
            } else base.copy(model.position);
          } else {
            base.copy(model.position);
          }
          // the offset is in the SHIP's frame, so both views bank with it
          var off = new T.Vector3(o.x, o.y, o.z).applyQuaternion(model.quaternion);
          var eye = base.clone().add(off);
          // ── ON THE GROUND, CHASE FROM THE SURFACE FRAME ─────────────────────────────────────
          // A ship's-frame offset is right in flight and wrong once landed: the craft rests on its engines
          // with +Z at the sky, so "behind" is straight DOWN into the planet. Clamping the eye up to the
          // surface then left it 2.4 m above the ship's centre — INSIDE the hull, which rendered as a black
          // mass with the ship nominally dead-centre on screen. A landed chase camera belongs in the
          // SURFACE frame: up a little, back a little, looking at the craft on its ground.
          if (camMode === 'chase' && landed) {
            var gUp = new T.Vector3().subVectors(model.position, landed.node.getWorldPosition(
              new T.Vector3())).normalize();
            // any stable tangent will do; the world Y axis unless we are standing at a pole
            var hint = Math.abs(gUp.y) > 0.98 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
            var tangent = new T.Vector3().crossVectors(gUp, hint).normalize();
            eye.copy(model.position)
              .addScaledVector(gUp, span * 1.1)         // above the craft
              .addScaledVector(tangent, span * 2.4);    // and off to one side, clear of the hull
          }
          var look = (camMode === 'seat')
            ? eye.clone().add(new T.Vector3(0, 0, 1).applyQuaternion(model.quaternion).multiplyScalar(span * 6))
            : model.position.clone();
          var camUp = new T.Vector3(0, 1, 0).applyQuaternion(model.quaternion);
          // ON THE GROUND, UP IS THE SURFACE NORMAL. Taking "up" from the ship's own Y is right in flight —
          // it is what makes the view roll with a bank — and wrong once landed, because a craft resting on
          // its engines has its Y lying TANGENTIAL to the ground. The result was a HORIZON RUNNING
          // VERTICALLY down the screen: correct geometry, camera rolled 90°, and obviously wrong on sight.
          if (landed) {
            camUp.subVectors(model.position, landed.node.getWorldPosition(new T.Vector3())).normalize();
          }
          var cam = root.__dfCam;
          // A 24 m CRAFT NEEDS A NEAR PLANE TO MATCH. The moons rung sets near = 0.2 units = 200 KM, so at
          // true scale the entire ship sits inside it and vanishes. Clipping is a property of what you are
          // looking at, not of the rung alone, so the driver sets it and hands it back on release.
          // ── THE CAMERA MUST NOT GO UNDERGROUND ────────────────────────────────────────────────
          // The chase eye sits behind the ship along its own -Z. A LANDED jelbean rests on its engines with
          // +Z at the sky, so "behind" points straight into the planet — and the first landing screenshot
          // was 100% black because the camera was 42 m under Earth's surface with the back faces culled.
          // Any chase camera near a surface needs this; it is not specific to landing.
          var gb = nearestBody();
          if (gb) {
            var upC = new T.Vector3().subVectors(eye, gb.centre);
            var rC = upC.length();
            if (rC > 1e-12) {
              upC.divideScalar(rC);
              var localC = eye.clone().sub(gb.centre).applyQuaternion(
                gb.node.getWorldQuaternion(new T.Quaternion()).invert());
              var surfC = (root.__fieldMoons && root.__fieldMoons.ellipsoidRadiusKm
                ? root.__fieldMoons.ellipsoidRadiusKm(gb.radiusKm, gb.flattening,
                    latitudeOf(localC.x, localC.y, localC.z))
                : gb.radiusKm) / 1000;
              var floorR = surfC + span * 0.6;                 // a little clearance, not the surface itself
              if (rC < floorR) eye.copy(gb.centre).addScaledVector(upC, floorR);
            }
          }
          var wantNear = Math.max(1e-7, span * 0.02);
          if (Math.abs(cam.near - wantNear) > wantNear * 0.1) {
            cam.near = wantNear;
            cam.updateProjectionMatrix();
          }
          cam.position.copy(eye);
          cam.up.copy(camUp);
          cam.lookAt(look);
          return true;
        };
        return camMode;
      },
      viewMode: function () { return camMode; },

      // ── PILOT IT ──────────────────────────────────────────────────────────────────────────────
      // Master: "I want to operate the jelbean ship if I click CHASE." So CHASE hands over the controls.
      // NEWTONIAN, because this is a vacuum: thrust changes velocity and nothing slows you down again, so you
      // coast until you thrust the other way. That is not a difficulty setting, it is what space is — and it
      // is why the brake is a retro-thrust rather than a friction term. A small damping remains on the
      // ROTATION only, standing in for the reaction wheels a real craft trims its attitude with.
      //   W / S   thrust forward / retro-brake        A / D   yaw
      //   R / F   pitch up / down                     Q / E   roll
      //   shift   boost                               space   all-stop (kill the velocity)
      // ── TAKE THE STICK, OR GIVE IT BACK ──────────────────────────────────────────────────────
      // Master: "while the jelbean is travelling I want to use a manual travel feature". So the handover
      // happens IN FLIGHT and has to be seamless. Zeroing the velocity here — which is what it used to do —
      // would stop a moving craft dead the instant you took over, which is not a handover, it is a
      // handbrake. The craft keeps the momentum the autopilot had built: the loop's own measured velocity,
      // and its current attitude. You take over mid-course and simply carry on.
      pilot: function (on) {
        var want = (on !== false);
        if (want && !piloting) {
          vel.copy(loopVel);                         // inherit the speed it was already carrying
          angVel.set(0, 0, 0);
          flying = false;                            // the autopilot lets go
        } else if (!want && piloting) {
          autoland = false;
          landed = null;                             // handing back to the autopilot means leaving the ground
          flying = true;                             // and the loop resumes from where the ship now is
          flyStart = lastTickMs;
          loopAnchor = model ? model.position.clone() : null;
          loopAnchorBase = null;                     // recomputed on the first autopilot frame
        }
        piloting = want;
        return piloting;
      },
      isPiloting: function () { return piloting; },
      isAutopilot: function () { return !!flying && !piloting; },
      nearXela: function () { return nearXela; },
      station: function () {
        if (!stationInfo) return null;
        var own = status.drawnSpan || 1;
        return { metres: +stationInfo.metres.toFixed(1),
          askedForMetres: STANDOFF_METRES, widened: stationInfo.widened,
          clearanceInOwnSpans: +(stationInfo.clearance / own).toFixed(3),
          circuitRadiusInOwnSpans: +(loopRadius / own).toFixed(2) };
      },
      standoffMetres: function (m) {
        if (m > 0) STANDOFF_METRES = Math.max(20, Math.min(100000, +m));
        return STANDOFF_METRES;
      },

      // ── LANDING, the public controls ─────────────────────────────────────────────────────────
      // land() runs the guided descent; landing MANUALLY is equally possible, because gravity is on
      // whenever the ship is piloted near a body and the touchdown gate does not care who flew it.
      land: function (on) {
        autoland = (on !== false);
        if (autoland) { piloting = true; flying = false; }
        return autoland;
      },
      isLanding: function () { return autoland; },
      // launch() is a real burn: it must beat the local weight to leave, so it goes to full boost and
      // lifts along the LOCAL VERTICAL — which on a rotating body is not the same direction twice.
      launch: function () {
        if (!landed || !model) return null;
        var qb = landed.node.getWorldQuaternion(new T.Quaternion());
        var upW = landed.localPos.clone().applyQuaternion(qb).normalize();
        var was = landed.body;
        landed = null; autoland = false;
        var span3 = status.drawnSpan || 2.4e-5;
        vel.copy(upW.multiplyScalar(span3 * 2.4));               // a shove clear of the ground
        model.position.addScaledVector(upW.clone().normalize(), span3 * 0.35);
        throttleManual = 1;
        return { launchedFrom: was };
      },
      isLanded: function () { return !!landed; },
      landedOn: function () {
        if (!landed) return null;
        var lp = landed.localPos, lh = Math.sqrt(lp.x * lp.x + lp.z * lp.z);
        return { body: landed.body, gravityMps2: +landed.gravity.toFixed(3),
          touchdownMps: landed.impactMps,
          latDeg: +(Math.atan2(lp.y, lh) * 180 / Math.PI).toFixed(3),
          lonDeg: +(Math.atan2(lp.z, lp.x) * 180 / Math.PI).toFixed(3) };
      },
      lastContact: function () { return lastContact ? JSON.parse(JSON.stringify(lastContact)) : null; },
      // every body currently within reach, with the weight it would give the ship
      targets: function () {
        if (!root.__fieldMoons || !root.__fieldMoons.landables) return [];
        var m = model;
        return root.__fieldMoons.landables().filter(function (b) {
          // only bodies in the ship's OWN frame can have a meaningful altitude — see inSameFrame
          return b.node && b.node.parent && m && inSameFrame(b.node, m, root.__dfScene);
        }).map(function (b) {
          var d = b.node && b.node.parent && m
            ? b.node.getWorldPosition(new T.Vector3()).distanceTo(m.position) - b.radiusKm / 1000 : null;
          return { name: b.name, radiusKm: b.radiusKm, gravityMps2: +b.surfaceGravity.toFixed(3),
            altitudeKm: d === null ? null : +(d * 1000).toFixed(0) };
        }).sort(function (a, c) { return (a.altitudeKm || 0) - (c.altitudeKm || 0); });
      },
      setGravity: function (on) { gravityOn = (on !== false); return gravityOn; },
      touchdownLimitMps: function () { return TOUCHDOWN_LIMIT_MPS; },
      // the craft's velocity, in m/s, settable — this is how a hard arrival gets exercised for real
      // rather than only in the unit test for restitution()
      velocityMps: function (set) {
        if (!vel) return null;
        if (set && isFinite(set.x)) vel.set(set.x / 1e6, set.y / 1e6, set.z / 1e6);
        return { x: vel.x * 1e6, y: vel.y * 1e6, z: vel.z * 1e6, speed: vel.length() * 1e6 };
      },
      shipState: function () {
        return { speedMetresPerSec: +(vel.length() * 1e6).toFixed(2),
          lengthMetres: SHIP_LENGTH_M, piloting: piloting,
          throttle: +throttleManual.toFixed(2) };
      },
      setLengthMetres: function (m) {
        SHIP_LENGTH_M = Math.max(1, Math.min(5000, +m || 24));
        if (model && status.measuredMetres) {
          var k2 = fitFactor(status.measuredMetres, SHIP_LENGTH_M / 1e6);
          model.scale.setScalar(k2);
          status.fitFactor = k2;
          if (!status.drawnSpan) status.drawnSpan = status.measuredMetres * k2;
          status.lengthMetres = SHIP_LENGTH_M;
        }
        return SHIP_LENGTH_M;
      },

      // ── FLY THE LOOP ──────────────────────────────────────────────────────────────────────────
      // The ship is driven along the parametrised path with its attitude built from the tangent, so the nose
      // leads and the craft banks into each turn. `secondsPerLoop` is real seconds, and the readout says it.
      fly: function (on, secondsPerLoop) {
        if (!model) return false;
        flying = (on !== false);
        loopSeconds = Math.max(2, Math.min(120, +secondsPerLoop || 12));
        if (!flying) {
          model.position.set(0, 0, 0);
          model.quaternion.identity();
          model.rotation.z = 0;
        } else {
          flyStart = Date.now();
        }
        return flying;
      },
      flying: function () { return flying; },
      // ── WHY THE SHIP WAS NOT ON THE SYSTEM RUNG, and the fix ──────────────────────────────────
      // Master pressed SYSTEM and saw nothing. Two real reasons, both measured: the ship lives in the MOONS
      // frame, which the system rung hides by design; and even unhidden it is 0.4 local units = 400 km =
      // 2.67e-6 AU, against Earth's drawn radius of 0.00213 AU — 800× smaller than the planet beside it, so
      // a fraction of a pixel. Hiding it was not the whole story; it was invisible either way.
      // So on the system rung the ship MOVES FRAME: it flies its loop beside Earth, follows Earth along its
      // orbit, and is drawn at a stated exaggeration so it can actually be seen. On the moons rung it returns
      // to the local frame at true scale. Both facts are in the readout.
      attachTo: function (rung) {
        if (!model) return null;
        var frames = root.__dfFrames;
        var target = (rung === 'system') ? frames.system : frames.local;
        if (model.parent !== target) target.add(model);
        if (trail && trail.parent !== target) target.add(trail);
        systemMode = (rung === 'system');
        // THE SHIP ITSELF IS RESIZED, not merely its circuit. This was the gap: attachTo set the loop radius
        // per rung but left the model at its local-rung 24 m, which on the system rung is 1.6e-10 AU — a
        // craft too small to occupy a single pixel, invisible beside a magnified Earth.
        var want = sizeForRung(systemMode);
        if (status.measuredMetres > 0) {
          var k = fitFactor(status.measuredMetres, want);
          model.scale.setScalar(k);
          status.fitFactor = k;
          status.drawnSpan = want;
        }
        if (systemMode) {
          loopRadius = want * 4.2;
          // the exaggeration, stated: how many times its true 24 m the craft is being drawn
          status.systemExaggeration = Math.round(want * 149597870.7 * 1000 / SHIP_LENGTH_M);
          status.trueScale = false;
        } else {
          loopRadius = want * 2.2;
          status.systemExaggeration = 1;
          status.trueScale = true;
        }
        return rung;
      },
      systemMode: function () { return systemMode; },
      loopSeconds: function () { return loopSeconds; },
      // where the ship is on its circuit, 0..1 — so a test can check the path rather than guess at it
      loopPhase: function () {
        if (!flying) return null;
        return ((Date.now() - flyStart) / 1000 / loopSeconds) % 1;
      },
      hide: function () {
        if (root.__dfNote) root.__dfNote('jelbean', null);
        if (root.__dfFollowObject) root.__dfFollowObject(null);      // stop following a hidden ship
        if (model) model.visible = false;
        try { if (root.__fieldMoons) root.__fieldMoons.setVisible(true); } catch (e) {}   // give the rung back
        return false;
      },
      model: function () { return model; },
      // every part addressable by its Blender name — that is what those names are for
      part: function (needle) {
        var n = String(needle || '').toLowerCase(), hit = null;
        Object.keys(parts).forEach(function (k) { if (!hit && k.toLowerCase().indexOf(n) >= 0) hit = parts[k]; });
        return hit;
      },
      partNames: function () { return Object.keys(parts); },
      // the scenery is hidden, not gone — this puts the file's own Earth and Moon back if ever wanted
      showScene: function (v) {
        if (!model) return null;
        var bb = new T.Box3(), ss = new T.Vector3();
        model.traverse(function (o) {
          if (!o.isMesh || !o.geometry) return;
          o.geometry.computeBoundingBox();
          bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); bb.getSize(ss);
          if (isScenerySize(Math.max(ss.x, ss.y, ss.z))) o.visible = !!v;
        });
        return !!v;
      },
      setAside: function () { return setAside.slice(); },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      caption: function () {
        return '🫘 jelbean ship · ' + status.shipParts + ' named parts, ' + status.triangles.toLocaleString()
          + ' triangles · ' + status.sceneryHidden + ' scenery nodes set aside (the file carries its own Earth, '
          + 'Moon and starmap; the dreamfield\'s are Horizons-verified, so those are hidden not used) · '
          + 'measured ' + status.measuredMetres + ' m in the file, flown as a ' + SHIP_LENGTH_M
          + ' m craft — TRUE scale on the moons rung (' + (SHIP_LENGTH_M / 1e6).toExponential(1)
          + ' units), drawn ×' + (status.systemExaggeration || 1).toLocaleString()
          + ' on the system rung where a 24 m craft cannot be seen beside a ×50 planet'
          + (status.ignoredExtensions.length ? ' · r128 ignores ' + status.ignoredExtensions.length
              + ' material extensions (' + status.ignoredExtensions.map(function (e) {
                  return e.replace('KHR_materials_', ''); }).join(', ') + ')' : '');
      }
    };
    console.log('[field-jelbean] ready — 17.8 MB is fetched on demand, not on load. __fieldJelbean.show()');
  }

  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
