/* splat-objects.js — GS as FIRST-CLASS field objects (the 4DGS-future foundation).
   A registry of gaussian-splat objects living in the dreamfield scene. Each one is a
   SplatLayer-loaded real-gaussian mesh, parented into the scene, with position / scale /
   opacity knobs and an optional gentle orbit. Percy is the first registered object; any
   captured place (Everest, a scout, a room) drops in the same way via DreamfieldSplats.add().
   This is the "world of splats" spine that dynamic (4DGS) splats build on.
*/
(function () {
  'use strict';
  var registry = {};   // name → { object, group, opts, count, mode }
  var T = null, scene = null;

  function ready() {
    T = window.THREE;
    scene = window.__dfScene || window.__scene;
    return !!(T && scene && window.SplatLayer);
  }

  function add(name, url, opts) {
    opts = opts || {};
    if (registry[name]) return registry[name];
    if (!ready()) return null;
    window.SplatLayer.load(T, url, { name: name, forcePoints: false }).then(function (res) {
      var obj = res.object;
      obj.scale.setScalar(opts.scale != null ? opts.scale : 1);
      var g = new T.Group();
      g.name = 'splat:' + name;
      g.add(obj);
      if (opts.position) g.position.set(opts.position[0], opts.position[1], opts.position[2]);
      if (opts.orbitRadius) { g.userData.orbitR = opts.orbitRadius; g.userData.orbitSpeed = opts.orbitSpeed || 0.05; g.userData.orbitAngle = 0; }
      scene.add(g);
      registry[name] = { object: obj, group: g, opts: opts, count: res.count, mode: res.mode };
      console.log('[splat-objects] ' + name + ' in the field — ' + res.count.toLocaleString() + ' splats · mode ' + res.mode);
      if (opts.onLoad) opts.onLoad(registry[name]);
    }).catch(function (e) {
      console.warn('[splat-objects] load failed (' + name + '):', e && e.message);
    });
    return null;
  }

  function remove(name) {
    var r = registry[name];
    if (r && scene) { scene.remove(r.group); delete registry[name]; }
  }

  function setOpacity(name, v) {
    var r = registry[name];
    if (r) window.SplatLayer.setOpacity(r.object, v);
  }
  function setScale(name, v) {
    var r = registry[name];
    if (r) r.object.scale.setScalar(v);
  }
  function get(name) { return registry[name] || null; }
  function list() { return Object.keys(registry); }

  // one shared orbit tick for any object with orbitRadius
  function tick(dt) {
    Object.keys(registry).forEach(function (name) {
      var r = registry[name];
      if (!r || !r.group.userData.orbitR) return;
      var u = r.group.userData;
      u.orbitAngle += u.orbitSpeed * dt;
      var x = Math.cos(u.orbitAngle) * u.orbitR;
      var z = Math.sin(u.orbitAngle) * u.orbitR;
      r.group.position.set(x, r.group.position.y, z);
      r.group.lookAt(0, 0, 0);
    });
  }

  window.DreamfieldSplats = { add: add, remove: remove, setOpacity: setOpacity, setScale: setScale, get: get, list: list, tick: tick, ready: ready };
})();
