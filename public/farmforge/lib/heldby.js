/* heldby.js — "who's holding this?" awareness for collaborative building. When a peer grabs an
 * object, everyone sees it wrapped in that peer's colour with a floating "✊ name" tag, so in a
 * shared VR build you always know who is moving which piece. Non-destructive: it wraps the object
 * in a THREE.BoxHelper + a Sprite label (never touches the object's own materials), follows it as
 * it moves, and clears on release.
 *
 *   var held = HeldBy.mount(THREE, { scene });
 *   held.set(id, object3d, colorHex, name);   // start showing "name is holding <object>"
 *   held.clear(id);                            // on release
 *   held.update();                             // each frame — refits the box + lifts the label
 *   held.clearAll();
 *
 * Pure helper holderLabel(name) is node-testable: `node heldby.js`.
 */
(function (root) {
  'use strict';

  function holderLabel(name) { var n = String(name || 'someone').slice(0, 18); return '✊ ' + n; }   // ✊ name

  if (typeof document === 'undefined') {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    A(holderLabel('Juna') === '✊ Juna', 'label');
    A(holderLabel('') === '✊ someone', 'label default');
    A(holderLabel('x'.repeat(40)).length === 2 + 18, 'label truncates to 18');
    console.log(ok ? '🟢 HeldBy core PASS' : '🔴 HeldBy core FAIL');
    module.exports = { holderLabel: holderLabel };
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {}; THREE = THREE || root.THREE;
    var scene = opts.scene;
    if (!THREE || !scene) return { set: function () {}, clear: function () {}, update: function () {}, clearAll: function () {} };
    var marks = {};   // id -> { outline, label, obj, top }
    var _wp = new THREE.Vector3(), _b3 = new THREE.Box3(), _tb = new THREE.Box3(), _inv = new THREE.Matrix4(), _sz = new THREE.Vector3(), _ctr = new THREE.Vector3();

    // object-LOCAL bounding box, unioning ONLY meshes with a finite, non-empty geometry box (an empty
    // helper child would make a BoxHelper produce NaN — this is the robust path). Returns {size, center, top}.
    function localBox(obj) {
      obj.updateWorldMatrix(true, true); _inv.copy(obj.matrixWorld).invert(); _b3.makeEmpty();
      obj.traverse(function (c) {
        if (c.isMesh && c.geometry) {
          if (!c.geometry.boundingBox) { try { c.geometry.computeBoundingBox(); } catch (e) {} }
          var bb = c.geometry.boundingBox;
          if (bb && isFinite(bb.min.x) && isFinite(bb.max.x) && !bb.isEmpty()) { _tb.copy(bb).applyMatrix4(c.matrixWorld).applyMatrix4(_inv); _b3.union(_tb); }
        }
      });
      if (_b3.isEmpty()) { _sz.set(0.5, 0.5, 0.5); _ctr.set(0, 0, 0); return { size: _sz.clone(), center: _ctr.clone(), top: 0.35 }; }
      _b3.getSize(_sz); _b3.getCenter(_ctr);
      return { size: _sz.clone(), center: _ctr.clone(), top: _b3.max.y + 0.28 };
    }

    function labelSprite(name, colorHex) {
      var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; var c = cv.getContext('2d');
      var col = '#' + new THREE.Color(colorHex).getHexString();   // tolerant of a hex number OR a '#rrggbb' string
      c.fillStyle = 'rgba(8,14,26,.78)'; c.fillRect(0, 0, 256, 64);
      c.fillStyle = col; c.fillRect(0, 0, 6, 64);   // colour bar
      c.fillStyle = '#eaf4ff'; c.font = 'bold 26px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(holderLabel(name), 132, 32);
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false }));
      sp.scale.set(0.9, 0.22, 1); sp.renderOrder = 30; return sp;
    }

    function set(id, obj, colorHex, name) {
      if (!id || !obj) return;
      clear(id);
      var col = (colorHex != null) ? colorHex : 0x6fd8ff;
      var lb = localBox(obj);
      // a wireframe box in the object's LOCAL space (centered on its geometry), driven each frame by the
      // object's world matrix — tracks position + rotation + scale with no per-frame refit or BoxHelper NaN.
      var boxGeo = new THREE.BoxGeometry(lb.size.x || 0.5, lb.size.y || 0.5, lb.size.z || 0.5);
      boxGeo.translate(lb.center.x, lb.center.y, lb.center.z);
      var outline = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthTest: false }));
      boxGeo.dispose(); outline.renderOrder = 29; outline.matrixAutoUpdate = false; outline.matrix.copy(obj.matrixWorld);
      scene.add(outline);
      var label = labelSprite(name, col); scene.add(label);
      marks[id] = { outline: outline, label: label, obj: obj, top: lb.top };
    }
    function clear(id) {
      var m = marks[id]; if (!m) return;
      try { scene.remove(m.outline); if (m.outline.geometry) m.outline.geometry.dispose(); if (m.outline.material) m.outline.material.dispose(); } catch (e) {}
      try { scene.remove(m.label); if (m.label.material) { if (m.label.material.map) m.label.material.map.dispose(); m.label.material.dispose(); } } catch (e) {}
      delete marks[id];
    }
    function clearAll() { Object.keys(marks).forEach(clear); }
    function update() {
      for (var id in marks) {
        var m = marks[id]; if (!m.obj || !m.obj.parent) { clear(id); continue; }
        try {
          m.obj.updateWorldMatrix(true, false);
          m.outline.matrix.copy(m.obj.matrixWorld);              // follow the object (pos / rot / scale)
          m.obj.getWorldPosition(_wp);
          m.label.position.set(_wp.x, _wp.y + (m.top || 0.5) * Math.max(m.obj.scale.x, m.obj.scale.y, m.obj.scale.z), _wp.z);
        } catch (e) {}
      }
    }
    return { set: set, clear: clear, update: update, clearAll: clearAll, count: function () { return Object.keys(marks).length; } };
  }

  var API = { mount: mount, holderLabel: holderLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.HeldBy = API;
})(typeof window !== 'undefined' ? window : globalThis);
