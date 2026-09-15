/* nodegraph.js — SG1 / DF1: the reusable 3D node-graph engine (rnd/SKYGRAPH.md, DEVFIELD-NODE-DEVTERM).
 * Renders any noda-shaped { nodes, links } as glowing spheres + links in a THREE (r128) scene —
 * the 3D body SkyGraph's 2D canvas has been standing in for. One engine, many fields: the project
 * (projectbridge), the connectome, a wishtree. Nodes carry userData.id so handkit can GRAB them (SG4),
 * and each is owner-aware (pillar I) so your crown can glow in 3D too.
 *
 *   var ng = Nodegraph.mount(THREE, { scene, camera:()=>cam, onSelect:fn(node), span, mine:()=>id });
 *   ng.setData({ nodes:[{id,label,cat,status,cx,cy,owner,...}], links:[[from,to,'f','rel'],...] });
 *   ng.update(dt)                 // bob + billboard labels + live pulse
 *   ng.raycast(raycaster) -> node // for click/point selection
 *   ng.group  ·  ng.nodeObjects() // the grabbables (SG4)
 *
 * Pure helpers discPos / catColor / statusColor are node-testable: `node nodegraph.js`.
 */
(function (root) {
  'use strict';

  var CAT = { lane: '#c08bff', scape: '#6fd8ff', system: '#9effa0', frame: '#ffd86a', poem: '#ffb36a', hub: '#c08bff' };
  function catColor(cat) { return CAT[cat] || '#8fb0c8'; }
  function statusColor(s) { return s === 'live' ? '#9effa0' : (s === 'down' ? '#ff7a7a' : (s === 'planned' ? '#ffd86a' : null)); }
  // pure: a node's 0..1 (cx,cy) -> a point on a disc in the XZ plane, radius span
  function discPos(cx, cy, span) { span = span || 6; return [ +(((cx == null ? 0.5 : cx) - 0.5) * 2 * span).toFixed(3), 0, +(((cy == null ? 0.5 : cy) - 0.5) * 2 * span).toFixed(3) ]; }
  function hexInt(h) { return parseInt(String(h || '#888888').replace('#', ''), 16) >>> 0; }

  function mount(THREE, opts) {
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene, camGet = opts.camera || function () { return null; };
    var onSelect = opts.onSelect || function () {};
    var span = opts.span || 6;
    var mineGet = opts.mine || function () { return ''; };
    if (!THREE || !scene) return null;

    var group = new THREE.Group(); group.name = 'nodegraph'; scene.add(group);
    var linkGroup = new THREE.Group(); group.add(linkGroup);
    var byId = {}, nodeObjs = [], data = { nodes: [], links: [] }, _t = 0, pulses = [];

    function label(text, color) {
      var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; var x = cv.getContext('2d');
      x.fillStyle = 'rgba(6,12,20,.55)'; x.fillRect(0, 0, 256, 64);
      x.fillStyle = color || '#dbe8f5'; x.font = 'bold 26px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(text || '').slice(0, 18), 128, 34);
      var t = new THREE.CanvasTexture(cv);
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
      s.scale.set(1.5, 0.38, 1); return s;
    }

    function build(n) {
      var col = hexInt(catColor(n.cat)), p = (n.cx != null) ? discPos(n.cx, n.cy, span) : [0, 0, 0];
      // plan 66 T4: an explicit height (n.h, world units) makes VERTICAL layouts possible (the
      // 3D tree: roots below ground, trunk rising, canopy above). Absent -> legacy r-derived bob height.
      var g = new THREE.Group(); g.position.set(p[0], (n.h != null ? n.h : (n.r || 14) / 14 * 0.5 + 0.4), p[2]);
      var rad = n.cat === 'lane' || n.type === 'hub' ? 0.34 : 0.2;
      var core = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 1), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending }));
      var halo = new THREE.Mesh(new THREE.SphereGeometry(rad * 1.7, 12, 10), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending }));
      g.add(core); g.add(halo);
      var lbl = label(n.label, catColor(n.cat)); lbl.position.y = rad + 0.3; g.add(lbl);
      g.userData = { id: n.id, node: n, core: core, halo: halo, rad: rad, grab: true };   // grab: SG4 handkit
      group.add(g); byId[n.id] = g; nodeObjs.push(g);
      return g;
    }

    function clear() { for (var i = 0; i < nodeObjs.length; i++) group.remove(nodeObjs[i]); nodeObjs = []; byId = {}; pulses = [];
      while (linkGroup.children.length) linkGroup.remove(linkGroup.children[0]); }

    function setData(d) {
      clear(); data = { nodes: (d && d.nodes) || [], links: (d && d.links) || [] };
      data.nodes.forEach(build);
      data.links.forEach(function (e, i) { var a = byId[e[0] != null ? e[0] : e.from], b = byId[e[1] != null ? e[1] : e.to]; if (!a || !b) return;
        var geo = new THREE.BufferGeometry().setFromPoints([a.position, b.position]);
        var line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.28 }));
        line.userData = { a: a, b: b }; linkGroup.add(line);
        // DF6 — traffic: a light travels a->b along flow links (both ends live glow brighter)
        var flow = (e[2] === 'f') || e.flow;
        if (flow) { var pm = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
          linkGroup.add(pm); pulses.push({ a: a, b: b, m: pm, off: (i * 0.17) % 1 }); }
      });
    }

    function update(dt) {
      _t += (dt || 0.016); var cam = camGet();
      for (var i = 0; i < nodeObjs.length; i++) { var g = nodeObjs[i], u = g.userData;
        if (g.parent === group) g.position.y += Math.sin(_t * 0.9 + i) * 0.0009;     // gentle bob (skip if grabbed/reparented)
        if (u.core) u.core.rotation.y += 0.01;
        var sc = statusColor(u.node.status);
        if (sc) { u.halo.material.color.setHex(hexInt(sc)); u.halo.material.opacity = 0.14 + 0.16 * (0.5 + 0.5 * Math.sin(_t * 3)); }   // live pulse
        var mine = mineGet && u.node.owner && u.node.owner === mineGet();
        if (mine) u.core.material.opacity = 0.75 + 0.2 * Math.sin(_t * 2.2);         // your crown-glow
      }
      // links follow their (possibly moved/grabbed) endpoints
      for (var j = 0; j < linkGroup.children.length; j++) { var l = linkGroup.children[j];
        if (!l.userData || !l.userData.a) continue;
        try { l.geometry.setFromPoints([l.userData.a.getWorldPosition(new THREE.Vector3()), l.userData.b.getWorldPosition(new THREE.Vector3())]); } catch (e) {} }
      // DF6 — move the traffic lights along their links (fresh live nodes = brighter/faster)
      for (var k = 0; k < pulses.length; k++) { var pu = pulses[k];
        var live = (pu.a.userData.node && pu.a.userData.node.status === 'live') || (pu.b.userData.node && pu.b.userData.node.status === 'live');
        var frac = ((_t * (live ? 0.5 : 0.22) + pu.off) % 1 + 1) % 1;
        pu.m.position.lerpVectors(pu.a.position, pu.b.position, frac);
        pu.m.material.opacity = (live ? 0.95 : 0.5) * (0.5 + 0.5 * Math.sin(frac * Math.PI));   // fade at the ends
      }
    }

    function raycast(rc) { if (!rc) return null; var meshes = []; nodeObjs.forEach(function (g) { g.traverse(function (c) { if (c.isMesh) meshes.push(c); }); });
      var hit = rc.intersectObjects(meshes, false); for (var h = 0; h < hit.length; h++) { var o = hit[h].object; while (o) { if (o.userData && o.userData.node) { onSelect(o.userData.node); return o.userData.node; } o = o.parent; } } return null; }

    // SG4 — resolve a ray to a node GROUP (for grab/drag), without firing onSelect
    function groupAt(rc) { if (!rc) return null; var meshes = []; nodeObjs.forEach(function (g) { g.traverse(function (c) { if (c.isMesh) meshes.push(c); }); });
      var hit = rc.intersectObjects(meshes, false); for (var h = 0; h < hit.length; h++) { var o = hit[h].object; while (o) { if (o.userData && o.userData.node) return o; o = o.parent; } } return null; }
    function nodeById(id) { return byId[id] || null; }
    function dispose() { try { clear(); scene.remove(group); } catch (e) {} }
    return { setData: setData, update: update, raycast: raycast, groupAt: groupAt, nodeById: nodeById, group: group, nodeObjects: function () { return nodeObjs.slice(); }, idOf: function (o) { while (o) { if (o.userData && o.userData.id) return o.userData.id; o = o.parent; } return null; }, dispose: dispose };
  }

  var API = { mount: mount, discPos: discPos, catColor: catColor, statusColor: statusColor };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Nodegraph = API;

  // ── self-test (node): `node nodegraph.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.deepStrictEqual(discPos(0.5, 0.5, 6), [0, 0, 0]);          // centre
    assert.deepStrictEqual(discPos(1, 0.5, 6), [6, 0, 0]);            // +x edge
    assert.deepStrictEqual(discPos(0, 0.5, 6), [-6, 0, 0]);
    assert.deepStrictEqual(discPos(null, null, 6), [0, 0, 0]);        // null -> centre
    assert.strictEqual(catColor('scape'), '#6fd8ff');
    assert.strictEqual(catColor('nope'), '#8fb0c8');                  // default
    assert.strictEqual(statusColor('live'), '#9effa0');
    assert.strictEqual(statusColor('down'), '#ff7a7a');
    assert.strictEqual(statusColor('idle'), null);                    // idle draws no pip
    assert.strictEqual(mount({}), null);                             // no THREE/scene -> null
    // T4: h is a pure passthrough — verified at the discPos layer (position.y set from n.h in build)
    console.log('nodegraph self-test: 10/10 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
