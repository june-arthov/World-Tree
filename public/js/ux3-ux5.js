// ═══ UX3-UX5: SMART LAYOUTS + GESTURES + VOICE ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  UX3: SMART LAYOUTS — 4 saved slots
  // ═══════════════════════════════════════════
  var SmartLayouts = {
    _slots: {},

    init: function() {
      try { this._slots = JSON.parse(localStorage.getItem('scape-layouts') || '{}'); } catch(e) { this._slots = {}; }
      if (Object.keys(this._slots).length === 0) this._createDefaults();
    },

    _createDefaults: function() {
      this._slots = {
        builder: { name: '🔧 Builder', desc: 'Tools left, viewport center' },
        social: { name: '💬 Social', desc: 'Chat full, users visible' },
        minimal: { name: '◽ Minimal', desc: 'Only HUD, clean viewport' },
        pro: { name: '⚡ Pro', desc: 'All panels cascaded' }
      };
      this._save();
    },

    save: function(slotName) {
      var layout = { name: slotName, panels: [], timestamp: new Date().toISOString() };
      document.querySelectorAll('.scape-ui').forEach(function(el) {
        if (el.offsetWidth < 10) return;
        var r = el.getBoundingClientRect();
        layout.panels.push({ id: el.id, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), visible: el.style.display !== 'none' });
      });
      this._slots[slotName] = layout;
      this._save();
      if (window.TaskBar) window.TaskBar.done('💾 Layout saved: ' + slotName);
    },

    load: function(slotName) {
      var layout = this._slots[slotName];
      if (!layout || !layout.panels) return;
      layout.panels.forEach(function(p) {
        var el = document.getElementById(p.id);
        if (!el) return;
        el.style.position = 'fixed'; el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
        el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
        if (p.w) el.style.width = p.w + 'px';
        if (p.h) el.style.height = p.h + 'px';
        el.style.display = p.visible ? '' : 'none';
      });
      if (window.TaskBar) window.TaskBar.done('📂 Layout loaded: ' + slotName);
    },

    getSlots: function() { return this._slots; },
    _save: function() { try { localStorage.setItem('scape-layouts', JSON.stringify(this._slots)); } catch(e) {} }
  };

  // ═══════════════════════════════════════════
  //  UX4: GESTURE SYSTEM
  // ═══════════════════════════════════════════
  var GestureSystem = {
    _touches: {},
    _pinchStartDist: 0,
    _pinchPanel: null,
    _pinchStartW: 0, _pinchStartH: 0,
    _swipePanel: null,
    _swipeStart: { x: 0, y: 0 },

    init: function() {
      var self = this;
      document.addEventListener('touchstart', function(e) { self._onTouchStart(e); }, {passive:false});
      document.addEventListener('touchmove', function(e) { self._onTouchMove(e); }, {passive:false});
      document.addEventListener('touchend', function(e) { self._onTouchEnd(e); });
    },

    _onTouchStart: function(e) {
      if (e.touches.length === 2) {
        // Pinch start
        var t1 = e.touches[0], t2 = e.touches[1];
        this._pinchStartDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        var el = document.elementFromPoint((t1.clientX+t2.clientX)/2, (t1.clientY+t2.clientY)/2);
        this._pinchPanel = el ? el.closest('.scape-ui') : null;
        if (this._pinchPanel) { this._pinchStartW = this._pinchPanel.offsetWidth; this._pinchStartH = this._pinchPanel.offsetHeight; }
      }
      if (e.touches.length === 1) {
        this._swipePanel = e.target.closest('.scape-ui');
        this._swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
      // Three-finger tap = organize all
      if (e.touches.length === 3 && window.UIField) { window.UIField.organize(3); }
    },

    _onTouchMove: function(e) {
      if (e.touches.length === 2 && this._pinchPanel && this._pinchStartDist > 0) {
        e.preventDefault();
        var t1 = e.touches[0], t2 = e.touches[1];
        var dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        var scale = dist / this._pinchStartDist;
        this._pinchPanel.style.width = Math.max(200, Math.round(this._pinchStartW * scale)) + 'px';
        this._pinchPanel.style.height = Math.max(100, Math.round(this._pinchStartH * scale)) + 'px';
      }
    },

    _onTouchEnd: function(e) {
      if (this._swipePanel) {
        var dx = (e.changedTouches[0] ? e.changedTouches[0].clientX : 0) - this._swipeStart.x;
        // Swipe right to dismiss
        if (dx > 150 && this._swipePanel) { this._swipePanel.style.display = 'none'; }
        this._swipePanel = null;
      }
      this._pinchPanel = null; this._pinchStartDist = 0;
    }
  };

  // ═══════════════════════════════════════════
  //  UX5: VOICE COMMANDS
  // ═══════════════════════════════════════════
  var VoiceCommands = {
    _recognition: null,
    _listening: false,
    _wakeWord: 'scape',

    init: function() {
      var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) { console.log('[UX5] Speech recognition not available'); return; }

      this._recognition = new SpeechRecognition();
      this._recognition.continuous = true;
      this._recognition.interimResults = false;
      this._recognition.lang = 'en-US';

      var self = this;
      this._recognition.onresult = function(e) {
        var transcript = e.results[e.results.length-1][0].transcript.toLowerCase().trim();
        console.log('[UX5] Heard:', transcript);
        self._execute(transcript);
      };
      this._recognition.onerror = function(e) { if (e.error !== 'no-speech') console.log('[UX5] Voice error:', e.error); };

      console.log('[UX5] Voice commands ready — wake word: "' + this._wakeWord + '"');
    },

    start: function() {
      if (!this._recognition || this._listening) return;
      try { this._recognition.start(); this._listening = true; } catch(e) {}
    },

    stop: function() {
      if (!this._recognition) return;
      try { this._recognition.stop(); this._listening = false; } catch(e) {}
    },

    toggle: function() {
      if (this._listening) this.stop(); else this.start();
    },

    _execute: function(command) {
      var maps = {
        'enter edit mode': function() { if (window.ModeController) window.ModeController.setMode('edit'); },
        'exit edit mode': function() { if (window.ModeController) window.ModeController.setMode('user'); },
        'arrange panels': function() { if (window.UIField) window.UIField.organize(3); },
        'open chat': function() { if (window.RoomChat) window.RoomChat.toggle(); },
        'open terminal': function() { if (window.AgentTerminal) window.AgentTerminal.toggle(); },
        'save layout': function() { SmartLayouts.save('voice-save'); },
        'take screenshot': function() { var c=document.querySelector('canvas');if(c){var a=document.createElement('a');a.href=c.toDataURL();a.download='scape.png';a.click();} },
        'focus mode': function() { if (window.FocusMode) { var p=document.querySelector('.scape-ui:not([style*=\"display: none\"])'); if(p)window.FocusMode.toggle(p); } },
        'clear focus': function() { if (window.FocusMode) window.FocusMode.exit(); },
      };

      var matched = Object.keys(maps).find(function(k) { return command.indexOf(k) >= 0; });
      if (matched) {
        maps[matched]();
        if (window.TaskBar) window.TaskBar.done('🎤 ' + matched);
      }
    }
  };

  // ═══════════════════════════════════════════
  //  LAYOUT PANEL
  // ═══════════════════════════════════════════
  function showLayoutPanel() {
    var ex = document.getElementById('layout-panel');
    if (ex) { ex.remove(); return; }

    var slots = SmartLayouts.getSlots();
    var panel = document.createElement('div');
    panel.id = 'layout-panel'; panel.className = 'scape-ui';
    panel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(5,5,10,0.97);border:1px solid rgba(85,187,119,0.2);border-radius:10px;padding:12px;z-index:99998;font-family:monospace;';

    panel.innerHTML = '<div style="color:#55bb77;font-size:11px;font-weight:600;margin-bottom:8px;">📐 SMART LAYOUTS</div>' +
      Object.keys(slots).map(function(k) {
        var s = slots[k];
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.02);">' +
          '<div><span style="color:#ccc;font-size:9px;">' + s.name + '</span><span style="color:#555;font-size:7px;margin-left:4px;">' + (s.desc||'') + '</span></div>' +
          '<div style="display:flex;gap:3px;">' +
          '<button class="scape-btn green" style="font-size:7px;padding:2px 6px;" onclick="SmartLayouts.load(\''+k+'\');document.getElementById(\"layout-panel\").remove();">Load</button>' +
          '<button class="scape-btn" style="font-size:7px;padding:2px 6px;" onclick="SmartLayouts.save(\''+k+'\');">💾</button>' +
          '</div></div>';
      }).join('');

    document.body.appendChild(panel);
    panel.addEventListener('click',function(e){if(e.target===panel)panel.remove();});
  }

  // ═══════════════════════════════════════════
  //  BUTTONS
  // ═══════════════════════════════════════════
  function addButtons() {
    if (!document.getElementById('layout-btn')) {
      var lb = document.createElement('button');
      lb.id = 'layout-btn'; lb.textContent = '📐'; lb.title = 'Smart Layouts';
      lb.style.cssText = 'position:fixed;top:90px;right:505px;width:36px;height:36px;border-radius:50%;padding:0;font-size:14px;background:rgba(85,187,119,0.1);border:1px solid rgba(85,187,119,0.2);color:#55bb77;cursor:pointer;z-index:99996;display:flex;align-items:center;justify-content:center;';
      lb.onclick = showLayoutPanel;
      document.body.appendChild(lb);
    }
    if (!document.getElementById('voice-btn')) {
      var vb = document.createElement('button');
      vb.id = 'voice-btn'; vb.textContent = '🎤'; vb.title = 'Voice Commands';
      vb.style.cssText = 'position:fixed;top:90px;right:547px;width:36px;height:36px;border-radius:50%;padding:0;font-size:14px;background:rgba(255,102,0,0.1);border:1px solid rgba(255,102,0,0.2);color:#ff6600;cursor:pointer;z-index:99996;display:flex;align-items:center;justify-content:center;';
      vb.onclick = function() { VoiceCommands.toggle(); vb.style.background = VoiceCommands._listening ? 'rgba(255,102,0,0.25)' : 'rgba(255,102,0,0.1)'; };
      document.body.appendChild(vb);
    }
  }

  SmartLayouts.init();
  GestureSystem.init();
  VoiceCommands.init();
  setTimeout(addButtons, 3500);

  window.SmartLayouts = SmartLayouts;
  window.GestureSystem = GestureSystem;
  window.VoiceCommands = VoiceCommands;
  console.log('[UX3-UX5] Smart Layouts + Gestures + Voice loaded');
})();
