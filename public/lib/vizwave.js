/* vizwave.js — 📊 WAVE WALL (plan 63 E8): the master mix made visible IN the world. A placeable
 * kinded object ('vizwave': {position,rotY,w,h,hue}) — a row of bars that dance to the ONE master
 * analyser tap (Audiobus.tap()). Shared + persistent like portals/seeds; each client animates it
 * from their OWN mix (your ears, your wall — honest by design). Cheap: N boxes, scale.y per frame.
 *
 *   var viz = Vizwave.mount(THREE, { scene, send, scape, listener, toast });
 *   viz.onObject(n) · viz.place() · viz.update() · viz.list()
 * Pure helpers clampWave/frontOf are node-testable: `node vizwave.js`.
 */
(function (root) {
  'use strict';

  var BARS = 24;

  function clampWave(o) {
    o = o || {}; var p = o.position || {};
    return {
      id: String(o.id || 'vw-' + Math.random().toString(36).slice(2, 9)).slice(0, 48),
      position: { x: +p.x || 0, y: +p.y || 0, z: +p.z || 0 },
      rotY: +o.rotY || 0,
      w: Math.max(1, Math.min(12, +o.w || 3)),
      h: Math.max(0.5, Math.min(8, +o.h || 1.4)),
      hue: Math.max(0, Math.min(360, o.hue == null ? 195 : +o.hue)),
    };
  }
  // a spot `d` meters in front of a listener pose, wall facing back at them
  function frontOf(pos, dir, d) {
    d = d || 2.5;
    var len = Math.sqrt(dir.x * dir.x + dir.z * dir.z) || 1;
    var nx = dir.x / len, nz = dir.z / len;
    return { position: { x: pos.x + nx * d, y: pos.y - 0.4, z: pos.z + nz * d }, rotY: Math.atan2(-nx, -nz) };
  }

  var API = { BARS: BARS, clampWave: clampWave, frontOf: frontOf };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var w = clampWave({ w: 99, h: 0.1, hue: 900, position: { x: 1 } });
      assert.strictEqual(w.w, 12); assert.strictEqual(w.h, 0.5); assert.strictEqual(w.hue, 360); assert.strictEqual(w.position.x, 1);
      assert.strictEqual(clampWave({}).hue, 195);
      var f = frontOf({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, 2);
      assert.ok(Math.abs(f.position.z + 2) < 1e-9 && Math.abs(f.position.x) < 1e-9);
      assert.ok(Math.abs(f.rotY) < 1e-9);                        // facing +z back at the placer
      var f2 = frontOf({ x: 0, y: 1.6, z: 0 }, { x: 1, y: 0, z: 0 }, 3);
      assert.ok(Math.abs(f2.position.x - 3) < 1e-9);
      console.log('vizwave self-test: 6/6 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    if (!root.Audiobus || !opts.scene) return null;
    var AB = root.Audiobus;
    var scene = opts.scene, send = opts.send || function () {}, toast = opts.toast || function () {};
    var listener = opts.listener || function () { return null; };
    var SCAPE = opts.scape || 'scape';
    var walls = {}, data = null;

    function spawn(o) {
      o = clampWave(o);
      if (walls[o.id]) return;
      var g = new THREE.Group();
      g.position.set(o.position.x, o.position.y, o.position.z); g.rotation.y = o.rotY;
      var bw = o.w / BARS, bars = [];
      for (var i = 0; i < BARS; i++) {
        var col = new THREE.Color().setHSL(((o.hue + i * 3) % 360) / 360, 0.85, 0.55);
        var m = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.72, 1, bw * 0.3), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 }));
        m.position.x = -o.w / 2 + bw * (i + 0.5); m.position.y = 0.05; m.scale.y = 0.02;
        g.add(m); bars.push(m);
      }
      scene.add(g);
      walls[o.id] = { o: o, g: g, bars: bars };
      if (opts.onSpawn) try { opts.onSpawn(o.id, g); } catch (e) {}
    }
    function remove(id) { var w = walls[id]; if (!w) return; try { scene.remove(w.g); } catch (e) {} delete walls[id]; }
    // bt0: a USER delete must tombstone server-side (kinded-store) — remove() alone is local-only and
    // the record replays as add on share/rejoin. remote-apply (onObject) keeps calling plain remove().
    function removeAndBroadcast(id) {
      if (!walls[id]) return;
      remove(id);
      try { send(root.Net ? Net.buildObjectSync('remove', { id: id, scape: SCAPE, kind: 'vizwave' })
        : { type: 'room-object-sync', action: 'remove', objectData: { id: id, scape: SCAPE, kind: 'vizwave' } }); } catch (e) {}
    }

    function onObject(n) {
      var od = n && n.objectData; if (!od || od.kind !== 'vizwave') return false;
      if (od.scape && od.scape !== SCAPE) return true;
      if (n.action === 'remove' || n.action === 'delete') remove(od.id);
      else if (n.action === 'update' && walls[od.id] && od.position) {   // CA-slow-lane: final resting pose
        var w = walls[od.id]; w.g.position.set(+od.position.x || 0, +od.position.y || 0, +od.position.z || 0);
        if (od.rotY != null) w.g.rotation.y = +od.rotY || 0;
      }
      else spawn(od);
      return true;
    }
    function place() {
      var me = listener(); if (!me || !me.pos) { toast('no position yet'); return null; }
      var f = frontOf(me.pos, me.dir || { x: 0, y: 0, z: -1 });
      var od = Object.assign({ kind: 'vizwave', scape: SCAPE }, clampWave({ position: f.position, rotY: f.rotY }));
      spawn(od);
      try { send(root.Net ? Net.buildObjectSync('add', od) : { type: 'room-object-sync', action: 'add', objectData: od }); } catch (e) {}
      toast('📊 wave wall raised');
      return od.id;
    }

    function update() {
      var ids = Object.keys(walls); if (!ids.length) return;
      var an = AB.tap(); if (!an) return;
      if (!data) data = new Uint8Array(an.frequencyBinCount);
      an.getByteFrequencyData(data);
      for (var k = 0; k < ids.length; k++) {
        var w = walls[ids[k]];
        for (var i = 0; i < w.bars.length; i++) {
          var v = data[Math.floor(i * data.length * 0.7 / w.bars.length)] / 255;   // skip the dead top bins
          var m = w.bars[i], target = Math.max(0.02, v * w.o.h);
          m.scale.y += (target - m.scale.y) * 0.35;                                // smooth attack/decay
          m.position.y = m.scale.y / 2 + 0.02;
          m.material.opacity = 0.5 + v * 0.5;
        }
      }
    }

    function groupOf(id) { return walls[id] ? walls[id].g : null; }
    function hit(raycaster) {   // returns the wall id under the ray, or null
      for (var id in walls) { var h = raycaster.intersectObject(walls[id].g, true); if (h && h.length) return id; }
      return null;
    }
    return { onObject: onObject, place: place, update: update, remove: remove, removeAndBroadcast: removeAndBroadcast, list: function () { return Object.keys(walls); }, groupOf: groupOf, hit: hit };
  }

  API.mount = mount;
  root.Vizwave = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
