/* field-orbit-formation.js — ORBIT & FORMATION PLACEMENT (x10 tool #9).
 *
 * "Place in motion" — instead of free-floating, drop an asset INTO an orbit around Earth (or any
 * body) or INTO a formation (sphere / ring / line / wedge). Reuses the field's own formation math
 * (Fibonacci sphere + ring + line + wedge, exactly as the scouts use it) and a circular inclined
 * orbit for the orbit path.
 *
 *   FieldOrbitFormation.arrange(formation, radius)  — arrange every placed asset into a formation
 *   FieldOrbitFormation.orbit(altKm, inclinationDeg) — place every placed asset into an orbit
 *
 * Pure core (node-testable) carries both maths; the browser half only moves the assets. Node test:
 *   node public/dreamfield1/field-orbit-formation.js
 */
(function (root) {
  'use strict';

  var KM_PER_UNIT = 63.71;               // 1 field unit = 63.71 km (Earth radius 6371 / 100)
  var FORMATIONS = ['sphere', 'ring', 'line', 'wedge'];

  // ── pure (node-testable) ──────────────────────────────────────────────────
  // the flock-formation slot math, byte-for-byte the same shape as the scouts use
  function formationSlot(idx, total, R, formation) {
    var r = R || 10;
    var f = formation || 'sphere';
    switch (f) {
      case 'line':
        var spread = r * 2;
        var step = total > 1 ? spread / (total - 1) : 0;
        return [-r + idx * step, 0, 0];
      case 'wedge':
        var row = Math.floor(Math.sqrt(idx));
        var col = idx - row * row;
        return [col * 1.5 - row * 0.75, 0, -row * 1.5];
      case 'ring':
        var ang = (idx / total) * Math.PI * 2;
        return [Math.cos(ang) * r, 0, Math.sin(ang) * r];
      default: // sphere (Fibonacci)
        var phi = Math.acos(1 - 2 * (idx + 0.5) / total);
        var theta = Math.PI * (1 + Math.sqrt(5)) * (idx + 0.5);
        return [r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta)];
    }
  }

  // a circular inclined orbit around the origin (Earth centre), at a given phase angle
  function orbitPosition(altKm, incDeg, phaseDeg, R, kmPerUnit) {
    var kpu = kmPerUnit || KM_PER_UNIT;
    var r = (R || 100) + altKm / kpu;
    var inc = (incDeg || 0) * Math.PI / 180;
    var ph = (phaseDeg || 0) * Math.PI / 180;
    var x = r * Math.cos(ph), y = r * Math.sin(ph);
    return [x, y * Math.cos(inc), y * Math.sin(inc)];   // rotate by inclination about X
  }

  var API = { formationSlot: formationSlot, orbitPosition: orbitPosition, KM_PER_UNIT: KM_PER_UNIT, FORMATIONS: FORMATIONS };

  // ── node self-test ─────────────────────────────────────────────────────────
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var L = formationSlot(0, 4, 10, 'line');
      assert.ok(Math.abs(L[0] + 10) < 1e-9 && Math.abs(L[1]) < 1e-9, 'line slot 0 is at -r');
      var L3 = formationSlot(3, 4, 10, 'line');
      assert.ok(Math.abs(L3[0] - 10) < 1e-9, 'line slot 3 is at +r');
      var Rg = formationSlot(0, 4, 10, 'ring');
      assert.ok(Math.abs(Rg[0] - 10) < 1e-9, 'ring slot 0 is at +r on the ring');
      for (var i = 0; i < 20; i++) {
        var s = formationSlot(i, 20, 10, 'sphere');
        assert.ok(Math.abs(Math.hypot(s[0], s[1], s[2]) - 10) < 1e-6, 'sphere slot ' + i + ' sits on the sphere radius');
      }
      var o0 = orbitPosition(892, 0, 0, 100);
      assert.ok(Math.abs(o0[0] - 114) < 0.01, 'equatorial orbit at phase 0 → 114 units (R + 892 km)');
      var o90 = orbitPosition(0, 0, 90, 100);
      assert.ok(Math.abs(o90[1] - 100) < 1e-9, 'phase 90 → +Y');
      var oInc = orbitPosition(0, 90, 90, 100);
      assert.ok(Math.abs(oInc[2] - 100) < 1e-9, '90° inclination tips the orbit into the Z axis');
      console.log('field-orbit-formation self-test: PASS — formation slots + circular inclined orbit');
    }
    return;
  }

  // ── browser ────────────────────────────────────────────────────────────────
  var _panel = null, _T = null, _scene = null, _R = 100;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[c]; }); }
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(m).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</b>'; } catch (e) {} }

  function mount(THREE, opts) {
    opts = opts || {};
    _T = THREE || root.THREE;
    _scene = opts.scene || root.__earthRoot;
    _R = opts.R || (root.__orreryRefs && root.__orreryRefs.R) || 100;
    if (!_T || !_scene) return null;
    root.FieldOrbitFormation = { arrange: arrange, orbit: orbit, open: open, close: close };
    mountButton();
    return root.FieldOrbitFormation;
  }

  // every asset placed through the deck (userData.isPlacedAsset), in insertion order
  function placedAssets() {
    var out = [];
    try {
      _scene.traverse(function (obj) {
        if (obj.userData && obj.userData.isPlacedAsset && obj.type !== 'Group' && (obj.isMesh || obj.type === 'Object3D')) {
          // a placed GLB scene's top-level object carries the stamp; children ride it
          if (obj.userData.worldtree || obj.userData.isPlacedAsset) {
            if (out.indexOf(obj) < 0) out.push(obj);
          }
        }
      });
    } catch (e) {}
    return out;
  }

  function arrange(formation, radiusUnits) {
    var assets = placedAssets();
    if (!assets.length) { toast('◉ no placed assets to arrange — drop one from the inventory first'); return 0; }
    var r = +radiusUnits || 10;
    var f = FORMATIONS.indexOf(formation) >= 0 ? formation : 'sphere';
    var center = new _T.Vector3();
    if (root.__dfCam) root.__dfCam.getWorldPosition(center);   // arrange around where you're looking
    var n = 0;
    assets.forEach(function (obj, idx) {
      var slot = formationSlot(idx, assets.length, r, f);
      obj.position.copy(center).add(new _T.Vector3(slot[0], slot[1], slot[2]));
      n++;
    });
    toast('◉ ' + n + ' assets → ' + f + ' formation (r ' + r.toFixed(1) + ' u)');
    return n;
  }

  function orbit(altKm, inclinationDeg) {
    var assets = placedAssets();
    if (!assets.length) { toast('◉ no placed assets to orbit — drop one from the inventory first'); return 0; }
    var alt = +altKm || 400;
    var inc = +inclinationDeg || 0;
    var n = 0;
    assets.forEach(function (obj, idx) {
      var phase = (idx / assets.length) * 360;                 // evenly spaced along the orbit
      var p = orbitPosition(alt, inc, phase, _R);
      obj.position.set(p[0], p[1], p[2]);
      obj.userData.orbit = { altKm: alt, incDeg: inc, phaseDeg: phase };
      n++;
    });
    toast('◉ ' + n + ' assets → orbit (' + alt.toFixed(0) + ' km · ' + inc.toFixed(0) + '° inc)');
    return n;
  }

  // ── UI ─────────────────────────────────────────────────────────────────────
  function open() {
    if (_panel) { close(); return; }
    _panel = document.createElement('div');
    _panel.id = 'orbit-form-panel';
    _panel.setAttribute('data-tier', 'build');
    _panel.style.cssText = 'position:fixed;left:12px;top:180px;z-index:9360;width:min(260px,86vw);'
      + 'background:rgba(8,14,26,.94);border:1px solid #58e6ff44;border-radius:12px;padding:10px 12px;'
      + 'color:#bfe9f5;font:11px ui-monospace,monospace;backdrop-filter:blur(10px);box-shadow:0 6px 24px rgba(0,0,0,.5)';
    _panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
      + '<span style="letter-spacing:.14em;color:#66e0ff;font-size:10px">◉ ORBIT &amp; FORMATION</span>'
      + '<span style="flex:1"></span><span id="of-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div>'
      + '<div style="font-size:9px;color:#5a8a9a;margin-bottom:4px">formation — arrange placed assets</div>'
      + '<div style="display:flex;gap:6px;margin-bottom:8px">'
      + '<select id="of-form" style="flex:1;background:rgba(255,255,255,.06);border:1px solid #24405c;border-radius:7px;color:#bfe9f5;padding:7px;font:11px monospace">'
      + FORMATIONS.map(function (f) { return '<option value="' + f + '">' + f + '</option>'; }).join('') + '</select>'
      + '<input id="of-r" type="number" step="1" value="10" placeholder="radius" style="width:56px;background:rgba(255,255,255,.06);border:1px solid #24405c;border-radius:7px;color:#bfe9f5;padding:7px;font:11px monospace"></div>'
      + '<button id="of-arrange" style="width:100%;padding:7px;border:1px solid #58e6ff44;border-radius:7px;background:rgba(88,230,255,.1);color:#66e0ff;cursor:pointer;font:600 11px monospace;margin-bottom:10px">ARRANGE FORMATION</button>'
      + '<div style="font-size:9px;color:#5a8a9a;margin-bottom:4px">orbit — place placed assets in motion</div>'
      + '<div style="display:flex;gap:6px;margin-bottom:8px">'
      + '<input id="of-alt" type="number" step="10" value="400" placeholder="alt km" style="flex:1;min-width:0;background:rgba(255,255,255,.06);border:1px solid #24405c;border-radius:7px;color:#bfe9f5;padding:7px;font:11px monospace">'
      + '<input id="of-inc" type="number" step="1" value="51.6" placeholder="inc°" style="flex:1;min-width:0;background:rgba(255,255,255,.06);border:1px solid #24405c;border-radius:7px;color:#bfe9f5;padding:7px;font:11px monospace"></div>'
      + '<button id="of-orbit" style="width:100%;padding:7px;border:1px solid #58e6ff44;border-radius:7px;background:rgba(88,230,255,.1);color:#66e0ff;cursor:pointer;font:600 11px monospace">PLACE IN ORBIT</button>';
    document.body.appendChild(_panel);
    _panel.querySelector('#of-x').onclick = close;
    _panel.querySelector('#of-arrange').onclick = function () {
      arrange(_panel.querySelector('#of-form').value, _panel.querySelector('#of-r').value);
    };
    _panel.querySelector('#of-orbit').onclick = function () {
      orbit(_panel.querySelector('#of-alt').value, _panel.querySelector('#of-inc').value);
    };
  }

  function close() { if (_panel) { _panel.remove(); _panel = null; } }

  function mountButton() {
    if (document.getElementById('orbit-form-btn')) return;
    var b = document.createElement('button');
    b.id = 'orbit-form-btn'; b.textContent = '◉ orbit/form';
    b.setAttribute('data-tier', 'build');
    b.title = 'place assets into an orbit or a formation (x10 tool #9)';
    b.style.cssText = 'position:fixed;left:6px;bottom:250px;z-index:49;min-height:44px;display:flex;align-items:center;'
      + 'padding:0 12px;border:1px solid #2f5b6b;border-radius:9px;background:#0d1a2a;color:#bfe6ff;'
      + 'font:600 11px ui-monospace,monospace;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.5)';
    b.onclick = function () { open(); };
    document.body.appendChild(b);
  }

  // auto-boot: wait for THREE + earthRoot, then mount
  var _tries = 0;
  (function boot() {
    if (root.THREE && root.__earthRoot) {
      mount(root.THREE, { scene: root.__earthRoot });
    } else if (_tries++ < 120) {
      setTimeout(boot, 500);
    }
  })();
})(typeof window !== 'undefined' ? window : globalThis);
