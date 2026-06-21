/* first-build-guide.js — Gate 04 of the Awakening Sequence: The Sandbox.
 * On a traveler's first time inside a room, a small coachmark walks them through
 * the core loop of manifestation — move, place one object, watch it persist and
 * broadcast — the "it's real and others can see it" moment. It celebrates when the
 * scene gains its first object, then steps aside.
 * Shows once (localStorage). Gated to body.room-open. Pure guidance — it never
 * touches the builder or the scene; it only watches (guarded) and points.
 */
(function () {
  'use strict';
  var FLAG = 'wt_first_build_done';

  function scene() {
    try { return (typeof builderScene !== 'undefined' && builderScene) ? builderScene : (window.builderScene || null); }
    catch (e) { return window.builderScene || null; }
  }
  function objectCount() {
    var s = scene();
    if (!s || !s.children) return 0;
    // rough count of user-placed meshes (skip lights/cameras/helpers/jelly-* system objects)
    var n = 0;
    try {
      s.children.forEach(function (o) {
        if (!o) return;
        var nm = (o.name || '');
        if (nm.indexOf('jelly-') === 0) return;
        if (o.isMesh || o.isGroup) n++;
      });
    } catch (e) {}
    return n;
  }

  function mount() {
    try {
      if (localStorage.getItem(FLAG)) return;
      if (document.getElementById('fb-coach')) return;

      var style = document.createElement('style');
      style.textContent = [
        '#fb-coach{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:9600;width:min(440px,92vw);',
        'border:1px solid #322561;border-radius:14px;background:linear-gradient(180deg,#1E1650,#161031);',
        'box-shadow:0 18px 60px rgba(0,0,0,.5);color:#ECE6FF;font-family:system-ui,-apple-system,sans-serif;',
        'padding:18px 20px;animation:fb-rise .45s ease}',
        '@keyframes fb-rise{from{opacity:0;transform:translate(-50%,16px)}to{opacity:1;transform:translate(-50%,0)}}',
        '#fb-coach .fb-eyebrow{font-family:ui-monospace,Menlo,monospace;font-size:.6rem;letter-spacing:.28em;',
        'text-transform:uppercase;color:#57E2CE;margin:0 0 8px}',
        '#fb-coach h3{font-family:"Palatino Linotype",Palatino,Georgia,serif;font-weight:400;font-size:1.25rem;margin:0 0 10px}',
        '#fb-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}',
        '#fb-steps li{display:flex;gap:10px;align-items:flex-start;font-size:.92rem;color:#D8D0F2}',
        '#fb-steps li .n{font-family:ui-monospace,Menlo,monospace;color:#F5BE4F;font-size:.8rem;margin-top:1px}',
        '#fb-steps li.done{color:#57E2CE;text-decoration:line-through;opacity:.8}',
        '.fb-row{display:flex;justify-content:space-between;align-items:center;margin-top:14px}',
        '#fb-dismiss{font-family:ui-monospace,Menlo,monospace;font-size:.7rem;letter-spacing:.1em;text-transform:uppercase;',
        'background:transparent;border:1px solid #322561;color:#9A8DC6;border-radius:999px;padding:8px 14px;cursor:pointer}',
        '#fb-status{font-size:.8rem;color:#9A8DC6}',
        '#fb-coach.win{border-color:#F5BE4F}'
      ].join('');
      document.head.appendChild(style);

      var coach = document.createElement('div');
      coach.id = 'fb-coach';
      coach.setAttribute('role', 'status');
      coach.innerHTML =
        '<p class="fb-eyebrow">Gate 04 &middot; The Sandbox</p>' +
        '<h3>Freeze your first piece of imagination</h3>' +
        '<ul id="fb-steps">' +
        '<li data-k="move"><span class="n">01</span><span>Move with the thumbstick / WASD — get a feel for the space.</span></li>' +
        '<li data-k="place"><span class="n">02</span><span>Open the tool dock and place one object. It stays where you leave it.</span></li>' +
        '<li data-k="seen"><span class="n">03</span><span>It just persisted — anyone who walks in can see it. That is manifestation.</span></li>' +
        '</ul>' +
        '<div class="fb-row"><span id="fb-status">Waiting for your first object…</span>' +
        '<button id="fb-dismiss" type="button">Got it</button></div>';
      document.body.appendChild(coach);

      var done = false;
      function finish(won) {
        if (done) return; done = true;
        try { localStorage.setItem(FLAG, '1'); } catch (e) {}
        clearInterval(poll);
        if (won) {
          coach.classList.add('win');
          coach.querySelectorAll('#fb-steps li').forEach(function (li) { li.classList.add('done'); });
          document.getElementById('fb-status').textContent = '◈ Manifested. The scape remembers it.';
          setTimeout(function () { coach.remove(); }, 2600);
        } else { coach.remove(); }
      }
      coach.querySelector('#fb-dismiss').addEventListener('click', function () { finish(false); });

      // watch the scene for its first user object (guarded, cheap, every 1.5s)
      var base = objectCount();
      var poll = setInterval(function () {
        if (!document.body.classList.contains('room-open')) return; // paused outside room
        var now = objectCount();
        if (now > base) {
          coach.querySelector('li[data-k="place"]').classList.add('done');
          coach.querySelector('li[data-k="seen"]').classList.add('done');
          finish(true);
        }
      }, 1500);
    } catch (e) { if (window.console) console.warn('[first-build-guide] skipped:', e); }
  }

  // fire shortly after first room entry
  function watch() {
    var fired = false;
    new MutationObserver(function () {
      if (!fired && document.body.classList.contains('room-open')) { fired = true; setTimeout(mount, 1500); }
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    if (document.body.classList.contains('room-open')) { fired = true; setTimeout(mount, 1500); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
  else watch();
})();
