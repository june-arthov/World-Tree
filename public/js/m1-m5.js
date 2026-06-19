// ═══ M1-M5: EMOTIONS + PARTICLES V2 + TOOLTIPS + STATUS + SOUND VIZ ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ M1: BOT EMOTION VISUALIZER ══════════════════════════════════
  var EmoViz = {
    _emotions: { percy:'neutral', drxr:'neutral', alethia:'neutral', watcher:'neutral' },
    _config: {
      neutral: { color:0x888888, pulse:0.0, scale:1.0 },
      happy: { color:0x55ff77, pulse:0.3, scale:1.1 },
      curious: { color:0x55bbff, pulse:0.5, scale:1.05 },
      thinking: { color:0xd4af37, pulse:0.2, scale:1.0 },
      alert: { color:0xff5544, pulse:0.8, scale:1.15 },
      tired: { color:0x6666aa, pulse:0.1, scale:0.95 },
      excited: { color:0xff88ff, pulse:0.6, scale:1.2 },
    },

    set: function(botId, emotion) {
      this._emotions[botId] = emotion;
      this._apply(botId);
    },

    _apply: function(botId) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var emo = this._emotions[botId] || 'neutral';
      var cfg = this._config[emo] || this._config.neutral;

      builderScene.traverse(function(o) {
        if (o.name && o.name.includes(botId + '-sphere')) {
          if (o.material && o.material.emissive) {
            o.material.emissive.setHex(cfg.color);
            o.material.emissiveIntensity = 0.3 + cfg.pulse;
          }
          o.userData._emoScale = cfg.scale;
        }
      });
    },

    cycle: function() { var emos = Object.keys(this._config); var bot = ['percy','drxr','alethia','watcher'][Math.floor(Math.random()*4)]; this.set(bot, emos[Math.floor(Math.random()*emos.length)]); },

    start: function() { setInterval(this.cycle.bind(this), 15000); this.cycle(); }
  };

  // ═══════════════════════════════════════════ M2: AMBIENT PARTICLES V2 ═════════════════════════════════════
  var Particles = {
    _system: null, _type: 'none', _count: 300,

    set: function(type) {
      if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;
      if (this._system) { builderScene.remove(this._system); this._system = null; }
      if (type === 'none') { this._type = 'none'; return; }
      this._type = type;

      var count = this._count;
      var pos = new Float32Array(count * 3);
      var col = new Float32Array(count * 3);
      var sz = new Float32Array(count);

      for (var i = 0; i < count; i++) {
        pos[i*3] = (Math.random()-0.5)*30;
        pos[i*3+2] = (Math.random()-0.5)*30;
        var c = 0.6 + Math.random()*0.4;
        pos[i*3+1] = type==='rain' ? 12+Math.random()*5 : type==='snow' ? 10+Math.random()*5 : Math.random()*6;
        if (type==='sparkles') { col[i*3]=c; col[i*3+1]=0.8; col[i*3+2]=0.3; }
        else if (type==='dust') { col[i*3]=c; col[i*3+1]=c; col[i*3+2]=c; }
        else if (type==='snow') { col[i*3]=1; col[i*3+1]=1; col[i*3+2]=1; }
        else if (type==='rain') { col[i*3]=0.4; col[i*3+1]=0.5; col[i*3+2]=1; }
        sz[i] = type==='snow' ? 0.08+Math.random()*0.2 : type==='rain' ? 0.02 : 0.04+Math.random()*0.06;
      }

      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      var mat = new THREE.PointsMaterial({ size:0.06, vertexColors:true, transparent:true, opacity:0.7, blending:THREE.AdditiveBlending, depthWrite:false });
      this._system = new THREE.Points(geo, mat);
      this._system.name = 'Particles_' + type;
      builderScene.add(this._system);
      console.log('[Particles]', type, count);
    },

    update: function() {
      if (!this._system) return;
      var p = this._system.geometry.attributes.position.array;
      for (var i = 0; i < p.length; i += 3) {
        if (this._type === 'rain') { p[i+1] -= 0.15; if (p[i+1] < -1) p[i+1] = 12; }
        else if (this._type === 'snow') { p[i+1] -= 0.01; p[i] += Math.sin(Date.now()*0.001+i)*0.005; if (p[i+1] < -1) p[i+1] = 12; }
        else if (this._type === 'dust') { p[i+1] += Math.sin(Date.now()*0.002+i)*0.003; }
        else if (this._type === 'sparkles') { p[i+1] += (Math.random()-0.5)*0.03; if (p[i+1] > 8 || p[i+1] < -1) { p[i+1]=Math.random()*6; p[i]=(Math.random()-0.5)*20; p[i+2]=(Math.random()-0.5)*20; }}
      }
      this._system.geometry.attributes.position.needsUpdate = true;
    },

    cycle: function() { var t = ['none','sparkles','dust','snow','rain']; var i = t.indexOf(this._type); this.set(t[(i+1)%t.length]); },
    toggle: function(t) { if (this._type === t) this.set('none'); else this.set(t); }
  };
  setInterval(function() { Particles.update(); }, 33);

  // ═══════════════════════════════════════════ M3: TOOLTIPS ═════════════════════════════════════════════════
  var _tooltip = null;
  var TOOLTIP_MAP = {
    'mode': 'User/Lucid/Edit modes', 'chat': 'Bot & player chat', 'inspector': 'Scene tree + slop scanner',
    'wish': 'Wishing Tree — feature planting', 'cam': 'Camera FOV + effects', 'bookmark': 'Save and jump views',
    'terminal': 'Bash agent in scape', 'build': 'AI: describe → build 3D', 'template': 'Forest/City/Void presets',
    'dreamball': 'Orbiting sphere export', 'share': 'One-click link', 'backup': 'Save to server',
    'percy': 'QA bot 🐝', 'drxr': 'Diagnostic bot ⚙️', 'alethia': 'Wisdom bot 🔥', 'merlin': 'Sovereign AI 👑',
    'morton': 'Spatial index O(1)', 'tau': 'Time scrub [0,1)', 'portal': 'Cross-scape links',
    'organize': 'Anti-overlap panels', 'focus': 'Dim everything else', 'spring': 'Panel physics'
  };

  function initTooltips() {
    if (_tooltip) return;
    _tooltip = document.createElement('div');
    _tooltip.id = 'quick-tooltip';
    _tooltip.style.cssText = 'position:fixed;z-index:100000;padding:4px 10px;background:rgba(0,0,0,0.9);color:#ccc;font-size:10px;font-family:monospace;border-radius:6px;pointer-events:none;opacity:0;transition:opacity 0.2s;white-space:nowrap;border:1px solid rgba(255,255,255,0.1);';
    document.body.appendChild(_tooltip);

    document.addEventListener('mouseover', function(e) {
      var el = e.target.closest('[title], button, .scape-btn, .scape-tab');
      if (!el) { _tooltip.style.opacity = '0'; return; }
      var text = el.getAttribute('title') || el.textContent.trim();
      if (!text || text.length > 40) return;
      var rect = el.getBoundingClientRect();
      _tooltip.textContent = text;
      _tooltip.style.left = rect.left + 'px';
      _tooltip.style.top = (rect.bottom + 4) + 'px';
      _tooltip.style.opacity = '1';
    });

    document.addEventListener('mouseout', function() { _tooltip.style.opacity = '0'; });
  }

  // ═══════════════════════════════════════════ M4: ROOM STATUS DASHBOARD ════════════════════════════════════
  function createStatusDash() {
    if (document.getElementById('status-dash')) return;
    var dash = document.createElement('div');
    dash.id = 'status-dash';
    dash.style.cssText = 'position:fixed;top:8px;right:180px;z-index:99994;display:flex;gap:8px;align-items:center;';
    document.body.appendChild(dash);

    function update() {
      var players = 0, rooms = 0, modules = 0, bots = 0, fps = 60;
      try { players = (typeof ws !== 'undefined' && ws._stats) ? ws._stats.players || 0 : 0; } catch(e) {}
      try { modules = document.querySelectorAll('script[src*="js/"]').length; } catch(e) {}
      try { fps = window.HEVEN && window.HEVEN._lastMetrics() ? window.HEVEN._lastMetrics().fps || 60 : 60; } catch(e) {}
      try { bots = (typeof BotSwarm !== 'undefined' && BotSwarm._bots) ? Object.keys(BotSwarm._bots).length : 0; } catch(e) {}

      var items = [
        { val:'👥 '+players, col:players>0?'#55bb77':'#555' },
        { val:'⚡ '+fps+'fps', col:fps>50?'#55bb77':'#ffaa44' },
        { val:'📦 '+modules, col:'#888' },
        { val:'🤖 '+bots, col:bots>0?'#7170ff':'#555' },
      ];
      dash.innerHTML = items.map(function(i) { return '<span style=color:'+i.col+';font-size:8px;font-family:monospace;>'+i.val+'</span>'; }).join('');
    }
    update();
    setInterval(update, 5000);
  }

  // ═══════════════════════════════════════════ M5: SOUND VISUALIZER ═════════════════════════════════════════
  var SoundViz = {
    _bars: [], _container: null,
    
    init: function() {
      if (this._container) return;
      this._container = document.createElement('div');
      this._container.id = 'sound-viz';
      this._container.style.cssText = 'position:fixed;bottom:40px;left:50%;transform:translateX(-50%);z-index:99993;display:flex;gap:2px;align-items:flex-end;height:30px;opacity:0;transition:opacity 0.5s;';
      document.body.appendChild(this._container);

      for (var i = 0; i < 16; i++) {
        var bar = document.createElement('div');
        bar.style.cssText = 'width:3px;background:#7170ff;border-radius:1px;transition:height 0.1s;height:3px;';
        this._container.appendChild(bar);
        this._bars.push(bar);
      }

      this._animate();
    },

    _animate: function() {
      var self = this;
      function loop() {
        var visible = window.Soundscapes && window.Soundscapes._active;
        if (self._container) self._container.style.opacity = visible ? '0.8' : '0';
        if (visible) {
          self._bars.forEach(function(bar) {
            var h = 3 + Math.random() * 27;
            bar.style.height = h + 'px';
          });
        }
        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    }
  };

  // ═══════════════════════════════════════════ INIT ══════════════════════════════════════════════════════════
  EmoViz.start();
  initTooltips();
  createStatusDash();
  SoundViz.init();

  window.EmoViz = EmoViz;
  window.Particles = Particles;
  window.SoundViz = SoundViz;

  // Keyboard: P to cycle particles
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.key === 'p' && !e.ctrlKey) { Particles.cycle(); }
  });

  console.log('[M1-M5] Emotions + Particles v2 + Tooltips + Status + SoundViz loaded');
  console.log('  Press P to cycle particles');
})();
