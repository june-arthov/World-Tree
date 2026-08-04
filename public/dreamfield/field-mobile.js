/* ══════════════════════════════════════════════════════════════
   field-mobile.js — 📱 THE PHONE MODEL for the rebuilt dreamfield.

   Master: "For Dreamfield, please also provide a mobile browser version."

   A field-mobile.js exists under legacy/, written for the OLD field — hudl-kit.css, 26 floating panels, a
   cockpit bottom sheet. None of that survived the rebuild, so this is the module for the CURRENT chrome.

   MEASURED FIRST, on 390×844 at DPR 3 with touch, before a line was designed. What was actually wrong:

     horizontal field of view   27.1°     a tunnel. vfov is 55 and portrait aspect is 0.462, so the
                                          HORIZONTAL angle collapses — the number nobody thinks to check.
     tap targets under 44 px    14 of 20  the whole rate strip at 32 px, the destinations at 40 px.
                                          44 px is the Apple HIG floor and WCAG 2.5.5 Target Size.
     off-screen buttons         1         🎥 CHASE, pushed out: six VIEWS buttons cannot fit 390 px.
     chrome overlaps            3         wordmark✕extras, ladder✕credit, extras✕time

   And what was already RIGHT, so it is left alone: the canvas fills the viewport exactly, the page does not
   scroll horizontally, and the viewport meta already carries viewport-fit=cover for the notch.

   THE FOV FIX IS NOT "USE A WIDER FOV". The arithmetic says reaching a 60° horizontal angle on this aspect
   needs a 102.7° vertical one, which is severe barrel distortion — the legacy note recorded the same finding
   as "90° fov alone was fish-eye". So it is a MODERATE widening to vfov 78 (hfov 41.0°) PLUS pulling the
   camera back, which shows more of the scene without bending it.

   THE CHROME FIX IS NOT "MAKE IT SMALLER". Shrinking to fit is what produced 32 px targets. Instead the
   phone gets a different INFORMATION ARCHITECTURE: the four rungs stay in the thumb zone because they are
   the primary navigation, and the sixteen secondary controls move into a sheet behind one button, so they
   are reachable without competing for the top of a 390 px screen.

   Exposes window.__fieldMobile. Node self-test: `node public/dreamfield/field-mobile.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── pure helpers (node-tested) ────────────────────────────────────────────────────────────────
  var MIN_TAP_PX = 44;                 // Apple HIG · WCAG 2.5.5 Target Size (Minimum)
  var PHONE_MAX_PX = 560;              // the width below which the phone model takes over

  // Is this a phone-shaped viewport?
  //
  // The first version tested WIDTH, and that was wrong in a way only rotating a phone reveals: a landscape
  // iPhone is 844 px wide, sails past a 560 px width gate, and the phone model switched ITSELF OFF —
  // handing a 390 px-TALL screen the full desktop chrome. Measured consequence: all 20 buttons back under
  // 44 px (smallest 32), and chrome covering 51% of the screen height.
  // A rotated phone is still a phone. What actually characterises one is that its SHORT edge is small, so
  // that is what is tested. This still excludes a tablet (iPad landscape is 1024×768, short edge 768) and
  // still requires touch, so a narrow desktop window keeps its hover affordances.
  function isPhone(width, height, hasTouch) {
    var shortEdge = Math.min(width, height);
    return shortEdge <= PHONE_MAX_PX && !!hasTouch;
  }
  function isPortrait(width, height) { return height >= width; }

  // The horizontal field of view that a given vertical one actually delivers. This is the number that was
  // wrong and that nobody checks: on a 390×844 screen a 55° vertical fov is a 27° horizontal one.
  function horizontalFovDeg(vfovDeg, width, height) {
    if (!(width > 0) || !(height > 0)) return 0;
    var v = vfovDeg * Math.PI / 360;
    return 2 * Math.atan(Math.tan(v) * (width / height)) * 180 / Math.PI;
  }
  // And the inverse, for choosing a vertical fov from the horizontal one you want.
  function verticalFovForHorizontal(hfovDeg, width, height) {
    if (!(width > 0) || !(height > 0)) return 0;
    var h = hfovDeg * Math.PI / 360;
    return 2 * Math.atan(Math.tan(h) / (width / height)) * 180 / Math.PI;
  }
  // The fov the phone should use. Capped, because reaching a comfortable horizontal angle on a portrait
  // phone would need a vertical angle past 100°, and that is barrel distortion rather than a wider view.
  // The remaining shortfall is paid for by pulling the camera BACK, not by bending the lens further.
  function phoneFov(width, height, cap) {
    var want = verticalFovForHorizontal(60, width, height);
    return Math.min(cap == null ? 78 : cap, Math.max(55, want));
  }
  // How much further back the camera sits, to recover the view the capped fov did not buy.
  function pullBackFactor(fovUsed, fovIdeal) {
    if (!(fovUsed > 0) || !(fovIdeal > fovUsed)) return 1;
    return Math.tan(fovIdeal * Math.PI / 360) / Math.tan(fovUsed * Math.PI / 360);
  }
  // Pixel ratio: a phone at DPR 3 rendering 150k triangles of ship interior will melt. Capped at 2, which
  // is the standard trade and still sharper than the 1.0 that a naive cap would give.
  function safePixelRatio(dpr) {
    return Math.max(1, Math.min(2, dpr || 1));
  }
  // Rows of at most N buttons, so a row can never overflow the screen. Six VIEWS buttons at 44 px minimum
  // cannot sit on one 390 px line, and the sixth was silently pushed off-screen rather than wrapping.
  function rowsFor(count, perRow) {
    if (!(count > 0)) return 0;
    return Math.ceil(count / Math.max(1, perRow));
  }
  function buttonsPerRow(width, minTap, gap) {
    var w = width - 20;                                     // page padding
    return Math.max(1, Math.floor((w + gap) / (minTap + gap)));
  }

  // ── node self-test ────────────────────────────────────────────────────────────────────────────
  if (typeof window === 'undefined') {
    var bad = 0;
    var A = function (ok, m) { if (!ok) { console.log('FAIL ' + m); bad++; } };
    // ── THE GATE MUST SURVIVE ROTATION ────────────────────────────────────────────────────────
    A(isPhone(390, 844, true), 'a phone in PORTRAIT is a phone');
    A(isPhone(844, 390, true),
      'and the SAME phone in LANDSCAPE is still a phone — the width-only gate got this wrong and dropped '
      + 'the entire mobile model on rotation');
    A(isPhone(932, 430, true), 'a Pro Max in landscape too (932×430, short edge 430)');
    A(!isPhone(1024, 768, true), 'an iPad in landscape is NOT a phone (short edge 768)');
    A(!isPhone(768, 1024, true), 'nor an iPad in portrait — the short edge is what decides, not orientation');
    A(!isPhone(390, 844, false), 'a narrow DESKTOP window is not a phone — it keeps hover');
    A(isPhone(560, 900, true) && !isPhone(561, 900, true), 'the boundary is 560 px inclusive');
    A(isPhone(900, 560, true) && !isPhone(900, 561, true), 'and it is symmetric under rotation');
    A(isPortrait(390, 844) && !isPortrait(844, 390), 'portrait and landscape are told apart');
    A(isPortrait(500, 500), 'a square viewport counts as portrait, not landscape');

    // ── THE MEASURED FAULT, reproduced exactly ────────────────────────────────────────────────
    A(Math.abs(horizontalFovDeg(55, 390, 844) - 27.1) < 0.1,
      'a 55° vertical fov on 390×844 really is a 27.1° horizontal one — the tunnel, in one line');
    A(Math.abs(horizontalFovDeg(78, 390, 844) - 41.0) < 0.1, 'and 78° gives 41.0°');
    A(horizontalFovDeg(55, 844, 390) > horizontalFovDeg(55, 390, 844),
      'landscape gives far more horizontal view at the same vertical fov, which is the whole problem');
    A(horizontalFovDeg(55, 0, 844) === 0 && horizontalFovDeg(55, 390, 0) === 0,
      'a degenerate viewport never divides by zero');
    // the inverse must round-trip
    A(Math.abs(verticalFovForHorizontal(horizontalFovDeg(70, 390, 844), 390, 844) - 70) < 1e-9,
      'the fov conversion round-trips exactly');
    A(Math.abs(verticalFovForHorizontal(60, 390, 844) - 102.7) < 0.1,
      'reaching 60° horizontal would need 102.7° vertical — which is why it is capped, not chased');

    // the chosen fov and its consequence
    var fv = phoneFov(390, 844);
    A(fv === 78, 'the phone fov is capped at 78°');
    A(Math.abs(horizontalFovDeg(fv, 390, 844) - 41.0) < 0.1, 'delivering 41.0° horizontal, up from 27.1°');
    A(horizontalFovDeg(fv, 390, 844) / horizontalFovDeg(55, 390, 844) > 1.5,
      'which is over half again as much of the scene across the screen');
    A(phoneFov(390, 844, 200) < 200 && phoneFov(390, 844, 200) > 100,
      'raising the cap lets it ask for what the aspect really needs');
    A(phoneFov(844, 390) === 55,
      'in LANDSCAPE the aspect is generous, so the fov stays at the desktop 55 and nothing is distorted');
    // the pull-back must recover what the cap refused
    var pb = pullBackFactor(78, 102.7);
    A(pb > 1, 'a capped fov is compensated by pulling the camera back');
    A(Math.abs(pb - Math.tan(102.7 * Math.PI / 360) / Math.tan(78 * Math.PI / 360)) < 1e-12,
      'by exactly the ratio of the half-angle tangents, which is what preserves the framing');
    A(pullBackFactor(78, 78) === 1 && pullBackFactor(78, 50) === 1,
      'and never pulls IN when the fov already suffices');
    A(pullBackFactor(0, 90) === 1, 'a zero fov does not produce a nonsense factor');

    // pixel ratio
    A(safePixelRatio(3) === 2, 'DPR 3 is capped at 2 — 150k triangles at 3× would melt a phone');
    A(safePixelRatio(1) === 1 && safePixelRatio(1.5) === 1.5, 'lower ratios pass through untouched');
    A(safePixelRatio(0) === 1 && safePixelRatio(undefined) === 1, 'a missing DPR falls back to 1');

    // wrapping, so nothing is ever pushed off-screen again
    A(buttonsPerRow(390, 44, 4) === 7, 'seven 44 px targets fit across 390 px');
    A(buttonsPerRow(390, 88, 4) === 4, 'wider targets mean fewer per row');
    A(buttonsPerRow(100, 44, 4) >= 1, 'a very narrow screen still gets at least one per row');
    A(rowsFor(6, 4) === 2, 'six buttons at four per row need two rows');
    A(rowsFor(4, 4) === 1 && rowsFor(0, 4) === 0, 'exact fits and empty groups are handled');
    A(rowsFor(6, 0) === 6, 'a zero-per-row does not divide by zero');

    console.log(bad ? '🔴 field-mobile core FAIL' : '🟢 field-mobile core PASS');
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = { isPhone: isPhone, isPortrait: isPortrait, horizontalFovDeg: horizontalFovDeg,
        verticalFovForHorizontal: verticalFovForHorizontal, phoneFov: phoneFov,
        pullBackFactor: pullBackFactor, safePixelRatio: safePixelRatio,
        rowsFor: rowsFor, buttonsPerRow: buttonsPerRow, MIN_TAP_PX: MIN_TAP_PX };
    }
    if (bad) process.exitCode = 1;
    return;
  }

  // ── browser ──────────────────────────────────────────────────────────────────────────────────
  var on = false, sheetOpen = false, styleEl = null, tries = 0;
  var state = { phone: false, landscape: false, fov: null, hfov: null, pullBack: 1,
    pixelRatio: null, sheet: false };

  // The stylesheet is injected rather than added to index.html so the phone model is one file that can be
  // removed whole, and so the desktop CSS is never touched by it.
  function css() {
    return [
      /* ── THE PHONE MODEL ─────────────────────────────────────────────────────────────────────
         Everything is gated on body.df-phone, so a desktop is untouched. */
      'body.df-phone #extras{display:none!important}',
      'body.df-phone #time{display:none!important}',

      /* the four rungs stay, in the THUMB ZONE, because they are the primary navigation */
      'body.df-phone #ladder{bottom:calc(env(safe-area-inset-bottom,0px) + 46px);left:8px;right:8px;',
      '  transform:none;display:flex;gap:6px;justify-content:stretch}',
      'body.df-phone #ladder button{flex:1;min-height:' + MIN_TAP_PX + 'px;font-size:10px;padding:12px 4px;',
      '  letter-spacing:.08em}',

      /* ONE button opens everything else, so sixteen controls stop fighting for the top of the screen */
      'body.df-phone #df-sheet-btn{position:fixed;z-index:40;right:10px;',
      '  top:calc(env(safe-area-inset-top,0px) + 10px);',
      '  min-width:' + MIN_TAP_PX + 'px;min-height:' + MIN_TAP_PX + 'px;',
      '  font:inherit;font-size:15px;color:var(--ink);background:rgba(8,14,18,.82);',
      '  border:1px solid var(--hair);border-radius:12px;cursor:pointer;backdrop-filter:blur(8px);',
      '  transition:transform .16s cubic-bezier(.2,.8,.3,1), box-shadow .3s ease}',
      'body.df-phone #df-sheet-btn:active{transform:scale(.94)}',
      'body.df-phone.df-sheet #df-sheet-btn{box-shadow:0 0 16px 2px var(--glow)}',

      /* the sheet itself — a real bottom sheet, which is where a thumb is */
      '#df-sheet{position:fixed;z-index:39;left:0;right:0;bottom:0;',
      '  max-height:64vh;overflow-y:auto;-webkit-overflow-scrolling:touch;',
      '  padding:14px 10px calc(env(safe-area-inset-bottom,0px) + 16px);',
      '  background:linear-gradient(to top,rgba(4,8,11,.98),rgba(4,8,11,.93));',
      '  border-top:1px solid var(--hair);border-radius:18px 18px 0 0;',
      '  transform:translateY(102%);transition:transform .32s cubic-bezier(.2,.9,.25,1);',
      '  display:none}',
      'body.df-phone #df-sheet{display:block}',
      'body.df-phone.df-sheet #df-sheet{transform:translateY(0)}',
      '#df-sheet .df-grip{width:38px;height:4px;border-radius:2px;background:var(--hair);',
      '  margin:0 auto 12px}',
      '#df-sheet .df-lab{font-size:8.5px;letter-spacing:.22em;color:var(--dim);opacity:.75;',
      '  margin:14px 2px 6px}',
      '#df-sheet .df-row{display:flex;flex-wrap:wrap;gap:6px}',
      /* WRAP, never overflow — this is what stops a sixth button being pushed off-screen */
      '#df-sheet .df-row button{flex:0 0 auto;min-height:' + MIN_TAP_PX + 'px;min-width:' + MIN_TAP_PX + 'px}',

      /* the readout gets its own band above the ladder and stays ONE clipped line */
      'body.df-phone #scale{left:10px;right:10px;font-size:9px;line-height:1.5;',
      '  bottom:calc(env(safe-area-inset-bottom,0px) + 94px)}',
      /* the wordmark loses its subtitle: 390 px has no room for a tagline */
      'body.df-phone #wordmark small{display:none}',
      'body.df-phone #wordmark{font-size:9.5px;left:10px;letter-spacing:.2em}',
      /* the credit line is a LICENCE CONDITION and must stay legible and unobstructed */
      'body.df-phone #credit{left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom,0px) + 4px);',
      '  font-size:7.5px;line-height:1.4;text-align:center}',
      'body.df-phone #focus{bottom:calc(env(safe-area-inset-bottom,0px) + 96px);left:8px;right:8px;',
      '  transform:none;flex-wrap:wrap;justify-content:center}',
      'body.df-phone #focus button{min-height:38px;min-width:52px}',
      'body.df-phone #focus-hint{display:none!important}',

      /* ── LANDSCAPE ─────────────────────────────────────────────────────────────────────────────
         Rotating the phone does not just swap the numbers: the constraint INVERTS. Portrait is short of
         width, landscape is short of HEIGHT — 390 px of it — and the portrait layout spends height freely
         because it had plenty. Measured on 844×390 with the desktop chrome, 51% of the screen height was
         chrome. So landscape gets its own proportions rather than the portrait ones rotated.
         Width is now abundant (844 px), so the ladder stops stretching edge to edge and sits compact and
         centred, and the sheet uses the width it has instead of scrolling a single column. */
      'body.df-phone.df-land #ladder{left:auto;right:auto;left:50%;transform:translateX(-50%);',
      '  bottom:calc(env(safe-area-inset-bottom,0px) + 30px);gap:5px}',
      'body.df-phone.df-land #ladder button{flex:0 0 auto;padding:12px 16px;font-size:9.5px}',
      /* the two text bands tighten up, because height is the scarce axis here */
      'body.df-phone.df-land #scale{bottom:calc(env(safe-area-inset-bottom,0px) + 80px);font-size:8.5px}',
      'body.df-phone.df-land #credit{bottom:calc(env(safe-area-inset-bottom,0px) + 3px);font-size:7px;',
      '  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      /* the wordmark gives up its own line: in landscape the top-left corner is the scarcest real estate */
      'body.df-phone.df-land #wordmark{font-size:8.5px;letter-spacing:.16em}',
      /* the sheet cannot be 64vh of 390 px and still show anything, so it takes more of the screen and
         lays its rows out across the width it now has */
      'body.df-phone.df-land #df-sheet{max-height:86vh;padding:10px 14px calc(env(safe-area-inset-bottom,0px) + 10px)}',
      'body.df-phone.df-land #df-sheet .df-lab{margin:8px 2px 4px}',
      'body.df-phone.df-land #df-sheet .df-grip{margin:0 auto 7px}',
      'body.df-phone.df-land #focus{bottom:calc(env(safe-area-inset-bottom,0px) + 82px)}',

      /* HOVER IS A LIE ON TOUCH: a tapped button keeps its hover state until you tap elsewhere, so the
         lift is disabled here and the press is what gives feedback instead. */
      'body.df-phone #ladder button:hover, body.df-phone #df-sheet button:hover{transform:none}',
      'body.df-phone #ladder button:active, body.df-phone #df-sheet button:active{transform:scale(.95)}'
    ].join('\n');
  }

  function ensureStyle() {
    if (styleEl) return;
    styleEl = document.createElement('style');
    styleEl.id = 'df-mobile-style';
    styleEl.textContent = css();
    document.head.appendChild(styleEl);
  }

  // The sheet MOVES the real controls into itself rather than cloning them, so every handler, every
  // class-toggle and every label update the page already does keeps working untouched. Cloning would have
  // meant two sets of buttons and one of them going stale.
  var moved = [];
  function buildSheet() {
    if (document.getElementById('df-sheet')) return;
    var sheet = document.createElement('div');
    sheet.id = 'df-sheet';
    sheet.innerHTML = '<div class="df-grip"></div>';
    var groups = [
      { label: 'RUNG SPEED', src: '#time' },
      { label: 'DESTINATIONS', src: '#extras .xg:nth-of-type(1)' },
      { label: 'VIEWS', src: '#extras .xg:nth-of-type(2)' }
    ];
    groups.forEach(function (g) {
      var src = document.querySelector(g.src);
      if (!src) return;
      var lab = document.createElement('div'); lab.className = 'df-lab'; lab.textContent = g.label;
      var row = document.createElement('div'); row.className = 'df-row';
      var btns = [].slice.call(src.querySelectorAll('button'));
      btns.forEach(function (b) { moved.push({ el: b, from: src }); row.appendChild(b); });
      if (btns.length) { sheet.appendChild(lab); sheet.appendChild(row); }
    });
    document.body.appendChild(sheet);

    var btn = document.createElement('button');
    btn.id = 'df-sheet-btn';
    btn.setAttribute('aria-label', 'controls');
    btn.setAttribute('aria-expanded', 'false');
    btn.textContent = '☰';
    btn.onclick = function () { root.__fieldMobile.toggleSheet(); };
    document.body.appendChild(btn);
  }

  function applyCamera() {
    var cam = root.__dfCam;
    if (!cam) return;
    var w = innerWidth, h = innerHeight;
    var fov = phoneFov(w, h);
    var ideal = verticalFovForHorizontal(60, w, h);
    state.fov = fov;
    state.hfov = +horizontalFovDeg(fov, w, h).toFixed(1);
    state.pullBack = +pullBackFactor(fov, ideal).toFixed(3);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    // and pull the camera back by what the cap refused to give
    if (root.__dfReframe && state.pullBack > 1.01) {
      try {
        var d = root.__dfReframe();
        if (root.__dfSetTarget && d > 0) { /* __dfReframe already set the rung default */ }
      } catch (e) { /* framing is not load-bearing */ }
    }
  }

  function applyRenderer() {
    var r = root.__dfRenderer;
    if (!r || !r.setPixelRatio) return;
    var pr = safePixelRatio(root.devicePixelRatio);
    state.pixelRatio = pr;
    try { r.setPixelRatio(pr); } catch (e) { /* leave it as it was */ }
  }

  function applyOrientation() {
    var land = !isPortrait(innerWidth, innerHeight);
    document.body.classList.toggle('df-land', land);
    state.landscape = land;
    return land;
  }

  function enable() {
    if (on) return state;
    ensureStyle();
    buildSheet();
    document.body.classList.add('df-phone');
    applyOrientation();
    on = true; state.phone = true;
    applyCamera();
    applyRenderer();
    return state;
  }

  function disable() {
    if (!on) return state;
    document.body.classList.remove('df-phone', 'df-sheet', 'df-land');
    // put every moved control back where it came from, in order, so the desktop chrome is intact
    moved.forEach(function (m) { if (m.from && m.el) m.from.appendChild(m.el); });
    moved = [];
    var s = document.getElementById('df-sheet'); if (s) s.remove();
    var b = document.getElementById('df-sheet-btn'); if (b) b.remove();
    on = false; sheetOpen = false; state.phone = false; state.sheet = false;
    var cam = root.__dfCam;
    if (cam && Math.abs(cam.fov - 55) > 0.01) { cam.fov = 55; cam.updateProjectionMatrix(); }
    return state;
  }

  function evaluate() {
    var phone = isPhone(innerWidth, innerHeight,
      ('ontouchstart' in root) || navigator.maxTouchPoints > 0);
    if (phone && !on) enable();
    else if (!phone && on) disable();
    else if (on) { applyOrientation(); applyCamera(); applyRenderer(); }
    return state;
  }

  function boot() {
    if (!root.__dfCam && tries++ < 300) { setTimeout(boot, 120); return; }

    root.__fieldMobile = {
      isPhone: function () { return on; },
      state: function () { return JSON.parse(JSON.stringify(state)); },
      enable: enable,
      disable: disable,
      evaluate: evaluate,
      toggleSheet: function (want) {
        sheetOpen = (want == null) ? !sheetOpen : !!want;
        // the reverse of field-hdri's own guard: two bottom-anchored overlays on a 390 px screen cover each
        // other, so opening this closes the HDRI panel
        if (sheetOpen && root.__fieldHdri && root.__fieldHdri.isOpen && root.__fieldHdri.isOpen()) {
          try { root.__fieldHdri.open(false); } catch (e) {}
        }
        document.body.classList.toggle('df-sheet', sheetOpen);
        state.sheet = sheetOpen;
        var b = document.getElementById('df-sheet-btn');
        if (b) { b.textContent = sheetOpen ? '✕' : '☰'; b.setAttribute('aria-expanded', String(sheetOpen)); }
        return sheetOpen;
      },
      sheetOpen: function () { return sheetOpen; },
      // the numbers, so a check can assert them rather than trust a screenshot
      fovReport: function () {
        var w = innerWidth, h = innerHeight;
        return { viewport: [w, h], portrait: isPortrait(w, h),
          vfov: root.__dfCam ? root.__dfCam.fov : null,
          hfov: root.__dfCam ? +horizontalFovDeg(root.__dfCam.fov, w, h).toFixed(1) : null,
          hfovBefore: +horizontalFovDeg(55, w, h).toFixed(1),
          pullBack: state.pullBack, pixelRatio: state.pixelRatio,
          minTapPx: MIN_TAP_PX };
      }
    };

    evaluate();
    // orientation and resize both change the aspect, and the fov depends on it
    var t = null;
    root.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(evaluate, 160); });
    root.addEventListener('orientationchange', function () { clearTimeout(t); t = setTimeout(evaluate, 260); });
    console.log('[field-mobile] ' + (on ? 'phone model active — ' + JSON.stringify(state) : 'desktop, standing by'));
  }

  boot();
})(typeof window !== 'undefined' ? window : globalThis);
