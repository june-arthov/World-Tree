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

  // pure: quest progress state machine (node-testable). steps=[{id,label}], done=set of ids.
  function questState(steps, done) {
    var total = steps.length, n = 0;
    for (var i = 0; i < total; i++) if (done[steps[i].id]) n++;
    return { n: n, total: total, complete: total > 0 && n === total };
  }

  var API = { LS: LS, questState: questState };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(typeof LS, 'string');
      assert.ok(LS.indexOf('whisper') !== -1);
      var st = [{ id: 'a' }, { id: 'b' }];
      assert.deepStrictEqual(questState(st, {}), { n: 0, total: 2, complete: false });
      assert.deepStrictEqual(questState(st, { a: 1 }), { n: 1, total: 2, complete: false });
      assert.deepStrictEqual(questState(st, { a: 1, b: 1 }), { n: 2, total: 2, complete: true });
      assert.strictEqual(questState([], {}).complete, false);
      console.log('firstrun self-test: 6/6 OK');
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

  /* 3) FIRST QUEST (additive, opt-in — 2026-07-13, the sv-council's convergent wish:
   * arrivals bounce in 30s-1m; passive whisper toasts don't hold anyone. An INTERACTIVE
   * 3-step first quest with visible progress gives new dreamers a reason to stay.
   * Host scape calls Firstrun.quest({key,steps:[{id,label}],toast}) then
   * Firstrun.questDone('<stepId>') as its own events fire. Once complete: chime line +
   * localStorage wt_quest_<key>_done — never shown again. Existing mount() untouched. */
  var _q = null;
  function quest(opts) {
    opts = opts || {};
    var key = 'wt_quest_' + (opts.key || 'scape') + '_done';
    try { if (localStorage.getItem(key) === '1') return null; } catch (e) {}
    var steps = opts.steps || [], done = {};
    var css = document.createElement('style');
    css.textContent =
      '#wt-quest{position:fixed;left:14px;bottom:64px;z-index:2147481000;max-width:min(78vw,250px);' +
      'background:rgba(8,16,28,.9);border:1px solid rgba(126,255,167,.45);border-radius:14px;padding:10px 13px;' +
      'color:#dff5e8;font:12.5px/1.6 system-ui;box-shadow:0 8px 26px rgba(0,0,0,.5);transition:opacity .5s;}' +
      '#wt-quest h5{margin:0 0 4px;font-size:11px;letter-spacing:.08em;color:#7effa7;text-transform:uppercase;}' +
      '#wt-quest .qs{opacity:.85;} #wt-quest .qs.done{opacity:.45;text-decoration:line-through;}' +
      '#wt-quest .qs .tick{display:inline-block;width:15px;} #wt-quest .qx{position:absolute;top:6px;right:10px;cursor:pointer;color:#5f8a70;font-weight:900;}';
    document.head.appendChild(css);
    var el = document.createElement('div'); el.id = 'wt-quest';
    function paint() {
      var st = questState(steps, done);
      el.innerHTML = '<span class="qx">✕</span><h5>🌱 first quest · ' + st.n + '/' + st.total + '</h5>' +
        steps.map(function (s) { return '<div class="qs' + (done[s.id] ? ' done' : '') + '"><span class="tick">' + (done[s.id] ? '✅' : '▫️') + '</span>' + s.label + '</div>'; }).join('');
      el.querySelector('.qx').onclick = function () { try { localStorage.setItem(key, '1'); } catch (e) {} el.remove(); _q = null; };
      return st;
    }
    paint();
    document.body.appendChild(el);
    _q = { el: el, steps: steps, done: done, key: key, toast: opts.toast, paint: paint };
    return _q;
  }
  function questDone(id) {
    if (!_q || _q.done[id]) return;
    _q.done[id] = 1;
    var st = _q.paint();
    if (st.complete) {
      try { localStorage.setItem(_q.key, '1'); } catch (e) {}
      if (_q.toast) _q.toast('🌱 first quest complete — the tree remembers you');
      try { if (root.Chime && root.Chime.join) root.Chime.join(); } catch (e) {}
      var el = _q.el; _q = null;
      el.style.opacity = '0'; setTimeout(function () { el.remove(); }, 1200);
    }
  }
  API.quest = quest; API.questDone = questDone;

  API.mount = mount; API.seen = seen;
  root.Firstrun = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
