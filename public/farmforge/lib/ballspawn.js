'use strict';
/* ballspawn.js — 🔮 DB3 (rnd/DREAMBALL-FORGE-BRIDGE.md): open DREAMBALLS inside the walkable
 * scapes. Two halves in one small lib:
 *   1. BUILDER — renders `forgeobj` objects arriving on the room wire (room-object-sync add/
 *      update/remove + the kinded late-join replay), so scapes can SEE forge compositions.
 *   2. SPAWNER — 📦 UI listing YOUR dreamball catalogue (IdentiKey, lazy-loaded); spawning
 *      broadcasts each object through the normal op path, anchored near you — every player in the
 *      room watches it appear, and it persists.
 * r128-compatible (THREE passed in; only stable APIs). Declarative — no code in a ball.
 * 🧬 STONE 3/4: when composer.js (window.Composer, the ONE grammar) is loaded, BUILDER and
 * SPAWNER delegate to it — media/materials/maps/flat/wire light up. Without it: prims, as ever.
 *
 *   var bs = Ballspawn.mount(THREE, { scene, scape:()=>SCAPE, send, toast, anchor:()=>Vector3 });
 *   bs.onObject(n)   // route kind==='forgeobj' messages here (n = Net.parse'd object msg)
 *   bs.toggleUI()    // the 📦 catalogue panel
 */
(function (root) {
  // pure: advance one object's blueprint by time t (seconds). Exported + node-testable.
  // spin: yaw rotation · bob: sine hover around baseY · pulse: emissiveIntensity breathing.
  function animApply(o, t) {
    var a = o.userData && o.userData.anim; if (!a) return false;
    var s = a.s || 1;
    if (a.k === 'spin') { o.rotation.y = t * s; return true; }
    if (a.k === 'bob') { o.position.y = (o.userData.baseY || 0) + Math.sin(t * 1.7 * s) * 0.25; return true; }
    if (a.k === 'pulse') {
      var v = 1.2 + Math.sin(t * 2.2 * s) * 1.0;
      if (o.traverse) o.traverse(function (c) { if (c.isMesh && c.material && 'emissiveIntensity' in c.material) c.material.emissiveIntensity = Math.max(0.1, v); });
      return true;
    }
    return false;
  }

  // pure: the TOUCH layer — a one-shot reaction envelope (userData._tx 1..0). Set _tx=1 on click;
  // it decays; the fx reads it. fx: 'pop' = scale punch, 'spin' = yaw burst, 'flash' = emissive flash.
  function touchApply(o, dt) {
    var t = o.userData && o.userData._tx; if (!t || t <= 0) return false;
    var e = Math.max(0, t - dt * 1.6); o.userData._tx = e;
    var fx = (o.userData.tx && o.userData.tx.fx) || 'pop', b = o.userData._txBaseS || 1;
    if (fx === 'pop') { var k = b * (1 + e * 0.5); o.scale.set(k, k, k); }
    else if (fx === 'spin') { o.rotation.y += e * dt * 12; }
    else if (fx === 'flash' && o.traverse) o.traverse(function (c) { if (c.isMesh && c.material && 'emissiveIntensity' in c.material) c.material.emissiveIntensity = (o.userData._txBaseE != null ? o.userData._txBaseE : 0.6) + e * 4; });
    if (e <= 0 && fx === 'pop') o.scale.set(b, b, b);
    return e > 0;
  }

  // pure: the TIME layer v2 — a recorded clip {fps, frames:[[x,y,z,ry],...]} loops forever,
  // lerped between keyframes. Recorded by dragging in the forge; replayed identically everywhere.
  function clipApply(o, t) {
    var c = o.userData && o.userData.clip; if (!c || !c.frames || c.frames.length < 2) return false;
    var fps = c.fps || 10, n = c.frames.length;
    var ft = (t * fps) % n, i = Math.floor(ft), f = ft - i;
    var a = c.frames[i], b = c.frames[(i + 1) % n];
    o.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
    if (a.length > 3) o.rotation.y = a[3] + (b[3] - a[3]) * f;
    return true;
  }

  // pure: the INTERACT layer — proximity blueprint {k:'near', fx:'glow'|'bounce'|'chime', r}.
  // An envelope (userData._ix 0..1) ramps up while a player is within r and decays when they
  // leave; the fx reads the envelope. Returns 'rise' on the engaged edge (for one-shot fx like
  // chime), true while active, false when idle. Declarative — no code in a ball.
  function interactApply(o, px, py, pz, dt) {
    var ix = o.userData && o.userData.ix; if (!ix || ix.k !== 'near') return false;
    var r = +ix.r || 3;
    var dx = (o.position.x - px), dy = (o.position.y - py), dz = (o.position.z - pz);
    var near = (dx * dx + dy * dy + dz * dz) <= r * r;
    var e0 = o.userData._ix || 0;
    var e = near ? Math.min(1, e0 + dt * 3) : Math.max(0, e0 - dt * 1.5);
    o.userData._ix = e;
    if (e <= 0 && e0 <= 0) return false;
    if (ix.fx === 'glow' && o.traverse) o.traverse(function (c) { if (c.isMesh && c.material && 'emissiveIntensity' in c.material) c.material.emissiveIntensity = (o.userData._ixBase != null ? o.userData._ixBase : (o.userData._ixBase = c.material.emissiveIntensity || 0.6)) + e * 3; });
    else if (ix.fx === 'bounce') o.position.y = (o.userData.baseY || 0) + e * 0.45;
    return (e0 < 0.5 && e >= 0.5) ? 'rise' : true;
  }

  // pure: a dreamball -> the list of wire objectDatas to broadcast (node-testable)
  function serializeSpawn(ball, scape, anchor) {
    var out = [];
    if (!ball || !ball.layers || !ball.layers.scene) return out;
    var objs = ball.layers.scene.objects || [];
    var ax = (anchor && anchor.x) || 0, ay = (anchor && anchor.y) || 0, az = (anchor && anchor.z) || 0;
    for (var i = 0; i < objs.length && i < 400; i++) {
      var a = objs[i]; if (!a || !a.prim) continue;
      out.push({ id: 'db' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 5), scape: scape, kind: 'forgeobj',
        prim: a.prim, name: a.name || a.prim,
        p: [ax + (a.p ? +a.p[0] || 0 : 0), Math.max(0, (a.p ? +a.p[1] || 0 : 0.6)), az + (a.p ? +a.p[2] || 0 : 0)],
        r: a.r || null, s: a.s || null, color: a.color || null, rough: a.rough != null ? a.rough : null,
        metal: a.metal != null ? a.metal : null, opac: a.opac != null ? a.opac : null,
        emis: a.emis || null, emisI: a.emisI != null ? a.emisI : null, anim: (a.anim && a.anim.k) ? { k: a.anim.k, s: +a.anim.s || 1 } : null, ix: (a.ix && a.ix.k) ? { k: a.ix.k, fx: a.ix.fx || 'glow', r: +a.ix.r || 3 } : null,
        clip: (a.clip && a.clip.frames && a.clip.frames.length > 1) ? { fps: +a.clip.fps || 10, frames: a.clip.frames.slice(0, 150).map(function (fr) { return [ax + fr[0], Math.max(0, fr[1]), az + fr[2]].concat(fr.length > 3 ? [fr[3]] : []); }) } : null, tx: (a.tx && a.tx.fx) ? { fx: a.tx.fx } : null });
    }
    return out;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    if (typeof document === 'undefined' || !THREE || !opts.scene) return null;
    var scene = opts.scene, toast = opts.toast || function () {};
    var send = opts.send || function () {};
    var scapeOf = typeof opts.scape === 'function' ? opts.scape : function () { return opts.scape || 'scape'; };
    var anchorOf = opts.anchor || function () { return { x: 0, y: 0, z: 0 }; };
    var group = new THREE.Group(); group.name = 'dreamballs'; scene.add(group);
    var byId = {};

    function makePrim(prim) {
      var mat = new THREE.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 0.6, metalness: 0.05 });
      switch (prim) {
        case 'sphere': return new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 18), mat);
        case 'cylinder': return new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 24), mat);
        case 'cone': return new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.2, 24), mat);
        case 'plane': { var m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshStandardMaterial({ color: 0xcfcfcf, side: THREE.DoubleSide, roughness: 0.7 })); m.rotation.x = -Math.PI / 2; return m; }
        case 'torus': return new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.22, 16, 32), mat);
        case 'light': { var l = new THREE.PointLight(0xffe9c7, 6, 25); l.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe9c7 }))); return l; }
        default: return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
      }
    }
    function applyOd(o, od) {
      if (od.p) o.position.set(+od.p[0] || 0, +od.p[1] || 0, +od.p[2] || 0);
      // DB4/DB5: the living layer — a declarative motion/pulse blueprint (no code)
      o.userData.anim = (od.anim && od.anim.k) ? { k: String(od.anim.k), s: +od.anim.s || 1 } : null;
      o.userData.ix = (od.ix && od.ix.k) ? { k: String(od.ix.k), fx: String(od.ix.fx || 'glow'), r: +od.ix.r || 3 } : null;
      o.userData.clip = (od.clip && od.clip.frames && od.clip.frames.length > 1) ? { fps: +od.clip.fps || 10, frames: od.clip.frames.slice(0, 150) } : null;
      o.userData.tx = (od.tx && od.tx.fx) ? { fx: String(od.tx.fx) } : null;
      o.userData._txBaseS = o.scale.x || 1;
      o.userData.baseY = o.position.y;
      if (od.r) o.rotation.set(+od.r[0] || 0, +od.r[1] || 0, +od.r[2] || 0);
      if (od.s) o.scale.set(+od.s[0] || 1, +od.s[1] || 1, +od.s[2] || 1);
      o.traverse(function (c) {
        if (!c.isMesh || !c.material) return;
        var m = c.material;
        if (od.color && m.color) m.color.set(od.color);
        if (od.rough != null && 'roughness' in m) m.roughness = od.rough;
        if (od.metal != null && 'metalness' in m) m.metalness = od.metal;
        if (od.opac != null) { m.opacity = od.opac; m.transparent = od.opac < 1; }
        if (od.emis && m.emissive) m.emissive.set(od.emis);
        if (od.emisI != null && 'emissiveIntensity' in m) m.emissiveIntensity = od.emisI;
      });
    }
    function add(od) {
      if (!od || !od.id || byId[od.id]) return;
      if (root.Composer) {   // 🧬 the ONE grammar builds it (async for media; placeholder guards the id)
        byId[od.id] = true;
        root.Composer.build(THREE, od, { toast: toast, attachAudio: opts.attachAudio || null }, function (o) {
          if (byId[od.id] === undefined) return;   // removed while loading
          o.name = od.name || od.prim || 'obj'; group.add(o); byId[od.id] = o;
        });
        return;
      }
      var o = makePrim(od.prim); o.name = od.name || od.prim || 'obj';
      applyOd(o, od); group.add(o); byId[od.id] = o;
    }
    function onObject(n) {
      var od = n && n.objectData; if (!od || od.kind !== 'forgeobj') return;
      if (n.action === 'add') add(od);
      else if (n.action === 'update') { var o = byId[od.id]; if (o && o !== true) { if (od.touch) fireTouch(o); else applyOd(o, od); } }
      else if (n.action === 'remove') { var o2 = byId[od.id]; if (o2 && o2 !== true) group.remove(o2); delete byId[od.id]; }
    }
    function spawn(ball) {
      var ods = (root.Composer && root.Composer.serializeSpawn ? root.Composer.serializeSpawn : serializeSpawn)(ball, scapeOf(), anchorOf());
      if (!ods.length) { toast('empty ball'); return 0; }
      for (var i = 0; i < ods.length; i++) { add(ods[i]); send({ type: 'room-object-sync', action: 'add', objectData: ods[i] }); }
      toast('🔮 "' + ((ball && ball.name) || 'ball') + '" opened here — ' + ods.length + ' objects, everyone sees it');
      return ods.length;
    }

    // ── 📦 catalogue UI (lazy — identikey loads on first open) ──
    var panel = null;
    function need(src, glob) { return new Promise(function (res) { if (root[glob]) return res(); var t = document.createElement('script'); t.src = src; t.onload = res; t.onerror = res; document.head.appendChild(t); }); }
    function ui() {
      if (panel) return panel;
      panel = document.createElement('div');
      panel.className = 'scape-ui';
      panel.style.cssText = 'position:fixed;right:14px;top:64px;width:250px;max-height:50vh;z-index:22;display:none;flex-direction:column;background:rgba(10,14,22,.95);border:1px solid #bc8cff;border-radius:12px;overflow:hidden;font:12px system-ui;color:#d9c2ff;box-shadow:0 14px 40px rgba(0,0,0,.5)';
      panel.innerHTML = '<div style="padding:8px 12px;font-weight:800;border-bottom:1px solid #2a2438;display:flex;justify-content:space-between"><span>📦 Dreamballs</span><span style="cursor:pointer;color:#8b949e" data-x>✕</span></div><div data-rows style="overflow:auto;padding:8px;display:flex;flex-direction:column;gap:6px"><i style="color:#6e7681">…</i></div>';
      panel.querySelector('[data-x]').addEventListener('click', function () { panel.style.display = 'none'; });
      document.body.appendChild(panel);
      return panel;
    }
    function loadList() {
      var rows = ui().querySelector('[data-rows]');
      rows.innerHTML = '<i style="color:#6e7681">opening the catalogue…</i>';
      need('/farmforge/lib/identikey.js?v=2', 'Identikey').then(function () {
        if (!root.Identikey) { rows.innerHTML = '<i>identity unavailable</i>'; return; }
        root.Identikey.mine().then(function (me) {
          if (!me) { rows.innerHTML = '<i>no key</i>'; return; }
          fetch('/api/inventory/' + encodeURIComponent(me.name)).then(function (r) { return r.json(); }).then(function (j) {
            var balls = (j && j.balls) || [];
            if (!balls.length) { rows.innerHTML = '<i style="color:#6e7681">empty — build in /forge/ and 🔮 Save Ball</i>'; return; }
            rows.innerHTML = '';
            balls.forEach(function (b) {
              var row = document.createElement('div');
              row.style.cssText = 'display:flex;align-items:center;gap:7px;background:#161326;border:1px solid #2a2438;border-radius:8px;padding:6px 8px';
              row.innerHTML = '<span>🔮</span><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + String(b.name).replace(/[<>&]/g, '') + '</span><span style="color:#6e7681;font-size:10px">' + b.objects + '</span>';
              var btn = document.createElement('button');
              btn.textContent = 'spawn'; btn.style.cssText = 'background:#bc8cff22;border:1px solid #bc8cff55;color:#d9c2ff;border-radius:6px;padding:3px 8px;cursor:pointer;font-size:10px';
              btn.addEventListener('click', function () { spawn(b.ball); });
              row.appendChild(btn); rows.appendChild(row);
            });
          }).catch(function () { rows.innerHTML = '<i>catalogue unreachable</i>'; });
        });
      });
    }
    function toggleUI() { var el = ui(); var show = el.style.display === 'none' || !el.style.display; el.style.display = show ? 'flex' : 'none'; if (show) loadList(); }

    // self-contained ticker so every scape gets living balls without touching its render loop
    var playerOf = opts.player || null;   // ()=>{x,y,z} — enables the interact layer
    // TOUCH: if the scape gives us a camera + dom, click a dreamball object -> its fx fires for all.
    var cameraOf = opts.camera || null, dom = opts.dom || (typeof document !== 'undefined' ? document.getElementById('c') : null);
    if (cameraOf && dom && typeof THREE.Raycaster === 'function') {
      var _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
      dom.addEventListener('pointerdown', function (ev) {
        var cam = cameraOf(); if (!cam) return;
        var r = dom.getBoundingClientRect();
        _ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
        _ray.setFromCamera(_ndc, cam);
        var hit = _ray.intersectObjects(group.children, true)[0]; if (!hit) return;
        var o = hit.object; while (o.parent && o.parent !== group) o = o.parent;
        if (!o.userData.tx) return;                 // only touchable objects react
        fireTouch(o); send({ type: 'room-object-sync', action: 'update', objectData: { id: idOf(o), scape: scapeOf(), kind: 'forgeobj', touch: 1 } });
      });
    }
    function idOf(o) { for (var id in byId) if (byId[id] === o) return id; return null; }
    function fireTouch(o) { o.userData._tx = 1; if (o.userData.tx && o.userData.tx.fx === 'flash') { o.traverse(function (c) { if (c.isMesh && c.material && o.userData._txBaseE == null) o.userData._txBaseE = c.material.emissiveIntensity || 0.6; }); } }
    function chime() {
      try {
        var ctx = (root.Audiobus && root.Audiobus.ctx()) || null; if (!ctx) return;
        var osc = ctx.createOscillator(), g = ctx.createGain();
        osc.frequency.value = 660 + Math.random() * 220; g.gain.value = 0.0001;
        osc.connect(g); g.connect((root.Audiobus && root.Audiobus.bus('sfx')) || ctx.destination);
        var now = ctx.currentTime; g.gain.exponentialRampToValueAtTime(0.12, now + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
        osc.start(now); osc.stop(now + 0.75);
      } catch (e) {}
    }
    var _t0 = (typeof performance !== 'undefined' ? performance.now() : 0), _tp = _t0;
    (function tick() {
      if (typeof requestAnimationFrame !== 'function') return;
      requestAnimationFrame(tick);
      var now = (typeof performance !== 'undefined' ? performance.now() : 0);
      var t = (now - _t0) / 1000, dt = Math.min(0.1, (now - _tp) / 1000); _tp = now;
      var pp = null; try { pp = playerOf ? playerOf() : null; } catch (e) {}
      for (var id in byId) {
        var o = byId[id];
        if (!o || o === true) continue;   // still loading (composer async build)
        if (!clipApply(o, t)) animApply(o, t); else if (o.userData.anim && o.userData.anim.k === 'pulse') animApply(o, t);
        touchApply(o, dt);
        if (pp) { if (interactApply(o, pp.x, pp.y, pp.z, dt) === 'rise' && o.userData.ix && o.userData.ix.fx === 'chime') chime(); }
      }
    })();

    // despawn: remove one spawned object everywhere (broadcast + local) — cleanup/agents
    function despawn(id){ var o=byId[id]; if(o&&o!==true)group.remove(o); delete byId[id]; send({ type:'room-object-sync', action:'remove', objectData:{ id:id, scape:scapeOf(), kind:'forgeobj' } }); }
    return { onObject: onObject, spawn: spawn, toggleUI: toggleUI, group: group, count: function () { return Object.keys(byId).length; }, ids: function(){ return Object.keys(byId); }, despawn: despawn };
  }

  var API = { mount: mount, serializeSpawn: serializeSpawn, animApply: animApply, interactApply: interactApply, clipApply: clipApply, touchApply: touchApply };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Ballspawn = API;

  // self-test: node ballspawn.js
  if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var ball = { name: 't', layers: { scene: { objects: [ { prim: 'torus', p: [1, 2, 3], color: '#ff0000', emis: '#00ffcc', emisI: 3 }, { prim: 'light', p: [0, 3, 0] } ] } } };
    var ods = serializeSpawn(ball, 'world-x', { x: 10, y: 0, z: -5 });
    assert.strictEqual(ods.length, 2, 'two objects');
    assert.strictEqual(ods[0].kind, 'forgeobj', 'wire kind');
    assert.strictEqual(ods[0].scape, 'world-x', 'scape tag');
    assert.deepStrictEqual(ods[0].p, [11, 2, -2], 'anchored position');
    assert.strictEqual(ods[0].emisI, 3, 'material rides');
    assert.ok(ods[0].id !== ods[1].id, 'fresh unique ids');
    assert.strictEqual(serializeSpawn(null, 's', null).length, 0, 'null ball safe');
    var spin = { userData: { anim: { k: 'spin', s: 2 } }, rotation: { y: 0 }, position: { y: 0 } };
    animApply(spin, 1.5); assert.strictEqual(spin.rotation.y, 3, 'spin advances yaw');
    var bob = { userData: { anim: { k: 'bob', s: 1 }, baseY: 2 }, rotation: {}, position: { y: 2 } };
    animApply(bob, 0.5); assert.ok(Math.abs(bob.position.y - 2) > 0.05, 'bob hovers off baseY');
    assert.strictEqual(animApply({ userData: {} }, 1), false, 'no anim = no-op');
    var ixo = { userData: { ix: { k: 'near', fx: 'bounce', r: 3 }, baseY: 1 }, position: { x: 0, y: 1, z: 0 } };
    var first = interactApply(ixo, 1, 1, 0, 0.2);            // player 1m away, inside r=3
    assert.strictEqual(first, 'rise', 'engaged edge fires rise');
    assert.ok(ixo.position.y > 1.2, 'bounce lifts while engaged');
    for (var q = 0; q < 20; q++) interactApply(ixo, 99, 1, 99, 0.2);  // player far — decay
    assert.ok(Math.abs(ixo.position.y - 1) < 0.02, 'decays back to rest');
    assert.strictEqual(interactApply({ userData: {}, position: { x: 0, y: 0, z: 0 } }, 0, 0, 0, 0.1), false, 'no ix = no-op');
    var co = { userData: { clip: { fps: 10, frames: [[0,0,0,0],[10,0,0,1]] } }, position: { set: function(x,y,z){ this.x=x; this.y=y; this.z=z; } }, rotation: {} };
    clipApply(co, 0.05);   // ft=0.5 -> halfway between frames
    assert.ok(Math.abs(co.position.x - 5) < 0.01, 'clip lerps position');
    assert.ok(Math.abs(co.rotation.y - 0.5) < 0.01, 'clip lerps yaw');
    assert.strictEqual(clipApply({ userData: {}, position: {}, rotation: {} }, 1), false, 'no clip = no-op');
    var to = { userData: { _tx: 1, tx: { fx: 'pop' }, _txBaseS: 1 }, scale: { set: function(x){ this.x=x; } } };
    var a1 = touchApply(to, 0.1); assert.ok(a1 && to.userData._tx < 1, 'touch envelope decays');
    for (var w = 0; w < 20; w++) touchApply(to, 0.1); assert.strictEqual(touchApply(to, 0.1), false, 'touch settles to idle');
    assert.strictEqual(touchApply({ userData: {} }, 0.1), false, 'no _tx = no-op');
    console.log('ballspawn self-test: 7/7 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
