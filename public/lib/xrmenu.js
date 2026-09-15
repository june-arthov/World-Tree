/* xrmenu.js — a 3D PANEL menu for VR (plan 51 P2). A flat grid of labelled buttons (real meshes) that the
 * universal xrpointer laser hits, hover-highlights, and select-clicks — the WebXR-standard flow, working the
 * same for controllers and hands (no DOM overlay, no gamepad buttons). Replaces the tiny wrist carousel.
 *
 *   var m = XRMenu.mount(THREE, { scene, pointer, camera, items:[{id,e,label}], onSelect, cols, toast });
 *   m.open() (spawns in front of you) · m.close() · m.toggle() · m.isOpen() · m.object · m.dispose()
 *
 * Pure helper gridPos(i, cols, cellW, cellH, n) is node-testable: `node xrmenu.js`.
 */
(function (root) {
  'use strict';

  // centered grid position for item i of n (cols per row), cell size cellW×cellH → {x,y}
  function gridPos(i, cols, cellW, cellH, n) {
    cols = Math.max(1, cols || 3);
    var rows = Math.ceil((n || 1) / cols);
    var col = i % cols, row = Math.floor(i / cols);
    var itemsInRow = Math.min(cols, (n || 1) - row * cols);
    var x = (col - (itemsInRow - 1) / 2) * cellW;
    var y = ((rows - 1) / 2 - row) * cellH;
    return { x: x, y: y };
  }

  if (typeof document === 'undefined') {
    var API0 = { gridPos: gridPos };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      // 1 item, 3 cols → centered at x0
      assert.deepStrictEqual(gridPos(0, 3, 1, 1, 1), { x: 0, y: 0 });
      // 3 items in a row → x = -1,0,1
      assert.strictEqual(gridPos(0, 3, 1, 1, 3).x, -1);
      assert.strictEqual(gridPos(1, 3, 1, 1, 3).x, 0);
      assert.strictEqual(gridPos(2, 3, 1, 1, 3).x, 1);
      // 2 rows: row0 y>row1 y
      assert.ok(gridPos(0, 3, 1, 1, 6).y > gridPos(3, 3, 1, 1, 6).y);
      // last row centers its own (partial) count
      assert.strictEqual(gridPos(3, 3, 1, 1, 4).x, 0);   // 4th item alone in row2 → centered
      console.log('xrmenu self-test: 5/5 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {}; THREE = THREE || root.THREE;
    var scene = opts.scene, pointer = opts.pointer, camGet = opts.camera || function () { return null; };
    if (!THREE || !scene) return null;
    var items = opts.items || [], onSelect = opts.onSelect || function () {}, cols = opts.cols || 3;
    var CELL = 0.24, PAD = 0.05, BW = 0.2, BH = 0.2;
    var rows = Math.ceil(items.length / cols);
    var panelW = cols * CELL + PAD, panelH = rows * CELL + PAD + 0.08;

    var group = new THREE.Group(); group.name = 'xrmenu'; group.visible = false; scene.add(group);
    var back = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH),
      new THREE.MeshBasicMaterial({ color: 0x0a1424, transparent: true, opacity: 0.92, side: THREE.DoubleSide }));
    back.renderOrder = 10; group.add(back);

    function buttonTex(it) {
      var cv = document.createElement('canvas'); cv.width = cv.height = 128; var x = cv.getContext('2d');
      x.fillStyle = 'rgba(20,34,52,.95)'; roundRect(x, 4, 4, 120, 120, 16); x.fill();
      x.strokeStyle = '#6fd8ff'; x.lineWidth = 3; roundRect(x, 4, 4, 120, 120, 16); x.stroke();
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '54px serif'; x.fillText(it.e || '•', 64, 52);
      x.font = 'bold 16px system-ui'; x.fillStyle = '#cfe9ff'; x.fillText((it.label || it.id).slice(0, 12), 64, 100);
      return new THREE.CanvasTexture(cv);
    }
    function roundRect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }

    var btns = [];
    items.forEach(function (it, i) {
      var g = gridPos(i, cols, CELL, CELL, items.length);
      var mesh = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), new THREE.MeshBasicMaterial({ map: buttonTex(it), transparent: true, side: THREE.DoubleSide }));
      mesh.position.set(g.x, g.y, 0.01); mesh.renderOrder = 11; mesh.userData = { id: it.id }; group.add(mesh); btns.push(mesh);
      if (pointer && pointer.register) pointer.register(mesh, {
        onSelect: function () { close(); try { onSelect(it.id); } catch (e) {} },
        onHover: function (on) { mesh.scale.setScalar(on ? 1.15 : 1); mesh.material.opacity = on ? 1 : 0.95; }
      });
    });

    var open = false;
    function placeInFront() {
      var cam = camGet(); if (!cam) return;
      var cp = cam.getWorldPosition(new THREE.Vector3());
      var dir = cam.getWorldDirection(new THREE.Vector3()); dir.y = 0; if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize();
      group.position.set(cp.x + dir.x * 0.9, cp.y - 0.1, cp.z + dir.z * 0.9);
      group.lookAt(cp.x, cp.y - 0.1, cp.z);
    }
    function openM() { placeInFront(); open = true; group.visible = true; if (root.Chime && root.Chime.ping) try { root.Chime.ping(); } catch (e) {} }
    function close() { open = false; group.visible = false; }
    function toggle() { open ? close() : openM(); }
    function dispose() { btns.forEach(function (m) { if (pointer && pointer.unregister) pointer.unregister(m); }); try { scene.remove(group); } catch (e) {} }

    return { open: openM, close: close, toggle: toggle, isOpen: function () { return open; }, object: group, dispose: dispose, gridPos: gridPos };
  }

  var API = { mount: mount, gridPos: gridPos };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.XRMenu = API;
})(typeof window !== 'undefined' ? window : globalThis);
