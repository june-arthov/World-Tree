/* field-compose.js — DREAMBALL COMPOSER + ROUND-TRIP EXPORT (x10 tools #5 + #10, client half).
 *
 * The field half of "compose where it lives": multi-select the assets you've placed, capture their
 * live pose + scale + truth, and produce a COMPOSITION payload — the exact JSON the (proposed)
 * server endpoints consume to mint a dreamball or write a forge-editable scene.
 *
 *   window.__composePayload()              — the captured composition (list of selected assets)
 *   FieldCompose.open() / close()          — the multi-select + mint/export panel
 *
 * The POST targets are PROPOSED (see rnd/FORGE-COMPOSE-EXPORT-PROPOSAL.md); until the server side
 * lands they 404 and this tool reports "endpoint not live" honestly rather than pretending.
 * Pure core (serialize + payload) is node-tested. Node test: `node public/dreamfield1/field-compose.js`
 */
(function (root) {
  'use strict';

  var PROPOSED_ENDPOINTS = {
    mint:   '/api/dreamball/from-field',      // #5  — mint a dreamball from a field composition
    export: '/api/forge/export-composition'   // #10 — write a forge-editable scene
  };

  // ── pure (node-testable) ──────────────────────────────────────────────────
  function round(n, p) {
    p = p == null ? 4 : p;
    return Math.round((+n || 0) * Math.pow(10, p)) / Math.pow(10, p);
  }

  // one asset → its serialized pose + truth (position / quaternion / scale / sizeM)
  function serializeAsset(a) {
    a = a || {};
    var p = a.position || {}, q = a.quaternion || {}, s = a.scale || {};
    return {
      name: (a.name || (a.userData && a.userData.assetId) || 'asset').slice(0, 64),
      pos: [round(p.x), round(p.y), round(p.z)],
      quat: [round(q.x), round(q.y), round(q.z), round(q.w == null ? 1 : q.w)],
      scale: [round(s.x == null ? 1 : s.x), round(s.y == null ? 1 : s.y), round(s.z == null ? 1 : s.z)],
      sizeM: a.userData && a.userData.worldtree ? round(a.userData.worldtree.sizeM, 4) : null
    };
  }

  function composePayload(assets) {
    return {
      version: 1,
      count: (assets || []).length,
      assets: (assets || []).map(serializeAsset)
    };
  }

  var API = { serializeAsset: serializeAsset, composePayload: composePayload, round: round, ENDPOINTS: PROPOSED_ENDPOINTS };

  // ── node self-test ─────────────────────────────────────────────────────────
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var a = serializeAsset({ name: 'ship', position: { x: 1.234567, y: 2, z: -3 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, scale: { x: 2.5, y: 2.5, z: 2.5 }, userData: { worldtree: { sizeM: 52 } } });
      assert.deepStrictEqual(a.pos, [1.2346, 2, -3], 'position rounded to 4dp');
      assert.strictEqual(a.sizeM, 52, 'sizeM carried through');
      assert.deepStrictEqual(a.quat, [0, 0, 0, 1], 'identity quaternion defaults w to 1');
      var p = composePayload([{ name: 'a', position: { x: 0, y: 0, z: 0 }, quaternion: {}, scale: {} }]);
      assert.strictEqual(p.version, 1);
      assert.strictEqual(p.count, 1);
      assert.strictEqual(p.assets[0].scale[0], 1, 'missing scale defaults to 1');
      console.log('field-compose self-test: PASS — asset serialization + composition payload');
    }
    return;
  }

  // ── browser ────────────────────────────────────────────────────────────────
  var _panel = null, _scene = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[c]; }); }
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(m).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</b>'; } catch (e) {} }

  function mount(opts) {
    opts = opts || {};
    _scene = opts.scene || root.__earthRoot;
    root.FieldCompose = { open: open, close: close, payload: payload, selected: selected };
    mountButton();
    return root.FieldCompose;
  }

  // the top-level placed assets (a GLB scene's stamp lives on its root object)
  function placedAssets() {
    var out = [];
    if (!_scene) return out;
    try {
      _scene.traverse(function (obj) {
        if (obj.userData && obj.userData.isPlacedAsset && (obj.isGroup || obj.isObject3D)) {
          if (out.indexOf(obj) < 0) out.push(obj);
        }
      });
    } catch (e) {}
    return out;
  }

  function selected() {
    return placedAssets().filter(function (a) { return a.userData.__composeSelected; });
  }

  function payload() {
    var sel = selected();
    if (!sel.length) {
      var all = placedAssets();
      if (!all.length) return null;
      sel = all;                                   // nothing selected → compose everything
    }
    return composePayload(sel);
  }

  // ── UI ─────────────────────────────────────────────────────────────────────
  function open() {
    if (_panel) { close(); return; }
    _panel = document.createElement('div');
    _panel.id = 'compose-panel';
    _panel.setAttribute('data-tier', 'build');
    _panel.style.cssText = 'position:fixed;right:12px;top:180px;z-index:9360;width:min(260px,88vw);max-height:64vh;overflow:auto;'
      + 'background:rgba(8,14,26,.94);border:1px solid #58e6ff44;border-radius:12px;padding:10px 12px;'
      + 'color:#bfe9f5;font:11px ui-monospace,monospace;backdrop-filter:blur(10px);box-shadow:0 6px 24px rgba(0,0,0,.5)';
    _panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
      + '<span style="letter-spacing:.14em;color:#66e0ff;font-size:10px">◈ COMPOSE</span>'
      + '<span style="flex:1"></span><span id="comp-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div>'
      + '<div id="comp-list" style="font-size:9px;color:#5a8a9a;margin-bottom:8px">no placed assets</div>'
      + '<div style="display:flex;gap:6px;margin-bottom:6px">'
      + '<button id="comp-all" style="flex:1;padding:6px;border:1px solid #2a4a6a;border-radius:7px;background:rgba(255,255,255,.04);color:#bfe9f5;cursor:pointer;font:10px monospace">select all</button>'
      + '<button id="comp-none" style="flex:1;padding:6px;border:1px solid #2a4a6a;border-radius:7px;background:rgba(255,255,255,.04);color:#bfe9f5;cursor:pointer;font:10px monospace">none</button></div>'
      + '<button id="comp-mint" style="width:100%;padding:7px;border:1px solid #ffb56a55;border-radius:7px;background:rgba(255,181,106,.1);color:#ffb56a;cursor:pointer;font:600 11px monospace;margin-bottom:5px">⬡ MINT DREAMBALL (#5)</button>'
      + '<button id="comp-export" style="width:100%;padding:7px;border:1px solid #58e6ff44;border-radius:7px;background:rgba(88,230,255,.1);color:#66e0ff;cursor:pointer;font:600 11px monospace">⬡ EXPORT TO FORGE (#10)</button>'
      + '<div id="comp-out" style="margin-top:8px;font-size:8px;color:#4a6a8a;white-space:pre-wrap;word-break:break-all;max-height:24vh;overflow:auto"></div>';
    document.body.appendChild(_panel);
    _panel.querySelector('#comp-x').onclick = close;
    _panel.querySelector('#comp-all').onclick = function () { setAll(true); };
    _panel.querySelector('#comp-none').onclick = function () { setAll(false); };
    _panel.querySelector('#comp-mint').onclick = function () { post(PROPOSED_ENDPOINTS.mint, 'dreamball'); };
    _panel.querySelector('#comp-export').onclick = function () { post(PROPOSED_ENDPOINTS.export, 'forge'); };
    renderList();
  }

  function close() { if (_panel) { _panel.remove(); _panel = null; } }

  function setAll(sel) {
    placedAssets().forEach(function (a) { a.userData.__composeSelected = sel; });
    renderList();
  }

  function renderList() {
    var list = _panel && _panel.querySelector('#comp-list');
    if (!list) return;
    var assets = placedAssets();
    if (!assets.length) { list.textContent = 'no placed assets — drop some from the inventory first'; return; }
    var html = '';
    assets.forEach(function (a, i) {
      var on = a.userData.__composeSelected;
      var name = (a.name || (a.userData && a.userData.assetId) || 'asset ' + i).slice(0, 24);
      var sizeM = a.userData && a.userData.worldtree ? a.userData.worldtree.sizeM : null;
      html += '<div data-i="' + i + '" style="display:flex;align-items:center;gap:6px;padding:3px 6px;margin:2px 0;border:1px solid ' + (on ? '#58e6ff88' : '#2a4a6a') + ';border-radius:6px;cursor:pointer;background:' + (on ? 'rgba(88,230,255,.1)' : 'transparent') + '">'
        + '<span style="color:' + (on ? '#7fffd4' : '#5a8a9a') + '">' + (on ? '◉' : '○') + '</span>'
        + '<span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(name) + '</span>'
        + (sizeM != null ? '<span style="color:#4a6a8a;font-size:8px">' + sizeM + ' m</span>' : '')
        + '</div>';
    });
    list.innerHTML = html;
    list.querySelectorAll('[data-i]').forEach(function (row) {
      row.onclick = function () {
        var a = assets[+row.dataset.i];
        a.userData.__composeSelected = !a.userData.__composeSelected;
        renderList();
      };
    });
  }

  function post(url, what) {
    var p = payload();
    if (!p) { toast('◈ nothing to compose — place an asset first'); return; }
    toast('◈ ' + p.count + ' assets → ' + what + '…');
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(p)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok) { toast('◈ ' + what + ' accepted — ' + (j && j.dreamball && j.dreamball.id || j.scene_id || 'ok')); showPayload(p); }
        else { toast('◈ ' + what + ' endpoint not live yet (' + r.status + ') — payload captured below'); showPayload(p); }
      });
    }).catch(function () {
      toast('◈ ' + what + ' endpoint not live yet — payload captured below');
      showPayload(p);
    });
  }

  function showPayload(p) {
    var out = _panel && _panel.querySelector('#comp-out');
    if (out) out.textContent = JSON.stringify(p, null, 1);
  }

  function mountButton() {
    if (document.getElementById('compose-btn')) return;
    var b = document.createElement('button');
    b.id = 'compose-btn'; b.textContent = '◈ compose';
    b.setAttribute('data-tier', 'build');
    b.title = 'multi-select placed assets and mint/export them (x10 #5 + #10)';
    b.style.cssText = 'position:fixed;left:6px;bottom:350px;z-index:49;min-height:44px;display:flex;align-items:center;'
      + 'padding:0 12px;border:1px solid #6b4f2f;border-radius:9px;background:#1a140d;color:#ffd7a8;'
      + 'font:600 11px ui-monospace,monospace;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.5)';
    b.onclick = function () { open(); };
    document.body.appendChild(b);
  }

  // auto-boot
  var _tries = 0;
  (function boot() {
    if (root.__earthRoot) {
      mount({ scene: root.__earthRoot });
    } else if (_tries++ < 120) {
      setTimeout(boot, 500);
    }
  })();
})(typeof window !== 'undefined' ? window : globalThis);
