/* field-scale-lever.js — the SCALE LEVER (HELMET-INHABIT-UPGRADES.md item G).
 *
 * The scale-ladder game mechanic, made a control: one lever drives a `viewScale` channel that
 * rescales everything you've placed in the field — the "magic power found in a dreamball" that
 * makes things enormous or infinitesimal. Four rungs: mini → XELA → meteor → beyond.
 *
 *   window.__dfViewScale                    — the channel (1 = normal)
 *   ScaleLever.set(v)                       — set + apply the multiplier
 *   ScaleLever.open() / close()             — the lever panel (slider + presets + indicator)
 *
 * The lever multiplies the drawn size of every placed asset and scout body by the RATIO between
 * the old and new scale, so it never compounds and never touches the camera or the avatar rig.
 * Node self-test: `node public/dreamfield1/field-scale-lever.js`
 */
(function (root) {
  'use strict';

  var MIN = 0.001, MAX = 1000;          // the lever's range (log)
  var LADDER = [                         // the four rungs, by viewScale multiplier
    { name: 'mini',   v: 0.01,  label: '🦠 MINI',   hint: 'you are a 13 cm helmet; the field is vast' },
    { name: 'xela',   v: 1,     label: '🚀 XELA',   hint: 'ship scale — the honest default' },
    { name: 'meteor', v: 10,    label: '☄️ METEOR',  hint: 'a rock the size of a world' },
    { name: 'beyond', v: 100,   label: '🌌 BEYOND',  hint: 'Earth is a marble in your hand' }
  ];

  // ── pure (node-testable) ──────────────────────────────────────────────────
  function clampScale(v) {
    v = +v;
    if (!isFinite(v)) return 1;
    return Math.max(MIN, Math.min(MAX, v));
  }

  // the rung a scale sits on (highest rung whose v <= scale, else the first)
  function ladderFor(v) {
    v = clampScale(v);
    var rung = LADDER[0];
    for (var i = 0; i < LADDER.length; i++) {
      if (v >= LADDER[i].v * 0.5) rung = LADDER[i];   // half-way up the rung → it counts
    }
    return rung;
  }

  // the ratio to apply so an object at baseScale (× current scale) reaches the new scale
  function ratio(current, next) {
    return (clampScale(current) > 0) ? clampScale(next) / clampScale(current) : 1;
  }

  var API = { clampScale: clampScale, ladderFor: ladderFor, ratio: ratio, LADDER: LADDER, MIN: MIN, MAX: MAX };

  // ── node self-test ─────────────────────────────────────────────────────────
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(clampScale(5), 5, 'in-range passes through');
      assert.strictEqual(clampScale(1e9), MAX, 'clamped at the top');
      assert.strictEqual(clampScale(-3), MIN, 'clamped at the bottom');
      assert.strictEqual(clampScale(NaN), 1, 'NaN → neutral 1');
      assert.strictEqual(ladderFor(0.01).name, 'mini', '0.01 → mini');
      assert.strictEqual(ladderFor(1).name, 'xela', '1 → xela');
      assert.strictEqual(ladderFor(10).name, 'meteor', '10 → meteor');
      assert.strictEqual(ladderFor(100).name, 'beyond', '100 → beyond');
      assert.ok(Math.abs(ratio(1, 100) - 100) < 1e-12, '1 → 100 is a 100× ratio');
      assert.ok(Math.abs(ratio(100, 1) - 0.01) < 1e-12, '100 → 1 is a 0.01× ratio');
      console.log('field-scale-lever self-test: PASS — clamp, ladder rungs, ratio math');
    }
    return;
  }

  // ── browser ────────────────────────────────────────────────────────────────
  var _panel = null, _scene = null;
  var _scale = 1;                       // the current channel value

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[c]; }); }
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(m).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</b>'; } catch (e) {} }

  function mount(opts) {
    opts = opts || {};
    _scene = opts.scene || root.__earthRoot;
    root.__dfViewScale = _scale;
    root.ScaleLever = { set: set, get: function () { return _scale; }, open: open, close: close };
    mountButton();
    return root.ScaleLever;
  }

  // every rescaleable thing in the field: placed assets + the scout wrappers
  function fieldObjects() {
    var out = [];
    if (!_scene) return out;
    try {
      _scene.traverse(function (obj) {
        if (!obj.isMesh && !obj.isGroup) return;
        if (obj.userData && (obj.userData.isPlacedAsset || obj.userData.isShip)) out.push(obj);
      });
    } catch (e) {}
    return out;
  }

  // set + apply the channel: multiply every field object by the ratio (no compounding)
  function set(v) {
    var next = clampScale(v);
    if (next === _scale) { syncUI(); return next; }
    var r = ratio(_scale, next);
    var n = 0;
    fieldObjects().forEach(function (obj) {
      try { obj.scale.multiplyScalar(r); n++; } catch (e) {}
    });
    _scale = next;
    root.__dfViewScale = _scale;
    syncUI();
    if (n) toast('⚖ viewScale ' + (_scale >= 1 ? _scale.toFixed(0) + '×' : '1/' + (1 / _scale).toFixed(0)) + ' · ' + n + ' objects rescaled');
    return next;
  }

  function syncUI() {
    if (!_panel) return;
    var sl = _panel.querySelector('#scale-slider');
    if (sl && +sl.value !== _scale) sl.value = _scale;
    var rung = ladderFor(_scale);
    var ind = _panel.querySelector('#scale-ind');
    if (ind) {
      var lex = '';
      try {
        if (root.FieldLexicon && root.FieldLexicon.speak) {
          // what the Earth (6371 km) reads at this viewScale
          lex = root.FieldLexicon.speak(6371 * _scale).registers.map(function (x) { return x.text; }).join(' · ');
        }
      } catch (e) {}
      ind.innerHTML = '<b>' + rung.label + '</b> <span style="color:#5a8a9a">' + (_scale >= 1 ? _scale.toFixed(0) + '×' : '1/' + (1 / _scale).toFixed(0)) + '</span>'
        + '<div style="color:#4a6a8a;font-size:8px">' + esc(rung.hint) + '</div>'
        + (lex ? '<div style="color:#4a6a8a;font-size:8px;margin-top:2px">Earth now: ' + esc(lex) + '</div>' : '');
    }
  }

  // ── UI ─────────────────────────────────────────────────────────────────────
  function open() {
    if (_panel) { close(); return; }
    _panel = document.createElement('div');
    _panel.id = 'scale-lever';
    _panel.setAttribute('data-tier', 'build');
    _panel.style.cssText = 'position:fixed;right:12px;top:120px;z-index:9360;width:min(240px,88vw);'
      + 'background:rgba(8,14,26,.94);border:1px solid #58e6ff44;border-radius:12px;padding:10px 12px;'
      + 'color:#bfe9f5;font:11px ui-monospace,monospace;backdrop-filter:blur(10px);box-shadow:0 6px 24px rgba(0,0,0,.5)';
    _panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
      + '<span style="letter-spacing:.14em;color:#66e0ff;font-size:10px">⚖ SCALE LEVER</span>'
      + '<span style="flex:1"></span><span id="scale-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div>'
      + '<div id="scale-ind" style="font-size:10px;line-height:1.4;margin-bottom:8px"></div>'
      + '<input id="scale-slider" type="range" min="0.001" max="1000" step="0.001" style="width:100%;accent-color:#58e6ff;margin-bottom:8px">'
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">'
      + LADDER.map(function (r) { return '<button data-v="' + r.v + '" style="padding:6px;border:1px solid #2a4a6a;border-radius:7px;background:rgba(255,255,255,.04);color:#bfe9f5;cursor:pointer;font:600 10px monospace">' + r.label + '</button>'; }).join('')
      + '</div>';
    document.body.appendChild(_panel);
    _panel.querySelector('#scale-x').onclick = close;
    _panel.querySelector('#scale-slider').oninput = function () { set(+this.value); };
    _panel.querySelectorAll('button[data-v]').forEach(function (b) {
      b.onclick = function () { set(+b.dataset.v); };
    });
    syncUI();
  }

  function close() { if (_panel) { _panel.remove(); _panel = null; } }

  function mountButton() {
    if (document.getElementById('scale-lever-btn')) return;
    var b = document.createElement('button');
    b.id = 'scale-lever-btn'; b.textContent = '⚖ scale';
    b.setAttribute('data-tier', 'build');
    b.title = 'the scale lever — make the field enormous or infinitesimal (helmet G)';
    b.style.cssText = 'position:fixed;left:6px;bottom:300px;z-index:49;min-height:44px;display:flex;align-items:center;'
      + 'padding:0 12px;border:1px solid #2f5b6b;border-radius:9px;background:#0d1a2a;color:#bfe6ff;'
      + 'font:600 11px ui-monospace,monospace;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.5)';
    b.onclick = function () { open(); };
    document.body.appendChild(b);
  }

  // auto-boot: wait for earthRoot, then mount
  var _tries = 0;
  (function boot() {
    if (root.__earthRoot) {
      mount({ scene: root.__earthRoot });
    } else if (_tries++ < 120) {
      setTimeout(boot, 500);
    }
  })();
})(typeof window !== 'undefined' ? window : globalThis);
