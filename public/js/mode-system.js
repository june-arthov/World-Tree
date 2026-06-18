// ═══ MODE SYSTEM — User / Dream Lucid / Edit with camera effects ═══
// 3 modes mapped to Triforce lobes: User=Emissive, Edit=Receptive, Lucid=Conductive
// Particle dissolve transitions, composite button actions, multiplayer edit lock

(function() {
  'use strict';

  
  // ═══════════════════════════════════════════
  //  AUTO-SAVE UI LAYOUT — scales & positions saved on exit
  // ═══════════════════════════════════════════
  function autoSaveUILayout() {
    var layout = { timestamp: new Date().toISOString(), panels: [], mode: _currentMode };
    
    // Scan all positioned panels
    var panelIds = ["room-chat-v3","bot-props-panel","coms-panel","grants-panel",
      "library-panel","deepai-panel","history-panel","sky-panel","floor-panel",
      "scene-inspector-panel","visual-settings-panel","df-settings-panel",
      "f123-panel","ralph-panel","quest-log-panel","dreamseed-panel",
      "axiohm-panel","wishlist-pipeline-panel","agent-terminal-panel",
      "myscape-panel","hud-player-list-panel","hud-leave-menu"];
    
    panelIds.forEach(function(id) {
      var el = document.getElementById(id);
      if (!el) return;
      var rect = el.getBoundingClientRect();
      var visible = el.style.display !== "none" && rect.width > 0;
      layout.panels.push({
        id: id, visible: visible,
        x: Math.round(el.style.left === "auto" || !el.style.left ? rect.left : parseInt(el.style.left)),
        y: Math.round(el.style.top === "auto" || !el.style.top ? rect.top : parseInt(el.style.top)),
        w: Math.round(el.style.width ? parseInt(el.style.width) : rect.width),
        h: Math.round(el.style.height ? parseInt(el.style.height) : rect.height),
        transform: el.style.transform || ""
      });
    });

    // Auto-scale: if panel is off-screen, bring it back
    layout.panels.forEach(function(p) {
      if (p.x < -100) p.x = 20;
      if (p.y < -100) p.y = 60;
      if (p.x > window.innerWidth + 100) p.x = window.innerWidth - p.w - 20;
      if (p.y > window.innerHeight + 100) p.y = window.innerHeight - p.h - 20;
    });

    try { localStorage.setItem("scape-ui-layout", JSON.stringify(layout)); } catch(e) {}
    console.log("[Mode] UI layout auto-saved: " + layout.panels.filter(function(p){return p.visible;}).length + " panels");
  }

  // Auto-arrange: distribute panels evenly
  function autoArrangeUI() {
    var visiblePanels = [];
    var panelIds = ["room-chat-v3","bot-props-panel","coms-panel","grants-panel",
      "library-panel","deepai-panel","history-panel","sky-panel","floor-panel",
      "scene-inspector-panel","visual-settings-panel","df-settings-panel","f123-panel"];
    
    panelIds.forEach(function(id) {
      var el = document.getElementById(id);
      if (el && el.style.display !== "none") visiblePanels.push(el);
    });

    if (visiblePanels.length === 0) return;
    
    var cols = Math.ceil(Math.sqrt(visiblePanels.length));
    var panelW = Math.min(320, (window.innerWidth - 40) / cols - 10);
    var panelH = Math.min(400, (window.innerHeight - 100) / Math.ceil(visiblePanels.length / cols) - 10);

    visiblePanels.forEach(function(el, i) {
      var col = i % cols;
      var row = Math.floor(i / cols);
      el.style.position = "fixed";
      el.style.left = (10 + col * (panelW + 10)) + "px";
      el.style.top = (60 + row * (panelH + 10)) + "px";
      el.style.width = panelW + "px";
      el.style.height = panelH + "px";
      el.style.transform = "none";
      el.style.right = "auto";
      el.style.bottom = "auto";
    });
    
    console.log("[Mode] UI auto-arranged: " + visiblePanels.length + " panels in " + cols + " cols");
  }

  // Restore saved layout on page load
  function restoreUILayout() {
    try {
      var layout = JSON.parse(localStorage.getItem("scape-ui-layout") || "{}");
      if (!layout.panels) return;
      layout.panels.forEach(function(p) {
        var el = document.getElementById(p.id);
        if (!el) return;
        if (p.x !== undefined) { el.style.position = "fixed"; el.style.left = p.x + "px"; el.style.right = "auto"; }
        if (p.y !== undefined) { el.style.position = "fixed"; el.style.top = p.y + "px"; el.style.bottom = "auto"; }
        if (p.w) el.style.width = p.w + "px";
        if (p.h) el.style.height = p.h + "px";
        if (p.transform) el.style.transform = p.transform;
        el.style.display = p.visible ? (el.dataset.origDisplay || "") : "none";
      });
      console.log("[Mode] UI layout restored: " + layout.panels.length + " panels");
    } catch(e) {}
  }



var MODES = { USER: 'user', LUCID: 'lucid', EDIT: 'edit' };
  var _currentMode = MODES.USER;
  var _transitioning = false;
  var _editLock = { locked: false, playerId: null, expires: 0 };
  var _overlay = null;
  var _transitionParticles = [];

  // ═══════════════════════════════════════════
  //  MODE CONTROLLER
  // ═══════════════════════════════════════════
  function setMode(mode, duration) {
    if (_transitioning && mode !== _currentMode) return;
    if (_editLock.locked && mode === MODES.EDIT && _editLock.playerId !== _getMyId()) {
      console.log('[Mode] Edit locked by', _editLock.playerId);
      showNotification('🔒 Edit mode locked by ' + _editLock.playerId);
      return;
    }
    if (mode === _currentMode) return;

    if (_currentMode === MODES.LUCID || _currentMode === MODES.EDIT) autoSaveUILayout();
  var from = _currentMode;
    _transitioning = true;
    duration = duration || (mode === MODES.LUCID ? 400 : 800);

    // Lock edit mode
    if (mode === MODES.EDIT) acquireEditLock();
    if (from === MODES.EDIT) releaseEditLock();

    // Transition
    transitionOut(from, duration / 2, function() {
      _currentMode = mode;
      applyModeEffects(mode);
      transitionIn(mode, duration / 2, function() {
        _transitioning = false;
        updateModeIndicator();
        console.log('[Mode] Switched:', from, '→', mode);
      });
    });
  }

  function toggleMode() {
    var next = _currentMode === MODES.USER ? MODES.LUCID : 
               _currentMode === MODES.LUCID ? MODES.EDIT : MODES.USER;
    setMode(next);
  }

  function getMode() { return _currentMode; }

  // ═══════════════════════════════════════════
  //  EDIT LOCK (multiplayer)
  // ═══════════════════════════════════════════
  function acquireEditLock() {
    _editLock = { locked: true, playerId: _getMyId(), expires: Date.now() + 300000 };
    // Broadcast to peers
    if (typeof socket !== 'undefined' && socket && socket.readyState === WebSocket.OPEN) {
      try { socket.send(JSON.stringify({type:'edit-lock',action:'acquire',playerId:_editLock.playerId})); } catch(e) {}
    }
  }

  function releaseEditLock() {
    _editLock = { locked: false, playerId: null, expires: 0 };
    if (typeof socket !== 'undefined' && socket && socket.readyState === WebSocket.OPEN) {
      try { socket.send(JSON.stringify({type:'edit-lock',action:'release'})); } catch(e) {}
    }
  }

  function _getMyId() { return localStorage.getItem('guest_name') || localStorage.getItem('guest_id') || 'player'; }

  // ═══════════════════════════════════════════
  //  CAMERA EFFECTS PER MODE
  // ═══════════════════════════════════════════
  function applyModeEffects(mode) {
    // Ambient light shift
    if (typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) {
        if (o.isAmbientLight) {
          if (mode === MODES.USER) o.color.set(0x404060);       // Warm
          else if (mode === MODES.LUCID) o.color.set(0x303050);  // Translucent
          else o.color.set(0x202040);                            // Cool
        }
      });
    }

    // UI overlay tint
    if (!_overlay) {
      _overlay = document.createElement('div');
      _overlay.id = 'mode-overlay';
      _overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9998;transition:all 0.6s;';
      document.body.appendChild(_overlay);
    }

    if (mode === MODES.USER) {
      _overlay.style.background = 'transparent';
      document.body.classList.remove('edit-mode', 'lucid-mode');
      document.body.classList.add('user-mode');
    } else if (mode === MODES.LUCID) {
      _overlay.style.background = 'radial-gradient(ellipse at center, transparent 60%, rgba(5,3,20,0.15) 100%)';
      document.body.classList.remove('user-mode', 'edit-mode');
      document.body.classList.add('lucid-mode');
    } else {
      _overlay.style.background = 'radial-gradient(ellipse at center, transparent 50%, rgba(0,0,51,0.12) 100%)';
      document.body.classList.remove('user-mode', 'lucid-mode');
      document.body.classList.add('edit-mode');
    }

    // Triforce lobe activation
    if (window.TriforceLobes) {
      if (mode === MODES.USER) window.TriforceLobes.activate('watcher', 'emissive', 0.2);
      if (mode === MODES.LUCID) window.TriforceLobes.activate('watcher', 'conductive', 0.3);
      if (mode === MODES.EDIT) window.TriforceLobes.activate('watcher', 'receptive', 0.2);
    }

    // Show/hide menu bar
    var menuBar = document.getElementById('scape-menu-bar');
    if (menuBar) menuBar.style.display = (mode === MODES.EDIT) ? 'flex' : 'none';

    // Toggle edit-mode body class for CSS effects
    document.body.classList.toggle('edit-mode', mode === MODES.EDIT);
  }

  // ═══════════════════════════════════════════
  //  TRANSITION ENGINE (dissolve/materialize)
  // ═══════════════════════════════════════════
  function transitionOut(from, duration, cb) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 
      'position:fixed;inset:0;background:rgba(0,0,0,0);z-index:99999;pointer-events:all;transition:all ' + duration + 'ms ease;';
    document.body.appendChild(overlay);

    // Particle burst at cursor
    for (var i = 0; i < 8; i++) _spawnTransitionParticle(from, duration);

    requestAnimationFrame(function() {
      overlay.style.background = 'rgba(5,3,15,0.85)';
      setTimeout(function() { overlay.remove(); if (cb) cb(); }, duration);
    });
  }

  function transitionIn(mode, duration, cb) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 
      'position:fixed;inset:0;background:rgba(5,3,15,0.85);z-index:99999;pointer-events:all;transition:all ' + duration + 'ms ease;';
    document.body.appendChild(overlay);

    for (var i = 0; i < 10; i++) _spawnAppearParticle(mode, duration);

    requestAnimationFrame(function() {
      overlay.style.background = 'rgba(0,0,0,0)';
      setTimeout(function() { overlay.remove(); if (cb) cb(); }, duration);
    });
  }

  function _spawnTransitionParticle(fromMode, duration) {
    var p = document.createElement('div');
    var colors = { user: '#ffaa44', lucid: '#b388ff', edit: '#7170ff' };
    var color = colors[fromMode] || '#7170ff';
    p.style.cssText = 
      'position:fixed;width:4px;height:4px;background:'+color+';border-radius:50%;pointer-events:none;z-index:99999;' +
      'left:'+Math.random()*window.innerWidth+'px;top:'+Math.random()*window.innerHeight+'px;' +
      'transition:all '+duration+'ms ease;opacity:0.8;box-shadow:0 0 8px '+color+';';
    document.body.appendChild(p);
    requestAnimationFrame(function() {
      p.style.transform = 'translate('+((Math.random()-0.5)*100)+'px,'+((Math.random()-0.5)*100)+'px) scale(0)';
      p.style.opacity = '0';
    });
    setTimeout(function() { p.remove(); }, duration + 100);
  }

  function _spawnAppearParticle(mode, duration) {
    var p = document.createElement('div');
    var colors = { user: '#ffaa44', lucid: '#b388ff', edit: '#7170ff' };
    var color = colors[mode] || '#7170ff';
    p.style.cssText = 
      'position:fixed;width:3px;height:3px;background:'+color+';border-radius:50%;pointer-events:none;z-index:99999;' +
      'left:'+Math.random()*window.innerWidth+'px;top:'+Math.random()*window.innerHeight+'px;' +
      'transition:all '+duration+'ms ease;opacity:0;transform:scale(0);box-shadow:0 0 4px '+color+';';
    document.body.appendChild(p);
    requestAnimationFrame(function() {
      p.style.transform = 'translate('+((Math.random()-0.5)*60)+'px,'+((Math.random()-0.5)*60)+'px) scale(1)';
      p.style.opacity = '1';
    });
    setTimeout(function() { p.style.opacity='0';setTimeout(function(){p.remove();},200); }, duration - 200);
  }

  // ═══════════════════════════════════════════
  //  MODE INDICATOR
  // ═══════════════════════════════════════════
  function updateModeIndicator() {
    var el = document.getElementById('mode-indicator');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mode-indicator';
      el.style.cssText = 
        'position:fixed;top:34px;left:50%;transform:translateX(-50%);z-index:99997;' +
        'font-family:monospace;font-size:10px;padding:3px 14px;border-radius:0 0 8px 8px;' +
        'pointer-events:none;transition:all 0.4s;';
      document.body.appendChild(el);
    }

    if (_currentMode === MODES.USER) {
      el.textContent = '👤 USER';
      el.style.background = 'rgba(255,170,68,0.1)';
      el.style.color = '#ffaa44';
      el.style.border = '1px solid rgba(255,170,68,0.2)';
    } else if (_currentMode === MODES.LUCID) {
      el.textContent = '🌙 LUCID';
      el.style.background = 'rgba(176,136,255,0.1)';
      el.style.color = '#b388ff';
      el.style.border = '1px solid rgba(176,136,255,0.2)';
    } else {
      el.textContent = '✏️ EDIT';
      el.style.background = 'rgba(113,112,255,0.1)';
      el.style.color = '#7170ff';
      el.style.border = '1px solid rgba(113,112,255,0.2)';
    }
  }

  function showNotification(msg) {
    var n = document.createElement('div');
    n.style.cssText = 
      'position:fixed;top:70px;left:50%;transform:translateX(-50%);z-index:99999;' +
      'background:rgba(5,5,10,0.95);border:1px solid rgba(255,102,0,0.3);color:#ff6600;' +
      'border-radius:6px;padding:6px 16px;font-size:9px;font-family:monospace;pointer-events:none;' +
      'animation:modeNotifIn 0.3s ease;';
    n.textContent = msg;
    document.body.appendChild(n);
    setTimeout(function() { n.style.opacity='0';n.style.transition='opacity 0.3s';setTimeout(function(){n.remove();},300); }, 2000);
  }

  // ═══════════════════════════════════════════
  //  MODE BUTTON
  // ═══════════════════════════════════════════

  function addOrganizeButton() {
    if (document.getElementById("organize-btn")) return;
    var btn = document.createElement("button");
    btn.id = "organize-btn"; btn.textContent = "🧲";
    btn.title = "UI Field Organizer";
    btn.style.cssText = "position:fixed;top:50px;right:462px;width:36px;height:36px;border-radius:50%;padding:0;font-size:14px;background:rgba(85,187,119,0.1);border:1px solid rgba(85,187,119,0.2);color:#55bb77;cursor:pointer;z-index:99996;display:flex;align-items:center;justify-content:center;";
    btn.onclick = function() {
      var ex = document.getElementById("organize-panel");
      if (ex) { ex.remove(); return; }
      var panel = document.createElement("div");
      panel.id = "organize-panel"; panel.className = "scape-ui";
      panel.style.cssText = "position:fixed;top:100px;right:20px;background:rgba(5,5,10,0.97);border:1px solid rgba(85,187,119,0.2);border-radius:10px;padding:12px;z-index:99998;font-family:monospace;";
      panel.innerHTML = "<div style=color:#55bb77;font-size:11px;font-weight:600;margin-bottom:8px;>🧲 UI FIELD ORGANIZER</div>" +
        ["🧹 Anti-Overlap","📐 Cascade","📚 Stack Vertical","📏 Stack Horizontal","🗂 Auto-Group","💾 Save & Close"].map(function(a,i){
          var acts = ["UIField.organize(5)","UIField.cascade()","UIField.stack('vertical')","UIField.stack('horizontal')","UIField.autoGroup()","document.getElementById('organize-panel').remove()"];
          return "<button class=scape-btn style=display:block;width:100%;margin-bottom:3px;font-size:8px; onclick=\"+acts[i]+\">"+a+"</button>";
        }).join("");
      document.body.appendChild(panel);
      panel.addEventListener("click",function(e){if(e.target===panel)panel.remove();});
    };
    document.body.appendChild(btn);
  }


  function addModeButton() {
    if (document.getElementById('mode-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'mode-btn';
    btn.textContent = '👤';
    btn.title = 'Toggle mode: User → Lucid → Edit (Tab)';
    btn.style.cssText = 
      'position:fixed;top:50px;right:420px;width:36px;height:36px;border-radius:50%;padding:0;font-size:16px;' +
      'background:rgba(255,170,68,0.1);border:1px solid rgba(255,170,68,0.2);cursor:pointer;z-index:99996;' +
      'transition:all 0.3s;display:flex;align-items:center;justify-content:center;';
    btn.onclick = function() { toggleMode(); updateButtonIcon(btn); };
    document.body.appendChild(btn);
  }

  function updateButtonIcon(btn) {
    if (!btn) btn = document.getElementById('mode-btn');
    if (!btn) return;
    if (_currentMode === MODES.USER) { btn.textContent = '👤'; btn.style.background='rgba(255,170,68,0.1)'; btn.style.borderColor='rgba(255,170,68,0.2)'; }
    else if (_currentMode === MODES.LUCID) { btn.textContent = '🌙'; btn.style.background='rgba(176,136,255,0.1)'; btn.style.borderColor='rgba(176,136,255,0.2)'; }
    else { btn.textContent = '✏️'; btn.style.background='rgba(113,112,255,0.1)'; btn.style.borderColor='rgba(113,112,255,0.2)'; }
  }

  // ═══════════════════════════════════════════
  //  KEYBOARD — Tab to toggle, Shift+Tab reverse
  // ═══════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea,[contenteditable]')) return;
    if (e.key === 'Tab' && !e.ctrlKey) {
      e.preventDefault();
      toggleMode();
      updateButtonIcon();
    }
  });

  // ═══════════════════════════════════════════
  //  CSS
  // ═══════════════════════════════════════════

  // ═══════════════════════════════════════════
  //  UI FIELD ORGANIZER — collision avoidance + smart layering
  // ═══════════════════════════════════════════
  var UIField = {
    _snapGrid: 20, _repelForce: 15, _margin: 8, _cascadeOffset: 30,
    
    organize: function(iterations) {
      iterations = iterations || 3;
      var panels = this._getVisiblePanels();
      if (panels.length < 2) return;
      for (var iter = 0; iter < iterations; iter++) {
        var moved = false;
        for (var i = 0; i < panels.length; i++) {
          for (var j = i + 1; j < panels.length; j++) {
            if (this._overlap(panels[i], panels[j])) {
              this._repel(panels[i], panels[j]); moved = true;
            }
          }
        }
        if (!moved) break;
      }
      panels.forEach(function(p) {
        p.el.style.left = this._snap(p.rect.left) + "px";
        p.el.style.top = this._snap(p.rect.top) + "px";
        this._clamp(p);
      }.bind(this));
      console.log("[UIField] Organized " + panels.length + " panels");
    },
    
    cascade: function() {
      var panels = this._getVisiblePanels();
      panels.forEach(function(p, i) {
        p.el.style.left = (20 + i * this._cascadeOffset) + "px";
        p.el.style.top = (60 + i * this._cascadeOffset) + "px";
        p.el.style.right = "auto"; p.el.style.bottom = "auto"; p.el.style.transform = "none";
        this._clamp(p);
      }.bind(this));
    },
    
    stack: function(direction) {
      direction = direction || "vertical";
      var panels = this._getVisiblePanels();
      var x = 20, y = 60;
      panels.forEach(function(p) {
        p.el.style.left = x + "px"; p.el.style.top = y + "px";
        p.el.style.right = "auto"; p.el.style.transform = "none";
        if (direction === "vertical") y += p.rect.height + this._margin;
        else x += p.rect.width + this._margin;
        this._clamp(p);
      }.bind(this));
    },
    
    autoGroup: function() {
      var panels = this._getVisiblePanels();
      var groups = {};
      panels.forEach(function(p) {
        var prefix = p.id.split("-")[0] || "other";
        if (!groups[prefix]) groups[prefix] = [];
        groups[prefix].push(p);
      });
      var groupX = 20;
      Object.keys(groups).forEach(function(key) {
        var groupY = 60;
        groups[key].forEach(function(p) {
          p.el.style.left = groupX + "px"; p.el.style.top = groupY + "px";
          p.el.style.right = "auto"; p.el.style.transform = "none";
          groupY += p.rect.height + this._margin;
          this._clamp(p);
        }.bind(this));
        groupX += 340;
      }.bind(this));
    },
    
    _getVisiblePanels: function() {
      var panels = [];
      document.querySelectorAll(".scape-ui").forEach(function(el) {
        if (el.style.display === "none" || el.offsetWidth < 20) return;
        var rect = el.getBoundingClientRect();
        panels.push({ el: el, id: el.id || "panel", rect: rect });
      });
      return panels;
    },
    
    _overlap: function(a, b) {
      return !(a.rect.right + this._margin < b.rect.left || b.rect.right + this._margin < a.rect.left ||
               a.rect.bottom + this._margin < b.rect.top || b.rect.bottom + this._margin < a.rect.top);
    },
    
    _repel: function(a, b) {
      var overlapX = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      var overlapY = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (overlapX <= 0 || overlapY <= 0) return;
      var pushX = overlapX / 2 + this._margin;
      var pushY = overlapY / 2 + this._margin;
      if (a.rect.left < b.rect.left) { a.el.style.left = (a.rect.left - pushX) + "px"; b.el.style.left = (b.rect.left + pushX) + "px"; }
      else { a.el.style.left = (a.rect.left + pushX) + "px"; b.el.style.left = (b.rect.left - pushX) + "px"; }
      if (a.rect.top < b.rect.top) { a.el.style.top = (a.rect.top - pushY) + "px"; b.el.style.top = (b.rect.top + pushY) + "px"; }
      else { a.el.style.top = (a.rect.top + pushY) + "px"; b.el.style.top = (b.rect.top - pushY) + "px"; }
      a.el.style.right = "auto"; a.el.style.bottom = "auto";
      b.el.style.right = "auto"; b.el.style.bottom = "auto";
      a.el.style.transform = "none"; b.el.style.transform = "none";
    },
    
    _snap: function(v) { return Math.round(v / this._snapGrid) * this._snapGrid; },
    
    _clamp: function(p) {
      var left = parseInt(p.el.style.left) || p.rect.left;
      var top = parseInt(p.el.style.top) || p.rect.top;
      if (left < 0) p.el.style.left = "0px";
      if (top < 40) p.el.style.top = "40px";
      if (left + p.rect.width > window.innerWidth) p.el.style.left = (window.innerWidth - p.rect.width) + "px";
      if (top + p.rect.height > window.innerHeight) p.el.style.top = (window.innerHeight - p.rect.height) + "px";
    }
  };


  if (!document.getElementById('mode-system-css')) {
    var css = document.createElement('style');
    css.id = 'mode-system-css';
    css.textContent = 
      '@keyframes modeNotifIn{from{opacity:0;transform:translate(-50%,-8px)}to{opacity:1;transform:translate(-50%,0)}}' +
      'body.lucid-mode .scape-ui{border-color:rgba(176,136,255,0.15)!important;}' +
      'body.lucid-mode .scape-ui:hover{border-color:rgba(176,136,255,0.35)!important;box-shadow:0 0 10px rgba(176,136,255,0.15)!important;}' +
      'body.user-mode .scape-ui:hover{border-color:rgba(255,170,68,0.3)!important;}';
    document.head.appendChild(css);
  }

  // ═══════════════════════════════════════════
  //  WEBSOCKET — listen for edit lock events
  // ═══════════════════════════════════════════
  setInterval(function() {
    if (typeof socket !== 'undefined' && socket && !socket._modeHooked) {
      var origOnMsg = socket.onmessage;
      socket.addEventListener('message', function(e) {
        try {
          var msg = JSON.parse(e.data);
          if (msg.type === 'edit-lock' && msg.action === 'acquire') {
            _editLock = { locked: true, playerId: msg.playerId, expires: Date.now() + 300000 };
            if (_currentMode === MODES.EDIT && msg.playerId !== _getMyId()) {
              setMode(MODES.USER);
              showNotification('🔒 Edit mode taken by ' + msg.playerId);
            }
          }
          if (msg.type === 'edit-lock' && msg.action === 'release') {
            _editLock = { locked: false, playerId: null, expires: 0 };
          }
        } catch(ex) {}
      });
      socket._modeHooked = true;
      console.log('[Mode] Edit lock WebSocket hooked');
    }
    // Expire stale locks
    if (_editLock.locked && Date.now() > _editLock.expires) {
      releaseEditLock();
    }
  }, 5000);

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  setTimeout(function(){restoreUILayout();}, 3000);
  applyModeEffects(MODES.USER);
  updateModeIndicator();
  addModeButton();
  addOrganizeButton();

  window.ModeController = { setMode: setMode, toggleMode: toggleMode, getMode: getMode, autoArrange: autoArrangeUI, autoSave: autoSaveUILayout, 
    isEditMode: function(){return _currentMode===MODES.EDIT;},
    isLucidMode: function(){return _currentMode===MODES.LUCID;} };
  window.MODES = MODES;

  console.log('[Mode] Dual-mode system loaded — User · Lucid · Edit');
})();
