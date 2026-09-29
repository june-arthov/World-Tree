/* dreamfield1-hands.js — hands as VERBS (RALPH-HAND-TOOLS-PLAN.md · Phase B core).
 *
 * A hand is not geometry; a hand is a VERB. This module is the verb half: the registry of what a
 * hand DOES (grapple/punch/boost/drill/cut/weld/laser/paint/music/splat), the MIRROR for the
 * opposite arm (A/B · L/R), and the grapple physics (trajectory + catapult) that the re-parent
 * blend consumes — the "kinematic exchange of handle vs handler" in one pure function.
 *
 * The mirror matters because the claw ships as a RIGHT hand (scene 36566435, root `elbow`); the
 * left arm is the same verb wearing mirrored geometry. mirrorManifest flips handedness + part names
 * but KEEPS the verb — a left grapple is the same grapple.
 *
 * Pure (node-testable): VERBS, mirrorName, mirrorManifest, grapple, catapult, verbFor.
 * Node self-test: `node public/dreamfield1/dreamfield1-hands.js`
 */
(function (root) {
  'use strict';

  // ── the verb registry — what a hand DOES. input = the human/AI verb grammar; prim = the mechanic. ──
  var VERBS = {
    grapple: { kind: 'grapple', glyph: '🪝', input: ['fire', 'hold', 'release'], prim: 'reparent-blend', params: { range: 300, pull: 2.4, torque: 0.5 } },
    punch:   { kind: 'punch',   glyph: '👊', input: ['swing', 'impact'],       prim: 'impulse',       params: { impulse: 8, knockback: 1.5 } },
    boost:   { kind: 'boost',   glyph: '🚀', input: ['hold', 'release'],       prim: 'thrust',        params: { thrust: 40, drag: 0.4 } },
    drill:   { kind: 'drill',   glyph: '🛠', input: ['hold'],                  prim: 'cut',           params: { rate: 1 } },
    cut:     { kind: 'cut',     glyph: '✂️', input: ['swipe'],                 prim: 'split',         params: { min: 0.05 } },
    weld:    { kind: 'weld',    glyph: '🔥', input: ['hold'],                  prim: 'join',          params: { radius: 1 } },
    laser:   { kind: 'laser',   glyph: '🔦', input: ['hold'],                  prim: 'beam',          params: { range: 800 } },
    paint:   { kind: 'paint',   glyph: '🖌', input: ['hold', 'swipe'],         prim: 'trail',         params: { width: 0.3, life: 30 } },
    music:   { kind: 'music',   glyph: '🎵', input: ['hold', 'strike'],        prim: 'note',          params: { octave: 'C2-C5' } },
    splat:   { kind: 'splat',   glyph: '✨', input: ['hold', 'sweep'],         prim: 'gauss',         params: { sigma: 0.2 } },
  };

  function verbFor(kind) { return VERBS[String(kind || '').toLowerCase()] || null; }

  // ── the mirror — the opposite arm is the same verb, mirrored geometry ──
  function mirrorName(name) {
    var n = String(name || '');
    if (/_R$/i.test(n)) return n.replace(/_R$/i, '_L');
    if (/_L$/i.test(n)) return n.replace(/_L$/i, '_R');
    return n + '_L';                          // source ships right-handed → mirrored is _L
  }

  // flip a hand manifest across the midline: handedness R↔L, part names mirrored, verb kept.
  function mirrorManifest(m) {
    if (!m || typeof m !== 'object') return null;
    var out = JSON.parse(JSON.stringify(m));
    out.hand = (m.hand === 'R') ? 'L' : (m.hand === 'L' ? 'R' : 'L');
    if (m.mesh && typeof m.mesh === 'object') {
      out.mesh = {};
      for (var k in m.mesh) {
        // mirror the PART NAMES (values); root/head/claws are structural ROLES, not handed names
        out.mesh[k] = (k === 'claws' && Array.isArray(m.mesh[k])) ? m.mesh[k].map(mirrorName) : mirrorName(m.mesh[k]);
      }
    }
    if (m.verb && m.verb.pivot) out.verb.pivot = mirrorName(m.verb.pivot);
    if (m.verb && m.verb.head) out.verb.head = mirrorName(m.verb.head);
    out.mirrored = true;
    out.mirroredFrom = m.name || m.id || null;
    out.name = mirrorName(m.name || '');
    return out;
  }

  // ── the grapple physics (Phase A core) ──
  // Fire: does the arm reach the target? Returns the ray result the shooter + grab consume.
  function grapple(origin, target, params) {
    params = params || {};
    var range = params.range != null ? params.range : 300;
    var dx = target.x - origin.x, dy = target.y - origin.y, dz = target.z - origin.z;
    var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var dir = dist > 0 ? { x: dx / dist, y: dy / dist, z: dz / dist } : { x: 0, y: 0, z: 0 };
    var reachable = dist > 0 && dist <= range;
    return { reachable: reachable, distance: dist, dir: dir, hitPoint: reachable ? { x: target.x, y: target.y, z: target.z } : null };
  }

  // Catapult: the kinematic exchange. The pivot transferred to `anchor`; the handler is pulled toward
  // it, faster the farther they are (a rubber-band tether). This velocity is what the re-parent blend
  // applies for the "moment of transference through virtual space".
  function catapult(handlerPos, anchor, params) {
    params = params || {};
    var pull = params.pull != null ? params.pull : 2.4;
    var dx = anchor.x - handlerPos.x, dy = anchor.y - handlerPos.y, dz = anchor.z - handlerPos.z;
    var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!dist) return { x: 0, y: 0, z: 0 };
    var v = pull * Math.sqrt(dist);            // spring-like: farther = faster
    return { x: dx / dist * v, y: dy / dist * v, z: dz / dist * v, speed: v };
  }

  var API = { VERBS: VERBS, verbFor: verbFor, mirrorName: mirrorName, mirrorManifest: mirrorManifest, grapple: grapple, catapult: catapult };

  // ── the dreamball hand addon (Phase C core): geometry + verb, saveable / tradeable ──
  function buildHandAddon(spec) {
    spec = spec || {};
    var kind = (spec.verb && spec.verb.kind) || 'grapple';
    var verb = verbFor(kind);
    return {
      name: String(spec.name || 'hand-' + Date.now().toString(36)).slice(0, 60),
      hand: spec.hand === 'L' ? 'L' : 'R',
      sceneId: String(spec.sceneId || '').slice(0, 40) || null,
      mesh: {
        root: String(spec.mesh && spec.mesh.root || 'elbow').slice(0, 48),
        head: String(spec.mesh && spec.mesh.head || 'lights_ball_hand').slice(0, 48),
        claws: Array.isArray(spec.mesh && spec.mesh.claws) ? spec.mesh.claws.slice(0, 12).map(String) : []
      },
      palette: Array.isArray(spec.palette) ? spec.palette.slice(0, 20) : [],
      verb: {
        kind: verb ? verb.kind : kind,
        pivot: String(spec.verb && spec.verb.pivot || 'elbow').slice(0, 48),
        head: String(spec.verb && spec.verb.head || 'lights_ball_hand').slice(0, 48),
        params: Object.assign({}, verb ? verb.params : {}, (spec.verb && spec.verb.params) || {})
      }
    };
  }
  function validateHandAddon(m) {
    var e = [];
    if (!m || typeof m !== 'object') return { ok: false, errors: ['not an object'] };
    if (!m.name) e.push('name required');
    if (m.hand !== 'R' && m.hand !== 'L') e.push('hand must be R or L');
    if (!m.mesh || !m.mesh.root) e.push('mesh.root (pivot) required');
    if (!m.mesh || !m.mesh.head) e.push('mesh.head (payload) required');
    if (!m.verb || !m.verb.kind || !verbFor(m.verb.kind)) e.push('verb.kind must be a known verb');
    return { ok: e.length === 0, errors: e };
  }
  API.buildHandAddon = buildHandAddon;
  API.validateHandAddon = validateHandAddon;

  // ── Phase A: the grapple state machine — fire → fired → grabbed → release → catapult ──
  function grappleTransition(state, input, reachable) {
    switch (state) {
      case 'idle':    return input === 'fire' ? { state: 'fired', effect: 'shoot' } : { state: 'idle', effect: null };
      case 'fired':   if (!reachable) return { state: 'retracting', effect: 'miss' };
                      return input === 'hold' ? { state: 'grabbed', effect: 'grab' } : { state: 'fired', effect: 'in-flight' };
      case 'grabbed': return input === 'release' ? { state: 'idle', effect: 'catapult' } : { state: 'grabbed', effect: 'hold' };
      case 'retracting': return { state: 'idle', effect: null };
      default:        return { state: 'idle', effect: null };
    }
  }

  // ── Phase E: the remaining verb mechanics — one dispatch, every verb has a concrete effect ──
  function mechanic(kind, args) {
    args = args || {};
    var v = verbFor(kind);
    if (!v) return null;
    switch (v.kind) {
      case 'punch':   var m = args.mass != null ? args.mass : 1, s = args.impactSpeed != null ? args.impactSpeed : 0;
                      return { kind: 'punch', impulse: v.params.impulse * m * s, knockback: v.params.knockback };
      case 'boost':   return { kind: 'boost', velocity: v.params.thrust * (args.holdTime || 0), drag: v.params.drag };
      case 'laser':   return { kind: 'laser', origin: args.origin, dir: args.dir, range: v.params.range };
      case 'splat':   return { kind: 'splat', pos: args.pos, sigma: v.params.sigma };
      case 'music':   return { kind: 'music', freq: (typeof args.toneFor === 'function') ? args.toneFor(args.altKm) : null };
      case 'drill':   return { kind: 'drill', rate: v.params.rate };
      case 'cut':     return { kind: 'cut', min: v.params.min };
      case 'weld':    return { kind: 'weld', radius: v.params.radius };
      case 'paint':   return { kind: 'paint', width: v.params.width, life: v.params.life };
      case 'grapple': return { kind: 'grapple', reach: args.reach, pull: args.pull };
      default:        return { kind: v.kind };
    }
  }

  // ── Phase C: the canonical signing statement — deterministic, what IdentiKey signs ──
  function signStatement(addon) {
    var m = buildHandAddon(addon);   // normalize first → stable field order
    return 'hand-addon|' + JSON.stringify([m.name, m.hand, m.sceneId, m.mesh, m.verb.kind, m.verb.pivot, m.verb.head]);
  }

  API.grappleTransition = grappleTransition;
  API.mechanic = mechanic;
  API.signStatement = signStatement;

  root.Dreamfield1Hands = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── self-test ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    assert.strictEqual(Object.keys(VERBS).length, 10, 'ten verbs in the registry');
    assert.strictEqual(verbFor('grapple').prim, 'reparent-blend', 'grapple rides the re-parent blend');
    assert.strictEqual(verbFor('punch').prim, 'impulse');
    assert.strictEqual(verbFor('NONSENSE'), null, 'unknown verb refused');

    // mirror: R↔L, keep the verb
    assert.strictEqual(mirrorName('claw_R'), 'claw_L');
    assert.strictEqual(mirrorName('claw_L'), 'claw_R');
    assert.strictEqual(mirrorName('elbow'), 'elbow_L', 'un-suffixed (right) → _L');
    var m = { name: 'claw1', hand: 'R', mesh: { root: 'elbow', head: 'lights_ball_hand', claws: ['claw1', 'claw2'] }, verb: { kind: 'grapple', pivot: 'elbow', head: 'lights_ball_hand', params: {} } };
    var mm = mirrorManifest(m);
    assert.strictEqual(mm.hand, 'L');
    assert.strictEqual(mm.verb.kind, 'grapple', 'the verb survives the mirror');
    assert.strictEqual(mm.verb.pivot, 'elbow_L');
    assert.strictEqual(mm.verb.head, 'lights_ball_hand_L');
    assert.strictEqual(mm.mesh.root, 'elbow_L', 'pivot part name mirrored');
    assert.strictEqual(mm.mesh.head, 'lights_ball_hand_L');
    assert.deepStrictEqual(mm.mesh.claws, ['claw1_L', 'claw2_L'], 'claw names mirrored');
    assert.strictEqual(mm.mirrored, true);
    assert.strictEqual(mirrorManifest(null), null);

    // grapple: reach + direction
    var g = grapple({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 100 }, { range: 300 });
    assert.strictEqual(g.reachable, true);
    assert.strictEqual(g.distance, 100);
    assert.strictEqual(g.dir.z, 1, 'fires along +z toward the target');
    var gFar = grapple({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1000 }, { range: 300 });
    assert.strictEqual(gFar.reachable, false, 'beyond range → no grab');
    assert.strictEqual(gFar.hitPoint, null);
    assert.strictEqual(grapple({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { range: 300 }).reachable, false, 'zero distance → no self-grab');

    // catapult: toward the anchor, faster when farther, zero at the anchor
    var c = catapult({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 100 }, { pull: 2.4 });
    assert.ok(c.z > 0 && Math.abs(c.x) < 1e-9, 'pulls straight toward the anchor');
    assert.ok(Math.abs(c.speed - 2.4 * 10) < 1e-9, 'speed = pull·√distance');
    var cNear = catapult({ x: 0, y: 0, z: 99 }, { x: 0, y: 0, z: 100 }, { pull: 2.4 });
    assert.ok(cNear.speed < c.speed, 'closer = slower pull');
    var cZero = catapult({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, {});
    assert.deepStrictEqual(cZero, { x: 0, y: 0, z: 0 }, 'at the anchor → no velocity');

    // the dreamball hand addon: build → validate, mirror-aware, verb-aware
    var a = buildHandAddon({ name: 'claw1', hand: 'R', sceneId: '36566435', mesh: { root: 'elbow', head: 'lights_ball_hand' }, verb: { kind: 'grapple' } });
    assert.strictEqual(a.verb.kind, 'grapple');
    assert.strictEqual(a.mesh.root, 'elbow');
    assert.strictEqual(validateHandAddon(a).ok, true, 'a built claw is valid');
    assert.strictEqual(validateHandAddon({}).ok, false, 'empty is invalid');
    assert.strictEqual(validateHandAddon({ name: 'x', hand: 'R', mesh: { root: 'a', head: 'b' }, verb: { kind: 'nope' } }).ok, false, 'unknown verb invalid');
    assert.strictEqual(validateHandAddon(mirrorManifest(a)).ok, true, 'a mirrored claw is still a valid addon');

    // grapple state machine: fire → fired → grabbed → release → catapult
    assert.deepStrictEqual(grappleTransition('idle', 'fire', false), { state: 'fired', effect: 'shoot' });
    assert.strictEqual(grappleTransition('fired', 'hold', true).effect, 'grab');
    assert.strictEqual(grappleTransition('fired', 'hold', false).effect, 'miss');
    assert.strictEqual(grappleTransition('grabbed', 'release', true).effect, 'catapult');
    assert.strictEqual(grappleTransition('grabbed', 'hold', true).state, 'grabbed');
    assert.strictEqual(grappleTransition('idle', 'hold', true).state, 'idle', 'no fire → stays idle');

    // mechanics dispatch
    var pk = mechanic('punch', { mass: 2, impactSpeed: 3 });
    assert.ok(Math.abs(pk.impulse - 8 * 2 * 3) < 1e-9, 'punch impulse = impulse·mass·speed');
    var bo = mechanic('boost', { holdTime: 2 });
    assert.ok(Math.abs(bo.velocity - 40 * 2) < 1e-9, 'boost velocity = thrust·holdTime');
    assert.strictEqual(mechanic('laser', {}).range, 800, 'laser uses its registry range');
    assert.strictEqual(mechanic('music', { toneFor: function () { return 196; }, altKm: 6371 }).freq, 196, 'music maps altitude to tone');
    assert.strictEqual(mechanic('nope'), null, 'unknown verb → null');

    // sign statement: deterministic
    var st = signStatement({ name: 'claw1', hand: 'R', sceneId: '36566435', mesh: { root: 'elbow', head: 'lights_ball_hand' }, verb: { kind: 'grapple' } });
    assert.ok(st.indexOf('hand-addon|') === 0, 'statement is prefixed');
    assert.ok(st.indexOf('claw1') >= 0 && st.indexOf('elbow') >= 0, 'statement carries the addon');
    assert.strictEqual(st, signStatement({ name: 'claw1', hand: 'R', sceneId: '36566435', mesh: { root: 'elbow', head: 'lights_ball_hand' }, verb: { kind: 'grapple' } }), 'deterministic');

    console.log('🟢 dreamfield1-hands PASS — 10 verbs, mirror R↔L, grapple+catapult, addon build/validate, state machine, mechanics, sign statement');
  }
})(typeof window !== 'undefined' ? window : globalThis);
