// ═══ R1-R5: AMBIENT AUDIO + MEASURE + SNAP + COLOR PICKER + LIGHT PRESETS ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ R1: AMBIENT AUDIO PLAYER ════════════════════════════════════
  var Ambient = {
    _audio: null, _playing: false, _tracks: [
      { name:'Deep Space', freq:'432Hz drone', osc:function(){var a=new(window.AudioContext||window.webkitAudioContext)();var o=a.createOscillator();o.type='sine';o.frequency.value=432;var g=a.createGain();g.gain.value=0.05;o.connect(g);g.connect(a.destination);o.start();return{ctx:a,osc:o,gain:g};} },
      { name:'Cosmic Wind', freq:'pink noise', osc:function(){var a=new(window.AudioContext||window.webkitAudioContext)();var buf=a.createBuffer(1,a.sampleRate*2,a.sampleRate);var d=buf.getChannelData(0);for(var i=0;i<d.length;i++){var b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;var w=Math.random()*2-1;b0=0.99886*b0+w*0.0555179;b1=0.99332*b1+w*0.0750759;b2=0.96900*b2+w*0.1538520;b3=0.86650*b3+w*0.3104856;b4=0.55000*b4+w*0.5329522;b5=-0.7616*b5-w*0.0168980;d[i]=(b0+b1+b2+b3+b4+b5+b6+w*0.5362)*0.11;}var s=a.createBufferSource();s.buffer=buf;s.loop=true;var g=a.createGain();g.gain.value=0.06;s.connect(g);g.connect(a.destination);s.start();return{ctx:a,osc:s,gain:g};} },
    ],
    _activeIdx: 0, _node: null,

    play: function(idx) {
      this.stop();
      if (idx !== undefined) this._activeIdx = idx;
      var t = this._tracks[this._activeIdx];
      if (!t || !t.osc) return;
      this._node = t.osc();
      this._playing = true;
      if (window.TaskBar) window.TaskBar.done('Ambient: ' + t.name);
    },

    stop: function() {
      if (this._node) { try{this._node.osc.stop();this._node.ctx.close();}catch(e){} this._node = null; }
      this._playing = false;
    },

    cycle: function() { this._activeIdx = (this._activeIdx + 1) % this._tracks.length; this.play(); },
    toggle: function() { this._playing ? this.stop() : this.play(); },

    panel: function() {
      if (!window.Panel || !window.Panel.create) return;
      window.Panel.create('ambient', { icon:'🎵', title:'AMBIENT AUDIO', accent:'#b388ff', width:300, height:260 });
      var h = '<div style=color:#b388ff;font-size:12px;font-weight:600;margin-bottom:8px;>🎵 AMBIENT AUDIO</div>';
      var self = this;
      this._tracks.forEach(function(t, i) {
        h += '<div style=padding:6px;margin:2px 0;background:rgba(255,255,255,0.02);border-radius:6px;cursor:pointer;font-size:9px;display:flex;justify-content:space-between;'+(self._activeIdx===i&&self._playing?'border:1px solid #b388ff;':'')+'" onclick="Ambient.play('+i+');Ambient.panel();"><span style=color:#ccc;>'+t.name+'</span><span style=color:#555;>'+t.freq+'</span></div>';
      });
      h += '<button class=scape-btn style=font-size:8px;margin-top:8px; onclick="Ambient.stop();Ambient.panel();">⏹ Stop</button>';
      window.Panel.setContent('ambient', h);
      window.Panel.toggle('ambient');
    }
  };

  // ═══════════════════════════════════════════ R2: QUICK MEASURE ════════════════════════════════════════════
  var Measure = {
    _points: [], _markers: [], _active: false,

    start: function() { this._active = true; this._points = []; this.clearMarkers(); if (window.TaskBar) window.TaskBar.doing('Click 2 points to measure'); },
    stop: function() { this._active = false; this.clearMarkers(); },

    addPoint: function(pos) {
      if (!this._active) return;
      this._points.push(pos.clone());
      if (typeof THREE !== 'undefined' && typeof builderScene !== 'undefined' && builderScene) {
        var dot = new THREE.Mesh(new THREE.SphereGeometry(0.05,6,6), new THREE.MeshBasicMaterial({color:0xff8800}));
        dot.position.copy(pos); builderScene.add(dot); this._markers.push(dot);
      }
      if (this._points.length >= 2) {
        var a = this._points[0], b = this._points[1];
        var dist = a.distanceTo(b);
        if (typeof THREE !== 'undefined' && typeof builderScene !== 'undefined' && builderScene) {
          var lineGeo = new THREE.BufferGeometry().setFromPoints([a,b]);
          var line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({color:0xff8800}));
          builderScene.add(line); this._markers.push(line);
        }
        if (window.TaskBar) window.TaskBar.done(dist.toFixed(2) + 'm');
        this._points = [];
      }
    },

    clearMarkers: function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var self = this;
      this._markers.forEach(function(m) { builderScene.remove(m); });
      this._markers = [];
    }
  };

  // Hook measure into scene click when active
  setInterval(function() {
    if (!Measure._active || typeof builderScene === 'undefined' || !builderScene || typeof builderCamera === 'undefined' || !builderCamera) return;
    // Measure works via Measure.addPoint() called from raytrace or direct click
  }, 1000);

  // ═══════════════════════════════════════════ R3: OBJECT SNAPPING ══════════════════════════════════════════
  var Snapper = {
    _enabled: false, _snapDist: 0.5,

    enable: function(dist) { this._enabled = true; this._snapDist = dist || 0.5; if (window.TaskBar) window.TaskBar.done('Snap: ' + this._snapDist + 'm'); },
    disable: function() { this._enabled = false; },

    snap: function(obj) {
      if (!this._enabled || typeof builderScene === 'undefined' || !builderScene || !obj) return;
      var self = this;
      var closest = null, closestDist = this._snapDist;

      builderScene.traverse(function(o) {
        if (o === obj || !o.isMesh) return;
        var dist = obj.position.distanceTo(o.position);
        if (dist < closestDist) { closest = o.position; closestDist = dist; }
      });

      if (closest) {
        obj.position.copy(closest);
        obj.position.y += 0.5; // Slight offset to prevent z-fighting
      }
    }
  };

  // Auto-snap when transform controls release
  setInterval(function() {
    if (typeof builderTransformControls === 'undefined' || !builderTransformControls.object || !Snapper._enabled) return;
    Snapper.snap(builderTransformControls.object);
  }, 500);

  // ═══════════════════════════════════════════ R4: COLOR PICKER ═════════════════════════════════════════════
  function showColorPicker() {
    if (!window.Panel || !window.Panel.create) return;
    window.Panel.create('colorpicker', { icon:'🎨', title:'COLOR PICKER', accent:'#ffaa44', width:340, height:380 });

    var h = '<div style=color:#ffaa44;font-size:12px;font-weight:600;margin-bottom:8px;>🎨 COLOR PICKER</div>';
    var colors = [
      ['#ff0000','#ff4400','#ff8800','#ffaa00','#ffcc00','#ffff00','#ccff00','#88ff00'],
      ['#ff0044','#ff0088','#ff00cc','#ff00ff','#cc00ff','#8800ff','#4400ff','#0000ff'],
      ['#ff4466','#ff6688','#ff88aa','#ffaacc','#cc88ff','#8866ff','#4466ff','#0066ff'],
      ['#ff8888','#ffaaaa','#ffcccc','#ffeeee','#ccccee','#aaaadd','#8888cc','#6666bb'],
      ['#00ff00','#44ff44','#88ff88','#aaffaa','#ccffcc','#44ffaa','#88ffcc','#aaffdd'],
      ['#00ffff','#44ffff','#88ffff','#aaffff','#0088ff','#00aaff','#00ccff','#00eeff'],
    ];
    colors.forEach(function(row) {
      h += '<div style=display:flex;gap:2px;margin-bottom:2px;>';
      row.forEach(function(c) {
        h += '<div style=width:36px;height:20px;background:'+c+';border-radius:3px;cursor:pointer;border:1px solid rgba(255,255,255,0.05); tooltip="'+c+'" onclick="var s=typeof window.activeScene!==\"undefined\"?window.activeScene:(typeof builderScene!==\"undefined\"?builderScene:null);if(s)s.traverse(function(o){if(o.isMesh&&o.material&&o.material.color)o.material.color.set(\"'+c+'\");});if(window.TaskBar)window.TaskBar.done(\"Color: '+c+'\")"></div>';
      });
      h += '</div>';
    });
    h += '<div style=color:#555;font-size:7px;margin-top:4px;>Click a color to apply to ALL meshes in scene</div>';
    window.Panel.setContent('colorpicker', h);
    window.Panel.toggle('colorpicker');
  }

  // ═══════════════════════════════════════════ R5: LIGHTING PRESETS ═════════════════════════════════════════
  var LightPresets = {
    _presets: {
      'Studio': { ambient:0.6, dirIntensity:0.8, dirColor:'#ffffff', dirPos:[5,10,5] },
      'Sunset': { ambient:0.3, dirIntensity:0.6, dirColor:'#ff8844', dirPos:[-5,3,5] },
      'Night': { ambient:0.1, dirIntensity:0.1, dirColor:'#2244ff', dirPos:[0,5,0] },
      'Dramatic': { ambient:0.15, dirIntensity:1.2, dirColor:'#ffffff', dirPos:[10,5,-10] },
      'Cyberpunk': { ambient:0.2, dirIntensity:0.5, dirColor:'#ff00ff', dirPos:[0,10,0] },
      'Forest': { ambient:0.3, dirIntensity:0.4, dirColor:'#aaffaa', dirPos:[-3,8,3] },
    },

    apply: function(name) {
      var p = this._presets[name];
      if (!p || typeof builderScene === 'undefined' || !builderScene) return;

      // Find or create lights
      var ambient = null, dir = null;
      builderScene.traverse(function(o) {
        if (o.isAmbientLight && !ambient) ambient = o;
        if (o.isDirectionalLight && !dir) dir = o;
      });

      if (ambient) { ambient.intensity = p.ambient; }
      else { ambient = new THREE.AmbientLight(0xffffff, p.ambient); builderScene.add(ambient); }

      if (dir) {
        dir.intensity = p.dirIntensity;
        dir.color.set(p.dirColor);
        dir.position.set(p.dirPos[0], p.dirPos[1], p.dirPos[2]);
      } else {
        dir = new THREE.DirectionalLight(p.dirColor, p.dirIntensity);
        dir.position.set(p.dirPos[0], p.dirPos[1], p.dirPos[2]);
        builderScene.add(dir);
      }
      if (window.TaskBar) window.TaskBar.done('Light: ' + name);
    },

    panel: function() {
      if (!window.Panel || !window.Panel.create) return;
      window.Panel.create('lightpresets', { icon:'💡', title:'LIGHT PRESETS', accent:'#ffaa44', width:320, height:340 });
      var h = '<div style=color:#ffaa44;font-size:12px;font-weight:600;margin-bottom:8px;>💡 LIGHTING PRESETS</div>';
      var self = this;
      Object.keys(this._presets).forEach(function(name) {
        var p = self._presets[name];
        h += '<div style=padding:6px;margin:2px 0;background:rgba(255,255,255,0.02);border-radius:6px;cursor:pointer;font-size:9px;display:flex;gap:8px;align-items:center; onclick="LightPresets.apply(\''+name+'\');LightPresets.panel();"><span style=color:'+p.dirColor+';>⬤</span><span style=color:#ccc;flex:1;>'+name+'</span><span style=color:#555;font-size:7px;>amb:'+p.ambient+' dir:'+p.dirIntensity+'</span></div>';
      });
      window.Panel.setContent('lightpresets', h);
      window.Panel.toggle('lightpresets');
    }
  };

  // ═══════════════════════════════════════════ KEYBOARD + INIT ══════════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.key === 'A' && !e.ctrlKey && !e.metaKey) { Ambient.cycle(); }
    if (e.key === 'M' && e.ctrlKey) { e.preventDefault(); Measure._active ? Measure.stop() : Measure.start(); }
    if (e.key === 'C' && e.ctrlKey && !e.shiftKey) { e.preventDefault(); showColorPicker(); }
  });

  window.Ambient = Ambient;
  window.Measure = Measure;
  window.Snapper = Snapper;
  window.LightPresets = LightPresets;
  window._showColorPicker = showColorPicker;
  window._showLightPresets = function() { LightPresets.panel(); };

  console.log('[R1-R5] Ambient + Measure + Snap + ColorPicker + LightPresets loaded');
  console.log('  Press A: ambient cycle · Ctrl+M: measure · Ctrl+C: colors');
})();
