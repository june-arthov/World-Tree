// ═══ M1: CONTEXT ROUTER — Journey-aware UI + Day/Night modes ═══
// Classifies 4 contexts: dashboard · rooms · scape · dreamball
// Day (emissive/warm) / Night (receptive/cool) / Twilight (conductive)

(function() {
  'use strict';

  var CONTEXTS = { DASHBOARD: 'dashboard', ROOMS: 'rooms', SCAPE: 'scape', DREAMBALL: 'dreamball' };
  var MODES = { DAY: 'day', NIGHT: 'night', TWILIGHT: 'twilight' };
  var _context = CONTEXTS.DASHBOARD;
  var _mode = MODES.DAY;
  var _inScape = false;
  var _editing = false;

  // ═══════════════════════════════════════════
  //  CONTEXT DETECTION
  // ═══════════════════════════════════════════
  function detectContext() {
    var hash = window.location.hash || '';
    
    if (typeof currentRoomSlug !== 'undefined' && currentRoomSlug) {
      return CONTEXTS.SCAPE;
    }
    if (hash.indexOf('room') >= 0 || hash.indexOf('scape') >= 0 || hash.indexOf('rooms') >= 0) {
      return CONTEXTS.ROOMS;
    }
    if (hash.indexOf('dreamball') >= 0) {
      return CONTEXTS.DREAMBALL;
    }
    return CONTEXTS.DASHBOARD;
  }

  function detectMode() {
    if (_context === CONTEXTS.DREAMBALL) return MODES.TWILIGHT;
    if (_context === CONTEXTS.SCAPE && document.body.classList.contains('edit-mode')) return MODES.DAY;
    if (_context === CONTEXTS.SCAPE && !document.body.classList.contains('edit-mode')) return MODES.NIGHT;
    return MODES.DAY;
  }

  // ═══════════════════════════════════════════
  //  APPLY CONTEXT
  // ═══════════════════════════════════════════
  function applyContext(ctx, mode) {
    _context = ctx; _mode = mode;
    document.body.dataset.context = ctx;
    document.body.dataset.mode = mode;
    document.body.classList.remove('context-dashboard','context-rooms','context-scape','context-dreamball');
    document.body.classList.add('context-' + ctx);
    document.body.classList.remove('mode-day','mode-night','mode-twilight');
    document.body.classList.add('mode-' + mode);

    // Show/hide layers per context
    var l2 = document.getElementById('layered-l2');
    var l3 = document.getElementById('layered-l3');
    var l4 = document.getElementById('layered-l4');
    var hud = document.getElementById('room-hud-bar');
    var menu = document.getElementById('scape-menu-bar');

    var showTools = ctx === CONTEXTS.SCAPE;
    if (l2) l2.style.display = showTools ? 'flex' : 'none';
    if (l3) l3.style.display = showTools ? 'flex' : 'none';
    if (l4) l4.style.display = showTools ? 'flex' : 'none';
    if (menu) menu.style.display = (showTools && _editing) ? 'flex' : 'none';
    
    // Mode styles
    applyModeStyles(mode);
    updateContextIndicator(ctx, mode);
    
    console.log('[M1] Context:', ctx, '| Mode:', mode);
  }

  function applyModeStyles(mode) {
    var root = document.documentElement;
    if (mode === MODES.DAY) {
      root.style.setProperty('--accent', '#ffaa44');
      root.style.setProperty('--overlay', 'rgba(255,170,68,0.03)');
      root.style.setProperty('--border-glow', 'rgba(255,170,68,0.3)');
      root.style.setProperty('--ambient-tint', 'rgba(255,200,100,0.02)');
    } else if (mode === MODES.NIGHT) {
      root.style.setProperty('--accent', '#7170ff');
      root.style.setProperty('--overlay', 'rgba(0,0,51,0.06)');
      root.style.setProperty('--border-glow', 'rgba(113,112,255,0.3)');
      root.style.setProperty('--ambient-tint', 'rgba(10,10,40,0.03)');
    } else {
      root.style.setProperty('--accent', '#b388ff');
      root.style.setProperty('--overlay', 'rgba(20,10,40,0.05)');
      root.style.setProperty('--border-glow', 'rgba(176,136,255,0.4)');
      root.style.setProperty('--ambient-tint', 'rgba(176,136,255,0.02)');
    }
  }

  function updateContextIndicator(ctx, mode) {
    var el = document.getElementById('context-indicator');
    if (!el) return;
    var icons = { dashboard:'🏠', rooms:'🚪', scape:'🌌', dreamball:'🔮' };
    var modeIcons = { day:'☀️', night:'🌙', twilight:'🌓' };
    el.textContent = (icons[ctx]||'') + ' ' + ctx + ' ' + (modeIcons[mode]||'');
  }

  // ═══════════════════════════════════════════
  //  NAVIGATION BETWEEN CONTEXTS
  // ═══════════════════════════════════════════
  function goToDashboard() { goTo(CONTEXTS.DASHBOARD, '/#dashboard'); }
  function goToRooms() { goTo(CONTEXTS.ROOMS, '/#rooms'); }
  function goToScape(slug) { goTo(CONTEXTS.SCAPE, '/#room/' + (slug||'')); }
  function goToDreamball(slug) { goTo(CONTEXTS.DREAMBALL, '/#dreamball/' + (slug||'')); }

  function goTo(ctx, url) {
    // Transition out
    transitionOut(function() {
      if (typeof router !== 'undefined' && router.navigate) {
        router.navigate(url.replace('/#',''));
      } else {
        window.location.hash = url.replace('/#','');
      }
      applyContext(ctx, ctx === CONTEXTS.DREAMBALL ? MODES.TWILIGHT : MODES.DAY);
      // Transition in
      setTimeout(function() { transitionIn(ctx); }, 300);
    });
  }

  function transitionOut(cb) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(5,3,15,0);z-index:99999;pointer-events:all;transition:all 0.3s;';
    document.body.appendChild(overlay);
    requestAnimationFrame(function() {
      overlay.style.background = 'rgba(5,3,15,0.9)';
      setTimeout(function() { overlay.remove(); if(cb)cb(); }, 300);
    });
  }

  function transitionIn(ctx) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(5,3,15,0.9);z-index:99999;pointer-events:all;transition:all 0.4s;';
    document.body.appendChild(overlay);
    requestAnimationFrame(function() {
      overlay.style.background = 'rgba(0,0,0,0)';
      setTimeout(function() { overlay.remove(); }, 400);
    });
  }

  // ═══════════════════════════════════════════
  //  DREAMBALL VIEW (M3 preview)
  // ═══════════════════════════════════════════
  function showDreamballView() {
    goToDreamball(typeof currentRoomSlug !== 'undefined' ? currentRoomSlug : 'sovrians-box');
  }

  // ═══════════════════════════════════════════
  //  SCAPE MENU (Ray 3 — 2.5D panels in 3D space)
  // ═══════════════════════════════════════════
  function buildScapeMenu() {
    if (document.getElementById('scape-menu-3d')) return;
    // Already handled by menu-bar.js (Layer 0 in edit mode)
    // This extends it with spatial positioning
  }

  // ═══════════════════════════════════════════
  //  CSS
  // ═══════════════════════════════════════════
  if (!document.getElementById('context-css')) {
    var css = document.createElement('style'); css.id = 'context-css';
    css.textContent = 
      'body.context-dashboard .scape-ui{border-color:rgba(255,170,68,0.15)!important}' +
      'body.context-rooms .scape-ui{border-color:rgba(255,170,68,0.2)!important}' +
      'body.context-scape .scape-ui{border-color:var(--border-glow)!important}' +
      'body.context-dreamball *{transition:all 0.6s!important}' +
      'body.mode-day #layered-l0{background:rgba(10,8,5,0.92)!important}' +
      'body.mode-night #layered-l0{background:rgba(5,5,15,0.95)!important}' +
      'body.mode-twilight #layered-l0{background:rgba(10,5,20,0.95)!important}';
    document.head.appendChild(css);
  }

  // ═══════════════════════════════════════════
  //  INDICATOR
  // ═══════════════════════════════════════════
  function buildIndicator() {
    if (document.getElementById('context-indicator')) return;
    var el = document.createElement('div');
    el.id = 'context-indicator';
    el.style.cssText = 'position:fixed;bottom:4px;right:8px;color:#555;font-size:7px;font-family:monospace;z-index:99999;pointer-events:none;';
    document.body.appendChild(el);
  }

  // ═══════════════════════════════════════════
  //  DREAMBALL BUTTON (Layer 4)
  // ═══════════════════════════════════════════
  function addDreamballButton() {
    if (document.getElementById('dreamball-nav-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'dreamball-nav-btn'; btn.textContent = '🔮';
    btn.title = 'View as Dreamball';
    btn.style.cssText = 'position:fixed;bottom:80px;right:16px;width:48px;height:48px;border-radius:50%;padding:0;font-size:20px;background:radial-gradient(circle at 40% 40%, rgba(176,136,255,0.1), rgba(5,5,10,0.5));border:1px solid rgba(176,136,255,0.2);cursor:pointer;z-index:99997;display:flex;align-items:center;justify-content:center;transition:all 0.2s;';
    btn.onmouseenter = function() { btn.style.boxShadow='0 0 20px rgba(176,136,255,0.3)'; };
    btn.onmouseleave = function() { btn.style.boxShadow='none'; };
    btn.onclick = showDreamballView;
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  buildIndicator();
  addDreamballButton();

  // Initial context detection
  _context = detectContext();
  _mode = detectMode();
  applyContext(_context, _mode);

  // Poll for context changes
  setInterval(function() {
    var ctx = detectContext();
    var mode = detectMode();
    if (ctx !== _context || mode !== _mode) {
      applyContext(ctx, mode);
    }
  }, 2000);

  // Listen for edit mode changes
  var observer = new MutationObserver(function() {
    var mode = detectMode();
    if (mode !== _mode) applyContext(_context, mode);
  });
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

  window.ContextRouter = {
    goToDashboard: goToDashboard, goToRooms: goToRooms,
    goToScape: goToScape, goToDreamball: goToDreamball,
    getContext: function(){return _context;}, getMode: function(){return _mode;},
    CONTEXTS: CONTEXTS, MODES: MODES
  };

  console.log('[M1] Context Router loaded — 4 contexts, 3 modes');
})();
