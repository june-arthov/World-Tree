/* jellyforge-friends.js — the three friends from the mythos (pure, dual-mode).
 *
 * "Three other Jellyforges. Different colours. Different pulses."
 *   Crimson  — aggressive, eats silver (the fear you can't yet)
 *   Azure    — healing, shares its mass with you
 *   Viridian — fast, seeks gold and dodges the thorns
 * Each has a distinct nature; together they are the fleet that makes union worth it.
 */
(function (root) {
  'use strict';

  var KINDS = {
    crimson:  { label: 'aggressive', color: 0xe74c3c, eats: 'silver', speed: 1.2, share: 0 },
    azure:    { label: 'healing',    color: 0x3498db, eats: null,     speed: 1.0, share: 0.05 },
    viridian: { label: 'fast',       color: 0x2ecc71, eats: 'gold',   speed: 1.8, share: 0 }
  };

  function dist(a, b) {
    var dx = a.x - b.x, dy = (a.y || 0) - (b.y || 0), dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  function makeFriend(kind, pos, radius) {
    var resolved = KINDS[kind] ? kind : 'azure';
    var k = KINDS[resolved];
    pos = pos || { x: 0, z: 0 };
    return { kind: resolved, pos: { x: pos.x, y: 0, z: pos.z }, radius: radius || 0.3, speed: k.speed, share: k.share, eats: k.eats, alive: true };
  }

  // what this friend seeks right now (crimson → nearest silver, viridian → nearest gold, azure → the player)
  function friendTarget(friend, wisps, playerPos) {
    if (friend.eats) {
      var best = null, bestD = Infinity;
      for (var i = 0; i < wisps.length; i++) {
        if (wisps[i].frequency === friend.eats) {
          var d = dist(friend.pos, wisps[i].pos);
          if (d < bestD) { bestD = d; best = wisps[i].pos; }
        }
      }
      return best;
    }
    return playerPos ? { x: playerPos.x, y: 0, z: playerPos.z } : null;   // azure drifts to you
  }

  // move toward a target at the friend's own speed
  function friendStep(friend, target, dt) {
    if (!friend || !friend.alive || !target) return friend;
    var dx = target.x - friend.pos.x, dz = target.z - friend.pos.z;
    var m = Math.sqrt(dx * dx + dz * dz);
    if (m > 0.5) {
      friend.pos.x += (dx / m) * friend.speed * dt;
      friend.pos.z += (dz / m) * friend.speed * dt;
    }
    return friend;
  }

  // azure heals: it shares a fraction of its mass with you
  function healGift(azure, playerMass) {
    if (!azure || azure.kind !== 'azure' || !azure.share) return 0;
    return Math.max(0, playerMass || 0) * azure.share;
  }

  var API = { KINDS: KINDS, dist: dist, makeFriend: makeFriend, friendTarget: friendTarget, friendStep: friendStep, healGift: healGift };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // distinct natures
      assert.strictEqual(makeFriend('crimson').eats, 'silver', 'crimson eats silver (fear)');
      assert.strictEqual(makeFriend('viridian').speed, 1.8, 'viridian is the fastest');
      assert.strictEqual(makeFriend('azure').share, 0.05, 'azure shares its mass');
      assert.strictEqual(makeFriend('nonsense').kind, 'azure', 'an unknown kind defaults to the healer');

      // each seeks what suits it
      var wisps = [
        { frequency: 'silver', pos: { x: 5, y: 0, z: 0 } },
        { frequency: 'gold',   pos: { x: 0, y: 0, z: 5 } }
      ];
      var crimson = makeFriend('crimson', { x: 0, z: 0 });
      var t = friendTarget(crimson, wisps, { x: 9, z: 9 });
      assert.strictEqual(t.x, 5, 'crimson seeks the silver, not the gold');
      var azure = makeFriend('azure', { x: 0, z: 0 });
      var ta = friendTarget(azure, wisps, { x: 9, z: 9 });
      assert.strictEqual(ta.x, 9, 'azure seeks you (the player)');

      // movement: a friend steps toward its target at its own speed
      var v = makeFriend('viridian', { x: 0, z: 0 });
      friendStep(v, { x: 10, z: 0 }, 1);
      assert.ok(v.pos.x > 0 && v.pos.x <= 1.9, 'viridian moves fast but not faster than its speed');

      // healing: azure shares a fraction of your mass
      assert.ok(Math.abs(healGift(azure, 100) - 5) < 1e-9, 'azure shares 5% of your mass');
      assert.strictEqual(healGift(crimson, 100), 0, 'crimson does not heal');

      console.log('🟢 jellyforge-friends PASS — crimson eats fear, viridian is fast, azure heals');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeFriends = API;
})(typeof window !== 'undefined' ? window : globalThis);
