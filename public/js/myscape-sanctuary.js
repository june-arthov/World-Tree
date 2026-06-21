/* myscape-sanctuary.js — Gate 03 of the Awakening Sequence: The Sanctuary.
 * Greets the traveler at the top of the dashboard overview with their MyScape —
 * the Tron-lit sphere "inside your skull" — and three kiosks (jukebox / bookshelf /
 * portals) that are real shortcuts into the Cloud Chest and the rooms. Turns the
 * cold metrics landing into a personal home base.
 * Injected inside #tab-overview (so it only shows on the dashboard overview);
 * additive, guarded, never blocks.
 */
(function () {
  'use strict';
  function userName() {
    try { var u = JSON.parse(localStorage.getItem('vps_user') || '{}'); return (u.name || u.email || 'traveler').split('@')[0]; }
    catch (e) { return 'traveler'; }
  }
  function seedName() {
    try { var s = JSON.parse(localStorage.getItem('wt_dreamseed') || '{}'); return s.name || null; } catch (e) { return null; }
  }
  function go(route, tab) {
    try {
      if (route && window.router && router.navigate) router.navigate(route);
      if (tab && typeof window.switchTab === 'function') window.switchTab(tab);
      else if (tab) { var b = document.querySelector('[onclick*="' + tab + '"]'); if (b) b.click(); }
    } catch (e) {}
  }

  function mount() {
    try {
      var host = document.getElementById('tab-overview');
      if (!host || document.getElementById('myscape')) return;

      var style = document.createElement('style');
      style.textContent = [
        '#myscape{position:relative;border:1px solid #322561;border-radius:18px;overflow:hidden;margin:0 0 22px;',
        'background:radial-gradient(80% 120% at 80% -10%,rgba(87,226,206,.10),transparent 60%),',
        'radial-gradient(70% 120% at 10% 110%,rgba(245,190,79,.08),transparent 55%),linear-gradient(180deg,#1B1342,#161031);',
        'font-family:system-ui,-apple-system,"Segoe UI",sans-serif}',
        '#myscape .ms-in{display:grid;grid-template-columns:140px 1fr;gap:22px;padding:26px 28px;align-items:center}',
        '#ms-orb{width:140px;height:140px;display:block}',
        '#myscape h2{font-family:"Palatino Linotype",Palatino,Georgia,serif;font-weight:400;font-size:1.7rem;margin:0;color:#ECE6FF}',
        '#myscape .ms-eyebrow{font-family:ui-monospace,Menlo,monospace;font-size:.62rem;letter-spacing:.28em;',
        'text-transform:uppercase;color:#57E2CE;margin:0 0 6px}',
        '#myscape .ms-seed{color:#F5BE4F;font-family:ui-monospace,Menlo,monospace;font-size:.72rem;margin:8px 0 0}',
        '.ms-kiosks{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:16px}',
        '.ms-kiosk{display:flex;flex-direction:column;gap:4px;text-align:left;padding:14px;border:1px solid #322561;',
        'border-radius:12px;background:rgba(0,0,0,.22);cursor:pointer;color:#D8D0F2;transition:border-color .2s,transform .2s}',
        '.ms-kiosk:hover{border-color:#F5BE4F;transform:translateY(-2px)}',
        '.ms-kiosk b{font-size:.98rem}.ms-kiosk span{font-size:.8rem;color:#9A8DC6}',
        '.ms-kiosk .ms-ico{font-size:1.3rem}',
        '@media(max-width:680px){#myscape .ms-in{grid-template-columns:1fr;text-align:center}.ms-kiosks{grid-template-columns:1fr}}'
      ].join('');
      document.head.appendChild(style);

      var wrap = document.createElement('div');
      wrap.id = 'myscape';
      var seed = seedName();
      wrap.innerHTML =
        '<div class="ms-in">' +
        '<canvas id="ms-orb" width="280" height="280" aria-hidden="true"></canvas>' +
        '<div>' +
        '<p class="ms-eyebrow">Gate 03 &middot; MyScape</p>' +
        '<h2>Welcome home, ' + userName() + '.</h2>' +
        (seed ? '<p class="ms-seed">◈ Your DreamSeed: ' + seed + '</p>' : '') +
        '<div class="ms-kiosks">' +
        '<button class="ms-kiosk" type="button" data-go="cloud"><span class="ms-ico">🎵</span><b>Jukebox</b><span>Your audio &amp; media</span></button>' +
        '<button class="ms-kiosk" type="button" data-go="files"><span class="ms-ico">📚</span><b>Bookshelf</b><span>Docs &amp; PDFs</span></button>' +
        '<button class="ms-kiosk" type="button" data-go="rooms"><span class="ms-ico">🌀</span><b>Portals</b><span>Step into a scape</span></button>' +
        '</div></div></div>';
      host.insertBefore(wrap, host.firstChild);

      wrap.querySelectorAll('.ms-kiosk').forEach(function (k) {
        k.addEventListener('click', function () {
          var t = k.getAttribute('data-go');
          if (t === 'rooms') go(null, 'rooms'); else go(null, t);
        });
      });

      // the Tron sphere — a slow wireframe globe
      var canvas = wrap.querySelector('#ms-orb');
      var ctx = canvas.getContext && canvas.getContext('2d');
      if (!ctx) return;
      var W = canvas.width, H = canvas.height, cx = W / 2, cy = H / 2, R = 110;
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      function draw(t) {
        ctx.clearRect(0, 0, W, H);
        var rot = t * 0.0004;
        var glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
        glow.addColorStop(0, 'rgba(87,226,206,.16)'); glow.addColorStop(1, 'rgba(87,226,206,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(87,226,206,.85)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
        // longitudes
        for (var i = 0; i < 6; i++) {
          var ph = rot + i * Math.PI / 6;
          var rx = Math.abs(Math.cos(ph)) * R;
          ctx.globalAlpha = .35 + .4 * Math.abs(Math.cos(ph));
          ctx.beginPath(); ctx.ellipse(cx, cy, rx, R, 0, 0, Math.PI * 2); ctx.stroke();
        }
        // latitudes
        for (var j = 1; j < 4; j++) {
          var yy = (j / 4) * R, rr = Math.sqrt(Math.max(0, R * R - yy * yy));
          ctx.globalAlpha = .3;
          ctx.beginPath(); ctx.ellipse(cx, cy - yy, rr, rr * .32, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.ellipse(cx, cy + yy, rr, rr * .32, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        var cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 16);
        cg.addColorStop(0, '#F5BE4F'); cg.addColorStop(1, 'rgba(245,190,79,0)');
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, 16, 0, 7); ctx.fill();
      }

      var raf = null;
      function loop(t) { draw(t); raf = requestAnimationFrame(loop); }
      function start() { if (reduce) { draw(1000); return; } if (raf == null) raf = requestAnimationFrame(loop); }
      function stop() { if (raf != null) { cancelAnimationFrame(raf); raf = null; } }
      // only spin while overview tab is visible
      function vis() { return host.classList.contains('active') && document.getElementById('dashboard-view').classList.contains('active'); }
      function sync() { (vis() ? start : stop)(); }
      new MutationObserver(sync).observe(host, { attributes: true, attributeFilter: ['class'] });
      sync();
    } catch (e) { if (window.console) console.warn('[myscape] skipped:', e); }
  }

  function watch() {
    var view = document.getElementById('dashboard-view');
    if (!view) return;
    function check() { if (view.classList.contains('active')) setTimeout(mount, 300); }
    new MutationObserver(check).observe(view, { attributes: true, attributeFilter: ['class'] });
    check();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
  else watch();
})();
