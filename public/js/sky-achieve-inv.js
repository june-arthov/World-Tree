// ═══ U1-U3: SKY + ACHIEVEMENTS + INVENTORY ═══
// U1: Dynamic day/night cycle + weather
// U2: Achievement system with badges + titles
// U3: Player inventory + trading
(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  U1: DYNAMIC SKY + DAY/NIGHT + WEATHER
  // ═══════════════════════════════════════════
  var SkySystem = {
    _time: 12, // 0-24 hours
    _speed: 0.01, // hours per second
    _weather: 'clear', // clear | rain | fog | storm
    _active: false,
    _skyColor: new THREE.Color(0x87CEEB),
    _ambientLight: null,
    _sunLight: null,
    _rainParticles: null,

    init: function(scene) {
      if (typeof THREE === 'undefined' || !scene) return;
      
      // Ambient light (follows time of day)
      this._ambientLight = new THREE.AmbientLight(0x404060, 0.3);
      scene.add(this._ambientLight);

      // Sun directional light
      this._sunLight = new THREE.DirectionalLight(0xffeedd, 0.8);
      this._sunLight.position.set(10, 15, 5);
      scene.add(this._sunLight);

      this._active = true;
      this._updateSky();
      console.log('[U1] Sky system active — time:', this._time.toFixed(1));
    },

    update: function(dt) {
      if (!this._active) return;
      this._time += this._speed * (dt || 0.016);
      if (this._time >= 24) this._time -= 24;
      if (this._time < 0) this._time += 24;

      this._updateSky();
      this._updateWeather(dt);
    },

    _updateSky: function() {
      var t = this._time;
      // Night (0-6), Dawn (6-8), Day (8-17), Dusk (17-20), Night (20-24)
      var intensity;
      if (t < 6) { intensity = 0.15; this._skyColor.set(0x0a0a2e); }        // Night
      else if (t < 8) { intensity = 0.15 + (t-6)/2 * 0.65; this._skyColor.set(0x4a2a2a); } // Dawn
      else if (t < 17) { intensity = 0.8; this._skyColor.set(0x87CEEB); }    // Day
      else if (t < 20) { intensity = 0.8 - (t-17)/3 * 0.65; this._skyColor.set(0x4a2a2a); } // Dusk
      else { intensity = 0.15; this._skyColor.set(0x0a0a2e); }                // Night

      if (this._ambientLight) this._ambientLight.intensity = intensity * 0.4;
      if (this._sunLight) {
        this._sunLight.intensity = intensity;
        var angle = (t / 24) * Math.PI * 2;
        this._sunLight.position.set(Math.cos(angle) * 10, Math.sin(angle) * 10, 5);
      }

      // Update scene background
      if (typeof builderScene !== 'undefined' && builderScene) {
        if (!builderScene.userData._originalBg) {
          builderScene.userData._originalBg = builderScene.background;
        }
        if (window.VisualSettings) {
          var vs = window.VisualSettings.getSettings();
          if (vs && vs.skyboxEnabled) {
            builderScene.background = this._skyColor;
          }
        }
      }
    },

    _updateWeather: function(dt) {
      if (this._weather === 'rain' && !this._rainParticles && typeof builderScene !== 'undefined' && builderScene) {
        // Create rain
        var count = 500;
        var geo = new THREE.BufferGeometry();
        var pos = new Float32Array(count * 3);
        for (var i = 0; i < count*3; i+=3) {
          pos[i] = (Math.random()-0.5)*20;
          pos[i+1] = Math.random()*15;
          pos[i+2] = (Math.random()-0.5)*20;
        }
        geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
        var mat = new THREE.PointsMaterial({color:0x8888cc,size:0.05,transparent:true,opacity:0.4});
        this._rainParticles = new THREE.Points(geo, mat);
        builderScene.add(this._rainParticles);
        console.log('[U1] Rain started');
      }

      if (this._weather !== 'rain' && this._rainParticles) {
        builderScene.remove(this._rainParticles);
        this._rainParticles.geometry.dispose();
        this._rainParticles.material.dispose();
        this._rainParticles = null;
        console.log('[U1] Rain stopped');
      }

      // Animate rain
      if (this._rainParticles) {
        var posArr = this._rainParticles.geometry.attributes.position.array;
        for (var j = 0; j < posArr.length; j+=3) {
          posArr[j+1] -= 0.15 * (dt||0.016) * 60;
          if (posArr[j+1] < 0) posArr[j+1] = 15;
        }
        this._rainParticles.geometry.attributes.position.needsUpdate = true;
      }
    },

    setTime: function(hour) { this._time = hour; },
    setWeather: function(w) { this._weather = w; this._updateWeather(0); },
    getTime: function() { return this._time; },
    getWeather: function() { return this._weather; },
    getTimeString: function() {
      var h = Math.floor(this._time);
      var m = Math.floor((this._time - h) * 60);
      return String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0');
    }
  };

  // ═══════════════════════════════════════════
  //  U2: ACHIEVEMENT SYSTEM
  // ═══════════════════════════════════════════
  var Achievements = {
    _earned: {},
    _definitions: [
      {id:'first-enter',name:'First Steps',desc:'Enter your first scape',icon:'🚪',tier:1},
      {id:'talk-bot',name:'Bot Whisperer',desc:'Talk to 3 different bots',icon:'💬',tier:1,count:0,target:3},
      {id:'place-object',name:'Builder',desc:'Place 5 objects in the scene',icon:'🏗️',tier:1,count:0,target:5},
      {id:'export-scape',name:'World Exporter',desc:'Export your first .scape file',icon:'📦',tier:2},
      {id:'vr-enter',name:'Virtual Reality',desc:'Enter VR mode',icon:'🥽',tier:2},
      {id:'all-bots',name:'Full House',desc:'Interact with all 6 bots',icon:'🤖',tier:2,count:0,target:6},
      {id:'clean-slop',name:'Housekeeper',desc:'Clean AI slop from scene',icon:'🧹',tier:1},
      {id:'10-snapshots',name:'Historian',desc:'Take 10 scene snapshots',icon:'📸',tier:2,count:0,target:10},
      {id:'jellybean-install',name:'Jellybean Collector',desc:'Install 3 jellybeans on bots',icon:'🍬',tier:2,count:0,target:3},
      {id:'grant-gen',name:'Grant Writer',desc:'Generate a grant proposal',icon:'📜',tier:3},
      {id:'24h',name:'Marathon',desc:'Spend 24 minutes in-scape',icon:'⏱️',tier:3,count:0,target:1440},
      {id:'50-objects',name:'Architect',desc:'Scene has 50+ objects',icon:'🏛️',tier:3},
    ],

    init: function() {
      try { this._earned = JSON.parse(localStorage.getItem('scape-achievements') || '{}'); } catch(e) {}
    },

    progress: function(achId, amount) {
      var ach = this._definitions.find(function(a){return a.id===achId;});
      if (!ach || this._earned[achId]) return;
      
      ach.count = (ach.count || 0) + (amount || 1);
      if (ach.target && ach.count >= ach.target) {
        this.unlock(achId);
      }
      this._save();
    },

    unlock: function(achId) {
      if (this._earned[achId]) return;
      var ach = this._definitions.find(function(a){return a.id===achId;});
      if (!ach) return;
      
      this._earned[achId] = {unlockedAt: new Date().toISOString(), name:ach.name,icon:ach.icon,tier:ach.tier};
      this._save();

      // Show celebration
      if (window.showSaveToast) {
        window.showSaveToast(1,0,null,0);
        var t = document.getElementById('save-toast');
        if (t) t.innerHTML = '🏆 Achievement: <b>' + ach.icon + ' ' + ach.name + '</b> unlocked!';
      }
      console.log('[U2] Achievement unlocked:', ach.icon, ach.name);
    },

    getEarned: function() { return Object.keys(this._earned).length; },
    getTotal: function() { return this._definitions.length; },
    getAll: function() { return this._definitions.map(function(a){return Object.assign({},a,{earned:!!Achievements._earned[a.id]});}); },

    _save: function() {
      try { localStorage.setItem('scape-achievements', JSON.stringify(this._earned)); } catch(e) {}
    }
  };

  // ═══════════════════════════════════════════
  //  U3: PLAYER INVENTORY + TRADING
  // ═══════════════════════════════════════════
  var Inventory = {
    _items: [],
    _maxSlots: 20,

    init: function() {
      try { this._items = JSON.parse(localStorage.getItem('scape-inventory') || '[]'); } catch(e) {}
    },

    add: function(item) {
      if (this._items.length >= this._maxSlots) { console.warn('[U3] Inventory full'); return false; }
      item.id = 'inv-' + Date.now();
      item.acquired = new Date().toISOString();
      this._items.push(item);
      this._save();
      if (window.TaskBar) window.TaskBar.done('📦 ' + (item.name||'Item') + ' added to inventory');
      return true;
    },

    remove: function(id) {
      var idx = this._items.findIndex(function(i){return i.id===id;});
      if (idx < 0) return false;
      this._items.splice(idx, 1);
      this._save();
      return true;
    },

    trade: function(itemId, targetPlayer) {
      var item = this._items.find(function(i){return i.id===itemId;});
      if (!item) return false;
      // Send trade offer via WebSocket
      if (typeof socket !== 'undefined' && socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
          type:'trade-offer',
          from: localStorage.getItem('guest_name') || 'Player',
          to: targetPlayer,
          item: item
        }));
        this.remove(itemId);
        console.log('[U3] Trade offered:', item.name, '→', targetPlayer);
        return true;
      }
      return false;
    },

    getItems: function() { return this._items; },
    getCount: function() { return this._items.length; },

    _save: function() {
      try { localStorage.setItem('scape-inventory', JSON.stringify(this._items)); } catch(e) {}
    }
  };

  // ═══════════════════════════════════════════
  //  SKY + WEATHER PANEL
  // ═══════════════════════════════════════════
  function addSkyButton() {
    if (document.getElementById('sky-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'sky-btn';
    btn.textContent = '🌤️ Sky';
    btn.style.cssText = 
      'position:fixed;top:210px;right:12px;background:rgba(135,206,235,0.1);border:1px solid rgba(135,206,235,0.2);color:#87CEEB;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = toggleSkyPanel;
    document.body.appendChild(btn);
  }

  function toggleSkyPanel() {
    var existing = document.getElementById('sky-panel');
    if (existing) { existing.remove(); return; }

    var panel = document.createElement('div');
    panel.id = 'sky-panel';
    panel.className = 'scape-ui';
    panel.style.cssText = 
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:300px;' +
      'background:rgba(5,5,10,0.97);border:1px solid rgba(135,206,235,0.2);border-radius:12px;' +
      'padding:16px;z-index:99995;font-family:monospace;box-shadow:0 4px 32px rgba(0,0,0,0.8);';

    var t = SkySystem.getTimeString();
    panel.innerHTML = 
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
      '<span style="color:#87CEEB;font-size:14px;font-weight:600;">🌤️ Sky & Weather</span>' +
      '<button onclick="document.getElementById(\'sky-panel\').remove()" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button></div>' +
      '<div style="color:#87CEEB;font-size:24px;text-align:center;margin-bottom:8px;">' + t + '</div>' +
      '<input type="range" class="scape-slider" min="0" max="24" step="0.5" value="' + SkySystem._time + '" oninput="SkySystem.setTime(parseFloat(this.value));var p=document.getElementById(\'sky-time-display\');if(p)p.textContent=SkySystem.getTimeString();" style="margin-bottom:10px;">' +
      '<div id="sky-time-display" style="text-align:center;color:#87CEEB;font-size:10px;">' + t + '</div>' +
      '<div style="display:flex;gap:4px;margin-top:10px;">' +
      ['clear','rain','fog','storm'].map(function(w){return'<button class="scape-btn" style="flex:1;font-size:8px;'+(SkySystem._weather===w?'color:#87CEEB;outline-color:#87CEEB;':'')+'" onclick="SkySystem.setWeather(\''+w+'\');document.getElementById(\'sky-panel\').remove();toggleSkyPanel();">'+w+'</button>';}).join('') +
      '</div>';

    document.body.appendChild(panel);
    panel.addEventListener('click', function(e) { if (e.target === panel) panel.remove(); });
  }

  // ═══════════════════════════════════════════
  //  ACHIEVEMENTS + INVENTORY BUTTONS
  // ═══════════════════════════════════════════
  function addAchieveButton() {
    if (document.getElementById('achieve-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'achieve-btn';
    btn.textContent = '🏆 ' + Achievements.getEarned() + '/' + Achievements.getTotal();
    btn.style.cssText = 
      'position:fixed;top:210px;right:70px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);color:#d4af37;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = function() {
      var all = Achievements.getAll();
      var msg = '🏆 ACHIEVEMENTS (' + Achievements.getEarned() + '/' + Achievements.getTotal() + ')\n\n';
      all.forEach(function(a) {
        msg += (a.earned ? '✅' : '🔒') + ' ' + a.icon + ' ' + a.name + ' — ' + a.desc + '\n';
      });
      alert(msg);
    };
    document.body.appendChild(btn);
  }

  function addInventoryButton() {
    if (document.getElementById('inv-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'inv-btn';
    btn.textContent = '📦 ' + Inventory.getCount();
    btn.style.cssText = 
      'position:fixed;top:210px;right:160px;background:rgba(0,188,212,0.1);border:1px solid rgba(0,188,212,0.2);color:#00bcd4;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = function() {
      var items = Inventory.getItems();
      var msg = '📦 INVENTORY (' + items.length + '/' + Inventory._maxSlots + ')\n\n';
      if (items.length===0) msg += 'Empty. Right-click objects to add to inventory.';
      else items.forEach(function(i){msg+='📦 '+i.name+' ('+i.type+')\n';});
      alert(msg);
    };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  AUTO-ACHIEVEMENT TRACKING
  // ═══════════════════════════════════════════
  var _enterTracked = false;
  setInterval(function() {
    if (typeof currentRoomSlug !== 'undefined' && currentRoomSlug && !_enterTracked) {
      _enterTracked = true;
      Achievements.unlock('first-enter');
    }
    // Track time in scape
    if (typeof currentRoomSlug !== 'undefined' && currentRoomSlug) {
      Achievements.progress('24h', 1); // 1 second per interval = 24 min to unlock
    }
  }, 60000);

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  Achievements.init();
  Inventory.init();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      setTimeout(function() { if (typeof builderScene !== 'undefined' && builderScene) SkySystem.init(builderScene); }, 4000);
      setTimeout(addSkyButton, 6000);
      setTimeout(addAchieveButton, 6500);
      setTimeout(addInventoryButton, 7000);
    });
  } else {
    setTimeout(function() { if (typeof builderScene !== 'undefined' && builderScene) SkySystem.init(builderScene); }, 3000);
    setTimeout(addSkyButton, 5000);
    setTimeout(addAchieveButton, 5500);
    setTimeout(addInventoryButton, 6000);
  }

  // Register sky update
  setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && SkySystem._active) SkySystem.update(0.016);
  }, 1000);

  window.SkySystem = SkySystem;
  window.Achievements = Achievements;
  window.Inventory = Inventory;
  console.log('[U1-U3] Sky + Achievements + Inventory loaded');
})();
