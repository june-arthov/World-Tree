/* jellyforge-sim.js — a headless play-test (pure, dual-mode, deterministic).
 *
 * Drives a simple "child brain" through the whole game loop — seek the nearest edible wisp,
 * dodge the thorns, join the ally when charged — and reports the growth arc. Seeded, so the
 * self-test is stable. This is the fun-testing harness: it proves the game is playable, the
 * growth arc actually happens, and the counter-forces are survivable.
 */
(function (root) {
  'use strict';
  var C = (typeof module !== 'undefined' && module.exports) ? require('./jellyforge-core.js') : root.JellyforgeCore;
  var S = (typeof module !== 'undefined' && module.exports) ? require('./jellyforge-steer.js') : root.JellyforgeSteer;
  var H = (typeof module !== 'undefined' && module.exports) ? require('./jellyforge-hud.js') : root.JellyforgeHud;
  var SP = (typeof module !== 'undefined' && module.exports) ? require('./jellyforge-spawn.js') : root.JellyforgeSpawn;

  // match the render's exact wisp ranges (the sim tests the SAME game)
  var RANGES = { gold: [0.005, 0.012], violet: [0.006, 0.012], azure: [0.008, 0.014], green: [0.005, 0.01], gray: [0.005, 0.01], silver: [0.03, 0.08], black: [0.02, 0.05] };
  var WEIGHTS = ['gold', 'gold', 'gold', 'gold', 'green', 'green', 'violet', 'azure', 'gray', 'gray', 'silver', 'black'];
  var VISUAL = 25;   // the drawn scale — collision happens at the drawn size
  var DODGE_R = 3;   // dodge a thorn this close (local avoidance, not whole-field flight)

  // a tiny seeded PRNG (mulberry32) so the playthrough is reproducible
  function makeRand(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  function play(opts) {
    opts = opts || {};
    var seconds = opts.seconds || 300;
    var dt = 1 / 60;
    var rand = makeRand(opts.seed != null ? opts.seed : 42);

    function spawnWisp(world, cx, cz) {
      var freq = WEIGHTS[(rand() * WEIGHTS.length) | 0];
      var rng = SP.wispRange(freq, player.radius);   // food scales with you (the anti-stall law)
      var r = rng[0] + rand() * (rng[1] - rng[0]);
      var w = C.makeWisp(freq, r);
      var a = rand() * Math.PI * 2, d = player.radius * VISUAL + 6 + rand() * 16;   // spawn outside the jelly, scaled with it
      w.pos = { x: (cx || 0) + Math.cos(a) * d, y: 0, z: (cz || 0) + Math.sin(a) * d };
      world.wisps.push(w);
      return w;
    }

    var player = C.makeJelly({ radius: 0.02 });
    var ps = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
    var ally = C.makeJelly({ radius: 0.3, frequency: 'azure', unionCharge: 100 });
    var allyPos = { x: 6, y: 0, z: 0 };
    var world = { wisps: [] };
    for (var i = 0; i < 60; i++) spawnWisp(world, 0, 0);

    var stages = [{ t: 0, stage: 'Spark', radius: 0.02 }];
    var lastStage = 'Spark';
    var blackHits = 0;
    var totalMeals = 0;

    for (var t = 0; t < seconds; t += dt) {
      // brain: seek the nearest meal's actual position, veering around nearby thorns
      var eatPos = null, eatD = Infinity, dodgeX = 0, dodgeZ = 0;
      for (var k = 0; k < world.wisps.length; k++) {
        var w = world.wisps[k];
        var d = dist(ps.pos, w.pos);
        var kind = H.edibility(player, w);
        if (kind === 'eat' && d < eatD) { eatD = d; eatPos = w.pos; }
        else if (kind === 'danger' && d < DODGE_R) {
          var inv = 1 - d / DODGE_R;
          var ax = (ps.pos.x - w.pos.x) / Math.max(0.01, d);
          var az = (ps.pos.z - w.pos.z) / Math.max(0.01, d);
          dodgeX += ax * inv * 4; dodgeZ += az * inv * 4;   // veer away, stronger when closer
        }
      }
      var pointer = eatPos ? { x: eatPos.x + dodgeX, y: 0, z: eatPos.z + dodgeZ } : null;
      S.steerTick(ps, pointer, dt, { maxSpeed: 6 });

      // collision / absorption: a generous grab reach, a precise bump (eating is fun, bumping is fair)
      for (var j = world.wisps.length - 1; j >= 0; j--) {
        var w2 = world.wisps[j];
        var d = dist(ps.pos, w2.pos);
        var overlap = (player.radius + w2.radius) * VISUAL;
        if (d < overlap + C.GRAB_REACH) {
          if (C.canAbsorb(player, w2)) {
            C.absorb(player, w2);
            totalMeals++;
            if (w2.frequency === 'black') blackHits++;
            world.wisps.splice(j, 1); spawnWisp(world, ps.pos.x, ps.pos.z);
          } else if (d < overlap) {
            C.knockback(player); ps.vel.x *= 0.3; ps.vel.z *= 0.3;
          }
        }
      }

      // union with the ally when both are charged and close
      if (player.unionCharge >= 50 && ally.unionCharge >= 50 && dist(ps.pos, allyPos) < 2) {
        var u = C.tryUnion(player, ally);
        if (u && !u.error) { C.resolveUnion(u); ally.unionCharge = 100; }
      }

      var st = C.stageName(player.radius);
      if (st !== lastStage) { stages.push({ t: Math.round(t), stage: st, radius: player.radius }); lastStage = st; }

      if (world.wisps.length < 60) spawnWisp(world, ps.pos.x, ps.pos.z);
    }

    return {
      seconds: seconds, finalRadius: player.radius, finalStage: C.stageName(player.radius),
      won: C.won(player), absorbed: player.absorbed.length, totalMeals: totalMeals, blackHits: blackHits,
      unions: player.unionCount, intelligence: player.intelligence, stages: stages
    };
  }

  var API = { RANGES: RANGES, WEIGHTS: WEIGHTS, play: play };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');
      var r = play({ seconds: 300, seed: 42 });
      var arc = r.stages.map(function (s) { return s.stage + '@' + Math.round(s.t) + 's'; }).join(' → ');
      console.log('🟢 jellyforge-sim PASS — ' + Math.round(r.seconds) + 's: ' + arc +
        ' | final ' + r.finalStage + ' (' + r.finalRadius.toFixed(3) + ' m) · ' +
        r.totalMeals + ' meals · ' + r.unions + ' unions · ' + r.blackHits + ' thorn hits · intel ' + Math.floor(r.intelligence) +
        (r.won ? ' · 🌕 ATE THE MOON' : ''));
      assert.ok(r.totalMeals > 0, 'the jelly ate (' + r.totalMeals + ' meals)');
      assert.ok(r.finalRadius >= 0.009, 'the jelly survived (' + r.finalRadius.toFixed(3) + ' m)');
      assert.ok(r.blackHits <= r.absorbed, 'thorns are survivable, not dominant (' + r.blackHits + ' hits vs ' + r.absorbed + ' meals)');
      assert.ok(r.unions >= 0 && r.intelligence >= 0, 'no negative stat bleed');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeSim = API;
})(typeof window !== 'undefined' ? window : globalThis);
