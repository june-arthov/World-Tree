/* field-beam-spawner.js — the BEAM / ANCHOR SPAWNER (x10 tool #8).
 *
 * The million-mile beam from REAL-SPACE-SCALE-AND-MILLION-MILE-BEAM.md, made real: give a
 * geolocation (lat, lon), and a beam is emitted straight up the surface normal — a pillar of light
 * from the ground with a glowing LEARNING NODE planted at the top. The same lat/lon always maps to
 * the same anchor (geolocation-keyed), so a beam is a shared, stable landmark, not a stray line.
 *
 *   BeamSpawner.emit(lat, lon, heightKm)  — plant a beam + learning node, returns the anchor key
 *   BeamSpawner.clear(key)                — pull one down
 *
 * Pure core (node-testable) carries the geodetic math; the browser half only draws. Node self-test:
 *   node public/dreamfield1/field-beam-spawner.js
 */
(function (root) {
  'use strict';

  var KM_PER_UNIT = 63.71;               // 1 field unit = 63.71 km (Earth radius 6371 / 100)
  var DEFAULT_HEIGHT_KM = 892;           // ≈ R × 0.14 — the Bali-hearth beam height
  var STORE_KEY = 'df1_beams';

  // ── pure (node-testable) ──────────────────────────────────────────────────
  // lat/lon → point on the globe at radius r. Longitude is NEGATED, matching index.html's ll()
  // so the beam lands on the same geolocation the rest of the field renders.
  function ll(lat, lon, r) {
    var la = lat * Math.PI / 180, lo = -lon * Math.PI / 180;
    return [r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), r * Math.cos(la) * Math.sin(lo)];
  }

  function norm(v) {
    var l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }

  // top of the beam: the surface point, up the (radial) normal by heightKm
  function beamTop(lat, lon, r, heightKm) {
    var p = ll(lat, lon, r), n = norm(p);
    var h = (heightKm || 0) / KM_PER_UNIT;
    return [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
  }

  // the shared-anchor key: same rounded geolocation → same beam (no duplicates)
  function anchorKey(lat, lon) {
    return (+lat).toFixed(3) + ',' + (+lon).toFixed(3);
  }

  var API = { ll: ll, norm: norm, beamTop: beamTop, anchorKey: anchorKey, KM_PER_UNIT: KM_PER_UNIT };

  // ── node self-test ─────────────────────────────────────────────────────────
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var x0 = ll(0, 0, 100);
      assert.ok(Math.abs(x0[0] - 100) < 1e-9 && Math.abs(x0[1]) < 1e-9 && Math.abs(x0[2]) < 1e-9, 'lat 0, lon 0 → +X at radius 100');
      var n = ll(90, 0, 100);
      assert.ok(Math.abs(n[0]) < 1e-9 && Math.abs(n[1] - 100) < 1e-9, 'lat 90 → north pole at +Y');
      var bali = ll(-8.525, 115.256, 100);
      assert.ok(Math.abs(Math.hypot(bali[0], bali[1], bali[2]) - 100) < 1e-9, 'Bali lands ON the globe (radius 100)');
      var top = beamTop(0, 0, 100, 892);
      assert.ok(Math.abs((top[0] - 100) - 892 / 63.71) < 1e-9, 'beam top rises 892 km ≈ 14 units up the normal');
      assert.strictEqual(anchorKey(-8.525001, 115.256), anchorKey(-8.525, 115.256), 'same geolocation → same key');
      assert.notStrictEqual(anchorKey(-8.525, 115.256), anchorKey(51.507, -0.128), 'different geolocations → different keys');
      console.log('field-beam-spawner self-test: PASS — geodetic math + shared-anchor keys');
    }
    return;
  }

  // ── browser ────────────────────────────────────────────────────────────────
  var _panel = null, _T = null, _scene = null, _R = 100;
  var _beams = {};                       // key → { group, top, node, lat, lon, heightKm }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[c]; }); }
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(m).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</b>'; } catch (e) {} }

  function mount(THREE, opts) {
    opts = opts || {};
    _T = THREE || root.THREE;
    _scene = opts.scene || root.__earthRoot;
    _R = opts.R || (root.__orreryRefs && root.__orreryRefs.R) || 100;
    if (!_T || !_scene) return null;
    root.BeamSpawner = { emit: emit, clear: clear, list: listKeys, open: open, close: close };
    restore();
    mountButton();
    return root.BeamSpawner;
  }

  // ── beam + learning node ──────────────────────────────────────────────────
  function emit(lat, lon, heightKm) {
    lat = +lat; lon = +lon; heightKm = +heightKm || DEFAULT_HEIGHT_KM;
    if (!isFinite(lat) || !isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) { toast('⚡ need a real lat/lon'); return null; }
    var key = anchorKey(lat, lon);
    if (_beams[key]) { refresh(key, lat, lon, heightKm); toast('⚡ anchor ' + key + ' re-lit'); return key; }

    var p = ll(lat, lon, _R), t = beamTop(lat, lon, _R, heightKm);
    var group = new _T.Group();
    group.name = 'beam-anchor:' + key;

    var P = new _T.Vector3(p[0], p[1], p[2]), T = new _T.Vector3(t[0], t[1], t[2]);
    // the pillar — amber, additive, faint
    var geo = new _T.BufferGeometry().setFromPoints([P, T]);
    var line = new _T.Line(geo, new _T.LineBasicMaterial({ color: 0xffb56a, transparent: true, opacity: 0.55, blending: _T.AdditiveBlending }));
    group.add(line);
    // the learning node — a small glowing seed at the top (the teaching planted there)
    var node = new _T.Mesh(new _T.SphereGeometry(_R * 0.012, 16, 16), new _T.MeshBasicMaterial({ color: 0xffd77e, transparent: true, opacity: 0.9, blending: _T.AdditiveBlending }));
    node.position.copy(T);
    node.userData = { kind: 'learning-node', lat: lat, lon: lon, heightKm: heightKm };
    group.add(node);
    // a soft glow halo around the node so it reads as a place, not a pixel
    var halo = new _T.Mesh(new _T.SphereGeometry(_R * 0.03, 16, 16), new _T.MeshBasicMaterial({ color: 0xffb56a, transparent: true, opacity: 0.25, blending: _T.AdditiveBlending }));
    halo.position.copy(T);
    group.add(halo);

    _scene.add(group);
    _beams[key] = { group: group, top: T, node: node, lat: lat, lon: lon, heightKm: heightKm };
    persist();
    toast('⚡ beam ' + key + ' · node planted ' + heightKm.toFixed(0) + ' km up');
    return key;
  }

  function refresh(key, lat, lon, heightKm) {
    var b = _beams[key]; if (!b) return;
    var t = beamTop(lat, lon, _R, heightKm);
    b.top.set(t[0], t[1], t[2]);
    b.node.position.copy(b.top);
    b.lat = lat; b.lon = lon; b.heightKm = heightKm;
    b.node.userData.heightKm = heightKm;
    persist();
  }

  function clear(key) {
    var b = _beams[key]; if (!b) return;
    try { _scene.remove(b.group); } catch (e) {}
    delete _beams[key];
    persist();
    toast('⚡ anchor ' + key + ' pulled down');
  }

  function listKeys() { return Object.keys(_beams); }

  // ── persistence (geolocation-keyed anchors survive reload) ────────────────
  function persist() {
    var arr = [];
    for (var k in _beams) { var b = _beams[k]; arr.push([b.lat, b.lon, b.heightKm]); }
    try { localStorage.setItem(STORE_KEY, JSON.stringify(arr)); } catch (e) {}
  }
  function restore() {
    var arr = [];
    try { arr = JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch (e) {}
    arr.forEach(function (b) { try { emit(b[0], b[1], b[2]); } catch (e) {} });
  }

  // ── UI ─────────────────────────────────────────────────────────────────────
  function open() {
    if (_panel) { close(); return; }
    _panel = document.createElement('div');
    _panel.id = 'beam-panel';
    _panel.setAttribute('data-tier', 'build');
    _panel.style.cssText = 'position:fixed;left:12px;top:120px;z-index:9360;width:min(260px,86vw);'
      + 'background:rgba(8,14,26,.94);border:1px solid #58e6ff44;border-radius:12px;padding:10px 12px;'
      + 'color:#bfe9f5;font:11px ui-monospace,monospace;backdrop-filter:blur(10px);box-shadow:0 6px 24px rgba(0,0,0,.5)';
    _panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
      + '<span style="letter-spacing:.14em;color:#ffb56a;font-size:10px">⚡ BEAM SPAWNER</span>'
      + '<span style="flex:1"></span><span id="beam-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div>'
      + '<div style="display:flex;gap:6px;margin-bottom:6px">'
      + '<input id="beam-lat" type="number" step="0.001" placeholder="lat" value="-8.525" style="flex:1;min-width:0;background:rgba(255,255,255,.06);border:1px solid #24405c;border-radius:7px;color:#bfe9f5;padding:7px;font:11px monospace">'
      + '<input id="beam-lon" type="number" step="0.001" placeholder="lon" value="115.256" style="flex:1;min-width:0;background:rgba(255,255,255,.06);border:1px solid #24405c;border-radius:7px;color:#bfe9f5;padding:7px;font:11px monospace"></div>'
      + '<div style="display:flex;gap:6px;margin-bottom:8px">'
      + '<input id="beam-h" type="number" step="1" placeholder="height km" value="892" style="flex:1;min-width:0;background:rgba(255,255,255,.06);border:1px solid #24405c;border-radius:7px;color:#bfe9f5;padding:7px;font:11px monospace">'
      + '<button id="beam-go" style="flex:1;padding:7px;border:1px solid #ffb56a55;border-radius:7px;background:rgba(255,181,106,.1);color:#ffb56a;cursor:pointer;font:600 11px monospace">EMIT</button></div>'
      + '<div id="beam-list" style="font-size:9px;color:#5a8a9a">no anchors planted</div>';
    document.body.appendChild(_panel);
    _panel.querySelector('#beam-x').onclick = close;
    _panel.querySelector('#beam-go').onclick = function () {
      var lat = _panel.querySelector('#beam-lat').value, lon = _panel.querySelector('#beam-lon').value, h = _panel.querySelector('#beam-h').value;
      emit(lat, lon, h); renderList();
    };
    renderList();
  }

  function close() { if (_panel) { _panel.remove(); _panel = null; } }

  function renderList() {
    var list = _panel && _panel.querySelector('#beam-list');
    if (!list) return;
    var keys = listKeys();
    if (!keys.length) { list.textContent = 'no anchors planted'; return; }
    var html = '';
    keys.forEach(function (k) {
      var b = _beams[k];
      html += '<div style="display:flex;align-items:center;gap:6px;padding:4px 6px;margin:3px 0;border:1px solid #2a4a6a;border-radius:7px">'
        + '<span style="flex:1">' + esc(k) + ' · ' + (+b.heightKm).toFixed(0) + ' km</span>'
        + '<span data-k="' + esc(k) + '" style="cursor:pointer;color:#ff7a7a;font-size:11px">✕</span></div>';
    });
    list.innerHTML = html;
    list.querySelectorAll('[data-k]').forEach(function (x) {
      x.onclick = function () { clear(x.dataset.k); renderList(); };
    });
  }

  function mountButton() {
    if (document.getElementById('beam-btn')) return;
    var b = document.createElement('button');
    b.id = 'beam-btn'; b.textContent = '⚡ beam';
    b.setAttribute('data-tier', 'build');
    b.title = 'plant a beam + learning node at a geolocation (x10 tool #8)';
    b.style.cssText = 'position:fixed;left:6px;bottom:200px;z-index:49;min-height:44px;display:flex;align-items:center;'
      + 'padding:0 12px;border:1px solid #6b4f2f;border-radius:9px;background:#1a140d;color:#ffd7a8;'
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
