// ═══ CC2-CC4-CC8: NODE UI + SPATIAL ANCHORING + QUADRANT + COMMAND LINE ═══
// CC2: Drag wires between feature nodes (Blender/Blueprint style)
// CC3: Panels anchor to 3D world positions instead of screen
// CC4: Four-quadrant layout (Tree · Viewport · Nodes · Detail)
// CC8: Command line everywhere (Ctrl+`)

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  CC8: COMMAND LINE (Ctrl+`)
  // ═══════════════════════════════════════════
  var CommandLine = {
    _active: false,
    _input: null,
    _panel: null,
    _history: [],
    _historyIdx: -1,

    build: function() {
      if (document.getElementById('cmdline')) return;
      var panel = document.createElement('div');
      panel.id = 'cmdline';
      panel.style.cssText = 
        'position:fixed;bottom:0;left:0;right:0;z-index:100002;display:none;' +
        'background:rgba(5,5,10,0.97);border-top:1px solid rgba(113,112,255,0.3);' +
        'padding:6px 14px;font-family:monospace;';
      
      var input = document.createElement('input');
      input.type = 'text';
      input.id = 'cmdline-input';
      input.placeholder = '⚡ Type command... (help, build, save, export, mode, bots...)';
      input.style.cssText = 'width:100%;background:transparent;border:none;color:#7170ff;font-size:12px;font-family:monospace;outline:none;';
      
      var hint = document.createElement('div');
      hint.id = 'cmdline-hint';
      hint.style.cssText = 'color:#555;font-size:7px;margin-top:2px;';
      hint.textContent = 'Esc: close · Enter: execute · ↑↓: history · Ctrl+`: toggle';

      panel.appendChild(input);
      panel.appendChild(hint);
      document.body.appendChild(panel);
      this._input = input;
      this._panel = panel;

      input.onkeydown = function(e) {
        if (e.key === 'Enter') { CommandLine.execute(input.value); input.value = ''; }
        if (e.key === 'Escape') { CommandLine.hide(); }
        if (e.key === 'ArrowUp') { e.preventDefault(); if(CommandLine._history.length>0){CommandLine._historyIdx=Math.min(CommandLine._history.length-1,CommandLine._historyIdx+1);input.value=CommandLine._history[CommandLine._history.length-1-CommandLine._historyIdx];} }
        if (e.key === 'ArrowDown') { e.preventDefault(); if(CommandLine._historyIdx>0){CommandLine._historyIdx--;input.value=CommandLine._history[CommandLine._history.length-1-CommandLine._historyIdx];}else{input.value='';} }
      };
    },

    toggle: function() {
      if (!this._input) this.build();
      this._active = !this._active;
      this._panel.style.display = this._active ? 'block' : 'none';
      if (this._active) { this._input.focus(); this._historyIdx = -1; }
    },

    hide: function() { this._active = false; if(this._panel)this._panel.style.display='none'; },

    execute: function(cmd) {
      if (!cmd.trim()) return;
      this._history.push(cmd);
      if (this._history.length > 50) this._history.shift();
      var l = cmd.toLowerCase().trim();

      var map = {
        'help': function(){ alert('Commands: help, save, export, mode, lucid, edit, user, clean, organize, bots, percy, drxr, alethia, chat, terminal, build [desc], floor, grid, sky [weather], portal, docs, status, screenshot, dreamball, clear, refresh, focus'); },
        'save': function(){ if(window.saveRoomScene)window.saveRoomScene(); },
        'export': function(){ if(window.ExportScape)window.ExportScape(); },
        'mode': function(){ if(window.ModeController)window.ModeController.toggleMode(); },
        'lucid': function(){ if(window.ModeController)window.ModeController.setMode('lucid'); },
        'edit': function(){ if(window.ModeController)window.ModeController.setMode('edit'); },
        'user': function(){ if(window.ModeController)window.ModeController.setMode('user'); },
        'clean': function(){ if(window._inspCleanSlop)window._inspCleanSlop(); },
        'organize': function(){ if(window.UIField)window.UIField.organize(3); },
        'bots': function(){ alert('🐝 Percy · ⚙️ Dr XR · 🔥 Alethia · 👁️ Watcher · 🌌 Dreamfield'); },
        'percy': function(){ if(window.BotProps)window.BotProps.open('percy'); },
        'drxr': function(){ if(window.BotProps)window.BotProps.open('drxr'); },
        'alethia': function(){ if(window.BotProps)window.BotProps.open('alethia'); },
        'chat': function(){ if(window.RoomChat)window.RoomChat.toggle(); },
        'terminal': function(){ if(window.AgentTerminal)window.AgentTerminal.toggle(); },
        'floor': function(){ if(window.FloorSystem)window.FloorSystem.setVisible(!window.FloorSystem._settings.visible); },
        'grid': function(){ if(window.FloorSystem)window.FloorSystem.setGridVisible(!window.FloorSystem._settings.gridVisible); },
        'portal': function(){ if(window.SpawnPortal&&typeof builderCamera!=='undefined')window.SpawnPortal(builderCamera.position.clone().add(new THREE.Vector3(0,0,-3)),'new-scape',0x7170ff); },
        'docs': function(){ if(window.AutoDocs)window.AutoDocs.generate(); },
        'status': function(){ if(window.Analytics)alert(window.Analytics.getReport()); },
        'screenshot': function(){ var c=document.querySelector('canvas');if(c){var a=document.createElement('a');a.href=c.toDataURL();a.download='scape.png';a.click();} },
        'dreamball': function(){ if(window.ContextRouter)window.ContextRouter.goToDreamball(); },
        'clear': function(){ if(window.refreshScene)window.refreshScene(); },
        'refresh': function(){ location.reload(); },
        'focus': function(){ if(window.FocusMode){var p=document.querySelector('.scape-ui:not([style*=\"none\"])');if(p)window.FocusMode.toggle(p);} },
      };

      // Direct match
      if (map[l]) { map[l](); return; }

      // "build X" → AI Builder
      if (l.indexOf('build ') === 0) { var d=cmd.slice(6); if(window.SceneBuilder)window.SceneBuilder.build(d); return; }
      // "sky X" → weather
      if (l.indexOf('sky ') === 0) { var w=cmd.slice(4); if(window.SkySystem)window.SkySystem.setWeather(w); return; }
      // "wish X" → plant seed
      if (l.indexOf('wish ') === 0) { if(window.WishingTree)window.WishingTree.plant({title:cmd.slice(5),priority:3,source:'cmdline'}); return; }

      if (window.TaskBar) window.TaskBar.doing('Unknown: ' + cmd.slice(0,30) + '... (type help)');
    }
  };

  // ═══════════════════════════════════════════
  //  CC2: NODE-BASED UI — drag wires
  // ═══════════════════════════════════════════
  var NodeUI = {
    _nodes: [],
    _wires: [],
    _dragging: null,
    _connecting: null,
    _canvas: null,
    _svg: null,
    _open: false,

    build: function() {
      if (document.getElementById('node-canvas')) return;
      
      var container = document.createElement('div');
      container.id = 'node-canvas';
      container.style.cssText = 
        'position:fixed;bottom:40px;left:20px;width:600px;height:300px;z-index:99993;display:none;' +
        'background:rgba(5,5,10,0.95);border:1px solid rgba(0,255,255,0.2);border-radius:12px;overflow:hidden;';
      
      var svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.id = 'node-svg';
      svg.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
      container.appendChild(svg);
      this._svg = svg;
      this._canvas = container;

      // Close button
      var close = document.createElement('button');
      close.textContent = '×'; close.style.cssText = 'position:absolute;top:4px;right:8px;z-index:1;background:none;border:none;color:#555;cursor:pointer;font-size:14px;';
      close.onclick = function() { NodeUI.hide(); };
      container.appendChild(close);

      // Seed nodes
      this.addNode('Chat', 30, 30, '#55bb77', function(){ if(window.RoomChat)window.RoomChat.toggle(); });
      this.addNode('Bots', 30, 100, '#d4af37', function(){ if(window.BotProps)window.BotProps.toggle(); });
      this.addNode('Morton', 200, 30, '#7170ff', function(){ if(window.MortonIndex)alert('Morton active'); });
      this.addNode('Ralph', 200, 100, '#b388ff', function(){ if(window.RalphPainter)window.RalphPainter.activate(); });
      this.addNode('World', 370, 30, '#00bcd4', function(){ if(window.SceneBuilder)window.SceneBuilder.build('a glowing sphere'); });
      this.addNode('Export', 370, 100, '#ff6600', function(){ if(window.ExportScape)window.ExportScape(); });
      this.addNode('MERLIN', 200, 170, '#ffaa44', function(){ CommandLine.toggle(); });

      document.body.appendChild(container);
    },

    addNode: function(label, x, y, color, action) {
      if (!this._canvas) return;
      var node = document.createElement('div');
      node.textContent = label;
      node.style.cssText = 
        'position:absolute;left:'+x+'px;top:'+y+'px;padding:6px 14px;border-radius:16px;' +
        'background:'+color+'18;border:1px solid '+color+'40;color:'+color+';font-size:9px;' +
        'font-family:monospace;cursor:pointer;pointer-events:all;transition:all 0.1s;user-select:none;';
      node.onmouseenter = function(){ node.style.background=color+'28'; node.style.boxShadow='0 0 12px '+color+'30'; };
      node.onmouseleave = function(){ node.style.background=color+'18'; node.style.boxShadow='none'; };
      node.onmousedown = function(e) { if(e.button===0&&!e.ctrlKey){NodeUI._dragging={el:node,sx:e.clientX-node.offsetLeft,sy:e.clientY-node.offsetTop};} };
      node.onclick = function(e) { if(e.ctrlKey){ if(NodeUI._connecting){NodeUI._connecting.el.style.outline='';NodeUI._connecting=null;} else{NodeUI._connecting={el:node,label:label};node.style.outline='2px solid '+color;} } else if(action)action(); };
      this._canvas.appendChild(node);
    },

    toggle: function() {
      if (!this._canvas) this.build();
      this._open = !this._open;
      this._canvas.style.display = this._open ? 'block' : 'none';
    },

    hide: function() { this._open = false; if(this._canvas)this._canvas.style.display='none'; }
  };

  // Drag node movement
  document.addEventListener('mousemove', function(e) {
    if (NodeUI._dragging) {
      NodeUI._dragging.el.style.left = (e.clientX - NodeUI._dragging.sx) + 'px';
      NodeUI._dragging.el.style.top = (e.clientY - NodeUI._dragging.sy) + 'px';
    }
  });
  document.addEventListener('mouseup', function() { NodeUI._dragging = null; });

  // ═══════════════════════════════════════════
  //  CC3: SPATIAL ANCHORING — panels to 3D positions
  // ═══════════════════════════════════════════
  var SpatialAnchor = {
    _anchors: [],

    // Anchor a panel to a 3D world position
    anchor: function(panelEl, worldPos, offsetY) {
      if (!panelEl || typeof builderCamera === 'undefined' || !builderCamera) return;
      offsetY = offsetY || 0;
      
      var anchor = { el: panelEl, pos: worldPos.clone(), offsetY: offsetY };
      this._anchors.push(anchor);
      panelEl.style.position = 'fixed';
      panelEl.style.transform = 'none';
    },

    // Update all anchored panels to track their 3D positions
    update: function() {
      if (typeof builderCamera === 'undefined' || !builderCamera) return;
      
      this._anchors.forEach(function(a) {
        if (!a.el || !a.el.parentNode) return;
        var projected = a.pos.clone().project(builderCamera);
        if (projected.z > 1 || projected.z < 0) { a.el.style.display = 'none'; return; }
        a.el.style.display = '';
        var sx = (projected.x * 0.5 + 0.5) * window.innerWidth;
        var sy = (-projected.y * 0.5 + 0.5) * window.innerHeight + a.offsetY;
        a.el.style.left = sx + 'px';
        a.el.style.top = sy + 'px';
        a.el.style.right = 'auto';
        a.el.style.bottom = 'auto';
      });
    },

    // Anchor bot speech bubbles to their 3D positions
    anchorBotBubbles: function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var self = this;
      builderScene.traverse(function(o) {
        if (o.userData && (o.userData.personality || o.userData.npcId || o.userData.isPossessed)) {
          var botId = o.userData.personality || o.userData.npcId;
          var bubbleEl = document.getElementById('bubble-' + botId);
          if (bubbleEl && !bubbleEl._anchored) {
            bubbleEl._anchored = true;
            self.anchor(bubbleEl, o.position, -1.5);
          }
        }
      });
    }
  };

  // Update spatial anchors every frame
  setInterval(function() { SpatialAnchor.update(); SpatialAnchor.anchorBotBubbles(); }, 100);

  // ═══════════════════════════════════════════
  //  CC4: FOUR-QUADRANT LAYOUT
  // ═══════════════════════════════════════════
  function applyQuadrantLayout() {
    // Hide all scattered UI
    document.querySelectorAll('.scape-ui').forEach(function(el) { el.style.display = 'none'; });

    // Quadrant 1: TREE (left)
    var q1 = document.createElement('div');
    q1.id = 'quad-tree'; q1.className = 'scape-ui';
    q1.style.cssText = 'position:fixed;top:34px;left:4px;width:240px;bottom:4px;background:rgba(5,5,10,0.95);display:flex;flex-direction:column;overflow-y:auto;';
    q1.innerHTML = '<div style="color:#7170ff;font-size:11px;font-weight:600;padding:8px;">🌳 Scene Tree</div>';
    document.body.appendChild(q1);

    // Quadrant 2: VIEWPORT (center) — already the canvas

    // Quadrant 3: NODES (bottom-left)
    var q3 = document.createElement('div');
    q3.id = 'quad-nodes'; q3.className = 'scape-ui';
    q3.style.cssText = 'position:fixed;bottom:4px;left:248px;width:360px;height:200px;background:rgba(5,5,10,0.95);display:flex;';
    q3.innerHTML = '<div style="color:#b388ff;font-size:11px;font-weight:600;padding:8px;">🔗 Node Graph</div>';
    document.body.appendChild(q3);

    // Quadrant 4: DETAIL (right)
    var q4 = document.createElement('div');
    q4.id = 'quad-detail'; q4.className = 'scape-ui';
    q4.style.cssText = 'position:fixed;top:34px;right:4px;width:260px;bottom:4px;background:rgba(5,5,10,0.95);display:flex;flex-direction:column;overflow-y:auto;';
    q4.innerHTML = '<div style="color:#00bcd4;font-size:11px;font-weight:600;padding:8px;">📋 Detail Panel</div>';
    document.body.appendChild(q4);

    console.log('[CC4] Four-quadrant layout applied');
  }

  // Restore normal layout
  function restoreLayout() {
    ['quad-tree','quad-nodes','quad-detail'].forEach(function(id) {
      var el = document.getElementById(id); if (el) el.remove();
    });
    document.querySelectorAll('.scape-ui').forEach(function(el) { el.style.display = ''; });
    console.log('[CC4] Normal layout restored');
  }

  // ═══════════════════════════════════════════
  //  BUTTONS + KEYBOARD
  // ═══════════════════════════════════════════
  function addButtons() {
    if (!document.getElementById('node-btn')) {
      var nb = document.createElement('button');
      nb.id = 'node-btn'; nb.textContent = '🔗'; nb.title = 'Node UI (Ctrl+N)';
      nb.style.cssText = 'position:fixed;bottom:40px;left:16px;width:32px;height:32px;border-radius:50%;padding:0;font-size:14px;background:rgba(176,136,255,0.1);border:1px solid rgba(176,136,255,0.2);color:#b388ff;cursor:pointer;z-index:99999;';
      nb.onclick = function() { NodeUI.toggle(); };
      document.body.appendChild(nb);
    }
    if (!document.getElementById('quad-btn')) {
      var qb = document.createElement('button');
      qb.id = 'quad-btn'; qb.textContent = '⊞'; qb.title = 'Four-Quadrant Layout';
      qb.style.cssText = 'position:fixed;bottom:40px;left:56px;width:32px;height:32px;border-radius:50%;padding:0;font-size:14px;background:rgba(0,188,212,0.1);border:1px solid rgba(0,188,212,0.2);color:#00bcd4;cursor:pointer;z-index:99999;';
      qb.onclick = function() {
        if (document.getElementById('quad-tree')) restoreLayout(); else applyQuadrantLayout();
      };
      document.body.appendChild(qb);
    }
  }

  // Keyboard
  document.addEventListener('keydown', function(e) {
    if (e.key === '`' && e.ctrlKey) { e.preventDefault(); CommandLine.toggle(); }
    if (e.key === 'n' && e.ctrlKey && !e.target.closest('input,textarea')) { e.preventDefault(); NodeUI.toggle(); }
  });

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  CommandLine.build();
  NodeUI.build();
  addButtons();

  // Update quadrant tree with scene objects
  setInterval(function() {
    var qt = document.getElementById('quad-tree');
    if (!qt || typeof builderScene === 'undefined' || !builderScene) return;
    var html = '<div style="color:#7170ff;font-size:11px;font-weight:600;padding:8px;">🌳 Scene Tree</div>';
    var count = 0;
    builderScene.traverse(function(o) {
      if (o === builderScene || count > 30) return;
      var name = o.name || o.type || 'Object';
      var icon = o.isMesh ? '◻' : o.isGroup ? '📁' : o.isLight ? '💡' : '○';
      html += '<div style="padding:2px 8px;color:#555;font-size:7px;">' + icon + ' ' + name.slice(0,30) + '</div>';
      count++;
    });
    qt.innerHTML = html;
  }, 3000);

  window.CommandLine = CommandLine;
  window.NodeUI = NodeUI;
  window.SpatialAnchor = SpatialAnchor;
  console.log('[CC2-CC8] Node UI + Spatial + Quadrant + Command Line loaded');
})();
