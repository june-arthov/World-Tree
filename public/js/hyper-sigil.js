/* hyper-sigil.js — Gate 00 of the Awakening Sequence: The Threshold.
 * Mounts ONE living Hyper-sigil — a slow-turning, alpha-shimmering crystalline
 * pendant — as the focal portal at the top of the landing hero. Clicking it is
 * the door: it navigates to the Identikey Initiation (login). Additive only —
 * the existing hero copy/CTAs are untouched.
 * Scoped inside #landing-view, rAF gated on the view's .active class (no
 * main-loop spam), reduced-motion aware, wrapped so it can never break landing.
 */
(function () {
  'use strict';
  function boot() {
    try {
      var view = document.getElementById('landing-view');
      var hero = view && view.querySelector('.landing-hero');
      if (!hero) return;
      if (document.getElementById('hyper-sigil')) return;   // already mounted

      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      var style = document.createElement('style');
      style.textContent = [
        '#hyper-sigil{display:flex;flex-direction:column;align-items:center;gap:10px;margin:0 auto 6px;',
        'background:none;border:0;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent}',
        '#hyper-sigil canvas{width:200px;height:200px;display:block;transition:transform .5s ease, filter .5s ease;',
        'filter:drop-shadow(0 0 22px rgba(34,224,226,.35))}',
        '#hyper-sigil:hover canvas,#hyper-sigil:focus-visible canvas{transform:scale(1.05);',
        'filter:drop-shadow(0 0 34px rgba(245,190,79,.55))}',
        '#hyper-sigil:focus{outline:none}',
        '#hyper-sigil:focus-visible{outline:2px solid #F5BE4F;outline-offset:8px;border-radius:50%}',
        '#hs-label{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:.66rem;',
        'letter-spacing:.32em;text-transform:uppercase;color:#22e0e2;opacity:.85}',
        '#hyper-sigil:hover #hs-label,#hyper-sigil:focus-visible #hs-label{color:#F5BE4F}',
        '@media (max-width:640px){#hyper-sigil canvas{width:148px;height:148px}}'
      ].join('');
      document.head.appendChild(style);

      // accessible button — the door
      var sigil = document.createElement('button');
      sigil.id = 'hyper-sigil';
      sigil.type = 'button';
      sigil.setAttribute('aria-label', 'Step through the portal — enter the World-Tree');
      sigil.innerHTML =
        '<canvas id="hs-canvas" width="400" height="400" aria-hidden="true"></canvas>' +
        '<span id="hs-label">Step through</span>';
      hero.insertBefore(sigil, hero.firstChild);

      function enter() {
        try {
          if (window.router && typeof router.navigate === 'function') router.navigate('login');
          else window.location.hash = 'login';
        } catch (e) { window.location.hash = 'login'; }
      }
      sigil.addEventListener('click', enter);

      var canvas = document.getElementById('hs-canvas');
      var ctx = canvas.getContext && canvas.getContext('2d');
      if (!ctx) return;
      var W = canvas.width, H = canvas.height, cx = W / 2, cy = H / 2;

      // tetra core (the diamond Dream-Field cell) + two counter-rotating sigil rings
      var s = 64;
      var V = [[s, s, s], [s, -s, -s], [-s, s, -s], [-s, -s, s]];
      var E = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
      function rotY(p, a) { var c = Math.cos(a), n = Math.sin(a); return [p[0] * c + p[2] * n, p[1], -p[0] * n + p[2] * c]; }
      function rotX(p, a) { var c = Math.cos(a), n = Math.sin(a); return [p[0], p[1] * c - p[2] * n, p[1] * n + p[2] * c]; }

      function ring(t, r, n, dir, col, alpha) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * 0.00018 * dir);
        ctx.strokeStyle = col;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (var i = 0; i <= n; i++) {
          var a = (i / n) * Math.PI * 2;
          var x = Math.cos(a) * r, y = Math.sin(a) * r;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      function draw(t) {
        ctx.clearRect(0, 0, W, H);
        var pulse = 0.5 + 0.5 * Math.sin(t * 0.0014);

        // shimmer core
        var core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 150);
        core.addColorStop(0, 'rgba(245,190,79,' + (0.30 + 0.22 * pulse) + ')');
        core.addColorStop(0.4, 'rgba(34,224,226,0.10)');
        core.addColorStop(1, 'rgba(34,224,226,0)');
        ctx.fillStyle = core; ctx.fillRect(0, 0, W, H);

        // sigil rings — hex + 12-gon, counter-rotating (cyan, the site accent)
        ring(t, 150, 6, 1, 'rgba(34,224,226,0.55)', 0.7);
        ring(t, 120, 12, -1, 'rgba(34,224,226,0.32)', 0.6);

        // crystalline tetra core
        var ay = t * 0.0005, ax = 0.42 + Math.sin(t * 0.0004) * 0.18;
        var pts = V.map(function (p) {
          var q = rotX(rotY(p, ay), ax);
          var sc = 220 / (220 + q[2]);
          return { x: cx + q[0] * sc, y: cy + q[1] * sc, z: q[2] };
        });
        ctx.lineWidth = 1.6; ctx.globalAlpha = 0.9;
        ctx.strokeStyle = 'rgba(34,224,226,0.95)';
        E.forEach(function (e) {
          var a = pts[e[0]], b = pts[e[1]];
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        });
        ctx.globalAlpha = 1;
        pts.forEach(function (p) {
          var r = 4 + (p.z + s) / (s * 2) * 3;
          var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
          g.addColorStop(0, '#F5BE4F'); g.addColorStop(1, 'rgba(245,190,79,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2); ctx.fill();
        });
      }

      var raf = null;
      function loop(t) { draw(t); raf = requestAnimationFrame(loop); }
      function start() { if (reduce) { draw(2000); return; } if (raf == null) raf = requestAnimationFrame(loop); }
      function stop() { if (raf != null) { cancelAnimationFrame(raf); raf = null; } }
      function sync() { (view.classList.contains('active') ? start : stop)(); }

      new MutationObserver(sync).observe(view, { attributes: true, attributeFilter: ['class'] });
      sync();
    } catch (e) {
      if (window.console) console.warn('[hyper-sigil] skipped:', e);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
