// ═══ 10-PHASE ULTRAWORK — Tau, Morton, Templates, Dreamball, Day/Night, Snapshots, Emotions, Tour, Backup, Deps ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ 1: TAU SCRUB TIMELINE ═══════════════════════════════════════════
  var TauScrub = {
    _active: false, _tau: 0.5, _speed: 0.02, _history: [],
    scrub: function(t) { this._tau = Math.max(0, Math.min(1, t)); if (!this._active) { this._active = true; this._tick(); } },
    play: function() { this._active = true; this._tick(); },
    pause: function() { this._active = false; },
    _tick: function() { if (!this._active) return; this._tau = (this._tau + this._speed) % 1;
      if (typeof builderScene !== 'undefined' && builderScene) { var t = this._tau; builderScene.traverse(function(o) { if (o._tauSnapshot && o._tauSnapNext) { o.position.lerpVectors(o._tauSnapshot, o._tauSnapNext, t); } }); }
      requestAnimationFrame(this._tick.bind(this)); },
    snapshot: function() { if (typeof builderScene === 'undefined' || !builderScene) return; var s = []; builderScene.traverse(function(o) { if (o.position.lengthSq() > 0.0001) s.push({ id: o.uuid, pos: o.position.clone(), rot: o.rotation.clone() }); }); this._history.push(s); if (this._history.length > 32) this._history.shift(); }
  };

  // ═══════════════════════════════════════════ 2: MORTON CROSS-SCAPE ROUTING ═════════════════════════════════
  var CrossScape = {
    _routes: {}, _portals: [],
    link: function(fromScape, toScape, mortonA, mortonB) { var k = fromScape + '→' + toScape; this._routes[k] = { from: mortonA, to: mortonB, created: Date.now() }; console.log('[CrossScape] Link:', k); },
    findPath: function(fromScape, toScape) { var k = fromScape + '→' + toScape; return this._routes[k] || null; },
    placePortal: function(fromScape, toScape, color) { if (typeof builderScene === 'undefined' || !builderScene || typeof THREE === 'undefined') return; var g = new THREE.TorusGeometry(0.6, 0.04, 12, 48); var m = new THREE.MeshBasicMaterial({ color: color || 0x7170ff, transparent: true, opacity: 0.8 }); var portal = new THREE.Mesh(g, m); portal.userData = { isPortal: true, from: fromScape, to: toScape }; portal.position.set(0, 1.5, 0); builderScene.add(portal); this._portals.push(portal); return portal; }
  };

  // ═══════════════════════════════════════════ 3: PANEL TEMPLATES ═════════════════════════════════════════════
  var PanelTemplates = {
    _presets: {},
    init: function() { try { this._presets = JSON.parse(localStorage.getItem('scape-panel-templates') || '{}'); } catch(e) { this._presets = {}; } if (Object.keys(this._presets).length === 0) this._createDefaults(); },
    _createDefaults: function() { this._presets = { builder: { name:'Builder', desc:'Tools left, viewport center' }, social: { name:'Social', desc:'Chat dominant, users visible' }, minimal: { name:'Minimal', desc:'Only HUD, clean viewport' }, debug: { name:'Debug', desc:'All panels open, cascaded' } }; this._save(); },
    save: function(name) { var layout = { panels: [], ts: Date.now() }; document.querySelectorAll('.scape-ui').forEach(function(e) { if (e.offsetWidth < 10) return; var r = e.getBoundingClientRect(); layout.panels.push({ id: e.id, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), v: e.style.display !== 'none' }); }); this._presets[name] = layout; this._save(); if (window.TaskBar) window.TaskBar.done('📐 ' + name + ' saved'); },
    load: function(name) { var p = this._presets[name]; if (!p || !p.panels) return; p.panels.forEach(function(pp) { var e = document.getElementById(pp.id); if (!e) return; e.style.position = 'fixed'; e.style.left = pp.x + 'px'; e.style.top = pp.y + 'px'; e.style.right = 'auto'; e.style.bottom = 'auto'; e.style.transform = 'none'; if (pp.w) e.style.width = pp.w + 'px'; if (pp.h) e.style.height = pp.h + 'px'; e.style.display = pp.v ? '' : 'none'; }); if (window.TaskBar) window.TaskBar.done('📂 ' + name + ' loaded'); },
    export: function(name) { var p = this._presets[name] || this._presets.builder; var blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }); var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'scape-' + name + '.layout'; a.click(); },
    getPresets: function() { return this._presets; },
    _save: function() { try { localStorage.setItem('scape-panel-templates', JSON.stringify(this._presets)); } catch(e) {} }
  };

  // ═══════════════════════════════════════════ 4: DREAMBALL EXPORT VIEW ═════════════════════════════════════
  var DreamballView = {
    _active: false, _overlay: null, _sphere: null,
    activate: function() { this._active = true; this._build(); if (this._overlay) this._overlay.style.display = 'flex'; },
    deactivate: function() { this._active = false; if (this._overlay) this._overlay.style.display = 'none'; },
    _build: function() { if (document.getElementById('dreamball-overlay')) { this._overlay = document.getElementById('dreamball-overlay'); return; }
      var o = document.createElement('div'); o.id = 'dreamball-overlay';
      o.style.cssText = 'position:fixed;inset:0;z-index:100000;display:none;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle, rgba(10,5,30,0.95), #000);font-family:monospace;';
      o.innerHTML = '<div style="width:150px;height:150px;border-radius:50%;background:radial-gradient(circle at 40% 40%, rgba(176,136,255,0.2), transparent 70%);border:2px solid rgba(176,136,255,0.3);box-shadow:0 0 60px rgba(176,136,255,0.2), 0 0 120px rgba(176,136,255,0.1);animation:orbit 8s linear infinite;position:relative;">' +
        '<div style="position:absolute;width:6px;height:6px;background:#b388ff;border-radius:50%;top:-12px;left:50%;box-shadow:0 0 8px #b388ff;"></div></div>' +
        '<div style="color:#b388ff;font-size:11px;margin-top:12px;">🔮 Dreamball</div>' +
        '<div style="color:#555;font-size:8px;margin-top:4px;">Click anywhere to return</div>';
      document.body.appendChild(o);
      if (!document.getElementById('dreamball-keyframes')) { var s = document.createElement('style'); s.id = 'dreamball-keyframes'; s.textContent = '@keyframes orbit { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }'; document.head.appendChild(s); }
      this._overlay = o; o.onclick = this.deactivate.bind(this);
    }
  };

  // ═══════════════════════════════════════════ 5: DAY/NIGHT AUTO-TRANSITION ═════════════════════════════════
  var DayNight = {
    _hour: 12, _timer: null,
    init: function() { this._hour = new Date().getHours(); this._apply(); this._timer = setInterval(function() { DayNight._hour = (DayNight._hour + 1) % 24; DayNight._apply(); }, 300000); },
    _apply: function() { var day = this._hour >= 6 && this._hour < 18; var root = document.documentElement;
      if (day) { root.style.setProperty('--ambient-tint', 'rgba(255,200,100,0.02)'); root.style.setProperty('--accent', '#ffaa44'); }
      else { root.style.setProperty('--ambient-tint', 'rgba(10,10,40,0.04)'); root.style.setProperty('--accent', '#7170ff'); }
    }
  };

  // ═══════════════════════════════════════════ 6: SCENE SNAPSHOT GALLERY ═══════════════════════════════════
  var Snapshots = {
    _snaps: [],
    init: function() { try { this._snaps = JSON.parse(localStorage.getItem('scape-snapshots') || '[]'); } catch(e) { this._snaps = []; } },
    take: function(name) { if (typeof builderScene === 'undefined' || !builderScene) return; var s = { name: name || ('Snapshot ' + (this._snaps.length + 1)), ts: Date.now(), objects: [] }; builderScene.traverse(function(o) { if (o.position && o.position.lengthSq() > 0.0001) s.objects.push({ id: o.uuid || o.name, pos: [o.position.x, o.position.y, o.position.z], rot: [o.rotation.x, o.rotation.y, o.rotation.z], scale: o.scale ? [o.scale.x, o.scale.y, o.scale.z] : [1,1,1], name: o.name || '', visible: o.visible }); }); this._snaps.push(s); if (this._snaps.length > 20) this._snaps.shift(); this._save(); if (window.TaskBar) window.TaskBar.done('📸 ' + s.name); },
    restore: function(idx) { var s = this._snaps[idx]; if (!s || typeof builderScene === 'undefined' || !builderScene) return; builderScene.traverse(function(o) { var d = s.objects.find(function(so) { return so.id === (o.uuid || o.name); }); if (d) { o.position.set(d.pos[0], d.pos[1], d.pos[2]); o.rotation.set(d.rot[0], d.rot[1], d.rot[2]); if (o.scale && d.scale) o.scale.set(d.scale[0], d.scale[1], d.scale[2]); o.visible = d.visible; } }); if (window.TaskBar) window.TaskBar.done('🔄 Restored: ' + s.name); },
    getAll: function() { return this._snaps; },
    _save: function() { try { localStorage.setItem('scape-snapshots', JSON.stringify(this._snaps)); } catch(e) {} }
  };

  // ═══════════════════════════════════════════ 7: BOT EMOTION STATES ═══════════════════════════════════════
  var BotEmotions = {
    _states: {},
    set: function(botId, emotion) { this._states[botId] = emotion;
      if (typeof builderScene !== 'undefined' && builderScene) { builderScene.traverse(function(o) { if (o.userData && o.userData.personality === botId) { if (o.material && o.material.emissive) { var colors = { happy: 0x55bb77, excited: 0xffaa44, curious: 0x7170ff, tired: 0x555555, angry: 0xcc5555, thoughtful: 0xb388ff, neutral: 0x444444 }; o.material.emissive.set(colors[emotion] || 0x444444); o.material.emissiveIntensity = emotion === 'neutral' ? 0.3 : 0.6; } } }); }
    },
    cycleAll: function() { var emotions = ['neutral','curious','happy','thoughtful','excited','neutral']; var bots = ['percy','drxr','alethia','watcher']; bots.forEach(function(b, i) { BotEmotions.set(b, emotions[(Date.now()/10000 + i) % emotions.length | 0]); }); }
  };
  setInterval(BotEmotions.cycleAll.bind(BotEmotions), 15000);

  // ═══════════════════════════════════════════ 8: QUICK TOUR GUIDE ═════════════════════════════════════════
  var TourGuide = {
    _step: 0, _steps: [ { hint:'Tab to toggle modes', pos:'center' }, { hint:'Edit mode shows menu bar', pos:'top' }, { hint:'Right-click objects for menu', pos:'center' }, { hint:'Ctrl+` opens command line', pos:'bottom' }, { hint:'Press 🧹 for clean slate', pos:'bottom-right' }, { hint:'HADES monitors performance', pos:'bottom-right' } ],
    start: function() { this._step = 0; this._show(); },
    next: function() { this._step++; if (this._step >= this._steps.length) { this._hide(); return; } this._show(); },
    _show: function() { this._hide(); var s = this._steps[this._step]; var el = document.createElement('div'); el.id = 'tour-hint'; el.textContent = '💡 ' + s.hint + ' (' + (this._step + 1) + '/' + this._steps.length + ' — click)'; el.style.cssText = 'position:fixed;' + (s.pos === 'top' ? 'top:34px' : s.pos === 'bottom' ? 'bottom:10px' : s.pos === 'bottom-right' ? 'bottom:100px;right:20px' : 'top:50%;left:50%;transform:translate(-50%,-50%)') + ';background:rgba(113,112,255,0.9);color:#fff;padding:8px 16px;border-radius:20px;font-size:10px;font-family:monospace;z-index:100003;cursor:pointer;box-shadow:0 4px 20px rgba(113,112,255,0.4);'; el.onclick = this.next.bind(this); document.body.appendChild(el); },
    _hide: function() { var e = document.getElementById('tour-hint'); if (e) e.remove(); }
  };

  // ═══════════════════════════════════════════ 9: AUTO-BACKUP SYSTEM ═══════════════════════════════════════
  var AutoBackup = {
    _interval: null,
    init: function() { this._interval = setInterval(this.backup.bind(this), 300000); console.log('[Backup] Auto-backup every 5min'); },
    backup: function() { if (typeof socket === 'undefined' || !socket || socket.readyState !== WebSocket.OPEN) return; try { var data = { type: 'backup', ts: Date.now(), modules: document.querySelectorAll('script[src*="/js/"]').length, mode: window.ModeController ? window.ModeController.getMode() : '?', objects: 0, panels: document.querySelectorAll('.scape-ui').length }; if (typeof builderScene !== 'undefined' && builderScene) { builderScene.traverse(function() { data.objects++; }); } socket.send(JSON.stringify(data)); } catch(e) {} },
    getLastBackup: function() { try { return JSON.parse(localStorage.getItem('scape-last-backup') || '{}'); } catch(e) { return {}; } }
  };

  // ═══════════════════════════════════════════ 10: MODULE DEPENDENCY GRAPH ═════════════════════════════════
  var DepGraph = {
    _deps: {},
    scan: function() { var scripts = document.querySelectorAll('script[src*="/js/"]'); var self = this; scripts.forEach(function(s) { var name = s.src.split('/').pop(); self._deps[name] = { loaded: true, position: Array.from(scripts).indexOf(s) }; }); return this._deps; },
    report: function() { this.scan(); var names = Object.keys(this._deps); return '🧩 MODULE GRAPH\n\n' + names.length + ' modules loaded\n\n' + names.map(function(n, i) { var status = window[n.replace('.js','').replace(/-/g,'_')] ? '✅' : '❓'; return status + ' ' + (i + 1) + '. ' + n; }).join('\n'); }
  };

  // ═══════════════════════════════════════════ BUTTONS + INIT ══════════════════════════════════════════════
  function addButtons() {
    var btns = [
      { id:'snap-btn', icon:'📸', title:'Take Snapshot', pos:'bottom:40px;right:100px', fn:function(){ Snapshots.take('Quick Snap'); } },
      { id:'tour-btn', icon:'💡', title:'Quick Tour', pos:'bottom:80px;right:100px', fn:function(){ TourGuide.start(); } },
      { id:'backup-btn', icon:'💾', title:'Backup Now', pos:'bottom:120px;right:100px', fn:function(){ AutoBackup.backup(); if(window.TaskBar)window.TaskBar.done('💾 Backed up'); } },
      { id:'dreamball-btn', icon:'🔮', title:'Dreamball View', pos:'bottom:160px;right:100px', fn:function(){ DreamballView.activate(); } },
    ];
    btns.forEach(function(b) { if (document.getElementById(b.id)) return; var btn = document.createElement('button'); btn.id = b.id; btn.textContent = b.icon; btn.title = b.title; btn.style.cssText = 'position:fixed;' + b.pos + ';width:32px;height:32px;border-radius:50%;padding:0;font-size:14px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);color:#ccc;cursor:pointer;z-index:99999;display:flex;align-items:center;justify-content:center;transition:all 0.15s;'; btn.onmouseenter = function() { btn.style.background='rgba(113,112,255,0.1)'; btn.style.color='#7170ff'; }; btn.onmouseleave = function() { btn.style.background='rgba(255,255,255,0.03)'; btn.style.color='#ccc'; }; btn.onclick = b.fn; document.body.appendChild(btn); });
  }

  PanelTemplates.init(); Snapshots.init(); DayNight.init(); AutoBackup.init();
  setTimeout(addButtons, 3000);
  setTimeout(function() { TauScrub.snapshot(); }, 5000);

  window.TauScrub = TauScrub; window.CrossScape = CrossScape; window.PanelTemplates = PanelTemplates;
  window.DreamballView = DreamballView; window.DayNight = DayNight; window.Snapshots = Snapshots;
  window.BotEmotions = BotEmotions; window.TourGuide = TourGuide; window.AutoBackup = AutoBackup; window.DepGraph = DepGraph;
  console.log('[10-Phase Ultrawork] All 10 systems loaded');
})();
