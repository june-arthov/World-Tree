// ═══ CC1: TOP MENU BAR 2.0 — View/Hide all panels, search, checkmarks ═══
// Replaces scattered UI. Everything flows from File·Edit·View·Scape·Bots·Tools·Help
// Submenus with ✓ checkmarks. Search bar to find any command.
// PhD-level: military HUD pattern, F-35 information layering, AEGIS console tree.

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  MENU STRUCTURE — single source of truth
  // ═══════════════════════════════════════════
  var MENU = {
    '📄 File': [
      { id:'save', label:'💾 Save Scape', k:'Ctrl+S', action:function(){if(window.saveRoomScene)window.saveRoomScene();} },
      { id:'export', label:'📦 Export .scape', k:'Ctrl+E', action:function(){if(window.ExportScape)window.ExportScape();} },
      { id:'docs', label:'📄 Generate Docs', k:'', action:function(){if(window.AutoDocs)window.AutoDocs.generate();} },
      '---',
      { id:'screenshot', label:'📸 Screenshot', k:'Ctrl+P', action:function(){var c=document.querySelector('canvas');if(c){var a=document.createElement('a');a.href=c.toDataURL();a.download='scape.png';a.click();}} },
      { id:'share', label:'🔗 Share Scape', k:'', action:function(){if(window.RoomSharing)window.RoomSharing.generateToken();} },
      '---',
      { id:'leave', label:'🚪 Leave Scape', k:'Esc', action:function(){if(window.leaveRoom)window.leaveRoom();} },
      { id:'logout', label:'🔒 Logout', k:'', action:function(){localStorage.removeItem('vps_token');location.reload();} },
    ],
    '✏️ Edit': [
      { id:'undo', label:'⏪ Undo', k:'Ctrl+Z', action:function(){if(window.SceneTimeline)window.SceneTimeline.undo();} },
      { id:'redo', label:'⏩ Redo', k:'Ctrl+Y', action:function(){if(window.SceneTimeline)window.SceneTimeline.redo();} },
      '---',
      { id:'history', label:'📋 History', k:'Ctrl+H', action:function(){if(window.SceneTimeline)window.SceneTimeline.toggle();} },
      { id:'snapshot', label:'📸 Take Snapshot', k:'', action:function(){if(window.SceneTimeline)window.SceneTimeline.snapshot('Manual');} },
      '---',
      { id:'clear', label:'🗑️ Clear Selection', k:'Del', action:function(){if(window.WireframeSelect)window.WireframeSelect.deselect();} },
      { id:'clean-slop', label:'🧹 Clean AI Slop', k:'', action:function(){if(window._inspCleanSlop)window._inspCleanSlop();} },
      '---',
      { id:'prefs', label:'⚙️ Preferences', k:'', action:function(){if(window.VisualSettings)window.VisualSettings.toggle();} },
    ],
    '👁️ View': [
      { id:'v-mode', label:'🔄 Toggle Mode', k:'Tab', action:function(){if(window.ModeController)window.ModeController.toggleMode();} },
      { id:'v-ui-mode', label:'🖱️ UI Interaction Mode', k:'Esc', action:function(){if(window.toggleUIMode)window.toggleUIMode();} },
      { id:'v-focus', label:'🔍 Focus Mode', k:'Shift+F', action:function(){if(window.FocusMode){var p=document.querySelector('.scape-ui:not([style*=\"none\"])');if(p)window.FocusMode.toggle(p);}} },
      '---',
      { id:'v-panels', label:'📊 Panels ▸', submenu:[
        { id:'v-chat', label:'💬 Chat', type:'toggle', get:function(){return window.RoomChat?true:false;}, toggle:function(){if(window.RoomChat)window.RoomChat.toggle();} },
        { id:'v-props', label:'🔧 BOT PROPS', type:'toggle', toggle:function(){if(window.BotProps)window.BotProps.toggle();} },
        { id:'v-coms', label:'📡 COMS', type:'toggle', toggle:function(){if(window.COMS)window.COMS.toggle();} },
        { id:'v-inspector', label:'🔍 Inspector', type:'toggle', toggle:function(){if(window.SceneInspector)window.SceneInspector.toggle();} },
        { id:'v-tree', label:'🌳 Wishing Tree', type:'toggle', toggle:function(){if(window.WishingTree)window._showTreePanel();} },
        { id:'v-deepai', label:'🧠 Deep AI', type:'toggle', toggle:function(){if(window.LLMBridge){var q=prompt('Ask:');if(q)window.LLMBridge.query(q,null,function(r){alert(r);});}} },
        { id:'v-ralph', label:'🎨 Ralph Painter', type:'toggle', toggle:function(){if(window.RalphPainter)window.RalphPainter.activate();} },
        { id:'v-dashboard', label:'📊 Dashboard', type:'toggle', toggle:function(){if(window.Analytics)alert(window.Analytics.getReport());} },
        { id:'v-mindmap', label:'🧠 Mind Map', type:'toggle', toggle:function(){if(window.MindMap)window.MindMap.toggle();} },
        { id:'v-terminal', label:'⚡ Terminal', type:'toggle', toggle:function(){if(window.AgentTerminal)window.AgentTerminal.toggle();} },
      ]},
      { id:'v-hud', label:'🎮 HUD Elements ▸', submenu:[
        { id:'v-hud-chat', label:'💬 Chat button', type:'toggle', toggle:function(){var e=document.getElementById('hud-chat-btn');if(e)e.style.display=e.style.display==='none'?'':'none';} },
        { id:'v-hud-users', label:'👥 Users button', type:'toggle', toggle:function(){var e=document.getElementById('hud-users-btn');if(e)e.style.display=e.style.display==='none'?'':'none';} },
        { id:'v-hud-mode', label:'👤 Mode indicator', type:'toggle', toggle:function(){var e=document.getElementById('mode-indicator');if(e)e.style.display=e.style.display==='none'?'':'none';} },
        { id:'v-hud-fps', label:'📊 FPS counter', type:'toggle', toggle:function(){var e=document.getElementById('fps-counter');if(e)e.style.display=e.style.display==='none'?'':'none';} },
        { id:'v-hud-clean', label:'🧹 Clean Slate', type:'toggle', toggle:function(){var e=document.getElementById('clean-slate-hud');if(e)e.remove();else if(window.CleanSlate)window.CleanSlate.apply();} },
      ]},
      { id:'v-effects', label:'✨ Visual Effects ▸', submenu:[
        { id:'v-fx-bloom', label:'💫 Bloom', type:'toggle', toggle:function(){if(window.VisualSettings){var s=window.VisualSettings.getSettings();window.VisualSettings.set('bloom',!s.bloom);}} },
        { id:'v-fx-wire', label:'🔲 Wireframe', k:'Ctrl+W', type:'toggle', toggle:function(){if(window.VisualSettings){var s=window.VisualSettings.getSettings();window.VisualSettings.set('wireframe',!s.wireframe);}} },
        { id:'v-fx-scanlines', label:'📺 Scanlines', type:'toggle', toggle:function(){var e=document.getElementById('scifi-theme');if(e)e.disabled=!e.disabled;} },
        { id:'v-fx-gaussian', label:'🔮 Gaussian Overlay', type:'toggle', toggle:function(){if(window.WebGPURenderer)window.WebGPURenderer.toggle();} },
      ]},
      '---',
      { id:'v-world', label:'🌍 World Elements ▸', submenu:[
        { id:'v-floor', label:'⬜ Floor', type:'toggle', get:function(){return window.FloorSystem?window.FloorSystem._settings.visible:false;}, toggle:function(){if(window.FloorSystem)window.FloorSystem.setVisible(!window.FloorSystem._settings.visible);} },
        { id:'v-grid', label:'📏 Grid', type:'toggle', get:function(){return window.FloorSystem?window.FloorSystem._settings.gridVisible:false;}, toggle:function(){if(window.FloorSystem)window.FloorSystem.setGridVisible(!window.FloorSystem._settings.gridVisible);} },
        { id:'v-sky', label:'🌤️ Sky', type:'toggle', toggle:function(){if(window.SkySystem)window.SkySystem._active=!window.SkySystem._active;} },
        { id:'v-bots-vis', label:'🤖 Bots', type:'toggle', toggle:function(){if(window.FloorSystem&&window.FloorSystem._visualFloor){var v=!window.FloorSystem._visualFloor.visible;window.FloorSystem._visualFloor.visible=v;} } },
        { id:'v-portals', label:'🚪 Portals', type:'toggle', toggle:function(){if(typeof builderScene==='undefined')return;builderScene.traverse(function(o){if(o.userData&&o.userData.isPortal)o.visible=!o.visible;});} },
      ]},
    ],
    '🤖 Bots': [
      { id:'bot-percy', label:'🐝 Percy', action:function(){if(window.BotProps)window.BotProps.open('percy');} },
      { id:'bot-drxr', label:'⚙️ Dr XR', action:function(){if(window.BotProps)window.BotProps.open('drxr');} },
      { id:'bot-alethia', label:'🔥 Alethia', action:function(){if(window.BotProps)window.BotProps.open('alethia');} },
      { id:'bot-watcher', label:'👁️ Watcher', action:function(){if(window.BotProps)window.BotProps.open('watcher');} },
      '---',
      { id:'bot-all-props', label:'🔧 All BOT PROPS', action:function(){if(window.BotProps)window.BotProps.toggle();} },
      { id:'bot-coms', label:'📡 All COMS', action:function(){if(window.COMS)window.COMS.toggle();} },
      { id:'bot-jellybeans', label:'🍬 Jellybeans', action:function(){if(window.BotProps){window.BotProps.toggle();} } },
      '---',
      { id:'bot-travel', label:'🚪 Send Traveling', action:function(){if(window.CrossScapeTravel)window.CrossScapeTravel.sendBot('percy','devroom');} },
      { id:'bot-evolve', label:'🌱 Dreamseed Stats', action:function(){if(window.DreamseedEvolution){var s=window.DreamseedEvolution.getStats('percy');alert('🐝 L'+s.level+' '+s.interactions+' interactions');}} },
    ],
    '🔧 Tools': [
      { id:'tool-terminal', label:'⚡ Agent Terminal', k:'Ctrl+T', action:function(){if(window.AgentTerminal)window.AgentTerminal.toggle();} },
      { id:'tool-build', label:'🤖 AI Build', k:'Ctrl+B', action:function(){var d=prompt('Build:');if(d&&window.SceneBuilder)window.SceneBuilder.build(d);} },
      { id:'tool-deepai', label:'🧠 Deep AI Query', action:function(){var q=prompt('Ask:');if(q&&window.LLMBridge)window.LLMBridge.query(q,null,function(r){alert(r.slice(0,500));});} },
      '---',
      { id:'tool-terrain', label:'⛰️ Generate Terrain', action:function(){if(window.TerrainGen)window.TerrainGen.generate({});} },
      { id:'tool-portal', label:'🚪 Place Portal', action:function(){if(window.SpawnPortal&&typeof builderCamera!=='undefined')window.SpawnPortal(builderCamera.position.clone().add(new THREE.Vector3(0,0,-3)),'new-scape',0x7170ff);} },
      { id:'tool-clean', label:'🧹 Clean Slop', action:function(){if(window._inspCleanSlop)window._inspCleanSlop();} },
      '---',
      { id:'tool-morton', label:'🔢 Morton Stats', action:function(){if(window.MortonIndex){var s=window.MortonIndex.getStats();alert(s.total+' nodes');}} },
      { id:'tool-tau', label:'🌀 Tau Timeline', action:function(){if(window.TauTimeline)window.TauTimeline.play();} },
      { id:'tool-cloud', label:'☁️ Cloud Awareness', action:function(){if(window.CloudAwareness){var h=window.CloudAwareness.getHotMortons(1);alert(h.length+' hot');}} },
      '---',
      { id:'tool-export', label:'📄 Export Docs', action:function(){if(window.AutoDocs)window.AutoDocs.generate();} },
      { id:'tool-dreamball', label:'🔮 Dreamball View', action:function(){if(window.ContextRouter)window.ContextRouter.goToDreamball();} },
    ],
    '❓ Help': [
      { id:'help-shortcuts', label:'⌨️ Shortcuts', k:'Ctrl+/', action:function(){showShortcuts();} },
      { id:'help-status', label:'📊 System Status', action:function(){if(window.Analytics)alert(window.Analytics.getReport());} },
      '---',
      { id:'help-about', label:'🌐 About', action:function(){alert('World-Tree OS · 78 modules\nMultiplayer 3D Scapes\nDreamfield Substrate\nBuilt by Sifu Xibu · Powered by MERLIN_OS');} },
    ],
  };

  // ═══════════════════════════════════════════
  //  BUILD MENU BAR
  // ═══════════════════════════════════════════
  var _bar = null, _openMenu = null, _searchOpen = false;

  function build() {
    if (document.getElementById('cc1-menu-bar')) return;

    var bar = document.createElement('div');
    bar.id = 'cc1-menu-bar';
    bar.style.cssText = 
      'position:fixed;top:0;left:0;right:0;height:30px;z-index:100000;' +
      'background:rgba(5,5,10,0.95);border-bottom:1px solid rgba(255,255,255,0.06);' +
      'display:flex;align-items:center;padding:0 6px;font-family:monospace;' +
      'backdrop-filter:blur(6px);';

    // Menu items
    Object.keys(MENU).forEach(function(name) {
      var item = document.createElement('div');
      item.textContent = name;
      item.style.cssText = 'padding:4px 10px;color:#ccc;font-size:9px;cursor:pointer;border-radius:3px;transition:all 0.1s;white-space:nowrap;user-select:none;';
      item.onmouseenter = function() { item.style.background='rgba(113,112,255,0.15)'; item.style.color='#7170ff'; showDropdown(item, name); };
      item.onmouseleave = function(e) { item.style.background='transparent'; item.style.color='#ccc'; };
      bar.appendChild(item);
    });

    // Search button
    var search = document.createElement('button');
    search.textContent = '🔍 Find...';
    search.style.cssText = 'margin-left:auto;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);color:#555;border-radius:4px;padding:3px 10px;cursor:pointer;font-size:8px;font-family:monospace;';
    search.onclick = showSearch;
    bar.appendChild(search);

    // Status
    var status = document.createElement('span');
    status.id = 'cc1-status';
    status.style.cssText = 'color:#555;font-size:7px;padding:0 8px;';
    status.textContent = '78 modules';
    bar.appendChild(status);

    document.body.appendChild(bar);
    _bar = bar;

    // Hide old menu bar if exists
    var old = document.getElementById('scape-menu-bar');
    if (old) old.style.display = 'none';
  }

  // ═══════════════════════════════════════════
  //  DROPDOWN
  // ═══════════════════════════════════════════
  function showDropdown(parent, menuName) {
    hideDropdown();
    var items = MENU[menuName];
    if (!items) return;

    var dd = document.createElement('div');
    dd.style.cssText = 'position:fixed;z-index:100001;background:rgba(5,5,10,0.97);border:1px solid rgba(255,255,255,0.08);border-radius:0 0 6px 6px;padding:3px 0;min-width:240px;font-family:monospace;box-shadow:0 4px 20px rgba(0,0,0,0.6);';
    dd.id = 'cc1-dropdown';

    var rect = parent.getBoundingClientRect();
    dd.style.left = rect.left + 'px';
    dd.style.top = rect.bottom + 'px';

    items.forEach(function(item) {
      if (item === '---') { var s=document.createElement('div');s.style.cssText='border-top:1px solid rgba(255,255,255,0.04);margin:2px 0;';dd.appendChild(s);return; }

      var row = document.createElement('div');
      
      // Checkmark for toggle items
      var checked = item.type === 'toggle' && item.get ? item.get() : false;
      
      row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:5px 14px;color:#ccc;font-size:9px;cursor:pointer;transition:all 0.08s;';
      row.innerHTML = '<span>' + (checked ? '✓ ' : '  ') + item.label + '</span>' +
        (item.k ? '<span style="color:#555;font-size:7px;">' + item.k + '</span>' : 
         item.submenu ? '<span style="color:#555;">▶</span>' : '');

      row.onmouseenter = function() { row.style.background='rgba(113,112,255,0.12)'; row.style.color='#7170ff'; };
      row.onmouseleave = function() { row.style.background='transparent'; row.style.color='#ccc'; };

      row.onclick = function() {
        hideDropdown();
        if (item.type === 'toggle' && item.toggle) { item.toggle(); return; }
        if (item.action) item.action();
        if (item.submenu) showSubmenu(row, item.submenu);
      };

      // Submenu on hover
      if (item.submenu) {
        row.onmouseenter = function() { row.style.background='rgba(113,112,255,0.12)'; row.style.color='#7170ff'; showSubmenu(row, item.submenu); };
      }

      dd.appendChild(row);
    });

    document.body.appendChild(dd);
    _openMenu = dd;
  }

  function showSubmenu(parent, items) {
    var existing = document.getElementById('cc1-submenu');
    if (existing) existing.remove();

    var sm = document.createElement('div');
    sm.id = 'cc1-submenu';
    sm.style.cssText = 'position:fixed;z-index:100002;background:rgba(5,5,10,0.97);border:1px solid rgba(255,255,255,0.08);border-radius:6px;padding:3px 0;min-width:200px;font-family:monospace;box-shadow:0 4px 20px rgba(0,0,0,0.6);';

    var prect = parent.getBoundingClientRect();
    sm.style.left = (prect.right + 4) + 'px';
    sm.style.top = (prect.top - 4) + 'px';

    items.forEach(function(item) {
      var row = document.createElement('div');
      
      var checked = item.type === 'toggle' && item.get ? item.get() : false;
      
      row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:4px 14px;color:#ccc;font-size:8px;cursor:pointer;transition:all 0.08s;';
      row.innerHTML = '<span>' + (checked ? '☑ ' : '☐ ') + item.label + '</span>' +
        (item.k ? '<span style="color:#555;font-size:7px;">' + item.k + '</span>' : '');

      row.onmouseenter = function() { row.style.background='rgba(113,112,255,0.12)'; row.style.color='#7170ff'; };
      row.onmouseleave = function() { row.style.background='transparent'; row.style.color='#ccc'; };
      row.onclick = function(e) { e.stopPropagation(); if (item.type==='toggle'&&item.toggle) item.toggle(); else if (item.action) item.action(); };
      sm.appendChild(row);
    });

    document.body.appendChild(sm);

    sm.onmouseleave = function() { sm.remove(); };
  }

  function hideDropdown() {
    if (_openMenu) { _openMenu.remove(); _openMenu = null; }
    var sm = document.getElementById('cc1-submenu');
    if (sm) sm.remove();
  }

  // ═══════════════════════════════════════════
  //  SEARCH
  // ═══════════════════════════════════════════
  function showSearch() {
    hideDropdown();
    var existing = document.getElementById('cc1-search');
    if (existing) { existing.remove(); return; }

    var panel = document.createElement('div');
    panel.id = 'cc1-search';
    panel.style.cssText = 'position:fixed;top:34px;left:50%;transform:translateX(-50%);z-index:100003;width:400px;background:rgba(5,5,10,0.97);border:1px solid rgba(113,112,255,0.2);border-radius:0 0 8px 8px;padding:8px;font-family:monospace;box-shadow:0 8px 32px rgba(0,0,0,0.8);';

    var input = document.createElement('input');
    input.className = 'scape-input';
    input.placeholder = '🔍 Search all commands... (type to filter)';
    input.style.cssText = 'width:100%;margin-bottom:6px;';
    panel.appendChild(input);

    var results = document.createElement('div');
    results.style.cssText = 'max-height:300px;overflow-y:auto;';
    panel.appendChild(results);

    input.oninput = function() {
      var q = input.value.toLowerCase();
      if (!q) { results.innerHTML = '<div style="color:#555;text-align:center;padding:10px;font-size:8px;">Type to search all menus</div>'; return; }

      var found = [];
      Object.keys(MENU).forEach(function(menuName) {
        MENU[menuName].forEach(function(item) {
          if (typeof item === 'string') return;
          var l = item.label.toLowerCase();
          if (l.indexOf(q) >= 0) found.push({menu:menuName,item:item});
          // Also search submenus
          if (item.submenu) {
            item.submenu.forEach(function(sub) {
              if (sub.label.toLowerCase().indexOf(q) >= 0) found.push({menu:menuName + ' ▸ ' + item.label, item:sub});
            });
          }
        });
      });

      results.innerHTML = found.slice(0,10).map(function(f) {
        return '<div style="padding:4px 8px;color:#ccc;font-size:9px;cursor:pointer;display:flex;justify-content:space-between;" ' +
          'onmouseenter="this.style.background=\'rgba(113,112,255,0.12)\'" onmouseleave="this.style.background=\'transparent\'" ' +
          'onclick="document.getElementById(\'cc1-search\').remove();">' +
          '<span>' + f.item.label + '</span><span style="color:#555;font-size:7px;">' + f.menu + '</span></div>';
      }).join('') || '<div style="color:#555;text-align:center;padding:10px;">No results</div>';
    };

    input.focus();
    document.body.appendChild(panel);
    panel.addEventListener('click',function(e){if(e.target===panel)panel.remove();});
  }

  function showShortcuts() {
    var all = [];
    Object.keys(MENU).forEach(function(m) {
      MENU[m].forEach(function(item) {
        if (typeof item !== 'string' && item.k) all.push(item.k + ' — ' + item.label);
      });
    });
    alert('⌨️ KEYBOARD SHORTCUTS\n\n' + all.join('\n'));
  }

  // Close on click outside
  document.addEventListener('click', function(e) {
    if (_openMenu && !_openMenu.contains(e.target) && !e.target.closest('#cc1-menu-bar')) hideDropdown();
  });

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(build, 1000); });
  } else { setTimeout(build, 800); }

  window.CC1Menu = { show: showSearch };
  console.log('[CC1] Menu Bar 2.0 loaded — View/Hide for all 78 modules');
})();
