/* handkit.js — ONE call wires the living-hands stack for a scape, so every world gets the SAME
 * point-to-touch + grip-to-grab/reposition + fling-to-throw behaviour without copy-pasting three
 * mount blocks into five files (that per-scape drift is what caused past bugs). It COMPOSES the
 * existing libs (Handbeam + Grab + Handphysics) — it adds no new interaction of its own.
 *
 * x10 (Barehands): in webcam mode (GestureBus.source === 'webcam'), Handkit subscribes to
 * GestureBus events and routes them into Grab/Handphysics, creating lightweight ctrlProxy
 * objects from the 2D cursor position + camera unprojection. No WebXR session needed.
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

    // ── x10 GestureBus bridge: webcam hand-tracking → Grab/Handphysics ──
    // In webcam mode, GestureBus carries pinch/grab/release/stretch events from
    // the barehands adapter. We create lightweight ctrlProxy objects from 2D cursor
    // position + camera unprojection, then route them into the same Grab pipeline
    // that VR controllers use. No WebXR session needed.
    var bus = root.GestureBus;
    var ctrlProxies = [null, null];   // lightweight {matrixWorld, position, quaternion} per hand
    var busGrabbing = [false, false]; // track grab state per hand
    var busListeners = [];            // cleanup list

    function makeCtrlProxy(handData) {
      // Build a minimal controller-like object from the 2D cursor position.
      // If we have a world ray from the adapter, use it directly.
      // Otherwise, fall back to camera-forward direction.
      var cam = opts.camera ? (typeof opts.camera === 'function' ? opts.camera() : opts.camera) : null;
      var origin, direction;
      if (handData && handData.world) {
        origin = handData.world.origin;
        direction = handData.world.dir;
      } else if (cam) {
        origin = cam.position.clone();
        direction = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      } else {
        return null;
      }
      // Construct a lightweight proxy that has matrixWorld for Grab's ray-picking.
      // Position at origin, facing along direction.
      var proxy = { position: origin.clone(), quaternion: new THREE.Quaternion() };
      proxy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), direction.clone().normalize());
      proxy.matrixWorld = new THREE.Matrix4().compose(proxy.position, proxy.quaternion, new THREE.Vector3(1, 1, 1));
      return proxy;
    }

    if (bus && grab && handphysics) {
      // grabstart: cursor pinches over a grabbable → Grab.grab(i, ctrlProxy, 'pinch')
      var onGrabStart = function (e) {
        var i = e.hand || 0;
        var proxy = makeCtrlProxy(e);
        if (!proxy) return;
        ctrlProxies[i] = proxy;
        grab.grab(i, proxy, 'pinch');
        busGrabbing[i] = true;
      };
      bus.on('grabstart', onGrabStart);
      busListeners.push(['grabstart', onGrabStart]);

      // grabend: cursor releases → Grab.release(i), with throw velocity
      var onGrabEnd = function (e) {
        var i = e.hand || 0;
        if (!busGrabbing[i]) return;
        grab.release(i);
        // If we have velocity from the adapter, feed it to Handphysics for throwing
        if (e.vx != null || e.vy != null) {
          var held = grab.held && grab.held();
          if (held && handphysics && e.world) {
            // Convert 2D velocity to approximate 3D velocity along camera direction
            var cam = opts.camera ? (typeof opts.camera === 'function' ? opts.camera() : opts.camera) : null;
            if (cam) {
              var throwVel = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
              throwVel.y += (e.vy || 0) * 0.01;  // approximate vertical component
              handphysics.throwObj(held, throwVel.toArray(), idOf(held));
            }
          }
        }
        busGrabbing[i] = false;
        ctrlProxies[i] = null;
      };
      bus.on('grabend', onGrabEnd);
      busListeners.push(['grabend', onGrabEnd]);

      // stretchmove: two-hand scale → update the proxy positions
      var onStretchMove = function (e) {
        // For now, stretch from webcam is reflected in the proxy positions.
        // Future: map to Grab's scale interaction or a dedicated Scale handler.
      };
      bus.on('stretchmove', onStretchMove);
      busListeners.push(['stretchmove', onStretchMove]);

      // forcepull: claw snap → grab at distance (the 2D equivalent of VR ray-grab)
      var onForcepull = function (e) {
        var i = e.hand || 0;
        // Force-pull: create a proxy from the center of the screen (cursor is already aimed)
        // and trigger a grab. The barehands adapter already moved the item to the hand.
        if (!busGrabbing[i]) {
          var proxy = makeCtrlProxy(e);
          if (proxy) {
            ctrlProxies[i] = proxy;
            grab.grab(i, proxy, 'pinch');
            busGrabbing[i] = true;
          }
        }
      };
      bus.on('forcepull', onForcepull);
      busListeners.push(['forcepull', onForcepull]);
    }

    function update(dt){
      // Update ctrlProxy positions each frame from GestureBus cursor state
      if (bus && bus.source === bus.SOURCES.WEBCAM) {
        for (var p = 0; p < 2; p++) {
          if (ctrlProxies[p] && busGrabbing[p]) {
            // Proxy position stays at the unprojected cursor location;
            // the adapter will update it next frame via point events.
          }
        }
      }
      if (handbeam) handbeam.update();
      if (grab) grab.update(dt);
      if (handphysics) handphysics.update(dt);
    }

    function dispose() {
      // Clean up GestureBus listeners when the scape unmounts
      for (var i = 0; i < busListeners.length; i++) {
        if (bus) bus.off(busListeners[i][0], busListeners[i][1]);
      }
      busListeners.length = 0;
      ctrlProxies = [null, null];
      busGrabbing = [false, false];
    }

    return { update: update, dispose: dispose, handbeam: handbeam, grab: grab, handphysics: handphysics };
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
    assert.strictEqual(typeof h.dispose, 'function');                        // x10: dispose cleans up GestureBus listeners
    assert.strictEqual(h.grab, null); assert.strictEqual(h.handbeam, null);
    h.update(0.016);                                                          // must not throw
    h.dispose();                                                              // must not throw
    console.log('handkit self-test: 8/8 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
