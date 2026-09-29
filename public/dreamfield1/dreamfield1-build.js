/* dreamfield1-build.js — Forge bridge: build without leaving the dreamfield.
 * Opens lightweight forge iframe, captures builds, places them in the sky.
 * Mobile/VR compatible — all actions via buttons, no keyboard required.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var _scene, _cam, _T, _forgeFrame = null, _buildPanel = null;
  var _copilotOpen = false, _previewMesh = null;

  /* ═══ UTILS ═══ */
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '\u003cb\u003e' + String(m).replace(/[\u003c\u003e\u0026]/g, function(c){return{'\u003c':'\u0026lt;','\u003e':'\u0026gt;','\u0026':'\u0026amp;'}[c]}) + '\u003c/b\u003e'; } catch(e){} }
  function esc(s) { return String(s == null ? '' : s).replace(/[\u003c\u003e"\u0026]/g, function(c){return{'\u003c':'\u0026lt;','\u003e':'\u0026gt;','"':'\u0026quot;','\u0026':'\u0026amp;'}[c];}); }

  /* ═══ BUILD PANEL (mobile/VR button interface) ═══ */
  function mountBuildPanel() {
    if (_buildPanel) return;
    var p = document.createElement('div');
    p.id = 'df1-build-panel'; p.className = 'hudl-panel';
    p.style.cssText = 'position:fixed;right:12px;top:110px;z-index:12;background:rgba(6,10,18,.88);border:1px solid #f5792a44;border-radius:12px;padding:10px 12px;font:11px system-ui;color:#bfe9f5;backdrop-filter:blur(8px);pointer-events:auto;min-width:140px;display:none';
    p.innerHTML = '<div style="font-size:9px;letter-spacing:.6px;color:#f5792a;text-transform:uppercase;margin-bottom:8px">⚒ forge</div>'
      + '<button id="btn-copilot" style="width:100%;margin:3px 0;padding:6px;background:rgba(245,121,42,.12);border:1px solid #f5792a55;border-radius:6px;color:#f5a050;font:11px system-ui;cursor:pointer;text-align:left">🧞 Copilot</button>'
      + '<button id="btn-primitive" style="width:100%;margin:3px 0;padding:6px;background:rgba(0,212,255,.12);border:1px solid #00d4ff55;border-radius:6px;color:#7fd7c0;font:11px system-ui;cursor:pointer;text-align:left">➕ Add Shape</button>'
      + '<button id="btn-save" style="width:100%;margin:3px 0;padding:6px;background:rgba(255,51,102,.12);border:1px solid #ff336655;border-radius:6px;color:#ff7799;font:11px system-ui;cursor:pointer;text-align:left">🔮 Save Ball</button>'
      + '<button id="btn-place" style="width:100%;margin:3px 0;padding:6px;background:rgba(0,255,136,.12);border:1px solid #00ff8855;border-radius:6px;color:#7fffd4;font:11px system-ui;cursor:pointer;text-align:left">🜨 Place Here</button>'
      + '<button id="btn-forge" style="width:100%;margin:3px 0;padding:6px;background:rgba(245,121,42,.12);border:1px solid #f5792a55;border-radius:6px;color:#f5a050;font:11px system-ui;cursor:pointer;text-align:left">⚒ Full Forge</button>'
      + '<div style="margin-top:8px;border-top:1px solid #23405588;padding-top:6px;font-size:9px;color:#5a8a9a">tap to build · no keyboard needed</div>';
    document.body.appendChild(p);
    _buildPanel = p;

    document.getElementById('btn-copilot').addEventListener('click', toggleCopilot);
    document.getElementById('btn-primitive').addEventListener('click', togglePrimitives);
    document.getElementById('btn-save').addEventListener('click', saveDreamBall);
    document.getElementById('btn-place').addEventListener('click', placeHere);
    document.getElementById('btn-forge').addEventListener('click', openFullForge);
  }

  /* ═══ BUILD BUTTON (main trigger) ═══ */
  function mountBuildButton() {
    var btn = document.createElement('div');
    btn.id = 'df1-build-btn';
    btn.style.cssText = 'position:fixed;right:12px;top:110px;z-index:12;cursor:pointer;background:rgba(245,121,42,.85);border:1px solid #f5792a;border-radius:10px;padding:7px 14px;font:12px system-ui;color:#fff;font-weight:600;letter-spacing:.04em;box-shadow:0 0 12px rgba(245,121,42,.4);pointer-events:auto';
    btn.textContent = '⚒ BUILD';
    btn.addEventListener('click', function () {
      if (!_buildPanel) mountBuildPanel();
      var showing = _buildPanel.style.display === 'block';
      _buildPanel.style.display = showing ? 'none' : 'block';
      btn.style.background = showing ? 'rgba(245,121,42,.85)' : 'rgba(245,121,42,1)';
    });
    document.body.appendChild(btn);
  }

  /* ═══ COPILOT MINI-PANEL ═══ */
  function toggleCopilot() {
    if (_copilotOpen) { closeCopilot(); return; }
    _copilotOpen = true;
    var c = document.createElement('div');
    c.id = 'df1-copilot'; c.className = 'hudl-panel';
    c.style.cssText = 'position:fixed;inset:20vh 15vw;z-index:45;background:rgba(5,7,14,.97);border:1px solid #f5792a55;border-radius:14px;padding:14px 16px;box-shadow:0 30px 80px rgba(0,0,0,.7);backdrop-filter:blur(10px)';
    c.innerHTML = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><span style="letter-spacing:.16em;color:#f5792a;font-size:10px">🧞 COPILOT — build by speaking</span><span style="flex:1"></span><span id="cp-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div>'
      + '<div id="cp-log" style="font:12px/1.5 system-ui;color:#bfe9f5;max-height:30vh;overflow:auto;margin-bottom:10px;min-height:80px"><div style="color:#7a9aaa;margin-bottom:6px">Describe what to build — "a ring of pillars", "make everything glow blue"…</div></div>'
      + '<div style="display:flex;gap:6px"><input id="cp-in" type="text" placeholder="say it…" style="flex:1;background:rgba(10,20,30,.8);border:1px solid #2b4050;border-radius:6px;padding:6px 10px;font:12px system-ui;color:#bfe9f5;outline:none" autocomplete="off"><button id="cp-send" style="background:#f5792a;border:none;border-radius:6px;color:#fff;padding:6px 14px;font:12px system-ui;cursor:pointer">▸</button></div>'
      + '<div style="margin-top:8px;font-size:10px;color:#5a8a9a">Examples: "golden sphere", "8 pillars in circle", "ship that glows"</div>';
    document.body.appendChild(c);
    c.querySelector('#cp-x').addEventListener('click', closeCopilot);

    function send() {
      var inp = document.getElementById('cp-in');
      var txt = inp.value.trim(); if (!txt) return;
      var log = document.getElementById('cp-log');
      var div = document.createElement('div');
      div.innerHTML = '<span style="color:#f5a050">You:</span> ' + esc(txt);
      log.appendChild(div);
      inp.value = '';
      log.scrollTop = log.scrollHeight;
      // call forge copilot API
      fetch('/api/copilot/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: txt, context: 'dreamfield1' })
      }).then(function (r) { return r.json(); }).then(function (j) {
        var reply = document.createElement('div');
        if (j && j.code) {
          reply.innerHTML = '<span style="color:#7fd7c0">🧞 built:</span> ' + esc(j.description || 'object created');
          log.appendChild(reply);
          try { eval(j.code); } catch(e) { console.warn('copilot code failed', e); }
        } else {
          reply.innerHTML = '<span style="color:#ff7799">🧞</span> ' + esc(j.error || 'thinking… try again');
          log.appendChild(reply);
        }
        log.scrollTop = log.scrollHeight;
      }).catch(function () {
        var reply = document.createElement('div');
        reply.innerHTML = '<span style="color:#ff7799">🧞 copilot offline — describe a primitive instead</span>';
        log.appendChild(reply); log.scrollTop = log.scrollHeight;
      });
    }
    document.getElementById('cp-send').addEventListener('click', send);
    document.getElementById('cp-in').addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });
  }

  function closeCopilot() {
    var c = document.getElementById('df1-copilot');
    if (c) { c.remove(); _copilotOpen = false; }
  }

  /* ═══ PRIMITIVE SPAWNER ═══ */
  function togglePrimitives() {
    if (document.getElementById('df1-primitives')) { document.getElementById('df1-primitives').remove(); return; }
    var p = document.createElement('div');
    p.id = 'df1-primitives'; p.className = 'hudl-panel';
    p.style.cssText = 'position:fixed;right:12px;top:260px;z-index:13;background:rgba(6,10,18,.92);border:1px solid #00d4ff55;border-radius:12px;padding:10px;backdrop-filter:blur(8px);pointer-events:auto';
    var shapes = [
      { icon: '⬜', label: 'Cube', fn: function () { spawnPrimitive('box'); } },
      { icon: '⚫', label: 'Sphere', fn: function () { spawnPrimitive('sphere'); } },
      { icon: '⬢', label: 'Cylinder', fn: function () { spawnPrimitive('cylinder'); } },
      { icon: '△', label: 'Cone', fn: function () { spawnPrimitive('cone'); } },
      { icon: '○', label: 'Torus', fn: function () { spawnPrimitive('torus'); } },
      { icon: '✦', label: 'Light', fn: function () { spawnPrimitive('light'); } }
    ];
    var html = '<div style="font-size:9px;letter-spacing:.6px;color:#00d4ff;text-transform:uppercase;margin-bottom:6px">➕ primitives</div>';
    html += '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px">';
    shapes.forEach(function (s) {
      html += '<button style="padding:6px 2px;background:rgba(0,212,255,.1);border:1px solid #00d4ff33;border-radius:6px;color:#7fd7c0;font:10px system-ui;cursor:pointer"'
        + ' onmouseover="this.style.background=\'rgba(0,212,255,.2)\'" onmouseout="this.style.background=\'rgba(0,212,255,.1)\'"'
        + '>' + s.icon + '<br/>' + s.label + '</button>';
    });
    html += '</div>';
    html += '<div style="margin-top:6px;font-size:9px;color:#5a8a9a">color: <select id="prim-color" style="background:rgba(10,20,30,.8);border:1px solid #2b4050;border-radius:4px;color:#bfe9f5;font:10px system-ui"><option>#00d4ff</option><option>#f5792a</option><option>#ff3366</option><option>#ffd700</option><option>#ffffff</option></select></div>';
    p.innerHTML = html;
    document.body.appendChild(p);
    // wire buttons
    var btns = p.querySelectorAll('button');
    btns.forEach(function (b, i) { if (shapes[i]) b.addEventListener('click', shapes[i].fn); });
  }

  function spawnPrimitive(type) {
    if (!_scene || !_cam || !_T) return;
    var color = 0x00d4ff;
    try { var sel = document.getElementById('prim-color'); if (sel) color = parseInt(sel.value.replace('#', ''), 16); } catch(e){}
    var mesh, pos = new _T.Vector3();
    _cam.getWorldPosition(pos);
    var fwd = new _T.Vector3(); _cam.getWorldDirection(fwd);
    pos.add(fwd.multiplyScalar(3));

    switch (type) {
      case 'box':
        mesh = new _T.Mesh(new _T.BoxGeometry(.5, .5, .5), new _T.MeshStandardMaterial({ color: color, metalness: .5, roughness: .3 }));
        break;
      case 'sphere':
        mesh = new _T.Mesh(new _T.SphereGeometry(.3, 16, 16), new _T.MeshStandardMaterial({ color: color, metalness: .5, roughness: .3 }));
        break;
      case 'cylinder':
        mesh = new _T.Mesh(new _T.CylinderGeometry(.2, .2, .6, 12), new _T.MeshStandardMaterial({ color: color, metalness: .5, roughness: .3 }));
        break;
      case 'cone':
        mesh = new _T.Mesh(new _T.ConeGeometry(.25, .5, 12), new _T.MeshStandardMaterial({ color: color, metalness: .5, roughness: .3 }));
        break;
      case 'torus':
        mesh = new _T.Mesh(new _T.TorusGeometry(.25, .08, 8, 16), new _T.MeshStandardMaterial({ color: color, metalness: .5, roughness: .3 }));
        break;
      case 'light':
        var light = new _T.PointLight(color, 1, 10);
        light.position.copy(pos);
        _scene.add(light);
        toast('💡 light placed');
        return;
    }
    if (mesh) {
      mesh.position.copy(pos);
      mesh.castShadow = true;
      _scene.add(mesh);
      toast('➕ ' + type + ' placed');
      pulsePreview(mesh);
    }
  }

  function pulsePreview(mesh) {
    if (!mesh) return;
    var start = Date.now();
    var origEmissive = mesh.material.emissive ? mesh.material.emissive.clone() : new _T.Color(0,0,0);
    function pulse() {
      var t = (Date.now() - start) / 1000;
      if (t > 1.5) { mesh.material.emissive.copy(origEmissive); return; }
      var intensity = Math.sin(t * Math.PI * 2) * .3 + .1;
      mesh.material.emissive = new _T.Color(0x00d4ff); mesh.material.emissiveIntensity = intensity;
      requestAnimationFrame(pulse);
    }
    pulse();
  }

  /* ═══ SAVE DREAMBALL ═══ */
  function saveDreamBall() {
    toast('🔮 sealing dreamball…');
    // snapshot current scene objects
    var objects = [];
    _scene.traverse(function (o) {
      if (o.isMesh && o.userData && o.userData.editable !== false) {
        objects.push({ type: o.geometry.type, position: { x: o.position.x, y: o.position.y, z: o.position.z }, color: o.material.color ? o.material.color.getHex() : 0xffffff });
      }
    });
    fetch('/api/forge/dreamball', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'relic', name: 'dreamfield1-build', composition: { objects: objects }, context: { location: 'dreamfield1', timestamp: Date.now() } })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.success) toast('🔮 sealed: ' + j.fingerprint.slice(0, 10) + '…');
      else toast('🔮 seal failed');
    }).catch(function () { toast('🔮 forge offline'); });
  }

  /* ═══ PLACE IN DREAMFIELD ═══ */
  function placeHere() {
    if (!_cam) return;
    var pos = new _T.Vector3(); _cam.getWorldPosition(pos);
    var name = prompt('🜨 name this place:', 'my-build');
    if (!name) return;
    var id = 'scape-' + name.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 40);
    var body = {
      id: id,
      what: { kind: 'scape', ref: '/dreamfield1/?build=' + Date.now() },
      note: 'built in dreamfield1: ' + name.trim(),
      address: { dfa: 1, anchor: 'scape:world-tree', pose: { position: { x: +pos.x.toFixed(1), y: +pos.y.toFixed(1), z: +pos.z.toFixed(1) } } }
    };
    fetch('/api/dreamfield/place', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.success) toast('🜨 "' + id + '" placed in Dreamfield');
      else toast('🜨 place failed: ' + (j.error || '?'));
    }).catch(function () { toast('🜨 field offline'); });
  }

  /* ═══ FULL FORGE OVERLAY ═══ */
  function openFullForge() {
    if (_forgeFrame) { _forgeFrame.remove(); _forgeFrame = null; return; }
    var w = document.createElement('div');
    w.id = 'df1-forge-overlay'; w.className = 'hudl-panel';
    w.style.cssText = 'position:fixed;inset:3vh 3vw;z-index:45;background:rgba(5,7,14,.97);border:1px solid #f5792a55;border-radius:14px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.7)';
    w.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:rgba(10,16,32,.9);border-bottom:1px solid #f5792a33;font:10px ui-monospace,monospace;color:#f5792a;letter-spacing:.14em">⚒ THE FORGE — building in the dreamfield<span style="flex:1"></span><span id="fo-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div>'
      + '<iframe src="/forge/?embed=1" style="width:100%;height:calc(100% - 30px);border:none"></iframe>';
    w.querySelector('#fo-x').addEventListener('click', function () { w.remove(); _forgeFrame = null; });
    document.body.appendChild(w);
    _forgeFrame = w;
    // listen for forge postMessages
    addEventListener('message', function (e) {
      if (e.origin !== location.origin) return;
      var d = e.data || {};
      if (d.type === 'forge-placed') {
        toast('🜨 forge build placed: ' + (d.name || '?'));
        w.remove(); _forgeFrame = null;
      }
    });
  }

  /* ═══ INIT ═══ */
  function mount(opts) {
    opts = opts || {};
    _scene = opts.scene; _cam = opts.camera; _T = opts.THREE;
    if (!_scene || !_cam || !_T) return null;
    mountBuildButton();
    return { openForge: openFullForge, toggleCopilot: toggleCopilot, spawnPrimitive: spawnPrimitive };
  }

  root.Dreamfield1Build = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
