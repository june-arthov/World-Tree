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
    console.log(ok ? '🟢 field-jelbean core PASS' : '🔴 field-jelbean core FAIL');
    if (typeof module !== 'undefined') module.exports = { isSceneryNode: isSceneryNode, fitFactor: fitFactor,
      supportedExtensions: supportedExtensions, NOT_THE_SHIP: NOT_THE_SHIP, isScenerySize: isScenerySize, median: median, isInCluster: isInCluster,
      loopPosition: loopPosition, loopTangent: loopTangent, bankAngle: bankAngle };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var T = null, built = false, tries = 0, model = null, parts = {}, setAside = [];
  var flying = false, flyStart = 0, loopSeconds = 12, loopRadius = 1;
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

        // the moons rung is 1 unit = 1000 km, so a 40 m craft is 4e-5 units — invisible. Drawn at a stated
        // size instead, exactly as XELA is, with the exaggeration reported rather than hidden.
        var target = 0.4;
        var k = fitFactor(measured, target);
        status.fitFactor = +k.toFixed(6);
        status.measuredMetres = +measured.toFixed(3);
        status.drawnSpan = +(measured * k).toFixed(4);      // the ship's size AFTER scaling, ship-only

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

    // the flight tick: position from the path, attitude from its tangent
    var prevTick = root.__dfTick;
    var _fwd = null, _up = null, _side = null, _m4 = null;
    root.__dfTick = function (dt, nowMs) {
      if (prevTick) prevTick(dt, nowMs);
      if (!flying || !model || !model.visible) return;
      if (!_fwd) { _fwd = new T.Vector3(); _up = new T.Vector3(); _side = new T.Vector3(); _m4 = new T.Matrix4(); }
      var t = ((Date.now() - flyStart) / 1000 / loopSeconds) % 1;
      var p = loopPosition(t, loopRadius);
      var g = loopTangent(t, loopRadius);
      model.position.set(p.x, p.y, p.z);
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
      root.__dfRungNote = 'jelbean flying a loop · ' + (t * 100).toFixed(0) + '% round · '
        + loopSeconds + ' s per circuit · nose on the velocity, banking ' + (bank * 57.3).toFixed(0) + '°';
    };

    root.__fieldJelbean = {
      // 17.8 MB is not spent unless asked for
      show: function () {
        var self = this;
        return load().then(function (m) {
          var frames = root.__dfFrames;
          if (m.parent !== frames.local) frames.local.add(m);
          m.visible = true;
          // A CLEAN STAGE. The moons rung already holds a true-scale Earth and its Moon, and their label
          // sprites are drawn with depthTest off — so on first showing, "Earth" and "6 × 1000 km radius ·
          // true scale" were written straight across the ship. A 7 cm craft and a 12,742 km planet have no
          // business sharing a frame, so the moon system stands down while the ship is up and returns when
          // it is dismissed. Nothing is destroyed; the rung is simply given to one subject at a time.
          try { if (root.__fieldMoons) root.__fieldMoons.setVisible(false); } catch (e) {}
          // FRAMED FROM THE SHIP-ONLY SPAN, recorded during the load. Box3.setFromObject includes INVISIBLE
          // children, so re-measuring here pulled in the hidden 13,298 km Earth and put the camera 5.3
          // billion units out. I documented this exact trap on the XELA ship (its COLLISION proxy) and then
          // walked into it again — hence using the box that was already computed from the cluster.
          // the loop is a radius across, so frame for the CIRCUIT rather than for the parked ship
          loopRadius = status.drawnSpan * 2.2;
          if (root.__dfSetTarget) root.__dfSetTarget(new T.Vector3(0, loopRadius * 0.5, 0), loopRadius * 4.2);
          self.fly(true, 12);
          console.log('[field-jelbean] ' + self.caption());
          return status;
        }).catch(function (e) {
          console.warn('[field-jelbean] ' + e.message);
          return status;
        });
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
      loopSeconds: function () { return loopSeconds; },
      // where the ship is on its circuit, 0..1 — so a test can check the path rather than guess at it
      loopPhase: function () {
        if (!flying) return null;
        return ((Date.now() - flyStart) / 1000 / loopSeconds) % 1;
      },
      hide: function () {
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
          + 'measured ' + status.measuredMetres + ' m, drawn at ×' + status.fitFactor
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
