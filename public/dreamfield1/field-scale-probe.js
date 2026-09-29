/* field-scale-probe.js — the UNIVERSAL SCALE INDICATOR (tool #8 / plan item H).
 *
 * A bounding-box detector for everything in the field: any object gets a wireframe box and a
 * readout of its diameter / height / width / depth — in DRAWN units and in TRUE metres — so the
 * scale ladder (mini → XELA → meteor → beyond) is legible at a glance. This is the honesty layer
 * from the Scale Card, generalised to a camera dev-edit mode: toggle it on and every placed asset
 * shows its true size.
 *
 *   ScaleProbe.measure(obj)   → { width, height, depth, diameter, drawnU, apparentKm, trueM, clamp, mode }
 *   ScaleProbe.visualize(obj) → wireframe box + readout for one object
 *   ScaleProbe.toggle()       → dev-edit mode: boxes on every placed asset
 *
 * Pure core (measureStats) is node-testable. Node self-test: `node public/dreamfield1/field-scale-probe.js`
 */
(function (root) {
  'use strict';

  var OBSERVER_MPU = 63710;   // metres per field unit in the observer frame (≈ Earth radius / 100 × 1000)

  // ── pure (node-testable) ──────────────────────────────────────────────────
  // sizeVec = [x,y,z] drawn extent in units; metersPerUnit = metres per unit; sizeM = true metres (optional).
  function measureStats(sizeVec, metersPerUnit, sizeM) {
    var w = +sizeVec[0], h = +sizeVec[1], d = +sizeVec[2];
    var diameter = Math.max(w, h, d) || 0;
    var mpu = metersPerUnit != null && isFinite(metersPerUnit) ? +metersPerUnit : OBSERVER_MPU;
    var out = {
      width: w, height: h, depth: d,
      diameter: diameter,
      drawnU: diameter,
      apparentM: diameter * mpu,
      apparentKm: diameter * mpu / 1000
    };
    if (sizeM != null && isFinite(+sizeM) && +sizeM > 0) {
      out.trueM = +sizeM;
      out.trueU = +sizeM / mpu;
      out.clamp = out.trueU > 0 ? diameter / out.trueU : 1;
      out.mode = out.clamp > 1.001 ? 'scaled' : 'true';
    }
    return out;
  }

  var API = { measureStats: measureStats, OBSERVER_MPU: OBSERVER_MPU };

  // ── node self-test ─────────────────────────────────────────────────────────
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      // a scout headset (13.5 cm true) drawn at ~1.25 u: clamp ≈ 592k×
      var r = measureStats([1.25, 1.1, 0.9], 63710, 0.135);
      assert.strictEqual(r.diameter, 1.25, 'diameter = max axis');
      assert.strictEqual(r.height, 1.1, 'height = y');
      assert.ok(Math.abs(r.apparentKm - 1.25 * 63.71) < 0.01, '1.25 u ≈ 79.6 km apparent');
      assert.strictEqual(r.trueM, 0.135, 'true metres passed through');
      assert.strictEqual(r.mode, 'scaled', 'a clamped headset reads scaled');
      assert.ok(Math.abs(r.clamp - 1.25 / (0.135 / 63710)) < 1e-6, 'clamp is drawn/true');
      // an island (20 km true) at its true drawn size: clamp ≈ 1, mode true
      var isl = measureStats([20000 / 63710, 20000 / 63710, 20000 / 63710], 63710, 20000);
      assert.ok(Math.abs(isl.clamp - 1) < 1e-6, 'an island at true scale has clamp 1');
      assert.strictEqual(isl.mode, 'true', 'and reads true');
      // no sizeM → no clamp, still honest about apparent size
      var bare = measureStats([2, 3, 4], 63710);
      assert.strictEqual(bare.clamp, undefined, 'without sizeM there is no clamp claim');
      assert.strictEqual(bare.diameter, 4, 'diameter still reported');
      console.log('field-scale-probe self-test: PASS — diameter/h/w + true/apparent + clamp');
    }
    return;
  }

  // ── browser ────────────────────────────────────────────────────────────────
  var _T = null, _scene = null, _on = false, _helpers = [];

  function mount(THREE, opts) {
    _T = THREE || root.THREE;
    opts = opts || {};
    _scene = opts.scene || root.__earthRoot;
    if (!_T) return null;
    root.ScaleProbe = { measure: measure, visualize: visualize, toggle: toggle, isOn: isOn };
    mountButton();
    return root.ScaleProbe;
  }

  function isOn() { return _on; }

  function measure(obj) {
    var box = new _T.Box3().setFromObject(obj);
    var sz = box.getSize(new _T.Vector3());
    var mpu = OBSERVER_MPU;
    if (root.FieldLexicon && root.FieldLexicon.metersPerUnit) mpu = root.FieldLexicon.metersPerUnit('observer') || OBSERVER_MPU;
    var sizeM = obj.userData && obj.userData.worldtree && obj.userData.worldtree.sizeM;
    var s = measureStats([sz.x, sz.y, sz.z], mpu, sizeM);
    s.name = (obj.userData.assetId || obj.name || 'object').slice(0, 18);
    s.family = obj.userData && obj.userData.worldtree && obj.userData.worldtree.family;
    return s;
  }

  function visualize(obj) {
    clearHelpers();
    if (!obj) return null;
    var box = new _T.BoxHelper(obj, 0x58e6ff);
    box.name = '__scaleProbe';
    _scene.add(box);
    _helpers.push(box);
    var s = measure(obj);
    showReadout([s]);
    return s;
  }

  function toggle() {
    _on = !_on;
    clearHelpers();
    if (_on) {
      var items = [];
      _scene.traverse(function (o) {
        if (o.userData && o.userData.isPlacedAsset && !o.userData.__probed) {
          o.userData.__probed = true;
          var box = new _T.BoxHelper(o, 0x58e6ff);
          box.name = '__scaleProbe';
          _scene.add(box);
          _helpers.push(box);
          items.push(measure(o));
        }
      });
      showReadout(items);
    } else {
      _scene.traverse(function (o) { if (o.userData) o.userData.__probed = false; });
      hideReadout();
    }
    return _on;
  }

  function clearHelpers() {
    _helpers.forEach(function (h) { if (h.parent) h.parent.remove(h); });
    _helpers = [];
  }

  var _readout = null;
  function showReadout(items) {
    hideReadout();
    if (!items.length) return;
    _readout = document.createElement('div');
    _readout.id = 'scale-probe-readout';
    _readout.style.cssText = 'position:fixed;right:12px;top:96px;z-index:9390;max-width:300px;max-height:60vh;overflow:auto;'
      + 'background:rgba(8,14,26,.93);border:1px solid #58e6ff44;border-radius:10px;padding:9px 11px;'
      + 'color:#bfe9f5;font:9px ui-monospace,monospace;backdrop-filter:blur(8px)';
    var html = '<div style="letter-spacing:.14em;color:#66e0ff;font-size:9px;margin-bottom:5px">◈ SCALE PROBE</div>';
    items.forEach(function (s) {
      html += '<div style="margin:3px 0;padding:3px 0;border-bottom:1px solid #1d3a4a">'
        + '<div>' + esc(s.name) + ' <span style="color:#5a8a9a">' + esc(s.family || '') + '</span></div>'
        + '<div style="color:#7fffd4">diam ' + s.diameter.toFixed(3) + 'u · ' + s.width.toFixed(2) + '×' + s.height.toFixed(2) + '×' + s.depth.toFixed(2) + '</div>'
        + '<div style="color:#5a8a9a">apparent ' + s.apparentKm.toFixed(1) + ' km'
        + (s.trueM ? ' · true ' + s.trueM.toFixed(2) + ' m' : '') + '</div>'
        + (s.clamp != null ? '<div style="color:' + (s.clamp > 1.001 ? '#ffd970' : '#7fffd4') + '">clamp ' + (s.clamp >= 100 ? Math.round(s.clamp) + '×' : s.clamp.toFixed(1) + '×') + ' · ' + s.mode + '</div>' : '')
        + '</div>';
    });
    _readout.innerHTML = html;
    document.body.appendChild(_readout);
  }
  function hideReadout() { if (_readout) { _readout.remove(); _readout = null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function mountButton() {
    if (document.getElementById('probe-btn')) return;
    var b = document.createElement('button');
    b.id = 'probe-btn'; b.textContent = '◈ probe';
    b.setAttribute('data-tier', 'build');   // dev tool — hidden in cinema/play, shown in build
    b.title = 'dev-edit mode: bounding-box scale indicator for all placed assets (plan item H)';
    b.style.cssText = 'position:fixed;left:6px;bottom:96px;z-index:49;min-height:44px;display:flex;align-items:center;'
      + 'padding:0 12px;border:1px solid #2f5b6b;border-radius:9px;background:#0d1a2a;color:#bfe6ff;'
      + 'font:600 11px ui-monospace,monospace;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.5)';
    b.onclick = function () { toggle(); };
    document.body.appendChild(b);
  }

  // auto-boot
  var _tries = 0;
  (function boot() {
    if (root.THREE && root.__earthRoot) { mount(root.THREE, { scene: root.__earthRoot }); }
    else if (_tries++ < 120) { setTimeout(boot, 500); }
  })();
})(typeof window !== 'undefined' ? window : globalThis);
