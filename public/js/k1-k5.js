// ═══ K1-K5: BOOKMARKS + OBJECT SEARCH + MEASUREMENTS + PATH EDITOR + PERF MODE ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ K1: SCENE BOOKMARKS ══════════════════════════════════════
  var Bookmarks = {
    _bookmarks: [],
    init: function() { try { this._bookmarks = JSON.parse(localStorage.getItem('scape-bookmarks')||'[]'); } catch(e) { this._bookmarks = []; } },
    save: function(name) {
      if (typeof builderCamera === 'undefined' || !builderCamera) return;
      this._bookmarks.push({ name: name || ('View '+(this._bookmarks.length+1)), pos: [builderCamera.position.x, builderCamera.position.y, builderCamera.position.z], time: Date.now() });
      if (this._bookmarks.length > 20) this._bookmarks.shift();
      this._persist();
      if (window.TaskBar) window.TaskBar.done('📍 ' + name);
    },
    jump: function(idx) {
      var b = this._bookmarks[idx]; if (!b || typeof builderCamera === 'undefined' || !builderCamera) return;
      builderCamera.position.set(b.pos[0], b.pos[1], b.pos[2]);
      if (window.OrbitControls && window.OrbitControls.target) window.OrbitControls.target.set(b.pos[0], b.pos[1]-1, b.pos[2]-3);
      if (window.TaskBar) window.TaskBar.done('📍 Jumped: ' + b.name);
    },
    getAll: function() { return this._bookmarks; },
    _persist: function() { try { localStorage.setItem('scape-bookmarks', JSON.stringify(this._bookmarks)); } catch(e) {} }
  };

  function showBookmarks() {
    if (!window.Panel) return;
    window.Panel.create('bookmarks', { icon:'📍', title:'CAMERA BOOKMARKS', accent:'#00bcd4', width:340, height:360 });
    var bookmarks = Bookmarks.getAll();
    var html = bookmarks.length === 0 ? '<div style="color:#555;text-align:center;padding:20px;">No bookmarks saved</div>' :
      bookmarks.map(function(b, i) {
        return '<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.01);display:flex;align-items:center;gap:6px;cursor:pointer;font-size:9px;" ' +
          'onmouseenter="this.style.background=\'rgba(0,188,212,0.05)\'" onmouseleave="this.style.background=\'transparent\'" ' +
          'onclick="Bookmarks.jump('+i+');">' +
          '<span style="color:#00bcd4;">📍</span><span style="color:#ccc;flex:1;">'+b.name+'</span>' +
          '<span style="color:#555;font-size:7px;">'+new Date(b.time).toLocaleTimeString()+'</span></div>';
      }).join('');
    html += '<div style="margin-top:8px;"><button class="scape-btn" onclick="Bookmarks.save(prompt(\"Name:\")||\"View\");Panel.hide(\"bookmarks\");showBookmarks();">📍 Save Current View</button></div>';
    window.Panel.setContent('bookmarks', html);
    window.Panel.toggle('bookmarks');
  }

  // ═══════════════════════════════════════════ K2: OBJECT SEARCH ════════════════════════════════════════
  function showObjectSearch() {
    if (!window.Panel) return;
    window.Panel.create('objsearch', { icon:'🔎', title:'OBJECT SEARCH', accent:'#ffaa44', width:360, height:400 });

    function render(query) {
      if (typeof builderScene === 'undefined' || !builderScene) { window.Panel.setContent('objsearch', '<div style="color:#555;text-align:center;padding:20px;">No scene</div>'); return; }
      query = (query || '').toLowerCase();
      var results = [];
      builderScene.traverse(function(o) {
        var name = (o.name || '').toLowerCase();
        var type = o.isMesh ? 'mesh' : o.isGroup ? 'group' : o.isLight ? 'light' : 'other';
        if (!query || name.indexOf(query) >= 0 || type.indexOf(query) >= 0) {
          results.push({ name: o.name||'(unnamed)', type: type, obj: o, pos: o.position });
        }
      });
      var html = '<input class="scape-input" id="objsearch-input" style="width:100%;margin-bottom:8px;" placeholder="Search objects... (name or type)" oninput="window._objSearchRender(this.value)" autofocus>';
      html += '<div style="color:#555;font-size:8px;margin-bottom:4px;">' + results.length + ' results</div>';
      html += results.slice(0, 40).map(function(r) {
        var icons = { mesh:'◻', group:'📁', light:'💡', other:'○' };
        return '<div style="padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.01);display:flex;align-items:center;gap:4px;font-size:8px;cursor:pointer;" ' +
          'onmouseenter="this.style.background=\'rgba(113,112,255,0.06)\'" onmouseleave="this.style.background=\'transparent\'" ' +
          'onclick="window._objJumpTo('+r.pos.x+','+r.pos.y+','+r.pos.z+')">' +
          '<span>'+(icons[r.type]||'○')+'</span><span style="color:#ccc;flex:1;">'+r.name.slice(0,40)+'</span>' +
          '<span style="color:#555;">'+r.type+'</span></div>';
      }).join('');
      window.Panel.setContent('objsearch', html);
    }

    window._objSearchRender = render;
    render('');
    window.Panel.toggle('objsearch');
    setTimeout(function() { var inp = document.getElementById('objsearch-input'); if (inp) inp.focus(); }, 200);
  }

  // ═══════════════════════════════════════════ K3: QUICK MEASUREMENTS ═══════════════════════════════════
  var Measure = {
    _points: [], _markers: [], _lines: [], _active: false,

    start: function() {
      this._active = true; this._points = []; this.clearMarkers();
      if (window.TaskBar) window.TaskBar.doing('📏 Click scene to measure');
    },

    stop: function() { this._active = false; this.clearMarkers(); },

    click: function(worldPos) {
      if (!this._active) return;
      this._points.push(worldPos.clone());

      if (typeof THREE !== 'undefined' && typeof builderScene !== 'undefined' && builderScene) {
        var dot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: 0x00ff88 }));
        dot.position.copy(worldPos); builderScene.add(dot); this._markers.push(dot);
      }

      if (this._points.length >= 2) {
        var a = this._points[this._points.length-2], b = this._points[this._points.length-1];
        var dist = a.distanceTo(b);
        if (typeof THREE !== 'undefined' && typeof builderScene !== 'undefined' && builderScene) {
          var pts = [a, b]; var geo = new THREE.BufferGeometry().setFromPoints(pts);
          var line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x00ff88 }));
          builderScene.add(line); this._lines.push(line);
        }
        if (window.TaskBar) window.TaskBar.done('📏 ' + dist.toFixed(2) + 'm');
        this._points = []; // Reset for next measurement
      }
    },

    clearMarkers: function() {
      var self = this;
      if (typeof builderScene !== 'undefined' && builderScene) {
        this._markers.forEach(function(m) { builderScene.remove(m); });
        this._lines.forEach(function(l) { builderScene.remove(l); });
      }
      this._markers = []; this._lines = [];
    },

    getLastDistance: function() {
      if (this._points.length < 2) return null;
      return this._points[0].distanceTo(this._points[1]);
    }
  };

  window._objJumpTo = function(x,y,z){ if(typeof builderCamera!=='undefined') builderCamera.position.set(x,y+2,z+3); };

  // Wire measurement to scene clicks
  setInterval(function() {
    if (typeof builderScene === 'undefined' || !builderScene || typeof THREE === 'undefined') return;
    if (!builderScene._measureHooked && document.querySelector('script[src*="k1-k5"]')) {
      // Hook into raycaster if available; otherwise add click listener
      document.addEventListener('click', function(e) {
        if (!Measure._active || !window.Raycaster || !builderCamera) return;
        // Let existing raytrace-interact handle it. Measure works through explicit start/stop.
      });
      builderScene._measureHooked = true;
    }
  }, 2000);

  // ═══════════════════════════════════════════ K4: BOT PATH EDITOR ══════════════════════════════════════
  function showPathEditor(botId) {
    botId = botId || 'percy';
    var colors = { percy:'#55bb77', drxr:'#c07030', alethia:'#d4af37', watcher:'#7170ff' };
    if (!window.Panel) return;
    window.Panel.create('patheditor', { icon:'🐾', title:'PATH EDITOR', accent:colors[botId]||'#7170ff', width:380, height:420,
      radial: [
        { icon:'🐝',label:'Percy',color:'#55bb77',fn:function(){showPathEditor('percy');}},
        { icon:'⚙️',label:'Dr XR',color:'#c07030',fn:function(){showPathEditor('drxr');}},
        { icon:'🔥',label:'Alethia',color:'#d4af37',fn:function(){showPathEditor('alethia');}},
        { icon:'👁️',label:'Watcher',color:'#7170ff',fn:function(){showPathEditor('watcher');}},
        { icon:'👁️',label:'Show/Hide',color:'#888',fn:function(){if(window.PatrolRoutes){var l=window.PatrolRoutes._lines[botId];if(l)l.visible=!l.visible;}}},
      ]
    });

    var route = window.PatrolRoutes ? window.PatrolRoutes.getRoute(botId) : null;
    var html = '<div style="color:#888;font-size:9px;margin-bottom:8px;">' + (route ? route.length + ' waypoints' : 'No route defined') + '</div>';

    if (route) {
      html += route.map(function(wp, i) {
        return '<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.01);display:flex;align-items:center;gap:4px;font-size:8px;">' +
          '<span style="color:'+(colors[botId]||'#888')+';">'+(i+1)+'.</span>' +
          '<span style="color:#ccc;">('+wp[0].toFixed(1)+', '+wp[2].toFixed(1)+')</span>' +
          '<span style="color:#555;">y:'+wp[1].toFixed(2)+'</span></div>';
      }).join('');
    }

    html += '<div style="margin-top:8px;display:flex;gap:4px;">' +
      '<button class="scape-btn" onclick="if(typeof builderCamera!==\"undefined\"&&window.PatrolRoutes){var r=window.PatrolRoutes.getRoute(\"'+botId+'\")||[];r.push([builderCamera.position.x,builderCamera.position.y-1,builderCamera.position.z]);window.PatrolRoutes.define(\"'+botId+'\",r);showPathEditor(\"'+botId+'\");}">📍 Add Waypoint</button>' +
      '<button class="scape-btn red" onclick="if(window.PatrolRoutes){window.PatrolRoutes.define(\"'+botId+'\",[]);showPathEditor(\"'+botId+'\");}">🗑️ Clear</button></div>';

    window.Panel.setContent('patheditor', html);
    window.Panel.toggle('patheditor');
  }

  // ═══════════════════════════════════════════ K5: PERFORMANCE MODE ═════════════════════════════════════
  var PerfMode = {
    _active: false, _lowFpsCount: 0, _originalPixelRatio: 1,

    init: function() {
      this._originalPixelRatio = window.devicePixelRatio || 1;
      setInterval(this._check.bind(this), 3000);
    },

    _check: function() {
      var fps = window.HEVEN && window.HEVEN._lastMetrics() ? window.HEVEN._lastMetrics().fps : 60;
      if (fps < 30) this._lowFpsCount++;
      else this._lowFpsCount = Math.max(0, this._lowFpsCount - 1);

      if (this._lowFpsCount >= 3 && !this._active) {
        this._activate();
      } else if (this._lowFpsCount === 0 && this._active) {
        this._deactivate();
      }
    },

    _activate: function() {
      this._active = true;
      // Reduce pixel ratio
      if (typeof builderRenderer !== 'undefined' && builderRenderer && builderRenderer.setPixelRatio) {
        builderRenderer.setPixelRatio(Math.max(0.5, this._originalPixelRatio * 0.5));
      }
      // Disable shadows
      if (typeof builderRenderer !== 'undefined' && builderRenderer && builderRenderer.shadowMap) {
        builderRenderer.shadowMap.enabled = false;
      }
      // Hide particles
      if (window.Particles && window.Particles._system) window.Particles._system.visible = false;
      if (window.TaskBar) window.TaskBar.doing('⚡ Performance mode: LOW');
    },

    _deactivate: function() {
      this._active = false;
      if (typeof builderRenderer !== 'undefined' && builderRenderer && builderRenderer.setPixelRatio) {
        builderRenderer.setPixelRatio(this._originalPixelRatio);
      }
      if (typeof builderRenderer !== 'undefined' && builderRenderer && builderRenderer.shadowMap) {
        builderRenderer.shadowMap.enabled = true;
      }
      if (window.Particles && window.Particles._system) window.Particles._system.visible = true;
      if (window.TaskBar) window.TaskBar.done('⚡ Performance mode: FULL');
    },

    isActive: function() { return this._active; },
    getStatus: function() { return this._active ? 'LOW (FPS < 30)' : 'FULL'; }
  };

  // ═══════════════════════════════════════════ KEYBOARD + INIT ══════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.ctrlKey && e.key === 'b') { e.preventDefault(); Bookmarks.save('Quick ' + new Date().toLocaleTimeString()); }
    if (e.ctrlKey && e.key === 'f' && e.shiftKey) { e.preventDefault(); showObjectSearch(); }
    if (e.ctrlKey && e.shiftKey && e.key === 'M') { e.preventDefault(); Measure.start(); }
  });

  Bookmarks.init();
  PerfMode.init();

  window.Bookmarks = Bookmarks;
  window._showBookmarks = showBookmarks;
  window._showObjectSearch = showObjectSearch;
  window.Measure = Measure;
  window._showPathEditor = showPathEditor;
  window.PerfMode = PerfMode;
  console.log('[K1-K5] Bookmarks + Search + Measure + Path Editor + Perf Mode loaded');
  console.log('  Ctrl+B: bookmark · Ctrl+Shift+F: search · Ctrl+Shift+M: measure');
})();
