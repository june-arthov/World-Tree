/* fork-scape.js — Gate 06 of the Awakening Sequence: The Fork.
 * A "Fork this scape" action inside a room: copies the current scape's scene into a
 * brand-new room you own (GET its scene → POST /api/rooms/create → POST the scene
 * to the fork). Two trees now, growing apart and together. First fork graduates the
 * traveler to Sefue (rank stored locally).
 * Gated to body.room-open via CSS. Uses the authed fetch wrapper (user is logged in).
 * Guarded; reversible (window._forkScape.off()).
 */
(function () {
  'use strict';
  function slugOf() {
    try { return (typeof currentRoomSlug !== 'undefined' && currentRoomSlug) ? currentRoomSlug : (window.currentRoomSlug || null); }
    catch (e) { return window.currentRoomSlug || null; }
  }
  function userId() {
    try { var u = JSON.parse(localStorage.getItem('vps_user') || '{}'); return u.id || u.email || 'admin'; } catch (e) { return 'admin'; }
  }
  function slugify(s) { return (s || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').substring(0, 50); }

  function mount() {
    try {
      if (document.getElementById('fork-scape-btn')) return;

      var style = document.createElement('style');
      style.textContent = [
        '#fork-scape-btn{display:none}',
        'body.room-open #fork-scape-btn{display:inline-flex}',
        '#fork-scape-btn{position:fixed;left:18px;bottom:18px;z-index:9400;align-items:center;gap:8px;cursor:pointer;',
        'border:1px solid rgba(87,226,206,.5);border-radius:999px;padding:10px 16px;',
        'background:linear-gradient(180deg,#1E1650,#161031);color:#57E2CE;',
        'font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.74rem;letter-spacing:.1em;text-transform:uppercase;',
        'box-shadow:0 6px 22px rgba(0,0,0,.4)}',
        '#fork-scape-btn:hover{border-color:#F5BE4F;color:#F5BE4F}',
        '#fork-scape-btn:disabled{opacity:.6;cursor:default}',
        '#fork-toast{position:fixed;left:18px;bottom:70px;z-index:9402;max-width:340px;background:#161031;',
        'border:1px solid #57E2CE;border-radius:10px;padding:12px 16px;color:#D8D0F2;',
        'font-family:system-ui,sans-serif;font-size:.85rem;box-shadow:0 10px 30px rgba(0,0,0,.5);display:none}',
        '#fork-toast.show{display:block}',
        '#fork-toast a{color:#F5BE4F;text-decoration:none;font-family:ui-monospace,Menlo,monospace}',
        '#fork-toast.win{border-color:#F5BE4F}'
      ].join('');
      document.head.appendChild(style);

      var btn = document.createElement('button');
      btn.id = 'fork-scape-btn'; btn.type = 'button';
      btn.innerHTML = '⑂ Fork this scape';

      var toast = document.createElement('div');
      toast.id = 'fork-toast';

      document.body.appendChild(btn);
      document.body.appendChild(toast);

      function show(html, win) { toast.innerHTML = html; toast.classList.toggle('win', !!win); toast.classList.add('show'); }
      function hideLater(ms) { setTimeout(function () { toast.classList.remove('show'); }, ms || 6000); }

      btn.addEventListener('click', function () {
        var src = slugOf();
        if (!src) { show('Enter a scape first, then fork it.'); hideLater(3500); return; }
        var name = window.prompt('Name your fork of "' + src + '":', src + '-fork');
        if (!name) return;
        var newSlug = slugify(name) || (src + '-fork');
        btn.disabled = true; var label = btn.innerHTML; btn.innerHTML = '⑂ Forking…';

        // 1) read source scene
        fetch('/api/rooms/' + encodeURIComponent(src) + '/scene')
          .then(function (r) { return r.ok ? r.json() : { entities: [], environment: 'default' }; })
          .then(function (scene) {
            // 2) create the fork room (retry once with a unique suffix on collision)
            function create(slug, retried) {
              return fetch('/api/rooms/create', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: name, slug: slug, description: 'Forked from ' + src,
                  environment: scene.environment || 'default', ownerId: userId()
                })
              }).then(function (r) {
                if (r.status === 409 && !retried) { return create(slug + '-' + Date.now().toString(36).slice(-3), true); }
                return r.json().then(function (j) { return { ok: r.ok, j: j, slug: slug }; });
              });
            }
            return create(newSlug, false).then(function (res) {
              if (!res.ok || !res.j || !res.j.room) throw new Error((res.j && res.j.error) || 'create failed');
              var finalSlug = res.j.room.slug;
              // 3) write the copied scene into the fork
              return fetch('/api/rooms/' + encodeURIComponent(finalSlug) + '/scene', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(scene)
              }).then(function () { return finalSlug; });
            });
          })
          .then(function (finalSlug) {
            // graduate to Sefue on first fork
            var first = !localStorage.getItem('wt_rank_sefue');
            try { localStorage.setItem('wt_rank_sefue', '1'); } catch (e) {}
            show('◈ Forked → <b>' + finalSlug + '</b><br><a href="#" id="fork-open">enter the fork ↗</a>' +
                 (first ? '<br><span style="color:#F5BE4F">You are now a Sefue.</span>' +
                  '<br><a href="#" id="fork-boon" style="font-size:0.85em;">what do you bring back? →</a>' : ''), true);
            var openLink = document.getElementById('fork-open');
            if (openLink) openLink.addEventListener('click', function (ev) {
              ev.preventDefault();
              try { if (typeof window.joinRoom === 'function') window.joinRoom(finalSlug, null); } catch (e) {}
              toast.classList.remove('show');
            });
            var boonLink = document.getElementById('fork-boon');
            if (boonLink) boonLink.addEventListener('click', function (ev) {
              ev.preventDefault();
              try { if (typeof window.openTheMirror === 'function') window.openTheMirror(); } catch (e) {}
              toast.classList.remove('show');
            });
            hideLater(12000);
            btn.disabled = false; btn.innerHTML = label;
          })
          .catch(function (e) {
            show('Fork failed: ' + (e && e.message ? e.message : 'unknown') + '. (Logged in?)');
            hideLater(5000);
            btn.disabled = false; btn.innerHTML = label;
          });
      });

      window._forkScape = { off: function () { btn.remove(); toast.remove(); } };
    } catch (e) { if (window.console) console.warn('[fork-scape] skipped:', e); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
