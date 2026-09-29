/* dreamfield1-ava-bot.js — AVA BOT v1 assembly: head + claw hand + graticule, ONE bot, ONE anchor.
 *
 * The capstone that closes the ava-bot arc. Three parts already built and tested separately —
 * the helmet (head-craft), the claw grappler (hands-as-verbs), the graticule (Earth anti-lost) —
 * are here assembled into one mount: the claw wears the bot's hand, the graticule is the anchor.
 *
 *   Dreamfield1AvaBot.botManifest()  -> the bot's identity (pure)
 *   Dreamfield1AvaBot.handOffset()   -> the wear-point (the avatar's right hand, pure)
 *   Dreamfield1AvaBot.mount(THREE)   -> wear the claw on the hand + bind the graticule anchor
 *
 * Node self-test: `node public/dreamfield1/dreamfield1-ava-bot.js`
 */
(function (root) {
  'use strict';
  var Claw = root.Dreamfield1ClawHand || (typeof require !== 'undefined' ? require('./dreamfield1-claw-hand') : null);
  var Graticule = root.Dreamfield1Graticule || (typeof require !== 'undefined' ? require('./dreamfield1-graticule') : null);

  // pure: what an ava bot v1 IS — three parts, one anchor
  function botManifest() {
    return {
      name: 'ava-bot-v1',
      parts: {
        head: 'bleevr helmet (scene 1bd46c3f) — the body',
        hand: 'claw1 grappler (scene 36566435) — the verb',
        scale: 'graticule — 7-band altitude→tone, home bearing',
      },
      anchor: {
        kind: 'earth',
        rule: 'Earth is always the reference',
        bearing: '0° = facing home · 180° = behind',
        sweetSpot: 'marble band — 1R = 6,371 km = 100 units (G3 / 196 Hz)',
      },
      verb: 'grapple',
    };
  }

  // pure: the wear-point — the avatar's RIGHT hand (mirrors aug_hands.hR in dreamfield1-avatar.js)
  function handOffset() { return { x: -0.35, y: -0.1, z: 0.15 }; }

  function mount(THREE, opts) {
    if (typeof document === 'undefined') return null;
    opts = opts || {};
    var scene = opts.scene || root.__earthRoot || root.__dfScene;
    var handPos = opts.handPos || handOffset();
    var manifest = botManifest();

    // 1. wear the claw on the bot's hand — the hand IS the wear-point, the elbow is the pivot
    var claw = Claw ? Claw.mount(THREE, {
      scene: scene, hand: opts.hand || 'R', scale: opts.scale || 1,
      getAnchor: function () { return handPos; },
      hitTest: opts.hitTest, onEffect: opts.onEffect, onReady: opts.onClawReady,
    }) : null;

    // 2. the anti-lost anchor — altitude→tone, home bearing, and the spawn sweet spot
    var anchor = Graticule ? {
      bearingToEarth: Graticule.bearingToEarth, toneFor: Graticule.toneFor,
      spawnAt: Graticule.spawnAt, sweetSpot: Graticule.spawnAt('marble'),
    } : null;

    root.__avaBot = { manifest: manifest, claw: claw, anchor: anchor, hand: handPos };
    return root.__avaBot;
  }

  var API = { botManifest: botManifest, handOffset: handOffset, mount: mount };
  root.Dreamfield1AvaBot = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── self-test (pure only) ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var m = botManifest();
    assert.strictEqual(m.name, 'ava-bot-v1', 'named');
    assert.ok(m.parts.head && m.parts.hand && m.parts.scale, 'three parts — head + hand + scale');
    assert.strictEqual(m.anchor.kind, 'earth', 'one anchor: Earth');
    assert.strictEqual(m.verb, 'grapple', 'the verb');
    var h = handOffset();
    assert.strictEqual(h.x, -0.35, 'right-hand wear-point x');
    assert.strictEqual(h.y, -0.1, 'right-hand wear-point y');
    // the anchor resolves — the marble sweet spot is the 1R spawn
    var sweet = Graticule.spawnAt('marble');
    assert.ok(sweet && Math.abs(sweet.altUnits - 100) < 0.01, 'marble sweet spot = 100 units (1R)');
    console.log('🟢 dreamfield1-ava-bot PASS — head + claw hand + graticule, one bot, one Earth anchor');
  }
})(typeof window !== 'undefined' ? window : globalThis);
