/* field-gizmo.js — the FIELD GIZMO (tool #3).
 *
 * Select a placed asset and steer it: position (x/y/z), yaw, and — the headline — its
 * SCALE MODE, drawn from the same autoScale law the Inventory Deck uses. The gizmo speaks
 * the asset's truth (true size, drawn size, clamp) so the player can hold a thing at its
 * honest size or grow it, with the number always in view. Phone-friendly: sliders + buttons,
 * no drag-in-space.
 *
 *   Gizmo.select(obj)          — bind the panel to an object (reads userData.worldtree)
 *   Gizmo.close()
 *
 * Pure core: modeScaleFactor / modeDrawnU (node-tested) — the concrete scale factor for a
 * given mode, so 'true' and 'context' are the same numbers everywhere.
 * Node self-test: `node public/dreamfield1/field-gizmo.js`
 */
(function (root) {
  'use strict';

  // ── pure (node-testable) ──────────────────────────────────────────────────
  // the scale factor (native→scene) for a given mode; a sizeM-native asset times this = drawnU
  function modeScaleFactor(L, sizeM, realm, family, mode) {
    var a = L.autoScale(sizeM, realm, { family: family, mode: mode });
    return a.drawnU / sizeM;
  }
  // the drawn size (units) a mode would produce
  function modeDrawnU(L, sizeM, realm, family, mode) {
    return L.autoScale(sizeM, realm, { family: family, mode: mode }).drawnU;
  }

  var API = { modeScaleFactor: modeScaleFactor, modeDrawnU: modeDrawnU };

  // ── node self-test ─────────────────────────────────────────────────────────
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var L = require('./field-lexicon.js');
      // a 52 m ship, observer frame: standard = 52/63710 u; context = the readability floor (0.4)
      var fTrue = modeScaleFactor(L, 52, 'observer', 'ship', 'standard');
      var fCtx = modeScaleFactor(L, 52, 'observer', 'ship', 'context');
      assert.ok(Math.abs(fTrue - (52 / 63710) / 52) < 1e-15, 'standard factor = 1/metersPerUnit');
      assert.ok(Math.abs(fCtx - 0.4 / 52) < 1e-12, 'context factor clamps to the readability floor');
      assert.ok(fCtx > fTrue, 'context draws bigger than standard for a ship');
      // a 20 km island: standard = true (already readable, nothing to clamp)
      var fIsl = modeScaleFactor(L, 20000, 'observer', 'island', 'standard');
      assert.ok(Math.abs(fIsl - (20000 / 63710) / 20000) < 1e-15, 'an island is already true at standard');
      console.log('field-gizmo self-test: PASS — true/context/standard are the same numbers everywhere');
    }
    return;
  }

  // ── browser ────────────────────────────────────────────────────────────────
  var _panel = null, _obj = null, _T = null, _L = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function mount(THREE, lexicon) {
    _T = THREE || root.THREE;
    _L = lexicon || root.FieldLexicon;
    if (!_T || !_L) return null;
    root.Gizmo = { select: select, close: close, isOpen: isOpen };
    wirePick();
    return root.Gizmo;
  }

  // click-to-select: tap a placed asset (from the Inventory Deck) to steer it
  function wirePick() {
    var ray = new _T.Raycaster();
    var ndc = new _T.Vector2();
    window.addEventListener('pointerdown', function (e) {
      var cam = root.__dfCam, scene = root.__earthRoot;
      if (!cam || !scene) return;
      ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
      ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      ray.setFromCamera(ndc, cam);
      var cands = [];
      scene.traverse(function (o) { if (o.userData && o.userData.isPlacedAsset) cands.push(o); });
      if (!cands.length) return;
      var hits = ray.intersectObjects(cands, true);
      if (!hits.length) return;
      var o = hits[0].object;
      while (o && !(o.userData && o.userData.isPlacedAsset)) o = o.parent;
      if (o) select(o);
    });
  }

  function isOpen() { return !!_panel; }

  function close() { if (_panel) { _panel.remove(); _panel = null; _obj = null; } }

  function select(obj) {
    if (!_T || !_L || !obj) return null;
    _obj = obj;
    var wt = obj.userData && obj.userData.worldtree;
    var sizeM = wt && wt.sizeM;
    var family = (wt && wt.family) || 'ship';
    var name = (obj.userData.assetId || obj.name || 'asset').slice(0, 18);
    if (!sizeM || !isFinite(sizeM) || sizeM <= 0) return null;

    close();
    _panel = document.createElement('div');
    _panel.id = 'field-gizmo';
    _panel.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9360;width:min(240px,88vw);'
      + 'background:rgba(8,14,26,.95);border:1px solid #58e6ff44;border-radius:12px;padding:11px 13px;'
      + 'color:#bfe9f5;font:11px ui-monospace,monospace;backdrop-filter:blur(10px);box-shadow:0 6px 24px rgba(0,0,0,.5)';

    var fTrue = modeScaleFactor(_L, sizeM, 'observer', family, 'standard');
    var fCtx = modeScaleFactor(_L, sizeM, 'observer', family, 'context');
    var dTrue = modeDrawnU(_L, sizeM, 'observer', family, 'standard');
    var dCtx = modeDrawnU(_L, sizeM, 'observer', family, 'context');

    _panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
      + '<span style="letter-spacing:.14em;color:#66e0ff;font-size:10px">✦ GIZMO</span>'
      + '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9px;color:#5a8a9a">' + esc(name) + ' · ' + esc(family) + '</span>'
      + '<span id="gz-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div>'
      + '<div style="font-size:9px;color:#5a8a9a;margin-bottom:8px">true ' + sizeM.toFixed(1) + ' m · drawn ' + modeDrawnU(_L, sizeM, 'observer', family, 'context').toFixed(4) + ' u</div>'
      + slider('pos-x', 'X', obj.position.x, -200, 200, function (v) { obj.position.x = v; })
      + slider('pos-y', 'Y', obj.position.y, -200, 200, function (v) { obj.position.y = v; })
      + slider('pos-z', 'Z', obj.position.z, -200, 200, function (v) { obj.position.z = v; })
      + slider('rot-y', 'yaw°', (obj.rotation.y * 180 / Math.PI), 0, 360, function (v) { obj.rotation.y = v * Math.PI / 180; })
      + '<div style="margin-top:8px;display:flex;gap:6px">'
      + '<button data-mode="standard" style="flex:1;padding:7px;border:1px solid #2f5b6b;border-radius:8px;background:rgba(127,255,212,.08);color:#7fffd4;font:600 10px ui-monospace,monospace;cursor:pointer">↺ true · ' + dTrue.toFixed(4) + 'u</button>'
      + '<button data-mode="context" style="flex:1;padding:7px;border:1px solid #2f5b6b;border-radius:8px;background:rgba(255,217,112,.08);color:#ffd970;font:600 10px ui-monospace,monospace;cursor:pointer">◉ context · ' + dCtx.toFixed(4) + 'u</button>'
      + '</div>'
      + '<button id="gz-snap" style="width:100%;margin-top:6px;padding:7px;border:1px solid #2f5b6b;border-radius:8px;background:rgba(88,230,255,.08);color:#66e0ff;font:600 10px ui-monospace,monospace;cursor:pointer">⧉ snap to nearest anchor</button>';
    document.body.appendChild(_panel);
    bindSliders();

    _panel.querySelector('#gz-x').onclick = close;
    _panel.querySelectorAll('button[data-mode]').forEach(function (b) {
      b.onclick = function () {
        var mode = b.dataset.mode;
        var f = modeScaleFactor(_L, sizeM, 'observer', family, mode);
        obj.scale.setScalar(f);
        // keep the panel honest
        var t = _panel.querySelector('#gz-truth');
        if (t) t.textContent = 'mode ' + mode + ' · drawn ' + modeDrawnU(_L, sizeM, 'observer', family, mode).toFixed(4) + ' u';
        if (root.ScaleCard && root.ScaleCard.show) {
          try { root.ScaleCard.show(obj, { name: name, realm: 'observer', family: family }); } catch (e) {}
        }
      };
    });
    var snapBtn = _panel.querySelector('#gz-snap');
    if (snapBtn) snapBtn.onclick = function () {
      if (root.AnchorSnap && root.AnchorSnap.snapToNearest) {
        var r = root.AnchorSnap.snapToNearest(obj);
        snapBtn.textContent = r ? ('⧉ snapped at ' + r.role) : '⧉ no shared anchor';
      }
    };
    return _panel;
  }

  function slider(id, label, val, min, max, onchange) {
    var v = Math.min(max, Math.max(min, val));
    return '<div style="display:flex;align-items:center;gap:8px;margin:4px 0">'
      + '<span style="width:34px;font-size:9px;color:#5a8a9a">' + esc(label) + '</span>'
      + '<input type="range" id="gz-' + id + '" min="' + min + '" max="' + max + '" step="0.5" value="' + v + '" style="flex:1;accent-color:#58e6ff">'
      + '<span id="gz-' + id + '-v" style="width:44px;text-align:right;font-size:9px">' + (+v.toFixed(1)) + '</span></div>';
  }

  function bindSliders() {
    [['x', 'pos'], ['y', 'pos'], ['z', 'pos'], ['y', 'rot']].forEach(function (a) {
      var el = _panel.querySelector('#gz-' + a[1] + '-' + a[0]);
      if (!el) return;
      el.oninput = function () {
        var v = +el.value;
        var vd = _panel.querySelector('#gz-' + a[1] + '-' + a[0] + '-v');
        if (vd) vd.textContent = v.toFixed(1);
        if (a[1] === 'pos') _obj.position[a[0]] = v;
        else if (a[1] === 'rot') _obj.rotation[a[0]] = v * Math.PI / 180;
      };
    });
  }

  // auto-boot: wait for THREE + lexicon, then mount (no object yet — select() binds later)
  var _tries = 0;
  (function boot() {
    if (root.THREE && root.FieldLexicon) { mount(root.THREE, root.FieldLexicon); }
    else if (_tries++ < 120) { setTimeout(boot, 500); }
  })();
})(typeof window !== 'undefined' ? window : globalThis);
