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
  var worldMode = false, worldBtn = null, pinBtn = null, worldStrokes = [];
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
  function spawnWorldStroke(p3, color, w) {
    try {
      var T = window.THREE, sc = scene;
      var pts = [];
      for (var i = 0; i < p3.length; i += 3) pts.push(new T.Vector3(p3[i], p3[i + 1], p3[i + 2]));
      if (pts.length < 2) return;
      var g = new T.BufferGeometry().setFromPoints(pts);
      var m = new T.LineBasicMaterial({ color: color || BLUE, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false });
      var line = new T.Line(g, m);
      sc.add(line);
      worldStrokes.push({ line: line, t: Date.now() });
      if (!spawnWorldStroke._sweep) spawnWorldStroke._sweep = setInterval(function () {
        var now = Date.now(), keep = [];
        for (var j = 0; j < worldStrokes.length; j++) {
          var ws2 = worldStrokes[j], age = now - ws2.t;
          if (age > WTTL + WFADE) { try { scene.remove(ws2.line); ws2.line.geometry.dispose(); } catch (e) {} }
          else { if (age > WTTL) ws2.line.material.opacity = 0.9 * (1 - (age - WTTL) / WFADE); keep.push(ws2); }
        }
        worldStrokes = keep;
      }, 1000);
    } catch (e) {}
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

  function pDown(e) {
    if (!on) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}   // synthetic/edge pointers must still draw
    cur = { p: [e.clientX / innerWidth, e.clientY / innerHeight], color: BLUE, w: Math.max(2, 4 * (e.pressure || 0.75)), t: Date.now(), mine: true, name: 'you' };
  }
  function pMove(e) {
    if (!cur) return;
    var x = e.clientX / innerWidth, y = e.clientY / innerHeight;
    var n = cur.p.length;
    if (n >= 4 && Math.abs(cur.p[n - 2] - x) < 0.002 && Math.abs(cur.p[n - 1] - y) < 0.002) return;
    cur.p.push(x, y);
    if (cur.p.length >= MAXPTS) { finish(); pDown(e); }   // long strokes continue as siblings
  }
  function pUp() { if (cur) finish(); }
  function finish() {
    if (!cur || cur.p.length < 4) { cur = null; return; }
    var s = cur; cur = null;
    if (worldMode && threeReady()) {
      var p3 = toWorldPoints(s.p);
      if (p3 && p3.length >= 6) {
        spawnWorldStroke(p3, s.color, s.w);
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

  // ── the note cards (P1 UX — Kimi's lane; field-ink checklist: quiet ground, ONE accent,
  //    hairline separation, same anatomy per card, <100ms ack, one ease family, no chrome cancer).
  //    Draft-first law: the eye's reading is a DRAFT — the hand reviews, edits a word, pins or discards.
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
      + cardRows(ann);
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
        note: (word || String((ann.qualities && (ann.qualities.notes || ann.qualities.note)) || '')).slice(0, 200) },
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

  root.Inkline = { recv: recv, toggle: toggle, perceive: perceive, pin: pin,
    world: function (f) { worldMode = (f === undefined) ? !worldMode : !!f; return worldMode; },
    count: function () { return strokes.length; }, worldCount: function () { return worldStrokes.length; }, lastPerception: null,
    pinnedCount: function () { return pinned.length; }, draftOpen: function () { return !!draftCard; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { ensure(); mountBtn(); });
  else { ensure(); mountBtn(); }
})(window);
