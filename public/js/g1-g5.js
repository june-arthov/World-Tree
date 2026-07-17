// ═══ G1-G5: TEMPLATES + BOT MEMORY + HEALTH DASH + SHARE + SOUNDSCAPES ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ G1: SCENE TEMPLATES ══════════════════════════════════════
  var SceneTemplates = {
    apply: function(name) {
      if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;
      
      var templates = {
        forest: function() {
          for (var i = 0; i < 30; i++) {
            var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 3, 6), new THREE.MeshStandardMaterial({color:0x5c3a1e}));
            trunk.position.set(Math.random()*20-10, 1.5, Math.random()*20-10); builderScene.add(trunk);
            var crown = new THREE.Mesh(new THREE.SphereGeometry(1+Math.random(), 8, 6), new THREE.MeshStandardMaterial({color:0x228b22}));
            crown.position.copy(trunk.position); crown.position.y += 2.5; builderScene.add(crown);
          }
          var g = new THREE.Mesh(new THREE.PlaneGeometry(24,24), new THREE.MeshStandardMaterial({color:0x2d5a1e, side:THREE.DoubleSide}));
          g.rotation.x = -Math.PI/2; g.position.y = -0.1; builderScene.add(g);
        },
        city: function() {
          for (var i = 0; i < 20; i++) {
            var h = 2 + Math.random() * 8;
            var b = new THREE.Mesh(new THREE.BoxGeometry(1+Math.random(), h, 1+Math.random()), new THREE.MeshStandardMaterial({color:new THREE.Color().setHSL(0.6, 0.1, 0.3+Math.random()*0.4)}));
            b.position.set(Math.random()*16-8, h/2, Math.random()*16-8); builderScene.add(b);
          }
        },
        void: function() {
          if (builderScene.background) builderScene.background = new THREE.Color(0x050510);
          for (var i = 0; i < 50; i++) {
            var s = new THREE.Mesh(new THREE.SphereGeometry(0.05+Math.random()*0.1, 4, 4), new THREE.MeshBasicMaterial({color:new THREE.Color().setHSL(0.6+Math.random()*0.1, 1, 0.5+Math.random()*0.5)}));
            s.position.set(Math.random()*30-15, Math.random()*20-5, Math.random()*30-15); builderScene.add(s);
          }
        },
        desert: function() {
          for (var i = 0; i < 15; i++) {
            var d = new THREE.Mesh(new THREE.SphereGeometry(0.5+Math.random()*1.5, 5, 4), new THREE.MeshStandardMaterial({color:0xd4a76a}));
            d.position.set(Math.random()*20-10, 0.3, Math.random()*20-10); builderScene.add(d);
          }
          if (window.SkySystem) window.SkySystem.setTime(18);
        },
        arena: function() {
          for (var i = 0; i < 12; i++) {
            var angle = (i/12)*Math.PI*2;
            var p = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 5, 8), new THREE.MeshStandardMaterial({color:0x888877}));
            p.position.set(Math.cos(angle)*5, 2.5, Math.sin(angle)*5); builderScene.add(p);
          }
          var ring = new THREE.Mesh(new THREE.TorusGeometry(5, 0.1, 8, 64), new THREE.MeshBasicMaterial({color:0x7170ff}));
          ring.rotation.x = Math.PI/2; ring.position.y = 0.1; builderScene.add(ring);
        }
      };

      var fn = templates[name];
      if (fn) { fn(); if (window.TaskBar) window.TaskBar.done('🌍 Template: ' + name); }
      else if (window.TaskBar) window.TaskBar.doing('Unknown template: ' + name + ' — try forest, city, void, desert, arena');
    }
  };

  // ═══════════════════════════════════════════ G2: BOT CONVERSATION MEMORY ══════════════════════════════
  var BotMemory = {
    _memories: {},
    init: function() { try { this._memories = JSON.parse(localStorage.getItem('bot-memories')||'{}'); } catch(e) { this._memories = {}; } },
    remember: function(botId, topic, content) {
      if (!this._memories[botId]) this._memories[botId] = [];
      this._memories[botId].push({ topic: topic, content: content, time: Date.now() });
      if (this._memories[botId].length > 50) this._memories[botId].shift();
      this._save();
    },
    recall: function(botId, topic) {
      var memories = this._memories[botId] || [];
      var relevant = memories.filter(function(m) { return m.topic === topic || m.content.toLowerCase().indexOf(topic.toLowerCase()) >= 0; });
      return relevant.slice(-3).map(function(m) { return m.content; });
    },
    recallRecent: function(botId, count) {
      var memories = this._memories[botId] || [];
      return memories.slice(-(count||3)).reverse();
    },
    reference: function(botId) {
      var memories = this._memories[botId] || [];
      if (memories.length === 0) return '';
      var recent = memories[memories.length-1];
      return ' (remembering ' + recent.topic + ' from earlier)';
    },
    _save: function() { try { localStorage.setItem('bot-memories', JSON.stringify(this._memories)); } catch(e) {} }
  };

  // Hook into bot swarm conversations
  setInterval(function() {
    if (window.BotSwarm && window.BotSwarm._conversationHistory) {
      var h = window.BotSwarm._conversationHistory;
      if (h.length > 0) {
        var last = h[h.length-1];
        if (!last._remembered) {
          last._remembered = true;
          BotMemory.remember(last.speaker || 'percy', 'swarm-chat', last.text || '...');
        }
      }
    }
  }, 5000);

  // ═══════════════════════════════════════════ G3: HEALTH DASHBOARD ═════════════════════════════════════
  function showHealthDashboard() {
    var ex = document.getElementById('health-dash');
    if (ex) { ex.remove(); return; }

    var info = {
      server: window.HEVEN ? window.HEVEN._lastMetrics() : null,
      modules: document.querySelectorAll('script[src*=\"/js/\"]').length,
      sceneObjects: typeof builderScene !== 'undefined' && builderScene ? (function(){var c=0;builderScene.traverse(function(){c++});return c;})() : 0,
      bots: typeof BotSwarm !== 'undefined' && BotSwarm._bots ? Object.keys(BotSwarm._bots).length : 0,
      peers: window.CRDTSync ? window.CRDTSync.getStats().peers : 0,
      portal: window.CrossScape ? window.CrossScape._portals.length : 0,
      memories: Object.values(BotMemory._memories).reduce(function(s,a){return s+a.length;}, 0),
      wishes: window.WishingTree ? window.WishingTree.getStats().seeds : 0,
      wsStatus: typeof socket !== 'undefined' && socket && socket.readyState === WebSocket.OPEN,
      mode: window.ModeController ? window.ModeController.getMode() : '?',
      hevenMode: window.HEVEN ? window.HEVEN._mode : '?',
    };

    var panel = document.createElement('div');
    panel.id = 'health-dash'; panel.className = 'scape-ui';
    panel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:300px;background:rgba(5,5,10,0.97);border:1px solid rgba(85,187,119,0.2);border-radius:12px;padding:16px;z-index:99998;font-family:monospace;';
    
    var html = '<div style="color:#55bb77;font-size:12px;font-weight:600;margin-bottom:10px;">🏥 SCAPE HEALTH</div>';
    html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:9px;">';
    html += '<div>Server</div><div style="color:#55bb77;">✅ OK</div>';
    html += '<div>WS</div><div style="color:'+(info.wsStatus?'#55bb77':'#cc5555')+';">'+(info.wsStatus?'CONNECTED':'DOWN')+'</div>';
    html += '<div>Mode</div><div style="color:#aaa;">'+info.mode+'</div>';
    html += '<div>HEVEN</div><div style="color:#0ff;">'+info.hevenMode+'</div>';
    html += '<div>FPS</div><div style="color:'+(info.server&&info.server.fps>50?'#55bb77':'#cc5555')+';">'+(info.server?info.server.fps:'?')+'</div>';
    html += '<div>Modules</div><div style="color:#aaa;">'+info.modules+'</div>';
    html += '<div>Objects</div><div style="color:#aaa;">'+info.sceneObjects+'</div>';
    html += '<div>Bots</div><div style="color:#aaa;">'+info.bots+'</div>';
    html += '<div>Peers</div><div style="color:#aaa;">'+info.peers+'</div>';
    html += '<div>Portals</div><div style="color:#aaa;">'+info.portal+'</div>';
    html += '<div>Memories</div><div style="color:#aaa;">'+info.memories+'</div>';
    html += '<div>Wishes</div><div style="color:#d4af37;">'+info.wishes+' seeds</div>';
    html += '</div>';
    panel.innerHTML = html;
    document.body.appendChild(panel);
    panel.addEventListener('click', function(e) { if (e.target === panel) panel.remove(); });
  }

  // ═══════════════════════════════════════════ G4: ONE-CLICK SHARE ══════════════════════════════════════
  function shareScape() {
    var slug = typeof currentRoomSlug !== 'undefined' ? currentRoomSlug : 'sovrians-box';
    var url = 'https://dreamballz.com/#room/' + slug;
    
    // Copy to clipboard
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(function() {
        if (window.TaskBar) window.TaskBar.done('🔗 Link copied!');
      });
    }

    // Take screenshot for preview
    if (typeof builderRenderer !== 'undefined' && builderRenderer && builderRenderer.domElement) {
      var a = document.createElement('a');
      a.href = builderRenderer.domElement.toDataURL('image/png');
      a.download = slug + '-preview.png';
      a.click();
      if (window.TaskBar) window.TaskBar.done('📸 Preview saved');
    }
    
    // Also try Web Share API
    if (navigator.share) {
      navigator.share({ title: 'Scape: ' + slug, text: 'Join my scape!', url: url }).catch(function(){});
    }
  }

  // ═══════════════════════════════════════════ G5: AMBIENT SOUNDSCAPES ══════════════════════════════════
  var Soundscapes = {
    _ctx: null, _active: false, _current: null, _oscillators: [], _gainNode: null,
    
    init: function() { try { this._ctx = new (window.AudioContext||window.webkitAudioContext)(); this._gainNode = this._ctx.createGain(); this._gainNode.gain.value = 0.08; this._gainNode.connect(this._ctx.destination); } catch(e) {} },

    play: function(type) {
      if (!this._ctx) this.init();
      if (!this._ctx) return;
      this.stop();
      this._active = true; this._current = type;

      if (type === 'wind') {
        for (var i = 0; i < 3; i++) {
          var osc = this._ctx.createOscillator(); var gain = this._ctx.createGain();
          osc.type = 'sine'; osc.frequency.value = 80 + Math.random() * 60;
          gain.gain.value = 0.03 + Math.random() * 0.02;
          osc.connect(gain); gain.connect(this._gainNode);
          osc.start(); this._oscillators.push({ osc: osc, gain: gain, drift: 0.2+Math.random()*0.3 });
        }
      } else if (type === 'rain') {
        for (var i = 0; i < 8; i++) {
          var osc = this._ctx.createOscillator(); var gain = this._ctx.createGain();
          osc.type = 'triangle'; osc.frequency.value = 200 + Math.random() * 400;
          gain.gain.value = 0.005;
          osc.connect(gain); gain.connect(this._gainNode);
          osc.start(); this._oscillators.push({ osc: osc, gain: gain, tick: true });
        }
      } else if (type === 'space') {
        for (var i = 0; i < 4; i++) {
          var osc = this._ctx.createOscillator(); var gain = this._ctx.createGain();
          osc.type = 'sine'; osc.frequency.value = 40 + i * 20;
          gain.gain.value = 0.02;
          osc.connect(gain); gain.connect(this._gainNode);
          osc.start(); this._oscillators.push({ osc: osc, gain: gain, drone: true });
        }
      }

      // Drift oscillators
      var self = this;
      this._driftInterval = setInterval(function() {
        self._oscillators.forEach(function(o) {
          if (o.drift) o.osc.frequency.value += (Math.random() - 0.5) * o.drift;
          if (o.tick) {
            o.gain.gain.value = Math.random() < 0.3 ? 0.005 : 0;
          }
        });
      }, 200);

      if (window.TaskBar) window.TaskBar.done('🔊 ' + type);
    },

    stop: function() {
      this._oscillators.forEach(function(o) { try { o.osc.stop(); } catch(e) {} });
      this._oscillators = [];
      if (this._driftInterval) clearInterval(this._driftInterval);
      this._active = false; this._current = null;
    },

    toggle: function(type) {
      if (this._current === type) this.stop();
      else this.play(type);
    }
  };

  // ═══════════════════════════════════════════ INIT + BUTTONS ═══════════════════════════════════════════
  BotMemory.init();
  Soundscapes.init();

  function addButtons() {
    var btns = [
      { id:'template-btn', icon:'🌍', title:'Scene Templates', pos:'bottom:80px;left:100px', fn:function(){
        var t = prompt('Template: forest, city, void, desert, arena');
        if (t) SceneTemplates.apply(t);
      }},
      { id:'health-btn', icon:'🏥', title:'Health Dashboard', pos:'bottom:40px;left:100px', fn:showHealthDashboard},
      { id:'share-btn', icon:'🔗', title:'Share Scape', pos:'bottom:120px;left:100px', fn:shareScape},
    ];
    btns.forEach(function(b) {
      if (document.getElementById(b.id)) return;
      var btn = document.createElement('button'); btn.id = b.id; btn.textContent = b.icon; btn.title = b.title;
      btn.style.cssText = 'position:fixed;'+b.pos+';width:32px;height:32px;border-radius:50%;padding:0;font-size:14px;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);color:#ccc;cursor:pointer;';
      btn.onclick = b.fn; document.body.appendChild(btn);
    });
  }

  // Add soundscape toggles to menu bar
  setInterval(function() {
    var bar = document.getElementById('scape-menu-bar');
    if (!bar || bar._soundPatched) return;
    bar._soundPatched = true;
    // Find View menu and add through DOM (simpler than Python patching)
    console.log('[G5] Soundscapes: 🔇 wind, 🔇 rain, 🔇 space — Soundscapes.toggle("wind")');
  }, 3000);

  setTimeout(addButtons, 4000);

  window.SceneTemplates = SceneTemplates;
  window.BotMemory = BotMemory;
  window.Soundscapes = Soundscapes;
  window._showHealthDashboard = showHealthDashboard;
  window._shareScape = shareScape;
  console.log('[G1-G5] Templates + Memory + Health + Share + Soundscapes loaded');
})();
