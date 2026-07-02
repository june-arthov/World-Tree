/* wishbutton.js — ONE consistent "make a wish" button for every public scape (Juna's directive).
 * A single shared component: a gold 🌠 HUD corner button + a small popup that drops a wish into the
 * EXISTING system — POST /api/wishlist — so it flows into the wishtree + BOOP realms + the Golden
 * Thread exactly as it does today. Not a re-implementation per scape: one lib, self-mounting.
 *
 * Discipline honored:
 *  • REUSE — posts to /api/wishlist (guest-reachable), notes a 🌠 deed on Loomfeed if present.
 *  • CONSISTENT — same button, same place (bottom-left), works desktop / phone / VR (DOM overlay).
 *  • DON'T DUPE — self-suppresses if the page already has a wish affordance (e.g. /command's
 *    #wish-btn, or a prior #wt-wish-b), so it can be included EVERYWHERE, none skipped.
 *  • Self-mounts on load; no per-scape mount code. Own ids + z-tier; never reflows existing HUD.
 *
 * Pure helper cleanWish(s) is node-testable: `node wishbutton.js`.
 */
(function (root) {
  'use strict';

  function cleanWish(s) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.slice(0, 280); }

  if (typeof document === 'undefined') {   // node: export the pure helper + self-test, no DOM
    var API0 = { cleanWish: cleanWish };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(cleanWish('  a   bright   wish '), 'a bright wish');
      assert.strictEqual(cleanWish(null), '');
      assert.strictEqual(cleanWish('x'.repeat(400)).length, 280);   // capped
      assert.strictEqual(cleanWish('\n\t hi \n'), 'hi');
      console.log('wishbutton self-test: 4/4 OK');
    }
    return;
  }

  function whoName() { try { if (root.Identity) return root.Identity.me().name; } catch (e) {} try { return localStorage.getItem('ff_name') || 'a dreamer'; } catch (e) { return 'a dreamer'; } }
  function say(m) { try { if (typeof root.toast === 'function') { root.toast(m); return; } } catch (e) {}
    var t = document.getElementById('wt-wish-toast');
    if (!t) { t = document.createElement('div'); t.id = 'wt-wish-toast'; t.style.cssText = 'position:fixed;left:50%;bottom:70px;transform:translateX(-50%);z-index:2147483646;background:rgba(20,14,4,.95);border:1px solid #ffd86a;color:#ffedc2;padding:9px 15px;border-radius:11px;font:13px system-ui;box-shadow:0 10px 34px rgba(0,0,0,.6);opacity:0;transition:.2s;pointer-events:none;'; document.body.appendChild(t); }
    t.textContent = m; t.style.opacity = '1'; clearTimeout(t._x); t._x = setTimeout(function () { t.style.opacity = '0'; }, 2600);
  }

  function mount() {
    // DON'T DUPE — respect any existing wish affordance (e.g. /command's own button)
    if (document.getElementById('wt-wish-b') || document.getElementById('wish-btn') ||
        document.getElementById('wishBtn') || root.__WISH_PROVIDED) return;

    var css = document.createElement('style');
    css.textContent = [
      '#wt-wish-b{position:fixed;left:14px;bottom:16px;z-index:46;cursor:pointer;width:44px;height:44px;display:flex;align-items:center;justify-content:center;',
        'background:linear-gradient(160deg,#3a2c10,#1c1408);border:2px solid #ffd86a;border-radius:50%;font-size:21px;',
        'box-shadow:0 0 16px rgba(255,216,106,.32),0 3px 0 #4a3a12;transition:transform .1s;}',
      '#wt-wish-b:active{transform:translateY(2px);}',
      '#wt-wish-pop{position:fixed;left:14px;bottom:70px;z-index:47;display:none;width:min(88vw,300px);',
        'background:linear-gradient(180deg,rgba(24,18,6,.98),rgba(12,9,4,.98));border:1px solid rgba(255,216,106,.55);border-radius:15px;padding:12px;',
        'font-family:system-ui,sans-serif;color:#ffedc2;box-shadow:0 18px 50px rgba(0,0,0,.7),0 0 24px rgba(255,216,106,.1) inset;}',
      '#wt-wish-pop.show{display:block;}',
      '#wt-wish-pop h4{margin:0 0 8px;font-size:12px;letter-spacing:1.5px;color:#ffd86a;display:flex;justify-content:space-between;}',
      '#wt-wish-pop h4 .x{cursor:pointer;color:#a8853f;}',
      '#wt-wish-pop textarea{width:100%;height:70px;resize:none;background:#0c0a04;border:1px solid #3a3020;border-radius:10px;padding:9px;color:#ffedc2;font:13px system-ui;}',
      '#wt-wish-pop textarea:focus{outline:none;border-color:#ffd86a;}',
      '#wt-wish-pop button.send{margin-top:8px;width:100%;cursor:pointer;border:1px solid #fff0b0;border-radius:10px;padding:10px;font-weight:800;font-size:13px;background:linear-gradient(#ffd86a,#caa000);color:#241a00;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'wt-wish-b'; btn.textContent = '🌠'; btn.title = 'make a wish — it joins the wishing tree';
    var pop = document.createElement('div'); pop.id = 'wt-wish-pop';
    pop.innerHTML = '<h4>🌠 MAKE A WISH <span class="x" title="close">✕</span></h4><textarea maxlength="280" placeholder="what do you wish for the dojo, or for a dreamer to build with you?"></textarea><button class="send">🌱 send it to the tree</button>';
    document.body.appendChild(btn); document.body.appendChild(pop);
    var ta = pop.querySelector('textarea');
    btn.addEventListener('click', function () { var s = !pop.classList.contains('show'); pop.classList.toggle('show', s); if (s) setTimeout(function () { try { ta.focus(); } catch (e) {} }, 40); });
    pop.querySelector('.x').addEventListener('click', function () { pop.classList.remove('show'); });
    pop.querySelector('.send').addEventListener('click', function () {
      var text = cleanWish(ta.value); if (!text) { say('🌠 whisper a wish first'); return; }
      var name = whoName();
      fetch('/api/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, agent: name, source: 'wish-button' }) })
        .then(function (r) { return r.json(); }).then(function (j) {
          var realm = (j && j.wish && j.wish.realm) || 'the tree';
          say('🌠 your wish joins ' + realm + ' — thank you');
          try { if (root.Loomfeed) root.Loomfeed.note('🌠', name + ' wished: "' + text.slice(0, 40) + '"'); } catch (e) {}
          try { if (root.Chime && root.Chime.ping) root.Chime.ping(); } catch (e) {}
          ta.value = ''; pop.classList.remove('show');
        }).catch(function () { say('the tree is quiet — try again'); });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  root.Wishbutton = { mount: mount, cleanWish: cleanWish };
})(typeof window !== 'undefined' ? window : globalThis);
