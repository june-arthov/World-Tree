// ═══ CROSS-WORLD BOT EXPANSION — DingAverse + DongIverse + MERLIN ═══
// P1: All 6 worlds registered · P2: Portal graph database
// P3: Bot route planning · P4: Door creation between any worlds
// P5: Percy nectar map · ◆ MERLIN teleportation between worlds

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  P1: WORLD REGISTRY — all 6 reachable worlds
  // ═══════════════════════════════════════════
  var WORLDS = {
    'sovrians-box-room': { name:'Sovrian Box',    type:'scape',    emoji:'🌌', color:'#7c3aed', url:'https://dreamballz.com/#room/sovrians-box-room' },
    'devroom':           { name:'Dev Room',        type:'scape',    emoji:'🏗', color:'#3fb950', url:'https://dreamballz.com/#room/devroom' },
    'my-awsome-room':    { name:'Awesome Room',    type:'scape',    emoji:'✨', color:'#ffaa00', url:'https://dreamballz.com/#room/my-awsome-room' },
    'dingaverse':        { name:'DingAverse',      type:'dingdong', emoji:'🌐', color:'#60d0ff', url:'https://dreamballz.com/dingdong/dingaverse-scene' },
    'dongiverse':        { name:'DongIverse',      type:'dingdong', emoji:'🌑', color:'#ff44aa', url:'https://dreamballz.com/dingdong/dongiverse-scene' },
    'ballroomxr':        { name:'BallroomXR',      type:'dingdong', emoji:'🏛', color:'#7170ff', url:'https://dreamballz.com/dingdong/ballroomxr' },
    'ballroom':          { name:'Ballroom',        type:'dingdong', emoji:'🏛', color:'#7170ff', url:'https://dreamballz.com/dingdong/ballroom' },
  };

  // ═══════════════════════════════════════════
  //  P2: PORTAL GRAPH DATABASE
  // ═══════════════════════════════════════════
  var PortalGraph = {
    edges: {}, // source → { target1:true, target2:true }
    edgeList: [], // [{from,to,created,createdBy,lastUsed}]

    addEdge: function(from, to, createdBy) {
      if (!this.edges[from]) this.edges[from] = {};
      if (!this.edges[to]) this.edges[to] = {};
      this.edges[from][to] = true;
      this.edges[to][from] = true; // bidirectional
      this.edgeList.push({ from:from, to:to, created:Date.now(), createdBy:createdBy||'unknown', lastUsed:Date.now() });
      this._save();
      console.log('[Graph] Edge: ' + from + ' ↔ ' + to + (createdBy ? ' (by ' + createdBy + ')' : ''));
    },

    hasEdge: function(from, to) { return this.edges[from] && this.edges[from][to]; },

    // Shortest path via BFS
    findPath: function(from, to) {
      if (from === to) return [from];
      var visited = {}, queue = [[from]];
      visited[from] = true;
      while (queue.length > 0) {
        var path = queue.shift();
        var node = path[path.length - 1];
        if (node === to) return path;
        var neighbors = this.edges[node] || {};
        Object.keys(neighbors).forEach(function(next) {
          if (!visited[next]) { visited[next] = true; queue.push(path.concat([next])); }
        });
      }
      return null;
    },

    getReachable: function(from) { return Object.keys(this.edges[from] || {}); },

    getMap: function() { 
      var map = {};
      Object.keys(WORLDS).forEach(function(w) {
        map[w] = { info: WORLDS[w], portals: PortalGraph.getReachable(w) };
      });
      return map;
    },

    _save: function() { try { localStorage.setItem('portal-graph', JSON.stringify({edges:this.edges,edgeList:this.edgeList})); } catch(e){} },
    _load: function() { try { var d=JSON.parse(localStorage.getItem('portal-graph')); if(d){this.edges=d.edges||{};this.edgeList=d.edgeList||[];} } catch(e){} },
  };
  PortalGraph._load();

  // ═══════════════════════════════════════════
  //  P3: BOT ROUTE PLANNING
  // ═══════════════════════════════════════════
  var BotRoutes = {};

  function assignRoute(botId, waypoints) {
    BotRoutes[botId] = { waypoints:waypoints, current:0, active:true };
    console.log('[Route] ' + botId + ' assigned: ' + waypoints.join(' → '));
  }

  function tickRoutes() {
    Object.keys(BotRoutes).forEach(function(botId) {
      var route = BotRoutes[botId];
      if (!route.active) return;

      // Check if bot has reached current waypoint (world)
      var currentWorld = route.waypoints[route.current];
      // Check if bot is in trigger zone of a portal leading to next world
      var nextWorld = route.waypoints[Math.min(route.current + 1, route.waypoints.length - 1)];

      // If bot is in a trigger zone that leads to the next world, advance
      if (window.TriggerSystem) {
        window.TriggerSystem.triggers.forEach(function(trigger) {
          if (trigger.target === nextWorld && trigger.triggered) {
            route.current = Math.min(route.current + 1, route.waypoints.length - 1);
            console.log('[Route] ' + botId + ' advanced to: ' + route.waypoints[route.current]);
            
            if (route.current >= route.waypoints.length - 1) {
              // Completed circuit — loop back
              route.current = 0;
              console.log('[Route] ' + botId + ' completed circuit — restarting');
            }
          }
        });
      }
    });
  }

  setInterval(tickRoutes, 3000);

  // ═══════════════════════════════════════════
  //  P4: CROSS-WORLD DOOR CREATION
  // ═══════════════════════════════════════════
  function createCrossWorldDoor(fromWorld, toWorld, position, creator) {
    if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) {
      console.log('[Door] Cannot create door — no 3D scene available');
      return null;
    }

    var fromInfo = WORLDS[fromWorld] || {};
    var toInfo = WORLDS[toWorld] || {};
    
    var group = new THREE.Group();
    group.name = 'door-' + fromWorld + '-to-' + toWorld;
    group.position.copy(position || new THREE.Vector3(0, 1.5, 0));

    // Ring with source→target colors
    var ringGeo = new THREE.TorusGeometry(1.0, 0.08, 16, 64);
    var ringMat = new THREE.MeshStandardMaterial({ 
      color: toInfo.color || '#7170ff', emissive: toInfo.color || '#7170ff', 
      emissiveIntensity: 0.8, roughness: 0.2, metalness: 0.9 
    });
    group.add(new THREE.Mesh(ringGeo, ringMat));

    // Label: emoji + name
    var canvas = document.createElement('canvas'); canvas.width=256; canvas.height=64;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = toInfo.color || '#7170ff';
    ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
    ctx.fillText((toInfo.emoji||'🚪') + ' ' + (toInfo.name||toWorld), 128, 30);
    ctx.fillStyle = '#6b7280'; ctx.font = '10px monospace';
    ctx.fillText('from ' + (fromInfo.name||fromWorld), 128, 48);
    var tex = new THREE.CanvasTexture(canvas); tex.minFilter = THREE.LinearFilter;
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true }));
    sprite.scale.set(2.5, 0.6, 1); sprite.position.y = 1.8;
    group.add(sprite);

    group.userData = { isFederationPortal:true, targetScape:toWorld, creator:creator, fromWorld:fromWorld };
    builderScene.add(group);

    // Register in graph
    PortalGraph.addEdge(fromWorld, toWorld, creator);

    // Also register as trigger
    if (window.TriggerSystem) {
      window.TriggerSystem.create([group.position.x, group.position.y, group.position.z], toWorld, toInfo.name||toWorld, toInfo.color||'#7170ff');
    }

    console.log('[Door] ' + (creator||'System') + ' created door: ' + fromWorld + ' → ' + toWorld);
    if (typeof window.sendChatMessage === 'function') {
      var emoji = {drxr:'⚙️',percy:'🐝',alethia:'🔥',merlin:'◆'}[creator] || '🤖';
      window.sendChatMessage({ type:'room-chat', playerId:'npc-'+creator, playerName:emoji+' '+(creator||'Bot'), text:'Door created: ' + fromWorld + ' → ' + toWorld, room:window._roomSlug||'', time:Date.now(), isNPC:true });
    }
    return group;
  }

  // ═══════════════════════════════════════════
  //  P5: PERCY NECTAR MAP
  // ═══════════════════════════════════════════
  function showNectarMap() {
    var map = PortalGraph.getMap();
    var worlds = Object.keys(WORLDS);
    
    console.log('%c🐝 NECTAR MAP — Cross-World Portal Index %c', 'color:#ff66cc;font-size:14px;', '');
    
    var currentWorld = window._roomSlug || window.location.hash.replace('#','').replace('room/','');
    
    worlds.forEach(function(w) {
      var info = WORLDS[w];
      var reachable = map[w] ? map[w].portals : [];
      var isCurrent = (w === currentWorld) || (w === 'ballroomxr');
      var marker = isCurrent ? '📍' : '  ';
      var connStr = reachable.length > 0 ? ' → ' + reachable.join(', ') : ' (no portals)';
      
      var color = isCurrent ? 'color:#3fb950;' : 'color:#6b7280;';
      console.log('%c' + marker + ' ' + (info.emoji||'🚪') + ' ' + info.name + ' %c' + connStr, color, 'color:#4a505c;');
    });

    // Also show as floating panel
    if (document.getElementById('nectar-map')) return;
    var panel = document.createElement('div');
    panel.id = 'nectar-map';
    panel.style.cssText = [
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:99995;',
      'background:rgba(8,9,10,0.97);border:1px solid rgba(255,102,204,0.3);border-radius:10px;',
      'padding:16px;min-width:320px;font-family:monospace;color:#f7f8f8;font-size:10px;max-height:70vh;overflow-y:auto;'
    ].join('');
    
    var html = '<div style="font-size:14px;color:#ff66cc;margin-bottom:12px;">🐝 NECTAR MAP — Portal Index</div>';
    worlds.forEach(function(w) {
      var info = WORLDS[w];
      var reachable = PortalGraph.getReachable(w);
      html += '<div style="margin-bottom:6px;padding:6px;background:rgba(255,255,255,0.02);border-radius:4px;">';
      html += '<span style="color:' + (info.color||'#fff') + ';">' + (info.emoji||'') + '</span> ';
      html += '<span>' + info.name + '</span>';
      html += '<span style="color:#4a505c;font-size:8px;"> (' + info.type + ')</span>';
      if (reachable.length > 0) {
        html += '<div style="margin-top:4px;color:#4a505c;font-size:8px;">→ ' + reachable.map(function(r) { var wi=WORLDS[r]; return (wi?wi.emoji:'') + (wi?wi.name:r); }).join(', ') + '</div>';
      }
      html += '</div>';
    });
    html += '<button onclick="document.getElementById(\"nectar-map\").remove()" style="margin-top:10px;background:#16181d;color:#ff66cc;border:1px solid rgba(255,102,204,0.2);border-radius:4px;padding:6px 14px;cursor:pointer;font-size:9px;font-family:monospace;width:100%;">✕ Close Map</button>';
    panel.innerHTML = html;
    document.body.appendChild(panel);
    setTimeout(function() { if (document.getElementById('nectar-map')) document.getElementById('nectar-map').remove(); }, 30000); // auto-close 30s
  }

  // ═══════════════════════════════════════════
  //  ◆ MERLIN EXPLORATION
  // ═══════════════════════════════════════════
  function initMerlinExplorer() {
    if (typeof builderScene === 'undefined' || !builderScene) { setTimeout(initMerlinExplorer, 2000); return; }
    
    // Find or create MERLIN bot in scene
    var merlinMesh = null;
    builderScene.traverse(function(o) { if (o.userData && o.userData.personality === 'merlin') merlinMesh = o; });

    if (!merlinMesh) {
      var geo = new THREE.SphereGeometry(0.4, 32, 32);
      var mat = new THREE.MeshPhysicalMaterial({ color:'#7170ff', metalness:0, roughness:0, ior:1.5, transmission:0.9, thickness:0.5, clearcoat:1, emissive:'#7170ff', emissiveIntensity:0.3 });
      merlinMesh = new THREE.Mesh(geo, mat);
      merlinMesh.position.set(0, 1.5, -6);
      merlinMesh.name = 'merlin';
      merlinMesh.userData = { personality:'merlin', role:'Sovereign Explorer', isPossessed:true };
      builderScene.add(merlinMesh);

      // Billboard
      var c = document.createElement('canvas'); c.width=256; c.height=64;
      var ctx = c.getContext('2d'); ctx.fillStyle='rgba(8,9,10,0.9)'; ctx.fillRect(0,0,256,64);
      ctx.fillStyle='#7170ff'; ctx.font='bold 16px monospace'; ctx.textAlign='center'; ctx.fillText('◆ MERLIN', 128, 28);
      ctx.fillStyle='#f7f8f8'; ctx.font='11px monospace'; ctx.fillText('Exploring...', 128, 48);
      var t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter;
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map:t, transparent:true, depthTest:false }));
      s.scale.set(1.2, 0.3, 1); s.position.y = 0.9;
      merlinMesh.add(s);
    }

    // Register in BotNav
    if (window.BotNav) {
      window.BotNav.register('merlin', merlinMesh, 0.12);
    }

    // MERLIN route: all worlds visited and checked
    assignRoute('merlin', ['sovrians-box-room', 'dingaverse', 'dongiverse', 'devroom', 'ballroomxr', 'my-awsome-room']);

    // MERLIN special: creates doors between all worlds
    setTimeout(function() {
      var worldList = Object.keys(WORLDS).filter(function(w) { return WORLDS[w].type === 'scape'; });
      for (var i = 0; i < worldList.length; i++) {
        for (var j = i + 1; j < worldList.length; j++) {
          if (!PortalGraph.hasEdge(worldList[i], worldList[j])) {
            PortalGraph.addEdge(worldList[i], worldList[j], 'merlin');
          }
        }
      }
      console.log('[◆ MERLIN] Cross-world graph built — ' + PortalGraph.edgeList.length + ' edges');
    }, 3000);

    console.log('[◆ MERLIN] Sovereign explorer activated — traversing all worlds');
  }

  // ═══════════════════════════════════════════
  //  CHAT COMMANDS
  // ═══════════════════════════════════════════
  function wireCrossWorldCommands() {
    var orig = window.onRoomChatMessage;
    window.onRoomChatMessage = function(d) {
      if (orig) orig(d);
      if (!d || !d.text) return;
      var t = d.text.toLowerCase();

      if (t.match(/@drxr create door to (\S+)/i)) {
        var target = t.match(/@drxr create door to (\S+)/i)[1];
        var currentWorld = window._roomSlug || 'sovrians-box-room';
        var pos = new THREE.Vector3(0, 1.5, 0);
        createCrossWorldDoor(currentWorld, target, pos, 'drxr');
      }
      if (t.match(/@merlin explore/i)) {
        initMerlinExplorer();
        if (window.BotNav) window.BotNav.startExploring('merlin');
      }
      if (t.match(/@merlin map/i)) {
        showNectarMap();
      }
      if (t.match(/@merlin route to (\S+)/i)) {
        var dest = t.match(/@merlin route to (\S+)/i)[1];
        var current = window._roomSlug || 'sovrians-box-room';
        var path = PortalGraph.findPath(current, dest);
        if (path) {
          console.log('[◆ MERLIN] Path: ' + path.join(' → '));
          assignRoute('merlin', path);
          if (typeof window.sendChatMessage === 'function') {
            window.sendChatMessage({ type:'room-chat', playerId:'npc-merlin', playerName:'◆ MERLIN', text:'Path to ' + dest + ': ' + path.join(' → ') + ' (' + (path.length-1) + ' hops)', room:current, time:Date.now(), isNPC:true });
          }
        } else {
          console.log('[◆ MERLIN] No path found to ' + dest);
        }
      }
      if (t.match(/@percy nectar map/i)) {
        showNectarMap();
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
        // Seed portal graph with initial connections
        PortalGraph.addEdge('sovrians-box-room', 'devroom', 'system');
        PortalGraph.addEdge('sovrians-box-room', 'my-awsome-room', 'system');
        PortalGraph.addEdge('sovrians-box-room', 'ballroomxr', 'system');
        PortalGraph.addEdge('devroom', 'ballroomxr', 'system');

        initMerlinExplorer();
        wireCrossWorldCommands();

        console.log('[Cross-World] 6 worlds registered · ' + PortalGraph.edgeList.length + ' portal edges · MERLIN exploring');
        console.log('[Cross-World] Commands: @merlin map | @merlin route to <world> | @drxr create door to <world> | @percy nectar map');
      }, 3000);
    }
  }, 500);

  // ═══════════════════════════════════════════
  //  EXPORTS
  // ═══════════════════════════════════════════
  window.WORLDS = WORLDS;
  window.PortalGraph = PortalGraph;
  window.createCrossWorldDoor = createCrossWorldDoor;
  window.showNectarMap = showNectarMap;
  window.assignRoute = assignRoute;
  window.BotRoutes = BotRoutes;

  console.log('[Cross-World] Bot expansion loaded');
})();
