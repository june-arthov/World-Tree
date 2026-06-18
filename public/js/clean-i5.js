// ═══ CLEAN UI + I1-I5: NAVIGATOR + CHAT LOG + OBJECT LIBRARY + RESET + EXPORT GALLERY ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ CLEAN: REMOVE UI DEBRIS ═════════════════════════════════
  function cleanUI() {
    var removed = 0;
    // Hide all scattered fixed buttons that aren't in our panel system
    document.querySelectorAll('button[style*="position:fixed"]').forEach(function(btn) {
      var keepers = ['scape-menu-bar', 'clean-slate-btn', 'mindmap-btn', 'rnd-toolbar',
        'room-hud-bar', 'layered-l0', 'layered-l2', 'layered-l3', 'layered-l4',
        'cc1-menu-bar', 'hades-btn', 'heven-btn', 'news-badge'];
      if (keepers.some(function(k) { return btn.closest('#'+k) || btn.id === k; })) return;
      if (btn.closest('#panel-') || btn.closest('#radial-menu') || btn.closest('#quick-access')) return;
      if (btn.id && btn.id.indexOf('panel-') === 0) return;
      btn.style.display = 'none';
      removed++;
    });
    console.log('[Clean] Hidden ' + removed + ' scattered buttons');
    if (window.TaskBar) window.TaskBar.done('🧹 UI cleaned: ' + removed + ' debris hidden');
  }

  // ═══════════════════════════════════════════ I1: SCAPE NAVIGATOR (minimap) ═══════════════════════════
  var Navigator = {
    _canvas: null, _ctx: null, _active: false,

    init: function() {
      this._canvas = document.createElement('canvas');
      this._canvas.id = 'navigator-canvas';
      this._canvas.width = 160; this._canvas.height = 160;
      this._canvas.style.cssText = 'position:fixed;bottom:16px;left:16px;z-index:99990;border-radius:80px;border:1px solid rgba(255,255,255,0.08);display:none;cursor:pointer;';
      this._canvas.onclick = this.toggle.bind(this);
      document.body.appendChild(this._canvas);
      this._ctx = this._canvas.getContext('2d');
      this._active = true;
      this._canvas.style.display = 'block';
      this._draw();
      setInterval(this._draw.bind(this), 1000);
    },

    toggle: function() { this._active = !this._active; this._canvas.style.display = this._active ? 'block' : 'none'; },

    _draw: function() {
      var ctx = this._ctx, w = this._canvas.width, h = this._canvas.height;
      if (!this._active) return;
      ctx.fillStyle = 'rgba(5,5,10,0.6)'; ctx.fillRect(0, 0, w, h);

      // Draw scene objects as dots
      if (typeof builderScene !== 'undefined' && builderScene) {
        var scale = 12; var cx = w/2, cy = h/2;
        builderScene.traverse(function(o) {
          if (!o.position) return;
          var x = cx + o.position.x * scale;
          var y = cy - o.position.z * scale;
          if (Math.abs(o.position.x) > 10 || Math.abs(o.position.z) > 10) return;
          ctx.fillStyle = o.userData && o.userData.personality ? '#7170ff' : o.isMesh ? '#444' : '#222';
          ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI*2); ctx.fill();
        });

        // Camera position
        if (typeof builderCamera !== 'undefined' && builderCamera) {
          var camX = cx + builderCamera.position.x * scale;
          var camY = cy - builderCamera.position.z * scale;
          ctx.fillStyle = '#00ff88'; ctx.beginPath(); ctx.arc(camX, camY, 4, 0, Math.PI*2); ctx.fill();
          ctx.strokeStyle = '#00ff8855'; ctx.beginPath(); ctx.arc(camX, camY, 6, 0, Math.PI*2); ctx.stroke();
        }
      }
    }
  };

  // ═══════════════════════════════════════════ I2: BOT CONVERSATION LOG ════════════════════════════════
  function showConversationLog(botId) {
    botId = botId || 'percy';
    var colors = { percy: '#55bb77', drxr: '#c07030', alethia: '#d4af37', watcher: '#7170ff' };
    var icons = { percy: '🐝', drxr: '⚙️', alethia: '🔥', watcher: '👁️' };

    if (!window.Panel) return;
    window.Panel.create('convolog', {
      icon: icons[botId]||'💬', title: (botId||'?').toUpperCase() + ' CONVERSATION LOG', accent: colors[botId]||'#7170ff', width: 380, height: 450,
      radial: [
        { icon:'🐝',label:'Percy',color:'#55bb77',fn:function(){showConversationLog('percy');}},
        { icon:'⚙️',label:'Dr XR',color:'#c07030',fn:function(){showConversationLog('drxr');}},
        { icon:'🔥',label:'Alethia',color:'#d4af37',fn:function(){showConversationLog('alethia');}},
        { icon:'👁️',label:'Watcher',color:'#7170ff',fn:function(){showConversationLog('watcher');}},
        { icon:'📄',label:'Export .md',color:'#d4af37',fn:function(){exportLog(botId);}},
      ]
    });

    function refreshLog(id) {
      var memories = window.BotMemory ? window.BotMemory.recallRecent(id, 20) : [];
      var swarmMsgs = [];
      if (window.BotSwarm && window.BotSwarm._conversationHistory) {
        swarmMsgs = window.BotSwarm._conversationHistory.filter(function(m) { return m.speaker === id; }).slice(-15);
      }
      var all = swarmMsgs.concat(memories.map(function(m) { return { speaker: id, text: m.content, time: m.time }; }));
      if (all.length === 0) return '<div style="color:#555;text-align:center;padding:20px;font-size:9px;">No conversations yet</div>';
      return all.slice(-20).reverse().map(function(m) {
        return '<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.01);">' +
          '<span style="color:'+(colors[id]||'#888')+';font-weight:600;font-size:9px;">'+icons[id]+' '+(m.speaker||id)+'</span>' +
          '<span style="color:#555;font-size:7px;margin-left:4px;">'+(m.time?new Date(m.time).toLocaleTimeString():'')+'</span>' +
          '<div style="color:#aaa;font-size:8px;margin-top:2px;">'+m.text.slice(0,120)+'</div></div>';
      }).join('');
    }

    function exportLog(id) {
      var memories = window.BotMemory ? window.BotMemory.recallRecent(id, 50) : [];
      var md = '# ' + id.toUpperCase() + ' Conversation Log\n\n' + memories.map(function(m) { return '**'+m.topic+'** — ' + new Date(m.time).toLocaleString() + '\n\n' + m.content + '\n'; }).join('\n');
      var blob = new Blob([md], {type:'text/markdown'}); var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = id+'-conversation-log.md'; a.click();
    }

    window.Panel.setContent('convolog', refreshLog(botId));
    window.Panel.toggle('convolog');
  }

  // ═══════════════════════════════════════════ I3: OBJECT LIBRARY ══════════════════════════════════════
  var ObjectLibrary = {
    _saved: [],
    init: function() { try { this._saved = JSON.parse(localStorage.getItem('object-library')||'[]'); } catch(e) { this._saved = []; } },

    save: function(name) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var obj = null;
      builderScene.traverse(function(o) { if (o.isMesh && !obj) obj = o; });
      if (!obj) { if (window.TaskBar) window.TaskBar.doing('Select an object first'); return; }
      this._saved.push({
        name: name || 'Object ' + (this._saved.length + 1),
        type: obj.geometry ? obj.geometry.type : 'Mesh',
        position: [obj.position.x, obj.position.y, obj.position.z],
        scale: obj.scale ? [obj.scale.x, obj.scale.y, obj.scale.z] : [1,1,1],
        color: obj.material && obj.material.color ? '#' + obj.material.color.getHexString() : '#888888',
        time: Date.now()
      });
      if (this._saved.length > 50) this._saved.shift();
      this._save();
      if (window.TaskBar) window.TaskBar.done('📦 Saved: ' + (name||'object'));
    },

    spawn: function(idx) {
      var s = this._saved[idx]; if (!s || typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;
      var geo = s.type === 'SphereGeometry' ? new THREE.SphereGeometry(1,16,16) :
                s.type === 'CylinderGeometry' ? new THREE.CylinderGeometry(0.5,0.5,1,8) :
                new THREE.BoxGeometry(1,1,1);
      var mat = new THREE.MeshStandardMaterial({ color: parseInt(s.color.slice(1), 16) });
      var obj = new THREE.Mesh(geo, mat);
      obj.position.set(s.position[0]+2, s.position[1], s.position[2]+2);
      if (s.scale) obj.scale.set(s.scale[0], s.scale[1], s.scale[2]);
      builderScene.add(obj);
      if (window.TaskBar) window.TaskBar.done('📦 Spawned: ' + s.name);
    },

    getItems: function() { return this._saved; },
    _save: function() { try { localStorage.setItem('object-library', JSON.stringify(this._saved)); } catch(e) {} }
  };

  // ═══════════════════════════════════════════ I4: QUICK SCENE RESET ═══════════════════════════════════
  function quickReset() {
    if (!confirm('Reset scene? This clears all objects but keeps bots and portals.')) return;
    if (typeof builderScene === 'undefined' || !builderScene) return;
    var toRemove = [];
    builderScene.traverse(function(o) {
      if (o === builderScene) return;
      if (o.userData && (o.userData.personality || o.userData.isPortal || o.userData.isPatrolRoute || o.userData.isFloor)) return;
      toRemove.push(o);
    });
    toRemove.forEach(function(o) { builderScene.remove(o); });
    if (window.SceneTemplates) window.SceneTemplates.apply('arena');
    if (window.TaskBar) window.TaskBar.done('🔄 Scene reset + arena template');
  }

  // ═══════════════════════════════════════════ I5: EXPORT GALLERY ══════════════════════════════════════
  function showExportGallery() {
    if (!window.Panel) return;
    window.Panel.create('exports', {
      icon: '📤', title: 'EXPORT GALLERY', accent: '#ffaa44', width: 360, height: 380,
    });

    var items = [
      { icon:'📦', label:'.scape Export', fn:function(){if(window.ExportScape)window.ExportScape();}, color:'#7170ff' },
      { icon:'📄', label:'Docs .md', fn:function(){if(window.AutoDocs)window.AutoDocs.generate();}, color:'#55bb77' },
      { icon:'🌳', label:'Wishes .md', fn:function(){if(window.WishingTree)window.WishingTree.exportMarkdown();}, color:'#d4af37' },
      { icon:'📐', label:'Layout .layout', fn:function(){if(window.PanelTemplates)window.PanelTemplates.export('builder');}, color:'#00bcd4' },
      { icon:'📸', label:'Screenshot', fn:function(){var c=document.querySelector('canvas');if(c){var a=document.createElement('a');a.href=c.toDataURL();a.download='scape-'+Date.now()+'.png';a.click();}}, color:'#ffaa44' },
      { icon:'🔮', label:'Dreamball View', fn:function(){if(window.DreamballView)window.DreamballView.activate();}, color:'#b388ff' },
      { icon:'🔗', label:'Share Link', fn:function(){if(window._shareScape)window._shareScape();}, color:'#55bb77' },
    ];

    var html = items.map(function(item) {
      return '<div style="display:flex;align-items:center;gap:8px;padding:8px;background:'+item.color+'08;border:1px solid '+item.color+'15;border-radius:8px;margin-bottom:4px;cursor:pointer;" ' +
        'onmouseenter="this.style.borderColor=\''+item.color+'40\';this.style.background=\''+item.color+'15\';" ' +
        'onmouseleave="this.style.borderColor=\''+item.color+'15\';this.style.background=\''+item.color+'08\';" ' +
        'onclick="this.style.background=\''+item.color+'25\';setTimeout(function(){try{('+item.fn.toString()+')()}catch(e){}},100);">' +
        '<span style="font-size:20px;">'+item.icon+'</span>' +
        '<div><div style="color:#ccc;font-size:9px;">'+item.label+'</div><div style="color:#555;font-size:7px;">Click to export</div></div></div>';
    }).join('');

    window.Panel.setContent('exports', html);
    window.Panel.toggle('exports');
  }

  // ═══════════════════════════════════════════ INIT ══════════════════════════════════════════════════════
  setTimeout(cleanUI, 3000);
  setTimeout(function() { Navigator.init(); ObjectLibrary.init(); }, 4000);

  // Add to Ctrl+Space quick access
  var _origQuick = window._showQuickAccess;
  window._showQuickAccess = function() {
    if (_origQuick) _origQuick();
    // We don't override — the panel factory's Ctrl+Space already works
  };

  // Keyboard shortcuts for new features
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.ctrlKey && e.shiftKey && e.key === 'L') { e.preventDefault(); showConversationLog('percy'); }
    if (e.ctrlKey && e.shiftKey && e.key === 'E') { e.preventDefault(); showExportGallery(); }
    if (e.ctrlKey && e.shiftKey && e.key === 'X') { e.preventDefault(); quickReset(); }
  });

  window.Navigator = Navigator;
  window.ObjectLibrary = ObjectLibrary;
  window._showConversationLog = showConversationLog;
  window._quickReset = quickReset;
  window._showExportGallery = showExportGallery;
  console.log('[Clean+I1-I5] UI cleaned + Navigator + Chat Log + Object Library + Reset + Export loaded');
})();
