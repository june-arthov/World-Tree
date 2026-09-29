/* dreamfield1-scout-body.js — the miniship3 body for Mjolnir scout bots.
 *
 * Loads scene eb158f57 (the "super cute headset" miniship: EYES + GLASFACE visor +
 * inner SCREENFACE + BODY + back boosters + a beacon sphere), clones it once per
 * scout, resolves its authored parts by NAME, and hands back each part's material
 * EMISSION channel so indicators (role / state / heartbeat / thrust) can drive the
 * glow — without any system inventing a second rig.
 *
 * The 6 authored parts map to semantic roles (the metadata master asked for):
 *   back boosters_L  → boosters  (thrust glow — pulses when moving)
 *   BODY             → body      (the hull)
 *   EYES             → eyes      (life indicator — heartbeat pulse)
 *   GLASFACE         → visor     (state indicator — running/pending/failed tint)
 *   inner SCREENFACE → screen    (role indicator — the face screen)
 *   Sphere_1.001     → core      (beacon light — steady role colour)
 *
 * Emission channel: every part's material carries emissive + emissiveMap
 * (PaletteEmissive) + emissiveIntensity. Tinting `emissive` and driving
 * `emissiveIntensity` is the whole indicator surface.
 *
 *   var factory = Dreamfield1ScoutBody.load(THREE, cb);   // cb(factory|null) once ready
 *   var body = factory({ roleColor, stateColor, name });  // → { group, parts, setEmissive }
 *   body.setEmissive(body.parts.eyes, 0x00d4ff, 2.0);
 *
 * Node self-test: `node public/dreamfield1/dreamfield1-scout-body.js`
 */
(function (root) {
  'use strict';

  // the body registry (key -> GLB). The swarm wears different ships per class; miniship3 is the
  // default fallback. honeypot11 + ava slot in when their GLBs land in /scenes/.
  var BODIES = {
    miniship3:  { url: '/scenes/eb158f57/scene.glb' },
    honeypot11: { url: '/scenes/a69a9c61/scene.glb' },
    ava:        { url: '/scenes/1bd46c3f/scene.glb' }
  };
  var DEFAULT_BODY = 'miniship3';
  var SCENE_URL = BODIES[DEFAULT_BODY].url;   // miniship3 — the gifted headset (back-compat URL export)
  var TARGET_SIZE = 1.25;                          // fitted longest axis (≈ the old procedural ship)

  // ── Pure: part-name → semantic role ─────────────────────────────────────────
  var PART_RULES = [
    { role: 'boosters', re: /booster/i },
    { role: 'body',     re: /\bbody\b/i },
    { role: 'eyes',     re: /eyes?/i },
    { role: 'visor',    re: /glas?face/i },        // GLASFACE — the transparent visor
    { role: 'screen',   re: /screenface/i },       // inner SCREENFACE — the face screen
    { role: 'core',     re: /sphere/i }            // Sphere_1.001 — the beacon light
  ];

  function classifyPart(name) {
    var n = String(name || '').replace(/_/g, ' ');
    for (var i = 0; i < PART_RULES.length; i++) {
      if (PART_RULES[i].re.test(n)) return PART_RULES[i].role;
    }
    return null;
  }

  // meshes: [{ name, material? }] → { boosters, body, eyes, visor, screen, core }
  function resolveParts(meshes) {
    var out = {};
    (meshes || []).forEach(function (m) {
      if (!m || !m.name) return;
      var role = classifyPart(m.name);
      if (role && !out[role]) out[role] = m;
    });
    return out;
  }

  // ── Rim-light shader (helmet B — the "stylised + colourful" neon trim) ──
  var RIM_VERT = [
    'varying vec3 vNormal;',
    'varying vec3 vViewDir;',
    'void main() {',
    '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
    '  vNormal = normalize(normalMatrix * normal);',
    '  vViewDir = normalize(-mv.xyz);',
    '  gl_Position = projectionMatrix * mv;',
    '}'
  ].join('\n');
  var RIM_FRAG = [
    'uniform vec3 rimColor;',
    'uniform float rimPower;',
    'varying vec3 vNormal;',
    'varying vec3 vViewDir;',
    'void main() {',
    '  float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vViewDir)));',
    '  rim = pow(rim, rimPower);',
    '  gl_FragColor = vec4(rimColor, rim);',
    '}'
  ].join('\n');

  // add a fresnel rim glow to a mesh's silhouette (inverted-hull: BackSide, slightly larger)
  function addRimLight(T, mesh, color, power) {
    if (!T || !mesh || !mesh.geometry) return null;
    var mat = new T.ShaderMaterial({
      uniforms: {
        rimColor: { value: new T.Color(color) },
        rimPower: { value: power || 2.5 }
      },
      vertexShader: RIM_VERT,
      fragmentShader: RIM_FRAG,
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending
    });
    var rim = new T.Mesh(mesh.geometry.clone(), mat);
    rim.name = 'rim-light';
    rim.scale.setScalar(1.06);
    rim.userData.isRimLight = true;
    mesh.add(rim);
    return rim;
  }

  // ── Beacon soul (helmet E) — a cardiac "lub-dub" pulse, 0..1 over a beat cycle ──
  function heartbeatPhase(tMs, bpm) {
    var cycle = 60000 / (bpm || 72);        // ms per beat
    var t = ((+tMs || 0) % cycle) / cycle;  // 0..1 within the cycle
    var lub = Math.exp(-Math.pow((t - 0.10) / 0.05, 2));
    var dub = Math.exp(-Math.pow((t - 0.24) / 0.05, 2));
    return Math.max(lub, dub);              // 1 at each beat, ~0 in the pause
  }

  // ── Thrust flare (helmet D core) — speed → booster brightness, 0..1 saturating ──
  function thrustFlare(speed, maxSpeed) {
    var s = Math.max(0, +speed || 0);
    var m = Math.max(1, +maxSpeed || 20);   // 20 units/s ≈ full flare
    return Math.min(1, s / m);
  }

  // ── Thrust trail burst (helmet D-splat, local particle approximation) ──
  // How many trail particles to emit this frame for a given speed. Pure + saturating;
  // the real "gaussian splat" stream swaps in later — same burst curve, splat renderer.
  function trailBurst(speed, maxSpeed) {
    var s = Math.max(0, +speed || 0);
    var m = Math.max(1, +maxSpeed || 20);
    if (s < 0.5) return 0;                 // at rest, no trail
    return Math.min(6, 1 + Math.floor((s / m) * 6));
  }

  var API = { classifyPart: classifyPart, resolveParts: resolveParts, URL: SCENE_URL, BODIES: BODIES, DEFAULT_BODY: DEFAULT_BODY,
              RIM_VERT: RIM_VERT, RIM_FRAG: RIM_FRAG, addRimLight: addRimLight,
              heartbeatPhase: heartbeatPhase, thrustFlare: thrustFlare, trailBurst: trailBurst };

  // ── node self-test ──────────────────────────────────────────────────────────
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var parts = resolveParts([
        { name: 'back boosters_L' }, { name: 'BODY' }, { name: 'EYES' },
        { name: 'GLASFACE' }, { name: 'inner SCREENFACE' }, { name: 'Sphere_1.001' }
      ]);
      assert.strictEqual(parts.boosters.name, 'back boosters_L', 'boosters resolve');
      assert.strictEqual(parts.body.name, 'BODY', 'body resolves');
      assert.strictEqual(parts.eyes.name, 'EYES', 'eyes resolve');
      assert.strictEqual(parts.visor.name, 'GLASFACE', 'visor (GLASFACE) resolves');
      assert.strictEqual(parts.screen.name, 'inner SCREENFACE', 'screen (inner SCREENFACE) resolves');
      assert.strictEqual(parts.core.name, 'Sphere_1.001', 'core (beacon sphere) resolves');
      assert.strictEqual(classifyPart('unrelated_mesh'), null, 'unrelated name is not a part');
      assert.ok(RIM_FRAG.indexOf('pow(rim') >= 0, 'rim shader carries the fresnel pow term');
      assert.ok(RIM_FRAG.indexOf('rimColor') >= 0, 'rim shader carries the rimColor uniform');
      // heartbeat: peaks at the lub and dub, near-zero in the pause
      var cycle = 60000 / 72;
      assert.ok(heartbeatPhase(0.10 * cycle, 72) > 0.9, 'lub peaks near the first beat');
      assert.ok(heartbeatPhase(0.24 * cycle, 72) > 0.9, 'dub peaks near the second beat');
      assert.ok(heartbeatPhase(0.55 * cycle, 72) < 0.05, 'the pause is quiet');
      // thrust flare: 0 at rest, proportional mid, saturating at max
      assert.strictEqual(thrustFlare(0, 20), 0, 'at rest → no flare');
      assert.ok(Math.abs(thrustFlare(10, 20) - 0.5) < 1e-9, 'half max speed → half flare');
      assert.strictEqual(thrustFlare(40, 20), 1, 'past max speed → saturates at 1');
      // thrust trail burst: none at rest, saturating with speed
      assert.strictEqual(trailBurst(0, 20), 0, 'at rest → no trail particles');
      assert.strictEqual(trailBurst(0.4, 20), 0, 'below threshold → still no trail');
      assert.ok(trailBurst(10, 20) >= 1, 'moving → emits particles');
      assert.strictEqual(trailBurst(60, 20), 6, 'fast → saturates at 6 per frame');
      console.log('dreamfield1-scout-body self-test: PASS — 6 authored parts resolve by name + rim shader + heartbeat + thrust + trail');
    }
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────
  var _templates = {};               // bodyKey -> { template, fitScale, sizeM }
  var _loading = {};                 // bodyKey -> bool
  var _loaded = {};                  // bodyKey -> bool
  var _readyCbs = [];
  var _bodies = [];                  // built bodies, pulsed by the shared heartbeat loop
  var _heartOn = false;
  var _lastT = 0;

  // one shared rAF drives every beacon's "soul" (the cardiac pulse) and every booster's
  // "thrust" (flare proportional to speed — momentum made visible)
  function ensureHeartbeat() {
    if (_heartOn) return;
    _heartOn = true;
    var raf = root.requestAnimationFrame || function (cb) { setTimeout(cb, 16); };
    var _v = null;
    function loop() {
      var now = root.performance && root.performance.now ? root.performance.now() : Date.now();
      var dt = _lastT ? (now - _lastT) / 1000 : 0.016;
      _lastT = now;
      var p = heartbeatPhase(now, 72);
      var T = root.THREE;
      if (T && !_v) _v = new T.Vector3();
      for (var i = 0; i < _bodies.length; i++) {
        var b = _bodies[i];
        if (!b || !b.parts) continue;
        if (b.parts.core) setEmissive(b.parts.core, b.roleCol, 0.5 + p * 2.0);
        if (b.parts.boosters && b.group && _v) {
          b.group.getWorldPosition(_v);
          var speed = 0;
          if (b._lastPos) speed = _v.distanceTo(b._lastPos) / Math.max(dt, 0.016);
          if (!b._lastPos) b._lastPos = new T.Vector3();
          b._lastPos.copy(_v);
          b._speed = speed;
          setEmissive(b.parts.boosters, b.roleCol, 0.4 + thrustFlare(speed, 20) * 2.6);
          if (speed > 0.5 && b.parts.boosters) {
            if (!_trail) ensureTrail();
            if (_trail) { b.parts.boosters.getWorldPosition(_v); emitTrail(_v, b.roleCol, trailBurst(speed, 20)); }
          }
        }
      }
      updateTrail(dt);
      raf(loop);
    }
    raf(loop);
  }

  // ── THRUST TRAIL (helmet D-splat, local particle approximation) ─────────────
  // A Points particle trail in world space: additive, per-vertex colour fading to black
  // (= fading to invisible under AdditiveBlending), emitted behind the boosters in
  // proportion to speed. Same burst curve a real gaussian-splat stream would take.
  var TRAIL_N = 120;
  var _trail = null;

  function ensureTrail() {
    if (_trail) return _trail;
    var T = root.THREE; if (!T) return null;
    var scene = root.__earthRoot || root.__dfScene;
    if (!scene || !scene.add) return null;
    var pos = new Float32Array(TRAIL_N * 3);
    var col = new Float32Array(TRAIL_N * 3);
    var life = new Float32Array(TRAIL_N);
    var sz = new Float32Array(TRAIL_N);
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new T.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new T.BufferAttribute(sz, 1));
    // the REAL gaussian splat trail (the "swaps in later" from the P3 note): each particle is a
    // gaussian falloff splat, not the uniform square dot of PointsMaterial — soft, additive, fading.
    var mat = new T.ShaderMaterial({
      transparent: true, blending: T.AdditiveBlending, depthWrite: false,
      uniforms: { uScale: { value: (root.innerHeight || 800) * 0.9 } },
      vertexShader:
        'attribute vec3 aCol; attribute float aSize; varying vec3 vC; uniform float uScale;\n' +
        'void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0);\n' +
        '  gl_PointSize = clamp(aSize * uScale / -mv.z, 1.0, 24.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader:
        'varying vec3 vC;\n' +
        'void main(){ vec2 d = gl_PointCoord - 0.5; float g = exp(-dot(d,d)*9.0); if(g<0.004) discard;\n' +
        '  gl_FragColor = vec4(vC, g); }'
    });
    var pts = new T.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    _trail = { pts: pts, pos: pos, col: col, life: life, sz: sz, cursor: 0 };
    return _trail;
  }

  function emitTrail(worldPos, colorHex, count) {
    if (!_trail || !worldPos || !count) return;
    var T = root.THREE; if (!T) return;
    var c = new T.Color(colorHex);
    var p = _trail.pos, col = _trail.col, life = _trail.life, sz = _trail.sz;
    for (var n = 0; n < count; n++) {
      var i = _trail.cursor; _trail.cursor = (_trail.cursor + 1) % TRAIL_N;
      p[i * 3] = worldPos.x + (Math.random() - 0.5) * 0.10;
      p[i * 3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.10;
      p[i * 3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.10;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      sz[i] = 0.10 + Math.random() * 0.16;
      life[i] = 0.3 + Math.random() * 0.5;
    }
    _trail.pts.geometry.attributes.position.needsUpdate = true;
    _trail.pts.geometry.attributes.aCol.needsUpdate = true;
    _trail.pts.geometry.attributes.aSize.needsUpdate = true;
  }

  function updateTrail(dt) {
    if (!_trail) return;
    var col = _trail.col, life = _trail.life;
    for (var i = 0; i < TRAIL_N; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
      col[i * 3] *= 0.94; col[i * 3 + 1] *= 0.94; col[i * 3 + 2] *= 0.94;
    }
    _trail.pts.geometry.attributes.aCol.needsUpdate = true;
  }

  // load ONE body into the registry (sets template + fitScale + sizeM). done(!!template).
  function _loadBody(key, T, done) {
    if (_loaded[key]) { done(!!(_templates[key] && _templates[key].template)); return; }
    if (_loading[key]) { done(false); return; }
    var spec = BODIES[key];
    if (!spec) { done(false); return; }
    _loading[key] = true;
    var loader = new T.GLTFLoader();
    try { if (root.MeshoptDecoder && loader.setMeshoptDecoder) loader.setMeshoptDecoder(root.MeshoptDecoder); } catch (e) {}
    loader.load(spec.url, function (gltf) {
      var template = gltf.scene || (gltf.scenes && gltf.scenes[0]);
      var fitScale = 1, sizeM = 1;
      if (template) {
        try {
          var box = new T.Box3().setFromObject(template);
          var size = box.getSize(new T.Vector3());
          var src = Math.max(size.x, size.y, size.z) || 1;      // true size in metres (glTF)
          var drawnU = TARGET_SIZE;
          if (root.FieldLexicon && root.FieldLexicon.autoScale) {
            drawnU = root.FieldLexicon.autoScale(src, 'observer', { family: 'ship', minU: TARGET_SIZE }).drawnU;
          }
          fitScale = drawnU / src;
          sizeM = src;
          var c = box.getCenter(new T.Vector3());
          template.position.sub(c);            // center on the scout's local origin
        } catch (e) { fitScale = 1; }
      }
      _templates[key] = { template: template, fitScale: fitScale, sizeM: sizeM };
      _loaded[key] = true;
      _loading[key] = false;
      done(!!template);
    }, undefined, function () { _loading[key] = false; _loaded[key] = true; done(false); });
  }

  function load(THREE, onReady) {
    if (_loaded[DEFAULT_BODY]) { if (onReady) onReady(build); return build; }
    if (_loading[DEFAULT_BODY]) { if (onReady) _readyCbs.push(onReady); return null; }
    var T = THREE || root.THREE;
    if (!T || !T.GLTFLoader) { if (onReady) onReady(null); return null; }

    function finish(factory) {
      if (onReady) onReady(factory);
      _readyCbs.forEach(function (cb) { try { cb(factory); } catch (e) {} });
      _readyCbs = [];
    }

    // load every body in parallel; hand the factory out once the DEFAULT is ready (others keep
    // streaming in — build() falls back to the default until a specific body lands).
    Object.keys(BODIES).forEach(function (key) {
      _loadBody(key, T, function () { if (key === DEFAULT_BODY) finish(build); });
    });
    return null;
  }

  function setEmissive(obj, hexColor, intensity) {
    var mat = obj && (obj.material || obj);
    if (!mat) return;
    if (mat.emissive) mat.emissive.setHex(hexColor);
    if (mat.emissiveIntensity !== undefined) mat.emissiveIntensity = intensity;
    if (mat.needsUpdate !== undefined) mat.needsUpdate = true;
  }

  function build(opts) {
    opts = opts || {};
    var key = opts.body || DEFAULT_BODY;
    var t = _templates[key] && _templates[key].template ? _templates[key] : (_templates[DEFAULT_BODY] || null);
    if (!t || !t.template) return null;
    var T = root.THREE;
    var group = t.template.clone(true);
    group.name = 'mjolnir-' + key + '-body';

    // independent materials per scout (clones — so 24 bots don't share a tint)
    group.traverse(function (o) {
      if (o.isMesh && o.material) {
        o.material = Array.isArray(o.material)
          ? o.material.map(function (m) { return m.clone(); })
          : o.material.clone();
      }
    });

    // resolve the authored parts by name, attach role metadata
    var parts = {};
    group.traverse(function (o) {
      if (o.isMesh && o.name) {
        var role = classifyPart(o.name);
        if (role && !parts[role]) parts[role] = o;
      }
    });
    Object.keys(parts).forEach(function (role) {
      parts[role].userData.role = role;
      parts[role].userData.isScoutPart = true;
    });

    group.scale.setScalar(t.fitScale);

    // initial emission: identity (role) + state tint
    var roleCol = opts.roleColor != null ? opts.roleColor : 0x00d4ff;
    var stateCol = opts.stateColor != null ? opts.stateColor : 0x3ddc5c;
    if (parts.eyes)     setEmissive(parts.eyes,     roleCol,  2.0);
    if (parts.visor)    setEmissive(parts.visor,    stateCol, 1.0);
    if (parts.screen)   setEmissive(parts.screen,   roleCol,  1.4);
    if (parts.boosters) setEmissive(parts.boosters, roleCol,  1.6);
    if (parts.core)     setEmissive(parts.core,     roleCol,  1.5);

    // helmet B — the stylised rim light: a fresnel neon trim on the hull + visor silhouettes,
    // so every scout reads colourful against the dark field. Tinted by role/state like the emission.
    if (parts.body)  addRimLight(root.THREE, parts.body,  roleCol,  2.5);
    if (parts.visor) addRimLight(root.THREE, parts.visor, stateCol, 2.0);

    group.userData.isShip = true;
    group.userData.scoutParts = parts;

    // Wrap the scaled body in an outer container at scale 1. vm-scouts adds the halo + label to
    // THIS wrapper, and they must stay at their designed size — if the fit scale (≈9×) lived on the
    // wrapper itself, the glow ring would inflate to ~15 units and swallow neighbouring scouts.
    var wrapper = new T.Group();
    wrapper.name = 'mjolnir-miniship';
    wrapper.add(group);
    wrapper.userData.isShip = true;
    wrapper.userData.scoutParts = parts;
    wrapper.userData.worldtree = { sizeM: t.sizeM, metersPerUnit: 1, family: 'ship', stamped: true };
    if (opts.name) wrapper.userData.shipName = opts.name;

    // register for the shared heartbeat + thrust loop — beacon pulses, boosters flare with speed
    _bodies.push({ parts: parts, roleCol: roleCol, group: wrapper });
    ensureHeartbeat();

    return { group: wrapper, parts: parts, setEmissive: setEmissive };
  }

  API.load = load;
  API.build = build;
  API.setEmissive = setEmissive;
  root.Dreamfield1ScoutBody = API;
})(typeof window !== 'undefined' ? window : globalThis);
