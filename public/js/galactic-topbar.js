// ═══ GALACTIC TOP BAR — Unified HUDL header for xibudojo ═══
// Absorbs: menu-bar, rnd-toolbar, room-hud-bar, task-status-bar, ui-mode-toggle, wishlist
// Linear-dark theme · 6 pull-down menus · Voice · Screen Share · Media · Treasure Chest · Wishing Tree

(function() {
  'use strict';

  var _bar = null, _openMenu = null, _taskState = 'idle';

  // ═══════════════════════════════════════════
  //  MENU STRUCTURE
  // ═══════════════════════════════════════════
  var MENUS = {
    'File': [
      { label: '💾 Save Scape',       key: 'Ctrl+S', action: function(){ if(window.saveRoomScene)window.saveRoomScene(); else alert('Join a room first'); } },
      { label: '📦 Export .scape',    key: 'Ctrl+E', action: function(){ if(window.exportScape)window.exportScape(); else alert('Export not available'); } },
      { label: '📂 Import .scape',    key: '',       action: function(){ document.getElementById('upload-panel-toggle')?.click(); } },
      { label: '📸 Screenshot',       key: 'Ctrl+P', action: function(){ var c=document.querySelector('canvas'); if(c){var a=document.createElement('a');a.href=c.toDataURL();a.download='scape-'+Date.now()+'.png';a.click();} } },
      { sep: true },
      { label: '🚪 Leave Scape',      key: '',       action: function(){ if(window.leaveRoom)window.leaveRoom(); } },
      { label: '🔒 Logout',           key: '',       action: function(){ localStorage.removeItem('vps_token'); location.reload(); } },
    ],
    'Edit': [
      { label: '⏪ Undo',              key: 'Ctrl+Z', action: function(){ if(window.SceneTimeline)SceneTimeline.undo(); } },
      { label: '⏩ Redo',              key: 'Ctrl+Y', action: function(){ if(window.SceneTimeline)SceneTimeline.redo(); } },
      { label: '📋 History',          key: 'Ctrl+H', action: function(){ if(window.SceneTimeline)SceneTimeline.toggle(); } },
      { sep: true },
      { label: '🔍 Scene Inspector',  key: '',       action: function(){ if(window.SceneInspector)SceneInspector.showPanel(); } },
      { label: '🧹 Clean Slop',       key: '',       action: function(){ if(window._slopCheck)_slopCheck.clean(); else alert('Slop checker not loaded'); } },
      { label: '🎯 Focus Mode',       key: 'Ctrl+F', action: function(){ if(window.toggleFocusMode)window.toggleFocusMode(); } },
    ],
    'View': [
      { label: '🖥 Toggle UI Mode',    key: 'Esc',   action: function(){ if(window.setUIMode)window.setUIMode(!window._uiMode); } },
      { label: '🗺 Floor Object Map',  key: '',       action: function(){ if(window.FloorMap)FloorMap.toggle(); } },
      { label: '📐 Grid Overlay',      key: '',       action: function(){ if(window.FloorSystem)FloorSystem.toggleGrid(); } },
      { label: '✨ Effects Panel',     key: '',       action: function(){ if(window._hudl){_hudl.tab('effects');_hudl.build();} } },
      { sep: true },
      { label: '🌙 Theme: Linear Dark', key: '',      action: function(){ alert('Theme locked: #08090a · #7170ff · JetBrains Mono'); } },
      { label: '📷 Camera: Orbit',     key: '',       action: function(){ if(window._hudl){_hudl.tab('camera');_hudl.build();} } },
    ],
    'Tools': [
      { label: '🎤 Voice Chat',        key: '',       action: function(){ if(window.toggleVoice)window.toggleVoice(); else alert('Voice chat: click mic button in room'); } },
      { label: '🎥 Share Screen',      key: '',       action: function(){ shareScreen(); } },
      { label: '📁 Upload Media',      key: 'Ctrl+U', action: function(){ document.getElementById('upload-panel-toggle')?.click(); } },
      { sep: true },
      { label: '💎 Treasure Chest',    key: '',       action: function(){ openTreasureChest(); } },
      { label: '🧠 Bot Memory (S9)',   key: '',       action: function(){ if(window._s9panel)_s9panel(); else alert('Bot Memory: join a room with NPCs'); } },
      { label: '📊 Perf Suite',        key: '',       action: function(){ if(window.PerfSuite)PerfSuite.showPanel(); } },
    ],
    'Share': [
      { label: '🔗 Share Scape Link',  key: '',       action: function(){ if(window.RoomSharing)RoomSharing.generateToken(); else copyRoomLink(); } },
      { label: '📋 Copy Room Code',    key: '',       action: function(){ copyRoomCode(); } },
      { label: '🌐 Publish to Hive',   key: '',       action: function(){ alert('Hive publishing: save scape first, then publish from MyScape'); } },
      { sep: true },
      { label: '⭐ Wishlist Pipeline',  key: '',       action: function(){ if(window.WishlistPipeline)WishlistPipeline.show(); } },
    ],
    'Wishing Tree': [
      { label: '⭐ Drop Wish Coin',     key: '',       action: function(){ dropWishCoin(); } },
      { label: '📜 View Wishes',        key: '',       action: function(){ if(window.WishlistPipeline)WishlistPipeline.show(); } },
      { label: '🔮 Oracle (Alethia)',   key: '',       action: function(){ if(window._alethiaOracle)window._alethiaOracle(); else alert('Alethia oracle: type @alethia in room chat'); } },
      { label: '🌱 Dreamseed Registry', key: '',       action: function(){ var el=document.getElementById('dreamseed-panel'); if(el)el.style.display=el.style.display==='none'?'block':'none'; } },
    ],
  };

  // ═══════════════════════════════════════════
  //  BUILD TOP BAR
  // ═══════════════════════════════════════════
  function build() {
    if (document.getElementById('galactic-topbar')) return;
    injectCSS();

    _bar = document.createElement('div');
    _bar.id = 'galactic-topbar';
    _bar.innerHTML = [
      // ── Left: menu items ──
      '<div class="gt-left">',
      '<span class="gt-brand" onclick="window._hudl&&_hudl.toggle()" title="Toggle HUDL">◆</span>',
      Object.keys(MENUS).map(function(name) {
        return '<span class="gt-menu-item" data-menu="' + name + '">' + name + '</span>';
      }).join(''),
      '</div>',

      // ── Center: task status ──
      '<div class="gt-center">',
      '<span class="gt-task" id="gt-task">○ idle</span>',
      '</div>',

      // ── Right: quick actions + user ──
      '<div class="gt-right">',
      '<button class="gt-btn" onclick="' + (typeof toggleVoice !== 'undefined' ? 'toggleVoice()' : 'alert(\"Join a room for voice chat\")') + '" title="Voice Chat">🎤</button>',
      '<button class="gt-btn" onclick="shareScreen()" title="Share Screen">🎥</button>',
      '<button class="gt-btn" onclick="document.getElementById(\'upload-panel-toggle\')?.click()" title="Upload Media">📁</button>',
      '<button class="gt-btn" onclick="openTreasureChest()" title="Treasure Chest">💎</button>',
      '<button class="gt-btn" onclick="dropWishCoin()" title="Wishing Tree">⭐</button>',
      '<span class="gt-sep">|</span>',
      '<span class="gt-user" id="gt-user">👤</span>',
      '</div>',
    ].join('');

    document.body.insertBefore(_bar, document.body.firstChild);
    wireEvents();
    updateTaskBar();
    updateUserDisplay();
    console.log('[TopBar] Galactic top bar mounted — 6 menus, voice, screen share, media, chest, wishing tree');
  }

  // ═══════════════════════════════════════════
  //  CSS
  // ═══════════════════════════════════════════
  function injectCSS() {
    if (document.getElementById('gt-css')) return;
    var css = document.createElement('style'); css.id = 'gt-css';
    css.textContent = [
      '#galactic-topbar { position:fixed; top:0; left:0; right:0; height:34px; z-index:100000;',
      '  background:rgba(8,9,10,0.97); border-bottom:1px solid rgba(255,255,255,0.06);',
      '  display:flex; align-items:center; padding:0 10px; gap:0;',
      '  font-family:"JetBrains Mono",monospace; font-size:10px; color:#f7f8f8;',
      '  backdrop-filter:blur(8px); user-select:none; }',
      '#galactic-topbar .gt-left { display:flex; align-items:center; gap:2px; flex:1; }',
      '#galactic-topbar .gt-center { display:flex; align-items:center; justify-content:center; min-width:120px; }',
      '#galactic-topbar .gt-right { display:flex; align-items:center; gap:4px; }',
      '#galactic-topbar .gt-brand { color:#7170ff; font-weight:700; font-size:12px; cursor:pointer; padding:0 6px; letter-spacing:1px; }',
      '#galactic-topbar .gt-brand:hover { color:#8882ff; }',
      '#galactic-topbar .gt-menu-item { padding:6px 10px; cursor:pointer; color:#6b7280; border-radius:4px; transition:all 0.12s; }',
      '#galactic-topbar .gt-menu-item:hover { color:#f7f8f8; background:rgba(255,255,255,0.04); }',
      '#galactic-topbar .gt-menu-item.open { color:#7170ff; background:rgba(113,112,255,0.08); }',
      '#galactic-topbar .gt-btn { background:none; border:none; color:#6b7280; cursor:pointer; font-size:13px; padding:4px 6px; border-radius:4px; transition:all 0.12s; }',
      '#galactic-topbar .gt-btn:hover { color:#f7f8f8; background:rgba(255,255,255,0.04); }',
      '#galactic-topbar .gt-sep { color:rgba(255,255,255,0.06); margin:0 4px; }',
      '#galactic-topbar .gt-user { color:#7170ff; font-size:10px; cursor:pointer; }',
      '#galactic-topbar .gt-task { font-size:9px; color:#4a505c; }',
      '#galactic-topbar .gt-task.thinking { color:#d4af37; }',
      '#galactic-topbar .gt-task.doing { color:#7170ff; }',
      '#galactic-topbar .gt-task.done { color:#3fb950; }',
      // Dropdown
      '.gt-dropdown { position:fixed; top:34px; z-index:100001;',
      '  background:rgba(8,9,10,0.98); border:1px solid rgba(255,255,255,0.06); border-top:none;',
      '  border-radius:0 0 6px 6px; min-width:200px; padding:4px 0;',
      '  box-shadow:0 8px 24px rgba(0,0,0,0.5); font-family:"JetBrains Mono",monospace; font-size:10px; }',
      '.gt-dropdown .gt-dd-item { padding:6px 16px; cursor:pointer; color:#6b7280; display:flex; justify-content:space-between; transition:all 0.1s; }',
      '.gt-dropdown .gt-dd-item:hover { color:#f7f8f8; background:rgba(113,112,255,0.08); }',
      '.gt-dropdown .gt-dd-sep { height:1px; background:rgba(255,255,255,0.04); margin:3px 0; }',
      '.gt-dropdown .gt-dd-key { color:#4a505c; font-size:9px; }',
      // Treasure modal
      '#gt-chest-modal { position:fixed; inset:0; z-index:100002; background:rgba(0,0,0,0.6);',
      '  display:flex; align-items:center; justify-content:center; }',
      '#gt-chest-modal > div { background:rgba(8,9,10,0.98); border:1px solid rgba(255,255,255,0.06); border-radius:8px;',
      '  padding:20px; min-width:400px; max-width:600px; max-height:70vh; overflow-y:auto;',
      '  font-family:"JetBrains Mono",monospace; font-size:10px; color:#f7f8f8; box-shadow:0 8px 40px rgba(0,0,0,0.7); }',
    ].join('\n');
    document.head.appendChild(css);
  }

  // ═══════════════════════════════════════════
  //  WIRE EVENTS
  // ═══════════════════════════════════════════
  function wireEvents() {
    _bar.querySelectorAll('.gt-menu-item').forEach(function(el) {
      el.addEventListener('click', function(e) {
        e.stopPropagation();
        var name = el.dataset.menu;
        if (_openMenu === name) { closeDropdown(); return; }
        closeDropdown();
        _openMenu = name;
        el.classList.add('open');
        showDropdown(name, el);
      });
    });

    document.addEventListener('click', function() {
      if (_openMenu) closeDropdown();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', function(e) {
      var ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key === 's') { e.preventDefault(); var m = findAction('Ctrl+S'); if (m) m.action(); }
      if (ctrl && e.key === 'z') { e.preventDefault(); var m = findAction('Ctrl+Z'); if (m) m.action(); }
      if (ctrl && e.key === 'y') { e.preventDefault(); var m = findAction('Ctrl+Y'); if (m) m.action(); }
    });
  }

  function findAction(key) {
    for (var name in MENUS) {
      for (var i = 0; i < MENUS[name].length; i++) {
        if (MENUS[name][i].key === key) return MENUS[name][i];
      }
    }
    return null;
  }

  // ═══════════════════════════════════════════
  //  DROPDOWN
  // ═══════════════════════════════════════════
  function showDropdown(name, anchor) {
    var dd = document.createElement('div');
    dd.className = 'gt-dropdown';
    var rect = anchor.getBoundingClientRect();
    dd.style.left = rect.left + 'px';

    MENUS[name].forEach(function(item) {
      if (item.sep) {
        dd.appendChild(sepEl());
      } else {
        var row = document.createElement('div');
        row.className = 'gt-dd-item';
        row.innerHTML = '<span>' + item.label + '</span>' + (item.key ? '<span class="gt-dd-key">' + item.key + '</span>' : '');
        row.addEventListener('click', function(e) {
          e.stopPropagation();
          closeDropdown();
          if (item.action) item.action();
        });
        dd.appendChild(row);
      }
    });

    document.body.appendChild(dd);
  }

  function sepEl() { var s = document.createElement('div'); s.className = 'gt-dd-sep'; return s; }

  function closeDropdown() {
    _openMenu = null;
    _bar.querySelectorAll('.gt-menu-item').forEach(function(el) { el.classList.remove('open'); });
    document.querySelectorAll('.gt-dropdown').forEach(function(el) { el.remove(); });
  }

  // ═══════════════════════════════════════════
  //  TASK BAR
  // ═══════════════════════════════════════════
  function updateTaskBar(state, label) {
    _taskState = state || 'idle';
    var el = document.getElementById('gt-task');
    if (!el) return;
    var icons = { idle:'○', thinking:'◉', doing:'◎', done:'●', error:'✕' };
    el.textContent = (icons[_taskState] || '○') + ' ' + (label || _taskState);
    el.className = 'gt-task ' + _taskState;
  }

  // ═══════════════════════════════════════════
  //  SCREEN SHARE
  // ═══════════════════════════════════════════
  function shareScreen() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      alert('Screen sharing not supported in this browser. Use Chrome or Edge.');
      return;
    }
    navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
      .then(function(stream) {
        alert('Screen share started! Stream ready.\n\nIn a full implementation, this would broadcast via WebRTC to room peers.');
        console.log('[TopBar] Screen share stream:', stream);
        updateTaskBar('doing', 'screen sharing');
        stream.getVideoTracks()[0].addEventListener('ended', function() {
          updateTaskBar('idle', 'idle');
        });
      })
      .catch(function(e) {
        alert('Screen share cancelled or denied: ' + e.message);
      });
  }

  // ═══════════════════════════════════════════
  //  TREASURE CHEST — My Assets browser
  // ═══════════════════════════════════════════
  function openTreasureChest() {
    var existing = document.getElementById('gt-chest-modal');
    if (existing) { existing.remove(); return; }

    var assets = [];
    try {
      var stored = JSON.parse(localStorage.getItem('scape-assets') || '[]');
      assets = stored.slice(-20); // Last 20
    } catch(e) {}

    var modal = document.createElement('div');
    modal.id = 'gt-chest-modal';
    modal.innerHTML = [
      '<div>',
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;border-bottom:1px solid rgba(255,255,255,0.06);padding-bottom:10px;">',
      '<span style="color:#7170ff;font-size:12px;font-weight:600;">💎 TREASURE CHEST — My Assets</span>',
      '<button onclick="document.getElementById(\'gt-chest-modal\').remove()" style="background:none;border:none;color:#4a505c;cursor:pointer;font-size:16px;">×</button>',
      '</div>',
      assets.length === 0 ?
        '<div style="color:#4a505c;text-align:center;padding:30px;">No assets yet.<br>Upload models, textures, or images to fill your chest.</div>' :
        '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">' +
        assets.map(function(a, i) {
          return '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.04);border-radius:4px;padding:8px;cursor:pointer;" ' +
            'ondblclick="if(window.spawnUploadedAsset)spawnUploadedAsset(\'' + (a.url||'') + '\',\'' + (a.type||'glb') + '\',{name:\'' + (a.name||'') + '\'});document.getElementById(\'gt-chest-modal\').remove();" ' +
            'title="Double-click to spawn">' +
            '<div style="font-size:8px;color:#6b7280;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (a.name||'Asset '+(i+1)).slice(0,20) + '</div>' +
            '<div style="font-size:7px;color:#4a505c;">' + (a.type||'?') + ' · ' + (a.size ? (a.size/1024).toFixed(0)+'KB' : '') + '</div>' +
            '</div>';
        }).join('') + '</div>',
      '<div style="margin-top:10px;display:flex;gap:6px;">',
      '<button onclick="document.getElementById(\'upload-panel-toggle\')?.click();document.getElementById(\'gt-chest-modal\').remove();" style="flex:1;background:#7170ff;color:#fff;border:none;border-radius:4px;padding:6px 12px;cursor:pointer;font-family:monospace;font-size:10px;">📁 Upload More</button>',
      '<button onclick="localStorage.removeItem(\'scape-assets\');document.getElementById(\'gt-chest-modal\').remove();alert(\'Chest cleared\');" class="da" style="flex:1;background:#16181d;color:#f85149;border:none;border-radius:4px;padding:6px 12px;cursor:pointer;font-family:monospace;font-size:10px;">🗑 Clear Chest</button>',
      '</div>',
      '</div>',
    ].join('');
    modal.addEventListener('click', function(e) { if (e.target === modal) modal.remove(); });
    document.body.appendChild(modal);
  }

  // ═══════════════════════════════════════════
  //  WISHING TREE — Drop wish coin
  // ═══════════════════════════════════════════
  function dropWishCoin() {
    var wish = prompt('🌳 WISHING TREE — What do you wish for?\n\n(Your wish will be recorded and may shape future features.)');
    if (!wish) return;
    var wishes = [];
    try { wishes = JSON.parse(localStorage.getItem('scape-wishes') || '[]'); } catch(e) {}
    wishes.push({ text: wish, time: new Date().toISOString(), user: localStorage.getItem('vps_token')?.slice(0,8) || 'anonymous' });
    try { localStorage.setItem('scape-wishes', JSON.stringify(wishes)); } catch(e) {}

    // Send to server if available
    if (window.WishlistPipeline && window.WishlistPipeline._pending) {
      window.WishlistPipeline._pending.push({ text: wish, time: Date.now() });
      try { localStorage.setItem('sovrians-wishlist', JSON.stringify(window.WishlistPipeline._pending)); } catch(e) {}
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/wishlist', true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ wish: wish }));
      } catch(e) {}
    }

    updateTaskBar('done', 'wish recorded');
    setTimeout(function() { updateTaskBar('idle'); }, 2000);
    alert('⭐ Wish dropped under the Wishing Tree!\n\n"' + wish + '"\n\nYour wish has been recorded.');
  }

  function copyRoomCode() {
    var slug = window._roomSlug || window.location.hash.replace('#','') || '';
    if (slug) {
      navigator.clipboard.writeText(slug).then(function() {
        updateTaskBar('done', 'copied');
        setTimeout(function() { updateTaskBar('idle'); }, 1500);
      });
    } else {
      alert('Join a room first to copy its code.');
    }
  }

  function copyRoomLink() {
    var slug = window._roomSlug || '';
    var link = 'https://dreamballz.com/#room/' + slug;
    navigator.clipboard.writeText(link).then(function() {
      updateTaskBar('done', 'link copied');
      setTimeout(function() { updateTaskBar('idle'); }, 1500);
    });
  }

  function updateUserDisplay() {
    var el = document.getElementById('gt-user');
    if (!el) return;
    var token = localStorage.getItem('vps_token') || '';
    var name = 'Player';
    try {
      var user = JSON.parse(localStorage.getItem('vps_user') || '{}');
      name = user.username || user.email || 'Player';
    } catch(e) {}
    el.textContent = '👤 ' + name.slice(0, 12);
    el.title = name;
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  setTimeout(build, 1000);

  // Clean up old scattered UI.
  // NOTE: do NOT hide 'room-hud-bar' — it is the live player-HUD pill (Chat/Users/Leave,
  // its own room-open gate) and re-shows itself every 1s, so hiding it here just caused a
  // tug-of-war flicker. galactic-topbar is the menu bar; room-hud-bar is the player HUD —
  // different roles, both survive. (UX2)
  setTimeout(function() {
    var oldIds = ['rnd-toolbar'];
    oldIds.forEach(function(id) {
      var el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
    updateUserDisplay();
  }, 3000);

  // ═══════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════
  window.GalacticTopBar = {
    updateTask: updateTaskBar,
    openChest: openTreasureChest,
    dropWish: dropWishCoin,
    shareScreen: shareScreen,
  };

  console.log('[GalacticTopBar] Unified header ready — ◆ 6 menus · 🎤 · 🎥 · 📁 · 💎 · ⭐');
})();
