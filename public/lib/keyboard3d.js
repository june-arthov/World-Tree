/* keyboard3d.js — a sci-fi 3D keyboard IN the scene, to type at the 3D terminal (wishlist).
 * vrkeys is a flat dom-overlay keyboard; this is a real grabbable panel of glowing key MESHES you
 * point/tap (VR ray or flatscreen click) — each key emits its byte(s) via onKey(seq), which the
 * scape feeds to the same authed terminal (xterm3d.key / window.term.input). Sci-fi: dark deck,
 * cyan emissive keycaps, a press-flash + depress on hit. Grabbable via grab.js (its .object).
 *
 *   var kb = Keyboard3D.mount(THREE, { scene, position, camera(), onKey, toast });
 *   kb.tapRay(raycaster) · kb.tapNDC(x,y,cam) · kb.toggle()/show()/hide() · kb.update() · kb.object
 *
 * Pure helpers layout / seqFor are node-testable: `node keyboard3d.js`.
 */
(function (root) {
  'use strict';

  // rows of [label, sequence]; shift handled by a toggle key. Compact but real.
  var ROWS = [
    '1234567890-',
    'qwertyuiop/',
    'asdfghjkl.',
    'zxcvbnm_:'
  ];
  var SPECIAL = [ ['⇧', 'shift'], ['⌫', '\x7f'], ['Tab', '\t'], ['Esc', '\x1b'], ['^C', '\x03'], ['Space', ' '], ['↵', '\r'] ];

  // pure: build a flat list of key descriptors {label, seq, row, col} for layout + testing
  function layout() {
    var keys = [];
    for (var r = 0; r < ROWS.length; r++) { var row = ROWS[r]; for (var c = 0; c < row.length; c++) keys.push({ label: row[c], seq: row[c], row: r, col: c }); }
    for (var s = 0; s < SPECIAL.length; s++) keys.push({ label: SPECIAL[s][0], seq: SPECIAL[s][1], row: ROWS.length, col: s });
    return keys;
  }
  // pure: resolve a key's emitted sequence given shift state ('shift' toggles, not emitted)
  function seqFor(seq, shift) {
    if (seq === 'shift') return null;
    if (shift && seq.length === 1 && seq >= 'a' && seq <= 'z') return seq.toUpperCase();
    return seq;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene;
    var camGet = opts.camera || function () { return null; };
    var onKey = opts.onKey || function () {};
    var toast = opts.toast || function (m) { try { console.log('[keyboard3d]', m); } catch (e) {} };
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var open = false, shift = false, KW = 0.14, GAP = 0.02, D = KW + GAP;
    var group = new THREE.Group(); group.name = 'keyboard3d';
    var pos = opts.position || [0, 1.0, -0.9]; group.position.set(pos[0], pos[1], pos[2]);
    group.rotation.x = -0.5;   // tilted like a real deck
    group.visible = false; scene.add(group);

    // deck
    var keys = layout();
    var cols = Math.max.apply(null, ROWS.map(function (r) { return r.length; }));
    var deckW = cols * D + 0.12, deckH = (ROWS.length + 1) * D + 0.12;
    var deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, deckH, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x0a1420, metalness: 0.6, roughness: 0.35, emissive: 0x04222e, emissiveIntensity: 0.5 }));
    group.add(deck);

    function keyCap(label) {
      var cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; var x = cv.getContext('2d');
      x.fillStyle = '#04121a'; x.fillRect(0, 0, 64, 64);
      x.fillStyle = '#36e6ff'; x.font = 'bold 26px ui-monospace,Menlo,monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(label).slice(0, 4), 32, 34);
      var t = new THREE.CanvasTexture(cv);
      return new THREE.MeshStandardMaterial({ map: t, color: 0x0e2230, emissive: 0x0a3a4a, emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.4 });
    }
    var meshes = [];
    keys.forEach(function (k) {
      var rowLen = (k.row < ROWS.length) ? ROWS[k.row].length : SPECIAL.length;
      var w = (k.label === 'Space') ? KW * 3 : KW;
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, KW, 0.04), keyCap(k.label));
      var x = (k.col - (rowLen - 1) / 2) * D;
      var y = ((ROWS.length) / 2 - k.row) * D;
      m.position.set(x, y, 0.03);
      m.userData = { key: true, seq: k.seq, z0: 0.03, flash: 0 };
      group.add(m); meshes.push(m);
    });

    function press(m) {
      var s = seqFor(m.userData.seq, shift);
      if (m.userData.seq === 'shift') { shift = !shift; deck.material.emissiveIntensity = shift ? 1.0 : 0.5; toast(shift ? '⇧ shift on' : '⇧ shift off'); return; }
      m.userData.flash = 1; m.position.z = m.userData.z0 - 0.02;   // depress + flash
      try { if (s != null) onKey(s); } catch (e) {}
      if (shift && s && s.length === 1) { shift = false; deck.material.emissiveIntensity = 0.5; }   // one-shot shift
      if (root.Chime) root.Chime.tick && root.Chime.tick();
    }

    function pick(raycaster) {
      var hit = raycaster.intersectObjects(meshes, false);
      for (var i = 0; i < hit.length; i++) { var o = hit[i].object; if (o.userData && o.userData.key) return o; }
      return null;
    }
    function tapRay(raycaster) { if (!open) return false; var m = pick(raycaster); if (m) { press(m); return true; } return false; }
    function tapNDC(xv, yv, cam) { cam = cam || camGet(); if (!cam || !open) return false; var r = new THREE.Raycaster(); r.setFromCamera({ x: xv, y: yv }, cam); return tapRay(r); }

    function placeInFront() {
      var c = camGet(); if (!c) return;
      var p = c.getWorldPosition(new THREE.Vector3()), d = c.getWorldDirection(new THREE.Vector3());
      d.y = 0; d.normalize(); p.addScaledVector(d, 0.9); group.position.set(p.x, Math.max(0.6, p.y - 0.4), p.z);
      group.lookAt(c.getWorldPosition(new THREE.Vector3())); group.rotateX(-0.5);
    }
    function show() { open = true; group.visible = true; placeInFront(); if (root.Chime) root.Chime.ping(); toast('⌨ keyboard — point/tap keys to type at the terminal'); }
    function hide() { open = false; group.visible = false; }
    function toggle() { open ? hide() : show(); }

    function update() { if (!open) return; for (var i = 0; i < meshes.length; i++) { var u = meshes[i].userData; if (u.flash > 0) { u.flash -= 0.12; if (u.flash < 0) u.flash = 0; meshes[i].position.z = u.z0 - 0.02 * u.flash; meshes[i].material.emissiveIntensity = 0.6 + u.flash; } } }

    return { tapRay: tapRay, tapNDC: tapNDC, toggle: toggle, show: show, hide: hide, update: update, isOpen: function () { return open; }, object: group };
  }

  var API = { mount: mount, layout: layout, seqFor: seqFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Keyboard3D = API;

  // ── self-test (node): `node keyboard3d.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var L = layout();
    assert.ok(L.length > 40);                                  // full set of keys
    assert.ok(L.some(function (k) { return k.seq === ' '; })); // has space
    assert.ok(L.some(function (k) { return k.seq === '\r'; }));// has enter
    assert.strictEqual(seqFor('a', false), 'a');
    assert.strictEqual(seqFor('a', true), 'A');               // shift upcases letters
    assert.strictEqual(seqFor('1', true), '1');               // shift leaves digits
    assert.strictEqual(seqFor('shift', false), null);         // shift emits nothing
    assert.strictEqual(seqFor('\r', false), '\r');
    assert.strictEqual(typeof mount({}), 'object');           // headless -> null
    console.log('keyboard3d self-test: 9/9 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
