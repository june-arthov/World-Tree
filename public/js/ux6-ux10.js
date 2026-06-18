// ═══ UX6-UX8: SOUND DESIGN + COLLABORATIVE UI + HAPTICS ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  UX6: UI SOUND DESIGN
  // ═══════════════════════════════════════════
  var UISound = {
    _ctx: null,
    _enabled: true,
    _volume: 0.15,

    init: function() {
      try { this._ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e) {}
      this._wireSounds();
    },

    _tone: function(freq, duration, type, vol) {
      if (!this._ctx || !this._enabled) return;
      type = type || 'sine';
      var osc = this._ctx.createOscillator();
      var gain = this._ctx.createGain();
      osc.type = type; osc.frequency.value = freq;
      gain.gain.setValueAtTime((vol||this._volume) * 0.3, this._ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this._ctx.currentTime + duration);
      osc.connect(gain); gain.connect(this._ctx.destination);
      osc.start(); osc.stop(this._ctx.currentTime + duration);
    },

    click: function() { this._tone(800, 0.05, 'sine', 0.1); },
    snap: function() { this._tone(1200, 0.08, 'sine', 0.08); this._tone(600, 0.06, 'triangle', 0.05); },
    open: function() { this._tone(400, 0.1, 'sine', 0.1); setTimeout(function(){this._tone(600,0.1,'sine',0.08);}.bind(this), 50); },
    close: function() { this._tone(600, 0.08, 'sine', 0.08); setTimeout(function(){this._tone(400,0.1,'sine',0.1);}.bind(this), 50); },
    modeSwitch: function() { this._tone(300, 0.15, 'triangle', 0.12); this._tone(500, 0.1, 'sine', 0.08); this._tone(700, 0.05, 'sine', 0.05); },
    wishlist: function() { this._tone(880, 0.1, 'sine', 0.1); setTimeout(function(){this._tone(1320,0.15,'sine',0.08);}.bind(this), 80); },
    error: function() { this._tone(200, 0.2, 'square', 0.1); },
    success: function() { this._tone(523, 0.08, 'sine', 0.1); setTimeout(function(){this._tone(659,0.08,'sine',0.08);setTimeout(function(){this._tone(784,0.12,'sine',0.06);}.bind(this),80);}.bind(this), 80); },

    _wireSounds: function() {
      var self = this;
      document.addEventListener('click', function(e) {
        if (e.target.closest('.scape-btn')) self.click();
        if (e.target.closest('.scape-star')) self.wishlist();
      });
      // Hook mode switch
      setInterval(function() {
        var mode = window.ModeController ? window.ModeController.getMode() : null;
        if (mode && mode !== window._lastModeSound) { self.modeSwitch(); window._lastModeSound = mode; }
      }, 500);
    }
  };

  // ═══════════════════════════════════════════
  //  UX7: COLLABORATIVE UI — ghost cursors
  // ═══════════════════════════════════════════
  var CollaborativeUI = {
    _cursors: {},   // playerId → { x, y, name, color }
    _myColor: '#7170ff',

    init: function() {
      this._myColor = '#' + Math.floor(Math.random()*16777215).toString(16).padStart(6,'0');
      document.addEventListener('mousemove', this._broadcastCursor.bind(this));
      this._wireSocket();
    },

    _broadcastCursor: function(e) {
      if (typeof socket === 'undefined' || !socket || socket.readyState !== WebSocket.OPEN) return;
      try {
        socket.send(JSON.stringify({
          type: 'cursor-move',
          x: e.clientX, y: e.clientY,
          name: localStorage.getItem('guest_name') || 'player',
          color: this._myColor
        }));
      } catch(ex) {}
    },

    _wireSocket: function() {
      var self = this;
      setInterval(function() {
        if (typeof socket === 'undefined' || !socket || socket._collabHooked) return;
        socket.addEventListener('message', function(e) {
          try {
            var msg = JSON.parse(e.data);
            if (msg.type === 'cursor-move') {
              self._updateCursor(msg.name, msg.x, msg.y, msg.color);
            }
          } catch(ex) {}
        });
        socket._collabHooked = true;
      }, 3000);
    },

    _updateCursor: function(name, x, y, color) {
      var id = name + '-cursor';
      var el = document.getElementById(id);
      if (!el) {
        el = document.createElement('div');
        el.id = id; el.className = 'ghost-cursor';
        el.style.cssText = 'position:fixed;pointer-events:none;z-index:99999;font-size:10px;font-family:monospace;transition:all 0.1s;';
        el.innerHTML = '<span style="font-size:14px;">▼</span><span style="background:rgba(0,0,0,0.7);color:white;border-radius:3px;padding:1px 4px;font-size:8px;">' + name + '</span>';
        el.style.color = color;
        document.body.appendChild(el);
      }
      el.style.left = x + 'px';
      el.style.top = (y - 5) + 'px';
      this._cursors[name] = { x: x, y: y, color: color };
      // Auto-remove after 5s of inactivity
      clearTimeout(el._timeout);
      el._timeout = setTimeout(function() { el.remove(); delete CollaborativeUI._cursors[name]; }, 5000);
    }
  };

  // ═══════════════════════════════════════════
  //  UX8: HAPTIC FEEDBACK
  // ═══════════════════════════════════════════
  var Haptics = {
    _enabled: true,

    vibrate: function(pattern) {
      if (!this._enabled || !navigator.vibrate) return;
      try { navigator.vibrate(pattern); } catch(e) {}
    },

    snap: function() { this.vibrate(10); },
    dock: function() { this.vibrate([5, 20, 10]); },
    click: function() { this.vibrate(5); },
    modeSwitch: function() { this.vibrate([15, 30, 15, 30, 30]); },
    wishlist: function() { this.vibrate([10, 20, 10, 20, 20]); },
    error: function() { this.vibrate([50, 30, 50]); },

    init: function() {
      document.addEventListener('click', function(e) {
        if (e.target.closest('.scape-btn')) Haptics.click();
        if (e.target.closest('.scape-star')) Haptics.wishlist();
      });
    }
  };

  // ═══════════════════════════════════════════
  //  UX9+UX10 quick embed
  // ═══════════════════════════════════════════
  var LayoutTemplates = {
    exportLayout: function() {
      var layout = { panels: [], timestamp: new Date().toISOString(), format: 'scape-layout-v1' };
      document.querySelectorAll('.scape-ui').forEach(function(el) {
        if (el.offsetWidth < 10) return;
        var r = el.getBoundingClientRect();
        layout.panels.push({ id: el.id, x: r.left, y: r.top, w: r.width, h: r.height, v: el.style.display !== 'none' });
      });
      var blob = new Blob([JSON.stringify(layout, null, 2)], {type:'application/json'});
      var url = URL.createObjectURL(blob); var a = document.createElement('a');
      a.href = url; a.download = 'scape-layout-' + Date.now() + '.layout';
      a.click(); setTimeout(function(){URL.revokeObjectURL(url);},100);
    }
  };

  var AdaptiveUI = {
    init: function() {
      var self = this;
      window.addEventListener('resize', function() { self.adapt(); });
      this.adapt();
    },
    adapt: function() {
      var w = window.innerWidth;
      if (w < 768) { document.body.classList.add('mobile'); document.body.classList.remove('tablet','desktop'); }
      else if (w < 1200) { document.body.classList.add('tablet'); document.body.classList.remove('mobile','desktop'); }
      else { document.body.classList.add('desktop'); document.body.classList.remove('mobile','tablet'); }
    }
  };

  // ═══════════════════════════════════════════
  //  CSS for responsive
  // ═══════════════════════════════════════════
  if (!document.getElementById('ux-pro-css')) {
    var css = document.createElement('style'); css.id = 'ux-pro-css';
    css.textContent = 
      '.ghost-cursor{pointer-events:none!important}' +
      '@media(max-width:767px){body.mobile .scape-ui{width:90%!important;left:5%!important;right:5%!important;max-height:40vh!important}}' +
      '@media(min-width:768px) and (max-width:1199px){body.tablet .scape-ui{max-width:50%!important}}';
    document.head.appendChild(css);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  UISound.init();
  CollaborativeUI.init();
  Haptics.init();
  AdaptiveUI.init();

  window.UISound = UISound;
  window.CollaborativeUI = CollaborativeUI;
  window.Haptics = Haptics;
  window.LayoutTemplates = LayoutTemplates;
  console.log('[UX6-UX10] Sound + Collaborative + Haptics + Templates + Adaptive loaded');
})();
