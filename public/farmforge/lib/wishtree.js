/* wishtree.js — WT1 of plan 32: Alethia's living Wishing Tree, in-scene.
 * GETs /api/wishlist and grows each wish as a glowing LEAF-node on a tree — colour by BOOP realm,
 * size by heat/priority, dim when granted. Point a leaf to READ it (title+text); point it again to
 * ANSWER it → the leaf blooms green, onAnswer(wish) fires (the scape rewards a Dream Seed + pairs),
 * and Alethia narrates. The tree is the wish UI, everywhere — one graph of the tribe's wishes.
 *
 *   var wt = Wishtree.mount(THREE, { scene, position, camera(), toast, onAnswer, narrate });
 *   wt.refresh() (GET wishlist) · wt.tapRay(rc) · wt.tapNDC(x,y,cam) · wt.update(dt) · wt.group
 *
 * Pure helpers realmColor / leafScale / canopyPos are node-testable: `node wishtree.js`.
 */
(function (root) {
  'use strict';

  // BOOP's 7 realms → leaf colours (+ default)
  var REALM = { cartograph: 0x6fd8ff, wayfare: 0xffd86a, fellowship: 0x9effa0, forge: 0xff9a6a,
    dreamfield: 0xc08bff, sifu: 0x9b6fff, foundation: 0x8fa0b5 };
  function realmColor(r) { return REALM[String(r || '').toLowerCase()] || 0xeaf3ff; }
  function clamp(v, lo, hi) { v = +v; if (!(v === v)) v = 0; return v < lo ? lo : v > hi ? hi : v; }
  // leaf size from heat (0..100) + priority (0 high .. 4 low)
  function leafScale(heat, priority) { return +(0.13 + clamp(heat, 0, 100) * 0.0016 + (5 - clamp(priority, 0, 5)) * 0.014).toFixed(3); }
  // i-th leaf position on the canopy (golden-angle spiral over an upper dome)
  function canopyPos(i, total, radius, baseY) {
    radius = radius || 1.6; baseY = (baseY == null) ? 1.7 : baseY;
    total = Math.max(1, total || 1);
    var ga = 2.399963, a = i * ga, y = baseY + (i / total) * 1.4;
    var rr = radius * Math.sqrt((i + 0.5) / total);
    return [ +(Math.cos(a) * rr).toFixed(3), +y.toFixed(3), +(Math.sin(a) * rr).toFixed(3) ];
  }

  function mount(THREE, opts) {
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene;
    var camGet = opts.camera || function () { return null; };
    var toast = opts.toast || function (m) { try { console.log('[wishtree]', m); } catch (e) {} };
    var onAnswer = opts.onAnswer || function () {};   // (wish) -> scape rewards (seed) + pairs
    var narrate = opts.narrate || function () {};     // (kind, wish) -> Alethia speaks (guides)
    var apiUrl = opts.apiUrl || '/api/wishlist';
    var MAX = opts.max || 40;
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var group = new THREE.Group(); group.name = 'wishtree';
    var pos = opts.position || [0, 0, -5]; group.position.set(pos[0], pos[1], pos[2]); scene.add(group);
    var leaves = {}, lastRead = null, _ray = new THREE.Raycaster(), t = 0;

    // trunk + a few branches + a faint canopy glow
    (function trunk() {
      var mat = new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.9, metalness: 0.0 });
      var tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.7, 10), mat); tr.position.y = 0.85; group.add(tr);
      for (var b = 0; b < 4; b++) { var a = b * Math.PI / 2; var br = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 1.0, 6), mat); br.position.set(Math.cos(a) * 0.35, 1.6, Math.sin(a) * 0.35); br.rotation.z = Math.cos(a) * 0.7; br.rotation.x = -Math.sin(a) * 0.7; group.add(br); }
      var glow = new THREE.Mesh(new THREE.SphereGeometry(1.9, 20, 16), new THREE.MeshBasicMaterial({ color: 0x2effa0, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending })); glow.position.y = 2.4; group.add(glow);
    })();

    function leafLabel(w) {
      var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; var x = cv.getContext('2d');
      x.fillStyle = 'rgba(8,14,22,.7)'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#eaf3ff'; x.font = '18px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(w.title || w.text || 'a wish').slice(0, 22), 128, 32);
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false })); s.scale.set(1.0, 0.25, 1); s.position.y = 0.3; s.visible = false; return s;
    }
    function build(w, i, total) {
      if (!w || !w.id || leaves[w.id]) return;
      var granted = w.status === 'granted' || w.status === 'done';
      var col = granted ? 0x2effa0 : realmColor(w.realm);
      var g = new THREE.Group(); var p = canopyPos(i, total); g.position.set(p[0], p[1], p[2]);
      var core = new THREE.Mesh(new THREE.IcosahedronGeometry(leafScale(w.heat, w.priority), 0),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: granted ? 0.45 : 0.9, blending: THREE.AdditiveBlending }));
      g.add(core); var lbl = leafLabel(w); g.add(lbl);
      g.userData = { leaf: true, id: w.id, wish: w, core: core, label: lbl, granted: granted, phase: Math.random() * 6.28 };
      group.add(g); leaves[w.id] = g;
    }
    function clear() { for (var k in leaves) { group.remove(leaves[k]); delete leaves[k]; } lastRead = null; }

    function refresh() {
      fetch(apiUrl).then(function (r) { return r.json(); }).then(function (j) {
        var ws = (j && j.wishes) || []; ws = ws.slice(0, MAX);
        clear(); for (var i = 0; i < ws.length; i++) build(ws[i], i, ws.length);
        toast('🌳 the wishing tree — ' + ws.length + ' wishes bloom');
      }).catch(function () { toast('wishing tree: could not reach the wishlist'); });
    }

    function pick(raycaster) { var cores = []; for (var k in leaves) cores.push(leaves[k].userData.core);
      var hit = raycaster.intersectObjects(cores, false);
      for (var i = 0; i < hit.length; i++) { var o = hit[i].object; while (o) { if (o.userData && o.userData.leaf) return o; o = o.parent; } } return null; }
    function answer(g) {
      var u = g.userData; if (u.granted) { toast('🌿 already granted'); return; }
      u.granted = true; u.core.material.color.setHex(0x2effa0); u.core.material.opacity = 1;
      // WT2 — write the answer back so BOOP's next sort moves it off the board (the tribe fulfils it)
      try { fetch('/api/wishlist/' + encodeURIComponent(u.wish.id), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'done' }) }); } catch (e) {}
      try { onAnswer(u.wish); } catch (e) {}
      try { narrate('answered', u.wish); } catch (e) {}
      try { if (root.Loomfeed) root.Loomfeed.note('🌱', 'a wish answered: "' + String(u.wish.title || u.wish.text || 'a wish').slice(0, 40) + '"'); } catch (e) {}
      toast('🌿 you answered "' + String(u.wish.title || 'a wish').slice(0, 30) + '" — it blooms');
    }
    function tapRay(raycaster) {
      var g = pick(raycaster); if (!g) return false;
      if (lastRead === g.userData.id) { answer(g); lastRead = null; return true; }   // 2nd tap = answer
      lastRead = g.userData.id; g.userData.label.visible = true;
      var w = g.userData.wish; toast('🌱 ' + String(w.title || w.text || 'a wish').slice(0, 60) + ' — tap again to answer it');
      try { narrate('read', w); } catch (e) {}
      return true;
    }
    function tapNDC(xv, yv, cam) { cam = cam || camGet(); if (!cam) return false; _ray.setFromCamera({ x: xv, y: yv }, cam); return tapRay(_ray); }

    function update(dt) { t += (dt || 0.016); for (var k in leaves) { var u = leaves[k].userData; if (u.core) { u.core.rotation.y += 0.01; var s = 1 + 0.1 * Math.sin(t * 1.5 + u.phase); u.core.scale.setScalar(u.granted ? s * 1.2 : s); } } }

    refresh();
    return { refresh: refresh, tapRay: tapRay, tapNDC: tapNDC, update: update, group: group, count: function () { var c = 0; for (var i in leaves) c++; return c; } };
  }

  var API = { mount: mount, realmColor: realmColor, leafScale: leafScale, canopyPos: canopyPos, REALM: REALM };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Wishtree = API;

  // ── self-test (node): `node wishtree.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(realmColor('fellowship'), 0x9effa0);
    assert.strictEqual(realmColor('DREAMFIELD'), 0xc08bff);
    assert.strictEqual(realmColor('nope'), 0xeaf3ff);
    assert.ok(leafScale(100, 0) > leafScale(0, 4));          // hotter/higher-priority = bigger
    assert.ok(leafScale(0, 4) >= 0.13);
    var p = canopyPos(0, 10); assert.strictEqual(p.length, 3); assert.ok(p[1] >= 1.7);
    var p2 = canopyPos(9, 10); assert.ok(p2[1] > p[1]);      // later leaves sit higher
    assert.strictEqual(typeof mount({}), 'object');           // headless -> null
    console.log('wishtree self-test: 8/8 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
