/* field-inventory-deck.js — the INVENTORY DECK (tool #1) + CROSSHAIR DROP (tool #2).
 *
 * Lists the published GLB scenes (/api/scenes) as a floating deck, and places one in
 * space at your crosshair — the "load in and place, somewhere in space" verb from the
 * x10 tools. Every placed asset is sized through autoScale (UNIVERSAL-ASSET-SCALE.md)
 * and stamped with userData.worldtree so the Scale Card can speak its truth.
 *
 *   InventoryDeck.open()     — fetch + show the deck
 *   InventoryDeck.place(id)  — load a scene's GLB and drop it in front of the camera
 *
 * Family heuristic (automated "to context"): a scene's true size picks its family, and
 * the family picks the default scale mode — tiny → character, small → ship, km-scale → island.
 * Node self-test: `node public/dreamfield1/field-inventory-deck.js`
 */
(function (root) {
  'use strict';

  var SCENES_URL = '/api/scenes';
  var DROP_DIST = 20;                  // units in front of the camera to drop

  // ── pure (node-testable) ──────────────────────────────────────────────────
  // sizeM (true metres) → family, by size alone — the automation the user asked for
  function familyForSize(sizeM) {
    var d = +sizeM;
    if (!isFinite(d) || d <= 0) return 'ship';
    if (d < 10) return 'character';      // metres — a person / headset
    if (d < 500) return 'ship';          // tens of metres — a vessel
    return 'island';                     // km-scale — a world you fly around
  }

  // a point `dist` units from `pos` toward `look` (the crosshair drop), pure array math
  function dropPoint(pos, look, dist) {
    var dx = look[0] - pos[0], dy = look[1] - pos[1], dz = look[2] - pos[2];
    var l = Math.hypot(dx, dy, dz) || 1;
    var d = dist != null ? dist : DROP_DIST;
    return [pos[0] + dx / l * d, pos[1] + dy / l * d, pos[2] + dz / l * d];
  }

  var API = { familyForSize: familyForSize, dropPoint: dropPoint, SCENES_URL: SCENES_URL };

  // ── node self-test ─────────────────────────────────────────────────────────
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(familyForSize(0.7), 'character', 'a 0.7 m thing is a character');
      assert.strictEqual(familyForSize(52), 'ship', 'a 52 m thing is a ship');
      assert.strictEqual(familyForSize(20000), 'island', 'a 20 km thing is an island');
      assert.strictEqual(familyForSize(NaN), 'ship', 'an unknown size falls back to ship, not NaN');
      var p = dropPoint([0, 0, 0], [0, 0, 10], 20);
      assert.deepStrictEqual(p, [0, 0, 20], 'drop 20 units toward +Z');
      var p2 = dropPoint([0, 0, 0], [0, 0, 0], 20);
      assert.ok(p2.every(isFinite), 'a zero look vector still drops somewhere finite');
      console.log('field-inventory-deck self-test: PASS — family heuristic + crosshair drop point');
    }
    return;
  }

  // ── browser ────────────────────────────────────────────────────────────────
  var _panel = null, _T = null, _cam = null, _scene = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(m).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</b>'; } catch (e) {} }

  function mount(THREE, opts) {
    opts = opts || {};
    _T = THREE || root.THREE;
    _cam = opts.camera || root.__dfCam;
    _scene = opts.scene || root.__earthRoot;
    if (!_T || !_cam || !_scene) return null;
    root.InventoryDeck = { open: open, place: place, close: close, isOpen: isOpen };
    mountButton();
    return root.InventoryDeck;
  }

  function isOpen() { return !!_panel; }

  function close() { if (_panel) { _panel.remove(); _panel = null; } }

  function open() {
    if (_panel) { close(); return; }
    _panel = document.createElement('div');
    _panel.id = 'inventory-deck';
    _panel.style.cssText = 'position:fixed;left:12px;top:12px;z-index:9350;width:min(260px,80vw);max-height:70vh;overflow:auto;'
      + 'background:rgba(8,14,26,.94);border:1px solid #58e6ff44;border-radius:12px;padding:10px 12px;'
      + 'color:#bfe9f5;font:11px ui-monospace,monospace;backdrop-filter:blur(10px);box-shadow:0 6px 24px rgba(0,0,0,.5)';
    _panel.innerHTML = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
      + '<span style="letter-spacing:.14em;color:#66e0ff;font-size:10px">◈ INVENTORY</span>'
      + '<span style="flex:1"></span><span id="inv-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div>'
      + '<div id="inv-list" style="font-size:9px;color:#5a8a9a">loading the vault…</div>';
    document.body.appendChild(_panel);
    _panel.querySelector('#inv-x').onclick = close;
    fetchScenes();
  }

  function fetchScenes() {
    fetch(SCENES_URL).then(function (r) { return r.json(); }).then(function (j) {
      renderList((j && j.scenes) || []);
    }).catch(function () {
      renderList([]);
    });
  }

  function renderList(scenes) {
    var list = _panel && _panel.querySelector('#inv-list');
    if (!list) return;
    if (!scenes.length) { list.textContent = 'vault empty or unreachable'; return; }
    var html = '';
    scenes.slice(0, 24).forEach(function (s) {
      var name = (s.name || s.id || 'scene').slice(0, 28);
      var size = s.stats && s.stats.size ? s.stats.size : (s.size ? Math.round(s.size / 1e6 * 10) / 10 + ' MB' : '');
      html += '<div class="inv-row" data-id="' + esc(s.id) + '" data-url="' + esc(s.glb_url || s.url || '/scenes/' + s.id + '/scene.glb') + '" '
        + 'style="display:flex;align-items:center;gap:8px;padding:5px 6px;margin:3px 0;border:1px solid #2a4a6a;border-radius:8px;cursor:pointer;transition:background .12s">'
        + '<span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(name) + '</span>'
        + '<span style="color:#4a6a8a;font-size:8px">' + esc(size) + '</span></div>';
    });
    list.innerHTML = html;
    list.querySelectorAll('.inv-row').forEach(function (row) {
      row.onmouseover = function () { row.style.background = 'rgba(88,230,255,.08)'; };
      row.onmouseout = function () { row.style.background = 'transparent'; };
      row.onclick = function () { place(row.dataset.id, row.dataset.url); };
    });
  }

  function place(id, url) {
    if (!_T.GLTFLoader) { toast('◈ no GLB loader here'); return; }
    toast('◈ loading ' + id.slice(0, 12) + '…');
    var loader = new _T.GLTFLoader();
    try { if (root.MeshoptDecoder && loader.setMeshoptDecoder) loader.setMeshoptDecoder(root.MeshoptDecoder); } catch (e) {}
    loader.load(url, function (gltf) {
      var obj = gltf.scene || (gltf.scenes && gltf.scenes[0]);
      if (!obj) { toast('◈ empty scene'); return; }
      // true size in metres (glTF) → family → autoScale → drawn size
      var box = new _T.Box3().setFromObject(obj);
      var sz = box.getSize(new _T.Vector3());
      var sizeM = Math.max(sz.x, sz.y, sz.z) || 1;
      var family = familyForSize(sizeM);
      var drawnU = sizeM / 63710;   // honest true scale (observer) as the default
      if (root.FieldLexicon && root.FieldLexicon.autoScale) {
        drawnU = root.FieldLexicon.autoScale(sizeM, 'observer', { family: family }).drawnU;
      }
      obj.scale.setScalar(drawnU / sizeM);
      var c = box.getCenter(new _T.Vector3());
      obj.position.sub(c.clone().multiplyScalar(obj.scale.x));  // center it
      // stamp the truth for the Scale Card
      obj.userData.worldtree = { sizeM: sizeM, metersPerUnit: 1, family: family, stamped: true };
      obj.userData.isPlacedAsset = true;
      obj.userData.assetId = id;
      // crosshair drop: 20 units in front of the camera, facing you
      var cp = new _T.Vector3(), lp = new _T.Vector3();
      _cam.getWorldPosition(cp); _cam.getWorldDirection(lp);
      var drop = dropPoint([cp.x, cp.y, cp.z], [cp.x + lp.x, cp.y + lp.y, cp.z + lp.z], DROP_DIST);
      obj.position.add(new _T.Vector3(drop[0], drop[1], drop[2]));
      obj.lookAt(cp);
      _scene.add(obj);
      toast('◈ placed ' + (id || 'scene').slice(0, 12) + ' · ' + sizeM.toFixed(1) + ' m true · ' + family);
      if (root.ScaleCard && root.ScaleCard.show) {
        try { root.ScaleCard.show(obj, { name: id.slice(0, 12), realm: 'observer', family: family }); } catch (e) {}
      }
    }, undefined, function (err) {
      toast('◈ could not load ' + id.slice(0, 12) + ' — ' + ((err && err.message) || 'unknown'));
    });
  }

  function mountButton() {
    if (document.getElementById('inv-deck-btn')) return;
    var b = document.createElement('button');
    b.id = 'inv-deck-btn'; b.textContent = '◈ inventory';
    b.setAttribute('data-tier', 'build');   // dev tool — hidden in cinema/play, shown in build
    b.title = 'load a published scene and place it in space (tool #1 + #2)';
    b.style.cssText = 'position:fixed;left:6px;bottom:150px;z-index:49;min-height:44px;display:flex;align-items:center;'
      + 'padding:0 12px;border:1px solid #2f5b6b;border-radius:9px;background:#0d1a2a;color:#bfe6ff;'
      + 'font:600 11px ui-monospace,monospace;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.5)';
    b.onclick = function () { open(); };
    document.body.appendChild(b);
  }

  // auto-boot: wait for THREE + camera + earthRoot, then mount (the deck is a library surface)
  var _tries = 0;
  (function boot() {
    if (root.THREE && root.__dfCam && root.__earthRoot) {
      mount(root.THREE, { camera: root.__dfCam, scene: root.__earthRoot });
    } else if (_tries++ < 120) {
      setTimeout(boot, 500);
    }
  })();
})(typeof window !== 'undefined' ? window : globalThis);
