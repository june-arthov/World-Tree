/* jellyforge-cinematics.js — the story's transitions (pure + render).
 *
 * When you grow into a new name, the world does not just swap a label — it FADES TO BLACK, a
 * whisper fades in (the mystery), then a subtle hint (how to proceed), then it fades back. Fun,
 * mysterious, and slow enough to feel. The pure part is the script — a beat list with timings and
 * the two texts — so the pacing is testable; the render part is the full-screen overlay.
 */
(function (root) {
  'use strict';

  var WH = (typeof module !== 'undefined' && module.exports) ? require('./jellyforge-whispers.js') : root.JellyforgeWhispers;

  // the subtle "how to proceed" hint, one per stage — never a command, always a nudge
  var HINTS = {
    Spark:       'roll through the frequencies — swim into the golden ⭐',
    Flicker:     'eat the gold to grow · avoid the black 🌑',
    Drifter:     'the silver chains are heavy — outgrow them first',
    Shaper:      'find the green ally · join with E',
    Weaver:      'the thorn remembers you · dodge, do not fight',
    Vessel:      'the Weave has seen you · keep moving',
    Forge:       'a pale face watches from far away · it is waiting',
    Crucible:    'the tendrils are fast · you are faster when you are small',
    'Moon-Kissed': 'the Moon is close now · reach for her',
    'World-Jelly': 'you are big enough · eat her, and remember'
  };

  function hintFor(stage) { return HINTS[stage] || ''; }

  // the cinematic script: a beat list (fade to black → whisper → hint → fade back)
  function script(stage, opts) {
    opts = opts || {};
    var whisper = opts.whisper || (WH ? WH.whisperFor(stage) : '');
    var hint = opts.hint || hintFor(stage);
    return {
      stage: stage,
      beats: [
        { type: 'fade', opacity: 1, dur: 700 },                // fade to black (slow, so it feels like a breath)
        { type: 'text', text: whisper, dur: 4200 },            // the whisper — the mystery
        { type: 'hint', text: hint, dur: 2600 },               // the hint — how to proceed, subtly
        { type: 'fade', opacity: 0, dur: 700 }                 // fade back in
      ]
    };
  }

  // total run-time of a cinematic (for pacing)
  function duration(stage, opts) {
    var s = script(stage, opts);
    return s.beats.reduce(function (sum, b) { return sum + b.dur; }, 0);
  }

  // mount the overlay (browser) — a full-screen black layer + a line of text
  function mount(opts) {
    opts = opts || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    if (!doc) return null;
    var veil = doc.createElement('div');
    veil.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .7s ease;z-index:50;';
    var text = doc.createElement('div');
    text.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);color:#e8e0ff;' +
      'font-family:monospace;font-size:20px;letter-spacing:2px;text-align:center;max-width:80%;opacity:0;' +
      'transition:opacity .8s ease;z-index:51;text-shadow:0 0 12px #000;pointer-events:none;';
    doc.body.appendChild(veil); doc.body.appendChild(text);
    var api = {
      play: function (stage, cb) {
        var s = script(stage);
        var beat = 0;
        function next() {
          if (beat >= s.beats.length) { if (cb) cb(); return; }
          var b = s.beats[beat++];
          if (b.type === 'fade') { veil.style.opacity = b.opacity; }
          else { text.textContent = b.text; text.style.opacity = 1; }
          setTimeout(function () {
            if (b.type === 'text' || b.type === 'hint') text.style.opacity = 0;
            next();
          }, b.dur);
        }
        next();
      }
    };
    return api;
  }

  var API = { HINTS: HINTS, hintFor: hintFor, script: script, duration: duration, mount: mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // every stage has both a whisper (the mystery) and a hint (the way forward)
      var stages = WH.chapters();
      for (var i = 0; i < stages.length; i++) {
        assert.ok(hintFor(stages[i]).length > 0, stages[i] + ' has a hint');
        assert.ok(WH.whisperFor(stages[i]).length > 0, stages[i] + ' has a whisper');
      }

      // the script is a fade → text → hint → fade, with the right texts
      var s = script('Spark');
      assert.strictEqual(s.beats[0].type, 'fade', 'opens with a fade');
      assert.strictEqual(s.beats[0].opacity, 1, 'fades to black');
      assert.strictEqual(s.beats[1].type, 'text', 'then the whisper');
      assert.strictEqual(s.beats[1].text, WH.whisperFor('Spark'), 'the whisper is the stage line');
      assert.strictEqual(s.beats[2].type, 'hint', 'then the hint');
      assert.strictEqual(s.beats[3].type, 'fade', 'closes with a fade back');
      assert.strictEqual(s.beats[3].opacity, 0, 'fades back to the world');

      // the pacing is slow enough to feel, not to bore
      assert.ok(duration('Spark') > 7000, 'a cinematic takes a few seconds, not a blink');

      console.log('🟢 jellyforge-cinematics PASS — ten fade-to-black story beats, each a whisper + a hint');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeCinematics = API;
})(typeof window !== 'undefined' ? window : globalThis);
