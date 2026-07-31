/* ══════════════════════════════════════════════════════════════
   field-xela.js — 🛳 THE XELA, in the rebuilt dreamfield.

   Master: "i need XELASHIP IN DREAMFIELD". It was not there. A field-xela.js exists only under
   public/dreamfield/legacy/, written for the OLD field — waypoints, field-dreams.js, 1 unit = 63.71 km —
   none of which survived the rebuild. This is the module for the CURRENT field and its four-rung ladder.

   WHAT IS REUSED RATHER THAN REBUILT. The station wiring already exists and is good:
   farmforge/lib/xela-ship.js discovers the ship's named parts and exposes semantic lanes — lights, screens,
   eyes, collision, boosters, polywog, portal, seats — as XelaShip.mount({root, THREE}) → window.__xela.
   This module does NOT reimplement any of that; it loads the asset, places it, and hands the loaded root to
   XelaShip. CLAUDE.md's first hard rule is not to add a fifth of something that exists, and the lights and
   boosters exist.

   THE ASSET, MEASURED NOT ASSUMED (/var/www/scenes/02a467c3/scene.glb, served at /scenes/…):
     2,099,020 bytes · glTF 2.0 · 20 meshes · 25 nodes · 20 materials · 7 textures · 153,024 triangles
     extensionsRequired: EXT_meshopt_compression, EXT_texture_webp, KHR_mesh_quantization,
                         KHR_texture_transform
   All four are required, so the load FAILS OUTRIGHT without window.MeshoptDecoder — it is not optional
   here, and the page already loads it for the jelbean. Nine extensions are used; r128 honours the four
   required ones and ignores the KHR_materials_* set (clearcoat, transmission, ior, specular,
   emissive_strength), which is stated in status() rather than left as a silent quality difference.

   ITS SIZE, MEASURED — and the measurement corrected me. Reading the file's JSON I reasoned that because
   positions are normalized shorts under KHR_mesh_quantization each node's scale IS its half-extent, so the
   22.839 on `ext body` meant a hull 45.68 units across. That was WRONG: node scales are local half-extents
   and say nothing about where the nodes sit, so the union of the placed meshes is larger. Loaded through the
   real decoder and measured with Box3 over the visible non-proxy meshes, the hull is 81.423 units. The
   estimate is left written down above because a plausible bit of arithmetic being off by 78% is the reason
   this module measures at load instead of trusting the header.
   XELA is flown as a 46 m craft — suiting what is actually modelled, a bridge with crew seats, booths,
   display fishtanks, a podium, a main screen and a gate. That figure is STATED, and setLengthMetres()
   changes it. The triangle count reported at runtime (150,294) is HULL ONLY; the file's 153,024 includes
   the COLLISION proxy, which is hidden and not counted.

   A trap that did NOT bite, checked anyway: COLLISION is a physics proxy and Box3.setFromObject includes
   invisible children, which put the camera 5.3 billion units out on the jelbean. Here COLLISION's
   half-extent is 22.690 — SMALLER than the 22.839 hull — so it never inflated the box. It is still hidden
   and still excluded from the measurement, because relying on it staying smaller would be luck.

   WHERE IT SITS: the Earth-Sun L5 point, 60° BEHIND Earth on Earth's own orbit. L4 is where the jelbean
   parks, and L5 is its mirror — the other of the two stable Lagrange points, real enough that trojans
   occupy both. So the two craft orbit the Sun on the same orbit at the same period without ever meeting.

   Exposes window.__fieldXela. Node self-test: `node public/dreamfield/field-xela.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var URL_GLB = '/scenes/02a467c3/scene.glb';
  var XELA_LENGTH_M = 46;                  // derived from the file's own `ext body` extent; stated, settable
  var SYSTEM_FRACTION_OF_EARTH = 0.42;     // on the system rung, a fraction of Earth's DRAWN radius

  // ── pure helpers (node-tested) ────────────────────────────────────────────────────────────────
  // COLLISION is a physics proxy, not scenery. Named exactly in this asset, but matched loosely so a
  // re-export that renames it COLLISION.001 does not silently start being drawn.
  function isCollisionProxy(name) {
    return /^collision/i.test(String(name || '').replace(/[\s_]+/g, ''));
  }
  // Screens, lights and boosters are FUNCTION lanes owned by XelaShip; this module only needs to know
  // whether a node is one so it can report what the wiring found.
  function laneOf(name) {
    var n = String(name || '');
    if (isCollisionProxy(n)) return 'collision';
    if (/screen/i.test(n)) return 'screen';
    if (/light|turtle|strip|disk/i.test(n)) return 'light';
    if (/booster/i.test(n)) return 'booster';
    if (/eye/i.test(n)) return 'eye';
    if (/seat|booth|fishtank/i.test(n)) return 'crew';
    if (/polywog/i.test(n)) return 'computer';
    if (/portal|gate/i.test(n)) return 'portal';
    if (/glass/i.test(n)) return 'glass';
    return 'hull';
  }
  // Scale a measured span onto a wanted span, never dividing by zero.
  function fitFactor(measuredMax, targetMax) {
    if (!(measuredMax > 0) || !(targetMax > 0)) return 1;
    return targetMax / measuredMax;
  }
  // 60° BEHIND Earth: L5, the mirror of the jelbean's L4. The system frame lays the ecliptic in XZ, so
  // the normal is Y and the lead is negative.
  function rotateAboutEclipticNormal(pos, deg) {
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return { x: pos.x * c - pos.z * s, y: pos.y, z: pos.x * s + pos.z * c };
  }
  function lagrangeL5(earthSystemPos) {
    if (!earthSystemPos) return null;
    return rotateAboutEclipticNormal(earthSystemPos, -60);
  }
  // A framing distance that this rung can actually RENDER. The system rung clips at 0.002 AU to hold depth
  // precision across 30 AU; framing a craft closer than that draws nothing at all, which cost real time on
  // the jelbean — it sat dead-centre on screen and invisible. Floored by the clip.
  function framingDistance(span, camNear) {
    var want = span * 2.6;
    if (camNear > 0 && want < camNear * 1.6) want = camNear * 1.6;
    return want;
  }

  // ── GOING ABOARD — following /field/'s own boardXela(), which is the established pattern ──────
  // public/field/index.html:601 finds an anchor by matching /interior|podium|floor/i, lifts it 1.2 m for
  // eye height, saves the camera to restore on disembark, walks with WASD and toggles on E. That is what is
  // followed here rather than invented, including the key.
  var DECK_RE = /interior|podium|floor/i;
  function isDeckAnchor(name) { return DECK_RE.test(String(name || '')); }
  // THE SCALE BRIDGE, which /field/ did not need and this page cannot do without. There the ship sat in a
  // scene whose units were metres, so 1.2 simply meant 1.2 m. Here the moons rung is 1 unit = 1000 km, so a
  // hard-coded 1.2 would put the eye 1,200 km up — 26,087 ship-lengths above her deck. Every interior length
  // is therefore given in METRES and converted through the drawn span, which makes it correct on any rung
  // without caring what that rung's unit happens to be.
  function metresToUnits(metres, drawnSpan, lengthMetres) {
    if (!(drawnSpan > 0) || !(lengthMetres > 0)) return 0;
    return metres * (drawnSpan / lengthMetres);
  }
  function eyeHeightUnits(drawnSpan, lengthMetres) {
    return metresToUnits(1.2, drawnSpan, lengthMetres);      // /field/'s own eye height above her deck
  }
  // Walking speed, also in real metres per second, so it feels the same at either rung's scale.
  function walkSpeedUnits(drawnSpan, lengthMetres, running) {
    return metresToUnits(running ? 4.4 : 1.5, drawnSpan, lengthMetres);
  }
  // Keep the walker on her deck: a bubble around the boarding anchor, in metres.
  function clampToDeck(local, anchor, radiusUnits) {
    var dx = local.x - anchor.x, dy = local.y - anchor.y, dz = local.z - anchor.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    if (d <= radiusUnits || d === 0) return { x: local.x, y: local.y, z: local.z, clamped: false };
    var k = radiusUnits / d;
    return { x: anchor.x + dx * k, y: local.y, z: anchor.z + dz * k, clamped: true };
  }
  // The forge, overlaid — /field/index.html:657 exactly: embed=1 is the flag that skips the forge's intro
  // gate when it is opened inside another scape, which forge/index.html:382 documents as being for this.
  function forgeEmbedUrl(sceneId) {
    return '/forge/?scene=' + encodeURIComponent(sceneId || '') + '&embed=1';
  }

  // ── node self-test ────────────────────────────────────────────────────────────────────────────
  if (typeof window === 'undefined') {
    var fails = 0;
    var A = function (ok, msg) { if (!ok) { console.log('FAIL ' + msg); fails++; } };
    A(isCollisionProxy('COLLISION'), 'the exact name is a proxy');
    A(isCollisionProxy('collision.001') && isCollisionProxy(' COLLISION '),
      'a re-export that renames or pads it is still caught');
    A(!isCollisionProxy('ext body') && !isCollisionProxy('') && !isCollisionProxy(null),
      'the hull, an empty name and null are not proxies');
    // the lanes, against this asset's REAL node names
    A(laneOf('LARG MAIN SCREEN') === 'screen' && laneOf('podium screen ') === 'screen', 'screens');
    A(laneOf('top grid turtle light') === 'light' && laneOf('cenjtral disk') === 'light',
      'lights, including the asset’s own spelling of "cenjtral disk"');
    A(laneOf('under boosters') === 'booster', 'boosters');
    A(laneOf('left inner eye ball') === 'eye', 'eyes');
    A(laneOf('seats') === 'crew' && laneOf('booths display fishtanks') === 'crew', 'crew furniture');
    A(laneOf('polywog ships computer dreamball') === 'computer', 'the ship computer');
    A(laneOf('RIGHT gate SCREEN plate sm') === 'screen', 'a gate plate that is also a screen reads as screen');
    A(laneOf('front glass') === 'glass', 'glass');
    A(laneOf('ext body') === 'hull' && laneOf('interior') === 'hull', 'everything else is hull');
    A(laneOf('COLLISION') === 'collision', 'and the proxy has its own lane');
    // fitting
    A(Math.abs(fitFactor(45.68, 0.000046) - 0.000046 / 45.68) < 1e-18, 'the hull fits onto 46 m');
    A(fitFactor(0, 1) === 1 && fitFactor(1, 0) === 1 && fitFactor(-3, 1) === 1,
      'a degenerate or negative span never divides by zero');
    // L5 must be the MIRROR of L4: same radius, 60° the other way, and 120° from L4
    var e = { x: 1, y: 0, z: 0 };
    var l5 = lagrangeL5(e), l4 = rotateAboutEclipticNormal(e, 60);
    A(Math.abs(Math.sqrt(l5.x * l5.x + l5.y * l5.y + l5.z * l5.z) - 1) < 1e-12,
      'L5 sits at the same distance from the Sun as Earth — same orbit, same period');
    A(Math.abs(Math.acos(l5.x * e.x + l5.y * e.y + l5.z * e.z) * 180 / Math.PI - 60) < 1e-9,
      'exactly 60° from Earth');
    A(l5.z < 0, 'and BEHIND it, not ahead — the opposite side from L4');
    var sep = Math.acos(Math.max(-1, Math.min(1, l4.x * l5.x + l4.y * l5.y + l4.z * l5.z))) * 180 / Math.PI;
    A(Math.abs(sep - 120) < 1e-9, 'so L4 and L5 are 120° apart and the two craft never meet');
    A(l5.y === 0, 'it stays in the ecliptic');
    A(lagrangeL5(null) === null, 'with no Earth position there is no L5 to offer');
    var v = { x: 0.3, y: -0.7, z: 1.1 }, r = rotateAboutEclipticNormal(v, 137);
    A(Math.abs(Math.hypot(r.x, r.y, r.z) - Math.hypot(v.x, v.y, v.z)) < 1e-12,
      'the rotation preserves length');
    A(r.y === v.y, 'and the out-of-plane component');
    // framing must respect the clip
    A(Math.abs(framingDistance(0.001, 0) - 0.0026) < 1e-12, 'with no clip it is 2.6 spans');
    A(framingDistance(0.0001, 0.002) === 0.002 * 1.6,
      'inside the clip it is pushed out to 1.6 near-planes — otherwise nothing renders at all');
    A(Math.abs(framingDistance(0.01, 0.002) - 0.026) < 1e-15, 'well outside the clip, 2.6 spans stands');
    A(framingDistance(0.01, 0.002) > 0.002, 'and the result is always beyond the near plane');
    // ── ABOARD ──────────────────────────────────────────────────────────────────────────────────
    A(isDeckAnchor('interior') && isDeckAnchor('podium') && isDeckAnchor('floor.001'),
      "the three names /field/ boards by are all present in this asset");
    A(!isDeckAnchor('ext body') && !isDeckAnchor('COLLISION') && !isDeckAnchor(''),
      'the hull, the proxy and an empty name are not deck anchors');
    // THE SCALE BRIDGE is the whole reason this is not a copy of /field/. 1.2 m must mean 1.2 m at BOTH
    // rungs. (I first asserted the two spans differ by a factor of a billion; they differ by 19.45, because
    // the rungs use DIFFERENT UNITS — 1 AU against 1000 km — and the span numbers are not comparable as
    // bare figures. The test caught the claim, so the claim was corrected to the measurement.)
    var LOCAL = 46 / 1e6;                 // true scale on the moons rung: 4.6e-5 units of 1000 km
    var SYS = 0.00213 * 0.42;             // the system rung's drawn span, in AU
    A(Math.abs(metresToUnits(46, LOCAL, 46) - LOCAL) < 1e-18,
      'her own length in metres converts back to exactly her drawn span');
    A(Math.abs(metresToUnits(46, SYS, 46) - SYS) < 1e-18, 'and does so at the other rung too');
    A(Math.abs(eyeHeightUnits(LOCAL, 46) - 1.2 * LOCAL / 46) < 1e-21, 'eye height is 1.2 m of her length');
    // what the conversion is actually FOR: on the moons rung 1.2 m is 1.2e-6 units, and a bare 1.2 would be
    // 1,200 km — 26,087 ship-lengths above her deck. That is the failure being prevented.
    A(Math.abs(eyeHeightUnits(LOCAL, 46) * 1e6 - 1.2) < 1e-9,
      'on the moons rung the eye lands 1.20 m above the deck, in real metres');
    A(1.2 / eyeHeightUnits(LOCAL, 46) > 1e5,
      'whereas a hard-coded 1.2 would be over 100,000 times too high — the bug this converts away');
    A(Math.abs(eyeHeightUnits(SYS, 46) / eyeHeightUnits(LOCAL, 46) - SYS / LOCAL) < 1e-9,
      'the eye height scales with the drawn span and nothing else');
    A(metresToUnits(1.2, 0, 46) === 0 && metresToUnits(1.2, LOCAL, 0) === 0,
      'a zero span or zero length never divides by zero');
    A(walkSpeedUnits(LOCAL, 46, true) > walkSpeedUnits(LOCAL, 46, false), 'running beats walking');
    A(Math.abs(walkSpeedUnits(LOCAL, 46, false) / metresToUnits(1, LOCAL, 46) - 1.5) < 1e-9,
      'a walk is 1.5 m/s in her own scale, not in scene units');
    // the deck bubble
    var anc = { x: 0, y: 0, z: 0 };
    var inside = clampToDeck({ x: 1, y: 5, z: 0 }, anc, 10);
    A(!inside.clamped && inside.x === 1, 'inside the bubble nothing moves');
    A(inside.y === 5, 'and height is never touched — the deck constrains where you stand, not how tall you are');
    var out = clampToDeck({ x: 30, y: 2, z: 40 }, anc, 10);
    A(out.clamped && Math.abs(Math.hypot(out.x, out.z) - 10) < 1e-12,
      'outside it, you are pulled back to the rim, keeping your bearing');
    A(out.y === 2, 'still without changing height');
    A(clampToDeck({ x: 0, y: 0, z: 0 }, anc, 10).clamped === false,
      'standing exactly on the anchor does not divide by zero');
    // the forge embed
    A(forgeEmbedUrl('02a467c3') === '/forge/?scene=02a467c3&embed=1',
      'the forge opens on HER scene with the gate-skip flag /field/ uses');
    A(forgeEmbedUrl('').indexOf('embed=1') > 0, 'and embed=1 survives an empty scene id');
    A(forgeEmbedUrl('a b&c=1').indexOf('a%20b%26c%3D1') > 0, 'a scene id is encoded, not concatenated raw');
    console.log(fails ? '🔴 field-xela core FAIL' : '🟢 field-xela core PASS');
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = { isCollisionProxy: isCollisionProxy, laneOf: laneOf, fitFactor: fitFactor,
        lagrangeL5: lagrangeL5, framingDistance: framingDistance, isDeckAnchor: isDeckAnchor,
        metresToUnits: metresToUnits, eyeHeightUnits: eyeHeightUnits, walkSpeedUnits: walkSpeedUnits,
        clampToDeck: clampToDeck, forgeEmbedUrl: forgeEmbedUrl };
    }
    if (fails) process.exitCode = 1;
    return;
  }

  // ── browser ──────────────────────────────────────────────────────────────────────────────────
  var T = null, model = null, loading = null, systemMode = false, tries = 0;
  var aboard = null, keys = {}, forgeFrame = null, savedClip = null;
  var status = {
    loaded: false, error: null, bytes: 2099020, triangles: 0, nodes: 0,
    measuredUnits: 0, lengthMetres: XELA_LENGTH_M, drawnSpan: 0, fitFactor: 1,
    trueScale: true, systemExaggeration: 1, hiddenProxies: 0, lanes: {},
    station: null, ignoredExtensions: [
      'KHR_materials_clearcoat', 'KHR_materials_transmission', 'KHR_materials_ior',
      'KHR_materials_specular', 'KHR_materials_emissive_strength'
    ]
  };

  function load() {
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      if (!root.THREE || !root.THREE.GLTFLoader) { reject(new Error('GLTFLoader missing')); return; }
      var loader = new root.THREE.GLTFLoader();
      // MESHOPT IS REQUIRED BY THIS ASSET. Without the decoder the load does not degrade, it fails.
      if (!root.MeshoptDecoder) { reject(new Error('MeshoptDecoder missing — this asset requires EXT_meshopt_compression')); return; }
      try { loader.setMeshoptDecoder(root.MeshoptDecoder); } catch (e) { /* older loader */ }
      loader.load(URL_GLB, function (gltf) {
        var m = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        if (!m) { reject(new Error('the glb carried no scene')); return; }
        m.name = 'xela-ship';
        // HIDE THE PHYSICS PROXY and take stock of the named parts, in one walk.
        var tri = 0, nodes = 0, lanes = {}, hidden = 0;
        m.traverse(function (o) {
          nodes++;
          if (isCollisionProxy(o.name)) { o.visible = false; hidden++; return; }
          var lane = laneOf(o.name);
          if (o.name) lanes[lane] = (lanes[lane] || 0) + 1;
          if (o.isMesh && o.geometry) {
            var idx = o.geometry.index;
            tri += idx ? idx.count / 3 : (o.geometry.attributes.position
              ? o.geometry.attributes.position.count / 3 : 0);
            o.frustumCulled = true;
          }
        });
        status.triangles = Math.round(tri);
        status.nodes = nodes;
        status.hiddenProxies = hidden;
        status.lanes = lanes;
        // MEASURE THE HULL, not the proxy. Box3.setFromObject counts INVISIBLE children, so the hidden
        // COLLISION mesh would be included even though it is switched off — the exact trap that put the
        // jelbean's camera 5.3e9 units out. Only visible, non-proxy meshes are measured.
        var box = new root.THREE.Box3(), got = false;
        m.traverse(function (o) {
          if (!o.isMesh || !o.visible || isCollisionProxy(o.name)) return;
          o.updateMatrixWorld(true);
          var b = new root.THREE.Box3().setFromObject(o);
          if (b.isEmpty()) return;
          if (!got) { box.copy(b); got = true; } else box.union(b);
        });
        var size = new root.THREE.Vector3();
        if (got) box.getSize(size);
        status.measuredUnits = +Math.max(size.x, size.y, size.z).toFixed(3);
        status.loaded = true;
        model = m;
        // THE STATION WIRING, which already exists — lights, screens, eyes, boosters, polywog, portal.
        try {
          if (root.XelaShip && root.XelaShip.mount) {
            root.XelaShip.mount({ root: m, THREE: root.THREE });
            status.station = root.__xela ? Object.keys(root.__xela) : null;
          }
        } catch (e) { status.station = 'wiring failed: ' + e.message; }
        resolve(m);
      }, undefined, function (e) {
        reject(new Error('load failed' + (e && e.message ? ': ' + e.message : '')));
      });
    }).catch(function (e) { status.error = e.message; loading = null; throw e; });
    return loading;
  }

  function sizeForRung(system) {
    if (!system) return XELA_LENGTH_M / 1e6;                       // true scale, 1000-km units
    var eb = root.__fieldPlanets && root.__fieldPlanets.body('earth');
    var eR = eb ? eb.drawnRadiusAU : 0.00213;
    // THE SHARED CRAFT SCALE, not this module's own. Sizing each craft independently drew a 46 m ship at
    // 1.40× a 24 m one instead of 1.92×; harmless 120° apart, wrong the moment they park together.
    var GC = root.FieldGalaxyCore;
    if (GC && GC.craftDrawnSpanAU) return GC.craftDrawnSpanAU(XELA_LENGTH_M, eR);
    return eR * SYSTEM_FRACTION_OF_EARTH;                          // AU
  }

  function applyRungSize() {
    if (!model || !(status.measuredUnits > 0)) return;
    var want = sizeForRung(systemMode);
    var k = fitFactor(status.measuredUnits, want);
    model.scale.setScalar(k);
    status.fitFactor = k;
    status.drawnSpan = want;
    if (systemMode) {
      status.systemExaggeration = Math.round(want * 149597870.7 * 1000 / XELA_LENGTH_M);
      status.trueScale = false;
    } else {
      status.systemExaggeration = 1;
      status.trueScale = true;
    }
  }

  function station() { return root.__xela || null; }

  function boot() {
    T = root.THREE;
    if (!T || !root.__dfFrames) { if (tries++ < 300) setTimeout(boot, 120); return; }

    root.__fieldXela = {
      // 2 MB is not spent unless asked for
      show: function () {
        var self = this;
        return load().then(function (m) {
          var frames = root.__dfFrames;
          self.attachTo(root.__dfRung || 'system');
          m.visible = true;
          if (systemMode && root.__fieldPlanets) {
            // AT L5: 60° BEHIND Earth on Earth's own orbit — the mirror of the jelbean's L4, so the two
            // craft share an orbit and a period and stay 120° apart forever.
            var eh = root.__fieldPlanets.group.getObjectByName('planet-earth');
            if (eh) {
              var p = lagrangeL5({ x: eh.position.x, y: eh.position.y, z: eh.position.z });
              m.position.set(p.x, p.y, p.z);
            }
          } else {
            // on the moons rung, a 400 km orbit of whichever planet is in focus — the ISS's altitude
            var lb = root.__fieldMoons && root.__fieldMoons.landables
              ? root.__fieldMoons.landables() : [];
            for (var i = 0; i < lb.length; i++) {
              if (lb[i].isParent && lb[i].node && lb[i].node.parent) {
                var c = lb[i].node.getWorldPosition(new T.Vector3());
                m.position.set(c.x, c.y + lb[i].radiusKm / 1000 + 0.400, c.z);
                break;
              }
            }
          }
          // FOLLOW it rather than snapshotting where it is: orbit.target.copy() takes a snapshot, and L5
          // walks 0.0175 AU a day with Earth. Framed at a distance this rung can actually render.
          var cam = root.__dfCam;
          var dist = framingDistance(status.drawnSpan, cam ? cam.near : 0);
          status.framedAtSpans = +(dist / status.drawnSpan).toFixed(2);
          if (root.__dfFollowObject) root.__dfFollowObject(m, dist);
          else if (root.__dfSetTarget) root.__dfSetTarget(m.position, dist);
          console.log('[field-xela] ' + self.caption());
          return status;
        }).catch(function (e) {
          console.warn('[field-xela] ' + e.message);
          return status;
        });
      },
      hide: function () {
        if (model) model.visible = false;
        root.__dfNote('xela', null); root.__dfNote('xela-aboard', null);
        if (root.__dfFollowObject) root.__dfFollowObject(null);
        return status;
      },
      visible: function () { return !!(model && model.visible); },
      attachTo: function (rung) {
        if (!model) return null;
        var frames = root.__dfFrames;
        var target = (rung === 'system') ? frames.system : frames.local;
        if (model.parent !== target) target.add(model);
        systemMode = (rung === 'system');
        applyRungSize();
        return rung;
      },
      model: function () { return model; },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      // the station lanes XelaShip found — this module does not own them, it reports them
      station: station,
      part: function (name) {
        if (!model) return null;
        var hit = null, want = String(name || '').toLowerCase();
        model.traverse(function (o) {
          if (hit || !o.name) return;
          if (o.name.toLowerCase() === want) hit = o;
        });
        if (hit) return hit;
        model.traverse(function (o) {
          if (hit || !o.name) return;
          if (o.name.toLowerCase().indexOf(want) >= 0) hit = o;
        });
        return hit;
      },
      setLengthMetres: function (m) {
        XELA_LENGTH_M = Math.max(1, Math.min(20000, +m || 46));
        status.lengthMetres = XELA_LENGTH_M;
        applyRungSize();
        return XELA_LENGTH_M;
      },
      // ── ABOARD HER ───────────────────────────────────────────────────────────────────────────
      // Following /field/'s boardXela(): the anchor is a DECK node in her own local frame, lifted by an eye
      // height. Local, not world — that is what makes the camera ride her, and she moves 0.0175 AU a day at
      // L5, so a world-space anchor would be left behind within seconds (the mistake the jelbean's camera
      // target already made twice on this page).
      board: function () {
        if (!model || !model.visible || aboard) return null;
        var deck = null;
        model.traverse(function (o) { if (!deck && isDeckAnchor(o.name)) deck = o; });
        var local = new T.Vector3();
        if (deck) {
          deck.updateMatrixWorld(true);
          new T.Box3().setFromObject(deck).getCenter(local);
          model.worldToLocal(local);
        }
        var span = status.drawnSpan || 4.6e-5;
        local.y += eyeHeightUnits(span, XELA_LENGTH_M) / (model.scale.x || 1);
        // whoever else was driving the camera lets go — only one module may own it
        try { if (root.__fieldJelbean && root.__fieldJelbean.view) root.__fieldJelbean.view('off'); } catch (e) {}
        if (root.__dfFollowObject) root.__dfFollowObject(null);
        var cam = root.__dfCam;
        savedClip = cam ? { near: cam.near, far: cam.far } : null;
        aboard = { local: local, yaw: 0, pitch: 0, walked: 0,
          anchor: local.clone(), deck: deck ? (deck.name || '?') : 'her centre' };
        root.__dfCamDriver = function () {
          if (!model || !model.visible || !aboard) return false;
          var c = root.__dfCam;
          var sp = status.drawnSpan || 4.6e-5;
          // A NEAR PLANE FOR A ROOM, not for a solar system. The moons rung clips at 0.2 units = 200 KM;
          // standing on a 46 m deck inside that plane renders nothing whatsoever, which is exactly how the
          // jelbean's seat view came out black. 5 cm, in her scale.
          var wantNear = metresToUnits(0.05, sp, XELA_LENGTH_M);
          if (wantNear > 0 && Math.abs(c.near - wantNear) > wantNear * 0.1) {
            c.near = wantNear; c.updateProjectionMatrix();
          }
          model.localToWorld(c.position.copy(aboard.local));
          // look where you are looking, in HER frame, so the deck stays level as she rides her orbit
          var dir = new T.Vector3(
            Math.sin(aboard.yaw) * Math.cos(aboard.pitch),
            Math.sin(aboard.pitch),
            Math.cos(aboard.yaw) * Math.cos(aboard.pitch));
          var look = model.localToWorld(aboard.local.clone().add(dir.multiplyScalar(10)));
          var up = model.localToWorld(aboard.local.clone().add(new T.Vector3(0, 1, 0))).sub(c.position);
          c.up.copy(up.normalize());
          c.lookAt(look);
          // THE READOUT BELONGS HERE, not in the tick. Modules loaded after this one WRAP its tick and set
          // __dfRungNote after it returns, so the aboard line was overwritten by the system-rung text every
          // frame — the first screenshot from her bridge still said "8 planets · ×50 size". The camera
          // driver runs after every tick, so a note written here survives.
          var ab = root.__fieldXela.aboardState();
          if (ab) {
            root.__dfNote('xela-aboard', '🛳 <b>ABOARD XELA</b> at her ' + ab.deck + ' · eye <b>' + ab.eyeHeightMetres
              + ' m</b> above the deck, <b>' + ab.fromHerCentreMetres + ' m</b> from her centre · walked '
              + ab.walkedMetres + ' m · <b>WASD</b> walk <b>shift</b> run <b>arrows</b> look '
              + '<b>E</b> disembark · <b>FORGE</b> edits her live', 10);
          }
          return true;
        };
        root.__dfNote('xela-aboard', '🛳 <b>ABOARD XELA</b> at her ' + aboard.deck
          + ' · <b>WASD</b> walk her deck · <b>arrows</b> look · <b>E</b> disembark · <b>FORGE</b> to edit her', 10);
        return { aboard: true, deck: aboard.deck };
      },
      disembark: function () {
        if (!aboard) return null;
        aboard = null;
        root.__dfNote('xela-aboard', null);
        root.__dfCamDriver = null;
        var cam = root.__dfCam;
        if (savedClip && cam) { cam.near = savedClip.near; cam.far = savedClip.far; cam.updateProjectionMatrix(); }
        if (root.__dfRestoreClip) root.__dfRestoreClip();
        if (model && root.__dfFollowObject) {
          root.__dfFollowObject(model, framingDistance(status.drawnSpan, cam ? cam.near : 0));
        }
        return { aboard: false };
      },
      isAboard: function () { return !!aboard; },
      aboardState: function () {
        if (!aboard) return null;
        var sp = status.drawnSpan || 4.6e-5;
        // back to real metres: the inverse of metresToUnits, which is all it needs to be
        var toM = function (u) { return sp > 0 ? u * XELA_LENGTH_M / sp : 0; };
        var scaled = aboard.local.length() * (model.scale.x || 1);
        return { deck: aboard.deck,
          eyeHeightMetres: +toM(eyeHeightUnits(sp, XELA_LENGTH_M)).toFixed(2),
          fromHerCentreMetres: +toM(scaled).toFixed(2),
          walkedMetres: +toM(aboard.walked || 0).toFixed(2),
          yawDeg: +(aboard.yaw * 180 / Math.PI).toFixed(1),
          pitchDeg: +(aboard.pitch * 180 / Math.PI).toFixed(1),
          camNearMetres: +toM(root.__dfCam ? root.__dfCam.near : 0).toFixed(3) };
      },

      // ── THE FORGE, OVERLAID — /field/index.html:657, the same iframe and the same embed=1 ────
      // embed=1 is documented at forge/index.html:382 as being for exactly this: "opened inside another
      // scape (the field's XELA)". So it is used, not re-invented, and the forge is opened on HER scene.
      openForge: function () {
        if (forgeFrame) return { open: true };
        var sceneId = URL_GLB.split('/')[2] || '';
        var w = document.createElement('div');
        forgeFrame = w;
        w.id = 'xela-forge';
        w.style.cssText = 'position:fixed;inset:5vh 4vw;z-index:60;background:rgba(5,7,14,.97);'
          + 'border:1px solid rgba(111,216,255,.5);border-radius:14px;overflow:hidden;'
          + 'box-shadow:0 30px 80px rgba(0,0,0,.7)';
        var bar = document.createElement('div');
        bar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 10px;'
          + 'background:rgba(10,16,32,.9);border-bottom:1px solid rgba(111,216,255,.25);'
          + 'font:10px ui-monospace,monospace;color:#66e0ff;letter-spacing:.14em';
        bar.innerHTML = '⚒ THE FORGE — editing XELA (scene ' + sceneId + ')<span style="flex:1"></span>'
          + '<span id="xf-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span>';
        var fr = document.createElement('iframe');
        fr.src = forgeEmbedUrl(sceneId);
        fr.style.cssText = 'width:100%;height:calc(100% - 30px);border:none';
        w.appendChild(bar); w.appendChild(fr);
        bar.querySelector('#xf-x').onclick = function () { root.__fieldXela.closeForge(); };
        document.body.appendChild(w);
        return { open: true, url: fr.src };
      },
      closeForge: function () {
        if (forgeFrame) { forgeFrame.remove(); forgeFrame = null; }
        var b = document.getElementById('btn-xforge');
        if (b) b.classList.remove('on');
        return { open: false };
      },
      forgeOpen: function () { return !!forgeFrame; },

      caption: function () {
        var lanes = Object.keys(status.lanes).map(function (k) {
          return status.lanes[k] + ' ' + k;
        }).join(', ');
        return '🛳 XELA · ' + status.triangles.toLocaleString() + ' triangles across ' + status.nodes
          + ' nodes (' + lanes + ') · ' + status.hiddenProxies + ' COLLISION proxy hidden and excluded from '
          + 'the measurement · file measures ' + status.measuredUnits + ' units, flown as a '
          + XELA_LENGTH_M + ' m craft — TRUE scale on the moons rung, drawn ×'
          + (status.systemExaggeration || 1).toLocaleString() + ' on the system rung where a 46 m ship '
          + 'cannot be seen beside a ×50 planet · r128 ignores ' + status.ignoredExtensions.length
          + ' material extensions (' + status.ignoredExtensions.map(function (e) {
              return e.replace('KHR_materials_', ''); }).join(', ') + ')'
          + (status.station && status.station.length ? ' · station wiring live: ' + status.station.join(' ') : '');
      }
    };

    // per-frame: keep the station wiring updated, and hold L5 as Earth walks its orbit
    var prev = root.__dfTick;
    root.__dfTick = function (dt, nowMs) {
      if (prev) prev(dt, nowMs);
      if (!model || !model.visible) return;
      if (systemMode && root.__fieldPlanets) {
        var eh = root.__fieldPlanets.group.getObjectByName('planet-earth');
        if (eh) {
          var p = lagrangeL5({ x: eh.position.x, y: eh.position.y, z: eh.position.z });
          model.position.set(p.x, p.y, p.z);
        }
      }
      // ── WALKING HER DECK ────────────────────────────────────────────────────────────────────
      if (aboard) {
        var sp = status.drawnSpan || 4.6e-5;
        var mscale = model.scale.x || 1;
        // speed is metres per second in HER scale, then divided by her model scale because the walk happens
        // in model-LOCAL coordinates where one unit is one file unit, not one scene unit
        var v = walkSpeedUnits(sp, XELA_LENGTH_M, !!keys['shift']) * dt / mscale;
        var fwd = { x: Math.sin(aboard.yaw), z: Math.cos(aboard.yaw) };
        var rgt = { x: Math.cos(aboard.yaw), z: -Math.sin(aboard.yaw) };
        var mx = 0, mz = 0;
        if (keys['w']) { mx += fwd.x; mz += fwd.z; }
        if (keys['s']) { mx -= fwd.x; mz -= fwd.z; }
        if (keys['d']) { mx += rgt.x; mz += rgt.z; }
        if (keys['a']) { mx -= rgt.x; mz -= rgt.z; }
        if (mx || mz) {
          var len = Math.sqrt(mx * mx + mz * mz);
          var nx = aboard.local.x + mx / len * v, nz = aboard.local.z + mz / len * v;
          // stay on her deck: a 30 m bubble around where you boarded, in her own metres
          var lim = metresToUnits(30, sp, XELA_LENGTH_M) / mscale;
          var c2 = clampToDeck({ x: nx, y: aboard.local.y, z: nz }, aboard.anchor, lim);
          aboard.walked += Math.hypot(c2.x - aboard.local.x, c2.z - aboard.local.z) * mscale;
          aboard.local.x = c2.x; aboard.local.z = c2.z;
        }
        var look = 1.5 * dt;
        if (keys['arrowleft']) aboard.yaw += look;
        if (keys['arrowright']) aboard.yaw -= look;
        if (keys['arrowup']) aboard.pitch = Math.min(1.45, aboard.pitch + look);
        if (keys['arrowdown']) aboard.pitch = Math.max(-1.45, aboard.pitch - look);
      }
      var st = station();
      if (st && st.update) { try { st.update(); } catch (e) { /* the wiring is not load-bearing */ } }
      if (aboard) return;          // the aboard readout is written by the camera driver, which runs last
      root.__dfNote('xela-aboard', null);
      root.__dfNote('xela', systemMode
        ? ('🛳 XELA <b>orbiting the Sun</b> at the Earth-Sun <b>L5</b> point — 60° BEHIND Earth, the mirror '
           + 'of the jelbean’s L4, so both share Earth’s orbit and period and stay 120° apart · '
           + status.triangles.toLocaleString() + ' triangles · drawn ×'
           + (status.systemExaggeration || 0).toLocaleString() + '; the craft is <b>' + XELA_LENGTH_M + ' m</b>')
        : ('🛳 XELA in a <b>400 km orbit</b> at TRUE scale — <b>' + XELA_LENGTH_M + ' m</b>, '
           + status.triangles.toLocaleString() + ' triangles, bridge and all'), 5);
    };

    // KEYS. Only listened to while aboard, so the page's own WASD free-fly is never stolen. E toggles,
    // which is /field/index.html:650's own binding — the same key does the same thing in both places.
    root.addEventListener('keydown', function (e) {
      var k = (e.key || '').toLowerCase();
      if (k === 'e' && !e.repeat && model && model.visible) {
        if (aboard) root.__fieldXela.disembark(); else root.__fieldXela.board();
        e.preventDefault();
        return;
      }
      if (!aboard) return;
      keys[k] = true;
      if (['w', 'a', 's', 'd', 'shift', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].indexOf(k) >= 0) {
        e.preventDefault();
      }
    });
    root.addEventListener('keyup', function (e) { keys[(e.key || '').toLowerCase()] = false; });

    console.log('[field-xela] ready — press XELA to fetch 2.0 MB');
  }

  boot();
})(typeof window !== 'undefined' ? window : globalThis);
