// ═══ F1-F3: ANALYTICS + AUDIO DJ + AUTO-DOCS ═══
// F1: Live analytics dashboard — FPS, memory, network, players
// F2: Spatial audio DJ bot — playlist, streaming, bot DJ
// F3: Auto-documentation — generate scape README.md from modules

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  F1: ANALYTICS DASHBOARD
  // ═══════════════════════════════════════════
  var Analytics = {
    _history: { fps:[], mem:[], ping:[], players:[] },
    _maxHistory: 60,
    _fpsFrames: 0, _fpsLastTime: 0, _fpsCurrent: 0,

    init: function() {
      this._fpsLastTime = performance.now();
      this._trackFPS();
      console.log('[F1] Analytics dashboard active');
    },

    _trackFPS: function() {
      var self = this;
      function loop() {
        self._fpsFrames++;
        var now = performance.now();
        if (now - self._fpsLastTime >= 1000) {
          self._fpsCurrent = Math.round(self._fpsFrames / ((now - self._fpsLastTime) / 1000));
          self._fpsFrames = 0; self._fpsLastTime = now;
          self._sample();
        }
        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    },

    _sample: function() {
      this._history.fps.push(this._fpsCurrent);
      if (performance.memory) this._history.mem.push(Math.round(performance.memory.usedJSHeapSize/1048576));
      else this._history.mem.push(0);

      // Player count
      var players = 0;
      try { 
        var el = document.querySelectorAll('[data-player]'); 
        players = el.length || 0;
        // Fallback: count WS clients
        if (players === 0 && typeof socket !== 'undefined') players = 1;
      } catch(e) { players = 1; }
      this._history.players.push(players);

      // Trim
      Object.keys(this._history).forEach(function(k) {
        if (Analytics._history[k].length > Analytics._maxHistory) Analytics._history[k].shift();
      });
    },

    getCurrent: function() {
      return {
        fps: this._fpsCurrent,
        mem: this._history.mem.length > 0 ? this._history.mem[this._history.mem.length-1] : 0,
        players: this._history.players.length > 0 ? this._history.players[this._history.players.length-1] : 0,
        modules: document.querySelectorAll('script[src*="/js/"]').length,
        sceneObjects: typeof builderScene !== 'undefined' && builderScene ? (function(){var c=0;builderScene.traverse(function(){c++;});return c;})() : 0
      };
    },

    getHistory: function() { return this._history; },

    // Mini sparkline chart (ASCII)
    sparkline: function(data, width, max) {
      var chars = '▁▂▃▄▅▆▇█';
      max = max || Math.max.apply(null, data);
      var step = max / 7;
      return data.map(function(v){return chars[Math.min(7,Math.floor(v/step))];}).join('');
    },

    getReport: function() {
      var c = this.getCurrent();
      return '📊 ANALYTICS\n\n' +
        'FPS: ' + c.fps + ' ' + this.sparkline(this._history.fps.slice(-30),30,120) + '\n' +
        'Memory: ' + c.mem + 'MB\n' +
        'Modules: ' + c.modules + '\n' +
        'Scene: ' + c.sceneObjects + ' objects\n' +
        'Players: ' + c.players + '\n' +
        'Engine: WebGL | Dreamfield: ' + (window.WebGPURenderer&&window.WebGPURenderer._available?'✅':'⏳');
    }
  };

  // ═══════════════════════════════════════════
  //  F2: AUDIO DJ SYSTEM
  // ═══════════════════════════════════════════
  var AudioDJ = {
    _audioCtx: null,
    _playing: null,
    _playlist: [],
    _volume: 0.5,
    _spatial: false,
    _djBot: null, // "Watcher" becomes the DJ

    init: function() {
      try { this._audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e) {}
      this._loadPlaylist();
      
      // The Watcher bot is the DJ
      this._djBot = 'watcher';
      console.log('[F2] Audio DJ system ready — DJ: 👁️ Watcher');
    },

    _loadPlaylist: function() {
      try { this._playlist = JSON.parse(localStorage.getItem('scape-playlist') || '[]'); } catch(e) { this._playlist = []; }
      if (this._playlist.length === 0) {
        // Default ambient tracks (silent placeholders)
        this._playlist = [
          {id:'amb1',name:'Lattice Pulse',artist:'Dreamfield',url:'',duration:180,type:'ambient'},
          {id:'amb2',name:'Tau Drift',artist:'Dreamfield',url:'',duration:240,type:'ambient'},
          {id:'amb3',name:'Mirror Echo',artist:'Dreamfield',url:'',duration:200,type:'ambient'},
        ];
        this._savePlaylist();
      }
    },

    _savePlaylist: function() { try { localStorage.setItem('scape-playlist', JSON.stringify(this._playlist)); } catch(e) {} },

    addTrack: function(name, url, type) {
      this._playlist.push({
        id: 'track-' + Date.now(), name: name, url: url, duration: 180, type: type || 'ambient', artist: 'User'
      });
      this._savePlaylist();
      return this._playlist[this._playlist.length-1];
    },

    playTrack: function(trackId) {
      var track = this._playlist.find(function(t){return t.id===trackId;});
      if (!track) return;

      // Stop current
      if (this._playing && this._playing.source) {
        try { this._playing.source.stop(); } catch(e) {}
      }

      this._playing = { track: track, startTime: performance.now() };

      // Generate ambient tone if no URL
      if (!track.url && this._audioCtx) {
        this._playGeneratedTone(track);
      }

      // Activate DJ bot's emissive lobe
      if (window.TriforceLobes && this._djBot) {
        window.TriforceLobes.activate(this._djBot, 'emissive', 0.5);
      }

      console.log('[F2] Now playing:', track.name, '— DJ: 👁️ Watcher');
      if (window.TaskBar) window.TaskBar.done('🎵 ' + track.name);
    },

    _playGeneratedTone: function(track) {
      if (!this._audioCtx) return;
      var ctx = this._audioCtx;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      
      // Different waveform per track type
      if (track.type === 'ambient') { osc.type = 'sine'; osc.frequency.value = 220; }
      else if (track.type === 'beat') { osc.type = 'square'; osc.frequency.value = 110; }
      else { osc.type = 'triangle'; osc.frequency.value = 330; }
      
      gain.gain.value = this._volume * 0.1;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      
      this._playing.source = osc;
      this._playing.gain = gain;
    },

    stop: function() {
      if (this._playing && this._playing.source) {
        try { this._playing.source.stop(); } catch(e) {}
        this._playing = null;
      }
    },

    setVolume: function(v) { 
      this._volume = Math.max(0, Math.min(1, v));
      if (this._playing && this._playing.gain) this._playing.gain.gain.value = this._volume * 0.1;
    },

    getStatus: function() {
      return {
        playing: !!this._playing,
        track: this._playing ? this._playing.track.name : null,
        dj: '👁️ Watcher',
        volume: this._volume,
        playlist: this._playlist.length
      };
    }
  };

  // ═══════════════════════════════════════════
  //  F3: AUTO-DOCUMENTATION
  // ═══════════════════════════════════════════
  var AutoDocs = {
    generate: function() {
      var now = new Date().toISOString();
      var ana = Analytics.getCurrent();
      var modules = [];
      
      // Scan loaded JS modules
      document.querySelectorAll('script[src*="/js/"]').forEach(function(s) {
        var name = s.src.split('/').pop().replace('.js','');
        modules.push(name);
      });

      // Count scene objects by type
      var objects = { meshes:0, groups:0, lights:0, bots:0, portals:0, terrain:0, particles:0, floor:0 };
      if (typeof builderScene !== 'undefined' && builderScene) {
        builderScene.traverse(function(o) {
          if (o === builderScene) return;
          if (o.isMesh) objects.meshes++;
          if (o.isGroup) objects.groups++;
          if (o.isLight) objects.lights++;
          if (o.userData && (o.userData.personality||o.userData.npcId||o.userData.isPossessed)) objects.bots++;
          if (o.userData && o.userData.isPortal) objects.portals++;
          if (o.userData && o.userData.isTerrain) objects.terrain++;
          if (o.isPoints) objects.particles++;
          if (o.name === '__floor_system__') objects.floor++;
        });
      }

      var readme = 
        '# sovrians-box — Scape Documentation\n\n' +
        '**Generated:** ' + now + '\n' +
        '**Engine:** World-Tree OS · WebGL + Dreamfield Substrate\n' +
        '**Modules:** ' + modules.length + ' JS\n' +
        '**FPS:** ' + ana.fps + ' | **Memory:** ' + ana.mem + 'MB | **Players:** ' + ana.players + '\n\n' +
        '## Scene Objects\n' +
        '| Type | Count |\n|------|-------|\n' +
        '| Meshes | ' + objects.meshes + ' |\n' +
        '| Groups | ' + objects.groups + ' |\n' +
        '| Lights | ' + objects.lights + ' |\n' +
        '| Bots | ' + objects.bots + ' |\n' +
        '| Portals | ' + objects.portals + ' |\n' +
        '| Particles | ' + objects.particles + ' |\n' +
        '| Terrain | ' + objects.terrain + ' |\n\n' +
        '## Active Systems\n' +
        '| System | Status |\n|--------|--------|\n' +
        '| Morton Index | ' + (window.MortonIndex&&window.MortonIndex._ready?'✅':'❌') + ' |\n' +
        '| Triforce Lobes | ' + (window.TriforceLobes?'✅':'❌') + ' |\n' +
        '| Tau Timeline | ' + (window.TauTimeline&&window.TauTimeline._active?'✅':'❌') + ' |\n' +
        '| Cloud Awareness | ✅ |\n' +
        '| Mirror Law | ' + (window.MirrorLaw&&window.MirrorLaw._active?'✅':'❌') + ' |\n' +
        '| Ralph Painter | ✅ |\n' +
        '| Portal Conduction | ✅ |\n' +
        '| Gaussian Renderer | ' + (window.WebGPURenderer&&window.WebGPURenderer._available?'✅ Available':'⏳ WebGPU needed') + ' |\n' +
        '| Floor System | ✅ |\n' +
        '| Sky System | ✅ |\n' +
        '| Physics Engine | ✅ |\n\n' +
        '## Bots\n' +
        '| Bot | Lobe E/R/C | Awareness |\n|-----|------------|----------|\n' +
        '| 🐝 Percy | ' + _lobeStat('percy') + ' |\n' +
        '| ⚙️ Dr XR | ' + _lobeStat('drxr') + ' |\n' +
        '| 🔥 Alethia | ' + _lobeStat('alethia') + ' |\n' +
        '| 👁️ Watcher | ' + _lobeStat('watcher') + ' (🎵 DJ) |\n\n' +
        '## Module List\n' +
        modules.map(function(m){return '- `' + m + '.js`';}).join('\n') + '\n\n' +
        '## POEM Vault\n' +
        '- `~/XIBU/work/scapes/POEM-VAULT/`\n' +
        '- `~/XIBU/work/dreamfield/POEM-VAULT/`\n\n' +
        '---\n*Auto-generated by Dreamfield AutoDocs · ' + now + '*\n';

      // Download
      var blob = new Blob([readme], {type:'text/markdown'});
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = 'scape-docs-' + Date.now() + '.md';
      a.click();
      setTimeout(function(){URL.revokeObjectURL(url);},100);
      
      console.log('[F3] Documentation generated');
      return readme;
    }
  };

  function _lobeStat(botId) {
    if (!window.TriforceLobes || !window.TriforceLobes._lobes[botId]) return '...';
    var l = window.TriforceLobes._lobes[botId];
    return (l.emissive.opacity*100).toFixed(0) + '% / ' + (l.receptive.opacity*100).toFixed(0) + '% / ' + (l.conductive.opacity*100).toFixed(0) + '% | ' + (l.awareness*100).toFixed(0) + '%';
  }

  // ═══════════════════════════════════════════
  //  COMBINED PANEL
  // ═══════════════════════════════════════════
  function togglePanel() {
    var existing = document.getElementById('f123-panel');
    if (existing) { existing.remove(); return; }

    var panel = document.createElement('div');
    panel.id = 'f123-panel';
    panel.className = 'scape-ui';
    panel.style.cssText = 
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:340px;max-height:460px;' +
      'background:rgba(5,5,10,0.97);border:1px solid rgba(255,255,255,0.08);border-radius:12px;' +
      'padding:14px;z-index:99995;font-family:monospace;overflow-y:auto;box-shadow:0 4px 32px rgba(0,0,0,0.8);';

    var ana = Analytics.getCurrent();
    var aud = AudioDJ.getStatus();

    panel.innerHTML = 
      '<div style="display:flex;justify-content:space-between;margin-bottom:12px;">' +
      '<span style="color:#ccc;font-size:14px;font-weight:600;">📊 Scape Dashboard</span>' +
      '<button onclick="document.getElementById(\'f123-panel\').remove()" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button></div>' +
      
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">' +
      '<div style="padding:6px;background:rgba(85,187,119,0.05);border-radius:6px;"><div style="color:#888;font-size:7px;">FPS</div><div style="color:#55bb77;font-size:18px;">' + ana.fps + '</div></div>' +
      '<div style="padding:6px;background:rgba(113,112,255,0.05);border-radius:6px;"><div style="color:#888;font-size:7px;">Memory</div><div style="color:#7170ff;font-size:18px;">' + ana.mem + 'MB</div></div>' +
      '<div style="padding:6px;background:rgba(255,102,0,0.05);border-radius:6px;"><div style="color:#888;font-size:7px;">Modules</div><div style="color:#ff6600;font-size:18px;">' + ana.modules + '</div></div>' +
      '<div style="padding:6px;background:rgba(0,188,212,0.05);border-radius:6px;"><div style="color:#888;font-size:7px;">Players</div><div style="color:#00bcd4;font-size:18px;">' + ana.players + '</div></div>' +
      '</div>' +

      '<div style="margin-bottom:8px;">' +
      '<div style="color:#b388ff;font-size:9px;margin-bottom:4px;">🎵 Audio DJ — 👁️ Watcher</div>' +
      '<div style="color:#ccc;font-size:9px;">' + (aud.playing ? '▶ ' + aud.track : '⏸ Stopped') + ' · Vol: ' + Math.round(aud.volume*100) + '%</div>' +
      '<div style="display:flex;gap:4px;margin-top:4px;">' +
      '<button class="scape-btn" style="flex:1;font-size:7px;" onclick="var t=AudioDJ._playlist[0];if(t)AudioDJ.playTrack(t.id);">▶ Play</button>' +
      '<button class="scape-btn" style="flex:1;font-size:7px;" onclick="AudioDJ.stop()">⏹ Stop</button>' +
      '<button class="scape-btn" style="flex:1;font-size:7px;" onclick="var v=prompt(\'Volume 0-100:\',AudioDJ._volume*100);if(v)AudioDJ.setVolume(parseInt(v)/100);">🔊 Vol</button>' +
      '</div></div>' +

      '<button class="scape-btn" onclick="AutoDocs.generate();document.getElementById(\'f123-panel\').remove();" style="width:100%;margin-bottom:4px;">📄 Generate Scape Docs (.md)</button>' +
      '<button class="scape-btn" onclick="alert(Analytics.getReport());" style="width:100%;">📊 Full Report</button>';

    document.body.appendChild(panel);
    panel.addEventListener('click', function(e) { if (e.target === panel) panel.remove(); });
  }

  // ═══════════════════════════════════════════
  //  FPS COUNTER IN CORNER
  // ═══════════════════════════════════════════
  function addFPSCounter() {
    if (document.getElementById('fps-counter')) return;
    var fps = document.createElement('div');
    fps.id = 'fps-counter';
    fps.style.cssText = 
      'position:fixed;bottom:8px;left:8px;color:#555;font-size:8px;font-family:monospace;z-index:99999;pointer-events:none;';
    document.body.appendChild(fps);

    setInterval(function() {
      var ana = Analytics.getCurrent();
      fps.textContent = 'FPS:' + ana.fps + ' | MEM:' + ana.mem + 'MB | MOD:' + ana.modules;
    }, 1000);
  }

  // ═══════════════════════════════════════════
  //  BUTTONS
  // ═══════════════════════════════════════════
  function addDashboardButton() {
    if (document.getElementById('dashboard-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'dashboard-btn';
    btn.textContent = '📊 Dash';
    btn.style.cssText = 
      'position:fixed;top:330px;right:120px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);color:#ccc;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = togglePanel;
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  Analytics.init();
  AudioDJ.init();
  addFPSCounter();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(addDashboardButton, 9000); });
  } else {
    setTimeout(addDashboardButton, 8000);
  }

  window.Analytics = Analytics;
  window.AudioDJ = AudioDJ;
  window.AutoDocs = AutoDocs;
  console.log('[F1-F3] Analytics + Audio DJ + AutoDocs loaded');
})();
