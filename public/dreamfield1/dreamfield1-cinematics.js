/* dreamfield1-cinematics.js — the field's story, as fade-to-black beats (pure + render).
 *
 * The dreamfield already tells its story in code comments and chat bubbles. This gives it the same
 * cinematic grammar Jellyforge proved: a moment does not just happen — the world FADES TO BLACK, a
 * whisper fades in (the mythos), then a subtle hint (how to proceed), then it fades back. Fun, yet
 * mysterious — the whisper is the mystery, the hint is a nudge, never a command.
 *
 * Pure part (Node-testable): the beat list + the script. Render part: the full-screen overlay.
 */
(function (root) {
  'use strict';

  // the mythos of dreamfield1 — each beat a whisper (the mystery) + a hint (the way forward)
  var BEATS = [
    { id: 'arrival',   name: 'Arrival',    whisper: 'You are at the true scale of the Earth. One field unit is 63.71 kilometres.', hint: 'drag the sky to look · the slider at the bottom peels the layers' },
    { id: 'graticule', name: 'HOME',       whisper: 'This is the HOME band — G3, 196 hertz. Earth fills half the view.', hint: 'farther is a bright coin · closer is face-against-glass' },
    { id: 'xela',      name: 'XELA',       whisper: 'XELA — a ship without a captain, waiting far out toward the Moon.', hint: 'the pilot seat is yours' },
    { id: 'scouts',    name: 'The Fleet',  whisper: 'The scouts orbit below — real machines, each one carrying a teaching.', hint: 'press F to summon the flock' },
    { id: 'gate',      name: 'Dreamer',    whisper: 'You are crossing into DREAMER — the layer where the world is authored.', hint: 'the build key is 8' },
    { id: 'earth',     name: 'The Mirror', whisper: 'The Earth is a mirror — it returns more light than it keeps. Albedo, 0.30.', hint: 'the lit side is day · the dark side holds city lights' },
    { id: 'moon',      name: 'The Moon',   whisper: 'The Moon is not rock. It is the first soul the Weave ever captured, sleeping for four billion years.', hint: 'it is closer than it looks' },
    { id: 'jellyforge', name: 'The Seed',   whisper: 'A seed world drifts nearby — the plasmatic amoeba. It grows to remember what the stars forgot.', hint: 'fly close and enter — train as a Spark' }
  ];

  function beat(id) { for (var i = 0; i < BEATS.length; i++) if (BEATS[i].id === id) return BEATS[i]; return null; }
  function whisperFor(id) { var b = beat(id); return b ? b.whisper : ''; }
  function hintFor(id) { var b = beat(id); return b ? b.hint : ''; }

  // the script: fade to black → whisper → hint → fade back (a breath, not a blink)
  function script(id, opts) {
    opts = opts || {};
    var b = beat(id);
    var whisper = opts.whisper || (b ? b.whisper : '');
    var hint = opts.hint || (b ? b.hint : '');
    return {
      id: id,
      beats: [
        { type: 'fade', opacity: 1, dur: 700 },     // fade to black, slow
        { type: 'text', text: whisper, dur: 4200 }, // the whisper — the mystery
        { type: 'hint', text: hint, dur: 2600 },    // the hint — how to proceed
        { type: 'fade', opacity: 0, dur: 700 }      // fade back in
      ]
    };
  }

  function duration(id, opts) {
    return script(id, opts).beats.reduce(function (s, b) { return s + b.dur; }, 0);
  }

  // mount the overlay (browser) — a full-screen veil + a line of text
  function mount(opts) {
    opts = opts || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    if (!doc) return null;
    var veil = doc.createElement('div');
    veil.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .7s ease;z-index:5;';
    var text = doc.createElement('div');
    text.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);color:#e8e0ff;' +
      'font-family:ui-monospace,monospace;font-size:20px;letter-spacing:2px;text-align:center;max-width:80%;' +
      'opacity:0;transition:opacity .8s ease;z-index:6;text-shadow:0 0 12px #000;pointer-events:none;';
    doc.body.appendChild(veil); doc.body.appendChild(text);
    var busy = false;
    function play(id, cb) {
      if (busy) { if (cb) cb(); return; }
      busy = true;
      var s = script(id);
      var i = 0;
      function next() {
        if (i >= s.beats.length) { busy = false; if (cb) cb(); return; }
        var b = s.beats[i++];
        if (b.type === 'fade') veil.style.opacity = b.opacity;
        else { text.textContent = b.text; text.style.opacity = 1; }
        setTimeout(function () {
          if (b.type === 'text' || b.type === 'hint') text.style.opacity = 0;
          next();
        }, b.dur);
      }
      next();
    }
    return { play: play, busy: function () { return busy; }, BEATS: BEATS, beat: beat, whisperFor: whisperFor, hintFor: hintFor };
  }

  var API = { BEATS: BEATS, beat: beat, whisperFor: whisperFor, hintFor: hintFor, script: script, duration: duration, mount: mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // every beat carries both a whisper (the mystery) and a hint (the way forward)
      for (var i = 0; i < BEATS.length; i++) {
        assert.ok(BEATS[i].whisper.length > 0, BEATS[i].id + ' has a whisper');
        assert.ok(BEATS[i].hint.length > 0, BEATS[i].id + ' has a hint');
      }

      // the script is a fade → text → hint → fade, with the right texts
      var s = script('arrival');
      assert.strictEqual(s.beats[0].type, 'fade', 'opens with a fade');
      assert.strictEqual(s.beats[0].opacity, 1, 'fades to black');
      assert.strictEqual(s.beats[1].type, 'text', 'then the whisper');
      assert.strictEqual(s.beats[1].text, whisperFor('arrival'), 'the whisper is the beat line');
      assert.strictEqual(s.beats[2].type, 'hint', 'then the hint');
      assert.strictEqual(s.beats[2].text, hintFor('arrival'), 'the hint is the beat hint');
      assert.strictEqual(s.beats[3].type, 'fade', 'closes with a fade back');
      assert.strictEqual(s.beats[3].opacity, 0, 'fades back to the world');

      // the pacing is slow enough to feel, not to bore
      assert.ok(duration('arrival') > 7000, 'a cinematic takes a few seconds, not a blink');
      assert.strictEqual(beat('moon').whisper.indexOf('first soul') >= 0, true, 'the Moon beat carries the mythos');

      console.log('🟢 dreamfield1-cinematics PASS — eight fade-to-black story beats, each a whisper + a hint');
      return;
    }
  }

  if (typeof window !== 'undefined') root.Dreamfield1Cinematics = API;
})(typeof window !== 'undefined' ? window : globalThis);
