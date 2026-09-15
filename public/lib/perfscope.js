/* perfscope.js — render telemetry + per-object/shader COST ATTRIBUTION + Dr XR/Percy bus producer.
 * (Adaptive-render program P0 — rnd/GPU-DRIVEN-ADAPTIVE-RENDER-PLAN.md, bd dashboard_v3-9zw.)
 *
 * WHY THIS EXISTS (and is not a 4th FPS meter): the box already has 3 FPS readouts (heven,
 * f1-f3, forge _diag) and quality auto-degrade (k1-k5 PerfMode). What NOTHING provides is:
 *   (a) WHICH object / material is the cost — per-mesh triangle + per-material.type attribution.
 *   (b) a telemetry feed to Dr XR 🩺 / Percy 🐝 so they perceive the dials and give ONE fix.
 * This is that missing layer. It reads renderer.info (universal across every WebGLRenderer in
 * the repo) + the render frame-counter for TRUE loop fps — zero work added to the hot loop.
 *
 * MOUNT (one line per runtime):
 *   PerfScope.attach(THREE, { renderer, scene, getCamera:()=>camera, label:'forge' });
 * or just include the script and it auto-scans for window.builderRenderer / window.renderer.
 *
 * SAFETY (CLAUDE.md): self-throttled (sample 1/s, attribute 1/2s) — never per-frame; null-guards
 * every engine global; UI class .scape-ui + hidden until a renderer is found (so it can't leak
 * onto landing/dashboard); bus producer respects the :9878 caps (1 rolling summary / 15s, only
 * when there is a WARN worth sending).
 */
(function (root) {
  'use strict';
  if (root.PerfScope) return;

  // structural budget — same gate scene-watcher/glbperf use (calls>300 / tris>750k / tex>60)
  var BUDGET = { calls: 300, tris: 750000, tex: 60, programs: 120, fpsFlat: 30, fpsVR: 72 };
  // P1 adaptive ladder (rnd PLAN): degrade in ORDER before a frame drops, recover slowly.
  // Rungs = pixel-ratio multipliers of the baseline; shadows off from shadowsOffAt. Hysteresis +
  // debounce so it never thrashes. setPixelRatio resizes the drawbuffer — the cheap, universal WebGL lever.
  var ADAPT = { rungs: [1, 0.85, 0.72, 0.6, 0.5], shadowsOffAt: 3, downAfter: 3, upAfter: 8, debounceMs: 2500, hardFloor: 0.4 };
  // P2 distance cull (rnd PLAN): the brief's "reduce draw distance" degrade step. Opt-in (default off —
  // it hides authored objects). Hysteresis band + big-object protection so skydome/ground never blink.
  var CULL = { dist: { 1: 160, 2: 100, 3: 64 }, margin: 8 };
  // P3 VR adaptive levers (the deferred lever, done this session — master's "quality per hardware,
  // consistent across users, into VR"). The XR framebuffer ignores flat setPixelRatio; its knobs are
  // setFramebufferScaleFactor (per-session base resolution, MUST be set before a session — the "best
  // your headset can do" dial) + setFoveation (peripheral-resolution drop, changeable mid-session —
  // the live dial). Baseline is keyed by GPU tier so the SAME hardware always gets the SAME look
  // (consistency); foveation then adapts to hold fpsVR. tier1=PCVR/desktop-GPU, tier2=mid/Quest3,
  // tier3=mobile/standalone. fovBase honors any device foveation viewcam already set.
  var VR = { fbScale: { 1: 1.1, 2: 1.0, 3: 0.85 }, fovBase: { 1: 0.2, 2: 0.4, 3: 0.6 }, fovMax: 0.9, fovStep: 0.15, downAfter: 3, upAfter: 8, debounceMs: 2500, shadowsOffFov: 0.7 };
  var SAMPLE_MS = 1000;      // dial refresh + fps window
  var ATTRIBUTE_MS = 2000;   // scene traverse (the expensive part) — throttled hard
  var PRODUCE_MS = 15000;    // bus summary cadence (matches :9878 per-source rate window)
  var MAX_TRAVERSE = 40000;  // bail detailed attribution above this many nodes (sample instead)

  function fmt(n) {
    n = +n || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'k';
    return '' + Math.round(n);
  }
  function triCount(geo) {
    if (!geo || !geo.attributes || !geo.attributes.position) return 0;
    return geo.index ? (geo.index.count / 3) : (geo.attributes.position.count / 3);
  }

  function Scope(THREE, opts) {
    opts = opts || {};
    var self = this;
    this.THREE = THREE || root.THREE || null;
    this.renderer = opts.renderer || null;
    this.scene = opts.scene || null;
    this.getCamera = opts.getCamera || function () { return opts.camera || null; };
    this.label = opts.label || 'scape';
    this.toast = opts.toast || function () {};
    this.adaptOn = !!opts.adaptive;   // default OFF (main-client auto-scan defers to k1-k5 PerfMode); forge/dreamball pass true
    this.adapt = { rung: 0, base: null, below: 0, above: 0, last: 0, shadowSaved: null };
    this.tier = this.detectTier();
    var cd = CULL.dist[this.tier.tier] || 140;
    this.cull = { on: !!opts.cull, base: cd, cur: cd, margin: CULL.margin, hidden: 0, total: 0 };
    // P3 VR adaptive state + one-time framebuffer-scale baseline (set before any session).
    this.adaptVR = { fov: null, fovBaseline: null, fbScale: null, below: 0, above: 0, last: 0, shadowSaved: null, wasXR: false };
    this.initVRBaseline();
    // P4 bridge: escalate a CHRONIC severe offender to Dr XR as one grounded wish (the gated
    // council-engineer loop consumes wishes tagged 'drxr'). Opt-in; strict dedup + session cap.
    this.escalateOn = !!opts.escalate;
    this.esc = { streak: 0, lastName: null, done: {}, count: 0, cap: 2, after: 20 };
    this.metrics = { fps: 0, ms: 0, calls: 0, tris: 0, programs: 0, geo: 0, tex: 0, xr: false };
    this.offenders = [];       // [{name, tris, pct, mat}]
    this.warnings = [];        // ['draws>300', ...]
    this.maxTex = null;        // {w,h,name}
    this.uniqueMats = 0;
    this._lastFrame = -1;
    this._lastT = 0;
    this._lastAttr = 0;
    this._lastProduce = 0;
    this._el = null;
    this._open = false;
    this._timer = null;
    this.mount();
    this.start();
  }

  Scope.prototype.start = function () {
    var self = this;
    if (this._timer) return;
    this._timer = setInterval(function () { try { self.tick(); } catch (e) {} }, SAMPLE_MS);
  };
  Scope.prototype.stop = function () { if (this._timer) { clearInterval(this._timer); this._timer = null; } };

  // ── the sample: TRUE loop fps from renderer.info.render.frame (increments per render() call) ──
  Scope.prototype.tick = function () {
    var r = this.renderer; if (!r || !r.info) return;
    var now = (root.performance && performance.now) ? performance.now() : Date.now();
    var inf = r.info, rend = inf.render || {}, mem = inf.memory || {};
    var frame = (typeof rend.frame === 'number') ? rend.frame : null;
    if (frame != null && this._lastFrame >= 0 && this._lastT) {
      var df = frame - this._lastFrame, dt = (now - this._lastT) / 1000;
      if (dt > 0 && df >= 0) this.metrics.fps = df / dt;
    }
    this._lastFrame = (frame != null) ? frame : this._lastFrame;
    this._lastT = now;
    this.metrics.ms = this.metrics.fps > 0 ? (1000 / this.metrics.fps) : 0;
    this.metrics.calls = rend.calls || 0;
    this.metrics.tris = rend.triangles || 0;
    this.metrics.programs = (inf.programs && inf.programs.length) || 0;
    this.metrics.geo = mem.geometries || 0;
    this.metrics.tex = mem.textures || 0;
    this.metrics.xr = !!(r.xr && r.xr.isPresenting);
    this.onXRState(now);   // apply the per-hardware VR baseline on entering VR / restore on leaving

    if (now - this._lastAttr >= ATTRIBUTE_MS) { this._lastAttr = now; this.attribute(); }
    this.evaluate();
    this.stepAdaptive(now);
    this.cullPass();
    this.maybeEscalate();
    if (this._open) this.render();
    if (now - this._lastProduce >= PRODUCE_MS) { this._lastProduce = now; this.produce(); }
  };

  // ── attribution: WHICH object / material is the cost (the novel value) ──
  Scope.prototype.attribute = function () {
    var scene = this.scene || root.builderScene || root.scene; if (!scene || !scene.traverse) return;
    var per = {}, matTypes = {}, texSeen = {}, maxTex = null, total = 0, nodes = 0, bail = false;
    scene.traverse(function (o) {
      if (bail) return;
      if (++nodes > MAX_TRAVERSE) { bail = true; return; }
      if (!o || !o.isMesh || !o.visible || !o.geometry) return;
      var t = triCount(o.geometry);
      if (o.isInstancedMesh && o.count) t *= o.count;
      if (!t) return;
      total += t;
      var name = o.name || (o.geometry && o.geometry.type) || 'unnamed';
      per[name] = (per[name] || 0) + t;
      var mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (var i = 0; i < mats.length; i++) {
        var m = mats[i]; if (!m) continue;
        matTypes[m.type || 'Material'] = 1;
        var map = m.map || m.emissiveMap || m.normalMap;
        if (map && map.uuid && !texSeen[map.uuid]) {
          texSeen[map.uuid] = 1;
          var img = map.image;
          if (img && img.width) {
            if (!maxTex || (img.width * img.height) > (maxTex.w * maxTex.h)) maxTex = { w: img.width, h: img.height, name: name };
          }
        }
      }
    });
    var arr = Object.keys(per).map(function (k) { return { name: k, tris: per[k], pct: total ? (per[k] / total * 100) : 0 }; });
    arr.sort(function (a, b) { return b.tris - a.tris; });
    this.offenders = arr.slice(0, 3);
    this.uniqueMats = Object.keys(matTypes).length;
    this.maxTex = maxTex;
    this._sceneTotalTris = total;
    this._bailed = bail;
  };

  // ── evaluate vs budget → warnings, colour ──
  Scope.prototype.evaluate = function () {
    var m = this.metrics, w = [];
    if (m.calls > BUDGET.calls) w.push('draws>' + BUDGET.calls + ' (' + m.calls + ')');
    if (m.tris > BUDGET.tris) w.push('tris>' + fmt(BUDGET.tris) + ' (' + fmt(m.tris) + ')');
    if (m.tex > BUDGET.tex) w.push('textures>' + BUDGET.tex + ' (' + m.tex + ')');
    if (m.programs > BUDGET.programs) w.push('shaders>' + BUDGET.programs + ' (' + m.programs + ')');
    var floor = m.xr ? BUDGET.fpsVR : BUDGET.fpsFlat;
    if (m.fps > 0 && m.fps < floor) w.push('fps<' + floor + ' (' + Math.round(m.fps) + (m.xr ? ' VR' : ' flat') + ')');
    if (this.maxTex && (this.maxTex.w * this.maxTex.h) > (2048 * 2048)) w.push('texture ' + this.maxTex.w + '×' + this.maxTex.h + ' on ' + this.maxTex.name);
    this.warnings = w;
    this.level = w.length ? (m.fps > 0 && m.fps < (m.xr ? BUDGET.fpsVR : BUDGET.fpsFlat) ? 'red' : 'amber') : 'green';
  };

  // ── tier detection: initial budget hint from device memory + GL renderer string ──
  Scope.prototype.detectTier = function () {
    var mem = (root.navigator && navigator.deviceMemory) || 0, gl = '';
    try {
      var c = document.createElement('canvas'), g = c.getContext('webgl') || c.getContext('experimental-webgl');
      var e = g && g.getExtension('WEBGL_debug_renderer_info');
      if (e) gl = String(g.getParameter(e.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    } catch (x) {}
    var mobile = /adreno|mali|apple gpu|powervr/.test(gl) || (root.navigator && /Mobi|Android/.test(navigator.userAgent || ''));
    var tier = mobile ? (mem && mem >= 6 ? 2 : 3) : (mem && mem <= 4 ? 2 : 1);
    return { tier: tier, gl: gl.slice(0, 40), mem: mem, mobile: !!mobile };
  };
  Scope.prototype.fpsFloor = function () { return this.metrics.xr ? BUDGET.fpsVR : (this.tier.tier >= 3 ? 25 : BUDGET.fpsFlat); };

  // ── the P1 policy: one graduated controller, hysteresis + debounce, degrade-in-order then recover ──
  Scope.prototype.stepAdaptive = function (now) {
    if (!this.adaptOn) return;
    // FLAT uses setPixelRatio (below). VR has its own levers (framebuffer scale + foveation) — hand
    // off to the VR ladder. (P3, done: was a bare early-return + "climb rungs uselessly" TODO.)
    if (this.metrics.xr) { this.stepAdaptiveVR(now); return; }
    var r = this.renderer; if (!r || !r.setPixelRatio) return;
    if (this.adapt.base == null) this.adapt.base = (r.getPixelRatio ? r.getPixelRatio() : 1) / (ADAPT.rungs[this.adapt.rung] || 1);
    var m = this.metrics; if (!(m.fps > 0)) return;
    var floor = this.fpsFloor();
    if (m.fps < floor) { this.adapt.below++; this.adapt.above = 0; }
    else if (m.fps >= floor * 1.15) { this.adapt.above++; this.adapt.below = 0; }
    else { this.adapt.below = 0; this.adapt.above = 0; }
    if (now - this.adapt.last < ADAPT.debounceMs) return;
    if (this.adapt.below >= ADAPT.downAfter && this.adapt.rung < ADAPT.rungs.length - 1) this.applyRung(this.adapt.rung + 1, now);
    else if (this.adapt.above >= ADAPT.upAfter && this.adapt.rung > 0) this.applyRung(this.adapt.rung - 1, now);
  };
  Scope.prototype.applyRung = function (rung, now) {
    var r = this.renderer; if (!r || !r.setPixelRatio) return;
    if (this.adapt.base == null) this.adapt.base = (r.getPixelRatio ? r.getPixelRatio() : 1);
    this.adapt.rung = rung; this.adapt.last = now || 0; this.adapt.below = 0; this.adapt.above = 0;
    try { r.setPixelRatio(Math.max(ADAPT.hardFloor, this.adapt.base * ADAPT.rungs[rung])); } catch (e) {}
    // brief's degrade order includes "reduce draw distance" — tighten the cull ring by rung (only if culling is on)
    if (this.cull && this.cull.on) { var f = rung >= 4 ? 0.5 : rung >= 3 ? 0.65 : rung >= 2 ? 0.8 : 1; this.cull.cur = this.cull.base * f; }
    var wantShadow = rung < ADAPT.shadowsOffAt;
    if (r.shadowMap) {
      if (this.adapt.shadowSaved == null) this.adapt.shadowSaved = !!r.shadowMap.enabled;
      var target = wantShadow ? this.adapt.shadowSaved : false;
      if (r.shadowMap.enabled !== target) r.shadowMap.enabled = target;
    }
    this.toast('⚡ ' + (rung === 0 ? 'full quality' : 'perf rung ' + rung + ' · ' + Math.round(ADAPT.rungs[rung] * 100) + '% res' + (wantShadow ? '' : ' · shadows off')));
  };
  Scope.prototype.setAdaptive = function (on) {
    this.adaptOn = !!on;
    if (!this.adaptOn && this.adapt.rung > 0) this.applyRung(0, 0);   // turning off restores full quality
    return this.adaptOn;
  };

  // ── P3 VR: per-hardware baseline resolution (set ONCE, before any session) ──────────────────
  // "best your headset can do, same for everyone on the same hardware." framebufferScaleFactor cannot
  // change mid-session, so it's set at attach; the tier keys it so identical devices render identically.
  Scope.prototype.initVRBaseline = function () {
    var r = this.renderer;
    if (!r || !r.xr || typeof r.xr.setFramebufferScaleFactor !== 'function') return;
    try {
      if (r.xr.isPresenting) return;   // can't change scale during a session — leave it
      var sc = VR.fbScale[this.tier.tier] || 1.0;
      r.xr.setFramebufferScaleFactor(sc);
      this.adaptVR.fbScale = sc;
    } catch (e) {}
  };
  // apply the per-hardware FOVEATION baseline on entering VR (consistency); restore shadows on leaving.
  Scope.prototype.onXRState = function () {
    var r = this.renderer; if (!r || !r.xr) return;
    var xr = this.metrics.xr;
    if (xr && !this.adaptVR.wasXR) {
      try {
        // honor a device foveation viewcam may already have set; else the tier default.
        var cur = (typeof r.xr.getFoveation === 'function') ? r.xr.getFoveation() : null;
        var base = (cur != null) ? cur : (VR.fovBase[this.tier.tier] || 0.4);
        this.adaptVR.fovBaseline = base; this.adaptVR.fov = base;
        if (typeof r.xr.setFoveation === 'function') r.xr.setFoveation(base);
      } catch (e) {}
    } else if (!xr && this.adaptVR.wasXR) {
      try { if (this.adaptVR.shadowSaved != null && r.shadowMap) { r.shadowMap.enabled = this.adaptVR.shadowSaved; this.adaptVR.shadowSaved = null; } } catch (e) {}
    }
    this.adaptVR.wasXR = xr;
  };
  // live VR ladder: hold fpsVR by raising foveation (peripheral res drop — cheap, mid-session-safe),
  // step shadows off when heavily foveated; recover slowly back toward the hardware baseline.
  Scope.prototype.stepAdaptiveVR = function (now) {
    var r = this.renderer; if (!r || !r.xr || typeof r.xr.setFoveation !== 'function') return;
    var m = this.metrics; if (!(m.fps > 0)) return;
    var base = (this.adaptVR.fovBaseline != null) ? this.adaptVR.fovBaseline : (VR.fovBase[this.tier.tier] || 0.4);
    if (this.adaptVR.fov == null) this.adaptVR.fov = base;
    if (m.fps < BUDGET.fpsVR) { this.adaptVR.below++; this.adaptVR.above = 0; }
    else if (m.fps >= BUDGET.fpsVR * 1.05) { this.adaptVR.above++; this.adaptVR.below = 0; }
    else { this.adaptVR.below = 0; this.adaptVR.above = 0; }
    if (now - this.adaptVR.last < VR.debounceMs) return;
    var fov = this.adaptVR.fov, changed = false;
    if (this.adaptVR.below >= VR.downAfter && fov < VR.fovMax) { fov = Math.min(VR.fovMax, fov + VR.fovStep); changed = true; }
    else if (this.adaptVR.above >= VR.upAfter && fov > base) { fov = Math.max(base, fov - VR.fovStep); changed = true; }
    if (!changed) return;
    this.adaptVR.fov = fov; this.adaptVR.last = now; this.adaptVR.below = 0; this.adaptVR.above = 0;
    try { r.xr.setFoveation(fov); } catch (e) {}
    if (r.shadowMap) {
      var wantShadow = fov < VR.shadowsOffFov;
      if (this.adaptVR.shadowSaved == null) this.adaptVR.shadowSaved = !!r.shadowMap.enabled;
      var target = wantShadow ? this.adaptVR.shadowSaved : false;
      if (r.shadowMap.enabled !== target) r.shadowMap.enabled = target;
    }
    this.toast('🥽 VR quality · foveation ' + Math.round(fov * 100) + '%' + (fov >= VR.shadowsOffFov ? ' · shadows off' : ''));
  };

  // ── P2 distance cull: hide meshes beyond cur distance from the camera (hysteresis band; only
  // toggles meshes IT hid, never fights the app's own .visible; skips big environ meshes). ──
  Scope.prototype.cullPass = function () {
    if (!this.cull.on) return;
    var THREE = this.THREE || root.THREE; if (!THREE) return;
    var cam = this.getCamera && this.getCamera();
    var scene = this.scene || root.builderScene || root.scene;
    if (!cam || !cam.position || !scene || !scene.traverse) return;
    var near = this.cull.cur, far = this.cull.cur + this.cull.margin, cp = cam.position;
    var _v = this._cv || (this._cv = new THREE.Vector3()), hidden = 0, total = 0, bigCap = this.cull.cur * 0.5;
    scene.traverse(function (o) {
      if (!o.isMesh || o.userData.__noCull) return;
      // protect big/environ meshes (skydome, ground): their bounding sphere dwarfs the cull distance
      if (o.geometry) {
        if (!o.geometry.boundingSphere) { try { o.geometry.computeBoundingSphere(); } catch (e) {} }
        var bs = o.geometry.boundingSphere;
        if (bs && bs.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) > bigCap) return;
      }
      total++;
      o.getWorldPosition(_v);
      var d = _v.distanceTo(cp);
      if (d > far && o.visible) { o.visible = false; o.userData.__culledByScope = true; }
      else if (d <= near && !o.visible && o.userData.__culledByScope) { o.visible = true; o.userData.__culledByScope = false; }
      if (!o.visible) hidden++;
    });
    this.cull.hidden = hidden; this.cull.total = total;
  };
  // ── P4: notice a CHRONIC severe offender, escalate ONCE to Dr XR (a wish the gated engineer reads) ──
  Scope.prototype.maybeEscalate = function () {
    if (!this.escalateOn) return;
    var top = this.offenders[0];
    var severe = top && this.metrics.tris > BUDGET.tris && top.pct >= 40;   // over budget AND one object owns ≥40%
    if (!severe) { this.esc.streak = 0; this.esc.lastName = null; return; }
    if (top.name === this.esc.lastName) this.esc.streak++; else { this.esc.streak = 1; this.esc.lastName = top.name; }
    if (this.esc.streak >= this.esc.after && !this.esc.done[top.name] && this.esc.count < this.esc.cap) {
      this.esc.done[top.name] = 1; this.esc.count++; this.escalate(top);
    }
  };
  Scope.prototype.escalate = function (top) {
    var m = this.metrics;
    var text = 'PerfScope (measured, ' + this.label + '): "' + top.name + '" is the chronic render cost — '
      + fmt(top.tris) + ' triangles, ' + Math.round(top.pct) + '% of the scene, sustained top offender while total tris '
      + fmt(m.tris) + ' > budget ' + fmt(BUDGET.tris) + ' at ' + Math.round(m.fps) + 'fps'
      + (this.maxTex && this.maxTex.name === top.name ? ' (also carries a ' + this.maxTex.w + '×' + this.maxTex.h + ' texture)' : '')
      + '. Suggested lever: THREE.LOD with a decimated proxy (meshoptimizer), or fewer segments. Dr XR: give the one concrete fix + expected number.';
    try {
      fetch('/api/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: 'perfscope', source: 'perfscope', title: 'Render cost: ' + top.name,
          text: text, tags: ['drxr', 'engineer'], context: { origin: 'perfscope', scape: this.label, object: top.name } }) }).catch(function () {});
    } catch (e) {}
    this.toast('🩺 escalated "' + top.name + '" to Dr XR — chronic render cost');
  };

  Scope.prototype.setCull = function (on) {
    this.cull.on = !!on;
    if (!this.cull.on) {   // restore everything WE hid
      var scene = this.scene || root.builderScene || root.scene;
      if (scene && scene.traverse) scene.traverse(function (o) { if (o.userData && o.userData.__culledByScope) { o.visible = true; o.userData.__culledByScope = false; } });
      this.cull.hidden = 0;
    }
    return this.cull.on;
  };

  // ── one-line observation string (what scene-watcher does, but LIVE + attributed) ──
  Scope.prototype.summaryLine = function () {
    var m = this.metrics, worst = this.offenders[0];
    var s = 'PERFSCOPE ' + this.label + ': ' + Math.round(m.fps) + 'fps'
      + (m.xr ? ' (VR)' : '') + ' calls=' + m.calls + ' tris=' + fmt(m.tris)
      + ' prog=' + m.programs + ' geo=' + m.geo + ' tex=' + m.tex;
    if (worst) s += ' — worst: ' + worst.name + ' ' + fmt(worst.tris) + ' tris (' + Math.round(worst.pct) + '%)';
    s += this.warnings.length ? ' — WARN: ' + this.warnings.join(', ') : ' — OK';
    return s;
  };

  // ── produce to the :9878 alert bus (only when there IS a warning; respects caps) ──
  Scope.prototype.produce = function () {
    if (!this.warnings.length) return;   // green frames don't spam Percy
    try {
      fetch('/api/percy/perf', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: this.summaryLine(), from: 'perf-hud', level: this.level })
      }).catch(function () {});
    } catch (e) {}
  };

  // ── ask Dr XR 🩺 for the ONE concrete fix, grounded in the live observation ──
  Scope.prototype.askDrXR = function (cb) {
    var obs = this.summaryLine();
    var offenders = this.offenders.map(function (o) { return o.name + '=' + fmt(o.tris) + 'tris(' + Math.round(o.pct) + '%)'; }).join(', ');
    var prompt = 'Live render telemetry from PerfScope (WebGL, ' + (this.metrics.xr ? 'VR' : 'flat') + '):\n'
      + obs + '\nTop cost objects: ' + (offenders || 'n/a') + '. Unique material types: ' + this.uniqueMats + '.'
      + (this.maxTex ? ' Largest texture: ' + this.maxTex.w + '×' + this.maxTex.h + ' on ' + this.maxTex.name + '.' : '')
      + '\nGive the ONE concrete fix (name the object/material, the lever, the expected number). No menu.';
    fetch('/api/brain', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ persona: 'drxr', text: prompt })   // /api/brain reads body.text (brain.js:166) — 400s on anything else
    }).then(function (r) { return r.json(); }).then(function (j) {
      cb && cb((j && (j.text || j.reply || j.answer)) || 'Dr XR is silent (no brain wired).');
    }).catch(function () { cb && cb('Dr XR unreachable.'); });
  };

  // ── the dev HUD (hidden until toggled; a small 🩺 button self-mounts) ──
  Scope.prototype.mount = function () {
    if (this._el || typeof document === 'undefined') return;
    var btn = document.createElement('button');
    btn.id = 'perfscope-btn'; btn.className = 'scape-ui perfscope-ui';
    btn.title = 'PerfScope — render telemetry (Dr XR)'; btn.textContent = '🩺';
    btn.style.cssText = 'position:fixed;right:10px;bottom:96px;z-index:9200;width:34px;height:34px;'
      + 'border-radius:8px;border:1px solid #30363d;background:#0d1117cc;color:#e6edf3;font-size:16px;'
      + 'cursor:pointer;backdrop-filter:blur(4px)';
    var panel = document.createElement('div');
    panel.id = 'perfscope-panel'; panel.className = 'scape-ui perfscope-ui';
    panel.style.cssText = 'position:fixed;right:10px;bottom:136px;z-index:9201;width:236px;display:none;'
      + 'font:11px/1.4 ui-monospace,Menlo,monospace;color:#c9d1d9;background:#0d1117ee;border:1px solid #30363d;'
      + 'border-radius:10px;padding:9px 10px;backdrop-filter:blur(6px);box-shadow:0 6px 24px #000a';
    document.body.appendChild(btn); document.body.appendChild(panel);
    var self = this;
    btn.onclick = function () { self._open = !self._open; panel.style.display = self._open ? 'block' : 'none'; if (self._open) self.render(); };
    this._btn = btn; this._el = panel;
  };

  Scope.prototype.render = function () {
    if (!this._el) return;
    var m = this.metrics, col = { green: '#3fb950', amber: '#d29922', red: '#f85149' }[this.level || 'green'];
    var dial = function (label, val, warn) { return '<div style="display:flex;justify-content:space-between">'
      + '<span style="color:#8b949e">' + label + '</span><span style="color:' + (warn ? '#f85149' : '#c9d1d9') + '">' + val + '</span></div>'; };
    var off = this.offenders.map(function (o) {
      return '<div style="display:flex;justify-content:space-between;gap:6px"><span style="color:#79c0ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:150px">'
        + o.name + '</span><span style="color:#8b949e">' + fmt(o.tris) + ' · ' + Math.round(o.pct) + '%</span></div>';
    }).join('') || '<div style="color:#6e7681">no meshes</div>';
    this._el.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">'
      + '<b style="color:' + col + '">🩺 PerfScope · ' + this.label + (m.xr ? ' · VR' : '') + '</b>'
      + '<span style="color:' + col + ';font-size:14px">' + Math.round(m.fps) + '<span style="font-size:9px;color:#8b949e">fps</span></span></div>'
      + dial('frame', m.ms.toFixed(1) + ' ms')
      + dial('draw calls', m.calls, m.calls > BUDGET.calls)
      + dial('triangles', fmt(m.tris), m.tris > BUDGET.tris)
      + dial('shaders', m.programs, m.programs > BUDGET.programs)
      + dial('geo / tex', m.geo + ' / ' + m.tex, m.tex > BUDGET.tex)
      + '<div style="border-top:1px solid #21262d;margin:6px 0 4px;padding-top:4px;color:#8b949e">top cost' + (this._bailed ? ' (sampled)' : '') + '</div>' + off
      + (this.warnings.length ? '<div style="margin-top:6px;color:#f85149;white-space:normal">⚠ ' + this.warnings.join('; ') + '</div>' : '<div style="margin-top:6px;color:#3fb950">✓ within budget</div>')
      + '<div style="border-top:1px solid #21262d;margin:6px 0 4px;padding-top:4px;display:flex;justify-content:space-between;align-items:center">'
      + '<span style="color:#8b949e">adaptive <span style="color:#6e7681">· tier' + this.tier.tier + (m.xr ? ' VR' : '') + '</span></span>'
      + '<span id="perfscope-adapt" style="cursor:pointer;color:' + (this.adaptOn ? '#3fb950' : '#6e7681') + '">' + (this.adaptOn ? (m.xr ? ('ON · fov ' + Math.round((this.adaptVR.fov != null ? this.adaptVR.fov : 0) * 100) + '%' + (this.adaptVR.fbScale != null ? ' · fb ' + Math.round(this.adaptVR.fbScale * 100) + '%' : '')) : (this.adapt.rung === 0 ? 'ON · full' : 'ON · rung ' + this.adapt.rung + ' (' + Math.round(ADAPT.rungs[this.adapt.rung] * 100) + '%)')) : 'OFF') + '</span></div>'
      + '<div style="display:flex;justify-content:space-between;align-items:center">'
      + '<span style="color:#8b949e">cull dist <span style="color:#6e7681">· ' + Math.round(this.cull.cur) + 'm</span></span>'
      + '<span id="perfscope-cull" style="cursor:pointer;color:' + (this.cull.on ? '#3fb950' : '#6e7681') + '">' + (this.cull.on ? 'ON · hid ' + this.cull.hidden + '/' + this.cull.total : 'OFF') + '</span></div>'
      + '<button id="perfscope-ask" style="margin-top:7px;width:100%;padding:4px;border:1px solid #30363d;border-radius:6px;background:#161b22;color:#e6edf3;cursor:pointer;font:inherit">🩺 ask Dr XR</button>'
      + '<div id="perfscope-fix" style="margin-top:6px;color:#adbac7;white-space:normal;display:none"></div>';
    var self = this, ask = this._el.querySelector('#perfscope-ask'), fix = this._el.querySelector('#perfscope-fix');
    if (ask) ask.onclick = function () { ask.textContent = '🩺 …measuring'; fix.style.display = 'block'; fix.textContent = '';
      self.askDrXR(function (t) { ask.textContent = '🩺 ask Dr XR'; fix.textContent = t; }); };
    var adapt = this._el.querySelector('#perfscope-adapt');
    if (adapt) adapt.onclick = function () { self.setAdaptive(!self.adaptOn); self.render(); };
    var cull = this._el.querySelector('#perfscope-cull');
    if (cull) cull.onclick = function () { self.setCull(!self.cull.on); self.cullPass(); self.render(); };
  };

  // ── public API + auto-boot ──
  var API = {
    attach: function (THREE, opts) { root.__perfscope = new Scope(THREE, opts); return root.__perfscope; },
    get: function () { return root.__perfscope || null; },
    BUDGET: BUDGET
  };
  // DEV GATE (roadmap D — don't leak a dev tool onto every in-room user): the main-client auto-scan
  // only mounts for opted-in devs. `?perf` in the URL enables + persists it; localStorage wt_perfscope
  // /wt_dev also enable. Creator tools (forge/dreamball) use EXPLICIT attach() and are unaffected.
  function devEnabled() {
    try {
      if (/[?&]perf(=|&|$)/.test(location.search)) { try { localStorage.setItem('wt_perfscope', '1'); } catch (e) {} return true; }
      return localStorage.getItem('wt_perfscope') === '1' || localStorage.getItem('wt_dev') === '1';
    } catch (e) { return false; }
  }
  // auto-scan: if a runtime exposes its renderer on window (main client builderRenderer), grab it.
  var tries = 0;
  var scan = devEnabled() ? setInterval(function () {
    if (root.__perfscope) { clearInterval(scan); return; }
    var r = root.builderRenderer || root.renderer;
    var s = root.builderScene || root.scene;
    if (r && r.info) { clearInterval(scan); API.attach(root.THREE, { renderer: r, scene: s, getCamera: function () { return root.builderCamera || root.camera; }, label: (location.pathname.indexOf('forge') >= 0 ? 'forge' : 'room') }); }
    else if (++tries > 300) clearInterval(scan);   // give up after ~5min of no renderer; explicit attach() still works
  }, 1000) : null;   // not a dev → no main-client button (PerfScope.attach() / ?perf still work)

  root.PerfScope = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : this);
