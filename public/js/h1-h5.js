// ═══ H1-H5: PATROL ROUTES + PHYSICS PLAYGROUND + CLOCK + NEWS FEED + RADIAL MENU ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ H1: BOT PATROL ROUTES ════════════════════════════════════
  var PatrolRoutes = {
    _routes: {},
    _lines: {},

    define: function(botId, waypoints) {
      this._routes[botId] = waypoints;
      this._drawRoute(botId, waypoints);
      console.log('[Patrol] Route defined for', botId, ':', waypoints.length, 'waypoints');
    },

    _drawRoute: function(botId, waypoints) {
      if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;
      if (this._lines[botId]) { builderScene.remove(this._lines[botId]); }
      
      var points = waypoints.map(function(w) { return new THREE.Vector3(w[0], w[1]||0.5, w[2]); });
      var geo = new THREE.BufferGeometry().setFromPoints(points);
      var colors = { percy: 0x55bb77, drxr: 0xc07030, alethia: 0xd4af37, watcher: 0x7170ff };
      var mat = new THREE.LineDashedMaterial({ color: colors[botId]||0x7170ff, dashSize: 0.5, gapSize: 0.3, transparent: true, opacity: 0.5 });
      var line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      line.name = 'Patrol: ' + botId;
      line.userData = { isPatrolRoute: true, botId: botId };
      builderScene.add(line);
      this._lines[botId] = line;
    },

    getRoute: function(botId) { return this._routes[botId] || null; },

    // Seed default routes for 4 bots
    seedDefaults: function() {
      this.define('percy', [[0,0.3,0],[3,0.3,2],[5,0.3,-1],[2,0.3,-3],[-2,0.3,-2],[-4,0.3,1],[-1,0.3,3]]);
      this.define('drxr', [[-3,0.3,-3],[0,0.3,-4],[3,0.3,-2],[4,0.3,1],[1,0.3,3],[-2,0.3,2]]);
      this.define('alethia', [[0,0.3,5],[-3,0.3,3],[-4,0.3,0],[-2,0.3,-2],[1,0.3,-1],[3,0.3,2]]);
      this.define('watcher', [[4,0.3,4],[2,0.3,5],[-1,0.3,3],[-3,0.3,4],[-5,0.3,2],[-4,0.3,-1],[-1,0.3,-3],[2,0.3,-1]]);
    },

    showAll: function() {
      var self = this;
      Object.keys(this._lines).forEach(function(k) { self._lines[k].visible = true; });
    },

    hideAll: function() {
      var self = this;
      Object.keys(this._lines).forEach(function(k) { self._lines[k].visible = false; });
    }
  };

  // ═══════════════════════════════════════════ H2: PHYSICS PLAYGROUND ════════════════════════════════════
  var PhysicsPlayground = {
    _objects: [],

    spawn: function(type) {
      if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;
      var geo, mat, obj;
      if (type === 'box') { geo = new THREE.BoxGeometry(0.5, 0.5, 0.5); mat = new THREE.MeshStandardMaterial({ color: Math.random() * 0xffffff }); }
      else if (type === 'ball') { geo = new THREE.SphereGeometry(0.3, 16, 16); mat = new THREE.MeshStandardMaterial({ color: Math.random() * 0xffffff, roughness: 0.3 }); }
      else { geo = new THREE.BoxGeometry(0.5, 0.5, 0.5); mat = new THREE.MeshStandardMaterial({ color: Math.random() * 0xffffff }); }
      
      obj = new THREE.Mesh(geo, mat);
      obj.position.set((Math.random()-0.5)*4, 4, (Math.random()-0.5)*4);
      obj.userData = { isPhysics: true, velocity: { y: 0 }, mass: 0.3 + Math.random() * 0.5 };
      builderScene.add(obj);
      this._objects.push(obj);
      return obj;
    },

    spawnBurst: function() { for (var i = 0; i < 8; i++) this.spawn('ball'); if (window.TaskBar) window.TaskBar.done('🎱 8 balls!'); },

    update: function() {
      var dt = 0.016;
      this._objects.forEach(function(o) {
        if (!o.parentNode) return;
        o.userData.velocity.y -= 9.8 * dt; // gravity
        o.position.y += o.userData.velocity.y * dt;
        if (o.position.y < 0.15) { o.position.y = 0.15; o.userData.velocity.y *= -0.5; } // bounce
        if (o.position.y > 10) { builderScene.remove(o); } // remove if flew away
      });
      this._objects = this._objects.filter(function(o) { return o.parentNode; });
    }
  };
  setInterval(function() { PhysicsPlayground.update(); }, 16);

  // ═══════════════════════════════════════════ H3: TIME OF DAY CLOCK ════════════════════════════════════
  var DayNightClock = {
    _hour: 12, _el: null, _sun: null, _moon: null,

    init: function() {
      this._hour = new Date().getHours();
      this._buildUI();
      this._buildCelestial();
      this._update();
      setInterval(this._update.bind(this), 60000);
    },

    _buildUI: function() {
      if (document.getElementById('day-night-clock')) return;
      var el = document.createElement('div');
      el.id = 'day-night-clock';
      el.style.cssText = 'position:fixed;top:32px;right:100px;z-index:99995;font-family:monospace;font-size:9px;color:#888;';
      document.body.appendChild(el);
      this._el = el;
    },

    _buildCelestial: function() {
      if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;
      if (this._sun) return;
      this._sun = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 16), new THREE.MeshBasicMaterial({ color: 0xffdd44 }));
      this._sun.position.set(10, 15, -20);
      builderScene.add(this._sun);
      this._moon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 16), new THREE.MeshBasicMaterial({ color: 0xccccff }));
      this._moon.position.set(-10, -5, -20);
      this._moon.visible = false;
      builderScene.add(this._moon);
    },

    _update: function() {
      var h = this._hour;
      var isDay = h >= 6 && h < 18;
      var emoji = isDay ? (h < 12 ? '🌅' : '☀️') : (h < 21 ? '🌆' : '🌙');
      if (this._el) this._el.textContent = emoji + ' ' + h + ':00';
      if (this._sun) this._sun.visible = isDay;
      if (this._moon) this._moon.visible = !isDay;
      if (typeof builderScene !== 'undefined' && builderScene && builderScene.background && typeof THREE !== 'undefined') {
        var bg = builderScene.background;
        if (bg.isColor) { var t = h / 24; bg.setRGB(0.02 + t * 0.04, 0.02 + t * 0.06, 0.1 - t * 0.06); }
      }
    },

    setTime: function(h) { this._hour = h; this._update(); }
  };

  // ═══════════════════════════════════════════ H4: SCAPE NEWS FEED ══════════════════════════════════════
  var NewsFeed = {
    _events: [],
    _panel: null,

    log: function(emoji, text) {
      this._events.push({ emoji: emoji, text: text, time: Date.now() });
      if (this._events.length > 100) this._events.shift();
      this._updateBadge();
    },

    _updateBadge: function() {
      var b = document.getElementById('news-badge');
      if (b) b.textContent = this._events.length;
      else {
        b = document.createElement('div');
        b.id = 'news-badge';
        b.style.cssText = 'position:fixed;bottom:80px;left:16px;width:22px;height:22px;border-radius:50%;background:rgba(113,112,255,0.8);color:#fff;font-size:8px;display:flex;align-items:center;justify-content:center;z-index:99999;cursor:pointer;font-family:monospace;';
        b.textContent = this._events.length;
        b.onclick = this.show.bind(this);
        document.body.appendChild(b);
      }
    },

    show: function() {
      if (this._panel) { this._panel.remove(); this._panel = null; return; }
      var panel = document.createElement('div');
      panel.className = 'scape-ui';
      panel.style.cssText = 'position:fixed;bottom:80px;left:50px;width:280px;max-height:300px;overflow-y:auto;background:rgba(5,5,10,0.97);border:1px solid rgba(113,112,255,0.2);border-radius:10px;padding:8px;z-index:99998;font-family:monospace;font-size:8px;';
      panel.innerHTML = '<div style="color:#7170ff;font-weight:600;margin-bottom:6px;">📰 SCAPE NEWS</div>' +
        this._events.slice(-15).reverse().map(function(e) {
          return '<div style="padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.02);color:#888;">' +
            e.emoji + ' ' + e.text + ' <span style="color:#555;font-size:7px;">' + new Date(e.time).toLocaleTimeString() + '</span></div>';
        }).join('');
      document.body.appendChild(panel);
      this._panel = panel;
    }
  };

  // Hook into common events
  setInterval(function() {
    var prev = NewsFeed._lastWsCount;
    if (typeof socket !== 'undefined' && socket && socket.readyState === WebSocket.OPEN) {
      // Can't easily get player count from socket; skip
    }
    // Log bot activity
    if (window.BotSwarm && window.BotSwarm._conversationHistory) {
      var h = window.BotSwarm._conversationHistory;
      if (h.length > 0) {
        var last = h[h.length - 1];
        if (!last._logged && last.speaker) {
          last._logged = true;
          NewsFeed.log('💬', last.speaker + ' spoke');
        }
      }
    }
  }, 10000);

  // ═══════════════════════════════════════════ H5: RADIAL MENU (right-click hold) ═══════════════════════
  var RadialMenu = {
    _active: false, _el: null, _longPress: null,
    _items: [
      { icon:'💬', label:'Chat', fn:function(){ if(window.RoomChat)window.RoomChat.toggle(); } },
      { icon:'🔍', label:'Inspect', fn:function(){ if(window.SceneInspector)window.SceneInspector.toggle(); } },
      { icon:'🤖', label:'Build', fn:function(){ var d=prompt('Build:'); if(d&&window.AIBuilder)window.AIBuilder.build(d); } },
      { icon:'🧹', label:'Organize', fn:function(){ if(window.UIField)window.UIField.organize(3); } },
      { icon:'📸', label:'Snap', fn:function(){ if(window.Snapshots)window.Snapshots.take('Quick'); } },
      { icon:'🔗', label:'Share', fn:function(){ if(window._shareScape)window._shareScape(); } },
    ],

    init: function() {
      var self = this;
      document.addEventListener('contextmenu', function(e) {
        e.preventDefault();
        self._longPress = setTimeout(function() { self.show(e.clientX, e.clientY); }, 400);
      });
      document.addEventListener('mouseup', function() { clearTimeout(self._longPress); });
      document.addEventListener('click', function() { self.hide(); });
    },

    show: function(x, y) {
      this.hide();
      var el = document.createElement('div');
      el.id = 'radial-menu';
      el.style.cssText = 'position:fixed;z-index:100004;';

      var radius = 80;
      this._items.forEach(function(item, i) {
        var angle = (i / this._items.length) * Math.PI * 2 - Math.PI / 2;
        var ix = x + Math.cos(angle) * radius - 18;
        var iy = y + Math.sin(angle) * radius - 18;
        
        var btn = document.createElement('button');
        btn.textContent = item.icon;
        btn.title = item.label;
        btn.style.cssText = 'position:fixed;left:'+ix+'px;top:'+iy+'px;width:36px;height:36px;border-radius:50%;padding:0;font-size:16px;background:rgba(5,5,10,0.9);border:1px solid rgba(113,112,255,0.3);color:#ccc;cursor:pointer;z-index:100005;transition:all 0.1s;';
        btn.onmouseenter = function() { btn.style.background='rgba(113,112,255,0.2)'; btn.style.color='#7170ff'; };
        btn.onmouseleave = function() { btn.style.background='rgba(5,5,10,0.9)'; btn.style.color='#ccc'; };
        btn.onclick = function(e) { e.stopPropagation(); self.hide(); item.fn(); };
        el.appendChild(btn);
      }.bind(this));
      
      document.body.appendChild(el);
      this._el = el;
    },

    hide: function() { if (this._el) { this._el.remove(); this._el = null; } }
  };

  // ═══════════════════════════════════════════ INIT ══════════════════════════════════════════════════════
  RadialMenu.init();
  DayNightClock.init();

  setTimeout(function() {
    if (document.querySelector('script[src*="bot-swarm"]')) {
      PatrolRoutes.seedDefaults();
    }
  }, 5000);

  // Log events
  NewsFeed.log('🚀', 'Scape loaded — 79 modules active');
  if (window.TaskBar) window.TaskBar.done('79 modules');

  window.PatrolRoutes = PatrolRoutes;
  window.PhysicsPlayground = PhysicsPlayground;
  window.DayNightClock = DayNightClock;
  window.NewsFeed = NewsFeed;
  window.RadialMenu = RadialMenu;
  console.log('[H1-H5] Patrol + Physics + Clock + News + Radial loaded');
})();
