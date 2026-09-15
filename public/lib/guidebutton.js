/* guidebutton.js — a consistent "🧙 ask" HUD button for scapes, so the voiced Council guide is
 * reachable in-world (companion to the 🌠 wish button). Self-mounting; opens the SHARED councilask
 * harness (Merlin real · Percy perception · Alethia wish · voiced), grounded in the current scape.
 * No new logic — it just gives councilask a home on a 3D page. Self-suppresses if the harness/
 * personas aren't loaded, so it's safe to include anywhere.
 *
 * Pure helper scapeName(title) is node-testable: `node guidebutton.js`.
 */
(function (root) {
  'use strict';

  // a short scape name from the page <title> ("⭕ The Round Table — World-Tree" -> "The Round Table")
  function scapeName(title) { title = String(title || 'this scape'); title = title.split('—')[0].split('·')[0].replace(/[^\w\s'-]/g, '').trim(); return (title || 'this scape').slice(0, 40); }

  if (typeof document === 'undefined') {
    var API0 = { scapeName: scapeName };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(scapeName('⭕ The Round Table — World-Tree'), 'The Round Table');
      assert.strictEqual(scapeName('🖥 Ballroom DevTerm — node cockpit'), 'Ballroom DevTerm');
      assert.strictEqual(scapeName(''), 'this scape');
      assert.strictEqual(scapeName(null), 'this scape');
      console.log('guidebutton self-test: 4/4 OK');
    }
    return;
  }

  function mount() {
    if (!root.Councilask || !root.Personas) return;          // needs the shared harness — else stay silent
    if (document.getElementById('wt-guide-b')) return;

    var css = document.createElement('style');
    css.textContent = [
      '#wt-guide-b{position:fixed;left:14px;bottom:68px;z-index:46;cursor:pointer;width:44px;height:44px;display:flex;align-items:center;justify-content:center;',
        'background:linear-gradient(160deg,#141a2e,#0a1020);border:2px solid #c08bff;border-radius:50%;font-size:20px;box-shadow:0 0 16px rgba(192,139,255,.32),0 3px 0 #2a1a4a;transition:transform .1s;}',
      '#wt-guide-b:active{transform:translateY(2px);}',
      '#wt-guide-p{position:fixed;left:14px;bottom:122px;z-index:47;display:none;width:min(88vw,300px);',
        'background:rgba(12,10,24,.97);border:1px solid rgba(192,139,255,.5);border-radius:15px;padding:12px;',
        'font-family:system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.7),0 0 24px rgba(192,139,255,.1) inset;}',
      '#wt-guide-p.show{display:block;}',
      '#wt-guide-p h4{margin:0 0 8px;font-size:11px;letter-spacing:1.5px;color:#c08bff;display:flex;justify-content:space-between;} #wt-guide-p h4 .x{cursor:pointer;color:#8a6fb0;}'
    ].join('');
    document.head.appendChild(css);
    var btn = document.createElement('div'); btn.id = 'wt-guide-b'; btn.textContent = '🧙'; btn.title = 'ask the Council — a voiced guide, grounded in this scape';
    var pop = document.createElement('div'); pop.id = 'wt-guide-p';
    pop.innerHTML = '<h4>🧙 ASK THE COUNCIL <span class="x" title="close">✕</span></h4><div id="wt-guide-mount"></div>';
    document.body.appendChild(btn); document.body.appendChild(pop);

    var nm = scapeName(document.title), started = false;
    function ctx() { return { summary: 'You are in ' + nm + ', a living scape in Xibu Dojo.', perception: 'A living scape. Ask 👑 Merlin for a real answer, or plant a wish with 🔥 Alethia.' }; }
    btn.addEventListener('click', function () { var s = !pop.classList.contains('show'); pop.classList.toggle('show', s); if (s && !started) { started = true; try { root.Councilask.mount({ el: '#wt-guide-mount', context: ctx, start: 'xibu' }); } catch (e) {} } });
    pop.querySelector('.x').addEventListener('click', function () { pop.classList.remove('show'); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  root.Guidebutton = { mount: mount, scapeName: scapeName };
})(typeof window !== 'undefined' ? window : globalThis);
