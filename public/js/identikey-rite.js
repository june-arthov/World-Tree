/* identikey-rite.js — Gate 01 of the Awakening Sequence.
 * Layers the "Identikey Initiation" ceremony OVER the existing login form.
 * It does NOT touch auth: same #login-email / #login-password / #login-form ids,
 * handleLogin() runs untouched. This only grows a living DreamSeed glyph from the
 * name you type, deriving a deterministic 16-dimensional identity seed.
 * Scoped entirely inside #login-view, so it never leaks onto landing/dashboard.
 */
(function () {
  'use strict';
  function boot() {
    try {
      var view = document.getElementById('login-view');
      var form = document.getElementById('login-form');
      var emailEl = document.getElementById('login-email');
      if (!view || !form || !emailEl) return;            // login markup absent → bail
      if (document.getElementById('ik-rite')) return;    // already mounted

      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // ---- scoped styles (ik- prefix, no global collisions) ----
      var style = document.createElement('style');
      style.textContent = [
        '#ik-rite{display:flex;flex-direction:column;align-items:center;gap:8px;margin:4px 0 18px}',
        '#ik-seed{width:120px;height:120px;display:block}',
        '#ik-readout{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:.66rem;',
        'letter-spacing:.22em;text-transform:uppercase;color:var(--accent,#57E2CE);opacity:.85;text-align:center}',
        '#ik-readout b{color:#F5BE4F;font-weight:600;letter-spacing:.12em}'
      ].join('');
      document.head.appendChild(style);

      // ---- mount the glyph between header and form ----
      var rite = document.createElement('div');
      rite.id = 'ik-rite';
      rite.innerHTML =
        '<canvas id="ik-seed" width="240" height="240" aria-label="Your forming identity seed"></canvas>' +
        '<div id="ik-readout">Identity seed &middot; <b>forming&hellip;</b></div>';
      form.parentNode.insertBefore(rite, form);

      var canvas = document.getElementById('ik-seed');
      var readout = document.getElementById('ik-readout');
      var ctx = canvas.getContext && canvas.getContext('2d');
      if (!ctx) return;
      var W = canvas.width, H = canvas.height, cx = W / 2, cy = H / 2;

      // ---- deterministic 16-dim seed from the typed name ----
      var seed = { hue: 175, vec: new Array(16).fill(0.4), glyph: null };
      function deriveSeed(str) {
        str = (str || '').trim().toLowerCase();
        if (!str) { seed.hue = 175; seed.vec = new Array(16).fill(0.4); seed.glyph = null; return; }
        // 16 independent FNV-1a streams → the 16-dimensional identity embedding
        var v = [];
        for (var d = 0; d < 16; d++) {
          var h = (0x811c9dc5 ^ (d * 0x01000193)) >>> 0;
          for (var i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
          }
          v.push((h % 1000) / 1000);
        }
        seed.vec = v;
        seed.hue = Math.floor(v[0] * 360);
        seed.glyph = (v[1] * 4 + v[2]).toString(36).replace('.', '').slice(0, 4).toUpperCase() +
                     '-' + (v[8] * 4 + v[9]).toString(36).replace('.', '').slice(0, 4).toUpperCase();
      }

      function updateReadout() {
        readout.innerHTML = seed.glyph
          ? 'Identity seed &middot; <b>' + seed.glyph + '</b>'
          : 'Identity seed &middot; <b>forming&hellip;</b>';
      }
      emailEl.addEventListener('input', function () { deriveSeed(emailEl.value); updateReadout(); });

      // ---- the crystal (tetrahedron = the diamond Dream-Field cell) ----
      var s = 58;
      var V = [[s, s, s], [s, -s, -s], [-s, s, -s], [-s, -s, s]];
      var E = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
      function rotY(p, a) { var c = Math.cos(a), n = Math.sin(a); return [p[0] * c + p[2] * n, p[1], -p[0] * n + p[2] * c]; }
      function rotX(p, a) { var c = Math.cos(a), n = Math.sin(a); return [p[0], p[1] * c - p[2] * n, p[1] * n + p[2] * c]; }

      var ignite = 0; // 1 → 0 decay on submit
      function draw(t) {
        ctx.clearRect(0, 0, W, H);
        var spin = ignite > 0.01 ? 0.0016 : 0.0005;
        var ay = t * spin, ax = 0.4 + Math.sin(t * 0.0004) * 0.18;
        var hueA = 'hsl(' + seed.hue + ',70%,62%)';
        var coreA = 'hsla(' + seed.hue + ',85%,60%,';
        var pulse = 0.5 + 0.5 * Math.sin(t * 0.0018) + ignite;

        var core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 80);
        core.addColorStop(0, coreA + Math.min(0.85, 0.45 * pulse) + ')');
        core.addColorStop(0.45, coreA + '0.10)');
        core.addColorStop(1, coreA + '0)');
        ctx.fillStyle = core; ctx.fillRect(0, 0, W, H);

        var pts = V.map(function (p) {
          var q = rotX(rotY(p, ay), ax);
          var sc = 200 / (200 + q[2]);
          return { x: cx + q[0] * sc, y: cy + q[1] * sc, z: q[2] };
        });
        ctx.lineWidth = 1.4;
        E.forEach(function (e) {
          var a = pts[e[0]], b = pts[e[1]];
          ctx.strokeStyle = hueA;
          ctx.globalAlpha = 0.85;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        });
        ctx.globalAlpha = 1;
        pts.forEach(function (p) {
          var r = 3 + (p.z + s) / (s * 2) * 2.4;
          var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
          g.addColorStop(0, '#F5BE4F'); g.addColorStop(1, 'rgba(245,190,79,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2); ctx.fill();
        });
        if (ignite > 0.01) ignite *= 0.94;
      }

      // ---- run only while the login view is active (no main-loop spam) ----
      var raf = null;
      function loop(t) { draw(t); raf = requestAnimationFrame(loop); }
      function start() {
        if (reduce) { draw(2000); return; }
        if (raf == null) raf = requestAnimationFrame(loop);
      }
      function stop() { if (raf != null) { cancelAnimationFrame(raf); raf = null; } }
      function sync() { (view.classList.contains('active') ? start : stop)(); }

      new MutationObserver(sync).observe(view, { attributes: true, attributeFilter: ['class'] });
      sync();

      // ignite on submit — do NOT preventDefault; handleLogin still fires
      form.addEventListener('submit', function () { ignite = 1; });
    } catch (e) {
      // ceremony is decorative — never let it break the login path
      if (window.console) console.warn('[identikey-rite] skipped:', e);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
