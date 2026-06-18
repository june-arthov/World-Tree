// ═══ U4-U6: ANIMATION + TERRAIN + SOCIAL ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  U4: KEYFRAME ANIMATION EDITOR
  // ═══════════════════════════════════════════
  var AnimEditor = {
    _animations: {},
    _playing: {},
    _keyframes: {},

    // Create animation for an object
    create: function(objectId, name) {
      var anim = {
        id: 'anim-' + Date.now(),
        name: name || 'Animation',
        objectId: objectId,
        keyframes: [],
        duration: 2,
        loop: true,
        created: new Date().toISOString()
      };
      if (!this._animations[objectId]) this._animations[objectId] = [];
      this._animations[objectId].push(anim);
      this._save();
      console.log('[U4] Animation created:', name);
      return anim;
    },

    // Add keyframe at current object state
    addKeyframe: function(objectId, animId, time) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var obj = null;
      builderScene.traverse(function(o) { if (o.uuid === objectId || o.name === objectId) obj = o; });
      if (!obj) return;

      var anims = this._animations[objectId];
      if (!anims) return;
      var anim = anims.find(function(a){return a.id===animId;});
      if (!anim) return;

      anim.keyframes.push({
        time: time || anim.keyframes.length * 0.5,
        position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
        rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
        scale: { x: obj.scale.x, y: obj.scale.y, z: obj.scale.z }
      });
      anim.keyframes.sort(function(a,b){return a.time - b.time;});
      anim.duration = anim.keyframes[anim.keyframes.length-1].time + 0.5;
      this._save();
      console.log('[U4] Keyframe added at', anim.keyframes[anim.keyframes.length-1].time + 's');
    },

    // Play animation
    play: function(objectId, animId) {
      var anim = this._find(objectId, animId);
      if (!anim) return;

      this._playing[objectId] = { anim: anim, startTime: performance.now(), elapsed: 0 };
      console.log('[U4] Playing:', anim.name);
    },

    stop: function(objectId) {
      delete this._playing[objectId];
    },

    update: function() {
      var self = this;
      Object.keys(this._playing).forEach(function(objectId) {
        var state = self._playing[objectId];
        if (!state) return;
        state.elapsed = (performance.now() - state.startTime) / 1000;

        var anim = state.anim;
        if (state.elapsed >= anim.duration) {
          if (anim.loop) state.startTime = performance.now();
          else { delete self._playing[objectId]; return; }
        }

        // Find surrounding keyframes
        var kfs = anim.keyframes;
        if (kfs.length < 2) return;
        var t = state.elapsed % anim.duration;
        var k1 = kfs[0], k2 = kfs[kfs.length-1];
        for (var i = 0; i < kfs.length-1; i++) {
          if (t >= kfs[i].time && t <= kfs[i+1].time) { k1 = kfs[i]; k2 = kfs[i+1]; break; }
        }
        var blend = (k2.time - k1.time) > 0 ? (t - k1.time) / (k2.time - k1.time) : 0;

        // Apply to object
        if (typeof builderScene !== 'undefined' && builderScene) {
          builderScene.traverse(function(o) {
            if (o.uuid === objectId || o.name === objectId) {
              o.position.lerpVectors(
                new THREE.Vector3(k1.position.x,k1.position.y,k1.position.z),
                new THREE.Vector3(k2.position.x,k2.position.y,k2.position.z), blend);
            }
          });
        }
      });
    },

    _find: function(objectId, animId) {
      var anims = this._animations[objectId];
      if (!anims) return null;
      return anims.find(function(a){return a.id===animId;}) || anims[0];
    },

    _save: function() {
      try { localStorage.setItem('scape-animations', JSON.stringify(this._animations)); } catch(e) {}
    },

    load: function() {
      try { this._animations = JSON.parse(localStorage.getItem('scape-animations') || '{}'); } catch(e) {}
    }
  };

  // ═══════════════════════════════════════════
  //  U5: PROCEDURAL TERRAIN GENERATOR
  // ═══════════════════════════════════════════
  var TerrainGen = {
    generate: function(opts) {
      if (typeof builderScene === 'undefined' || !builderScene || typeof THREE === 'undefined') return null;
      opts = opts || {};
      var width = opts.width || 20;
      var depth = opts.depth || 20;
      var segments = opts.segments || 50;
      var height = opts.height || 3;

      var geo = new THREE.PlaneGeometry(width, depth, segments, segments);
      geo.rotateX(-Math.PI / 2);
      
      var positions = geo.attributes.position.array;
      for (var i = 0; i < positions.length; i += 3) {
        var x = positions[i], z = positions[i+2];
        // Simple Perlin-like noise using sine waves
        var y = Math.sin(x * 0.5) * Math.cos(z * 0.7) * height * 0.5 +
                Math.sin(x * 1.3 + z * 0.8) * height * 0.3 +
                Math.cos(x * 2.1 - z * 0.4) * height * 0.2;
        if (opts.flat) y = 0;
        if (opts.mountains) y = Math.abs(y) * 2;
        positions[i+1] = y;
      }
      geo.computeVertexNormals();

      var mat = new THREE.MeshStandardMaterial({
        color: opts.color || 0x4a7c3f,
        roughness: 0.8,
        metalness: 0.0,
        flatShading: opts.flatShading || false
      });

      var terrain = new THREE.Mesh(geo, mat);
      terrain.name = 'Procedural Terrain';
      terrain.userData = { isTerrain: true, walkable: true };
      builderScene.add(terrain);

      if (window.TaskBar) window.TaskBar.done('Terrain generated: ' + width + '×' + depth + 'm');
      console.log('[U5] Terrain generated');
      return terrain;
    }
  };

  // ═══════════════════════════════════════════
  //  U6: SOCIAL — Friends + DMs + Profiles
  // ═══════════════════════════════════════════
  var Social = {
    _friends: [],
    _dms: {},
    _profile: {},

    init: function() {
      try { this._friends = JSON.parse(localStorage.getItem('scape-friends') || '[]'); } catch(e) {}
      try { this._dms = JSON.parse(localStorage.getItem('scape-dms') || '{}'); } catch(e) {}
      try { this._profile = JSON.parse(localStorage.getItem('scape-profile') || '{}'); } catch(e) {}
      
      // Default profile
      if (!this._profile.name) {
        this._profile = {
          name: localStorage.getItem('guest_name') || 'Explorer',
          title: 'Newcomer',
          bio: '',
          joinedAt: new Date().toISOString(),
          scapesVisited: 1,
          achievements: 0
        };
      }
      this._saveProfile();
    },

    addFriend: function(playerName) {
      if (this._friends.indexOf(playerName) >= 0) return false;
      this._friends.push(playerName);
      this._save();
      console.log('[U6] Friend added:', playerName);
      return true;
    },

    sendDM: function(friend, message) {
      if (!this._dms[friend]) this._dms[friend] = [];
      this._dms[friend].push({
        from: 'me',
        text: message,
        time: new Date().toISOString()
      });
      this._saveDMs();
      
      // Try to send via WebSocket
      if (typeof socket !== 'undefined' && socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({type:'dm',to:friend,text:message,from:this._profile.name}));
      }
      return true;
    },

    receiveDM: function(from, message) {
      if (!this._dms[from]) this._dms[from] = [];
      this._dms[from].push({from:from,text:message,time:new Date().toISOString(),read:false});
      this._saveDMs();
      if (window.TaskBar) window.TaskBar.doing('💬 DM from ' + from + ': ' + message.slice(0,30));
    },

    getProfile: function() { return this._profile; },
    getFriends: function() { return this._friends; },
    getDMs: function(friend) { return this._dms[friend] || []; },

    updateProfile: function(key, value) {
      this._profile[key] = value;
      this._saveProfile();
    },

    _save: function() { try { localStorage.setItem('scape-friends', JSON.stringify(this._friends)); } catch(e) {} },
    _saveDMs: function() { try { localStorage.setItem('scape-dms', JSON.stringify(this._dms)); } catch(e) {} },
    _saveProfile: function() { try { localStorage.setItem('scape-profile', JSON.stringify(this._profile)); } catch(e) {} }
  };

  // ═══════════════════════════════════════════
  //  BUTTONS
  // ═══════════════════════════════════════════
  function addSocialButton() {
    if (document.getElementById('social-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'social-btn';
    btn.textContent = '👥 Social';
    btn.style.cssText = 
      'position:fixed;top:250px;right:12px;background:rgba(176,136,255,0.1);border:1px solid rgba(176,136,255,0.2);color:#b388ff;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = function() {
      var p = Social.getProfile();
      var f = Social.getFriends();
      var msg = '👤 PROFILE: ' + p.name + '\nTitle: ' + p.title + '\n\n' +
        '👥 FRIENDS (' + f.length + '):\n' + (f.length?f.join('\n'):'No friends yet') + '\n\n' +
        'Use: Social.addFriend("name") to add\nSocial.sendDM("name","message") to DM';
      alert(msg);
    };
    document.body.appendChild(btn);
  }

  function addTerrainButton() {
    if (document.getElementById('terrain-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'terrain-btn';
    btn.textContent = '⛰️ Terra';
    btn.style.cssText = 
      'position:fixed;top:250px;right:80px;background:rgba(74,124,63,0.1);border:1px solid rgba(74,124,63,0.2);color:#4a7c3f;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = function() {
      var type = confirm('Mountains? (OK=Mountains, Cancel=Hills)');
      TerrainGen.generate({mountains:type,height:type?5:2,segments:type?60:30});
    };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  AnimEditor.load();
  Social.init();

  // Animation update loop
  setInterval(function() { AnimEditor.update(); }, 33); // ~30fps

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      setTimeout(addSocialButton, 7500);
      setTimeout(addTerrainButton, 8000);
    });
  } else {
    setTimeout(addSocialButton, 6500);
    setTimeout(addTerrainButton, 7000);
  }

  window.AnimEditor = AnimEditor;
  window.TerrainGen = TerrainGen;
  window.Social = Social;
  console.log('[U4-U6] Animation + Terrain + Social loaded');
})();
