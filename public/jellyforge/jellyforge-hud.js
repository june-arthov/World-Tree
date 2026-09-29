/* jellyforge-hud.js — the child-friendly UI tools (pure + mount).
 *
 * Big, legible, no numbers-that-matter: a GROW METER (a star you fill toward the next stage),
 * an EDIBILITY signal (green glow = eat, red = too big, dark = danger), and emoji names for the
 * frequencies. Pure parts are Node-testable; mount() is the browser half.
 */
(function (root) {
  'use strict';

  var C = (typeof module !== 'undefined' && module.exports) ? require('./jellyforge-core.js') : root.JellyforgeCore;

  var EMOJI = { gold: '⭐', silver: '🌫', black: '🌑', violet: '🔮', azure: '💧', green: '🌱', white: '💭', gray: '◽' };
  var EAT_LABEL = { eat: '🍽 eat me!', 'too-big': '🛑 too big', danger: '⚠ danger' };

  // the next stage + how far along you are toward it (0..1)
  function growMeter(radius) {
    var stages = C.STAGES;
    for (var i = 0; i < stages.length - 1; i++) {
      if (radius >= stages[i].radius && radius < stages[i + 1].radius) {
        return { stage: stages[i], next: stages[i + 1], progress: (radius - stages[i].radius) / (stages[i + 1].radius - stages[i].radius) };
      }
    }
    return { stage: stages[stages.length - 1], next: null, progress: 1 };
  }

  // can I eat this wisp? (child-facing: eat / too-big / danger)
  function edibility(jelly, wisp) {
    if (!wisp) return 'none';
    if (wisp.frequency === 'black') return 'danger';
    if (wisp.radius < jelly.radius) return 'eat';
    return 'too-big';
  }

  function emojiFor(frequency) { return EMOJI[frequency] || '○'; }
  function labelFor(kind) { return EAT_LABEL[kind] || ''; }

  // a one-line, child-friendly status ("You are a Flicker ⭐ almost a Drifter!")
  function statusLine(radius) {
    var m = growMeter(radius);
    var pct = Math.round(m.progress * 100);
    return 'You are a ' + m.stage.name + ' ' + emojiFor('gold') + (m.next ? ' — ' + pct + '% to ' + m.next.name : ' — you are the biggest!');
  }

  // mount the HUD into an element (browser). opts.el = the container node.
  function mount(opts) {
    opts = opts || {};
    var el = opts.el;
    if (!el || !C) return null;
    el.innerHTML =
      '<div class="jf-hud">' +
        '<div class="jf-line"><span class="jf-stage">Spark</span> <span class="jf-status"></span></div>' +
        '<div class="jf-bar"><div class="jf-fill"></div></div>' +
        '<div class="jf-freq"></div>' +
      '</div>';
    var api = {
      update: function (jelly, counts) {
        var m = growMeter(jelly.radius);
        el.querySelector('.jf-stage').textContent = m.stage.name;
        el.querySelector('.jf-status').textContent = m.next ? (Math.round(m.progress * 100) + '% to ' + m.next.name) : 'biggest!';
        el.querySelector('.jf-fill').style.width = (m.progress * 100) + '%';
        var freq = '';
        for (var k in counts) if (counts[k]) freq += emojiFor(k) + ' ' + counts[k] + '  ';
        el.querySelector('.jf-freq').textContent = freq || 'eat the golden ⭐ to grow';
      }
    };
    return api;
  }

  var API = { EMOJI: EMOJI, EAT_LABEL: EAT_LABEL, growMeter: growMeter, edibility: edibility, emojiFor: emojiFor, labelFor: labelFor, statusLine: statusLine, mount: mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // the grow meter: 0% at the start, 100% at the top, monotonic progress
      var start = growMeter(0.02);
      assert.strictEqual(start.stage.name, 'Spark', '2cm is a Spark');
      assert.strictEqual(start.next.name, 'Flicker', 'and its next is Flicker');
      assert.ok(Math.abs(start.progress) < 1e-9, 'progress starts at 0');
      var mid = growMeter(0.06);   // halfway between 0.02 and 0.1
      assert.ok(Math.abs(mid.progress - 0.5) < 1e-9, 'halfway is 50%');
      assert.strictEqual(growMeter(100000).next, null, 'the World-Jelly has nowhere left to grow');
      assert.strictEqual(growMeter(100000).progress, 1, 'and reads full');

      // edibility: eat small, too-big large, danger black — always
      var jelly = C.makeJelly({ radius: 0.05 });
      assert.strictEqual(edibility(jelly, C.makeWisp('gold', 0.02)), 'eat', 'smaller gold is edible');
      assert.strictEqual(edibility(jelly, C.makeWisp('silver', 0.5)), 'too-big', 'a big silver chain is too big');
      assert.strictEqual(edibility(jelly, C.makeWisp('black', 0.001)), 'danger', 'even a tiny black thorn is danger');

      // emoji + labels are child-facing, never empty
      assert.strictEqual(emojiFor('gold'), '⭐');
      assert.strictEqual(emojiFor('nonsense'), '○', 'unknown frequencies get a neutral dot');
      assert.strictEqual(labelFor('eat'), '🍽 eat me!');

      // the status line reads like a sentence, not a stat dump
      assert.ok(/You are a Spark/.test(statusLine(0.02)), 'statusLine is a sentence');
      assert.ok(/to Flicker/.test(statusLine(0.02)), 'and names the next stage');

      console.log('🟢 jellyforge-hud PASS — grow meter, edibility, emoji, child-facing status');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeHud = API;
})(typeof window !== 'undefined' ? window : globalThis);
