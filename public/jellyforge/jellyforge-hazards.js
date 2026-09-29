/* jellyforge-hazards.js — the counter-forces (pure, dual-mode).
 *
 * What makes a growth game a GAME: the things that push back. Four counter-forces from the mythos,
 * each pure + testable, each wired into the render as a moving/diminishing presence:
 *   black thorns  — slow-moving knots of trauma that DRIFT toward you (dodge them)
 *   density pockets — slow zones (swimming through honey)
 *   the Weave's attention — absorb too fast and a fast tendril spawns to chase you (aggro)
 *   frequency confusion — eat too many colours too fast and your controls invert
 */
(function (root) {
  'use strict';

  function dist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  // ── black thorns: slow pursuit ──────────────────────────────────────────────
  function makeThorn(pos, radius, speed) {
    return { pos: { x: pos.x, y: pos.y || 0, z: pos.z }, radius: radius || 0.03, speed: speed || 0.6, alive: true };
  }
  // the thorn drifts toward the player (a slow, inevitable pursuit) — but never faster than its speed
  function thornTick(thorn, player, dt) {
    if (!thorn || !thorn.alive || !player) return thorn;
    var dx = player.x - thorn.pos.x, dz = player.z - thorn.pos.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    if (d > 0.5) {
      var step = thorn.speed * dt;
      thorn.pos.x += (dx / d) * step;
      thorn.pos.z += (dz / d) * step;
    }
    return thorn;
  }

  // ── density pockets: slow zones ─────────────────────────────────────────────
  function makePocket(pos, radius) { return { pos: { x: pos.x, y: 0, z: pos.z }, radius: radius || 5 }; }
  function inPocket(pos, pocket) { return dist(pos, pocket.pos) < pocket.radius; }
  // the slow factor for a position: 0.3 inside a pocket, 1.0 in clear space
  function slowFactor(pos, pockets) {
    if (!pockets || !pockets.length) return 1;
    var f = 1;
    for (var i = 0; i < pockets.length; i++) if (inPocket(pos, pockets[i])) f = Math.min(f, 0.3);
    return f;
  }

  // ── the Weave's attention: aggro that scales with how fast you eat ──────────
  function attentionTick(attention, absorptionRate, dt) {
    var a = (+attention || 0) + (Math.max(0, +absorptionRate || 0) * dt);
    if (a > 100) return { attention: 0, spawned: 'tendril' };   // the Weave notices you
    return { attention: a, spawned: null };
  }

  // ── frequency confusion: too many colours too fast ──────────────────────────
  function confused(recentColors) {
    if (!recentColors || recentColors.length < 10) return false;
    var seen = {};
    for (var i = 0; i < recentColors.length; i++) seen[recentColors[i]] = true;
    return Object.keys(seen).length > 3;
  }

  var API = {
    dist: dist, makeThorn: makeThorn, thornTick: thornTick,
    makePocket: makePocket, inPocket: inPocket, slowFactor: slowFactor,
    attentionTick: attentionTick, confused: confused
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // thorns pursue, slowly and inevitably
      var t = makeThorn({ x: 10, y: 0, z: 0 }, 0.03, 0.6);
      thornTick(t, { x: 0, y: 0, z: 0 }, 1);
      assert.ok(t.pos.x < 10, 'a thorn drifts toward the player');
      assert.ok(t.pos.x > 10 - 0.7, 'and never faster than its speed');

      // density pockets slow, clear space does not
      var pocket = makePocket({ x: 0, z: 0 }, 5);
      assert.strictEqual(inPocket({ x: 1, y: 0, z: 1 }, pocket), true, 'inside the pocket');
      assert.strictEqual(inPocket({ x: 10, y: 0, z: 10 }, pocket), false, 'outside the pocket');
      assert.ok(Math.abs(slowFactor({ x: 1, y: 0, z: 0 }, [pocket]) - 0.3) < 1e-9, 'a pocket slows to 0.3');
      assert.strictEqual(slowFactor({ x: 50, y: 0, z: 50 }, [pocket]), 1, 'clear space is full speed');
      assert.strictEqual(slowFactor({ x: 0, y: 0, z: 0 }, []), 1, 'no pockets, no slow');

      // the Weave's attention: slow eating is ignored, fast eating spawns a tendril
      assert.strictEqual(attentionTick(50, 1, 1).spawned, null, 'slow eating stays unnoticed');
      var agg = attentionTick(0, 200, 1);
      assert.strictEqual(agg.spawned, 'tendril', 'fast eating draws the Weave');
      assert.strictEqual(agg.attention, 0, 'and attention resets');

      // confusion: many colours, fast, inverts your controls
      assert.strictEqual(confused(['gold', 'violet', 'azure', 'green', 'gold', 'violet', 'azure', 'green', 'gold', 'violet']), true, 'four colours fast = confused');
      assert.strictEqual(confused(['gold', 'gold', 'gold']), false, 'one colour is never confused');
      assert.strictEqual(confused(null), false, 'nothing eaten, no confusion');

      console.log('🟢 jellyforge-hazards PASS — thorns pursue, pockets slow, the Weave notices, confusion inverts');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeHazards = API;
})(typeof window !== 'undefined' ? window : globalThis);
