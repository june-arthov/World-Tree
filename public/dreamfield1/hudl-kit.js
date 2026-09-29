/* ══════════════════════════════════════════════════════════════
   HUDL KIT — portable HUD toolkit  ·  v1.0
   window.HUDL.mount(opts) turns any set of panels into HUD panels:
   glass · hover · drag · scale · per-panel context wishlist ·
   master toggle · Dream↔Dev reveal · layout persistence.

   USAGE:
     <link rel="stylesheet" href="hudl-kit.css">
     <script src="hudl-kit.js"></script>
     HUDL.mount({ panels: '.my-panel' });

   OPTIONS (all default true unless noted):
     panels     : CSS selector OR NodeList/array of elements (required)
     prefix     : localStorage key prefix                (default 'hudl')
     glass      : apply frosted-glass styling
     font       : apply Orbitron/Rajdhani font family
     drag       : draggable panels (position persists)
     resize     : scale grip (persists)
     wishlist   : per-panel context wishlist button
     hover      : hover glow reaction (CSS class)
     master     : yellow master show/hide-all button
     reveal     : Dream↔Dev slider (fades panels marked data-hudl-tech="1")
     techSelector : selector for "technical" panels the reveal fades
                    (default: same as panels)
   ══════════════════════════════════════════════════════════════ */
(function(){
  'use strict';
  var HUDL = {};
  var _pop = null, _popCur = null, _prefix = 'hudl';

  function $(sel, all){ return all ? Array.prototype.slice.call(document.querySelectorAll(sel)) : document.querySelector(sel); }
  function lsGet(k, d){ try{ var v = localStorage.getItem(k); return v==null ? d : JSON.parse(v); }catch(e){ return d; } }
  function lsSet(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }

  // ── Toast ──
  function toast(msg, color){
    var el = document.getElementById('hudl-toast');
    if(!el){ el = document.createElement('div'); el.id = 'hudl-toast'; document.body.appendChild(el); }
    el.textContent = msg; if(color) el.style.color = color;
    el.classList.add('show'); clearTimeout(toast._t);
    toast._t = setTimeout(function(){ el.classList.remove('show'); }, 1300);
  }

  // ── Scale helpers (transform about CENTER — stays put, no fly-away) ──
  function setScale(el, s){ el.style.transformOrigin = 'center center'; el.style.transform = 'scale(' + s + ')'; el.dataset.hudlScale = s; }
  // Layout (unscaled) top-left, derived from the visual center so it's transform-safe
  function ensurePos(el){
    if(el.style.left !== '' && !isNaN(parseInt(el.style.left))) return;
    var r = el.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    el.style.left = (cx - el.offsetWidth / 2) + 'px';
    el.style.top  = (cy - el.offsetHeight / 2) + 'px';
    el.style.right = 'auto'; el.style.bottom = 'auto';
  }

  // ── Drag (relative delta — works at any scale, never resets position) ──
  function makeDraggable(el){
    var id = el.id || _uid(el);
    var saved = lsGet(_prefix + 'pos_' + id, null);
    if(saved){ el.style.left = saved.x + 'px'; el.style.top = saved.y + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto'; }
    el.addEventListener('pointerdown', function(e){
      if(e.target.closest('button,input,select,textarea,a,.hudl-wishbtn,.hudl-resize,.hudl-minbtn,.hudl-minbar,[data-no-drag]')) return;
      ensurePos(el);
      var startL = parseInt(el.style.left) || 0, startT = parseInt(el.style.top) || 0, sx = e.clientX, sy = e.clientY;
      el.style.zIndex = 99999; el.classList.add('hudl-dragging');
      function mv(ev){ el.style.left = (startL + ev.clientX - sx) + 'px'; el.style.top = (startT + ev.clientY - sy) + 'px'; }
      function up(){ el.classList.remove('hudl-dragging'); el.style.zIndex = '';
        lsSet(_prefix + 'pos_' + id, { x: parseInt(el.style.left)||0, y: parseInt(el.style.top)||0 });
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); }
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
    });
  }

  // ── Scale grip (transform:scale about center — panel stays anchored) ──
  function makeResizable(el){
    var id = el.id || _uid(el);
    var s = lsGet(_prefix + 'zoom_' + id, null); if(s) setScale(el, s);
    var grip = document.createElement('div'); grip.className = 'hudl-resize'; grip.title = 'Drag to scale';
    grip.addEventListener('pointerdown', function(e){
      e.stopPropagation(); e.preventDefault();
      var sx = e.clientX, sy = e.clientY, s0 = parseFloat(el.dataset.hudlScale || 1);
      function mv(ev){ var ns = s0 + ((ev.clientX - sx) + (ev.clientY - sy)) / 320; ns = Math.max(0.6, Math.min(1.9, ns)); setScale(el, ns); }
      function up(){ lsSet(_prefix + 'zoom_' + id, parseFloat(el.dataset.hudlScale || 1)); document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); }
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
    });
    el.appendChild(grip);
  }

  // ── Minimise ──
  function _guessTitle(el){ var h = el.querySelector('h1,h2,h3,.hudl-title,.ttl,.sp-h,.lh,.wt,.wh,.rl,.rhdr'); return h ? h.textContent.trim().slice(0,24) : (el.id || 'PANEL'); }
  function makeMinimise(el){
    var title = el.dataset.hudlTitle || _guessTitle(el);
    var bar = document.createElement('div'); bar.className = 'hudl-minbar'; bar.textContent = '▸ ' + title; bar.title = 'Restore';
    bar.addEventListener('click', function(ev){ ev.stopPropagation(); el.classList.remove('hudl-minimized'); });
    el.appendChild(bar);
    var btn = document.createElement('button'); btn.className = 'hudl-minbtn'; btn.textContent = '–'; btn.title = 'Minimise';
    btn.addEventListener('pointerdown', function(ev){ ev.stopPropagation(); });
    btn.addEventListener('click', function(ev){ ev.stopPropagation(); el.classList.toggle('hudl-minimized'); });
    el.appendChild(btn);
  }

  // ── Per-panel context wishlist ──
  function ensurePopup(){
    if(_pop) return _pop;
    _pop = document.createElement('div'); _pop.id = 'hudl-wishpop';
    _pop.innerHTML = '<div class="hp-h">✦ <span id="hudl-hp-title">Wishlist</span></div>'
      + '<div class="hp-in"><input id="hudl-hp-input" type="text" placeholder="wish for this panel…" maxlength="80"><button class="hp-add" id="hudl-hp-add">+</button></div>'
      + '<div id="hudl-hp-items"></div>';
    document.body.appendChild(_pop);
    var input = _pop.querySelector('#hudl-hp-input'), add = _pop.querySelector('#hudl-hp-add');
    function addFn(){ var t = input.value.trim(); if(!t || !_popCur) return; var a = lsGet(_prefix + 'wish_' + _popCur, []); a.push(t); lsSet(_prefix + 'wish_' + _popCur, a); input.value = ''; renderPop(); updBadge(_popCur); toast('✦ WISH · ' + _popCur.toUpperCase(), '#39ff14'); }
    add.addEventListener('click', addFn);
    input.addEventListener('keydown', function(e){ if(e.key === 'Enter') addFn(); e.stopPropagation(); });
    document.addEventListener('pointerdown', function(e){ if(_pop && !_pop.contains(e.target) && !e.target.closest('.hudl-wishbtn')) _pop.classList.remove('show'); });
    return _pop;
  }
  function renderPop(){
    var items = _pop.querySelector('#hudl-hp-items'); if(!_popCur) return;
    var a = lsGet(_prefix + 'wish_' + _popCur, []); items.innerHTML = '';
    if(!a.length){ items.innerHTML = '<div class="hp-empty">no wishes yet…</div>'; return; }
    a.forEach(function(w, i){
      var el = document.createElement('div'); el.className = 'hudl-hp-item';
      el.innerHTML = '<span style="color:#39ff14">✦</span><span style="flex:1">' + String(w).replace(/[<>]/g,'') + '</span><span class="x">✕</span>';
      el.querySelector('.x').addEventListener('click', function(){ a.splice(i,1); lsSet(_prefix + 'wish_' + _popCur, a); renderPop(); updBadge(_popCur); });
      items.appendChild(el);
    });
  }
  function updBadge(id){ var b = document.querySelector('.hudl-wishbtn[data-for="' + id + '"]'); if(b){ var n = lsGet(_prefix + 'wish_' + id, []).length; b.textContent = n ? ('✦' + n) : '✦'; b.style.borderColor = n ? 'rgba(57,255,20,.85)' : 'rgba(57,255,20,.5)'; } }
  // Tier order, calmest first. A panel shows when its tier is at or below the active one, so BUILD
  // shows everything and CINEMA shows only what asked to be there.
  var _opts = {};                       // mount options, kept so applyTier can reach tierOf
  var TIERS = ['cinema', 'play', 'build', 'dreamer'];
  var _curTier = 'play';                // the active tier, so mount can prelock above-tier panels
  function tierRank(t){ var i = TIERS.indexOf(String(t || 'build')); return i < 0 ? 2 : i; }

  // Everything floating that a tier must be able to quiet — NOT just .hudl-panel. U1 governed only
  // HUDL-mounted panels, so at CINEMA it hid all 26 and one panel was still on screen: field-mobile,
  // plain display:none and non-hudl elements live outside its reach. A budget that silently excludes
  // part of the screen is a mood again, so the sweep is widened here.
  //
  // EXEMPT, and each for a reason rather than by taste: the canvas is the world itself; the tier
  // control must survive every tier or you cannot get back; and anything explicitly marked
  // data-tier-keep is somebody's deliberate claim that it belongs at every tier.
  function floatingUI(){
    var out = [];
    try {
      var all = document.querySelectorAll('body *');
      for (var i = 0; i < all.length; i++) {
        var el = all[i];
        if (el.id === 'df1-tierbar' || el.hasAttribute('data-tier-keep')) continue;
        if (/^(CANVAS|SCRIPT|STYLE|LINK)$/.test(el.tagName)) continue;
        if (el.closest && el.closest('#df1-tierbar')) continue;
        var c = getComputedStyle(el);
        if (c.position !== 'fixed' && c.position !== 'absolute') continue;
        if (el.parentElement && el.parentElement !== document.body
            && getComputedStyle(el.parentElement).position !== 'static') continue;  // children ride their parent
        // A HIDDEN ELEMENT IS ZERO-SIZE. Skipping zero-size here is what made restore lossy: once a
        // tier hid something it vanished from the next sweep and could never come back — governed
        // dropped 40 → 35 and BUILD did not restore. So anything WE hid is always re-included, and
        // only genuinely empty elements are skipped.
        var wasOurs = el.hasAttribute('data-tier-hidden');
        var b = el.getBoundingClientRect();
        if (!wasOurs && (b.width <= 0 || b.height <= 0)) continue;
        if (!wasOurs && b.width >= innerWidth * 0.98 && b.height >= innerHeight * 0.98) continue;
        out.push(el);
      }
    } catch(e){}
    return out;
  }

  function applyTier(name){
    _curTier = name || 'play';
    var want = tierRank(name), shown = 0, hidden = 0, ghosted = 0;
    var seen = [];
    function govern(el){
      if (seen.indexOf(el) >= 0) return;
      seen.push(el);
      // tierOf must run over the WHOLE sweep, not just HUDL-mounted panels. It only ran at mount, so
      // #__cardBtn and #df1-badge — which are not .hudl-panel — defaulted to 'build' and PLAY hid the
      // very things it exists to keep: the way back to your profile and the way out of the page.
      if (!el.dataset.tier) el.dataset.tier = (_opts.tierOf && _opts.tierOf(el)) || 'build';
      var rk = tierRank(el.dataset.tier);
      var full = rk <= want;
      // GHOST-REVEAL (Phase 3): the next rung up (want+1) is dimmed instead of hidden, so the stack
      // reads as a ladder you peel rather than a switch you flip. Never below play — CINEMA stays a
      // truly bare field. The locked rung shows faintly + is non-interactive: an affordance, not a door.
      var ghost = !full && want >= 1 && rk === want + 1;
      // HIDE INLINE, NOT BY STYLESHEET RULE. The attribute alone lost a specificity war — and to rules
      // written for good reasons: `body.df-phone #df1-badge{display:flex!important}` re-admits panels
      // that an archived mobile module stands down, and an ID selector beats `[data-tier-hidden]` even
      // when both are !important. All 14 survivors of CINEMA were correctly MARKED and still on screen.
      // Escalating specificity would start the war CLAUDE.md already records losing once, so the tier
      // sets display inline with priority and stashes whatever was there to restore it exactly.
      if(full || ghost){
        el.classList.remove('df1-prelock');
        el.removeAttribute('data-tier-hidden');
        if(el.__tierPrev !== undefined){
          if(el.__tierPrev) el.style.setProperty('display', el.__tierPrev);
          else el.style.removeProperty('display');
          delete el.__tierPrev;
        }
        el.classList.toggle('df1-ghost', ghost);
        if(full) shown++; else ghosted++;
      } else {
        el.classList.add('df1-prelock');
        el.classList.remove('df1-ghost');
        if(el.__tierPrev === undefined) el.__tierPrev = el.style.getPropertyValue('display') || '';
        el.setAttribute('data-tier-hidden', '1');
        el.style.setProperty('display', 'none', 'important');
        hidden++;
      }
    }
    _mounted.forEach(govern);
    floatingUI().forEach(govern);      // the rest of the screen, not just what HUDL mounted
    try { document.body.dataset.uiTier = String(name || 'build'); } catch(e){}
    return { tier: name, shown: shown, hidden: hidden, ghosted: ghosted, governed: seen.length };
  }

  function tierCensus(){
    var out = { cinema: 0, play: 0, build: 0, dreamer: 0, total: 0 };
    var seen = [];
    function count(el){
      if (seen.indexOf(el) >= 0) return;
      seen.push(el);
      if (!el.dataset.tier) el.dataset.tier = (_opts.tierOf && _opts.tierOf(el)) || 'build';
      var t = el.dataset.tier || 'build';
      if (out[t] === undefined) out[t] = 0;
      out[t]++; out.total++;
    }
    _mounted.forEach(count);
    floatingUI().forEach(count);      // full budget — mounted AND the rest of the floating screen
    return out;
  }

  function addWishButton(el){
    var id = el.id || _uid(el);
    ensurePopup();
    var btn = document.createElement('button'); btn.className = 'hudl-wishbtn'; btn.dataset.for = id; btn.title = 'Context wishlist for this panel';
    var n = lsGet(_prefix + 'wish_' + id, []).length; btn.textContent = n ? ('✦' + n) : '✦';
    btn.addEventListener('pointerdown', function(e){ e.stopPropagation(); });
    btn.addEventListener('click', function(e){
      e.stopPropagation();
      if(_pop.classList.contains('show') && _popCur === id){ _pop.classList.remove('show'); return; }
      _popCur = id; _pop.querySelector('#hudl-hp-title').textContent = id.toUpperCase(); renderPop();
      var r = btn.getBoundingClientRect();
      _pop.style.left = Math.max(8, Math.min(innerWidth - 214, r.right - 206)) + 'px';
      _pop.style.top = (r.bottom + 6) + 'px'; _pop.classList.add('show');
      setTimeout(function(){ _pop.querySelector('#hudl-hp-input').focus(); }, 0);
    });
    el.appendChild(btn);
  }

  // ── Master toggle ──
  function addMaster(){
    if(document.getElementById('hudl-master')) return;
    var b = document.createElement('button'); b.id = 'hudl-master'; b.title = 'HUDL — toggle all panels'; b.textContent = '◉';
    var off = false;
    b.addEventListener('click', function(){ off = !off; document.body.classList.toggle('hudl-hidden', off); b.classList.toggle('off', off); toast(off ? '◉ PANELS HIDDEN' : '◉ PANELS SHOWN', '#ffe600'); });
    document.body.appendChild(b);
  }

  // ── Dream↔Dev reveal ──
  function addReveal(){
    if(document.getElementById('hudl-reveal')) return;
    var d = document.createElement('div'); d.id = 'hudl-reveal';
    d.innerHTML = '<span class="lbl">🌙</span><input type="range" id="hudl-reveal-sl" min="0" max="100" value="100"><span class="lbl">🔧</span>';
    document.body.appendChild(d);
    var sl = d.querySelector('#hudl-reveal-sl');
    function apply(){ var v = sl.value / 100; document.documentElement.style.setProperty('--hudl-dev', v);
      $('[data-hudl-tech="1"]', true).forEach(function(el){ el.style.opacity = v; });
      document.body.classList.toggle('hudl-dream', v < 0.15); }
    sl.addEventListener('input', apply); apply();
  }

  // ── Field: self-organizing / adaptive layout ──
  var _mounted = [];
  function autoArrange(){
    var pad = 16, x = pad, y = 64, rowH = 0, maxW = innerWidth - pad;
    _mounted.forEach(function(el){
      if(!el.isConnected || el.classList.contains('hudl-minimized')) return;
      var sc = parseFloat(el.dataset.hudlScale) || 1;
      var w = el.offsetWidth * sc, h = el.offsetHeight * sc;
      if(x + w > maxW){ x = pad; y += rowH + pad; rowH = 0; }
      el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto';
      lsSet(_prefix + 'pos_' + (el.id || _uid(el)), { x: x, y: y });
      x += w + pad; rowH = Math.max(rowH, h);
    });
    toast('⊞ FIELD ARRANGED', '#00ffff');
  }
  function applyField(){
    var mobile = innerWidth < 640 || (typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches && innerWidth < 900);
    document.body.classList.toggle('hudl-mobile', mobile);
    if(navigator.xr && navigator.xr.isSessionSupported){
      navigator.xr.isSessionSupported('immersive-vr').then(function(ok){ if(ok) document.body.classList.add('hudl-xr-capable'); }).catch(function(){});
    }
  }
  function addField(){
    if(!document.getElementById('hudl-field')){
      var b = document.createElement('button'); b.id = 'hudl-field'; b.title = 'Self-organize panels into a field'; b.textContent = '⊞';
      b.addEventListener('click', autoArrange); document.body.appendChild(b);
    }
    applyField(); window.addEventListener('resize', applyField);
  }
  HUDL.arrange = autoArrange;

  var _uidN = 0;
  function _uid(el){ if(!el.id) el.id = 'hudl-el-' + (_uidN++); return el.id; }

  // ── Mount ──
  HUDL.mount = function(opts){
    var prevTierOf = _opts.tierOf;
    _opts = opts || {};
    // tierOf is authored ONCE (the index.html mount carries the full play/dreamer taxonomy). Later
    // modules mount without one — if we let them wipe it, every subsequently-mounted panel defaults
    // to 'build' and the census drift returns. Preserve the first tierOf across all mounts.
    if (!_opts.tierOf) _opts.tierOf = prevTierOf;
    opts = opts || {};
    _prefix = opts.prefix || 'hudl';
    var els = typeof opts.panels === 'string' ? $(opts.panels, true)
            : (opts.panels && opts.panels.length ? Array.prototype.slice.call(opts.panels) : []);
    if(!els.length){ console.warn('[HUDL] no panels matched', opts.panels); return HUDL; }
    var o = function(k){ return opts[k] !== false; }; // default true

    var techEls = opts.techSelector ? $(opts.techSelector, true) : els;

    els.forEach(function(el){
      if(el.dataset.hudlMounted) return; el.dataset.hudlMounted = '1';
      _uid(el); _mounted.push(el);
      if(getComputedStyle(el).position === 'static') el.style.position = 'relative';
      el.classList.add('hudl-p');
      if(o('glass')) el.classList.add('hudl-glass');
      if(o('font'))  el.classList.add('hudl-font');
      if(techEls.indexOf(el) !== -1) el.dataset.hudlTech = '1';
      // ── U1: TIER TAGGING (rnd/UI-TIERS-PLAN.md) ──────────────────────────────────────────────
      // The Dream↔Dev reveal was already a two-state fade over data-hudl-tech. This promotes it to
      // named tiers so CINEMA / PLAY / BUILD can each carry a PANEL BUDGET you can check, rather than
      // "fewer panels", which is a mood and drifts back.
      //
      // DEFAULT IS 'build', NOT 'cinema'. An untagged panel is UNCLASSIFIED, not innocent — defaulting
      // it to cinema would quietly put unreviewed junk on a child's screen. Anything that wants to be
      // seen at a calmer tier has to say so.
      if(!el.dataset.tier) el.dataset.tier = (opts.tierOf && opts.tierOf(el)) || 'build';
      // prelock panels whose tier is above the active one the moment they mount — kills the
      // dev-flash where a late-mounted BUILD/DREAMER panel sits visible until applyTier catches it.
      if(tierRank(el.dataset.tier) > tierRank(_curTier)) el.classList.add('df1-prelock');
      if(o('drag'))     makeDraggable(el);
      if(o('resize'))   makeResizable(el);
      if(o('minimise') && o('minimize')) makeMinimise(el);
      if(o('wishlist')) addWishButton(el);
    });

    if(o('master')) addMaster();
    if(o('reveal')) addReveal();
    if(o('field'))  addField();
    console.log('[HUDL] mounted ' + els.length + ' panels');
    return HUDL;
  };

  HUDL.toast = toast;
  HUDL.tier = applyTier; HUDL.tierCensus = tierCensus; HUDL.TIERS = TIERS;
  window.HUDL = HUDL;
})();
