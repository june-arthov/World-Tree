/* df3-inventory.js — Plan 21 P3: the asset bridge, field side.
 *
 * Reads the user's dreamball catalogue (via Dreamfield1Gate.crossInventory) and renders
 * each ball's objects as real 3D primitives in the dreamfield3 scene. This is the moment
 * a thing made in the Forge appears in the Field — the same ball, same hash, same story.
 *
 *   DF3Inventory.init(scene, R)   — load + render the catalogue
 *   DF3Inventory.refresh()        — re-fetch and re-render
 *
 * SCALE: the Forge is metre-scale (positions like [0,1,0]); dreamfield3 is 63.71 km units.
 * A ball is therefore placed in a LOCAL "shelf" group — a pocket of forge-space floating
 * just off the globe — so its objects keep their native metre scale and read correctly,
 * rather than being crushed to sub-pixel dust on a planet-sized sphere.
 */
;(function(root) {
  'use strict';
  var T = root.THREE; if (!T) return;

  var scene, R = 6371;
  var shelf = null;          // the local pocket group
  var shelfAnchor = null;    // where the shelf sits (world position)
  var PRIMS = { cube: 1, sphere: 1, cylinder: 1, cone: 1, plane: 1, torus: 1 };

  function primGeometry(prim) {
    switch (prim) {
      case 'sphere': return new T.SphereGeometry(0.5, 24, 16);
      case 'cylinder': return new T.CylinderGeometry(0.5, 0.5, 1, 24);
      case 'cone': return new T.ConeGeometry(0.5, 1, 24);
      case 'plane': return new T.PlaneGeometry(1, 1);
      case 'torus': return new T.TorusGeometry(0.5, 0.2, 12, 24);
      case 'cube': default: return new T.BoxGeometry(1, 1, 1);
    }
  }

  function materialFor(o) {
    var m = new T.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1 });
    if (o.color) m.color.set(o.color);
    if (o.rough != null) m.roughness = o.rough;
    if (o.metal != null) m.metalness = o.metal;
    if (o.opac != null && o.opac < 1) { m.transparent = true; m.opacity = o.opac; }
    if (o.emis) { m.emissive = new T.Color(o.emis); m.emissiveIntensity = (o.emisI != null) ? o.emisI : 1; }
    return m;
  }

  function renderBall(ball) {
    var g = new T.Group();
    g.name = 'ball-' + (ball.name || ball.id || 'unnamed');
    var objs = (ball.ball && ball.ball.layers && ball.ball.layers.scene && ball.ball.layers.scene.objects)
      || (ball.layers && ball.layers.scene && ball.layers.scene.objects) || [];
    objs.forEach(function(o) {
      if (!o || !PRIMS[o.prim]) return;
      var mesh = new T.Mesh(primGeometry(o.prim), materialFor(o));
      if (o.p) mesh.position.set(o.p[0], o.p[1], o.p[2]);
      if (o.r) mesh.rotation.set(o.r[0], o.r[1], o.r[2]);
      if (o.s) mesh.scale.set(o.s[0], o.s[1], o.s[2]);
      mesh.userData = { fromBall: ball.id, prim: o.prim, name: o.name };
      g.add(mesh);
    });
    return g;
  }

  function layoutShelf(balls) {
    // arrange balls in a row, each in its own local pocket
    var n = balls.length;
    var spacing = 3;   // metres between balls in the pocket
    balls.forEach(function(b, i) {
      var g = renderBall(b);
      g.position.x = (i - (n - 1) / 2) * spacing;
      shelf.add(g);
    });
  }

  function placeShelf() {
    // the shelf floats just off the globe, above the equator at lon 0, so it's visible
    // from the default camera without being inside the Earth.
    var lat = 0, lon = 0, alt = R * 0.06;   // ~380 km up
    var phi = (90 - lat) * Math.PI / 180, theta = (lon + 90) * Math.PI / 180;
    var r = R + alt;
    shelfAnchor = new T.Vector3(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
    shelf.position.copy(shelfAnchor);
    // face the globe centre so the pocket reads as "floating above the surface"
    shelf.lookAt(new T.Vector3(0, 0, 0));
  }

  function clearShelf() {
    while (shelf.children.length) shelf.remove(shelf.children[0]);
  }

  // ── Public API ──
  var API = root.DF3Inventory = {
    init: function(_scene, _R) {
      scene = _scene; R = _R || R;
      shelf = new T.Group(); shelf.name = 'dreamforge-shelf';
      scene.add(shelf);
      placeShelf();
      API.refresh();
    },

    refresh: function() {
      if (!scene || !shelf) return;
      if (!root.Dreamfield1Gate || !root.Dreamfield1Gate.crossInventory) return;
      root.Dreamfield1Gate.crossInventory().then(function(res) {
        if (!res || !res.ok) return;
        var balls = (res.items || []).filter(function(it) { return it.kind === 'dreamball' || it.source === 'dreamball'; });
        clearShelf();
        if (!balls.length) return;
        // fetch each ball's full object list from the inventory catalogue
        var me = root.Dreamfield1Gate.state && root.Dreamfield1Gate.state();
        var name = (me && me.name) || null;
        if (!name) { layoutShelf(balls); return; }
        fetch('/api/inventory/' + encodeURIComponent(name)).then(function(r) { return r.json(); }).then(function(d) {
          var full = (d && d.balls) || [];
          // map catalogue balls (with .ball.layers) onto the cross-inventory items
          var merged = balls.map(function(it) {
            var fullBall = full.find(function(fb) { return fb.id === it.id || fb.name === it.name; });
            return fullBall ? { id: it.id, name: it.name, ball: fullBall.ball } : it;
          });
          layoutShelf(merged);
        }).catch(function() { layoutShelf(balls); });
      }).catch(function() {});
    },

    getShelf: function() { return shelf; },
    getAnchor: function() { return shelfAnchor; }
  };

})(window);
