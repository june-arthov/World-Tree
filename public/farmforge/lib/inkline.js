/* ══════════════════════════════════════════════════════════════
   inkline.js — ✍ THE POINTING HAND (P0: the shared slate)
   Hand-drawn pointing ink over any 3D scape: toggle the ✍, draw
   on the world, the whole room sees your strokes live (ws type
   \'ink\' via window.__fieldSend), and the ink EVAPORATES (TTL) —
   pointing is speech, free to ghosts; pinning comes in P2 with a
   key (HAND law). Strokes carry the camera pose at stroke-time so
   P2 can re-anchor them to the world (dfa). Spectral blue matches
   the VR hands (spectralhands.js) — pen-ink and hand-ink are one
   family; the XR pinch-draw bridge is the P3 splat-brush lane.
   Design canon: /skills/pen-overlay/ · Mark\'s vision 2026-07-23.
   Mount: any page with a crew wire — Inkline.recv rides field-crew.
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  if (typeof window === 'undefined') return;

  var BLUE = '#6fd8ff';                    // the spectral family colour
  var TTL = 45000, FADE = 6000;            // ink lives 45s, fades over 6
  var MAXPTS = 120;                        // per stroke (server caps 128 flat = 64 pts)
  var canvas = null, ctx = null, strokes = [], cur = null, on = false, btn = null, eyeBtn = null;
  var ownWs = null;                        // fallback wire — inkline self-wires on pages without a crew socket
  var worldMode = false, worldBtn = null, pinBtn = null, replayBtn = null, sealBtn = null, worldStrokes = [];
  var WTTL = 180000, WFADE = 15000;        // world ink lives 3 minutes, fades over 15s

  // ── 🖌 world ink: raycast screen strokes onto the scene — ink anchored IN the world
  function threeReady() { try { return !!(window.THREE && scene && (window.__dfCam || camera)); } catch (e) { return false; } }
  function toWorldPoints(flat2d) {
    try {
      var T = window.THREE, cam = window.__dfCam || camera, sc = scene;
      var ray = new T.Raycaster(); var v = new T.Vector2(); var out = [];
      var targets = []; try { if (typeof earth !== 'undefined' && earth) targets.push(earth); } catch (e) {}
      for (var i = 0; i < flat2d.length; i += 2) {
        v.set(flat2d[i] * 2 - 1, -(flat2d[i + 1] * 2 - 1));
        ray.setFromCamera(v, cam);
        var hit = targets.length ? ray.intersectObjects(targets, false) : [];
        var p = (hit && hit.length) ? hit[0].point.clone().addScaledVector(hit[0].face ? hit[0].face.normal : ray.ray.direction.clone().negate(), 0.6)
                                    : ray.ray.origin.clone().addScaledVector(ray.ray.direction, 260);
        out.push(+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2));
      }
      return out;
    } catch (e) { return null; }
  }
  // soft radial gaussian sprite (the substance a splat is made of) — cached once
  function gaussSprite() {
    if (spawnWorldStroke._tex) return spawnWorldStroke._tex;
    var cv = document.createElement('canvas'); cv.width = cv.height = 64;
    var x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.7)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (spawnWorldStroke._tex = new window.THREE.CanvasTexture(cv));
  }
  function spawnWorldStroke(p3, color, w, ang) {
    try {
      var T = window.THREE, sc = scene;
      var raw = [];
      for (var i = 0; i < p3.length; i += 3) raw.push(new T.Vector3(p3[i], p3[i + 1], p3[i + 2]));
      if (raw.length < 2) return;
      // THE DREAMER'S BRUSH: densify the path into a ribbon of gaussian splats — pressure→size,
      // warm-cored spectral blue, additive, stylus tilt → scatter angle. Ink becomes substance (P3).
      var col = new T.Color(color || BLUE);
      var size = Math.max(3, (w || 3) * 1.6);
      var ca = (typeof ang === 'number') ? Math.cos(ang) : 1, sa = (typeof ang === 'number') ? Math.sin(ang) : 1;
      var positions = [], colors = [], sizes = [], ats = [];
      var totalSteps = 0;
      for (var s0 = 0; s0 < raw.length - 1; s0++) { totalSteps += Math.max(2, Math.min(40, Math.round(raw[s0].distanceTo(raw[s0 + 1]) / (size * 0.12)))); }
      var idx = 0;
      for (var s = 0; s < raw.length - 1; s++) {
        var a = raw[s], b = raw[s + 1], seg = a.distanceTo(b);
        var steps = Math.max(2, Math.min(40, Math.round(seg / (size * 0.12))));
        for (var k = 0; k < steps; k++) {
          var t = k / steps;
          var px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t, pz = a.z + (b.z - a.z) * t;
          // perpendicular scatter gives painted thickness; stylus tilt biases its direction (calligraphy)
          var sc0 = (Math.sin(s * 12.9 + k * 7.3)) * size * 0.06;
          var sc1 = (Math.cos(s * 4.7 + k * 9.1)) * size * 0.06;
          var jx = sc0 * ca - sc1 * sa, jy = sc0 * sa + sc1 * ca;
          positions.push(px + jx, py + jy, pz);
          // warm core → cool edge shimmer along the stroke
          var warm = 0.5 + 0.5 * Math.sin(s * 0.7 + k * 0.5);
          colors.push(Math.min(1, col.r + warm * 0.35), Math.min(1, col.g + warm * 0.12), col.b);
          sizes.push(size * (0.7 + 0.6 * Math.random()));
          ats.push(totalSteps > 1 ? (idx / (totalSteps - 1)) : 0);   // tau position along the stroke (0→1)
          idx++;
        }
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      g.setAttribute('size', new T.Float32BufferAttribute(sizes, 1));
      g.setAttribute('aT', new T.Float32BufferAttribute(ats, 1));
      // per-point size + REVEAL FRONT (tau): points appear as uReveal sweeps 0→1 — the stroke draws itself
      var m, isShader = false;
      try {
        m = new T.ShaderMaterial({
          uniforms: { uTex: { value: gaussSprite() }, uOpacity: { value: 0.85 }, uReveal: { value: 0.0 } },
          vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
          vertexShader: 'attribute float size; attribute float aT; uniform float uReveal; varying vec3 vC; varying float vE; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); float vis=step(aT,uReveal); vE=1.0-clamp((uReveal-aT)*8.0,0.0,1.0); gl_PointSize=size*(300.0/max(1.0,-mv.z))*vis*(1.0+vE*0.9); gl_Position=projectionMatrix*mv; }',
          fragmentShader: 'uniform sampler2D uTex; uniform float uOpacity; varying vec3 vC; varying float vE; void main(){ vec4 t=texture2D(uTex,gl_PointCoord); vec3 c=mix(vC,vec3(1.0),vE*0.6); gl_FragColor=vec4(c,1.0)*t.a*uOpacity; }'
        });
        isShader = true;
      } catch (e2) {
        m = new T.PointsMaterial({ map: gaussSprite(), size: size, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true });
      }
      var line = new T.Points(g, m);
      line.frustumCulled = false;
      sc.add(line);
      // born with reveal at 0; drawSelf() sweeps it to 1 over a short tau — the Chronomancer's pen
      worldStrokes.push({ line: line, t: Date.now(), born: Date.now(), dur: Math.min(1600, 400 + totalSteps * 14), shader: isShader });
      if (!spawnWorldStroke._sweep) spawnWorldStroke._sweep = setInterval(function () {
        var now = Date.now(), keep = [];
        for (var j = 0; j < worldStrokes.length; j++) {
          var ws2 = worldStrokes[j], age = now - ws2.t;
          if (age > WTTL + WFADE) { try { scene.remove(ws2.line); ws2.line.geometry.dispose(); ws2.line.material.dispose(); } catch (e) {} }
          else {
            if (age > WTTL) { var o = 0.9 * (1 - (age - WTTL) / WFADE);
              try { if (ws2.line.material.uniforms && ws2.line.material.uniforms.uOpacity) ws2.line.material.uniforms.uOpacity.value = o; else ws2.line.material.opacity = o; } catch (e) {} }
            keep.push(ws2);
          }
        }
        worldStrokes = keep;
      }, 1000);
    } catch (e) {}
  }

  // ── tau: advance each stroke's reveal front so it draws itself; called every frame (2D + XR)
  function updateReveal() {
    if (!worldStrokes.length) return;
    var now = Date.now();
    for (var i = 0; i < worldStrokes.length; i++) {
      var ws = worldStrokes[i];
      if (!ws.shader || !ws.line.material.uniforms) continue;
      var u = ws.line.material.uniforms.uReveal; if (!u || u.value >= 1) continue;
      u.value = Math.min(1, (now - ws.born) / (ws.dur || 1000));
    }
  }
  // ── ▶ replay: the whole drawing paints itself again, in the order it was made (the Chronomancer's pen)
  function replay() {
    if (!worldStrokes.length) { toastMsg('▶ nothing painted in the world yet'); return; }
    var byT = worldStrokes.slice().sort(function (a, b) { return a.t - b.t; });
    var now = Date.now(), acc = 0;
    for (var i = 0; i < byT.length; i++) {
      var ws = byT[i];
      if (!ws.shader || !ws.line.material.uniforms) continue;
      ws.line.material.uniforms.uReveal.value = 0;
      ws.born = now + acc;                 // staggered re-birth → they redraw in sequence
      acc += Math.min(900, (ws.dur || 800) * 0.6);
    }
    toastMsg('▶ the drawing draws itself…', 3000);
  }

  // ── 🔮 seal: freeze the world-ink painting into a signed DreamBall — vaulted, placed at the gate,
  // TAU preserved (each splat's tau0 = its draw-order, so the sealed dream still draws itself in the Lab)
  function seal() {
    if (!worldStrokes.length) { toastMsg('🔮 paint in the world (🖌) first, then seal'); return; }
    var pts = [];   // {x,y,z,r,g,b,tau}
    for (var i = 0; i < worldStrokes.length; i++) {
      var geo = worldStrokes[i].line.geometry; if (!geo || !geo.attributes.position) continue;
      var P = geo.attributes.position.array, C = geo.attributes.color ? geo.attributes.color.array : null;
      var A = geo.attributes.aT ? geo.attributes.aT.array : null;
      for (var k = 0; k < P.length / 3; k++) {
        pts.push({ x: P[k*3], y: P[k*3+1], z: P[k*3+2],
          r: C ? C[k*3] : 0.44, g: C ? C[k*3+1] : 0.85, b: C ? C[k*3+2] : 1.0,
          tau: A ? A[k] : (k / (P.length/3)) });
      }
    }
    if (pts.length < 3) { toastMsg('🔮 not enough ink to seal'); return; }
    // recenter to origin + scale to a handheld dream (~1.5m diameter)
    var cx=0,cy=0,cz=0; for (var j=0;j<pts.length;j++){ cx+=pts[j].x; cy+=pts[j].y; cz+=pts[j].z; }
    cx/=pts.length; cy/=pts.length; cz/=pts.length;
    var maxR=0.0001; for (var j2=0;j2<pts.length;j2++){ var dx=pts[j2].x-cx,dy=pts[j2].y-cy,dz=pts[j2].z-cz; var d=Math.sqrt(dx*dx+dy*dy+dz*dz); if(d>maxR)maxR=d; }
    var sizeM = 1.5, scl = (sizeM*0.5)/maxR;
    var splats = [];
    for (var m2=0;m2<pts.length;m2++){ var p=pts[m2];
      splats.push([ +((p.x-cx)*scl).toFixed(4), +((p.y-cy)*scl).toFixed(4), +((p.z-cz)*scl).toFixed(4),
        +p.r.toFixed(3), +p.g.toFixed(3), +p.b.toFixed(3), 0.02, 1.0, +p.tau.toFixed(3), +Math.min(1,p.tau+0.04).toFixed(3) ]);
    }
    toastMsg('🔮 sealing the dream…');
    fetch('/api/forge/field/dream', { method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ name:'a hand-drawn dream', by:'pointer', sizeM: sizeM, splats: splats.slice(0,150000) }) })
      .then(function(r){ return r.json(); })
      .then(function(j){
        if (j && j.success) {
          toastMsg('🔮 sealed — ' + j.count + ' tetrahexels, launched at the gate ✦', 8000);
          try { fetch('/api/tree/leaf', { method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify({ who:'pointer', what:{ kind:'ink-sealed', ref:j.url||('dream:'+j.id), note:('a hand-drawn dream sealed to a DreamBall — '+j.count+' splats, tau preserved').slice(0,200) } }) }); } catch(e){}
          try { console.log('[inkline] sealed dream:', j.url); } catch(e){}
        } else toastMsg('🔮 ' + ((j&&j.error)||'the seal did not take'), 5000);
      }).catch(function(){ toastMsg('🔮 vault unreachable', 4000); });
  }

  // ── 📌 pin: a perception (or a bare pointing) becomes a permanent leaf on the trunk
  function pin() {
    var a = root.Inkline.lastPerception;
    var note = a ? ((a.target || 'something') + ' — ' + (a.say || a.intent || 'pinned')) : 'a pointing, pinned without words';
    fetch('/api/tree/leaf', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ who: 'pointer', what: { kind: 'ink-pinned', ref: location.pathname, note: note.slice(0, 200) } }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { toastMsg(j && j.success ? '📌 pinned to the trunk — the tree remembers' : '📌 the trunk declined', 4000); })
      .catch(function () { toastMsg('📌 trunk unreachable', 3000); });
  }

  // ── the self-wire: if no crew wire appears, open our own guest line and join an ink room
  function wireSend(o) {
    if (window.__fieldSend) return window.__fieldSend(o);
    if (ownWs && ownWs.readyState === 1) { try { ownWs.send(JSON.stringify(o)); } catch (e) {} }
  }
  function selfWire() {
    if (window.__fieldSend || ownWs) return;
    var slug = 'ink-' + (location.pathname.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'page');
    try { ownWs = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); } catch (e) { return; }
    ownWs.onopen = function () { try { ownWs.send(JSON.stringify({ type: 'auth', guest: true, password: 'worldtree' })); } catch (e) {} };
    ownWs.onmessage = function (e) {
      var d; try { d = JSON.parse(e.data); } catch (x) { return; }
      if (d.type === 'init') { try { ownWs.send(JSON.stringify({ type: 'join-room', slug: slug, playerName: 'pointer', avatarConfig: {} })); } catch (x) {} }
      else if (d.type === 'ink') recv(d);
    };
    ownWs.onclose = function () { ownWs = null; };
  }

  // ── the perceiving eye (P1): capture viewport + ink → /api/dreamfield/perceive → annotation
  function capture() {
    var w = 1024, h = Math.round(innerHeight / innerWidth * 1024);
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var x = cv.getContext('2d');
    x.fillStyle = '#05060e'; x.fillRect(0, 0, w, h);
    try {   // WebGL has no preserveDrawingBuffer — re-render THIS task, then read
      var ren = window.__ren || (window.__forge && window.__forge.renderer),
          cam = window.__dfCam || (window.__forge && window.__forge.camera) || (typeof camera !== 'undefined' ? camera : null),
          sc = (typeof scene !== 'undefined' ? scene : null) || (window.__forge && window.__forge.scene);
      if (ren && sc && cam) { ren.render(sc, cam); x.drawImage(ren.domElement, 0, 0, w, h); }
    } catch (e) {}
    try { if (canvas) x.drawImage(canvas, 0, 0, w, h); } catch (e) {}
    return cv.toDataURL('image/jpeg', 0.72).split(',')[1];
  }
  function perceive() {
    if (!strokes.length && !cur) { toastMsg('✍ draw a pointing first, then 👁'); return; }
    toastMsg('👁 perceiving…');
    fetch('/api/dreamfield/perceive', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: capture(), room: location.pathname }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.ok && j.annotation) {
          root.Inkline.lastPerception = j.annotation;
          toastMsg('👁 ' + (j.annotation.say || j.annotation.target || 'seen'), 7000);
          try { console.log('[inkline] perceived:', j.annotation); } catch (e) {}
          showDraft(j.annotation);   // 📝 the draft-first note card (Kimi's lane — review/edit before anything pins)
        } else toastMsg('👁 ' + ((j && j.error) || 'the eye blinked'), 5000);
      }).catch(function () { toastMsg('👁 eye unreachable', 4000); });
  }
  var _toast = null;
  function toastMsg(m, ms) {
    if (!_toast) { _toast = document.createElement('div');
      _toast.style.cssText = 'position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:9700;max-width:70vw;' +
        'background:rgba(8,12,24,.92);border:1px solid rgba(111,216,255,.5);border-radius:10px;color:#c9d6ee;' +
        'font:12px ui-monospace,monospace;padding:8px 14px;backdrop-filter:blur(8px);display:none;';
      document.body.appendChild(_toast); }
    _toast.textContent = m; _toast.style.display = 'block';
    clearTimeout(_toast._t); _toast._t = setTimeout(function () { _toast.style.display = 'none'; }, ms || 3000);
  }

  // ══ THE VR BRUSH — paint in the air with spectral hands (pinch) or controllers (trigger) ══
  // pen-ink and hand-ink are one family; in VR the gesture IS the pen. World-ink gaussian ribbons
  // spawn at the fingertip/controller tip. The Dreamers Brush, held in the hand.
  var vrBuf = {};              // id → array of flat xyz (a live VR stroke)
  var vrWired = false, vrTmp = null;
  var PINCH = 0.028;           // index-tip↔thumb-tip metres = pinch closed
  var VRSTEP = 0.012;          // min metres between sampled points

  function vrBegin(id) { vrBuf[id] = []; }
  function vrSample(id, v) {
    var b = vrBuf[id]; if (!b) return;
    var n = b.length;
    if (n >= 3) { var dx = v.x - b[n-3], dy = v.y - b[n-2], dz = v.z - b[n-1]; if (dx*dx+dy*dy+dz*dz < VRSTEP*VRSTEP) return; }
    b.push(v.x, v.y, v.z);
    if (b.length >= 192) { vrEnd(id); vrBegin(id); b = vrBuf[id]; b.push(v.x, v.y, v.z); }
  }
  function vrEnd(id) {
    var b = vrBuf[id]; vrBuf[id] = null;
    if (!b || b.length < 6) return;
    spawnWorldStroke(b, BLUE, 5);
    try { wireSend({ type: 'ink', mode: 'world', p3: b.slice(0, 192), color: BLUE, w: 5 }); } catch (e) {}
  }

  function vrWire() {
    if (vrWired) return;
    var ren = window.__ren; var T = window.THREE;
    if (!ren || !ren.xr || !T) return;
    vrTmp = new T.Vector3();
    for (var c = 0; c < 2; c++) (function (c) {
      var ctrl; try { ctrl = ren.xr.getController(c); } catch (e) { return; }
      if (!ctrl) return;
      ctrl.addEventListener('selectstart', function () { vrBegin('c' + c); });
      ctrl.addEventListener('selectend', function () { vrEnd('c' + c); });
      // squeeze paints too (either trigger)
      ctrl.addEventListener('squeezestart', function () { vrBegin('c' + c); });
      ctrl.addEventListener('squeezeend', function () { vrEnd('c' + c); });
    })(c);
    vrWired = true;
  }

  // per-frame VR sampler — called from the field's XR-capable render loop via Inkline.xrTick
  function xrTick() {
    try { updateReveal(); } catch (e) {}   // tau: driven by the field's always-running render loop (flat + XR)
    try {
      var ren = window.__ren, T = window.THREE;
      if (!ren || !ren.xr || !ren.xr.isPresenting || !T) return;
      vrWire();
      // controllers: sample the tip while a stroke is open
      for (var c = 0; c < 2; c++) {
        if (!vrBuf['c' + c]) continue;
        var ctrl = ren.xr.getController(c);
        if (ctrl) { ctrl.getWorldPosition(vrTmp); vrSample('c' + c, vrTmp); }
      }
      // hands: pinch = draw. index-finger-tip ↔ thumb-tip distance
      for (var h = 0; h < 2; h++) {
        var hand = ren.xr.getHand(h); if (!hand || !hand.joints) continue;
        var it = hand.joints['index-finger-tip'], th = hand.joints['thumb-tip'];
        if (!it || !th) continue;
        var pinch = it.position.distanceTo(th.position) < PINCH;
        var id = 'h' + h;
        if (pinch && !vrBuf[id]) vrBegin(id);
        if (pinch && vrBuf[id]) { it.getWorldPosition(vrTmp); vrSample(id, vrTmp); }
        if (!pinch && vrBuf[id]) vrEnd(id);
      }
    } catch (e) {}
  }

  function ensure() {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;z-index:9400;pointer-events:none;touch-action:none;';
    document.body.appendChild(canvas);
    resize(); window.addEventListener('resize', resize);
    canvas.addEventListener('pointerdown', pDown);
    canvas.addEventListener('pointermove', pMove);
    canvas.addEventListener('pointerup', pUp);
    canvas.addEventListener('pointercancel', pUp);
    requestAnimationFrame(loop);
  }
  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  }

  function camPose() {
    try {
      var c = window.__dfCam || (window.__forge && window.__forge.camera) || (typeof camera !== 'undefined' ? camera : null);
      if (!c) return null;
      var p = c.position, q = c.quaternion;
      return { p: [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)], q: [+q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4), +q.w.toFixed(4)] };
    } catch (e) { return null; }
  }

  function tiltAngle(e) {   // stylus tilt → calligraphic scatter angle (radians); 0 if unsupported
    var tx = e.tiltX || 0, ty = e.tiltY || 0;
    if (!tx && !ty) return null;
    return Math.atan2(ty, tx);
  }
  function pDown(e) {
    if (!on) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}   // synthetic/edge pointers must still draw
    var pr = e.pressure || 0.75;
    cur = { p: [e.clientX / innerWidth, e.clientY / innerHeight], color: BLUE, w: Math.max(2, 6 * pr), pk: pr, ang: tiltAngle(e), t: Date.now(), mine: true, name: 'you' };
  }
  function pMove(e) {
    if (!cur) return;
    var x = e.clientX / innerWidth, y = e.clientY / innerHeight;
    var n = cur.p.length;
    if (n >= 4 && Math.abs(cur.p[n - 2] - x) < 0.002 && Math.abs(cur.p[n - 1] - y) < 0.002) return;
    var pr = e.pressure || 0.75; if (pr > cur.pk) { cur.pk = pr; cur.w = Math.max(2, 6 * pr); }   // peak pressure → width
    var a = tiltAngle(e); if (a !== null) cur.ang = a;
    cur.p.push(x, y);
    if (cur.p.length >= MAXPTS) { finish(); pDown(e); }   // long strokes continue as siblings
  }
  function pUp() { if (cur) finish(); }
  // ── P2 anchoring: what is the pointing AT? Raycast the stroke centroid from the camera into
  // the scene → first solid hit {name, point}. LOCAL v1: the anchor rides the pin's leaf (the
  // tree remembers WHERE) — no wire change needed. Sky/dome/background helpers don't count.
  var _lastAnchor = null;
  function anchorOf(s) {
    try {
      var T = window.THREE; if (!T) return null;
      var cam = window.__dfCam || (window.__forge && window.__forge.camera) || (typeof camera !== 'undefined' ? camera : null);
      var sc = (typeof scene !== 'undefined' ? scene : null) || (window.__forge && window.__forge.scene);
      if (!cam || !sc) return null;
      var cx = 0, cy = 0, n = s.p.length / 2; if (!n) return null;
      for (var i = 0; i < s.p.length; i += 2) { cx += s.p[i]; cy += s.p[i + 1]; }
      var ray = new T.Raycaster();
      ray.setFromCamera(new T.Vector2((cx / n) * 2 - 1, -((cy / n) * 2 - 1)), cam);
      var hits = ray.intersectObjects(sc.children, true);
      for (var j = 0; j < hits.length; j++) {
        var o = hits[j].object, nm = o.name || (o.parent && o.parent.name) || '';
        if (/sky|dome|star|background|cloud|atmo|inkline/i.test(nm)) continue;   // the pointing is never AT the skybox
        return { name: (nm || 'the deep').slice(0, 48), point: [+hits[j].point.x.toFixed(1), +hits[j].point.y.toFixed(1), +hits[j].point.z.toFixed(1)] };
      }
    } catch (e) {}
    return null;
  }

  function finish() {
    if (!cur || cur.p.length < 4) { cur = null; return; }
    var s = cur; cur = null;
    s.anchor = anchorOf(s); if (s.anchor) _lastAnchor = s.anchor;
    if (worldMode && threeReady()) {
      var p3 = toWorldPoints(s.p);
      if (p3 && p3.length >= 6) {
        spawnWorldStroke(p3, s.color, s.w, s.ang);
        try { wireSend({ type: 'ink', mode: 'world', p3: p3.slice(0, 192), color: s.color, w: s.w }); } catch (e) {}
      }
      return;   // world ink lives in the scene, not on the glass
    }
    strokes.push(s);
    try {
      wireSend({
        type: 'ink', p: s.p.map(function (v) { return +v.toFixed(4); }),
        color: s.color, w: s.w, cam: camPose(), mode: 'note'
      });
    } catch (e) {}
  }

  function recv(d) {
    if (!d) return;
    if (d.mode === 'world' && Array.isArray(d.p3)) { if (threeReady()) spawnWorldStroke(d.p3, d.color, d.w); return; }
    if (!Array.isArray(d.p)) return;
    ensure();
    strokes.push({ p: d.p, color: d.color || BLUE, w: d.w || 3, t: Date.now(), mine: false, name: d.name || 'dreamer' });
  }

  function loop() {
    requestAnimationFrame(loop);
    try { updateReveal(); } catch (e) {}   // tau: strokes draw themselves (also driven in XR via xrTick)
    if (!ctx) return;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    var now = Date.now(), alive = [];
    var all = cur ? strokes.concat([cur]) : strokes;
    for (var i = 0; i < strokes.length; i++) if (now - strokes[i].t < TTL + FADE) alive.push(strokes[i]);
    strokes = alive;
    for (var j = 0; j < all.length; j++) {
      var s = all[j], age = now - s.t;
      var a = age < TTL ? 1 : Math.max(0, 1 - (age - TTL) / FADE);
      if (a <= 0) continue;
      ctx.globalAlpha = a * (s.mine ? 0.95 : 0.8);
      ctx.strokeStyle = s.color; ctx.lineWidth = s.w;
      ctx.shadowColor = s.color; ctx.shadowBlur = 8;
      ctx.beginPath();
      for (var k = 0; k < s.p.length; k += 2) {
        var px = s.p[k] * innerWidth, py = s.p[k + 1] * innerHeight;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  }

  function toggle(force) {
    ensure();
    on = (force === undefined) ? !on : !!force;
    canvas.style.pointerEvents = on ? 'auto' : 'none';
    canvas.style.cursor = on ? 'crosshair' : '';
    if (btn) { btn.style.color = on ? '#0a1020' : BLUE; btn.style.background = on ? BLUE : 'rgba(10,16,32,.82)'; }
    if (eyeBtn) eyeBtn.style.display = on ? 'flex' : 'none';
    if (worldBtn) worldBtn.style.display = (on && threeReady()) ? 'flex' : 'none';
    if (pinBtn) pinBtn.style.display = on ? 'flex' : 'none';
    if (replayBtn) replayBtn.style.display = on ? 'flex' : 'none';
    if (sealBtn) sealBtn.style.display = on ? 'flex' : 'none';
    return on;
  }

  function mountBtn() {
    if (btn) return;
    btn = document.createElement('div');
    btn.textContent = '✍'; btn.title = 'The Pointing Hand — draw on the world (ink evaporates; the room sees it)';
    btn.style.cssText = 'position:fixed;left:60px;bottom:14px;z-index:9600;width:38px;height:38px;border-radius:50%;' +
      'background:rgba(10,16,32,.82);border:1px solid rgba(111,216,255,.45);color:' + BLUE + ';font-size:18px;' +
      'display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;backdrop-filter:blur(6px);';
    btn.onclick = function () { toggle(); };
    document.body.appendChild(btn);
    eyeBtn = document.createElement('div');
    eyeBtn.textContent = '👁'; eyeBtn.title = 'The Perceiving Eye — the vision AI reads your pointing (pen-overlay P1)';
    eyeBtn.style.cssText = 'position:fixed;left:106px;bottom:14px;z-index:9600;width:38px;height:38px;border-radius:50%;' +
      'background:rgba(10,16,32,.82);border:1px solid rgba(111,216,255,.45);color:' + BLUE + ';font-size:16px;' +
      'display:none;align-items:center;justify-content:center;cursor:pointer;user-select:none;backdrop-filter:blur(6px);';
    eyeBtn.onclick = perceive;
    document.body.appendChild(eyeBtn);
    function smallBtn(left, glyph, title, fn) {
      var b = document.createElement('div');
      b.textContent = glyph; b.title = title;
      b.style.cssText = 'position:fixed;left:' + left + 'px;bottom:14px;z-index:9600;width:38px;height:38px;border-radius:50%;' +
        'background:rgba(10,16,32,.82);border:1px solid rgba(111,216,255,.45);color:' + BLUE + ';font-size:16px;' +
        'display:none;align-items:center;justify-content:center;cursor:pointer;user-select:none;backdrop-filter:blur(6px);';
      b.onclick = fn; document.body.appendChild(b); return b;
    }
    worldBtn = smallBtn(152, '🖌', 'World ink — strokes anchored IN the scene (3 min), shared with the room', function () {
      worldMode = !worldMode;
      worldBtn.style.background = worldMode ? BLUE : 'rgba(10,16,32,.82)';
      worldBtn.style.color = worldMode ? '#0a1020' : BLUE;
      toastMsg(worldMode ? '🖌 world ink — your strokes land IN the sky' : '✍ note ink — back on the glass');
    });
    pinBtn = smallBtn(198, '📌', 'Pin — the last perception becomes a permanent leaf on the trunk', pin);
    replayBtn = smallBtn(244, '▶', 'Replay — the world-ink draws itself again, in the order it was made (the Chronomancer’s pen)', replay);
    sealBtn = smallBtn(290, '🔮', 'Seal — freeze the painting into a signed DreamBall, launched at the gate (tau preserved)', seal);
    setTimeout(selfWire, 8000);   // pages without a crew wire get their own line (Forge = one script tag)
    // the Lens learns the new organ (the editor upgrades its ability to be upgraded)
    var tries = 0; (function reg() {
      if (window.FieldLens && window.FieldLens.register) {
        FieldLens.register({ id: 'ink', icon: '✍', name: 'Pointing Hand',
          stat: function () { return strokes.length + ' strokes live'; },
          verbs: [{ label: '✍', run: function () { toggle(); } }] });
      } else if (tries++ < 60) setTimeout(reg, 1000);
    })();
  }

  // ═══ KIMI'S LANE — the note cards (P1 UX). Please don't clobber this block (2× today!); it is
  //    marked so merges stay clean: Fable owns inkline core (slate/world-ink/XR/seal), Kimi owns the cards. ═══
  var draftCard = null, pinnedCol = null, pinned = [];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) { return c === '&' ? '&amp;' : (c === '<' ? '&lt;' : '&gt;'); }); }
  function cardBase(el, w) {
    el.style.cssText = 'background:rgba(8,12,24,.9);border:1px solid rgba(111,216,255,.35);border-radius:10px;' +
      'font:11px ui-monospace,monospace;color:#c9d6ee;backdrop-filter:blur(8px);padding:10px 12px;width:' + (w || 252) + 'px;' +
      'transition:opacity .15s ease-out,transform .15s ease-out;';
  }
  function cardRows(ann) {
    var q = ann.qualities || {};
    var rows = [['target', ann.target], ['region', ann.region], ['shape', q.shape], ['scale', q.scale], ['notes', q.notes || q.note]];
    var html = '';
    rows.forEach(function (r) { if (!r[1]) return;
      html += '<div style="display:flex;gap:8px;padding:3px 0;border-top:1px solid rgba(111,216,255,.08)">' +
        '<span style="flex:0 0 44px;color:#7286a8">' + r[0] + '</span>' +
        '<span style="flex:1;color:#eaf3ff">' + esc(r[1]).slice(0, 140) + '</span></div>'; });
    return html;
  }
  function showDraft(ann) {
    hideDraft(true);   // latest-wins: a fresh perception replaces the open draft
    draftCard = document.createElement('div');
    cardBase(draftCard);
    draftCard.style.cssText += 'position:fixed;left:60px;bottom:60px;z-index:9650;opacity:0;transform:translateY(6px)';
    draftCard.innerHTML = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">' +
      '<span style="letter-spacing:.18em;color:#66e0ff;font-size:10px">👁 PERCEIVED</span>' +
      '<span style="color:#7286a8;font-size:10px">' + esc(ann.intent || 'mark') + '</span>' +
      '<span style="flex:1"></span>' +
      '<span data-x style="cursor:pointer;color:#7286a8;padding:0 2px" title="discard (nothing is saved)">✗</span></div>'
      + cardRows(ann)
      + (_lastAnchor ? '<div style="display:flex;gap:8px;padding:3px 0;border-top:1px solid rgba(111,216,255,.08)"><span style="flex:0 0 44px;color:#7286a8">at</span><span style="flex:1;color:#9fe8ff">🎯 ' + esc(_lastAnchor.name) + '</span></div>' : '');
    var note = document.createElement('input');
    note.placeholder = '+ your word rides the leaf…'; note.maxLength = 180;
    note.style.cssText = 'width:100%;box-sizing:border-box;margin-top:6px;background:rgba(0,0,0,.4);border:1px solid rgba(111,216,255,.2);border-radius:5px;color:#c9d6ee;font:10px ui-monospace,monospace;padding:4px 7px';
    var pin = document.createElement('button');
    pin.textContent = '📌 pin this annotation';
    pin.style.cssText = 'margin-top:7px;width:100%;background:rgba(111,216,255,.14);border:1px solid rgba(111,216,255,.5);border-radius:6px;color:#9fe8ff;font:10px ui-monospace,monospace;padding:5px;cursor:pointer';
    draftCard.appendChild(note); draftCard.appendChild(pin);
    draftCard.querySelector('[data-x]').onclick = function () { hideDraft(); };
    pin.onclick = function () { pinDraft(ann, note.value.trim(), pin); };
    document.body.appendChild(draftCard);
    requestAnimationFrame(function () { if (draftCard) { draftCard.style.opacity = '1'; draftCard.style.transform = 'translateY(0)'; } });
  }
  function hideDraft(now) {
    if (!draftCard) return;
    var d = draftCard; draftCard = null;
    if (now) { try { d.remove(); } catch (e) {} return; }
    d.style.opacity = '0'; d.style.transform = 'translateY(6px)';
    setTimeout(function () { try { d.remove(); } catch (e) {} }, 180);
  }
  function pinDraft(ann, word, btn) {
    btn.disabled = true; btn.textContent = '📌 pinning…';   // ack inside 100ms — the feel law
    var leaf = { who: 'pointer',
      what: { kind: 'ink-annotation', target: String(ann.target || '').slice(0, 120),
        region: String(ann.region || '').slice(0, 120), intent: String(ann.intent || 'mark').slice(0, 24),
        note: (word || String((ann.qualities && (ann.qualities.notes || ann.qualities.note)) || '')).slice(0, 200),
        anchor: _lastAnchor ? { name: _lastAnchor.name, point: _lastAnchor.point } : null },
      where: { scape: 'dreamfield', ref: location.pathname } };
    function send(sig) {
      if (sig && sig.pub && sig.sig) leaf.sig = sig;
      fetch('/api/tree/leaf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(leaf) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (j && j.success) {
            btn.textContent = '📌 pinned ✓';
            addPinned(ann, word, j.leaf && j.leaf.witness);
            setTimeout(hideDraft, 500);
            toastMsg('🌿 a leaf on the trunk' + (j.leaf && j.leaf.witness === 'signed' ? ' · signed 🗝' : ''), 4000);
          } else { btn.disabled = false; btn.textContent = '📌 pin this annotation'; toastMsg('pin failed: ' + ((j && j.error) || '?')); }
        }).catch(function () { btn.disabled = false; btn.textContent = '📌 pin this annotation'; toastMsg('pin failed (network)'); });
    }
    try { if (window.Identikey && Identikey.sign) { Identikey.sign('tree-leaf').then(send).catch(function () { send(null); }); return; } } catch (e) {}
    send(null);
  }
  function addPinned(ann, word, witness) {
    pinned.push({ ann: ann, word: word, t: Date.now(), witness: witness });
    if (!pinnedCol) {
      pinnedCol = document.createElement('div');
      pinnedCol.style.cssText = 'position:fixed;right:14px;top:60px;z-index:9650;display:flex;flex-direction:column;gap:8px;max-height:70vh;overflow-y:auto';
      document.body.appendChild(pinnedCol);
    }
    var c = document.createElement('div');
    cardBase(c, 224);
    c.innerHTML = '<div style="display:flex;align-items:center;gap:6px;margin-bottom:2px">' +
      '<span style="color:#66e0ff;font-size:10px">📌' + (witness === 'signed' ? ' 🗝' : '') + ' annotation</span>' +
      '<span style="flex:1"></span><span data-x style="cursor:pointer;color:#7286a8" title="dismiss from view (the leaf stays on the trunk)">✗</span></div>'
      + cardRows(ann)
      + (word ? '<div style="margin-top:4px;color:#9fe8ff;font-style:italic">“' + esc(word) + '”</div>' : '');
    c.querySelector('[data-x]').onclick = function () { c.style.opacity = '0'; setTimeout(function () { try { c.remove(); } catch (e) {} }, 180); };
    pinnedCol.appendChild(c);
    registerNotesOrgan();
  }
  function registerNotesOrgan() {
    try {
      if (!window.FieldLens || !FieldLens.register) return;
      if (FieldLens.organs && FieldLens.organs().indexOf('notes') >= 0) return;
      FieldLens.register({ id: 'notes', icon: '📌', name: 'Annotations',
        stat: function () { return pinned.length + ' pinned'; },
        verbs: [{ label: '👁', run: function () { if (pinnedCol) pinnedCol.style.display = pinnedCol.style.display === 'none' ? 'flex' : 'none'; } }] });
    } catch (e) {}
  }
  // ═══ end of Kimi's lane (the note cards) ═══

  root.Inkline = { recv: recv, toggle: toggle, perceive: perceive, pin: pin, xrTick: xrTick, replay: replay, seal: seal,
    world: function (f) { worldMode = (f === undefined) ? !worldMode : !!f; return worldMode; },
    count: function () { return strokes.length; }, worldCount: function () { return worldStrokes.length; }, lastPerception: null,
    pinnedCount: function () { return pinned.length; }, draftOpen: function () { return !!draftCard; }, lastAnchor: function () { return _lastAnchor; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { ensure(); mountBtn(); });
  else { ensure(); mountBtn(); }
})(window);
