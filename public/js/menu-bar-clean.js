// ═══ MENU BAR RESTORED — Clean, no duplicates, one entry point ═══
// File·Edit·View·Bots·Tools·Help. HEVEN Layer 3: Structure.
// All functions wired to existing modules. No experimental fluff.

(function() {
  'use strict';

  var MENU = {
    '📄 File': [
      { label:'💾 Save', k:'Ctrl+S', fn:function(){if(window.saveRoomScene)window.saveRoomScene();} },
      { label:'📦 Export .scape', k:'Ctrl+E', fn:function(){if(window.ExportScape)window.ExportScape();} },
      { label:'📸 Screenshot', k:'Ctrl+P', fn:function(){var c=document.querySelector('canvas');if(c){var a=document.createElement('a');a.href=c.toDataURL();a.download='scape.png';a.click();}} },
      { label:'---', fn:null },
      { label:'🚪 Leave Scape', fn:function(){if(window.leaveRoom)window.leaveRoom();} },
      { label:'🔒 Logout', fn:function(){localStorage.removeItem('vps_token');location.reload();} },
    ],
    '✏️ Edit': [
      { label:'⏪ Undo', k:'Ctrl+Z', fn:function(){if(window.SceneTimeline)window.SceneTimeline.undo();} },
      { label:'⏩ Redo', k:'Ctrl+Y', fn:function(){if(window.SceneTimeline)window.SceneTimeline.redo();} },
      { label:'---', fn:null },
      { label:'📋 History', k:'Ctrl+H', fn:function(){if(window.SceneTimeline)window.SceneTimeline.toggle();} },
      { label:'🧹 Clean AI Slop', fn:function(){if(window._inspCleanSlop)window._inspCleanSlop();} },
    ],
    '👁️ View': [
      { label:'🔄 Toggle Mode', k:'Tab', fn:function(){if(window.ModeController)window.ModeController.toggleMode();} },
      { label:'🔍 Focus Mode', k:'Shift+F', fn:function(){if(window.FocusMode){var p=document.querySelector('.scape-ui:not([style*=\"none\"])');if(p)window.FocusMode.toggle(p);}} },
      { label:'---', fn:null },
      { label:'💬 Chat', type:'toggle', get:function(){var e=document.getElementById('room-chat-panel');return e&&e.style.display!=='none';}, fn:function(){if(window.RoomChat)window.RoomChat.toggle();} },
      { label:'🔍 Inspector', type:'toggle', fn:function(){if(window.SceneInspector)window.SceneInspector.toggle();} },
      { label:'🌳 Wishing Tree', type:'toggle', fn:function(){if(window.WishingTree)window._showTreePanel?window._showTreePanel():null;} },
      { label:'🎨 Ralph', type:'toggle', fn:function(){if(window.RalphPainter)window.RalphPainter.activate();} },
      { label:'⚡ Terminal', type:'toggle', fn:function(){if(window.AgentTerminal)window.AgentTerminal.toggle();} },
      { label:'---', fn:null },
      { label:'⬜ Floor', type:'toggle', get:function(){return window.FloorSystem?window.FloorSystem._settings.visible:false;}, fn:function(){if(window.FloorSystem)window.FloorSystem.setVisible(!window.FloorSystem._settings.visible);} },
      { label:'📏 Grid', type:'toggle', fn:function(){if(window.FloorSystem)window.FloorSystem.setGridVisible(!window.FloorSystem._settings.gridVisible);} },
      { label:'🔲 Wireframe', type:'toggle', fn:function(){if(window.VisualSettings){var s=window.VisualSettings.getSettings();window.VisualSettings.set('wireframe',!s.wireframe);}} },
    ],
    '🤖 Bots': [
      { label:'🐝 Percy', fn:function(){if(window.BotProps)window.BotProps.open('percy');} },
      { label:'⚙️ Dr XR', fn:function(){if(window.BotProps)window.BotProps.open('drxr');} },
      { label:'🔥 Alethia', fn:function(){if(window.BotProps)window.BotProps.open('alethia');} },
      { label:'👁️ Watcher', fn:function(){if(window.BotProps)window.BotProps.open('watcher');} },
      { label:'---', fn:null },
      { label:'🔧 All BOT PROPS', fn:function(){if(window.BotProps)window.BotProps.toggle();} },
      { label:'📡 COMS', fn:function(){if(window.COMS)window.COMS.toggle();} },
      { label:'🍬 Jellybeans', fn:function(){if(window.BotProps){window.BotProps.toggle();}} },
    ],
    '🔧 Tools': [
      { label:'🤖 AI Build', k:'Ctrl+B', fn:function(){var d=prompt('Build:');if(d&&window.SceneBuilder)window.SceneBuilder.build(d);} },
      { label:'🕊️ Deep AI', fn:function(){var q=prompt('Ask:');if(q&&window.LLMBridge)window.LLMBridge.query(q,null,function(r){alert(r.slice(0,500));});} },
      { label:'---', fn:null },
      { label:'⛰️ Generate Terrain', fn:function(){if(window.TerrainGen)window.TerrainGen.generate({});} },
      { label:'🚪 Place Portal', fn:function(){if(window.SpawnPortal&&typeof builderCamera!=='undefined')window.SpawnPortal(builderCamera.position.clone().add(new THREE.Vector3(0,0,-3)),'portal',0x7170ff);} },
      { label:'---', fn:null },
      { label:'🔢 Morton', fn:function(){if(window.MortonIndex){var s=window.MortonIndex.getStats();alert(s.total+' nodes');}} },
      { label:'🌀 Tau', fn:function(){if(window.TauTimeline)window.TauTimeline.play();} },
      { label:'☁️ Cloud', fn:function(){if(window.CloudAwareness){var h=window.CloudAwareness.getHotMortons(1);alert(h.length+' hot');}} },
      { label:'⚡ WebGPU', fn:function(){if(window.WebGPUPipeline){if(window.WebGPUPipeline.isActive())window.WebGPUPipeline.deactivate();else window.WebGPUPipeline.activate();}} },
      { label:'---', fn:null },
      { label:'📄 Generate Docs', fn:function(){if(window.AutoDocs)window.AutoDocs.generate();} },
      { label:'🔮 Dreamball View', fn:function(){if(window.ContextRouter)window.ContextRouter.goToDreamball();} },
    ],
    '❓ Help': [
      { label:'⌨️ Shortcuts', fn:function(){alert('Tab: Toggle Mode | Ctrl+Z: Undo | Ctrl+`: Command | Ctrl+N: Nodes | Esc: UI Mode');} },
      { label:'📊 System Status', fn:function(){if(window.HEVEN)alert(window.HEVEN.report());} },
      { label:'🌐 About', fn:function(){alert('World-Tree OS · scape sovrians-box\nDreamfield Substrate · HEVEN Protocol\nBuilt by Sifu Xibu · Powered by MERLIN_OS');} },
    ],
  };

  var _open = null;

  function build() {
    if (document.getElementById('scape-menu-bar')) return;
    
    var bar = document.createElement('div');
    bar.id = 'scape-menu-bar';
    bar.style.cssText = 
      'position:fixed;top:0;left:0;right:0;height:28px;z-index:100000;' +
      'display:none;align-items:center;padding:0 4px;' +
      'background:rgba(5,5,10,0.95);border-bottom:1px solid rgba(255,255,255,0.05);' +
      'font-family:monospace;backdrop-filter:blur(4px);';

    Object.keys(MENU).forEach(function(name) {
      var item = document.createElement('span');
      item.textContent = name;
      item.style.cssText = 'padding:3px 8px;color:#aaa;font-size:9px;cursor:pointer;border-radius:3px;user-select:none;';
      item.onmouseenter = function() { item.style.background='rgba(113,112,255,0.12)'; item.style.color='#ccc'; showDropdown(name, item); };
      item.onclick = item.onmouseenter;
      bar.appendChild(item);
    });

    // HEVEN status indicator
    var status = document.createElement('span');
    status.id = 'menu-status';
    status.style.cssText = 'margin-left:auto;color:#00ffff55;font-size:7px;padding:0 8px;';
    bar.appendChild(status);

    document.body.appendChild(bar);
    console.log('[Menu] Restored —', Object.keys(MENU).length, 'menus, all wired');
  }

  function showDropdown(menuName, el) {
    hideDropdown();
    var items = MENU[menuName];
    if (!items) return;

    var dd = document.createElement('div');
    dd.id = 'menu-dropdown';
    dd.style.cssText = 
      'position:fixed;z-index:100001;background:rgba(5,5,10,0.98);border:1px solid rgba(255,255,255,0.06);' +
      'border-radius:0 0 6px 6px;padding:4px 0;min-width:220px;font-family:monospace;box-shadow:0 4px 20px rgba(0,0,0,0.6);';

    var rect = el.getBoundingClientRect();
    dd.style.left = rect.left + 'px';
    dd.style.top = rect.bottom + 'px';

    items.forEach(function(item) {
      if (item.label === '---') {
        var sep = document.createElement('div');
        sep.style.cssText = 'border-top:1px solid rgba(255,255,255,0.04);margin:3px 0;';
        dd.appendChild(sep);
        return;
      }

      var row = document.createElement('div');
      var checked = item.type === 'toggle' && item.get ? item.get() : false;
      
      row.style.cssText = 
        'display:flex;justify-content:space-between;align-items:center;padding:5px 12px;color:#ccc;font-size:9px;' +
        'cursor:pointer;transition:all 0.08s;';
      row.innerHTML = '<span>' + (checked ? '✓ ' : '  ') + item.label + '</span>' +
        (item.k ? '<span style="color:#555;font-size:7px;">' + item.k + '</span>' : '');

      row.onmouseenter = function() { row.style.background='rgba(113,112,255,0.1)'; row.style.color='#7170ff'; };
      row.onmouseleave = function() { row.style.background='transparent'; row.style.color='#ccc'; };
      
      row.onclick = function() {
        hideDropdown();
        if (item.type === 'toggle' && item.fn) { item.fn(); return; }
        if (item.fn) item.fn();
      };

      dd.appendChild(row);
    });

    document.body.appendChild(dd);
    _open = dd;
  }

  function hideDropdown() {
    if (_open) { _open.remove(); _open = null; }
  }

  document.addEventListener('click', function(e) {
    if (_open && !_open.contains(e.target) && !e.target.closest('#scape-menu-bar')) hideDropdown();
  });

  // Show/hide on edit mode
  setInterval(function() {
    var bar = document.getElementById('scape-menu-bar');
    if (!bar) return;
    var editing = document.body.classList.contains('edit-mode');
var editing = document.body.classList.contains("edit-mode"); var lucid = document.body.classList.contains("lucid-mode"); bar.style.display = (editing || lucid) ? "flex" : "none";

    
    // Update HEVEN status
    var st = document.getElementById('menu-status');
    if (st && window.HEVEN) { 
      var m = window.HEVEN._lastMetrics();
      if (m) st.textContent = 'FPS:' + m.fps + ' | MOD:' + document.querySelectorAll('script[src*="/js/"]').length;
    }
  }, 2000);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(build, 500); });
  } else { setTimeout(build, 300); }

  console.log('[Menu] Menu bar module loaded — appears in edit mode');
})();
