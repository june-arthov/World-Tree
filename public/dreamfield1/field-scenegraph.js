/* field-scenegraph.js — the SCENE-GRAPH INSPECTOR (dev feature).
 *
 * Visualises the "tensor layers" of the hierarchy: every node's PIVOT (its local origin), its
 * CENTER OF MASS (bounding-box centre), the offset between them, the parent→child tree, and the
 * nearest-neighbour PROXIMITY graph. Layered (like the onion panel) so each layer is a stack you
 * toggle on/off; parameterised (max depth, misalignment threshold, proximity radius, root); and
 * "load into" — you can inspect any subtree by name, not just the whole field.
 *
 * The misalignment report is the point: a node whose content sits far from its own pivot is the
 * exact class of bug that flung the head-rig to 95,000 units — the pivot is where the parented
 * system THINKS it is, the centre of mass is where it actually IS.
 *
 *   SceneGraph.mount({ THREE, scene })   → api
 *   SceneGraph.inspect('earthRoot')      → load a subtree (name, object, or null = scene root)
 *   SceneGraph.setLayer('com', false)    → toggle a layer
 *   SceneGraph.refresh()                 → re-walk (after the scene changes)
 *   SceneGraph.report()                  → nodes whose pivot↔COM offset exceeds the threshold
 *
 * Pure core (misaligned / proximityPairs / summary) is node-testable.
 * Node self-test: `node public/dreamfield1/field-scenegraph.js`
 */
(function (root) {
  'use strict';

  function dist(p, q) {
    var dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  // ── pure (node-testable) ──────────────────────────────────────────────────
  // nodes: flat array of { name, type, depth, worldPos:[x,y,z], com:[x,y,z], size:[x,y,z], pivotToCom }
  function misaligned(nodes, threshold) {
    var t = threshold != null ? threshold : 10;
    return (nodes || []).filter(function (n) { return n.pivotToCom > t; })
      .sort(function (a, b) { return b.pivotToCom - a.pivotToCom; });
  }
  function proximityPairs(nodes, radius) {
    var r = radius != null ? radius : 50, out = [];
    for (var i = 0; i < nodes.length; i++) for (var j = i + 1; j < nodes.length; j++) {
      var d = dist(nodes[i].worldPos, nodes[j].worldPos);
      if (d <= r) out.push({ a: nodes[i].name, b: nodes[j].name, dist: d });
    }
    return out.sort(function (x, y) { return x.dist - y.dist; });
  }
  function summary(nodes) {
    var byType = {}, deepest = 0;
    (nodes || []).forEach(function (n) {
      byType[n.type] = (byType[n.type] || 0) + 1;
      if (n.depth > deepest) deepest = n.depth;
    });
    return { total: (nodes || []).length, deepest: deepest, byType: byType };
  }

  var API = { misaligned: misaligned, proximityPairs: proximityPairs, summary: summary };

  // ── node self-test ─────────────────────────────────────────────────────────
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var nodes = [
        { name: 'root',    type: 'Group',    depth: 0, worldPos: [0, 0, 0], com: [0, 0, 0], pivotToCom: 0 },
        { name: 'ship',    type: 'Group',    depth: 1, worldPos: [10, 0, 0], com: [10, 0, 0], pivotToCom: 0 },
        { name: 'payload', type: 'Mesh',     depth: 2, worldPos: [30, 0, 0], com: [75, 0, 0], pivotToCom: 45 },  // content 45 units off its pivot
        { name: 'beacon',  type: 'Mesh',     depth: 2, worldPos: [12, 0, 0], com: [12, 0, 0], pivotToCom: 0 }
      ];
      var m = misaligned(nodes, 10);
      assert.strictEqual(m.length, 1, 'one node is misaligned past threshold');
      assert.strictEqual(m[0].name, 'payload', 'and it is the payload');
      var p = proximityPairs(nodes, 5);
      assert.ok(p.length >= 1, 'beacon is within 5 units of ship');
      assert.strictEqual(p[0].b, 'beacon', 'nearest pair is ship↔beacon');
      assert.strictEqual(summary(nodes).total, 4, 'summary counts all nodes');
      assert.strictEqual(summary(nodes).deepest, 2, 'and the deepest depth');
      console.log('field-scenegraph self-test: PASS — misalignment + proximity + summary');
    }
    return;
  }

  // ── browser ────────────────────────────────────────────────────────────────
  var _T = null, _scene = null, _root = null, _nodes = [], _helpers = [], _panel = null, _treeEl = null;
  var _layers = { pivots: true, com: true, bounds: false, links: true, proximity: false };
  var _opts = { maxDepth: 6, comThreshold: 10, proximityRadius: 50 };

  function mount(THREE, opts) {
    _T = THREE || root.THREE;
    opts = opts || {};
    _scene = opts.scene || root.__earthRoot || root.scene;
    if (!_T || !_scene) return null;
    root.SceneGraph = {
      inspect: inspect, refresh: refresh, setLayer: setLayer,
      report: report, close: close, nodes: function () { return _nodes; }
    };
    mountPanel();
    inspect(null);
    return root.SceneGraph;
  }

  function inspect(target) {
    if (target == null) _root = _scene;
    else if (typeof target === 'string') {
      _root = null;
      _scene.traverse(function (o) { if (!_root && o.name === target) _root = o; });
      if (!_root) _root = _scene;
    } else _root = target;
    refresh();
  }

  function walk() {
    _scene.updateMatrixWorld(true);
    _nodes = [];
    var T = _T, cap = 600;
    (function visit(obj, depth) {
      if (depth > _opts.maxDepth || _nodes.length >= cap) return;
      var wp = new T.Vector3(); obj.getWorldPosition(wp);
      var box = new T.Box3().setFromObject(obj);
      var sz, com, pivotToCom;
      if (box.isEmpty()) {
        // no geometry (empty group, camera, light) — its content IS its pivot, so it is never
        // "misaligned". (An empty Box3.getCenter() returns the origin, which would falsely flag
        // every empty node at a distance from the origin as a tensor misalignment.)
        sz = [0, 0, 0]; com = [wp.x, wp.y, wp.z]; pivotToCom = 0;
      } else {
        var s = box.getSize(new T.Vector3());
        var cc = box.getCenter(new T.Vector3());
        sz = [s.x, s.y, s.z]; com = [cc.x, cc.y, cc.z];
        pivotToCom = wp.distanceTo(cc);
      }
      _nodes.push({
        name: obj.name || ('<' + obj.type + '>'),
        type: obj.type,
        depth: depth,
        childCount: obj.children.length,
        worldPos: [wp.x, wp.y, wp.z],
        com: com,
        size: sz,
        pivotToCom: pivotToCom,
        obj: obj
      });
      obj.children.forEach(function (c) { visit(c, depth + 1); });
    })(_root, 0);
  }

  function clearHelpers() {
    _helpers.forEach(function (h) { if (h.parent) h.parent.remove(h); if (h.dispose) h.dispose(); });
    _helpers = [];
  }

  function marker(pos, color, size) {
    var m = new _T.Mesh(new _T.SphereGeometry(size || 0.25, 6, 6),
      new _T.MeshBasicMaterial({ color: color, depthTest: false, transparent: true, opacity: 0.85 }));
    m.position.set(pos[0], pos[1], pos[2]);
    m.renderOrder = 999;
    _scene.add(m); _helpers.push(m);
    return m;
  }
  function line(a, b, color) {
    var g = new _T.BufferGeometry().setFromPoints([
      new _T.Vector3(a[0], a[1], a[2]), new _T.Vector3(b[0], b[1], b[2])
    ]);
    var l = new _T.Line(g, new _T.LineBasicMaterial({ color: color, depthTest: false, transparent: true, opacity: 0.5 }));
    l.renderOrder = 998; _scene.add(l); _helpers.push(l);
    return l;
  }

  function renderLayers() {
    clearHelpers();
    var i, n, p;
    if (_layers.pivots) for (i = 0; i < _nodes.length; i++) { n = _nodes[i]; marker(n.worldPos, n.pivotToCom > _opts.comThreshold ? 0xff4455 : 0x58e6ff, 0.22); }
    if (_layers.com) for (i = 0; i < _nodes.length; i++) { n = _nodes[i]; if (n.pivotToCom > 0.01) marker(n.com, 0xffd970, 0.3); }
    if (_layers.bounds) for (i = 0; i < _nodes.length; i++) {
      n = _nodes[i];
      var bh = new _T.BoxHelper(n.obj, n.pivotToCom > _opts.comThreshold ? 0xff4455 : 0x4488ff);
      _scene.add(bh); _helpers.push(bh);
    }
    if (_layers.links) for (i = 0; i < _nodes.length; i++) {
      n = _nodes[i];
      n.obj.children.forEach(function (c) {
        var cw = new _T.Vector3(); c.getWorldPosition(cw);
        line(n.worldPos, [cw.x, cw.y, cw.z], 0x2a6c9a);
      });
    }
    if (_layers.proximity) {
      var pairs = proximityPairs(_nodes, _opts.proximityRadius);
      pairs.slice(0, 200).forEach(function (p) {
        var a = _nodes.filter(function (x) { return x.name === p.a; })[0];
        var b = _nodes.filter(function (x) { return x.name === p.b; })[0];
        if (a && b) line(a.worldPos, b.worldPos, 0x88ff88);
      });
    }
    renderTree();
    renderStats();
  }

  function refresh() { walk(); renderLayers(); }

  function setLayer(name, on) { if (name in _layers) { _layers[name] = !!on; renderLayers(); } return _layers; }

  function report() {
    var m = misaligned(_nodes, _opts.comThreshold);
    return m.map(function (n) {
      return { name: n.name, depth: n.depth, offset: +n.pivotToCom.toFixed(1), size: n.size.map(function (v) { return +v.toFixed(1); }) };
    });
  }

  // ── panel ──
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function mountPanel() {
    if (document.getElementById('sg-panel')) return;
    _panel = document.createElement('div');
    _panel.id = 'sg-panel';
    _panel.setAttribute('data-tier', 'dreamer');   // full-access dev tool — only shown at the dreamer layer
    _panel.style.cssText = 'position:fixed;left:12px;top:120px;z-index:9380;width:min(300px,88vw);max-height:64vh;overflow:auto;'
      + 'background:rgba(6,10,18,.94);border:1px solid #58e6ff44;border-radius:12px;padding:10px 12px;'
      + 'color:#bfe9f5;font:10px ui-monospace,monospace;backdrop-filter:blur(10px);box-shadow:0 6px 24px rgba(0,0,0,.5)';
    var html = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
      + '<span style="letter-spacing:.14em;color:#66e0ff;font-size:10px">⌘ SCENE GRAPH</span>'
      + '<span style="flex:1"></span><span id="sg-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div>'
      + '<div style="display:flex;gap:4px;margin-bottom:8px;flex-wrap:wrap">'
      + layerBtn('pivots', 'pivots') + layerBtn('com', 'com') + layerBtn('bounds', 'bounds') + layerBtn('links', 'links') + layerBtn('proximity', 'near') + '</div>'
      + '<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">'
      + '<input id="sg-root" placeholder="earthRoot" style="flex:1;background:rgba(255,255,255,.05);border:1px solid #24405c;border-radius:6px;color:#bfe9f5;padding:4px 6px;font:9px monospace">'
      + '<button id="sg-go" style="padding:4px 8px;border:1px solid #24405c;border-radius:6px;background:rgba(88,230,255,.1);color:#66e0ff;cursor:pointer;font:9px monospace">load</button></div>'
      + '<div style="display:flex;gap:6px;margin-bottom:6px;align-items:center">'
      + '<span style="color:#5a8a9a;font-size:8px">depth</span><input id="sg-depth" type="range" min="1" max="12" value="' + _opts.maxDepth + '" style="flex:1">'
      + '<span id="sg-depth-v" style="font-size:8px;color:#5a8a9a">' + _opts.maxDepth + '</span></div>'
      + '<div id="sg-stats" style="font-size:8px;color:#5a8a9a;margin-bottom:6px"></div>'
      + '<div id="sg-tree" style="font-size:9px;line-height:1.5"></div>';
    _panel.innerHTML = html;
    document.body.appendChild(_panel);
    _treeEl = document.getElementById('sg-tree');

    _panel.querySelector('#sg-x').onclick = close;
    _panel.querySelector('#sg-go').onclick = function () { inspect(document.getElementById('sg-root').value.trim() || null); };
    _panel.querySelector('#sg-depth').oninput = function () {
      _opts.maxDepth = +this.value; document.getElementById('sg-depth-v').textContent = _opts.maxDepth; refresh();
    };
    _panel.querySelectorAll('button[data-layer]').forEach(function (b) {
      b.onclick = function () { var on = !_layers[b.dataset.layer]; setLayer(b.dataset.layer, on); b.style.background = on ? 'rgba(88,230,255,.25)' : 'rgba(255,255,255,.05)'; };
    });
  }

  function layerBtn(layer, label) {
    return '<button data-layer="' + layer + '" style="padding:3px 7px;border:1px solid #24405c;border-radius:6px;background:rgba(255,255,255,.05);color:#bfe9f5;cursor:pointer;font:8px monospace">' + label + '</button>';
  }

  function renderStats() {
    var s = summary(_nodes);
    var m = misaligned(_nodes, _opts.comThreshold);
    var el = document.getElementById('sg-stats');
    if (el) el.textContent = 'nodes ' + s.total + ' · depth ' + s.deepest + ' · misaligned ' + m.length + ' (>' + _opts.comThreshold + 'u)';
  }

  function renderTree() {
    if (!_treeEl) return;
    var html = '';
    _nodes.forEach(function (n) {
      var flag = n.pivotToCom > _opts.comThreshold;
      var pad = new Array(n.depth * 2 + 1).join('·');
      html += '<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:' + (flag ? '#ff6b7a' : '#8fb7cf') + '">'
        + esc(pad + n.name) + ' <span style="color:#4a6a8a">' + n.type + '</span>'
        + (n.pivotToCom > 0.01 ? ' <span style="color:' + (flag ? '#ff6b7a' : '#5a8a9a') + '">↔' + n.pivotToCom.toFixed(1) + 'u</span>' : '')
        + '</div>';
    });
    _treeEl.innerHTML = html;
  }

  function close() { clearHelpers(); if (_panel) { _panel.remove(); _panel = null; } }

  // auto-boot
  var _tries = 0;
  (function boot() {
    if (root.THREE && (root.__earthRoot || root.scene)) { mount(root.THREE, { scene: root.__earthRoot || root.scene }); }
    else if (_tries++ < 120) { setTimeout(boot, 500); }
  })();
})(typeof window !== 'undefined' ? window : globalThis);
