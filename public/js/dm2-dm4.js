// ═══ DM2-DM4: TRIFORCE LOBES + TAU TIMELINE + CLOUD AWARENESS ═══
// DM2: Emissive/Receptive/Conductive lobe channels per bot
// DM3: Continuous Tau timeline [0,1) replacing discrete snapshots
// DM4: Cloud of Awareness — multiplayer Morton sync

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  DM2: TRIFORCE LOBE SYSTEM
  // ═══════════════════════════════════════════
  var TriforceLobes = {
    _lobes: {}, // botId → { emissive, receptive, conductive }

    init: function(botId) {
      this._lobes[botId] = {
        emissive:   { opacity: 0.3, spread: [0.08, 0.08, 0.04], color: '#55bb77', phase: 0 },
        receptive:  { opacity: 0.1, spread: [0.12, 0.12, 0.06], color: '#334455', phase: Math.PI / 2 },
        conductive: { opacity: 0.0, spread: [0.04, 0.04, 0.02], color: '#7170ff', phase: Math.PI },
        awareness: 0.3,
        memoryEcho: new Array(16).fill(0),
        emotionalValence: 0,
        attentionWeight: 0,
        lastUpdate: performance.now()
      };
      return this._lobes[botId];
    },

    get: function(botId) {
      if (!this._lobes[botId]) this.init(botId);
      return this._lobes[botId];
    },

    // Activate lobe — bot speaks → emissive glows
    activate: function(botId, lobe, amount) {
      var l = this.get(botId);
      l[lobe].opacity = Math.min(1, (l[lobe].opacity || 0.1) + (amount || 0.1));
      l.awareness = (l.emissive.opacity + l.receptive.opacity + l.conductive.opacity) / 3;
    },

    // Decay — all lobes slowly dim toward dormant
    decay: function(botId, dt) {
      var l = this.get(botId);
      ['emissive','receptive','conductive'].forEach(function(lobe) {
        l[lobe].opacity *= 0.999;
        if (l[lobe].opacity < 0.01) l[lobe].opacity = 0;
      });
      l.awareness = (l.emissive.opacity + l.receptive.opacity + l.conductive.opacity) / 3;
    },

    // Get GPU-ready float array for Morton node
    getGPUData: function(botId) {
      var l = this.get(botId);
      return {
        emissiveOpacity: l.emissive.opacity,
        emissiveColor: l.emissive.color,
        receptiveOpacity: l.receptive.opacity,
        conductiveOpacity: l.conductive.opacity,
        awareness: l.awareness,
        phaseAngle: l.emissive.phase,
        emotionalValence: l.emotionalValence,
        attentionWeight: l.attentionWeight
      };
    }
  };

  // ═══════════════════════════════════════════
  //  DM3: TAU CONTINUOUS TIMELINE
  // ═══════════════════════════════════════════
  var TauTimeline = {
    _tau: 0.5,         // Current Tau [0,1) — cyclic heartbeat
    _speed: 0.01,      // Tau units per second
    _snapshots: {},    // { tauValue: { mortonCode: {pos,rot,scale} } }
    _maxSnapshots: 64, // Ring buffer size
    _active: false,
    _playing: false,

    init: function() {
      try {
        var saved = JSON.parse(localStorage.getItem('scape-tau-timeline') || '{}');
        this._snapshots = saved.snapshots || {};
      } catch(e) { this._snapshots = {}; }
      this._active = true;
    },

    // Snapshot: capture scene state at current Tau
    snapshot: function(tau) {
      tau = tau || this._tau;
      if (typeof builderScene === 'undefined' || !builderScene) return;

      var snap = {};
      var tauKey = tau.toFixed(3);
      
      builderScene.traverse(function(o) {
        if (o === builderScene) return;
        if (!o.uuid) return;
        var morton = o.userData ? o.userData._morton : 0;
        snap[o.uuid] = {
          morton: morton,
          p: {x:o.position.x,y:o.position.y,z:o.position.z},
          r: {x:o.rotation.x,y:o.rotation.y,z:o.rotation.z},
          s: {x:o.scale.x,y:o.scale.y,z:o.scale.z},
          name: o.name || ''
        };
      });

      this._snapshots[tauKey] = snap;
      
      // Ring buffer: keep only last N snapshots
      var keys = Object.keys(this._snapshots);
      if (keys.length > this._maxSnapshots) {
        keys.sort();
        delete this._snapshots[keys[0]];
      }

      this._save();
    },

    // Interpolate scene state from two Tau snapshots
    restore: function(targetTau) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      
      var keys = Object.keys(this._snapshots).map(parseFloat).sort();
      if (keys.length < 2) return;

      // Find surrounding snapshots
      var before = keys[0], after = keys[keys.length-1];
      for (var i = 0; i < keys.length-1; i++) {
        if (targetTau >= keys[i] && targetTau <= keys[i+1]) {
          before = keys[i]; after = keys[i+1]; break;
        }
      }
      if (targetTau > keys[keys.length-1]) { before = keys[keys.length-1]; after = keys[0] + 1; }
      if (targetTau < keys[0]) { before = keys[keys.length-1] - 1; after = keys[0]; }

      var range = after - before;
      var blend = range > 0 ? (targetTau - before) / range : 0;
      blend = Math.max(0, Math.min(1, blend));

      var snapA = this._snapshots[before.toFixed(3)];
      var snapB = this._snapshots[after.toFixed(3)];
      if (!snapA || !snapB) return;

      // Apply interpolation to scene
      var self = this;
      builderScene.traverse(function(o) {
        if (o === builderScene) return;
        var a = snapA[o.uuid], b = snapB[o.uuid];
        if (!a || !b) return;

        o.position.set(
          a.p.x + (b.p.x - a.p.x) * blend,
          a.p.y + (b.p.y - a.p.y) * blend,
          a.p.z + (b.p.z - a.p.z) * blend
        );
        // Slerp rotation (simplified: lerp)
        o.rotation.set(
          a.r.x + (b.r.x - a.r.x) * blend,
          a.r.y + (b.r.y - a.r.y) * blend,
          a.r.z + (b.r.z - a.r.z) * blend
        );
        o.scale.set(
          a.s.x + (b.s.x - a.s.x) * blend,
          a.s.y + (b.s.y - a.s.y) * blend,
          a.s.z + (b.s.z - a.s.z) * blend
        );
      });
    },

    // Advance Tau (called in render loop)
    update: function(dt) {
      if (!this._active || !this._playing) return;
      this._tau += this._speed * (dt || 0.016);
      if (this._tau >= 1) { this._tau -= 1; }
      this.restore(this._tau);
    },

    setTau: function(t) { this._tau = Math.max(0, Math.min(0.999, t)); this.restore(this._tau); },
    setSpeed: function(s) { this._speed = s; },
    play: function() { this._playing = true; },
    pause: function() { this._playing = false; },
    getTau: function() { return this._tau; },

    _save: function() {
      try { localStorage.setItem('scape-tau-timeline', JSON.stringify({snapshots:this._snapshots})); } catch(e) {}
    }
  };

  // ═══════════════════════════════════════════
  //  DM4: CLOUD OF AWARENESS — multiplayer Morton sync
  // ═══════════════════════════════════════════
  var CloudAwareness = {
    _clouds: {},        // { mortonPrefix: { awareness, players:[] } }
    _myMortonSet: new Set(),
    _peerSets: {},

    // What Morton cells is my camera currently observing?
    updateFrustum: function(camera) {
      if (!MortonIndex._ready || !camera) return;
      
      // Simplified: sample Morton cells in front of camera
      this._myMortonSet.clear();
      var dir = new THREE.Vector3(0,0,-1);
      if (camera.quaternion) dir.applyQuaternion(camera.quaternion);
      
      for (var d = 0; d < 20; d++) {
        var point = camera.position.clone().add(dir.clone().multiplyScalar(d * 0.5));
        var morton = MortonIndex.worldToMorton(point.x, point.y, point.z);
        this._myMortonSet.add(morton);
      }

      // Broadcast to peers
      this._broadcast();
    },

    // Receive peer's observed Morton set
    receivePeerSet: function(peerId, mortonSet) {
      this._peerSets[peerId] = new Set(mortonSet);
    },

    // Get "hot" Mortons — observed by multiple players
    getHotMortons: function(threshold) {
      threshold = threshold || 2;
      var counts = {};
      var all = [this._myMortonSet];
      Object.values(this._peerSets).forEach(function(set) { all.push(set); });

      all.forEach(function(set) {
        set.forEach(function(m) { counts[m] = (counts[m] || 0) + 1; });
      });

      return Object.keys(counts).map(Number).filter(function(m) { return counts[m] >= threshold; });
    },

    // Sync priority: hot Mortons get higher sync frequency
    getSyncPriority: function(morton) {
      var count = 0;
      Object.values(this._peerSets).forEach(function(set) { if (set.has(morton)) count++; });
      return count;
    },

    _broadcast: function() {
      if (typeof socket === 'undefined' || !socket || socket.readyState !== WebSocket.OPEN) return;
      try {
        socket.send(JSON.stringify({
          type: 'cloud-awareness',
          mortons: Array.from(this._myMortonSet)
        }));
      } catch(e) {}
    }
  };

  // ═══════════════════════════════════════════
  //  INTEGRATION: Wire lobes to bots
  // ═══════════════════════════════════════════
  setInterval(function() {
    // Activate emissive when bots speak (hook into bot-swarm)
    if (window.BotSwarm && window.BotSwarm._conversationHistory) {
      var history = window.BotSwarm._conversationHistory;
      if (history.length > 0) {
        var last = history[history.length - 1];
        TriforceLobes.activate(last.speaker, 'emissive', 0.05);
      }
    }

    // Decay all lobes
    ['percy','drxr','alethia','watcher'].forEach(function(id) {
      TriforceLobes.decay(id, 1);
    });

    // Update Cloud awareness from camera
    var cam = typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null;
    if (cam) CloudAwareness.updateFrustum(cam);

  }, 2000);

  // ═══════════════════════════════════════════
  //  TAU TIMELINE PANEL
  // ═══════════════════════════════════════════
  function addTauButton() {
    if (document.getElementById('tau-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'tau-btn';
    btn.textContent = '🌀 Tau';
    btn.style.cssText = 
      'position:fixed;top:290px;right:80px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);color:#d4af37;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = function() {
      var t = TauTimeline.getTau();
      var msg = '🌀 TAU TIMELINE\n\nCurrent: ' + t.toFixed(3) + '\nSpeed: ' + TauTimeline._speed.toFixed(2) + '\nSnapshots: ' + Object.keys(TauTimeline._snapshots).length + '\nPlaying: ' + (TauTimeline._playing ? 'YES' : 'NO') + '\n\nTauTimeline.snapshot() — capture state\nTauTimeline.setTau(0.5) — scrub\nTauTimeline.play() / pause()';
      alert(msg);
    };
    document.body.appendChild(btn);
  }

  function addCloudButton() {
    if (document.getElementById('cloud-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'cloud-btn';
    btn.textContent = '☁️ Cloud';
    btn.style.cssText = 
      'position:fixed;top:290px;right:150px;background:rgba(176,136,255,0.1);border:1px solid rgba(176,136,255,0.2);color:#b388ff;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = function() {
      var hot = CloudAwareness.getHotMortons(1);
      var peers = Object.keys(CloudAwareness._peerSets).length;
      alert('☁️ CLOUD OF AWARENESS\n\nPeers: ' + peers + '\nMy observed cells: ' + CloudAwareness._myMortonSet.size + '\nHot Mortons: ' + hot.length + '\n\nThe Mirror Law: what is observed, awakens.');
    };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  WEBSOCKET INTEGRATION — cloud awareness
  // ═══════════════════════════════════════════
  setInterval(function() {
    if (typeof socket !== 'undefined' && socket && socket._cloudHooked) return;
    if (typeof socket !== 'undefined' && socket && socket.addEventListener) {
      socket.addEventListener('message', function(e) {
        try {
          var msg = JSON.parse(e.data);
          if (msg.type === 'cloud-awareness' && msg.mortons) {
            var peerId = msg.from || 'peer';
            CloudAwareness.receivePeerSet(peerId, msg.mortons);
          }
        } catch(ex) {}
      });
      socket._cloudHooked = true;
      console.log('[DM4] Cloud awareness hooked to WebSocket');
    }
  }, 5000);

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  TauTimeline.init();

  // Auto-snapshot every 30s
  setInterval(function() { TauTimeline.snapshot(); }, 30000);

  // Tau loop
  setInterval(function() { TauTimeline.update(0.1); }, 100);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      setTimeout(addTauButton, 8000);
      setTimeout(addCloudButton, 8500);
    });
  } else {
    setTimeout(addTauButton, 7000);
    setTimeout(addCloudButton, 7500);
  }

  // Init lobes for all bots
  ['percy','drxr','alethia','watcher'].forEach(function(id) { TriforceLobes.init(id); });

  window.TriforceLobes = TriforceLobes;
  window.TauTimeline = TauTimeline;
  window.CloudAwareness = CloudAwareness;
  console.log('[DM2-DM4] Triforce Lobes + Tau Timeline + Cloud Awareness loaded');
})();
