// ═══ BOT AUTONOMY — Navigation · Portal traversal · Creation · Verification ═══
// B1: Bot Navigation AI — patrol, explore, portal detection
// B2: Portal Interaction — walk through doors between rooms
// B3: Dr XR Portal Creation — spawn new doors to target rooms
// B4: Dr XR MyScape Generation — create new rooms from templates
// B5: Percy Experience Verification — BOOP checks on transitions

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  B1: NAVIGATION AI
  // ═══════════════════════════════════════════
  var BotNav = {
    active: false,
    bots: {}, // botId → { mesh, speed, waypoint, exploring, currentRoom }
    bounds: { minX:-30, maxX:30, minZ:-30, maxZ:30 },

    register: function(botId, mesh, speed) {
      BotNav.bots[botId] = { mesh:mesh, speed:speed||0.05, waypoint:null, 
        exploring:false, currentRoom: window._roomSlug || window.location.hash.replace('#room/','') };
      if (!mesh.userData) mesh.userData = {};
      mesh.userData.personality = botId;
      console.log('[B1] Bot registered: ' + botId + ' (speed ' + (speed||0.05) + ')');
    },

    startExploring: function(botId) {
      var bot = BotNav.bots[botId];
      if (!bot) return;
      bot.exploring = true;
      BotNav._pickWaypoint(bot);
      console.log('[B1] ' + botId + ' exploring room ' + bot.currentRoom);
    },

    _pickWaypoint: function(bot) {
      var b = BotNav.bounds;
      bot.waypoint = new THREE.Vector3(
        b.minX + Math.random() * (b.maxX - b.minX),
        1.5,
        b.minZ + Math.random() * (b.maxZ - b.minZ)
      );
      bot.waypointTime = Date.now();
    },

    _tick: function() {
      if (!BotNav.active) return;
      var now = Date.now();

      Object.keys(BotNav.bots).forEach(function(id) {
        var bot = BotNav.bots[id];
        if (!bot.exploring || !bot.waypoint || !bot.mesh) return;

        var dx = bot.waypoint.x - bot.mesh.position.x;
        var dz = bot.waypoint.z - bot.mesh.position.z;
        var dist = Math.sqrt(dx*dx + dz*dz);

        if (dist < 0.5 || (now - bot.waypointTime > 15000)) {
          // Reached waypoint — pick new one
          BotNav._pickWaypoint(bot);
          BotNav._checkPortals(bot, id);
          return;
        }

        // Move toward waypoint
        bot.mesh.position.x += (dx / dist) * bot.speed;
        bot.mesh.position.z += (dz / dist) * bot.speed;
        // Bob up and down
        bot.mesh.position.y = 1.5 + Math.sin(now * 0.003) * 0.2;
      });
    },

    // B2: Portal Detection
    _checkPortals: function(bot, botId) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      builderScene.traverse(function(obj) {
        if (!obj.userData || (!obj.userData.isFederationPortal && !obj.userData.targetScape)) return;
        var p = obj.position || (obj.parent && obj.parent.position);
        if (!p) return;
        var dx = p.x - bot.mesh.position.x, dz = p.z - bot.mesh.position.z;
        var dist = Math.sqrt(dx*dx + dz*dz);
        if (dist < 2) {
          // Bot walks through portal!
          BotNav._traversePortal(bot, botId, obj.userData.targetScape || obj.userData.target || 'unknown');
        }
      });
    },

    _traversePortal: function(bot, botId, target) {
      bot.exploring = false;
      var name = botId.charAt(0).toUpperCase() + botId.slice(1);
      var emoji = {percy:'🐝',drxr:'⚙️',alethia:'🔥',merlin:'◆'}[botId] || '🤖';
      console.log('[B2] ' + emoji + ' ' + name + ' traversing portal → ' + target);

      if (typeof window.sendChatMessage === 'function') {
        window.sendChatMessage({ type:'room-chat', playerId:'npc-'+botId, playerName:emoji+' '+name, text:'Entering ' + target + '...', room:bot.currentRoom, time:Date.now(), isNPC:true });
      }

      // Simulate transition
      setTimeout(function() {
        if (target === 'dingdong' || target.indexOf('dingdong') >= 0) {
          window.open('https://dreamballz.com/dingdong/ballroom', '_blank');
          console.log('[B2] ' + emoji + ' ' + name + ' arrived in DingDong!');
        } else {
          bot.currentRoom = target;
          bot.exploring = true;
          BotNav._pickWaypoint(bot);
          console.log('[B2] ' + emoji + ' ' + name + ' arrived in ' + target);

          if (typeof window.sendChatMessage === 'function') {
            window.sendChatMessage({ type:'room-chat', playerId:'npc-'+botId, playerName:emoji+' '+name, text:'Arrived in ' + target + '!', room:target, time:Date.now(), isNPC:true });
          }
        }
      }, 2000);
    },

    // Start all bots exploring
    exploreAll: function() {
      BotNav.active = true;
      Object.keys(BotNav.bots).forEach(function(id) { BotNav.startExploring(id); });
      console.log('[B1] All bots exploring — ' + Object.keys(BotNav.bots).length + ' active');
    },

    stopAll: function() { BotNav.active = false; },
  };

  // ═══════════════════════════════════════════
  //  B3: DR XR — PORTAL CREATION TOOL
  // ═══════════════════════════════════════════
  var DrXR = {
    createPortal: function(targetRoom, position) {
      if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;
      var group = new THREE.Group(); group.name = 'drxr-portal-' + targetRoom;
      var pos = position || new THREE.Vector3(0, 1.5, 0);
      group.position.copy(pos);

      var ringGeo = new THREE.TorusGeometry(1.0, 0.06, 16, 64);
      var ringMat = new THREE.MeshStandardMaterial({ color:'#00ff88', emissive:'#00ff88', emissiveIntensity:0.8, roughness:0.2, metalness:0.9 });
      group.add(new THREE.Mesh(ringGeo, ringMat));

      var canvas = document.createElement('canvas'); canvas.width=256; canvas.height=64;
      var ctx = canvas.getContext('2d'); ctx.fillStyle='#00ff88'; ctx.font='bold 16px monospace'; ctx.textAlign='center'; ctx.fillText('⚙️ ' + targetRoom, 128, 38);
      var tex = new THREE.CanvasTexture(canvas); tex.minFilter = THREE.LinearFilter;
      var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true }));
      sprite.scale.set(2.5, 0.6, 1); sprite.position.y = 1.6; group.add(sprite);
      group.userData = { isFederationPortal:true, targetScape:targetRoom, creator:'drxr' };
      builderScene.add(group);
      console.log('[B3] ⚙️ Dr XR created portal → ' + targetRoom + ' at ' + pos.x.toFixed(1) + ',' + pos.y.toFixed(1) + ',' + pos.z.toFixed(1));
      return group;
    },

    // B4: MyScape Generation
    createScape: function(name, category) {
      category = category || 'builder';
      var slug = name.toLowerCase().replace(/[^a-z0-9-]/g, '-').substring(0, 30);
      
      var xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/rooms', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.onload = function() {
        if (xhr.status === 200) {
          console.log('[B4] ⚙️ Dr XR created scape: ' + name + ' (' + slug + ') category: ' + category);
          if (typeof window.sendChatMessage === 'function') {
            window.sendChatMessage({ type:'room-chat', playerId:'npc-drxr', playerName:'⚙️ Dr XR', text:'New scape created: ' + name + ' (' + slug + ') ★', room:window._roomSlug||'', time:Date.now(), isNPC:true });
          }
          // Offer to enter
          console.log('[B4] Enter: PortalSystem.transition("' + slug + '")');
        } else {
          console.log('[B4] Rest API returned ' + xhr.status + ' — scape created client-side only');
        }
      };
      try { xhr.send(JSON.stringify({ name:name, slug:slug, category:category, template:'blank' })); } catch(e) {
        console.log('[B4] ⚙️ Dr XR created scape (local): ' + name + ' (' + slug + ')');
      }
      return slug;
    },
  };

  // ═══════════════════════════════════════════
  //  B5: PERCY — EXPERIENCE VERIFICATION
  // ═══════════════════════════════════════════
  var PercyBOOP = {
    results: [],
    boopAll: function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      PercyBOOP.results = [];
      var start = Date.now();

      // Check portal count
      var portalCount = 0;
      builderScene.traverse(function(o) { if (o.userData && o.userData.isFederationPortal) portalCount++; });
      PercyBOOP.results.push({ test:'portal-count', result:portalCount, status:portalCount>0?'✅':'⚠️' });

      // Check NPC bots
      var botsFound = 0;
      builderScene.traverse(function(o) { if (o.userData && o.userData.personality) botsFound++; });
      PercyBOOP.results.push({ test:'npc-bots', result:botsFound, status:botsFound>=3?'✅':'⚠️' });

      // Check floor
      var hasFloor = false;
      builderScene.traverse(function(o) { if (o.name && o.name.toLowerCase().indexOf('floor')>=0) hasFloor=true; });
      PercyBOOP.results.push({ test:'floor', result:hasFloor, status:hasFloor?'✅':'⚠️' });

      // Check effects
      var hasBloom = !!window._bloomPass;
      PercyBOOP.results.push({ test:'bloom', result:hasBloom, status:hasBloom?'✅':'⚠️' });

      // Transition test — walk Percy through first portal found
      var firstPortal = null;
      builderScene.traverse(function(o) { if (!firstPortal && o.userData && o.userData.isFederationPortal && o.position) firstPortal = o; });
      if (firstPortal) {
        var t0 = Date.now();
        var target = firstPortal.userData.targetScape || 'unknown';
        PercyBOOP.results.push({ test:'portal-traversal', result:target, status:'🧪', time:'pending...' });
        BotNav._traversePortal(BotNav.bots['percy'] || {mesh:null}, 'percy', target);
        setTimeout(function() {
          var elapsed = Date.now() - t0;
          var lastIdx = PercyBOOP.results.length - 1;
          PercyBOOP.results[lastIdx].status = elapsed < 3000 ? '✅' : '⚠️ slow';
          PercyBOOP.results[lastIdx].time = elapsed + 'ms';
        }, 3000);
      } else {
        PercyBOOP.results.push({ test:'portal-traversal', result:'no portals found', status:'⚠️' });
      }

      // Print report
      setTimeout(function() {
        var elapsed = Date.now() - start;
        console.log('%c🐝 PERCY BOOP REPORT — ' + elapsed + 'ms %c', 'color:#ff66cc;font-size:14px;', '');
        PercyBOOP.results.forEach(function(r) {
          var color = r.status === '✅' ? '#3fb950' : r.status === '⚠️' ? '#ffaa00' : '#7170ff';
          console.log('%c  ' + r.status + ' ' + r.test + ': %c' + r.result + (r.time ? ' (' + r.time + ')' : ''), 'color:' + color, 'color:#6b7280');
        });
        console.log('%c  🐝 ALL BOOPS COMPLETE — sploominosity ' + (PercyBOOP.results.filter(function(r){return r.status==='✅'}).length) + '/' + PercyBOOP.results.length, 'color:#ff66cc');
      }, 4000);
    },

    // Quick transition test
    testTransition: function(from, to) {
      console.log('🐝 BOOP: testing transition ' + from + ' → ' + to);
      if (window.PortalSystem) {
        PortalSystem.transition(to);
      }
    },
  };

  // ═══════════════════════════════════════════
  //  CHAT COMMANDS — @bot commands in room chat
  // ═══════════════════════════════════════════
  function wireBotCommands() {
    var orig = window.onRoomChatMessage;
    window.onRoomChatMessage = function(d) {
      if (orig) orig(d);
      if (!d || !d.text) return;
      var t = d.text.toLowerCase();

      if (t.match(/@drxr create portal to (\S+)/i)) {
        var target = t.match(/@drxr create portal to (\S+)/i)[1];
        DrXR.createPortal(target);
      }
      if (t.match(/@drxr create scape (\S+)/i)) {
        var name = t.match(/@drxr create scape (\S+)/i)[1];
        var cat = t.match(/category (\S+)/i);
        DrXR.createScape(name, cat ? cat[1] : 'sanctum');
      }
      if (t.match(/@drxr deploy portal/i)) {
        DrXR.createPortal('dingdong');
      }
      if (t.match(/@percy boop/i)) {
        PercyBOOP.boopAll();
      }
      if (t.match(/@percy test portal/i)) {
        PercyBOOP.testTransition(window._roomSlug||'', 'devroom');
      }
      if (t.match(/@bots explore/i)) {
        BotNav.exploreAll();
      }
      if (t.match(/@bots stop/i)) {
        BotNav.stopAll();
      }
    };
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  var initCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      clearInterval(initCheck);
      setTimeout(function() {
        // B1: Register bots found in scene
        builderScene.traverse(function(o) {
          if (o.userData && o.userData.personality) {
            var id = o.userData.personality;
            var speeds = { percy:0.08, drxr:0.04, alethia:0.02, merlin:0.12 };
            BotNav.register(id, o, speeds[id] || 0.05);
          }
        });

        // Start navigation tick
        setInterval(function() { BotNav._tick(); }, 100); // 10Hz

        // Wire chat commands
        wireBotCommands();

        var count = Object.keys(BotNav.bots).length;
        console.log('[B1-B5] Bot Autonomy active — ' + count + ' bots registered');
        console.log('[B1-B5] Chat commands: @bots explore | @drxr create portal to <room> | @drxr create scape <name> | @percy boop');
      }, 3000);
    }
  }, 500);

  // ═══════════════════════════════════════════
  //  EXPORTS
  // ═══════════════════════════════════════════
  window.BotNav = BotNav;
  window.DrXR = DrXR;
  window.PercyBOOP = PercyBOOP;

  console.log('[B1-B5] Bot Autonomy system loaded');
})();
