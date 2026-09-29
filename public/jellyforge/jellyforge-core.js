/* jellyforge-core.js — the plasmatic amoeba mechanics, pure + dual-mode.
 *
 * The ESSENTIALS: growth-by-absorption, the frequency language, union, and the counter-forces.
 * No rendering here — this is the game logic, Node-testable, one source of truth for any scape.
 *
 *   Growth:   radius = cbrt( (3·mass) / (4π·density) ),  density 0.8 (plasma < rock)
 *   Absorb:   only what is SMALLER than you (else knockback); black thorns always hurt
 *   Frequencies: gold=hope · silver=fear · black=trauma · violet=memory · azure=union · green=heal · white=dream · gray=boredom
 *   Union:    aligned frequencies (adjacent on the spectrum) merge for 10s; initiator keeps 60% on split
 *   Stages:   the growth arc Spark → World-Jelly maps to the field's rung ladder (forge→observer→body→system)
 */
(function (root) {
  'use strict';

  var DENSITY = 0.8;   // plasmatic bodies are less dense than rock

  var MIN_RADIUS = 0.01;   // the Spark floor — never smaller than 1cm, so there is ALWAYS food small enough to eat (no death spiral)
  var MIN_MASS = (4 / 3) * Math.PI * Math.pow(MIN_RADIUS, 3) * DENSITY;

  var WIN_RADIUS = 100000;   // World-Jelly — big enough to eat the Moon (the endgame)

  var GRAB_REACH = 1.5;      // the jelly's mouth is bigger than its body: it grabs food this far out (drawn units)

  var FREQUENCIES = {
    gold:   { label: 'hope',     mass: 3.0, intelligence: 1,  union: 0,  damage: 0, color: 0xffd700 },
    silver: { label: 'fear',     mass: 0.9, intelligence: 0,  union: 0,  damage: 0, color: 0xc0c0c0 },
    black:  { label: 'trauma',   mass: -0.1, intelligence: -2, union: 0,  damage: 1, color: 0x000000 },
    violet: { label: 'memory',   mass: 0.5, intelligence: 5,  union: 0,  damage: 0, color: 0x9b59b6 },
    azure:  { label: 'union',    mass: 1.0, intelligence: 0,  union: 25, damage: 0, color: 0x3498db },
    green:  { label: 'healing',  mass: 0.3, intelligence: 0,  union: 0,  damage: -1, color: 0x2ecc71 },
    white:  { label: 'dream',    mass: 0.8, intelligence: 2,  union: 0,  damage: 0, color: 0xffffff },
    gray:   { label: 'boredom',  mass: 0.1, intelligence: 0,  union: 0,  damage: 0, color: 0x888888 }
  };

  // the frequency spectrum — black (trauma) at the cold end, gold (hope) at the warm end.
  // alignment for union is ADJACENCY on this spectrum.
  var SPECTRUM = ['black', 'gray', 'silver', 'white', 'violet', 'azure', 'green', 'gold'];

  // the growth arc — thresholds in metres, named after the mythos (maps to the field's rung ladder)
  var STAGES = [
    { radius: 0.02,      name: 'Spark' },
    { radius: 0.1,       name: 'Flicker' },
    { radius: 0.5,       name: 'Drifter' },
    { radius: 2,         name: 'Shaper' },
    { radius: 10,        name: 'Weaver' },
    { radius: 50,        name: 'Vessel' },
    { radius: 200,       name: 'Forge' },
    { radius: 1000,      name: 'Crucible' },
    { radius: 10000,     name: 'Moon-Kissed' },
    { radius: 100000,    name: 'World-Jelly' }
  ];

  function radiusFromMass(mass, density) {
    var d = density || DENSITY;
    var v = Math.max(0, +mass || 0) / d;
    return Math.cbrt((3 * v) / (4 * Math.PI));
  }
  function massFromRadius(radius, density) {
    var d = density || DENSITY;
    return (4 / 3) * Math.PI * Math.pow(Math.max(0, +radius || 0), 3) * d;
  }

  function stageName(radius) {
    var r = Math.max(0, +radius || 0), name = STAGES[0].name;
    for (var i = 0; i < STAGES.length; i++) if (r >= STAGES[i].radius) name = STAGES[i].name;
    return name;
  }

  function freqIndex(f) { var i = SPECTRUM.indexOf(f); return i < 0 ? SPECTRUM.indexOf('violet') : i; }

  function won(jelly) { return !!jelly && jelly.radius >= WIN_RADIUS; }

  function makeJelly(opts) {
    opts = opts || {};
    var radius = opts.radius || 0.02;
    var density = opts.density || DENSITY;
    return {
      radius: radius,
      mass: opts.mass != null ? opts.mass : massFromRadius(radius, density),
      density: density,
      frequency: opts.frequency || 'violet',
      intelligence: opts.intelligence || 0,
      unionCharge: opts.unionCharge || 0,
      unionCount: opts.unionCount || 0,
      absorbed: [],
      stunned: !!opts.stunned,
      lastUnionAt: opts.lastUnionAt || 0,
      alive: true
    };
  }

  function makeWisp(frequency, radius, mass) {
    var f = FREQUENCIES[frequency] || FREQUENCIES.gray;
    var r = radius || 0.05;
    return { frequency: frequency, radius: r, mass: mass != null ? mass : massFromRadius(r), color: f.color, label: f.label };
  }

  // can I absorb it? smaller = yes; bigger = knockback; black thorns always hurt
  function canAbsorb(jelly, target) {
    if (!target) return false;
    if (target.frequency === 'black') return true;
    return target.radius < jelly.radius;
  }

  // absorb: apply the frequency's effect (pure — returns the delta, does not mutate the target)
  function absorb(jelly, target) {
    if (!jelly || !target) return null;
    var f = FREQUENCIES[target.frequency] || FREQUENCIES.gray;
    var dmass;
    if (f.damage > 0) {
      // trauma: it remembers you — lose a fraction of YOUR mass (survivable), not the thorn's whole mass (instant death)
      dmass = -jelly.mass * Math.abs(f.mass);
    } else {
      dmass = f.mass * (target.mass || 0);
    }
    var dintel = f.intelligence;
    var dunion = f.union;
    jelly.mass = Math.max(MIN_MASS, jelly.mass + dmass);
    jelly.intelligence = Math.max(0, jelly.intelligence + dintel);
    jelly.unionCharge = Math.min(100, Math.max(0, jelly.unionCharge + dunion));
    jelly.absorbed.push({ frequency: target.frequency, mass: target.mass, at: Date.now() });
    if (jelly.absorbed.length > 200) jelly.absorbed.shift();
    jelly.radius = radiusFromMass(jelly.mass, jelly.density);
    return { dmass: dmass, dintel: dintel, dunion: dunion, hurt: f.damage > 0, healed: f.damage < 0 };
  }

  // knockback: a bigger body flings you back, drops your last meal, and shrinks you
  function knockback(jelly) {
    var dropped = jelly.absorbed.length ? jelly.absorbed.pop() : null;
    jelly.mass = Math.max(MIN_MASS, jelly.mass * 0.95);
    jelly.radius = radiusFromMass(jelly.mass, jelly.density);
    jelly.stunned = true;
    return { dropped: dropped, shrink: 0.95 };
  }

  // union: aligned frequencies merge for a window; initiator keeps 60% on split
  function tryUnion(a, b, opts) {
    opts = opts || {};
    var cost = opts.cost != null ? opts.cost : 50;
    var adjacency = opts.adjacency != null ? opts.adjacency : 1;
    var duration = opts.duration || 10000;
    if (!a || !b || !a.alive || !b.alive) return { error: 'no-body' };
    if (a.unionCharge < cost || b.unionCharge < cost) return { error: 'charge', need: cost };
    var gap = Math.abs(freqIndex(a.frequency) - freqIndex(b.frequency));
    if (gap > adjacency) return { error: 'misaligned', gap: gap };
    // union is leverage: the combined mass MULTIPLIES briefly (the mythos's "your combined mass multiplies")
    var bonus = opts.bonus != null ? opts.bonus : 1.5;
    var unionMass = (a.mass + b.mass) * bonus;
    var union = {
      a: a, b: b, initiator: a,
      mass: unionMass,
      radius: radiusFromMass(unionMass, a.density),
      frequency: a.frequency,
      bornAt: Date.now(), duration: duration
    };
    a.unionCharge = 0; b.unionCharge = 0;
    a.unionCount++; b.unionCount++;
    a.lastUnionAt = b.lastUnionAt = Date.now();
    return union;
  }

  // resolve the union: 60/40 split, the initiator keeps the 60
  function resolveUnion(union) {
    var total = union.mass;
    union.a.mass = total * 0.6;
    union.b.mass = total * 0.4;
    union.a.radius = radiusFromMass(union.a.mass, union.a.density);
    union.b.radius = radiusFromMass(union.b.mass, union.b.density);
    return { a: union.a, b: union.b, total: total };
  }

  // counter-force: loneliness decay — alone > 5 min, mass fades toward gray
  function tick(jelly, now) {
    if (!jelly || !jelly.alive) return null;
    var since = (now || Date.now()) - (jelly.lastUnionAt || 0);
    var lonely = since > 300000;
    if (lonely) {
      jelly.mass = Math.max(1e-8, jelly.mass * 0.99);
      jelly.radius = radiusFromMass(jelly.mass, jelly.density);
    }
    return { lonely: lonely, sinceUnion: since };
  }

  var API = {
    DENSITY: DENSITY, MIN_RADIUS: MIN_RADIUS, WIN_RADIUS: WIN_RADIUS, GRAB_REACH: GRAB_REACH, FREQUENCIES: FREQUENCIES, SPECTRUM: SPECTRUM, STAGES: STAGES,
    radiusFromMass: radiusFromMass, massFromRadius: massFromRadius, stageName: stageName,
    freqIndex: freqIndex, won: won, makeJelly: makeJelly, makeWisp: makeWisp,
    canAbsorb: canAbsorb, absorb: absorb, knockback: knockback,
    tryUnion: tryUnion, resolveUnion: resolveUnion, tick: tick
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // growth round-trips through the sphere-volume formula
      assert.ok(Math.abs(radiusFromMass(massFromRadius(0.02)) - 0.02) < 1e-12, 'radius ↔ mass round-trips');
      assert.ok(Math.abs(massFromRadius(0.02) - (4 / 3) * Math.PI * 0.02 * 0.02 * 0.02 * DENSITY) < 1e-15, 'a 2cm jelly has the exact sphere mass');
      assert.ok(radiusFromMass(0) === 0, 'zero mass is zero radius');
      assert.ok(radiusFromMass(-5) === 0, 'negative mass is refused, not NaN');

      // the growth arc names map to the rung ladder thresholds
      assert.strictEqual(stageName(0.02), 'Spark', '2cm is a Spark');
      assert.strictEqual(stageName(0.1), 'Flicker');
      assert.strictEqual(stageName(0.5), 'Drifter');
      assert.strictEqual(stageName(50), 'Vessel');
      assert.strictEqual(stageName(200), 'Forge');
      assert.strictEqual(stageName(100000), 'World-Jelly', '100km is a World-Jelly');
      assert.strictEqual(stageName(0), 'Spark', 'zero still has a name');
      assert.strictEqual(won(makeJelly({ radius: 0.02 })), false, 'a Spark cannot eat the Moon');
      assert.strictEqual(won(makeJelly({ radius: WIN_RADIUS })), true, 'a World-Jelly can eat the Moon');

      // absorption: gold grows, violet gives wisdom, azure charges the union, black wounds
      var j = makeJelly({ radius: 0.02 });
      var d = absorb(j, makeWisp('gold', 0.01));
      assert.ok(j.mass > massFromRadius(0.02), 'gold grows you');
      assert.strictEqual(j.intelligence, 1, 'gold is +1 intelligence');
      assert.strictEqual(d.hurt, false, 'gold never hurts');

      absorb(j, makeWisp('violet', 0.01));
      assert.strictEqual(j.intelligence, 6, 'violet is +5 intelligence');

      absorb(j, makeWisp('azure', 0.01));
      assert.strictEqual(j.unionCharge, 25, 'azure is +25 union charge');

      var beforeMass = j.mass;
      var wound = absorb(j, makeWisp('black', 0.01));
      assert.ok(j.mass < beforeMass, 'black shrinks you');
      assert.ok(j.mass > beforeMass * 0.7, 'but a thorn hit is survivable (loses a fraction, not everything)');
      assert.ok(j.intelligence < 6, 'black dumbs you');
      assert.strictEqual(wound.hurt, true, 'black is flagged as hurt');

      // the Spark floor: never shrink below 1cm, so food is always reachable (no death spiral)
      var floor = makeJelly({ radius: 0.02 });
      for (var fi = 0; fi < 50; fi++) absorb(floor, makeWisp('black', 0.05));
      assert.ok(floor.radius >= MIN_RADIUS - 1e-12, 'the jelly never shrinks below the Spark floor (got ' + floor.radius + ')');

      // size comparison: only smaller can be absorbed; black always hits
      assert.strictEqual(canAbsorb(j, makeWisp('gold', 0.01)), true, 'smaller is absorbable');
      assert.strictEqual(canAbsorb(j, makeWisp('gold', j.radius * 2)), false, 'bigger is NOT absorbable');
      assert.strictEqual(canAbsorb(j, makeWisp('black', j.radius * 10)), true, 'black always hits regardless of size');

      // knockback drops the last meal + shrinks + stuns
      var memBefore = j.absorbed.length;
      var kb = knockback(j);
      assert.strictEqual(j.absorbed.length, memBefore - 1, 'knockback drops the last meal');
      assert.strictEqual(kb.shrink, 0.95, 'knockback shrinks by 5%');
      assert.strictEqual(j.stunned, true, 'knockback stuns');

      // union: misaligned frequencies refuse; aligned merge and split 60/40
      var a = makeJelly({ radius: 0.5, frequency: 'gold', unionCharge: 100 });
      var b = makeJelly({ radius: 0.4, frequency: 'black', unionCharge: 100 });
      assert.strictEqual(tryUnion(a, b).error, 'misaligned', 'gold and black are too far apart on the spectrum');

      var c = makeJelly({ radius: 0.5, frequency: 'azure', unionCharge: 100 });
      var d2 = makeJelly({ radius: 0.4, frequency: 'green', unionCharge: 100 });
      var u = tryUnion(c, d2);
      assert.ok(u && u.mass, 'azure and green (adjacent) merge');
      assert.strictEqual(u.initiator, c, 'the initiator leads');
      assert.strictEqual(c.unionCharge, 0, 'union consumes the charge');

      var split = resolveUnion(u);
      assert.ok(Math.abs(split.a.mass - split.total * 0.6) < 1e-12, 'initiator keeps 60%');
      assert.ok(Math.abs(split.b.mass - split.total * 0.4) < 1e-12, 'the other keeps 40%');
      assert.ok(Math.abs(split.a.mass + split.b.mass - split.total) < 1e-12, 'mass is conserved');
      assert.ok(split.total > c.mass + d2.mass, 'union is leverage — the combined mass multiplies (bonus)');

      // counter-force: loneliness decay after 5 minutes
      var lone = makeJelly({ radius: 1, lastUnionAt: Date.now() - 300001 });
      var m0 = lone.mass;
      var tk = tick(lone, Date.now());
      assert.strictEqual(tk.lonely, true, 'alone > 5 min is lonely');
      assert.ok(lone.mass < m0, 'loneliness fades mass toward gray');
      var fresh = tick(makeJelly({ lastUnionAt: Date.now() }), Date.now());
      assert.strictEqual(fresh.lonely, false, 'freshly united is not lonely');

      console.log('🟢 jellyforge-core PASS — growth, 8 frequencies, absorption, union 60/40, knockback, stages, loneliness');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeCore = API;
})(typeof window !== 'undefined' ? window : globalThis);
