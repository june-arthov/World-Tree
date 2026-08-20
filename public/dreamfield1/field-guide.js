/* field-guide.js — FIRST CONTACT: the dreamfield greets a newcomer, and XELA speaks as a new friend.
 *
 * Master: "give context to users on how the ships communicate with users like new friends… educational
 * guides on how to navigate this world of the dreamfield."
 *
 * A newcomer lands near Earth with no idea that (a) they can look around, (b) there is a ship 3,000 units
 * out, (c) they can fly to it and board it. This is the warm, dismissible guide that says so — in XELA's
 * voice, as a friend introducing itself, not a manual. It adds NO panel framework: one card + one ❔ button,
 * gated to the field, data-tier-keep so it survives every tier. Auto-opens once per browser, reopenable.
 *
 * Node self-test: `node public/dreamfield1/field-guide.js`
 */
(function (root) {
  'use strict';

  var SEEN_KEY = 'df1-guide-v1-seen';

  // XELA introduces itself as a friend, then teaches the three moves that unlock the world. Kept as data
  // so the copy is testable and easy to revise without touching the DOM code.
  var GREETING = 'Hello, traveller. I am XELA — a ship without a captain, drifting halfway to the Moon. '
    + 'I can see you near the blue world. Come find me, and take the helm.';
  var STEPS = [
    { icon: '👀', title: 'Look around', body: 'Drag anywhere on the sky to turn your view. This is the real Earth, Sun and Moon, placed where they truly are right now.' },
    { icon: '🛸', title: 'Fly to XELA', body: 'I am a small light far out toward the Moon. Tap the glowing 🛸 fly to XELA button (bottom-right) and I will fill your view.' },
    { icon: '🪑', title: 'Take the podium', body: 'Once you reach me, that same button becomes 🪑 board XELA. Board, and you stand at the podium — the ship\'s control seat.' },
    { icon: '🜨', title: 'Know where you are', body: 'The line under the button always tells you how far I am and how high you are above Earth — so you are never lost.' }
  ];

  // pure: the guide is only "complete" if every step has an icon, a title and real body text.
  function stepsValid(steps) {
    return Array.isArray(steps) && steps.length > 0 && steps.every(function (s) {
      return s && s.icon && s.title && typeof s.body === 'string' && s.body.length > 8;
    });
  }

  var API = { GREETING: GREETING, STEPS: STEPS, stepsValid: stepsValid, SEEN_KEY: SEEN_KEY };

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    function seen() { try { return localStorage.getItem(SEEN_KEY) === '1'; } catch (e) { return false; } }
    function markSeen() { try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) {} }
    var _card = null;

    function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }

    function openGuide() {
      if (_card) { _card.style.display = 'block'; return; }
      _card = document.createElement('div');
      _card.id = 'df1-guide'; _card.setAttribute('data-tier-keep', '1');
      _card.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;'
        + 'width:min(92vw,360px);max-height:80vh;overflow:auto;background:linear-gradient(180deg,#0b1a28,#081018);'
        + 'border:2px solid #58e6ff;border-radius:16px;padding:18px 18px 14px;color:#dfeeff;'
        + 'font:14px/1.5 system-ui,sans-serif;box-shadow:0 16px 60px rgba(0,0,0,.7),0 0 30px rgba(88,230,255,.18)';
      var steps = STEPS.map(function (s) {
        return '<div style="display:flex;gap:10px;margin:10px 0;align-items:flex-start">'
          + '<div style="font-size:20px;flex:0 0 auto">' + s.icon + '</div>'
          + '<div><b style="color:#7fffd4">' + esc(s.title) + '</b><div style="color:#a9c4dc;font-size:12.5px">' + esc(s.body) + '</div></div></div>';
      }).join('');
      _card.innerHTML = '<div style="font:700 15px ui-monospace,monospace;color:#58e6ff;letter-spacing:.04em;margin-bottom:4px">🜨 WELCOME TO THE DREAMFIELD</div>'
        + '<div style="font-style:italic;color:#bfe6ff;background:rgba(88,230,255,.06);border-left:3px solid #58e6ff;padding:8px 10px;border-radius:0 8px 8px 0;margin:8px 0 12px">🛸 “' + esc(GREETING) + '”</div>'
        + steps
        + '<button id="df1-guide-ok" style="width:100%;min-height:48px;margin-top:10px;border:0;border-radius:11px;'
        + 'background:#58e6ff;color:#05202c;font:700 14px ui-monospace,monospace;cursor:pointer">let\'s go — find XELA →</button>';
      document.body.appendChild(_card);
      _card.querySelector('#df1-guide-ok').onclick = function () { _card.style.display = 'none'; markSeen(); };
    }

    function mountHelpButton() {
      if (document.getElementById('df1-guide-btn')) return;
      var b = document.createElement('button');
      b.id = 'df1-guide-btn'; b.setAttribute('data-tier-keep', '1'); b.textContent = '❔';
      b.title = 'how to navigate the dreamfield — a word from XELA';
      b.style.cssText = 'position:fixed;right:6px;bottom:150px;z-index:49;width:44px;height:44px;'
        + 'border:1px solid #2f5b6b;border-radius:50%;background:#0d2a3a;color:#7fffd4;'
        + 'font:700 16px ui-monospace,monospace;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.5)';
      b.onclick = openGuide;
      document.body.appendChild(b);
    }

    function boot() {
      mountHelpButton();
      if (!seen()) setTimeout(openGuide, 1200);   // let the field settle, then greet a newcomer once
    }
    if (document.readyState === 'complete') boot(); else root.addEventListener('load', boot);

    API.open = openGuide;
    root.FieldGuide = API;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');
      assert.ok(stepsValid(STEPS), 'every guide step has an icon, title and real body');
      assert.ok(/XELA/.test(GREETING) && /captain/.test(GREETING), 'XELA introduces itself as a captain-less ship');
      assert.ok(STEPS.some(function (s) { return /fly to XELA/i.test(s.body); }), 'the guide teaches the fly-to move');
      assert.ok(STEPS.some(function (s) { return /podium|board/i.test(s.body); }), 'and teaches boarding');
      assert.ok(!stepsValid([{ icon: '', title: '', body: '' }]), 'an empty step set is not a valid guide');
      console.log('🟢 field-guide PASS — XELA greets as a friend, and the guide teaches look / fly / board / locate');
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
