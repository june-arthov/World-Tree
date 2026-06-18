// ═══ BLENDER-STYLE TOP MENU BAR ═══
// Edit mode only · Categorized pull-downs · Keyboard shortcuts
// Dr XR: pure CSS, zero render cost. MERLIN: organized by function domain.

(function() {
  'use strict';

  var _menuBar = null;
  var _openMenu = null;

  // ═══════════════════════════════════════════
  //  MENU STRUCTURE
  // ═══════════════════════════════════════════
  var MENUS = {
    '📄 File': [
      { label: '💾 Save Scape',       shortcut: 'Ctrl+S',    action: function(){ if(window.saveRoomScene)window.saveRoomScene(); } },
      { label: '📦 Export .scape',    shortcut: 'Ctrl+E',    action: function(){ if(window.ExportScape)window.ExportScape(); } },
      { label: '📂 Import .scape',    shortcut: 'Ctrl+I',    action: function(){ alert('Drag .scape file onto scene to import'); } },
      { label: '---', shortcut: '', action: null },
      { label: '📸 Screenshot',       shortcut: 'Ctrl+P',    action: function(){ if(document.querySelector('canvas')){var a=document.createElement('a');a.href=document.querySelector('canvas').toDataURL();a.download='scape-'+Date.now()+'.png';a.click();} } },
      { label: '🔗 Share Scape',      shortcut: '',          action: function(){ if(window.RoomSharing)window.RoomSharing.generateToken(); } },
      { label: '---', shortcut: '', action: null },
      { label: '🚪 Leave Scape',      shortcut: 'Esc',       action: function(){ if(window.leaveRoom)window.leaveRoom(); } },
      { label: '🔒 Logout',           shortcut: '',          action: function(){ localStorage.removeItem('vps_token');location.reload(); } },
    ],
    '✏️ Edit': [
      { label: '⏪ Undo',              shortcut: 'Ctrl+Z',    action: function(){ if(window.SceneTimeline)window.SceneTimeline.undo(); } },
      { label: '⏩ Redo',              shortcut: 'Ctrl+Y',    action: function(){ if(window.SceneTimeline)window.SceneTimeline.redo(); } },
      { label: '---', shortcut: '', action: null },
      { label: '📋 History',          shortcut: 'Ctrl+H',    action: function(){ if(window.SceneTimeline)window.SceneTimeline.toggle(); } },
      { label: '📸 Take Snapshot',    shortcut: '',          action: function(){ if(window.SceneTimeline)window.SceneTimeline.snapshot('Manual'); } },
      { label: '---', shortcut: '', action: null },
      { label: '🗑️ Clear Selection',   shortcut: 'Del',      action: function(){ if(window.WireframeSelect)window.WireframeSelect.deselect(); } },
      { label: '🔍 Select All',       shortcut: 'Ctrl+A',    action: function(){ /* select all editable */ } },
      { label: '---', shortcut: '', action: null },
      { label: '⚙️ Preferences',       shortcut: '',          action: function(){ if(window.VisualSettings)window.VisualSettings.toggle(); } },
    ],
    '👁️ View': [
      { label: '🎥 Camera Mode',      shortcut: '',          action: function(){ alert('Orbit | FPS | Cinematic | Isometric'); } },
      { label: '📐 FOV: 60°',         shortcut: '',          action: function(){ var f=prompt('FOV (30-120):','60');if(f&&window.VisualSettings){window.VisualSettings.set('fov',parseInt(f));window.VisualSettings.apply();} } },
      { label: '---', shortcut: '', action: null },
      { label: '✨ Post Effects',      shortcut: '',          action: function(){ if(window.VisualSettings){window.VisualSettings.open();window._visTab('postfx');} } },
      { label: '🏷️ Billboards',        shortcut: '',          action: function(){ var v=window.VisualSettings?window.VisualSettings.getSettings().billboards:true;if(window.VisualSettings)window.VisualSettings.set('billboards',!v); } },
      { label: '🔲 Wireframe',        shortcut: 'Ctrl+W',    action: function(){ var v=window.VisualSettings?window.VisualSettings.getSettings().wireframe:false;if(window.VisualSettings)window.VisualSettings.set('wireframe',!v); } },
      { label: '---', shortcut: '', action: null },
      { label: '📡 Device Info',       shortcut: '',          action: function(){ if(window.VisualSettings){window.VisualSettings.open();window._visTab('devices');} } },
      { label: '🔬 Research',          shortcut: '',          action: function(){ if(window.VisualSettings){window.VisualSettings.open();window._visTab('research');} } },
      { label: '---', shortcut: '', action: null },
      { label: '🖱️ UI Mode Toggle',    shortcut: 'Esc',       action: function(){ if(window.toggleUIMode)window.toggleUIMode(); } },
    ],
    '🌌 Scape': [
      { label: '🔍 Scene Inspector',  shortcut: 'Ctrl+Shift+I', action: function(){ if(window.SceneInspector)window.SceneInspector.toggle(); } },
      { label: '🧹 Clean Slop',       shortcut: '',          action: function(){ if(window._inspCleanSlop)window._inspCleanSlop(); } },
      { label: '---', shortcut: '', action: null },
      { label: '🚪 Place Portal',      shortcut: '',          action: function(){ if(window.SpawnPortal&&window.camera)window.SpawnPortal(window.camera.position.clone().add(new THREE.Vector3(0,0,-3)),'new-scape',0x7170ff); } },
      { label: '🎮 Arcade Portal',     shortcut: '',          action: function(){ if(window.ArcadePortal)window.ArcadePortal.place(); } },
      { label: '---', shortcut: '', action: null },
      { label: '💾 Save Snapshot',     shortcut: '',          action: function(){ if(window.SceneTimeline)window.SceneTimeline.snapshot('Menu save'); } },
      { label: '🔄 Refresh Scene',     shortcut: 'Ctrl+R',    action: function(){ if(window.refreshScene)window.refreshScene(); } },
    ],
    '🤖 Bots': [
      { label: '🐝 Percy Settings',   shortcut: '',          action: function(){ if(window.BotProps)window.BotProps.open('percy'); } },
      { label: '⚙️ Dr XR Settings',    shortcut: '',          action: function(){ if(window.BotProps)window.BotProps.open('drxr'); } },
      { label: '🔥 Alethia Settings',  shortcut: '',          action: function(){ if(window.BotProps)window.BotProps.open('alethia'); } },
      { label: '👁️ Watcher Settings',  shortcut: '',          action: function(){ if(window.BotProps)window.BotProps.open('watcher'); } },
      { label: '---', shortcut: '', action: null },
      { label: '📡 COMS Panel',        shortcut: '',          action: function(){ if(window.COMS)window.COMS.toggle(); } },
      { label: '🍬 Jellybeans',        shortcut: '',          action: function(){ if(window.BotProps){window.BotProps.toggle();} } },
      { label: '---', shortcut: '', action: null },
      { label: '🌱 Dreamseed Stats',   shortcut: '',          action: function(){ if(window.DreamseedEvolution){var s=window.DreamseedEvolution.getStats('percy');alert('🐝 L'+s.level+' · '+s.interactions+' interactions · '+s.memories+' memories');} } },
      { label: '🚪 Send Bot Traveling',shortcut: '',          action: function(){ if(window.CrossScapeTravel)window.CrossScapeTravel.sendBot('percy','devroom'); } },
    ],
    '🔧 Tools': [
      { label: '⚡ Agent Terminal',    shortcut: 'Ctrl+T',    action: function(){ if(window.AgentTerminal)window.AgentTerminal.toggle(); } },
      { label: '🤖 AI Builder',        shortcut: 'Ctrl+B',    action: function(){ var d=prompt('What to build?');if(d&&window.SceneBuilder)window.SceneBuilder.build(d); } },
      { label: '🧠 Deep AI Query',     shortcut: 'Ctrl+D',    action: function(){ var q=prompt('Ask Deep AI:');if(q&&window.LLMBridge)window.LLMBridge.query(q,null,function(r){alert(r.slice(0,500));}); } },
      { label: '---', shortcut: '', action: null },
      { label: '💬 Chat',              shortcut: 'Ctrl+Shift+C', action: function(){ if(window.RoomChat)window.RoomChat.toggle(); } },
      { label: '👥 Users',             shortcut: '',          action: function(){ /* toggle users panel */ } },
      { label: '🏪 Marketplace',       shortcut: '',          action: function(){ if(window.Marketplace){var l=window.Marketplace.getListings();alert(l.length+' scapes in marketplace');} } },
      { label: '---', shortcut: '', action: null },
      { label: '⚡ Performance',       shortcut: '',          action: function(){ if(window.MemoryProfiler){var r=window.MemoryProfiler.getReport();alert('Memory: '+r.current.jsHeap+'MB '+r.status+'\\nScene: '+r.current.sceneObjects+' objects');} } },
    ],
    '❓ Help': [
      { label: '⌨️ Shortcuts',         shortcut: 'Ctrl+/',    action: function(){ showShortcuts(); } },
      { label: '📊 System Status',     shortcut: '',          action: function(){ var s='PID: '+window._lastPid+'\\nModules: 52\\nBots: 6\\nPlayers: '+(document.querySelectorAll('[data-player]').length||'?');alert(s); } },
      { label: '---', shortcut: '', action: null },
      { label: '🔗 GitHub',            shortcut: '',          action: function(){ window.open('https://github.com','_blank'); } },
      { label: '📚 POEM Vault',        shortcut: '',          action: function(){ alert('~/XIBU/work/scapes/POEM-VAULT/'); } },
      { label: '---', shortcut: '', action: null },
      { label: '🌐 About Scapes',      shortcut: '',          action: function(){ alert('World-Tree OS · 52 modules\nMultiplayer 3D collaborative environment\nAI bots · Physics · VR · .scape export\nBuilt by Somnio/Aetherpunk/Sifu Xibu\nPowered by MERLIN_OS'); } },
    ]
  };

  // ═══════════════════════════════════════════
  //  BUILD MENU BAR
  // ═══════════════════════════════════════════
  function buildMenuBar() {
    if (document.getElementById('scape-menu-bar')) return;

    _menuBar = document.createElement('div');
    _menuBar.id = 'scape-menu-bar';
    _menuBar.style.cssText = 
      'position:fixed;top:0;left:0;right:0;height:28px;z-index:99998;' +
      'background:rgba(5,5,10,0.95);border-bottom:1px solid rgba(255,255,255,0.06);' +
      'display:none;align-items:center;padding:0 8px;font-family:monospace;' +
      'backdrop-filter:blur(8px);';

    Object.keys(MENUS).forEach(function(menuName) {
      var menuItem = document.createElement('div');
      menuItem.className = 'scape-menu-item';
      menuItem.textContent = menuName;
      menuItem.style.cssText = 
        'padding:4px 12px;color:#ccc;font-size:9px;cursor:pointer;position:relative;' +
        'border-radius:3px;transition:all 0.1s;white-space:nowrap;user-select:none;';
      menuItem.onmouseenter = function() { 
        menuItem.style.background = 'rgba(113,112,255,0.15)'; 
        menuItem.style.color = '#7170ff';
        showDropdown(menuItem, menuName);
      };
      menuItem.onmouseleave = function(e) {
        menuItem.style.background = 'transparent';
        menuItem.style.color = '#ccc';
        // Don't hide if mouse moved to dropdown
        var dropdown = document.getElementById('scape-dropdown');
        if (dropdown && !dropdown.contains(e.relatedTarget)) {
          hideDropdown();
        }
      };
      _menuBar.appendChild(menuItem);
    });

    // Right-side status
    var status = document.createElement('div');
    status.id = 'scape-menu-status';
    status.style.cssText = 'margin-left:auto;color:#555;font-size:8px;padding:0 10px;';
    status.textContent = '52 modules · 6 bots';
    _menuBar.appendChild(status);

    document.body.appendChild(_menuBar);

    // Shift HUD bar down when menu is visible
    updateHudPosition();
  }

  // ═══════════════════════════════════════════
  //  DROPDOWN
  // ═══════════════════════════════════════════
  function showDropdown(menuItem, menuName) {
    hideDropdown();

    var items = MENUS[menuName];
    if (!items) return;

    var dropdown = document.createElement('div');
    dropdown.id = 'scape-dropdown';
    dropdown.style.cssText = 
      'position:fixed;z-index:99999;background:rgba(5,5,10,0.97);border:1px solid rgba(255,255,255,0.08);' +
      'border-radius:0 0 6px 6px;padding:3px 0;min-width:220px;font-family:monospace;' +
      'box-shadow:0 4px 20px rgba(0,0,0,0.6);';
    dropdown.onmouseleave = function() { hideDropdown(); };

    var rect = menuItem.getBoundingClientRect();
    dropdown.style.left = rect.left + 'px';
    dropdown.style.top = rect.bottom + 'px';

    items.forEach(function(item) {
      if (item.label === '---') {
        var sep = document.createElement('div');
        sep.style.cssText = 'border-top:1px solid rgba(255,255,255,0.04);margin:2px 0;';
        dropdown.appendChild(sep);
        return;
      }

      var row = document.createElement('div');
      row.style.cssText = 
        'display:flex;justify-content:space-between;align-items:center;padding:5px 16px;' +
        'color:#ccc;font-size:9px;cursor:pointer;transition:all 0.08s;';
      row.innerHTML = '<span>' + item.label + '</span>' +
        (item.shortcut ? '<span style="color:#555;font-size:7px;margin-left:16px;">' + item.shortcut + '</span>' : '');

      row.onmouseenter = function() { row.style.background = 'rgba(113,112,255,0.12)'; row.style.color = '#7170ff'; };
      row.onmouseleave = function() { row.style.background = 'transparent'; row.style.color = '#ccc'; };
      row.onclick = function() {
        hideDropdown();
        if (item.action) item.action();
      };

      dropdown.appendChild(row);
    });

    document.body.appendChild(dropdown);
    _openMenu = dropdown;
  }

  function hideDropdown() {
    if (_openMenu) { _openMenu.remove(); _openMenu = null; }
  }

  // ═══════════════════════════════════════════
  //  EDIT MODE — show/hide menu bar
  // ═══════════════════════════════════════════
  function updateMenuVisibility() {
    if (!_menuBar) return;
    var editing = document.body.classList.contains('edit-mode');
    _menuBar.style.display = editing ? 'flex' : 'none';
    updateHudPosition();
  }

  function updateHudPosition() {
    var hud = document.getElementById('room-hud-bar');
    if (hud) {
      hud.style.top = (document.body.classList.contains('edit-mode') ? '34px' : '10px');
    }
    // Shift top-right buttons down in edit mode
    var shift = document.body.classList.contains('edit-mode') ? 30 : 0;
    document.querySelectorAll('#rnd-toolbar button, #bot-props-btn, #coms-btn, #edit-mode-toggle, #visual-settings-btn, #myscape-orb, #scape-export-btn')
      .forEach(function(el) {
        var currentTop = parseInt(el.style.top) || 0;
        if (currentTop < 100) el.style.top = (currentTop + shift) + 'px';
      });
  }

  // ═══════════════════════════════════════════
  //  SHORTCUTS POPUP
  // ═══════════════════════════════════════════
  function showShortcuts() {
    var all = [];
    Object.keys(MENUS).forEach(function(menu) {
      MENUS[menu].forEach(function(item) {
        if (item.shortcut) all.push(item.shortcut + ' — ' + item.label.replace(/[^\w\s]/g,'').trim());
      });
    });
    alert('⌨️ KEYBOARD SHORTCUTS\n\n' + all.join('\n'));
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  buildMenuBar();

  // Watch edit mode changes
  var observer = new MutationObserver(function() {
    updateMenuVisibility();
  });
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

  // Manual check
  setInterval(updateMenuVisibility, 2000);

  // Close dropdown on click outside
  document.addEventListener('click', function(e) {
    if (_openMenu && !_openMenu.contains(e.target) && !e.target.classList.contains('scape-menu-item')) {
      hideDropdown();
    }
  });

  // Keyboard shortcuts from menu
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea,[contenteditable]')) return;
    
    if (e.ctrlKey && e.key === 'h') { e.preventDefault(); if(window.SceneTimeline)window.SceneTimeline.toggle(); }
    if (e.ctrlKey && e.key === 'w' && !e.shiftKey) { e.preventDefault(); if(window.VisualSettings){var v=window.VisualSettings.getSettings();window.VisualSettings.set('wireframe',!v.wireframe);} }
    if (e.ctrlKey && e.key === 't') { e.preventDefault(); if(window.AgentTerminal)window.AgentTerminal.toggle(); }
    if (e.ctrlKey && e.key === 'b') { e.preventDefault(); var d=prompt('AI Build:');if(d&&window.SceneBuilder)window.SceneBuilder.build(d); }
    if (e.ctrlKey && e.key === '/') { e.preventDefault(); showShortcuts(); }
    if (e.ctrlKey && e.shiftKey && e.key === 'I') { e.preventDefault(); if(window.SceneInspector)window.SceneInspector.toggle(); }
    if (e.ctrlKey && e.shiftKey && e.key === 'C') { e.preventDefault(); if(window.RoomChat)window.RoomChat.toggle(); }
  });

  console.log('[Menu] Blender-style menu bar loaded — edit mode only');
})();
