// ═══ PIRATE RADIO CABINET — 3D billboard into sovrians-box ═══
// Encapsulated from JellyForge COMA RADIO · Suno CDN streams
// Billboard + karaoke cabinet UI · Spectrum + waveform · Play/Stop

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  TRACKS — Suno CDN direct streams
  // ═══════════════════════════════════════════
  var TRACKS = [
    { label:'COMA RADIO BROADCAST', freq:'91.2', audio:'https://cdn1.suno.ai/77fab3d2-d62b-4674-9c7b-7bcf7f76a772.mp3', thumb:'https://cdn2.suno.ai/image_large_77fab3d2-d62b-4674-9c7b-7bcf7f76a772.jpeg' },
    { label:'NORTH STAR COMPASS', freq:'104.7', audio:'https://cdn1.suno.ai/878b521d-24cd-4aea-88fe-4b8e29eb5306.mp3', thumb:'https://cdn2.suno.ai/image_large_878b521d-24cd-4aea-88fe-4b8e29eb5306.jpeg' },
    { label:'@VIRTUEINNOV8', freq:'118.3', audio:null, url:'https://suno.com/@virtueinnov8', thumb:'' },
  ];

  // ═══════════════════════════════════════════
  //  AUDIO ENGINE
  // ═══════════════════════════════════════════
  var Radio = {
    _audio: null, _ctx: null, _analyser: null, _active: 0, _playing: false,
    _specCanvas: null, _specCtx: null, _waveCanvas: null, _waveCtx: null,

    init: function() {
      if (this._audio) return;
      this._audio = document.createElement('audio');
      this._audio.crossOrigin = 'anonymous';
      this._audio.preload = 'none';
      this._audio.id = 'pirate-radio-audio';
      document.body.appendChild(this._audio);

      // Spec canvas
      this._specCanvas = document.createElement('canvas');
      this._specCanvas.width = 196; this._specCanvas.height = 36;
      this._specCtx = this._specCanvas.getContext('2d');

      // Waveform canvas
      this._waveCanvas = document.createElement('canvas');
      this._waveCanvas.width = 196; this._waveCanvas.height = 16;
      this._waveCtx = this._waveCanvas.getContext('2d');
    },

    setupAnalyser: function() {
      if (this._analyser) return;
      try {
        this._ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (this._ctx.state === 'suspended') this._ctx.resume();
        var src = this._ctx.createMediaElementSource(this._audio);
        this._analyser = this._ctx.createAnalyser();
        this._analyser.fftSize = 128;
        src.connect(this._analyser);
        this._analyser.connect(this._ctx.destination);
        console.log('[Radio] Analyser connected');
      } catch(e) { console.log('[Radio] Analyser fallback:', e.message); }
    },

    play: function(idx) {
      this.init();
      if (idx !== undefined) this._active = idx;
      var track = TRACKS[this._active];
      if (!track || !track.audio) {
        if (track && track.url) window.open(track.url, '_blank');
        return;
      }
      if (this._audio.src !== track.audio) {
        this._audio.src = track.audio;
        this._analyser = null;
      }
      this._audio.play().catch(function(e) { console.log('[Radio] Play blocked:', e.message); });
      this._playing = true;
      this.setupAnalyser();
    },

    stop: function() {
      this._audio.pause();
      this._playing = false;
    },

    setVolume: function(v) { if (this._audio) this._audio.volume = v / 100; },

    drawSpectrum: function() {
      var ctx = this._specCtx, cnv = this._specCanvas;
      if (!ctx || !cnv) return;
      var W = cnv.width, H = cnv.height;
      ctx.clearRect(0, 0, W, H);

      if (this._analyser) {
        var freqData = new Uint8Array(this._analyser.frequencyBinCount);
        this._analyser.getByteFrequencyData(freqData);
        var bars = 32, barW = (W / bars) - 1;
        var cols = [[180,0,255],[255,0,100],[255,55,0],[255,155,0],[220,255,0],[0,255,120],[0,220,255],[120,180,255]];
        for (var i = 0; i < bars; i++) {
          var val = freqData[Math.floor(i * freqData.length / bars)] / 255;
          var t = i / bars * (cols.length - 1);
          var lo = Math.floor(t), hi = Math.min(lo + 1, cols.length - 1), f = t - lo;
          var r = Math.round(cols[lo][0] + (cols[hi][0] - cols[lo][0]) * f);
          var g = Math.round(cols[lo][1] + (cols[hi][1] - cols[lo][1]) * f);
          var b = Math.round(cols[lo][2] + (cols[hi][2] - cols[lo][2]) * f);
          ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
          ctx.fillRect(i * (barW + 1), H - val * H, barW, val * H);
        }
      } else {
        // Idle animation
        var t = Date.now() * 0.001;
        for (var i = 0; i < 16; i++) {
          var v = Math.abs(Math.sin(t * 3 + i * 0.5)) * 0.3 + 0.05 + Math.random() * 0.05;
          ctx.fillStyle = '#7170ff30';
          ctx.fillRect(i * 12, H - v * H, 10, v * H);
        }
      }
    },

    drawWaveform: function() {
      var ctx = this._waveCtx, cnv = this._waveCanvas;
      if (!ctx || !cnv) return;
      var W = cnv.width, H = cnv.height;
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = 1;
      ctx.beginPath();

      if (this._analyser && this._playing) {
        var data = new Uint8Array(this._analyser.fftSize);
        this._analyser.getByteTimeDomainData(data);
        for (var i = 0; i < data.length; i++) {
          var x = (i / data.length) * W;
          var y = (data[i] / 255) * H;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      } else {
        var t = Date.now() * 0.001;
        for (var i = 0; i < W; i++) {
          var y = H/2 + Math.sin(t * 2 + i * 0.1) * H * 0.3;
          if (i === 0) ctx.moveTo(i, y); else ctx.lineTo(i, y);
        }
      }
      ctx.stroke();
    }
  };

  // ═══════════════════════════════════════════
  //  3D CABINET — billboard in the scape
  // ═══════════════════════════════════════════
  var Cabinet = {
    _group: null, _screen: null, _label: null, _panelEl: null,
    _pos: [0, 1.5, -5],

    spawn: function(x, y, z) {
      if (typeof THREE === 'undefined') return;
      var scene = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
      if (!scene) { console.log('[Cabinet] No scene'); return; }

      if (x !== undefined) this._pos = [x, y, z];

      Radio.init();
      var group = new THREE.Group();
      group.position.set(this._pos[0], this._pos[1], this._pos[2]);
      group.name = 'PirateRadioCabinet';

      // Cabinet body (dark box)
      var bodyGeo = new THREE.BoxGeometry(1.2, 0.9, 0.2);
      var bodyMat = new THREE.MeshStandardMaterial({ color: 0x111122, roughness: 0.3, metalness: 0.4 });
      var body = new THREE.Mesh(bodyGeo, bodyMat);
      group.add(body);

      // Screen border
      var borderGeo = new THREE.BoxGeometry(1.05, 0.7, 0.02);
      var borderMat = new THREE.MeshStandardMaterial({ color: 0x333344, roughness: 0.1, metalness: 0.6, emissive: 0x111122, emissiveIntensity: 0.2 });
      var border = new THREE.Mesh(borderGeo, borderMat);
      border.position.z = 0.11;
      group.add(border);

      // Screen (canvas texture)
      var screenCanvas = document.createElement('canvas');
      screenCanvas.width = 512; screenCanvas.height = 320;
      var screenTex = new THREE.CanvasTexture(screenCanvas);
      var screenGeo = new THREE.PlaneGeometry(0.95, 0.6);
      var screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
      var screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.z = 0.12;
      group.add(screen);

      // ON AIR indicator
      var onairGeo = new THREE.SphereGeometry(0.03, 8, 8);
      var onairMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
      var onair = new THREE.Mesh(onairGeo, onairMat);
      onair.position.set(0.5, 0.35, 0.12);
      onair.name = 'onair-dot';
      group.add(onair);

      // Label sprite
      var labelCanvas = document.createElement('canvas');
      labelCanvas.width = 256; labelCanvas.height = 64;
      var lctx = labelCanvas.getContext('2d');
      lctx.fillStyle = '#d4af37'; lctx.font = 'bold 14px monospace';
      lctx.fillText('PIRATE RADIO', 20, 30);
      lctx.fillStyle = '#888'; lctx.font = '10px monospace';
      lctx.fillText('COMA BROADCAST', 30, 48);
      var labelTex = new THREE.CanvasTexture(labelCanvas);
      var labelSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex, transparent: true }));
      labelSprite.position.set(0, 0.6, 0.3);
      labelSprite.scale.set(1.5, 0.375, 1);
      group.add(labelSprite);

      scene.add(group);
      this._group = group;
      this._screen = { canvas: screenCanvas, tex: screenTex, mesh: screen, onair: onair };

      // Start render loop for screen
      this._renderScreen();
      console.log('[Cabinet] Radio cabinet spawned at', this._pos);
    },

    _renderScreen: function() {
      var self = this;
      function loop() {
        if (!self._screen) { requestAnimationFrame(loop); return; }
        var ctx = self._screen.canvas.getContext('2d');
        var W = self._screen.canvas.width, H = self._screen.canvas.height;

        // Dark background
        ctx.fillStyle = '#050510';
        ctx.fillRect(0, 0, W, H);

        // Header
        ctx.fillStyle = '#d4af37';
        ctx.font = 'bold 13px monospace';
        ctx.fillText('COMA RADIO', 10, 22);
        ctx.fillStyle = '#888';
        ctx.font = '8px monospace';
        ctx.fillText(TRACKS[Radio._active].freq + ' MHz · PIRATE BROADCAST', 10, 34);

        // Track info
        var track = TRACKS[Radio._active];
        ctx.fillStyle = Radio._playing ? '#00ff88' : '#555';
        ctx.font = '10px monospace';
        ctx.fillText(Radio._playing ? '▶ ' + track.label : '■ STANDBY', 10, 52);
        ctx.font = '7px monospace';
        ctx.fillText(track.audio ? 'TRK-' + (Radio._active + 1) : 'EXT LINK', 10, 64);

        // Spectrum
        Radio.drawSpectrum();
        Radio.drawWaveform();
        ctx.drawImage(Radio._specCanvas, 10, 70, W - 20, 40);
        ctx.drawImage(Radio._waveCanvas, 10, 115, W - 20, 20);

        // Controls hint
        ctx.fillStyle = '#555';
        ctx.font = '7px monospace';
        ctx.fillText('Click cabinet to play · [1][2][3] stations', 10, H - 10);

        // ON AIR glow
        self._screen.onair.material.color.setHex(Radio._playing ? 0xff0000 : 0x330000);
        self._screen.onair.material.opacity = Radio._playing ? 1.0 : 0.3;

        self._screen.tex.needsUpdate = true;
        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    },

    // Raycaster click detection
    _raycaster: null,
    _mouse: null,

    enableClicks: function() {
      if (this._raycaster) return;
      this._raycaster = new THREE.Raycaster();
      this._mouse = new THREE.Vector2();
      var self = this;

      var canvas = typeof builderRenderer !== 'undefined' && builderRenderer ? builderRenderer.domElement : document.querySelector('canvas');
      if (!canvas) return;

      canvas.addEventListener('click', function(e) {
        if (!self._group) return;
        var cam = typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null;
        if (!cam) return;
        self._mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        self._mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        self._raycaster.setFromCamera(self._mouse, cam);
        var hits = self._raycaster.intersectObjects(self._group.children, true);
        if (hits.length > 0) {
          if (Radio._playing) Radio.stop(); else Radio.play();
        }
      });
    }
  };

  // ═══════════════════════════════════════════
  //  CALLBACK PANEL (2D overlay on cabinet)
  // ═══════════════════════════════════════════
  function showPanel() {
    if (document.getElementById('radio-panel')) return;
    var p = document.createElement('div');
    p.id = 'radio-panel';
    p.className = 'scape-ui';
    p.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:99994;padding:14px 20px;background:rgba(5,5,10,0.97);border:1px solid rgba(212,175,55,0.3);border-radius:16px;font-family:monospace;display:flex;align-items:center;gap:16px;';
    
    var track = TRACKS[Radio._active];
    p.innerHTML = '<div style=color:#d4af37;font-size:11px;font-weight:600;>🏴 PIRATE RADIO</div>' +
      '<div style=color:#888;font-size:9px;>'+track.freq+' MHz</div>' +
      '<div style=color:#ccc;font-size:9px;>'+track.label+'</div>' +
      '<button class=scape-btn style=font-size:10px; onclick="Radio._playing?Radio.stop():Radio.play();this.textContent=Radio._playing?\'▶\':\'■\'">'+(Radio._playing?'■':'▶')+'</button>' +
      '<input type=range min=0 max=100 value=70 style=width:60px;accent-color:#d4af37; oninput="Radio.setVolume(this.value)">' +
      '<div style=display:flex;gap:4px;>' +
      TRACKS.map(function(t,i){return '<button class=scape-btn style=font-size:8px;'+(Radio._active===i?'color:#d4af37;':'')+' onclick="Radio.play('+i+');showPanel()">'+(i+1)+'</button>';}).join('') +
      '</div>' +
      '<button style=color:#f55;background:none;border:none;cursor:pointer;font-size:12px; onclick="this.parentElement.remove()">×</button>';
    document.body.appendChild(p);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  Radio.init();

  // Spawn cabinet after scene is ready
  setTimeout(function() {
    Cabinet.spawn();
    Cabinet.enableClicks();
  }, 8000);

  // Keyboard: 1/2/3 for stations, P for panel
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.key === '1' || e.key === '2' || e.key === '3') { Radio.play(parseInt(e.key)-1); showPanel(); }
    if (e.key === 'R' && !e.ctrlKey && !e.metaKey) { Radio._playing ? Radio.stop() : Radio.play(); showPanel(); }
    if (e.key === 'K' && !e.ctrlKey) { showPanel(); }
  });

  window.PirateRadio = Radio;
  window.RadioCabinet = Cabinet;
  window._showRadioPanel = showPanel;

  console.log('[PirateRadio] COMA RADIO cabinet ready — spawns in 8s');
  console.log('  Press 1/2/3 for stations · R for play/stop · K for panel');
})();
