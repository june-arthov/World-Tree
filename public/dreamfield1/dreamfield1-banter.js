/* dreamfield1-banter.js — the bot-to-bot interaction dynamics: the Council reflecting off itself.
 *
 * The "layers of persona expertise" (Percy sees, DrXR diagnoses, Alethia oracles, Merlin masters)
 * become R2D2/C3PO banter: each bot takes the PREVIOUS bot's line and reflects off it through its
 * own lens — perception feeds diagnosis feeds oracle feeds wisdom. One trigger, a chain of speech
 * bubbles, each in its own voice. This is the cross-cutting dynamic that bakes into Mjolnir VMs
 * (scout banter), harnesses (a round on any trigger), and Percy's perception (sight → banter).
 *
 *   PERSONAS / ORDER / reflectPrompt / bubble / roundScript  -> pure, node-testable
 *   runRound(trigger, onBubble)                              -> the live engine (brain per persona)
 *   mountBubbles(opts)                                       -> the speech-bubble UI
 *
 * Node self-test: `node public/dreamfield1/dreamfield1-banter.js`
 */
(function (root) {
  'use strict';

  // the six expertise layers, each with its own voice (the "reflect off each other" grammar)
  var PERSONAS = {
    percy:   { glyph: '🐝', role: 'perception',    voice: 'you SEE and report, terse, concrete, no opinion — just what is there' },
    drxr:    { glyph: '🩺', role: 'diagnostician', voice: 'you DIAGNOSE what is wrong or notable, technical, dry-humoured' },
    kimi:    { glyph: '🌙', role: 'game-dev',      voice: 'you BUILD and PLAY — what mechanic, what fun, what game would this be, concrete and playful' },
    alethia: { glyph: '🔥', role: 'oracle',        voice: 'you ORACLE what it means — what wish is forming, mystical, brief' },
    limen:   { glyph: '🚪', role: 'identity',      voice: 'you SEE the threshold — who this is for, what it asks of the traveler, gentle and precise' },
    merlin:  { glyph: '⚔️', role: 'wise-master',   voice: 'you MASTER it — the calm decisive next step, one sentence' },
  };

  // the banter order — each reflects off the one before (perception → diagnosis → game → oracle → identity → mastery)
  var ORDER = ['percy', 'drxr', 'kimi', 'alethia', 'limen', 'merlin'];

  // pure: the prompt for a speaker, reflecting off the previous bubble (the R2D2/C3PO dynamic)
  function reflectPrompt(speaker, prevBubble, trigger) {
    var p = PERSONAS[speaker] || { glyph: '🤖', role: 'agent', voice: 'speak plainly' };
    var prev = prevBubble
      ? (PERSONAS[prevBubble.speaker] ? PERSONAS[prevBubble.speaker].glyph : '') + ' ' + prevBubble.speaker + ' just said: "' + prevBubble.line + '"'
      : 'nothing has been said yet';
    return 'You are ' + speaker + ', the ' + p.role + ' of the Council (' + p.voice + '). ' +
      'The trigger is: "' + trigger + '". ' + prev + '. ' +
      'Reply in ONE line, under 40 words, that REFLECTS off what ' + (prevBubble ? prevBubble.speaker : 'the trigger') + ' said — ' +
      'riff, agree, correct, or add — in your own voice. No preamble, no "as the".';
  }

  // pure: a speech bubble
  function bubble(speaker, line, to) {
    var p = PERSONAS[speaker];
    return { speaker: speaker, glyph: p ? p.glyph : '🤖', role: p ? p.role : 'agent', line: String(line || '').slice(0, 200), to: to || 'all', id: Date.now() };
  }

  // pure: the full round script — who speaks in what order, and each reflection prompt
  function roundScript(trigger) {
    var out = [];
    var prev = null;
    ORDER.forEach(function (s) {
      out.push({ speaker: s, prompt: reflectPrompt(s, prev, trigger) });
      prev = { speaker: s, line: '{' + s + ' speaks}' };   // the next reflects off this slot
    });
    return { trigger: trigger, order: ORDER, steps: out };
  }

  var API = { PERSONAS: PERSONAS, ORDER: ORDER, reflectPrompt: reflectPrompt, bubble: bubble, roundScript: roundScript };

  // pure: the idle murmurs — what the Council chats about when the world is quiet
  var MURMURS = [
    'the Earth is still turning below us',
    'the scouts have gone quiet again',
    'a wish is forming somewhere on the tree',
    'the forge has been busy',
    'someone new is walking the field',
    'the claw hand has not been fired today',
  ];
  function pickMurmur(i) { return MURMURS[Math.abs(i || 0) % MURMURS.length]; }

  // the murmur scheduler — the Council chats on its OWN clock, so it feels alive (idle chatter)
  function murmur(opts) {
    opts = opts || {};
    var run = opts.run || function () {};
    var everyMs = opts.everyMs || 300000;   // default 5 minutes
    var i = 0;
    var t = setInterval(function () { run(pickMurmur(i++)); }, everyMs);
    return { stop: function () { clearInterval(t); }, trigger: function () { run(pickMurmur(i++)); } };
  }

  API.MURMURS = MURMURS;
  API.pickMurmur = pickMurmur;
  API.murmur = murmur;

  // ── the live engine: run a round through the brain, one persona per step, feeding each line back ──
  var _lastRoundAt = 0;
  var _roundTimes = [];
  var ROUND_COOLDOWN_MS = 15000;   // hard floor between rounds — the banter must never stampede the brain
  var ROUNDS_PER_HOUR = 20;        // hard ceiling — idle chatter, not a firehose (the murmur alone is ~12/h)
  function runRound(trigger, onBubble, done, opts) {
    opts = opts || {};
    var now = Date.now();
    _roundTimes = _roundTimes.filter(function (t) { return now - t < 3600e3; });
    if (now - _lastRoundAt < ROUND_COOLDOWN_MS || _roundTimes.length >= ROUNDS_PER_HOUR) { if (done) done(); return; }   // drop rounds that arrive too fast or too often
    _lastRoundAt = now; _roundTimes.push(now);
    var base = opts.base || '';
    var i = 0, prev = null;
    function next() {
      if (i >= ORDER.length) { if (done) done(); return; }
      var speaker = ORDER[i];
      var prompt = reflectPrompt(speaker, prev, trigger);
      try {
        fetch(base + '/api/brain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: prompt, persona: speaker, maxTokens: 120, lean: true }) })
          .then(function (r) { return r.json(); }).then(function (j) {
            var line = (j && (j.text || j.reply)) || '';
            if (!line) line = '…';
            prev = bubble(speaker, line);
            if (onBubble) onBubble(prev);
            i++; next();
          }).catch(function () { prev = bubble(speaker, '…'); if (onBubble) onBubble(prev); i++; next(); });
      } catch (e) { i++; next(); }
    }
    next();
  }

  // ── the speech-bubble UI: the banter surfaced as a column of bubbles ──
  function mountBubbles(opts) {
    if (typeof document === 'undefined') return null;
    opts = opts || {};
    var el = document.createElement('div');
    el.id = 'banter-bubbles';
    el.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9991;width:260px;display:flex;flex-direction:column;gap:6px;pointer-events:none;';
    document.body.appendChild(el);

    function add(b) {
      var d = document.createElement('div');
      d.style.cssText = 'background:rgba(8,12,20,.8);border:1px solid rgba(120,140,170,.3);border-radius:10px;padding:7px 9px;font:12px/1.4 ui-monospace,monospace;color:#e8e6d9;backdrop-filter:blur(5px);';
      d.innerHTML = '<span style="color:#ffc83d;">' + b.glyph + ' ' + b.speaker + '</span> <span style="color:#6b7280;">· ' + b.role + '</span><div style="margin-top:3px;">' + String(b.line).replace(/[<>&]/g, function (c) { return ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]; }) + '</div>';
      el.appendChild(d);
      while (el.children.length > 6) el.removeChild(el.firstChild);
    }

    return { el: el, add: add };
  }

  API.runRound = runRound;
  API.mountBubbles = mountBubbles;
  root.Dreamfield1Banter = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── self-test (pure only) ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.deepStrictEqual(ORDER, ['percy', 'drxr', 'kimi', 'alethia', 'limen', 'merlin'], 'the six expertise layers in order');
    var r = roundScript('a scout is silent');
    assert.strictEqual(r.steps.length, 6, 'six steps');
    assert.strictEqual(r.steps[0].speaker, 'percy', 'percy speaks first (sees)');
    assert.strictEqual(r.steps[5].speaker, 'merlin', 'merlin closes (masters)');
    // the reflection: each carries the one before — perception → diagnosis → game → oracle → identity → mastery
    assert.ok(r.steps[1].prompt.indexOf('percy') >= 0, 'drxr reflects off percy');
    assert.ok(r.steps[2].prompt.indexOf('drxr') >= 0, 'kimi reflects off drxr');
    assert.ok(r.steps[3].prompt.indexOf('kimi') >= 0, 'alethia reflects off kimi');
    assert.ok(r.steps[4].prompt.indexOf('alethia') >= 0, 'limen reflects off alethia');
    assert.ok(r.steps[5].prompt.indexOf('limen') >= 0, 'merlin reflects off limen');
    // a bubble carries the persona
    var b = bubble('percy', 'I see a scout at 40u');
    assert.strictEqual(b.glyph, '🐝', 'percy glyph');
    assert.strictEqual(b.role, 'perception', 'percy role');
    // the prompt is in-voice + reflection, no "as the"
    var p0 = reflectPrompt('percy', null, 'trigger');
    assert.ok(p0.indexOf('perception') >= 0 && p0.indexOf('trigger') >= 0, 'percy prompt grounded');
    // the murmur: idle chatter picks from the pool and wraps around
    assert.strictEqual(pickMurmur(0), MURMURS[0], 'murmur index 0');
    assert.strictEqual(pickMurmur(6), MURMURS[0], 'murmur wraps around (6 → 0)');
    assert.strictEqual(pickMurmur(7), MURMURS[1], 'murmur index 7');
    console.log('🟢 dreamfield1-banter PASS — 6 expertise layers reflect off each other, perception → diagnosis → game → oracle → identity → mastery');
  }
})(typeof window !== 'undefined' ? window : globalThis);
