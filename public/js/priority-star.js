/* priority-star.js — Gate 05 of the Awakening Sequence: The Priority Star.
 * A yellow wish-star, reachable anywhere inside the app. Press it, write a wish,
 * rank it 1-5, and it drops into the real wishlist (POST /api/wishlist) that Merlin
 * reads — the same scroll the agent works from. The user shapes the tool just by
 * using it.
 * One global star (vs. decorating all ~33 modules — that can come later). Gated to
 * the dashboard + rooms via CSS (never on landing/login). Guarded; localStorage
 * fallback if the server is unreachable.
 */
(function () {
  'use strict';
  function userName() {
    try { var u = JSON.parse(localStorage.getItem('vps_user') || '{}'); return (u.name || u.email || 'traveler').split('@')[0]; }
    catch (e) { return 'traveler'; }
  }

  function mount() {
    try {
      if (document.getElementById('wt-wish-star')) return;

      var style = document.createElement('style');
      style.textContent = [
        // gate: only in app / rooms, never landing or login
        '#wt-wish-star,#wt-wish-pop{display:none}',
        'body.app-active #wt-wish-star,body.room-open #wt-wish-star{display:flex}',
        // in-room the right side is taken (room-dock rail + mobile thrust); move to the clear left, above the fork button
        'body.room-open #wt-wish-star{left:18px;right:auto;bottom:74px}',
        'body.room-open #wt-wish-pop{left:18px;right:auto;bottom:134px}',
        'body.room-open #wt-wish-toast{left:18px;right:auto;bottom:134px}',
        '#wt-wish-star{position:fixed;right:18px;bottom:18px;z-index:9400;width:50px;height:50px;border-radius:50%;',
        'align-items:center;justify-content:center;cursor:pointer;border:1px solid rgba(245,190,79,.5);',
        'background:radial-gradient(circle at 35% 30%,rgba(245,190,79,.28),rgba(22,16,49,.95));',
        'box-shadow:0 6px 22px rgba(0,0,0,.4),0 0 18px rgba(245,190,79,.25);color:#F5BE4F;font-size:1.4rem;',
        'transition:transform .2s,box-shadow .2s}',
        '#wt-wish-star:hover{transform:scale(1.1) rotate(8deg);box-shadow:0 6px 26px rgba(0,0,0,.5),0 0 30px rgba(245,190,79,.5)}',
        '#wt-wish-pop.open{display:block}',
        '#wt-wish-pop{position:fixed;right:18px;bottom:78px;z-index:9401;width:min(320px,90vw);',
        'border:1px solid #322561;border-radius:14px;background:linear-gradient(180deg,#1E1650,#161031);',
        'box-shadow:0 18px 60px rgba(0,0,0,.5);padding:18px;color:#ECE6FF;font-family:system-ui,sans-serif}',
        '#wt-wish-pop .wp-eyebrow{font-family:ui-monospace,Menlo,monospace;font-size:.6rem;letter-spacing:.26em;',
        'text-transform:uppercase;color:#57E2CE;margin:0 0 8px}',
        '#wt-wish-pop h4{font-family:"Palatino Linotype",Palatino,Georgia,serif;font-weight:400;font-size:1.2rem;margin:0 0 10px}',
        '#wt-wish-text{width:100%;box-sizing:border-box;background:rgba(0,0,0,.28);border:1px solid #322561;border-radius:9px;',
        'color:#ECE6FF;padding:10px;font-size:.92rem;resize:vertical;min-height:66px;font-family:inherit}',
        '#wt-wish-text:focus{outline:none;border-color:#F5BE4F}',
        '.wp-pri{display:flex;gap:6px;margin:12px 0;justify-content:space-between}',
        '.wp-pri button{flex:1;background:rgba(0,0,0,.25);border:1px solid #322561;color:#9A8DC6;border-radius:8px;',
        'padding:8px 0;cursor:pointer;font-family:ui-monospace,Menlo,monospace;font-size:.85rem}',
        '.wp-pri button.sel{background:#F5BE4F;border-color:#F5BE4F;color:#161031;font-weight:700}',
        '.wp-row{display:flex;gap:8px;justify-content:flex-end}',
        '.wp-btn{font-family:ui-monospace,Menlo,monospace;font-size:.7rem;letter-spacing:.1em;text-transform:uppercase;',
        'border-radius:999px;padding:9px 16px;cursor:pointer;border:1px solid #322561;background:transparent;color:#9A8DC6}',
        '.wp-btn.go{background:#F5BE4F;border-color:#F5BE4F;color:#161031;font-weight:600}',
        '#wt-wish-toast{position:fixed;right:18px;bottom:78px;z-index:9402;background:#161031;border:1px solid #F5BE4F;',
        'border-radius:10px;padding:12px 16px;color:#F5BE4F;font-family:ui-monospace,Menlo,monospace;font-size:.8rem;',
        'box-shadow:0 10px 30px rgba(0,0,0,.5);display:none}',
        '#wt-wish-toast.show{display:block;animation:wp-fade 3.4s ease forwards}',
        '@keyframes wp-fade{0%{opacity:0;transform:translateY(8px)}12%{opacity:1;transform:none}82%{opacity:1}100%{opacity:0}}'
      ].join('');
      document.head.appendChild(style);

      var star = document.createElement('button');
      star.id = 'wt-wish-star'; star.type = 'button';
      star.title = 'Make a wish'; star.setAttribute('aria-label', 'Make a wish'); star.textContent = '★';

      var pri = 3;
      var pop = document.createElement('div');
      pop.id = 'wt-wish-pop';
      pop.innerHTML =
        '<p class="wp-eyebrow">Gate 05 &middot; Priority Star</p>' +
        '<h4>Make a wish</h4>' +
        '<textarea id="wt-wish-text" placeholder="I wish this room had…"></textarea>' +
        '<div class="wp-pri" role="group" aria-label="Priority 1 to 5">' +
        '<button type="button" data-p="1">1</button><button type="button" data-p="2">2</button>' +
        '<button type="button" data-p="3">3</button><button type="button" data-p="4">4</button>' +
        '<button type="button" data-p="5">5</button></div>' +
        '<div class="wp-row"><button class="wp-btn" id="wt-wish-cancel" type="button">Close</button>' +
        '<button class="wp-btn go" id="wt-wish-send" type="button">Send wish</button></div>';

      var toast = document.createElement('div');
      toast.id = 'wt-wish-toast';

      document.body.appendChild(star);
      document.body.appendChild(pop);
      document.body.appendChild(toast);

      function setPri(p) {
        pri = p;
        pop.querySelectorAll('.wp-pri button').forEach(function (b) {
          b.classList.toggle('sel', parseInt(b.getAttribute('data-p'), 10) === p);
        });
      }
      setPri(3);
      pop.querySelectorAll('.wp-pri button').forEach(function (b) {
        b.addEventListener('click', function () { setPri(parseInt(b.getAttribute('data-p'), 10)); });
      });

      function open() { pop.classList.add('open'); setTimeout(function () { try { pop.querySelector('#wt-wish-text').focus(); } catch (e) {} }, 50); }
      function close() { pop.classList.remove('open'); }
      star.addEventListener('click', function () { pop.classList.contains('open') ? close() : open(); });
      pop.querySelector('#wt-wish-cancel').addEventListener('click', close);

      function showToast(msg) { toast.textContent = msg; toast.classList.remove('show'); void toast.offsetWidth; toast.classList.add('show'); }

      pop.querySelector('#wt-wish-send').addEventListener('click', function () {
        var ta = pop.querySelector('#wt-wish-text');
        var text = (ta.value || '').trim();
        if (!text) { ta.focus(); return; }
        var ctx = document.body.classList.contains('room-open') ? (window.currentRoomSlug || 'room') : 'dashboard';
        var wish = { agent: userName(), text: '[' + ctx + '] ' + text, priority: pri };
        // local mirror so a wish is never lost
        try {
          var saved = JSON.parse(localStorage.getItem('wt_wishes') || '[]');
          saved.push(Object.assign({ at: new Date().toISOString() }, wish));
          localStorage.setItem('wt_wishes', JSON.stringify(saved));
        } catch (e) {}
        close(); ta.value = ''; setPri(3);
        fetch('/api/wishlist', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(wish)
        }).then(function (r) { return r.ok ? r.json() : Promise.reject(); })
          .then(function () { showToast('★ Wish queued — Merlin will read it.'); })
          .catch(function () { showToast('★ Wish saved locally (offline).'); });
      });
    } catch (e) { if (window.console) console.warn('[priority-star] skipped:', e); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
