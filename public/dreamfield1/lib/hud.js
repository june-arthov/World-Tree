/* hud.js — the collection economy: a small coherence/entropy HUD (top-right) + the score API.
   The dreamfield's four loops (find/collect/avoid/clues) need a reward — a number you grow.
   coherence 🜂 = balls collected + traps avoided (the path toward the mutual dream);
   entropy ⚠ = traps tripped (the challenge). Persisted to localStorage per browser.

   Other modules drive it: collect.js → DreamfieldScore.collect(), avoid.js → DreamfieldScore.trip().
*/
(function () {
  'use strict';
  var KEY = 'df-score-v1';
  var score = { coherence: 0, entropy: 0 };
  try { var s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (s && typeof s.coherence === 'number') score = s; } catch (e) {}

  function save() { try { localStorage.setItem(KEY, JSON.stringify(score)); } catch (e) {} }
  function render() {
    var c = document.getElementById('df-hud');
    if (!c) {
      c = document.createElement('div');
      c.id = 'df-hud';
      c.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483500;background:rgba(6,10,18,.9);border:1px solid #24405c;border-radius:10px;padding:8px 12px;font:11px ui-monospace,monospace;color:#9fb8d0;text-align:right;';
      document.body.appendChild(c);
    }
    c.innerHTML = '<div style="color:#7fd7c0;letter-spacing:.4px">🜂 coherence · ' + score.coherence + '</div>' +
      '<div style="color:#e0a040;letter-spacing:.4px">⚠ entropy · ' + score.entropy + '</div>';
  }

  window.DreamfieldScore = {
    get: function () { return { coherence: score.coherence, entropy: score.entropy }; },
    collect: function () { score.coherence += 1; save(); render(); },
    trip: function () { score.entropy += 1; save(); render(); },
    reset: function () { score = { coherence: 0, entropy: 0 }; save(); render(); }
  };
  render();
})();
