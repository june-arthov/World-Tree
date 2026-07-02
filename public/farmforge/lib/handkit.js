/* handkit.js — ONE call wires the living-hands stack for a scape, so every world gets the SAME
 * point-to-touch + grip-to-grab/reposition + fling-to-throw behaviour without copy-pasting three
 * mount blocks into five files (that per-scape drift is what caused past bugs). It COMPOSES the
 * existing libs (Handbeam + Grab + Handphysics) — it adds no new interaction of its own.
 *
 *   var hands = Handkit.mount(THREE, {
 *     renderer, scene, chime, toast,
 *     send,                                  // send(action, objectData) -> your Net.buildObjectSync sender
 *     objects:function(){ return [group,...] },   // grabbable + pointable roots (portals, seeds, walls…)
 *     idOf:function(root){ return id|null }        // resolve a grabbed root -> its sync id
 *   });
 *   hands.update(dt)   // each frame — drives the beam, the held-object drag, and thrown-object physics
 *
 * Pure helper collect(providers) (flatten object providers, drop falsy) is node-testable: `node handkit.js`.
 */
(function (root) {
  'use strict';

  // flatten a list of arrays/values into one array, dropping null/undefined (the objects() plumbing)
  function collect(list){ var out = []; for (var i=0;i<(list||[]).length;i++){ var v=list[i]; if (v==null) continue; if (v.length!=null && typeof v!=='string'){ for (var j=0;j<v.length;j++){ if (v[j]!=null) out.push(v[j]); } } else out.push(v); } return out; }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var renderer = opts.renderer, scene = opts.scene;
    var chime = opts.chime || root.Chime || null;
    var toast = opts.toast || function(){};
    var objects = opts.objects || function(){ return []; };
    var idOf = opts.idOf || function(){ return null; };
    var send = opts.send || function(){};

    var handbeam = (root.Handbeam && renderer) ? root.Handbeam.mount(THREE, { renderer: renderer, chime: chime, toast: toast, targets: objects }) : null;
    var handphysics = root.Handphysics ? root.Handphysics.mount(THREE, { scene: scene, chime: chime, toast: toast, floorY: (opts.floorY==null?0.05:opts.floorY),
      onMove: function(id, pos){ if (id) send('update', { scape: opts.scape, id: id, pos: pos }); } }) : null;
    var grab = (root.Grab && renderer) ? root.Grab.mount(THREE, { renderer: renderer, scene: scene, toast: toast,
      grabbables: objects, idOf: idOf,
      onMove: function(id, pos){ if (id) send('update', { scape: opts.scape, id: id, pos: pos }); },
      onRelease: function(rt, vel, id){ if (handphysics) handphysics.throwObj(rt, vel, id); } }) : null;

    function update(dt){ if (handbeam) handbeam.update(); if (grab) grab.update(dt); if (handphysics) handphysics.update(dt); }
    return { update: update, handbeam: handbeam, grab: grab, handphysics: handphysics };
  }

  var API = { mount: mount, collect: collect };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Handkit = API;

  // ── self-test (node): `node handkit.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.deepStrictEqual(collect([[1,2],3,null,[4]]), [1,2,3,4]);          // flatten arrays + scalars
    assert.deepStrictEqual(collect([null,undefined,[]]), []);                 // all empty -> []
    assert.deepStrictEqual(collect([[null,1],2]), [1,2]);                     // drops falsy inside arrays
    assert.deepStrictEqual(collect(['ab',['cd']]), ['ab','cd']);              // strings are scalars, not iterated
    var h = mount({});                                                        // headless: libs return null, update no-ops
    assert.strictEqual(typeof h.update, 'function');
    assert.strictEqual(h.grab, null); assert.strictEqual(h.handbeam, null);
    h.update(0.016);                                                          // must not throw
    console.log('handkit self-test: 7/7 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
