/* field-fui.js — the Dreamfield's sci-fi FUI skin (master: fun, super-sci-fi, alien fonts, glowy,
 * glassy, interactive). Self-contained: injects one theme stylesheet that re-skins the existing HUD
 * (panels, buttons, roster, console, beacons) into holographic glass, lays a scanline + hex-vignette
 * overlay, frames panels with corner brackets, and adds JS flourishes — a decode-scramble reveal on
 * titles/headers (the "alien font" feel, no external font needed) + a holo-ping ripple on clicks.
 * No engine assumptions, no core edits, fully guarded, idempotent.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = { _headless: true };
    return;
  }

  function boot() {
    if (document.getElementById('field-fui-css')) return;
    var css = document.createElement('style'); css.id = 'field-fui-css';
    css.textContent =
      ':root{--fui:#67e8ff;--fui-dim:#2b8ba8;--fui-warn:#ffd77e;--fui-glass:rgba(6,16,26,.55);--fui-line:rgba(103,232,255,.35)}\n'
      // ── glassy holographic panels (re-skin every known field surface) ──
      + '#hud,#sky,#stats,#fcon,#field-roster,#views button,#fcon-gear,#cs-toggle,#fd-const,#fld-const,#fld-mic,#fld-fly,#fld-xr button,#gal,#gal-btn,#field-beacons > div{\n'
      + '  font-family:"DM Mono",ui-monospace,"Roboto Mono",monospace!important;letter-spacing:.06em;\n'
      + '  -webkit-backdrop-filter:blur(9px) saturate(1.25);backdrop-filter:blur(9px) saturate(1.25);}\n'
      + '#hud,#sky,#stats,#fcon,#field-roster,#gal{background:var(--fui-glass)!important;border:1px solid var(--fui-line)!important;border-radius:12px!important;box-shadow:0 0 0 1px rgba(103,232,255,.06),0 8px 30px rgba(0,0,0,.55),inset 0 0 22px rgba(103,232,255,.05)!important;position:fixed;}\n'
      // corner brackets on the framed panels
      + '#hud,#sky,#fcon,#field-roster{overflow:visible}\n'
      + '#hud::before,#hud::after,#sky::before,#sky::after,#fcon::before,#fcon::after{content:"";position:absolute;width:12px;height:12px;border:2px solid var(--fui);opacity:.75;pointer-events:none}\n'
      + '#hud::before,#sky::before,#fcon::before{top:-2px;left:-2px;border-right:0;border-bottom:0}\n'
      + '#hud::after,#sky::after,#fcon::after{bottom:-2px;right:-2px;border-left:0;border-top:0}\n'
      // headings + strong text → holo cyan glow, wide alien tracking
      + '#hud b,#fcon .hd b,#field-roster div:first-child{color:var(--fui)!important;text-shadow:0 0 8px rgba(103,232,255,.7),0 0 22px rgba(103,232,255,.35)!important;letter-spacing:.16em!important;text-transform:uppercase}\n'
      // buttons → glass chips with an animated sheen; hover lifts + glows
      + '#views button,#fcon-gear,#cs-toggle,#fd-const,#fld-const,#fld-mic,#fld-fly,#gal-btn{\n'
      + '  background:linear-gradient(180deg,rgba(103,232,255,.10),rgba(6,16,26,.5))!important;border:1px solid var(--fui-line)!important;color:#cfefff!important;\n'
      + '  text-transform:uppercase;letter-spacing:.1em;transition:transform .12s,box-shadow .18s,border-color .18s,background .18s}\n'
      + '#views button:hover,#fcon-gear:hover,#cs-toggle:hover,#fd-const:hover,#fld-const:hover,#fld-mic:hover,#fld-fly:hover,#gal-btn:hover{\n'
      + '  transform:translateY(-1px);border-color:var(--fui)!important;box-shadow:0 0 14px rgba(103,232,255,.4),inset 0 0 12px rgba(103,232,255,.12)!important;color:#eafcff!important}\n'
      + '#views button.on{border-color:var(--fui-warn)!important;box-shadow:0 0 16px rgba(255,215,126,.45)!important}\n'
      // console sliders → holo
      + '#fcon input[type=range]{accent-color:var(--fui)!important}#fcon .sw.on{background:var(--fui-dim)!important}\n'
      // ── full-screen hologram overlay: scanlines + hex vignette + edge glow (behind the panels) ──
      + '#fui-overlay{position:fixed;inset:0;z-index:3;pointer-events:none;mix-blend-mode:screen}\n'
      + '#fui-overlay .scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(103,232,255,.035) 0px,rgba(103,232,255,.035) 1px,transparent 2px,transparent 4px)}\n'
      + '#fui-overlay .sweep{position:absolute;left:0;right:0;height:120px;background:linear-gradient(180deg,transparent,rgba(103,232,255,.06),transparent);animation:fui-sweep 7s linear infinite}\n'
      + '#fui-overlay .vig{position:absolute;inset:0;box-shadow:inset 0 0 220px rgba(0,10,20,.65),inset 0 0 60px rgba(103,232,255,.05)}\n'
      + '@keyframes fui-sweep{0%{top:-120px}100%{top:100%}}\n'
      // boot reveal
      + '#hud,#sky,#stats,#views,#fcon-gear{animation:fui-in .8s cubic-bezier(.2,.8,.2,1) both}\n'
      + '@keyframes fui-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}\n'
      // holo-ping ripple
      + '.fui-ping{position:fixed;border:2px solid var(--fui);border-radius:50%;pointer-events:none;z-index:60;animation:fui-ping .5s ease-out forwards}\n'
      + '@keyframes fui-ping{from{width:6px;height:6px;opacity:.9;transform:translate(-50%,-50%)}to{width:46px;height:46px;opacity:0;transform:translate(-50%,-50%)}}';
    document.head.appendChild(css);

    // overlay
    if (!document.getElementById('fui-overlay')) {
      var ov = document.createElement('div'); ov.id = 'fui-overlay';
      ov.innerHTML = '<div class="scan"></div><div class="sweep"></div><div class="vig"></div>';
      document.body.appendChild(ov);
    }

    // ── the "alien font" feel: decode-scramble reveal (flicker alien glyphs, then settle) ──
    var GLYPHS = '⌁⍟⏣⬡◈⟁⌖⎔⏚⟟⍉⌇░▚◹∿⟊⩤'; // techy/alien-looking unicode
    function decode(el, dur) {
      if (!el || el.__fuiDone) return; el.__fuiDone = true;
      var final = el.textContent, n = final.length, start = (root.performance && performance.now) ? performance.now() : Date.now();
      dur = dur || 900;
      (function step() {
        var t = (((root.performance && performance.now) ? performance.now() : Date.now()) - start) / dur;
        if (t >= 1) { el.textContent = final; return; }
        var reveal = Math.floor(t * n), out = '';
        for (var i = 0; i < n; i++) out += i < reveal ? final[i] : (final[i] === ' ' ? ' ' : GLYPHS[(i * 7 + ((t * 60) | 0)) % GLYPHS.length]);
        el.textContent = out; requestAnimationFrame(step);
      })();
    }
    // decode titles + section headers shortly after load (once)
    setTimeout(function () {
      ['#hud b', '#fcon .hd b'].forEach(function (sel) { var e = document.querySelector(sel); if (e) decode(e, 1000); });
      // re-decode roster/console section headers as they appear
      document.querySelectorAll('#fcon h4').forEach(function (e) { decode(e, 700); });
    }, 500);

    // ── holo-ping ripple on any button/panel click ──
    document.addEventListener('pointerdown', function (e) {
      var el = document.createElement('div'); el.className = 'fui-ping';
      el.style.left = e.clientX + 'px'; el.style.top = e.clientY + 'px';
      document.body.appendChild(el); setTimeout(function () { try { el.remove(); } catch (x) {} }, 520);
    }, true);

    // ── IDLE-FADE / cinematic mode (Kimi 🌙's counsel, 2026-07-22 joint fix): "it's a DREAMFIELD —
    // immersion matters." When you just watch, the chrome melts away (~9s idle); any input wakes it.
    // Opacity-only (hit targets stay live), smooth both ways.
    if (!document.getElementById('fui-idle-css')) {
      var ic = document.createElement('style'); ic.id = 'fui-idle-css';
      var CHROME = '#hud,#sky,#stats,#views,#attrib,#fd-kp,#fd-skycredit,#fd-const,#gal-btn,#gal,#xela-hud,.scape-ui,.aic-wrap';
      ic.textContent = CHROME + '{transition:opacity .6s}'
        + CHROME.split(',').map(function (s) { return 'body.fui-idle ' + s; }).join(',') + '{opacity:.05 !important;transition:opacity 2.2s}';
      document.head.appendChild(ic);
      var idleT = null;
      var wake = function () {
        document.body.classList.remove('fui-idle');
        clearTimeout(idleT); idleT = setTimeout(function () { document.body.classList.add('fui-idle'); }, 9000);
      };
      ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, wake, { passive: true }); });
      wake();
    }

    root.__fieldFUI = { decode: decode, reskin: boot };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 300); });
  else setTimeout(boot, 300);
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/field-fui.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && module.exports._headless === true, 'headless: no window work, no throw');
  console.log('field-fui self-test: 1/1 OK');
}
