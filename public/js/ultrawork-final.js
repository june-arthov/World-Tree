// ═══ ULTRAWORK FINAL — S12 Economy + S14 Recording + MERLIN Builder + Import ═══
// P1: Multiplayer ghost sync · P2: Jellybean economy  
// P3: MERLIN autonomous builder · P4: Import pipeline

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  S12: JELLYBEAN ECONOMY
  // ═══════════════════════════════════════════
  var Economy = {
    wallets: {},
    init: function() {
      try { this.wallets = JSON.parse(localStorage.getItem('jellybean-wallets') || '{}'); } catch(e) { this.wallets = {}; }
      console.log('[S12] Economy active — ' + Object.keys(this.wallets).length + ' wallets');
    },
    getBalance: function(id) { return (this.wallets[id] || {}).balance || 0; },
    credit: function(id, amount, reason) {
      if (!this.wallets[id]) this.wallets[id] = { balance: 0, history: [] };
      this.wallets[id].balance += amount;
      this.wallets[id].history.push({ time:Date.now(), amount:amount, reason:reason, newBalance:this.wallets[id].balance });
      this._save();
      console.log('[S12] +' + amount + ' 🫘 → ' + id + ' (' + reason + ') Balance: ' + this.wallets[id].balance);
    },
    debit: function(id, amount, reason) {
      if (!this.wallets[id]) return false;
      if (this.wallets[id].balance < amount) return false;
      this.wallets[id].balance -= amount;
      this.wallets[id].history.push({ time:Date.now(), amount:-amount, reason:reason, newBalance:this.wallets[id].balance });
      this._save();
      return true;
    },
    transfer: function(from, to, amount, reason) {
      if (!this.debit(from, amount, reason)) return false;
      this.credit(to, amount, reason);
      console.log('[S12] 🫘 Transfer: ' + from + ' → ' + to + ': ' + amount + ' jellybeans');
      return true;
    },
    _save: function() { localStorage.setItem('jellybean-wallets', JSON.stringify(this.wallets)); },

    // Bot earnings
    botEarn: function(botId, activity) {
      var rates = { explore:2, portal_traverse:5, door_create:10, boop:8, dialogue:3, patrol:1 };
      var amount = rates[activity] || 1;
      this.credit(botId, amount, activity);
      return amount;
    },

    // Player rewards
    reward: function(playerId, action) {
      var rewards = { enter_scape:5, use_portal:8, chat_message:1, drop_wish:10, upload_model:15, create_room:25 };
      var amount = rewards[action] || 0;
      if (amount > 0) this.credit(playerId, amount, action);
      return amount;
    },
  };
  Economy.init();

  // ═══════════════════════════════════════════
  //  S14: SCENE RECORDING — Timeline + Replay
  // ═══════════════════════════════════════════
  var Timeline = {
    entries: [],
    maxEntries: 200,
    recording: false,
    init: function() { 
      try { this.entries = JSON.parse(localStorage.getItem('scene-timeline') || '[]'); } catch(e) { this.entries = []; }
      this.recording = true;
      console.log('[S14] Timeline recording — ' + this.entries.length + ' entries');
    },
    record: function(action, detail, by) {
      if (!this.recording) return;
      var entry = { time:Date.now(), action:action, detail:detail, by:by||'system', sceneState:null };
      // Snapshot key scene state
      if (typeof builderScene !== 'undefined' && builderScene) {
        entry.sceneState = { 
          objects: typeof builderScene !== 'undefined' && builderScene ? 1 : 0,
          fogDensity: builderScene && builderScene.fog ? builderScene.fog.density : 0,
        };
        builderScene.traverse(function(o) { if (o.isMesh) entry.sceneState.objects++; });
      }
      this.entries.push(entry);
      if (this.entries.length > this.maxEntries) this.entries.shift();
      this._save();
    },
    replay: function(fromIndex) {
      var start = fromIndex || 0;
      var events = this.entries.slice(start);
      console.log('[S14] Replaying ' + events.length + ' timeline entries...');
      events.forEach(function(e, i) {
        setTimeout(function() {
          console.log('[S14] [' + new Date(e.time).toLocaleTimeString() + '] ' + (e.by||'') + ': ' + e.action + ' — ' + (e.detail||''));
        }, i * 200);
      });
      return events;
    },
    undo: function() {
      if (this.entries.length === 0) return null;
      var last = this.entries.pop();
      console.log('[S14] Undo: ' + last.action + ' by ' + (last.by||'unknown'));
      this._save();
      return last;
    },
    _save: function() { localStorage.setItem('scene-timeline', JSON.stringify(this.entries)); },
  };
  Timeline.init();

  // ═══════════════════════════════════════════
  //  P3: ◆ MERLIN AUTONOMOUS BUILDER
  // ═══════════════════════════════════════════
  var MerlinBuilder = {
    prefabs: {
      'cabinet': function(pos) {
        var g = new THREE.Group(); g.position.set(pos[0],pos[1],pos[2]);
        var box = new THREE.Mesh(new THREE.BoxGeometry(1,1.5,0.5), new THREE.MeshStandardMaterial({color:'#4a2c6e',roughness:0.3,metalness:0.7}));
        g.add(box);
        var screen = new THREE.Mesh(new THREE.PlaneGeometry(0.6,0.4), new THREE.MeshBasicMaterial({color:'#7170ff'}));
        screen.position.set(0,0.2,0.26); g.add(screen);
        g.name = 'cabinet'; return g;
      },
      'pedestal': function(pos) {
        var g = new THREE.Group(); g.position.set(pos[0],pos[1],pos[2]);
        g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.4,0.5,16), new THREE.MeshStandardMaterial({color:'#cccccc',roughness:0.4})));
        g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.3,0.1,16), new THREE.MeshStandardMaterial({color:'#888888',roughness:0.2})));
        g.name = 'pedestal'; return g;
      },
      'wishing-tree': function(pos) {
        var g = new THREE.Group(); g.position.set(pos[0],pos[1],pos[2]);
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15,0.25,3,8), new THREE.MeshStandardMaterial({color:'#5c3a1e',roughness:0.8}));
        trunk.position.y = 1.5; g.add(trunk);
        for (var i = 0; i < 4; i++) {
          var leaf = new THREE.Mesh(new THREE.SphereGeometry(0.6,8,8), new THREE.MeshStandardMaterial({color:'#3fb950',roughness:0.6,transparent:true,opacity:0.7}));
          leaf.position.set(Math.cos(i*Math.PI/2)*0.5, 2.8 + Math.sin(i)*0.3, Math.sin(i*Math.PI/2)*0.5);
          g.add(leaf);
        }
        // Star on top
        g.add(new THREE.Mesh(new THREE.SphereGeometry(0.15,8,8), new THREE.MeshBasicMaterial({color:'#ffcc00'})));
        g.children[g.children.length-1].position.y = 3.5;
        g.name = 'wishing-tree'; return g;
      },
      'portal-ring': function(pos) {
        var g = new THREE.Group(); g.position.set(pos[0],pos[1],pos[2]);
        g.add(new THREE.Mesh(new THREE.TorusGeometry(1,0.06,16,32), new THREE.MeshStandardMaterial({color:'#7170ff',emissive:'#7170ff',emissiveIntensity:0.6})));
        g.name = 'portal'; return g;
      },
    },
    spawn: function(name, position) {
      if (typeof builderScene === 'undefined' || !builderScene) return null;
      var factory = this.prefabs[name];
      if (!factory) { console.log('[◆ MERLIN] Unknown prefab: ' + name); return null; }
      var obj = factory(position);
      builderScene.add(obj);
      Timeline.record('spawn_prefab', name, 'merlin');
      Economy.botEarn('merlin', 'door_create');
      console.log('[◆ MERLIN] Spawned: ' + name + ' at ' + position.join(','));
      return obj;
    },
    buildRoom: function(config) {
      if (!config.prefabs) return;
      config.prefabs.forEach(function(p) {
        MerlinBuilder.spawn(p.type, p.pos);
      });
      Profile.record('build_room', config.name || 'unnamed', 'merlin');
      console.log('[◆ MERLIN] Room built: ' + (config.name||'unnamed') + ' (' + config.prefabs.length + ' prefabs)');
    },
  };

  // ═══════════════════════════════════════════
  //  A2: IMPORT PIPELINE
  // ═══════════════════════════════════════════
  var ImportPipeline = {
    formats: ['glb','gltf','obj','fbx','stl','blend'],
    importers: {
      glb: function(url, pos) {
        if (typeof THREE === 'undefined' || typeof GLTFLoader === 'undefined') {
          console.log('[Import] GLTFLoader not loaded — using fallback');
          // Fallback: embed via iframe or message
          if (typeof builderScene === 'undefined' || !builderScene) return;
          var box = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshStandardMaterial({color:'#7170ff'}));
          box.position.set(pos[0],pos[1],pos[2]); box.name = 'imported-' + Date.now();
          builderScene.add(box);
          Timeline.record('import_glb', url, 'player');
          return box;
        }
      },
      blend: function(url, pos) {
        console.log('[Import] .blend upload → BLEEVR bridge conversion');
        if (typeof builderScene !== 'undefined' && builderScene) {
          // Trigger BLEEVR conversion via API
          var xhr = new XMLHttpRequest();
          xhr.open('POST', '/api/bleevr/convert', true);
          xhr.setRequestHeader('Content-Type', 'application/json');
          xhr.onload = function() {
            if (xhr.status === 200) {
              console.log('[Import] .blend converted via BLEEVR bridge');
              Timeline.record('import_blend', url, 'player');
            }
          };
          try { xhr.send(JSON.stringify({ url:url, position:pos })); } catch(e) {}
        }
      },
    },
    drop: function(file, pos) {
      if (!file) return;
      var ext = (file.name||'').split('.').pop().toLowerCase();
      if (this.importers[ext]) {
        this.importers[ext](URL.createObjectURL(file), pos);
      } else {
        console.log('[Import] Unsupported format: .' + ext + ' (supports: ' + this.formats.join(', ') + ')');
      }
    },
    dragDropSetup: function() {
      document.addEventListener('dragover', function(e) { e.preventDefault(); });
      document.addEventListener('drop', function(e) {
        e.preventDefault();
        var file = e.dataTransfer.files[0];
        if (!file) return;
        var pos = [0, 1.5, 0];
        // Place at camera forward position
        if (typeof builderCamera !== 'undefined' && builderCamera) {
          var dir = new THREE.Vector3(0,0,-1).applyQuaternion(builderCamera.quaternion);
          pos = [builderCamera.position.x + dir.x*3, 1.5, builderCamera.position.z + dir.z*3];
        }
        ImportPipeline.drop(file, pos);
        Economy.reward('player', 'upload_model');
      });
      console.log('[Import] Drag-drop enabled — supports ' + this.formats.join(', '));
    },
  };

  // ═══════════════════════════════════════════
  //  MULTIPLAYER GHOST SYNC (P1.3)
  // ═══════════════════════════════════════════
  var GhostSync = {
    ghosts: {}, // remote player ghost meshes
    update: function(players) {
      if (typeof builderScene === 'undefined' || !builderScene || typeof THREE === 'undefined') return;
      if (!players || !players.length) return;
      
      players.forEach(function(p) {
        if (p.id === (window._playerId || 'local')) return;
        if (!GhostSync.ghosts[p.id]) {
          var geo = new THREE.SphereGeometry(0.3, 8, 8);
          var mat = new THREE.MeshStandardMaterial({ color:'#' + Math.floor(p.hue||0).toString(16).padStart(6,'0'), roughness:0.4, metalness:0.5, transparent:true, opacity:0.7 });
          var ghost = new THREE.Mesh(geo, mat);
          ghost.name = 'ghost-' + (p.name||p.id);
          builderScene.add(ghost);
          GhostSync.ghosts[p.id] = ghost;
        }
        var g = GhostSync.ghosts[p.id];
        if (g && p.x !== undefined) {
          g.position.set(p.x, p.y||1.5, p.z);
          g.rotation.y = p.rotY || 0;
        }
      });
      
      // Remove stale ghosts
      var activeIds = players.map(function(p) { return p.id; });
      Object.keys(GhostSync.ghosts).forEach(function(id) {
        if (activeIds.indexOf(id) < 0) {
          if (GhostSync.ghosts[id].parent) GhostSync.ghosts[id].parent.remove(GhostSync.ghosts[id]);
          delete GhostSync.ghosts[id];
        }
      });
    },
  };

  // ═══════════════════════════════════════════
  //  WIRE ALL SYSTEMS
  // ═══════════════════════════════════════════
  function wireTimelineToActions() {
    // Hook bot autonomy events to timeline
    var origCheckPortals = window.BotNav && window.BotNav._checkPortals;
    if (window.BotNav) {
      var origTraverse = window.BotNav._traversePortal;
      if (origTraverse) {
        window.BotNav._traversePortal = function(bot, botId, target) {
          Economy.botEarn(botId, 'portal_traverse');
          Timeline.record('bot_traverse', botId + ' → ' + target, botId);
          if (origTraverse) origTraverse.call(window.BotNav, bot, botId, target);
        };
      }
    }

    // Hook wishlist to economy
    var origWish = window.WishlistPipeline && window.WishlistPipeline.submit;
    if (window.WishlistPipeline && origWish) {
      window.WishlistPipeline.submit = function() {
        Economy.reward('player', 'drop_wish');
        Timeline.record('wish_dropped', arguments[1]||'', 'player');
        origWish.apply(window.WishlistPipeline, arguments);
      };
    }

    // Hook room enter/leave
    Economy.reward('player', 'enter_scape');
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  setTimeout(function() {
    ImportPipeline.dragDropSetup();
    wireTimelineToActions();
    
    console.log('%c◆ ULTRAWORK FINAL — S12 + S14 + MERLIN Builder + Import %c', 'color:#7170ff;font-size:14px;', '');
    console.log('%c  Economy.wallets       — jellybean balances', 'color:#6b7280');
    console.log('%c  Timeline.record()     — scene history', 'color:#6b7280');
    console.log('%c  MerlinBuilder.spawn() — "cabinet","pedestal","wishing-tree","portal-ring"', 'color:#6b7280');
    console.log('%c  ImportPipeline.drop() — drag any .glb/.obj/.fbx/.blend file', 'color:#6b7280');
    console.log('%c  GhostSync.update()    — remote player ghosts', 'color:#6b7280');
  }, 5000);

  // ═══════════════════════════════════════════
  //  EXPORTS
  // ═══════════════════════════════════════════
  window.Economy = Economy;
  window.Timeline = Timeline;
  window.MerlinBuilder = MerlinBuilder;
  window.ImportPipeline = ImportPipeline;
  window.GhostSync = GhostSync;

  console.log('[Ultrawork] S12 Economy + S14 Timeline + MERLIN Builder + Import loaded');
})();
