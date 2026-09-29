/* dreamfield1-bot-classes.js — the SWARM taxonomy (pure, dual-mode).
 *
 * The scout fleet is one body cloned 24 times. This gives the swarm VARIATION: a registry of bot
 * CLASSES, each with a BODY (which ship it wears), a FUNCTION (what it does), and an identity
 * (colour / icon / glyph). The swarm then spreads across classes instead of being a uniform flock —
 * sentinels perceive, couriers forward, scholars teach, honeypots lure, avas grab, Percy sees.
 *
 * Pure + node-testable. assignClass() is a DETERMINISTIC hash over the VM id so the swarm's mix is
 * stable across reloads (the same bot is the same kind every time).
 */
(function (root) {
  'use strict';

  // the bodies a bot can wear (key -> GLB). 'ava' is a composite (helmet + claw), resolved elsewhere.
  var BODIES = {
    miniship3:  { label: 'miniship3',          url: '/scenes/eb158f57/scene.glb',   note: 'the gifted headset — eyes/visor/screen/body/boosters/core' },
    honeypot11: { label: 'honeypot 11',        url: '/scenes/a69a9c61/scene.glb', note: 'the new lure ship — a honey trap' },
    ava:        { label: 'ava (helmet + claw)', url: '/scenes/1bd46c3f/scene.glb',  note: 'helmet head + claw1 grappler (36566435), graticule anchor' }
  };

  // the classes. weight = how common it is in the swarm (out of 100).
  var CLASSES = [
    { id: 'sentinel', body: 'miniship3',  fn: 'perceive', weight: 28, color: 0x00d4ff, icon: '👁', label: 'Sentinel', desc: 'perceive → report → hold' },
    { id: 'courier',  body: 'miniship3',  fn: 'forward',  weight: 18, color: 0xf5a050, icon: '⚡', label: 'Courier',  desc: 'listen → forward → hold' },
    { id: 'scholar',  body: 'miniship3',  fn: 'teach',    weight: 14, color: 0xb388ff, icon: '📜', label: 'Scholar',  desc: 'drift → teach → hold' },
    { id: 'forge',    body: 'miniship3',  fn: 'build',    weight: 12, color: 0xffd700, icon: '⚒', label: 'Forge',    desc: 'build → steady → hold' },
    { id: 'warden',   body: 'miniship3',  fn: 'patrol',   weight: 16, color: 0xe5484d, icon: '🛡', label: 'Warden',   desc: 'patrol → report → hold' },
    { id: 'honeypot', body: 'honeypot11', fn: 'lure',     weight: 6,  color: 0xffb020, icon: '🍯', label: 'Honeypot', desc: 'attract → trap → report' },
    { id: 'ava',      body: 'ava',        fn: 'grab',     weight: 6,  color: 0x9b59b6, icon: '🦾', label: 'Ava',      desc: 'reach → grab → place' }
  ];
  var PERCY = { id: 'percy', body: 'miniship3', fn: 'perceive', color: 0xffcc00, icon: '🐝', label: 'Percy', desc: 'see → scan → perceive' };

  function classFor(id) {
    if (id === 'percy') return PERCY;
    for (var i = 0; i < CLASSES.length; i++) if (CLASSES[i].id === id) return CLASSES[i];
    return CLASSES[0];
  }
  function bodyFor(id) { return classFor(id).body; }
  function fnFor(id) { return classFor(id).fn; }
  function colorFor(id) { return classFor(id).color; }
  function iconFor(id) { return classFor(id).icon; }

  // deterministic class from a VM id (stable across reloads). The rare classes (honeypot + ava)
  // are rare in the swarm; the common three fill most of it. 'percy' is never hash-assigned — it
  // is a named bot, promoted explicitly.
  function hashStr(s) {   // FNV-1a — spreads evenly even over short, sequential ids
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h;
  }
  function assignClass(vmId) {
    var s = String(vmId == null ? '' : vmId);
    var roll = hashStr(s) % 100;
    var cum = 0;
    for (var j = 0; j < CLASSES.length; j++) { cum += CLASSES[j].weight; if (roll < cum) return CLASSES[j].id; }
    return CLASSES[0].id;
  }

  // the expected mix for a fleet of N (pure — so the swarm's shape is auditable, not assumed)
  function expectedMix(n) {
    var out = {}; CLASSES.forEach(function (c) { out[c.id] = 0; });
    for (var i = 0; i < n; i++) { var c = assignClass('vm-' + i); out[c]++; }
    return out;
  }

  var API = { BODIES: BODIES, CLASSES: CLASSES, PERCY: PERCY, classFor: classFor, bodyFor: bodyFor, fnFor: fnFor, colorFor: colorFor, iconFor: iconFor, assignClass: assignClass, expectedMix: expectedMix };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // seven classes: the swarm + Percy the named one
      assert.strictEqual(CLASSES.length, 7, 'seven swarm classes');
      assert.strictEqual(classFor('percy').icon, '🐝', 'Percy is the bee');
      assert.strictEqual(classFor('nonsense').id, 'sentinel', 'unknown defaults to sentinel');

      // each class has a body + a function + an identity
      CLASSES.forEach(function (c) {
        assert.ok(BODIES[c.body], c.id + ' has a known body');
        assert.ok(c.fn && c.color && c.icon && c.label, c.id + ' has fn + colour + icon + label');
      });
      assert.strictEqual(bodyFor('honeypot'), 'honeypot11', 'honeypot wears the honeypot11 ship');
      assert.strictEqual(fnFor('ava'), 'grab', 'ava grabs');
      assert.strictEqual(bodyFor('courier'), 'miniship3', 'courier wears the miniship3');

      // assignClass is deterministic + spreads: the same vm is the same class every time, and a
      // fleet of 24 produces a MIX (more than one kind), mostly the common three.
      var a1 = assignClass('10.0.3.7'), a2 = assignClass('10.0.3.7');
      assert.strictEqual(a1, a2, 'deterministic: same vm, same class');
      var mix = expectedMix(24);
      assert.ok(mix.sentinel > 0 && mix.courier > 0 && mix.scholar > 0, 'the common three appear');
      assert.ok(mix.sentinel + mix.courier + mix.scholar + mix.forge + mix.warden > mix.honeypot + mix.ava, 'the rare two stay rare');
      var total = 0; Object.keys(mix).forEach(function (k) { total += mix[k]; });
      assert.strictEqual(total, 24, 'the mix sums to the fleet');

      console.log('🟢 dreamfield1-bot-classes PASS — the swarm varies: 7 classes + Percy, each a body + a function');
      return;
    }
  }

  if (typeof window !== 'undefined') root.Dreamfield1BotClasses = API;
})(typeof window !== 'undefined' ? window : globalThis);
