// ═══ LAYERED UI SYSTEM — 5-layer button organization ═══
// Consolidates 36+ scattered buttons into clean layered architecture
// L0: Base bar · L1: Scape HUD · L2: Right column · L3: Sidebar · L4: Orbs · L5: Overlays

(function() {
  'use strict';

  var _registry = {}; // moduleId → { layer, icon, label, priority, action, condition }

  // ═══════════════════════════════════════════
  //  BUTTON REGISTRY (single source of truth)
  // ═══════════════════════════════════════════
  var BUTTONS = {
    // Layer 0: Base bar (always visible)
    'refresh':    { layer:0, icon:'🔄', label:'Reload', action:function(){location.reload();}, priority:0 },
    'logout':     { layer:0, icon:'🔒', label:'Logout', action:function(){localStorage.removeItem('vps_token');location.href='/#login';}, priority:1 },
    'dashboard':  { layer:0, icon:'📊', label:'Dash', action:function(){if(window.Analytics)alert(window.Analytics.getReport());}, priority:2 },
    'home':       { layer:0, icon:'🏠', label:'Home', action:function(){if(typeof router!=='undefined')router.navigate('dashboard');}, priority:3 },

    // Layer 1: Scape HUD (in-scene only, already in room-hud-bar)
    'hud-chat':   { layer:1, icon:'💬', label:'Chat', inScene:true },
    'hud-users':  { layer:1, icon:'👥', label:'Users', inScene:true },
    'hud-leave':  { layer:1, icon:'🚪', label:'Leave', inScene:true },
    'hud-agent':  { layer:1, icon:'⚡', label:'Agent', inScene:true },

    // Layer 2: Right column (tool buttons)
    'mode':       { layer:2, icon:'👤', label:'Mode', priority:0, inScene:true },
    'edit-toggle':{ layer:2, icon:'✏️', label:'Edit', priority:1, inScene:true },
    'props':      { layer:2, icon:'🔧', label:'PROPS', priority:2, inScene:true },
    'coms':       { layer:2, icon:'📡', label:'COMS', priority:3, inScene:true },
    'layouts':    { layer:2, icon:'📐', label:'Layouts', priority:4, inScene:true },
    'voice':      { layer:2, icon:'🎤', label:'Voice', priority:5 },
    'spring':     { layer:2, icon:'🫧', label:'Spring', priority:6, inScene:true },
    'organize':   { layer:2, icon:'🧲', label:'Organize', priority:7, inScene:true },
    'webgpu':     { layer:2, icon:'⚡', label:'WebGPU', priority:8 },
    'crdt':       { layer:2, icon:'🔄', label:'Sync', priority:9 },

    // Layer 3: Right sidebar (panels, expandable)
    'tree':       { layer:3, icon:'🌳', label:'Wishing Tree', priority:0 },
    'inspector':  { layer:3, icon:'🔍', label:'Inspector', priority:1, inScene:true },
    'ralph':      { layer:3, icon:'🎨', label:'Ralph', priority:2, inScene:true },
    'deepai':     { layer:3, icon:'🧠', label:'DeepAI', priority:3 },
    'floor':      { layer:3, icon:'⬜', label:'Floor', priority:4, inScene:true },
    'cloud':      { layer:3, icon:'☁️', label:'Cloud', priority:5, inScene:true },
    'tau':        { layer:3, icon:'🌀', label:'Tau', priority:6 },
    'morton':     { layer:3, icon:'🔢', label:'Morton', priority:7 },
    'sky':        { layer:3, icon:'🌤️', label:'Sky', priority:8, inScene:true },
    'achieve':    { layer:3, icon:'🏆', label:'Achieve', priority:9 },
    'inventory':  { layer:3, icon:'📦', label:'Inventory', priority:10 },
    'social':     { layer:3, icon:'👥', label:'Social', priority:11 },
    'terrain':    { layer:3, icon:'⛰️', label:'Terra', priority:12, inScene:true },
    'market':     { layer:3, icon:'🏪', label:'Market', priority:13 },
    'perf':       { layer:3, icon:'⚡', label:'Perf', priority:14 },
    'history':    { layer:3, icon:'📋', label:'History', priority:15, inScene:true },
    'grants':     { layer:3, icon:'📜', label:'Grants', priority:16 },
    'library':    { layer:3, icon:'📚', label:'Library', priority:17 },
    'build':      { layer:3, icon:'🤖', label:'Build', priority:18, inScene:true },
    'export':     { layer:3, icon:'📦', label:'.scape', priority:19 },

    // Layer 4: Orb buttons (large, bottom-right)
    'myscape':    { layer:4, icon:'🔮', label:'MyScape', priority:0 },
    'visual':     { layer:4, icon:'👁️', label:'Visual', priority:1 },
    'dreamfield': { layer:4, icon:'✨', label:'DF', priority:2 },
  };

  // ═══════════════════════════════════════════
  //  BUILD ALL LAYERS
  // ═══════════════════════════════════════════
  var _layerContainers = {};

  function buildAll() {
    // Clear old individual buttons
    document.querySelectorAll('button[id$="-btn"], button[id$="-button"]').forEach(function(b) {
      if (b.closest('#layered-l0,#layered-l2,#layered-l3,#layered-l4,#room-hud-bar')) return;
      b.style.display = 'none'; // Hide, don't remove (other code may reference them)
    });

    buildL0();
    buildL2();
    buildL3();
    buildL4();
  }

  // Layer 0: Top bar
  function buildL0() {
    if (document.getElementById('layered-l0')) return;
    var bar = document.createElement('div');
    bar.id = 'layered-l0';
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;height:32px;z-index:99999;background:rgba(5,5,10,0.92);border-bottom:1px solid rgba(255,255,255,0.05);display:flex;align-items:center;padding:0 10px;font-family:monospace;backdrop-filter:blur(6px);';
    bar.innerHTML = '<span style="color:#7170ff;font-size:10px;font-weight:600;">🌌 World-Tree OS</span><span style="color:#555;font-size:8px;margin:0 8px;">|</span><span style="color:#555;font-size:8px;" id="l0-page">scape</span>';
    bar.appendChild(makeButton('home'));
    bar.appendChild(makeButton('refresh'));
    bar.appendChild(makeButton('dashboard'));
    var spacer = document.createElement('div'); spacer.style.flex='1'; bar.appendChild(spacer);
    bar.appendChild(makeButton('logout'));
    document.body.insertBefore(bar, document.body.firstChild);
    _layerContainers[0] = bar;

    // Update page indicator
    setInterval(function() {
      var page = window.location.hash || '#dashboard';
      var el = document.getElementById('l0-page');
      if (el) el.textContent = page.replace('#','');
    }, 2000);
  }

  // Layer 2: Right tool column
  function buildL2() {
    if (document.getElementById('layered-l2')) return;
    var col = document.createElement('div');
    col.id = 'layered-l2';
    col.style.cssText = 'position:fixed;top:40px;right:8px;z-index:99997;display:flex;flex-direction:column;gap:4px;';
    getLayerButtons(2).forEach(function(b) { col.appendChild(makeSmallButton(b)); });
    document.body.appendChild(col);
    _layerContainers[2] = col;
  }

  // Layer 3: Right sidebar (collapsible)
  function buildL3() {
    if (document.getElementById('layered-l3')) return;
    var sidebar = document.createElement('div');
    sidebar.id = 'layered-l3';
    sidebar.style.cssText = 'position:fixed;top:40px;right:44px;z-index:99996;display:flex;flex-direction:column;gap:2px;max-height:calc(100vh - 80px);overflow-y:auto;padding:4px;transition:transform 0.3s;';
    sidebar.classList.add('scape-scroll');
    
    // Collapse toggle
    var toggle = document.createElement('button');
    toggle.textContent = '◀'; toggle.title = 'Collapse sidebar';
    toggle.style.cssText = 'background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);color:#555;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:8px;font-family:monospace;margin-bottom:4px;';
    toggle.onclick = function() {
      var collapsed = sidebar.dataset.collapsed === 'true';
      sidebar.dataset.collapsed = collapsed ? 'false' : 'true';
      toggle.textContent = collapsed ? '◀' : '▶';
      sidebar.querySelectorAll('.l3-item').forEach(function(i) { i.style.display = collapsed ? 'none' : 'block'; });
    };
    sidebar.appendChild(toggle);

    getLayerButtons(3).forEach(function(b) {
      var btn = document.createElement('button');
      btn.className = 'l3-item';
      btn.textContent = b.icon + ' ' + b.label;
      btn.title = b.label;
      btn.style.cssText = 'display:block;width:100%;text-align:left;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.04);color:#888;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:8px;font-family:monospace;transition:all 0.1s;white-space:nowrap;';
      btn.onmouseenter = function() { btn.style.background='rgba(113,112,255,0.1)'; btn.style.color='#7170ff'; };
      btn.onmouseleave = function() { btn.style.background='rgba(255,255,255,0.02)'; btn.style.color='#888'; };
      if (b.action) btn.onclick = b.action;
      sidebar.appendChild(btn);
    });

    document.body.appendChild(sidebar);
    _layerContainers[3] = sidebar;
  }

  // Layer 4: Orb buttons
  function buildL4() {
    if (document.getElementById('layered-l4')) return;
    var group = document.createElement('div');
    group.id = 'layered-l4';
    group.style.cssText = 'position:fixed;bottom:20px;right:16px;z-index:99997;display:flex;flex-direction:column;gap:8px;';
    getLayerButtons(4).forEach(function(b) {
      var orb = document.createElement('button');
      orb.textContent = b.icon;
      orb.title = b.label;
      orb.style.cssText = 'width:48px;height:48px;border-radius:50%;padding:0;font-size:20px;' +
        'background:radial-gradient(circle at 40% 40%, rgba(255,255,255,0.08), rgba(5,5,10,0.5));' +
        'border:1px solid rgba(255,255,255,0.1);cursor:pointer;display:flex;align-items:center;justify-content:center;' +
        'box-shadow:0 0 12px rgba(255,255,255,0.05);transition:all 0.2s;';
      orb.onmouseenter = function() { orb.style.boxShadow='0 0 20px rgba(113,112,255,0.2)'; orb.style.borderColor='rgba(113,112,255,0.3)'; };
      orb.onmouseleave = function() { orb.style.boxShadow='0 0 12px rgba(255,255,255,0.05)'; orb.style.borderColor='rgba(255,255,255,0.1)'; };
      if (b.action) orb.onclick = b.action;
      group.appendChild(orb);
    });
    document.body.appendChild(group);
    _layerContainers[4] = group;
  }

  // ═══════════════════════════════════════════
  //  HELPERS
  // ═══════════════════════════════════════════
  function getLayerButtons(layer) {
    return Object.keys(BUTTONS)
      .filter(function(k) { return BUTTONS[k].layer === layer; })
      .sort(function(a,b) { return (BUTTONS[a].priority||99) - (BUTTONS[b].priority||99); })
      .map(function(k) { return Object.assign({id:k}, BUTTONS[k]); });
  }

  function makeButton(btnId) {
    var b = BUTTONS[btnId];
    if (!b) return document.createElement('span');
    var el = document.createElement('button');
    el.textContent = b.icon + ' ' + b.label;
    el.title = b.label;
    el.style.cssText = 'background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:4px;padding:3px 10px;cursor:pointer;font-size:8px;font-family:monospace;margin:0 2px;transition:all 0.1s;';
    el.onmouseenter = function() { el.style.background='rgba(113,112,255,0.1)'; el.style.color='#7170ff'; };
    el.onmouseleave = function() { el.style.background='rgba(255,255,255,0.03)'; el.style.color='#ccc'; };
    if (b.action) el.onclick = b.action;
    return el;
  }

  function makeSmallButton(b) {
    var el = document.createElement('button');
    el.textContent = b.icon; el.title = b.label;
    el.style.cssText = 'width:30px;height:30px;border-radius:6px;padding:0;font-size:12px;' +
      'background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);color:#ccc;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all 0.1s;';
    el.onmouseenter = function() { el.style.background='rgba(113,112,255,0.1)'; el.style.color='#7170ff'; el.style.borderColor='rgba(113,112,255,0.3)'; };
    el.onmouseleave = function() { el.style.background='rgba(255,255,255,0.03)'; el.style.color='#ccc'; el.style.borderColor='rgba(255,255,255,0.06)'; };
    if (b.action) el.onclick = b.action;
    return el;
  }

  // ═══════════════════════════════════════════
  //  RESPONSIVE
  // ═══════════════════════════════════════════
  function adaptMobile() {
    var mobile = window.innerWidth < 768;
    var l2 = document.getElementById('layered-l2');
    var l3 = document.getElementById('layered-l3');
    if (l2) l2.style.display = mobile ? 'none' : 'flex';
    if (l3) l3.style.display = mobile ? 'none' : 'flex';
  }
  window.addEventListener('resize', adaptMobile);

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(buildAll, 2000); });
  } else { setTimeout(buildAll, 1500); }

  // Rebuild on view change
  setInterval(function() {
    var inScape = typeof currentRoomSlug !== 'undefined' && currentRoomSlug;
    var l2 = document.getElementById('layered-l2');
    var l4 = document.getElementById('layered-l4');
    if (l2) l2.style.display = inScape ? 'flex' : 'none';
    if (l4) l4.style.display = inScape ? 'flex' : 'none';
  }, 3000);

  window.LayeredUI = { build: buildAll, getButtons: getLayerButtons };
  console.log('[Layers] 5-layer UI system loaded — ' + Object.keys(BUTTONS).length + ' buttons organized');
})();
