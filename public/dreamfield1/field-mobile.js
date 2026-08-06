/* ══════════════════════════════════════════════════════════════
   field-mobile.js — 📱 THE PHONE MODEL.
   Master works from a phone, so the dreamfield has to work on one.

   WHAT WAS WRONG (measured on a 390x844 iPhone viewport, DPR 3):
   • hudl-kit.css:68 switches every panel to `position:relative` under
     `body.hudl-mobile`, which drops 26 panels into DOCUMENT FLOW. The page
     became 2,839 px tall against a 953 px viewport: a long scroll of stacked
     panels with the 3D canvas pushed down past the fold. On a phone the world
     should be the page, not an item in a list.
   • those panels were also idle-faded to 0.05 opacity, so the top third was a
     block of unreadable ghost text over the sky.
   • ALL 46 tap targets measured under 44 px — Apple's HIG minimum, and the
     reason the buttons were hard to hit.
   • portrait aspect crops the globe: a 50° VERTICAL fov on a 0.46 aspect gives
     about 24° horizontally, so the planet ran off both edges.

   WHAT THIS DOES: keeps every panel FIXED (the canvas stays full-bleed), shows
   only what a thumb can actually use, turns the ⬢ cockpit into a bottom sheet
   that starts shut, grows the tap targets, and widens the camera for portrait.
   Nothing is deleted — the hidden panels are one tap away on the ⊞ / HUDL
   reveal, exactly as on desktop.

   Exposes window.__fieldMobile. Node self-test: `node public/dreamfield1/field-mobile.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // A phone is a NARROW viewport, or a coarse pointer in portrait. Width alone would catch a small
  // desktop window (where the desktop layout is still the better one at >=560px).
  function isPhone(w, h, coarse) {
    if (!(w > 0) || !(h > 0)) return false;
    if (w <= 560) return true;
    return !!coarse && h > w && w <= 820;
  }
  // Vertical fov that keeps a given horizontal fov once the aspect goes narrow.
  function fovForAspect(baseFovDeg, aspect, minAspect) {
    var a = aspect > 0 ? aspect : 1, m = minAspect || 1.0;
    if (a >= m) return baseFovDeg;
    var half = Math.tan(baseFovDeg * Math.PI / 360) * (m / a);
    return Math.min(96, 2 * Math.atan(half) * 180 / Math.PI);
  }

  if (typeof window === 'undefined') {                        // ── node self-test ──
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    A(isPhone(390, 844, true), 'a 390x844 phone is a phone');
    A(isPhone(414, 896, false), 'a narrow viewport counts even without a coarse pointer');
    A(isPhone(768, 1024, true) === true, 'a portrait tablet with a coarse pointer counts');
    A(isPhone(768, 1024, false) === false, 'a portrait DESKTOP window at 768 keeps the desktop layout');
    A(isPhone(1440, 900, false) === false, 'a desktop is not a phone');
    A(isPhone(1024, 768, true) === false, 'a LANDSCAPE tablet is not treated as a phone');
    A(isPhone(0, 0, true) === false, 'a degenerate viewport is not a phone');
    A(fovForAspect(50, 1.6, 1.0) === 50, 'a wide window keeps the base fov');
    A(fovForAspect(50, 1.0, 1.0) === 50, 'at the threshold the fov is unchanged');
    A(fovForAspect(50, 0.46, 1.0) > 70, 'a portrait phone needs a much wider fov');
    A(fovForAspect(50, 0.01, 1.0) <= 96, 'the fov is capped, never absurd');
    A(fovForAspect(50, 0.75, 1.0) > fovForAspect(50, 0.9, 1.0), 'narrower aspect → wider fov');
    console.log(ok ? '🟢 field-mobile core PASS' : '🔴 field-mobile core FAIL');
    if (typeof module !== 'undefined') module.exports = { isPhone: isPhone, fovForAspect: fovForAspect };
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  // What a thumb actually needs in reach. Everything else stays available via ⊞ / the HUDL reveal.
  // The thumb set, and NOTHING else. Measured on the phone: leaving every non-.hudl-panel control in
  // place left the guide pill under the ⊞ button, the 316x215 agent dock across the cockpit sheet, the
  // timewarp strip wrapped into a 104x105 lump at the right edge, and four mid-screen readouts over the
  // planet. A phone has room for one rail, one strip, one pad and one sheet.
  var KEEP = ['cockpit', 'orrery', 'ff-pad', 'fld-mic', 'hudl-reveal', 'hudl-field', 'hudl-master',
    'hudl-toast', 'stats', 'attrib'];
  var KEEP_CLASS = ['aic-wrap'];
  var stood = [];      // what we stood down, so leaving phone mode restores it exactly
  var framed = false, sheetObs = null;
  var BASE_FOV = 50, applied = false, obs = null;

  var CSS = [
    /* Panels stay FIXED on a phone. hudl-kit's mobile rule reflows them into document flow, which is
       what turned the page into a 2,839px scroll with the canvas below the fold. */
    'body.df-phone .hudl-p, body.df-phone .hudl-panel{position:fixed!important;margin:0!important;max-width:none!important}',
    /* Only the thumb set is shown. Nothing is destroyed — ⊞ and the HUDL reveal still reach the rest. */
    'body.df-phone .hudl-panel{display:none!important}',
    KEEP.map(function (id) { return 'body.df-phone #' + id; }).join(',') + '{display:block!important}',
    'body.df-phone .aic-wrap{display:flex!important;left:6px!important;bottom:6px!important;transform:scale(.86);transform-origin:left bottom}',
    /* the ⬢ cockpit becomes a bottom sheet: full width, capped height, its own scroll */
    'body.df-phone #cockpit{left:6px!important;right:6px!important;width:auto!important;',
    /* 30px, not 6px: the #attrib line below carries the REQUIRED Solar System Scope CC BY 4.0 credit,
       and the sheet was covering it (measured overlap #attrib x #cockpit). A licence condition outranks
       6px of screen. Everything above the sheet is raised to match. */
    '  bottom:calc(30px + env(safe-area-inset-bottom,0px))!important;top:auto!important;transform:none!important;',
    '  max-height:46vh;overflow:auto;-webkit-overflow-scrolling:touch;z-index:60}',
    'body.df-phone #cockpit .ck-body{grid-template-columns:1fr!important;gap:6px}',
    'body.df-phone #cockpit .ck-bar{position:sticky;top:0;padding:10px}',
    /* TAP TARGETS: 44px is the HIG minimum. Measured before this: all 46 targets were under it. */
    'body.df-phone #cockpit button,body.df-phone .vact{min-height:44px;min-width:44px;padding:10px 12px;font-size:12px}',
    'body.df-phone #cockpit input[type=range]{height:38px}',
    'body.df-phone .hudl-minbtn,body.df-phone .hudl-wishbtn{min-width:44px!important;min-height:44px!important;',
    '  width:44px!important;height:44px!important;font-size:15px!important}',
    'body.df-phone #hudl-field,body.df-phone #hudl-master{width:46px!important;height:46px!important}',
    /* the flight pad and the top rails, thumb-sized and out of the notch */
    /* TOP RAIL: guide on the left, the two HUDL buttons hard right, nothing between them. */
    'body.df-phone #hudl-reveal{top:calc(8px + env(safe-area-inset-top,0px))!important;left:6px!important;right:auto!important;transform:none!important;max-width:calc(100vw - 120px);overflow:hidden}',
    'body.df-phone #hudl-field{top:calc(8px + env(safe-area-inset-top,0px))!important;right:60px!important;left:auto!important}',
    'body.df-phone #hudl-master{top:calc(8px + env(safe-area-inset-top,0px))!important;right:6px!important;left:auto!important}',
    'body.df-phone #fld-mic{top:calc(62px + env(safe-area-inset-top,0px))!important;left:6px!important;right:auto!important;bottom:auto!important}',
    /* the toast line rides under the rail, one line tall, never over the sheet */
    'body.df-phone #stats{top:calc(104px + env(safe-area-inset-top,0px))!important;bottom:auto!important;left:6px!important;right:6px!important;width:auto!important;max-height:38px;overflow:hidden;font-size:11px}',
    /* 🌗 TIMEWARP: a full-width strip directly above the sheet, allowed to wrap its chips */
    'body.df-phone #orrery{left:6px!important;right:6px!important;width:auto!important;top:auto!important;',
    '  bottom:calc(76px + env(safe-area-inset-bottom,0px))!important;transform:none!important;',
    '  display:flex!important;flex-wrap:wrap;gap:4px;justify-content:center;font-size:10px;padding:6px}',
    'body.df-phone #orrery button,body.df-phone #orrery .vact{min-height:36px;min-width:36px}',
    /* the flight pad sits above the strip, right-hand side, thumb-reachable */
    'body.df-phone #ff-pad{right:6px!important;left:auto!important;top:auto!important;',
    '  bottom:calc(140px + env(safe-area-inset-bottom,0px))!important;transform:scale(1.05);transform-origin:right bottom}',
    /* the agent dock: scaled and pinned above the strip on the left, clear of the pad */
    'body.df-phone .aic-wrap{left:6px!important;right:auto!important;top:auto!important;',
    '  bottom:calc(140px + env(safe-area-inset-bottom,0px))!important;transform:scale(.72);transform-origin:left bottom;max-width:64vw}',
    'body.df-phone #attrib{font-size:7.5px!important;bottom:0!important;opacity:.5}',
    /* the sky must never be a scrollable document on a phone */
    'body.df-phone{overflow:hidden!important;height:100%!important;overscroll-behavior:none}',
    'body.df-phone canvas{position:fixed!important;inset:0!important}',
    /* IDLE FADE: field-fui melts the chrome to 5% opacity after ~9 s of stillness. On a desktop you nudge
       a mouse to bring it back; on a phone there is no hover, so the controls simply vanish and you are
       left tapping a black screen. Two classes on the body outrank field-fui's single-class rule, so the
       thumb set keeps a readable floor while the sky still gets its cinematic dim. */
    'body.df-phone.fui-idle #cockpit,body.df-phone.fui-idle #orrery,body.df-phone.fui-idle #ff-pad,',
    'body.df-phone.fui-idle #hudl-reveal,body.df-phone.fui-idle #hudl-field,body.df-phone.fui-idle #hudl-master,',
    'body.df-phone.fui-idle #fld-mic,body.df-phone.fui-idle .aic-wrap,body.df-phone.fui-idle #stats',
    '{opacity:.62!important}',
    /* When the sheet is open it covers the bottom half anyway, so the strip, pad and dock step aside
       instead of being overlapped (measured: 3 overlapping pairs with the sheet open). */
    'body.df-phone.df-sheet-open #orrery,body.df-phone.df-sheet-open #ff-pad,',
    'body.df-phone.df-sheet-open .aic-wrap{display:none!important}'
  ].join('\n');

  function ensureCss() {
    if (document.getElementById('df-phone-css')) return;
    var st = document.createElement('style'); st.id = 'df-phone-css';
    st.textContent = CSS; document.head.appendChild(st);
  }

  // Stand down every body-level fixed/absolute control that is not in the thumb set, remembering its
  // previous inline display so desktop mode can be restored byte-for-byte.
  function standDownExtras(on) {
    if (!on) {
      stood.forEach(function (rec) { rec.el.style.display = rec.prev; });
      stood = [];
      return 0;
    }
    var kept = 0;
    document.querySelectorAll('body > *').forEach(function (e) {
      if (!(e instanceof HTMLElement)) return;
      if (e.id && KEEP.indexOf(e.id) >= 0) { kept++; return; }
      if (KEEP_CLASS.some(function (c) { return e.classList.contains(c); })) { kept++; return; }
      var cs = getComputedStyle(e);
      if (cs.position !== 'fixed' && cs.position !== 'absolute') return;
      if (cs.display === 'none') return;
      var r = e.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return;
      if (r.width > window.innerWidth * 0.95 && r.height > window.innerHeight * 0.95) return;  // the canvas host
      if (e.tagName === 'CANVAS') return;
      stood.push({ el: e, prev: e.style.display });
      e.style.display = 'none';
    });
    return kept;
  }

  function phoneNow() {
    var coarse = false;
    try { coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches; } catch (e) {}
    return isPhone(window.innerWidth, window.innerHeight, coarse);
  }

  // hudl-kit re-adds its own mobile class on resize; strip it whenever it comes back, or the panels
  // drop into document flow again and the canvas is pushed down the page.
  function stripHudlMobile() {
    if (document.body.classList.contains('hudl-mobile')) document.body.classList.remove('hudl-mobile');
  }

  // Portrait crops the globe: a 50° VERTICAL fov at aspect 0.46 is only ~24° horizontally. Fixing that
  // with fov alone needed ~90°, which is a fish-eye — the planet bulged and slid off-centre. So the fov
  // widens only modestly and the CAMERA PULLS BACK for the rest, which is what a camera operator would
  // do. Distance goes through __fieldCam because field-onion-layer owns the camera (a direct write is
  // lerped away — learned the hard way while fixing the black Earth).
  function widenCamera() {
    var cam = root.__dfCam; if (!cam || !cam.isPerspectiveCamera) return null;
    var aspect = window.innerWidth / window.innerHeight;
    var want = Math.min(66, fovForAspect(BASE_FOV, aspect, 0.85));
    if (Math.abs(cam.fov - want) > 0.25) { cam.fov = want; cam.updateProjectionMatrix(); }
    if (!widenCamera._pulled) {
      try {
        var c = root.__fieldCam;
        if (c) {
          var st = c.state();
          // how much wider the frame must be than the fov alone provides
          var need = Math.tan(fovForAspect(BASE_FOV, aspect, 0.85) * Math.PI / 360) / Math.tan(want * Math.PI / 360);
          if (st.mode === 0) c.setMode(1);
          c.look(null, null, Math.min(900, st.dist * Math.max(1, need)));
          widenCamera._pulled = true;
        }
      } catch (e) {}
    }
    return want;
  }

  function apply(on) {
    ensureCss();
    document.body.classList.toggle('df-phone', !!on);
    if (on) {
      stripHudlMobile();
      standDownExtras(true);
      // The dash is a sheet here: start it SHUT so the world is visible on arrival — but say so through
      // __fieldCockpit.open(false), not by adding the class. Setting the class directly left the module's
      // own `open` flag true, so the first tap toggled it to false and the sheet never opened. Measured:
      // tapping the bar did nothing at all on the phone.
      var ck = document.getElementById('cockpit');
      if (ck && !ck.dataset.userOpened) {
        if (root.__fieldCockpit && root.__fieldCockpit.open) root.__fieldCockpit.open(false);
        else ck.classList.add('ck-shut');
      }
      widenCamera();
      // Frame the planet for portrait, once. Pulling back is not enough on its own — measured on the
      // phone, Earth's centre sat off-screen to the left. frameDaySide() asks the camera's OWNER
      // (field-onion-layer, via __fieldCam) for ORBIT mode down the subsolar axis, which centres the
      // globe AND shows the lit face. Delayed because suntrack boots after us.
      // RETRY until it takes. A single delayed shot fired before suntrack/__fieldCam existed and was
      // silently lost — measured: Earth's centre still projected to x = -0.85 in NDC, most of the way off
      // the left edge. Poll until the camera owner actually reports ORBIT mode.
      if (!framed) {
        framed = true;
        var tries = 0;
        (function frame() {
          if (tries++ > 40) return;                                // ~20 s, then give up quietly
          var done = false;
          try {
            var aspect = window.innerWidth / window.innerHeight;
            var dist = (aspect < 0.8 ? 4.6 : 3.4) * 100;           // portrait needs more room
            if (root.__fieldSuntrack && root.__fieldSuntrack.frameDaySide) done = !!root.__fieldSuntrack.frameDaySide(dist);
            else if (root.__fieldCam) { root.__fieldCam.setMode(1); root.__fieldCam.look(null, null, dist); done = true; }
            if (done && root.__fieldCam && root.__fieldCam.state().mode !== 1) done = false;
            // AIM THE OTHER PATH TOO. Two systems can steer this camera: field-onion-layer in ORBIT, and
            // index.html:329-331 lerping toward __dfTarget whenever __onionCamOverride is false. Setting
            // the orbit alone left Earth projecting to x = -0.85 in NDC because the page was still looking
            // at Bali. Pointing the page's own target at the planet's centre centres it under EITHER
            // owner, which is safer than trying to win the ownership argument.
            var tg = root.__dfTarget;
            if (tg && tg.look && tg.pos) {
              tg.look.set(0, 0, 0);
              var dp = (root.__fieldSuntrack && root.__fieldSuntrack.daySidePosition)
                ? root.__fieldSuntrack.daySidePosition(dist) : null;
              if (dp) tg.pos.set(dp.x, dp.y, dp.z);
              done = done && true;
            }
          } catch (e) { done = false; }
          if (!done) setTimeout(frame, 500);
        })();
      }
      // Track the sheet's own state so the CSS above can clear the way for it.
      if (!sheetObs) {
        var ckEl = document.getElementById('cockpit');
        if (ckEl) {
          var sync = function () { document.body.classList.toggle('df-sheet-open', !ckEl.classList.contains('ck-shut')); };
          sheetObs = new MutationObserver(sync);
          sheetObs.observe(ckEl, { attributes: true, attributeFilter: ['class'] });
          sync();
        }
      }
      if (!obs) {
        // attributes: hudl-kit re-adds its mobile class on resize. childList: modules mount overlays
        // LATER than our pass — a 176x152 flash panel landed over the planet after boot (measured).
        obs = new MutationObserver(function (recs) {
          stripHudlMobile();
          for (var i = 0; i < recs.length; i++) {
            if (recs[i].type === 'childList' && recs[i].addedNodes.length) { standDownExtras(true); break; }
          }
        });
        obs.observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true });
      }
    } else {
      var cam = root.__dfCam;
      if (cam && cam.isPerspectiveCamera && Math.abs(cam.fov - BASE_FOV) > 0.25) {
        cam.fov = BASE_FOV; cam.updateProjectionMatrix();
      }
      standDownExtras(false);
      if (obs) { obs.disconnect(); obs = null; }
      if (sheetObs) { sheetObs.disconnect(); sheetObs = null; }
      document.body.classList.remove('df-sheet-open');
    }
    applied = !!on;
    // let the desktop packer re-run for the non-phone case; on a phone the CSS above owns the layout
    try { if (!on && root.tidyField) root.tidyField(); } catch (e) {}
    return applied;
  }

  function boot() {
    var was = null;
    function check() {
      var now = phoneNow();
      if (now !== was) { was = now; apply(now); console.log('[field-mobile] ' + (now ? 'PHONE layout on' : 'desktop layout') + ' — ' + window.innerWidth + 'x' + window.innerHeight); }
      else if (now) { widenCamera(); stripHudlMobile(); standDownExtras(true); }   // late modules too
    }
    check();
    var t = null;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(check, 250); });
    window.addEventListener('orientationchange', function () { setTimeout(check, 400); });

    root.__fieldMobile = {
      isPhone: phoneNow,
      active: function () { return applied; },
      force: function (v) { return apply(!!v); },          // for testing on a desktop
      keep: function () { return KEEP.slice(); },
      status: function () {
        var cam = root.__dfCam;
        return {
          active: applied, w: window.innerWidth, h: window.innerHeight,
          fov: cam && cam.fov ? +cam.fov.toFixed(1) : null,
          hudlMobileStripped: !document.body.classList.contains('hudl-mobile'),
          docScroll: document.documentElement.scrollHeight - window.innerHeight
        };
      }
    };
  }

  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
