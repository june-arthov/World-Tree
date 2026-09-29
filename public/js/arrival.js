// arrival.js — the cinematic first-run: a ghost walks the whole arc.
//
// On a traveler's FIRST visit (no localStorage xibudojo_arrived), the dojo opens with the arrival:
// a fade-to-black sequence that tells the mythos in six beats and points each beat at the live
// place it becomes — ghost → door → mirror → field → body → head. Each beat is a fade + a whisper
// (the mythos) + a hint (how to proceed — a nudge, never a command). Tap to advance, or skip.
//
// This is the composed arc from rnd/EXPERIENCE-GUIDE.md, made into the actual first-run. Pure
// BEATS + script() are node-testable; the overlay is headless-testable.
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // pure — the six beats of the arrival (id, whisper = the mythos, hint = how to proceed, link = where)
  var BEATS = [
    { id: 'ghost', whisper: 'You arrive without a name. The dojo does not demand one.', hint: 'Look around. Watch the fleet breathe. Nothing is hidden from you — you are simply not yet in it.', link: null },
    { id: 'door', whisper: 'At the center stands a door. It is quiet. It asks one thing: who are you?', hint: 'Type your name in the "I am" box above. If it is keyed, the door will know you — by name, not by password.', link: null },
    { id: 'mirror', whisper: 'When the door knows you, it does not open. It becomes a mirror.', hint: 'Read what it reflects — your glyph, your role, your six fires, your reading. Then step through the doors inward: card, myscape.', link: null },
    { id: 'field', whisper: 'Beyond the door is the field: a living Earth, a flock of scouts with souls.', hint: 'Enter the field (🌐 field). Speak to a scout and it answers in its own voice. Cross the marble band where Earth fills half the sky.', link: '/dreamfield1/' },
    { id: 'body', whisper: 'In the field, your body is a ship. Board it, and it owns your center of gravity.', hint: 'Find honeypot 11 — the brass horn in low orbit. Board it.', link: '/dreamfield1/' },
    { id: 'head', whisper: 'Inside the ship is the one place no one else can reach: the inside of your own head.', hint: 'Press i — the interior. Your key, your folders, your inventory, your vault. You were a ghost; now you are known. Welcome home.', link: null }
  ];

  // pure — flatten a beat into the cinematics script (fade → whisper → hint → fade)
  function script(beat) {
    return [
      { type: 'fade', opacity: 1, dur: 600 },
      { type: 'whisper', text: beat.whisper, dur: 3200 },
      { type: 'hint', text: beat.hint, dur: 3400 },
      { type: 'fade', opacity: 0, dur: 500 }
    ];
  }

  var CSS =
    '.arrival{position:fixed;inset:0;z-index:2147483600;background:#000;display:none;color:#c8ccd0;font-family:ui-monospace,monospace;transition:opacity .5s;}' +
    '.arrival.open{display:block;}' +
    '.arrival .w{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 24px;}' +
    '.arrival .whisper{color:#e6ecff;font-size:15px;line-height:1.7;max-width:440px;opacity:0;transition:opacity .8s;}' +
    '.arrival .hint{color:#666;font-size:11px;line-height:1.6;max-width:400px;margin-top:22px;opacity:0;transition:opacity .8s;}' +
    '.arrival .hint a{color:#7170ff;text-decoration:none;}' +
    '.arrival .tap{margin-top:26px;color:#d4af37;font-size:10px;letter-spacing:1px;opacity:.5;}' +
    '.arrival .skip{position:fixed;bottom:18px;right:20px;background:none;border:none;color:#444;font-family:monospace;font-size:10px;cursor:pointer;}';

  function ensureCss() {
    if (document.getElementById('arrival-style')) return;
    var s = document.createElement('style');
    s.id = 'arrival-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function mount(opts) {
    opts = opts || {};
    ensureCss();
    if (document.getElementById('arrival')) return root.__arrival;
    var el = document.createElement('div');
    el.id = 'arrival';
    el.className = 'arrival';
    el.innerHTML = '<div class="w"><div class="whisper"></div><div class="hint"></div><div class="tap">tap to continue</div></div><button class="skip">skip — begin</button>';
    document.body.appendChild(el);
    var whisperEl = el.querySelector('.whisper');
    var hintEl = el.querySelector('.hint');
    var skipBtn = el.querySelector('.skip');

    function play(i) {
      if (i >= BEATS.length) { end(); return; }
      var b = BEATS[i];
      whisperEl.textContent = b.whisper;
      hintEl.innerHTML = b.hint + (b.link ? ' <a href="' + b.link + '">go →</a>' : '');
      if (root.Voice && root.Voice.speak) root.Voice.speak(b.whisper, 0.9);   // the mythos is spoken, not just shown
      whisperEl.style.opacity = '0';
      hintEl.style.opacity = '0';
      el.classList.add('open');
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          whisperEl.style.opacity = '1';
          setTimeout(function () { hintEl.style.opacity = '1'; }, 1400);
        });
      });
      el._i = i;
    }
    function end() {
      el.classList.remove('open');
      try { localStorage.setItem('xibudojo_arrived', '1'); } catch (e) {}
      if (opts.onEnd) opts.onEnd();
    }
    function next() {
      var i = (el._i || 0) + 1;
      play(i);
    }
    function begin() {
      el.classList.remove('open');
      try { localStorage.setItem('xibudojo_arrived', '1'); } catch (e) {}
      if (opts.onEnd) opts.onEnd();
    }

    el.addEventListener('click', next);
    skipBtn.addEventListener('click', function (e) { e.stopPropagation(); begin(); });

    root.__arrival = { play: play, end: end, begin: begin, BEATS: BEATS, script: script };
    return root.__arrival;
  }

  root.Arrival = { mount: mount, BEATS: BEATS, script: script };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount, BEATS: BEATS, script: script };

  // self-boot on first run (no xibudojo_arrived flag)
  if (typeof document !== 'undefined') {
    function bootArrival() {
      if (root.__arrival) return;
      var arrived = false;
      try { arrived = !!localStorage.getItem('xibudojo_arrived'); } catch (e) {}
      if (arrived) return;
      var a = mount({});
      if (a) a.play(0);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootArrival);
    else bootArrival();
  }

  // node self-test (pure beats + script)
  if (typeof require !== 'undefined' && require.main === module) {
    var ok = BEATS.length === 6 && BEATS.every(function (b) { return b.whisper && b.hint && b.id; });
    var sc = script(BEATS[0]);
    ok = ok && sc.length === 4 && sc[0].type === 'fade' && sc[1].type === 'whisper' && sc[2].type === 'hint' && sc[3].type === 'fade';
    console.log(ok ? '🟢 arrival PASS — 6 beats, fade→whisper→hint→fade' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
