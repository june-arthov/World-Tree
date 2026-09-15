/* fadehaiku.js — slow fade-from-black entry + door transitions, each with a haiku (for fun).
 * Drop-in: include it and every scape opens with a gentle fade-up from black over a three-line
 * haiku, then clears. Also exposes a transition for travel: fade TO black (+ haiku) → run a
 * callback (e.g. go to the next scape) → fade back.
 *
 *   Fadehaiku.toBlack(function(){ location.href = '/ballroom'; });   // travel with a haiku
 *   Fadehaiku.fromBlack();   // manual fade-up (auto-runs once on load)
 *
 * Pure helper pickHaiku(i) is node-testable: `node fadehaiku.js`.
 */
(function (root) {
  'use strict';

  var HAIKUS = [
    ['a door blooms in dark', 'dreamers gather round the light', 'the world-tree breathes out'],
    ['wishes hang like leaves', 'someone answers in the hush', 'two hands, one small flame'],
    ['the room folds away', 'a new sky unrolls above', 'we step through, together'],
    ['seeds passed hand to hand', 'each a world someone once dreamed', 'now it is your turn'],
    ['glass walls of the self', 'a portal is just a mask', 'look — and wear my view'],
    ['the terminal hums', 'letters fall like quiet rain', 'the build makes a sound'],
    ['star seed in the chaos', 'lay one node, then another', 'order finds the dark'],
    ['round the table, light', 'every world we ever built', 'fits in a single seat']
  ];
  function pickHaiku(i) { var n = HAIKUS.length; return HAIKUS[((i % n) + n) % n]; }

  var overlay = null, textEl = null;
  function ensure() {
    if (overlay || typeof document === 'undefined') return overlay;
    var css = document.createElement('style');
    css.textContent = '#wt-fade{position:fixed;inset:0;z-index:2147483000;background:#02030a;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:1;transition:opacity 1.8s ease;}#wt-fade .hk{font:italic 300 clamp(1rem,3.2vw,1.6rem)/1.9 Georgia,"Times New Roman",serif;color:#bfe6ff;text-align:center;text-shadow:0 0 22px rgba(90,200,255,.5);letter-spacing:.02em;opacity:1;transition:opacity 1.4s ease;}';
    document.head.appendChild(css);
    overlay = document.createElement('div'); overlay.id = 'wt-fade';
    textEl = document.createElement('div'); textEl.className = 'hk';
    overlay.appendChild(textEl); (document.body || document.documentElement).appendChild(overlay);
    return overlay;
  }
  function setHaiku(lines) { ensure(); textEl.innerHTML = (lines || pickHaiku(Math.floor((typeof performance!=='undefined'?performance.now():0) % HAIKUS.length))).map(function (l) { return '<div>' + String(l).replace(/[<>&]/g, '') + '</div>'; }).join(''); }

  // fade UP from black (reveal the scape); auto-runs once on load
  function fromBlack(lines) {
    ensure(); overlay.style.transition = 'opacity 1.8s ease'; overlay.style.opacity = '1'; textEl.style.opacity = '1';
    if (lines) setHaiku(lines); else if (!textEl.innerHTML) setHaiku();
    setTimeout(function () { textEl.style.opacity = '0'; }, 1400);
    setTimeout(function () { overlay.style.opacity = '0'; }, 1700);
    setTimeout(function () { if (overlay) overlay.style.display = 'none'; }, 3700);
  }
  // fade TO black with a haiku, run cb at full black, then fade back up
  function toBlack(cb, lines) {
    ensure(); overlay.style.display = 'flex'; setHaiku(lines); textEl.style.opacity = '0';
    overlay.style.transition = 'opacity .9s ease'; void overlay.offsetWidth; overlay.style.opacity = '1';
    setTimeout(function () { textEl.style.opacity = '1'; }, 250);
    setTimeout(function () { try { if (cb) cb(); } catch (e) {} }, 1000);
    // if cb didn't navigate away, reveal again
    setTimeout(function () { fromBlack(lines); }, 2600);
  }

  var API = { fromBlack: fromBlack, toBlack: toBlack, pickHaiku: pickHaiku, HAIKUS: HAIKUS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Fadehaiku = API;

  // auto entry fade (drop-in). Disable with window.WT_NOFADE = true before the include.
  if (typeof document !== 'undefined' && !root.WT_NOFADE) {
    var go = function () { fromBlack(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else setTimeout(go, 0);
  }

  // ── self-test (node): `node fadehaiku.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.deepStrictEqual(pickHaiku(0), HAIKUS[0]);
    assert.deepStrictEqual(pickHaiku(HAIKUS.length), HAIKUS[0]);   // wraps
    assert.deepStrictEqual(pickHaiku(-1), HAIKUS[HAIKUS.length - 1]);
    assert.strictEqual(pickHaiku(2).length, 3);                    // three lines
    assert.ok(HAIKUS.every(function (h) { return h.length === 3; }));
    console.log('fadehaiku self-test: 5/5 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
