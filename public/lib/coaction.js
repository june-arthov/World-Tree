/* coaction.js — 🤝 the ONE co-action contract (plan 65 CA2+CA3). Grabbing, holding, moving, and
 * releasing shared objects, the industry-convergent way:
 *   - grab(id, obj3d): OPTIMISTIC — the object follows you instantly (CA3 prediction); the server's
 *     GRANT confirms, a DENY snaps it back with a gentle wobble (feedback, never silence).
 *   - while holding: heldPayload() rides the move stream (CA2 fast lane — the server enforces that
 *     only the true pen-holder's packets pass); peers lerp the object to the streamed pose.
 *   - release(id, onPersist): frees the pen; onPersist(pose) lets the scape write the final pose
 *     onto the SLOW lane (kinded update) so late-joiners see the world as left.
 *   - onOwn(n) / onMove(n): feed Net.parse results with kind 'own' / 'move' (obj field).
 *
 *   var co = Coaction.mount(THREE, { send, selfId(), toast });
 *   co.grab(id, obj3d) · co.release(id) · co.held() -> {id,pos,rot}|null · co.onOwn(n) · co.onMove(n)
 *   co.track(id, obj3d) — register a grabbable so remote grips can find its mesh
 *   co.update(dt) — lerp remote-held objects + wobble animation
 * Pure helpers lerpPose/wobbleAt are node-testable: `node coaction.js`.
 */
(function (root) {
  'use strict';

  // critically-damped-ish lerp factor for remote grips (frame-rate independent enough at 15Hz)
  function lerpPose(cur, target, dt) {
    var k = 1 - Math.pow(0.001, dt);   // ~fast approach, no overshoot
    return { x: cur.x + (target.x - cur.x) * k, y: cur.y + (target.y - cur.y) * k, z: cur.z + (target.z - cur.z) * k };
  }
  // deny-wobble: a damped sine offset at time t (seconds since deny), settles by ~0.6s
  function wobbleAt(t) { if (t < 0 || t > 0.6) return 0; return Math.sin(t * 24) * 0.06 * (1 - t / 0.6); }

  // LM4 (lightning-mesh epoch-gated ownership): accept an ownership message only if its epoch is
  // NEWER than the last seen for that object. A reordered/duplicate/stale message (a late 'release'
  // arriving after a fresh 'grant') is dropped — the client can never resurrect old ownership.
  // Clock-independent: it only compares the server's monotonic per-object counter.
  function epochOk(seen, id, epoch) {
    if (typeof epoch !== 'number') return true;           // no epoch (offer/deny/decline) -> not gated
    if (epoch <= (seen[id] || 0)) return false;           // stale/reordered -> drop
    seen[id] = epoch; return true;
  }
  var API = { lerpPose: lerpPose, wobbleAt: wobbleAt, epochOk: epochOk };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var p = lerpPose({ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, 0.016);
      assert.ok(p.x > 0 && p.x < 10, 'lerp moves toward target: ' + p.x);
      var p2 = lerpPose({ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, 10);
      assert.ok(Math.abs(p2.x - 10) < 0.01, 'huge dt converges');
      assert.strictEqual(wobbleAt(-1), 0);
      assert.strictEqual(wobbleAt(1), 0);
      assert.ok(Math.abs(wobbleAt(0.05)) > 0.01, 'wobble lives early');
      assert.ok(Math.abs(wobbleAt(0.55)) < Math.abs(wobbleAt(0.08)), 'wobble decays');
      // LM4 epoch gate
      var seen = {};
      assert.strictEqual(epochOk(seen, 'a', 1), true, 'first epoch accepted');
      assert.strictEqual(epochOk(seen, 'a', 2), true, 'newer epoch accepted');
      assert.strictEqual(epochOk(seen, 'a', 2), false, 'same epoch (dup) dropped');
      assert.strictEqual(epochOk(seen, 'a', 1), false, 'older epoch (reorder) dropped');
      assert.strictEqual(epochOk(seen, 'b', 1), true, 'per-object, independent');
      assert.strictEqual(epochOk(seen, 'a', null), true, 'no epoch (offer/deny) not gated');
      console.log('coaction self-test: 12/12 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    var send = opts.send || function () {};
    var selfId = opts.selfId || function () { return null; };
    var toast = opts.toast || function () {};
    var tracked = {};   // id -> obj3d (grabbables registry)
    var holding = null; // {id, obj} — at most one held object (v1)
    var remote = {};    // id -> {target:{pos,rot}, holder}
    var wobbles = [];   // {obj, t0, base}
    var owners = {};    // id -> ownerWsId (world truth mirror)
    var _epochs = {};   // id -> last-seen ownership epoch (LM4 gate)

    function track(id, obj) { if (id && obj) tracked[id] = obj; }
    function untrack(id) { if (hovered && tracked[id] === hovered) hover(null); delete tracked[id]; delete remote[id]; }
    // grab affordance (UX 2026-07-08): glow the object under the cursor so 'you can hold this' is
    // FELT, not documented. Pass the hovered mesh (or null); we scale-pulse it + set a grab cursor.
    var hovered = null;
    function hover(mesh) {
      if (mesh === hovered) return;
      if (hovered && hovered.userData._ca0) { hovered.scale.multiplyScalar(1 / 1.12); delete hovered.userData._ca0; }
      hovered = mesh || null;
      if (hovered && !hovered.userData._ca0) { hovered.scale.multiplyScalar(1.12); hovered.userData._ca0 = 1; }
      try { document.body.style.cursor = hovered ? 'grab' : ''; } catch (e) {}
    }
    function grab(id, obj) {
      if (holding) release(holding.id);
      obj = obj || tracked[id]; if (!obj) return false;
      tracked[id] = obj;
      hover(null);   // BUG#4: taking hold clears the hover glow (else the grabbed mesh rides at 1.12x)
      var pp = obj.position, pr = obj.rotation;
      holding = { id: id, obj: obj, home: { x: pp.x, y: pp.y, z: pp.z, ry: pr.y } };   // CA3 optimistic + BUG#2 remember pre-grab pose
      send(root.Net ? Net.buildOwn('request', id) : { type: 'object-own', action: 'request', id: id });
      return true;
    }
    function release(id, onPersist) {
      if (!holding || (id && holding.id !== id)) return;
      var h = holding; holding = null;
      send(root.Net ? Net.buildOwn('release', h.id) : { type: 'object-own', action: 'release', id: h.id });
      if (onPersist) try { onPersist({ id: h.id, pos: h.obj.position.clone ? { x: h.obj.position.x, y: h.obj.position.y, z: h.obj.position.z } : h.obj.position }); } catch (e) {}
    }
    function held() {
      if (!holding) return null;
      var o = holding.obj;
      return { id: holding.id, pos: { x: o.position.x, y: o.position.y, z: o.position.z }, rot: { y: o.rotation.y } };
    }
    var offered = null;   // {id, from, name} — an offer waiting on OUR accept
    function offer(toPeerId) {
      if (!holding || !toPeerId) return false;
      send(root.Net ? Net.buildOwn('offer', holding.id, toPeerId) : { type: 'object-own', action: 'offer', id: holding.id, to: toPeerId });
      return true;
    }
    function accept() {
      if (!offered) return false;
      send(root.Net ? Net.buildOwn('accept', offered.id) : { type: 'object-own', action: 'accept', id: offered.id });
      return true;
    }
    function onOwn(n) {
      if (!n || n.kind !== 'own') return false;
      if (n.id && !epochOk(_epochs, n.id, n.epoch)) return true;   // LM4: drop stale/reordered ownership

      if (n.action === 'offer') {
        if (n.to === selfId()) { offered = { id: n.id, from: n.owner, name: n.name }; if (opts.onOffer) try { opts.onOffer(offered); } catch (e) {} }
        return true;
      }
      if (n.action === 'decline') { if (offered && offered.id === n.id) offered = null; return true; }
      if (n.action === 'grant') {
        owners[n.id] = n.owner;
        if (n.owner !== selfId()) delete remote[n.id];   // BUG#6: bystanders drop any stale lerp target on a fresh owner
        if (n.handoff) {
          if (n.owner === selfId()) {          // the stone is OURS now — take hold of the tracked mesh
            offered = null;
            var obj = tracked[n.id]; if (obj) holding = { id: n.id, obj: obj, home: { x: obj.position.x, y: obj.position.y, z: obj.position.z, ry: obj.rotation.y } };
            if (opts.onTaken) try { opts.onTaken(n.id, n.from); } catch (e) {}
          } else if (holding && holding.id === n.id) {
            holding = null;                    // we handed it away — let go
            if (opts.onGiven) try { opts.onGiven(n.id, n.owner, n.name); } catch (e) {}
          }
        }
        return true;
      }
      if (n.action === 'release') { delete owners[n.id]; delete remote[n.id]; }
      else if (n.action === 'deny') {
        // our optimistic grab was refused — snap back + wobble (feedback, never silence)
        if (holding && holding.id === n.id) {
          var obj = holding.obj, h = holding.home; holding = null;
          if (h) { obj.position.set(h.x, h.y, h.z); obj.rotation.y = h.ry; }   // BUG#2: restore ALL axes to the pre-grab pose
          wobbles.push({ obj: obj, t0: performance.now() / 1000, base: obj.position.x });
          toast('✋ held by another dreamer');
        }
      }
      return true;
    }
    function onMove(n) {
      if (!n || !n.obj || !n.obj.id) return;
      if (holding && holding.id === n.obj.id) return;   // we hold the pen — ignore echoes
      var obj = tracked[n.obj.id]; if (!obj) return;
      remote[n.obj.id] = { target: n.obj, holder: n.id };
    }
    function update(dt) {
      for (var id in remote) {
        var obj = tracked[id]; var r = remote[id]; if (!obj || !r || !r.target.pos) continue;
        var p = lerpPose(obj.position, r.target.pos, dt);
        obj.position.set(p.x, p.y, p.z);
        if (r.target.rot && r.target.rot.y != null) obj.rotation.y += (r.target.rot.y - obj.rotation.y) * Math.min(1, dt * 8);
      }
      var now = performance.now() / 1000;
      for (var i = wobbles.length - 1; i >= 0; i--) {
        var w = wobbles[i]; var t = now - w.t0;
        if (t > 0.6) { w.obj.position.x = w.base; wobbles.splice(i, 1); continue; }
        w.obj.position.x = w.base + wobbleAt(t);
      }
    }
    return { grab: grab, release: release, held: held, onOwn: onOwn, onMove: onMove, update: update, track: track, untrack: untrack, hover: hover, offer: offer, accept: accept, hasOffer: function () { return offered ? Object.assign({}, offered) : null; },
      holderOf: function (id) { return owners[id] || null; }, isHolding: function () { return !!holding; } };
  }

  API.mount = mount;
  root.Coaction = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
