/* firstrun.js — the first 30 seconds (UX refinement, 2026-07-08). Two gentle onboarding layers,
 * shared across every scape so the depth we built becomes DISCOVERABLE and the hot mic becomes
 * CONSENSUAL — without adding friction:
 *   1. WHISPER: a one-time, dismissible overlay after ENTER teaching the invisible actions
 *      (speak / grab / tune sound / VR). Shown once per browser (localStorage wt_seen_whisper),
 *      auto-fades after ~9s or on any click/keypress.
 *   2. MIC PILL: watches the voice button; the moment the mic goes live it shows a clear
 *      "🎙 you're live — tap to mute" pill for a few seconds (one tap mutes). Keeps walk-in-and-talk,
 *      adds the glance of consent. No pill if voice never auto-starts.
 *
 *   Firstrun.mount({ lines:[...], voiceBtn:'[data-t=voice]', toast });
 * Pure helper seenKey is node-testable: `node firstrun.js`.
 */
(function (root) {
  'use strict';

  var LS = 'wt_seen_whisper_v1';
  function seen() { try { return localStorage.getItem(LS) === '1'; } catch (e) { return false; } }
  function markSeen() { try { localStorage.setItem(LS, '1'); } catch (e) {} }

  var API = { LS: LS };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(typeof LS, 'string');
      assert.ok(LS.indexOf('whisper') !== -1);
      console.log('firstrun self-test: 2/2 OK');
    }
    return;
  }

  var DEFAULT_LINES = ['🎙 tap Voice to speak', '🤝 click things to hold · drag · G to hand a dreamer', '👂 the Ear tunes every sound', '🥽 VR & 🫧 Passthrough, bottom-right'];

  function mount(opts) {
    opts = opts || {};
    var css = document.createElement('style');
    css.textContent =
      '#wt-whisper{position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:2147481000;max-width:min(90vw,420px);' +
      'background:rgba(8,14,26,.94);border:1px solid #6fd8ff66;border-radius:16px;padding:16px 20px;color:#dfeeff;' +
      'font:14px/1.7 system-ui;box-shadow:0 12px 40px rgba(0,0,0,.6);text-align:left;opacity:0;transition:opacity .6s;pointer-events:auto;}' +
      '#wt-whisper.on{opacity:1;} #wt-whisper h4{margin:0 0 8px;font-size:13px;letter-spacing:.06em;color:#7fd8ff;text-transform:uppercase;}' +
      '#wt-whisper .ln{padding:2px 0;} #wt-whisper .x{position:absolute;top:8px;right:12px;cursor:pointer;color:#6a8faa;font-weight:900;}' +
      '#wt-livepill{position:fixed;left:50%;top:56px;transform:translateX(-50%);z-index:2147481100;background:rgba(30,10,14,.94);' +
      'border:1px solid #ff5a7e;color:#ffd9e2;border-radius:20px;padding:7px 15px;font:800 13px system-ui;cursor:pointer;' +
      'opacity:0;transition:opacity .4s;box-shadow:0 6px 22px rgba(0,0,0,.5);} #wt-livepill.on{opacity:1;}';
    document.head.appendChild(css);

    // 1) the WHISPER — once per browser
    if (!seen()) {
      var w = document.createElement('div'); w.id = 'wt-whisper';
      var lines = (opts.lines && opts.lines.length) ? opts.lines : DEFAULT_LINES;
      w.innerHTML = '<span class="x">✕</span><h4>🌳 you\'re in — a few gestures</h4>' +
        lines.map(function (l) { return '<div class="ln">' + l + '</div>'; }).join('');
      document.body.appendChild(w);
      var kill = function () { if (!w) return; w.classList.remove('on'); markSeen(); setTimeout(function () { if (w) { w.remove(); w = null; } }, 700); };
      requestAnimationFrame(function () { w.classList.add('on'); });
      w.querySelector('.x').onclick = kill;
      setTimeout(kill, 9000);
      // any real interaction dismisses it (but not the click that opened it)
      setTimeout(function () { ['pointerdown', 'keydown'].forEach(function (ev) { window.addEventListener(ev, kill, { once: true }); }); }, 400);
    }

    // 2) the MIC PILL — watch the voice button; pill when it goes live
    var vsel = opts.voiceBtn || '[data-t=voice]';
    var pill = null, pillT = null;
    function showPill(btn) {
      if (!pill) { pill = document.createElement('div'); pill.id = 'wt-livepill'; pill.textContent = '🎙 you\'re live — tap to mute'; document.body.appendChild(pill);
        pill.onclick = function () { try { btn.click(); } catch (e) {} hidePill(); }; }
      pill.classList.add('on'); clearTimeout(pillT); pillT = setTimeout(hidePill, 6000);
    }
    function hidePill() { if (pill) pill.classList.remove('on'); }
    function watch() {
      var btn = document.querySelector(vsel); if (!btn) { setTimeout(watch, 500); return; }
      var mo = new MutationObserver(function () { if (btn.classList.contains('on')) showPill(btn); else hidePill(); });
      mo.observe(btn, { attributes: true, attributeFilter: ['class'] });
      if (btn.classList.contains('on')) showPill(btn);
    }
    watch();
  }

  API.mount = mount; API.seen = seen;
  root.Firstrun = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
