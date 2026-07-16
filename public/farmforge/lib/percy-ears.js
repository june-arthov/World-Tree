/* percy-ears.js — Percy HEARS you (perception upgrade #2): push-to-talk spoken requests.
 *
 * Hold the 🐝🎙 button and speak — "Percy, how is the scene?" — release, and Percy answers OUT LOUD
 * in his own voice, grounded in what he actually perceives right now (percy-context situation +
 * the latest stereo-QA verdict). Consent by design:
 *   • PUSH-TO-TALK ONLY — the mic runs only while the button is held; no always-listening.
 *   • LOCAL STT — browser Web Speech (the devterm-voice pattern); words leave the page only as the
 *     text of YOUR question to the persona brain (/api/brain persona:percy). No audio is stored.
 *   • Degrades gracefully — no SpeechRecognition (Firefox) → the button becomes a typed-ask prompt.
 *
 * Composes only proven organs: SpeechRecognition (devterm-voice pattern) + PercyContext.perceive()
 * + POST /api/brain {text,persona:'percy'} + CouncilVoices.speak('percy', reply).
 *
 *   PercyEars.mount({ ctx: () => window.__percyCtx, stereo: () => lastStereoReport, toast });
 *
 * Pure helpers buildAsk / cleanHeard are node-testable: `node percy-ears.js`.
 */
(function (root) {
  'use strict';

  function cleanHeard(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, 300); }

  // pure: compose the grounded ask — the user's words + what Percy currently perceives, so the brain
  // answers about THIS space, not in generalities.
  function buildAsk(heard, situation, stereo) {
    var ctxLines = [];
    if (situation && situation.summary) ctxLines.push('You currently perceive: ' + situation.summary);
    if (situation && situation.delta && (situation.delta.joined.length || situation.delta.newKinds.length || situation.delta.fpsDrop > 5)) {
      var d = situation.delta, dd = [];
      if (d.joined.length) dd.push(d.joined.join(', ') + ' just joined');
      if (d.newKinds.length) dd.push('new ' + d.newKinds.join('/'));
      if (d.fpsDrop > 5) dd.push('fps dropped ' + d.fpsDrop);
      ctxLines.push('Recent change: ' + dd.join('; ') + '.');
    }
    if (stereo && stereo.summary) ctxLines.push('Your last stereo/VR quality check: ' + stereo.summary);
    return (ctxLines.length ? ctxLines.join(' ') + '\n\n' : '') +
      'A builder in the space just said to you: "' + cleanHeard(heard) + '". Answer as Percy in 1-3 short spoken sentences, concrete and grounded in what you perceive.';
  }

  if (typeof window === 'undefined') {   // node self-test
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    A(cleanHeard('  percy   check\n the light ') === 'percy check the light', 'cleanHeard');
    A(cleanHeard('x'.repeat(500)).length === 300, 'cleanHeard clips');
    var ask = buildAsk('how is the scene?', { summary: '2 here · 14 objects · 31fps', delta: { joined: ['Cy'], newKinds: [], fpsDrop: 12 } }, { summary: '✓ stereo OK — 1px disparity' });
    A(/You currently perceive: 2 here/.test(ask), 'ask carries situation');
    A(/Cy just joined/.test(ask) && /fps dropped 12/.test(ask), 'ask carries delta');
    A(/stereo OK/.test(ask), 'ask carries stereo verdict');
    A(/"how is the scene\?"/.test(ask) && /1-3 short spoken sentences/.test(ask), 'ask carries the words + reply shape');
    var bare = buildAsk('hi', null, null);
    A(bare.indexOf('You currently perceive') < 0 && /"hi"/.test(bare), 'no-context ask stays honest');
    console.log(ok ? '🟢 PercyEars core PASS' : '🔴 PercyEars core FAIL');
    module.exports = { buildAsk: buildAsk, cleanHeard: cleanHeard };
    return;
  }

  function SR() { return window.SpeechRecognition || window.webkitSpeechRecognition || null; }

  function mount(opts) {
    opts = opts || {};
    var ctxGet = opts.ctx || function () { return root.__percyCtx || null; };
    var stereoGet = opts.stereo || function () { var c = ctxGet(); var s = c && c.last && c.last(); return s && s.stereo || null; };
    var toast = opts.toast || function () {};
    var Rec = SR();

    var btn = document.createElement('button');
    btn.id = 'wt-percy-ear';
    btn.title = Rec ? 'hold to speak to Percy (push-to-talk — mic only while held)' : 'ask Percy (typed — this browser has no speech input)';
    btn.textContent = '🐝🎙';
    btn.style.cssText = 'position:fixed;right:108px;top:14px;z-index:46;cursor:pointer;background:linear-gradient(#ffe08a,#e0a81f);color:#2a1d04;border:2px solid #fff0bf;border-radius:11px;font-size:13px;font-weight:800;padding:7px 10px;box-shadow:0 3px 0 #7a5510';
    document.body.appendChild(btn);
    var busy = false, rec = null;

    function ask(heard) {
      heard = cleanHeard(heard);
      if (!heard) { toast('🐝 …Percy heard only wind'); return; }
      if (busy) return; busy = true;
      toast('🐝 “' + heard.slice(0, 60) + '”');
      var doAsk = function (sit) {
        fetch('/api/brain', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: buildAsk(heard, sit, stereoGet()), persona: 'percy', maxTokens: 160 }) })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            var reply = (j && (j.reply || j.text || j.answer)) || 'the wind took my words — ask again.';
            toast('🐝 ' + reply.slice(0, 140));
            try { if (root.CouncilVoices && root.CouncilVoices.speak) root.CouncilVoices.speak('percy', reply); } catch (e) {}
          })
          .catch(function () { toast('🐝 Percy could not reach his thoughts (brain offline?)'); })
          .then(function () { busy = false; });
      };
      // refresh perception first so the answer is grounded in NOW (bounded by maybePerceive's cadence)
      var c = ctxGet();
      if (c && c.maybePerceive) c.maybePerceive().then(doAsk).catch(function () { doAsk(null); });
      else doAsk(c && c.last ? c.last() : null);
    }

    if (Rec) {
      var down = function (e) {
        e.preventDefault();
        if (rec) return;
        try {
          rec = new Rec(); rec.lang = 'en-US'; rec.interimResults = false; rec.maxAlternatives = 1;
          var words = '';
          rec.onresult = function (ev) { for (var i = 0; i < ev.results.length; i++) words += ev.results[i][0].transcript + ' '; };
          rec.onend = function () { rec = null; btn.style.filter = ''; if (words) ask(words); };
          rec.onerror = function () { rec = null; btn.style.filter = ''; toast('🎙 speech input failed — try again'); };
          rec.start(); btn.style.filter = 'brightness(1.35) drop-shadow(0 0 8px #ffe08a)';
        } catch (e2) { rec = null; }
      };
      var up = function () { if (rec) { try { rec.stop(); } catch (e) {} } };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
    } else {
      btn.addEventListener('click', function () { var t = prompt('🐝 ask Percy:'); if (t) ask(t); });
    }

    return { ask: ask, buildAsk: buildAsk, el: btn };
  }

  var API = { mount: mount, buildAsk: buildAsk, cleanHeard: cleanHeard };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PercyEars = API;
})(typeof window !== 'undefined' ? window : globalThis);
