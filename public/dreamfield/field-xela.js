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
    console.log(fails ? '🔴 field-xela core FAIL' : '🟢 field-xela core PASS');
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = { isCollisionProxy: isCollisionProxy, laneOf: laneOf, fitFactor: fitFactor,
        lagrangeL5: lagrangeL5, framingDistance: framingDistance };
    }
    if (fails) process.exitCode = 1;
    return;
  }

  // ── browser ──────────────────────────────────────────────────────────────────────────────────
  var T = null, model = null, loading = null, systemMode = false, tries = 0;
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
      var st = station();
      if (st && st.update) { try { st.update(); } catch (e) { /* the wiring is not load-bearing */ } }
      root.__dfRungNote = systemMode
        ? ('🛳 XELA <b>orbiting the Sun</b> at the Earth-Sun <b>L5</b> point — 60° BEHIND Earth, the mirror '
           + 'of the jelbean’s L4, so both share Earth’s orbit and period and stay 120° apart · '
           + status.triangles.toLocaleString() + ' triangles · drawn ×'
           + (status.systemExaggeration || 0).toLocaleString() + '; the craft is <b>' + XELA_LENGTH_M + ' m</b>')
        : ('🛳 XELA in a <b>400 km orbit</b> at TRUE scale — <b>' + XELA_LENGTH_M + ' m</b>, '
           + status.triangles.toLocaleString() + ' triangles, bridge and all');
    };

    console.log('[field-xela] ready — press XELA to fetch 2.0 MB');
  }

  boot();
})(typeof window !== 'undefined' ? window : globalThis);
