// ═══ S13: MULTI-SCAPE FEDERATION — Cross-room portals, chat, directory ═══
// Portals transport players between scapes with multiplayer sync
// Cross-scape chat: @scape-name sends messages across rooms
// Scape directory: discoverable public scapes
// Federation state persists in localStorage + broadcasts via WebSocket

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  FEDERATION STATE
  // ═══════════════════════════════════════════
  var _federation = {
    currentScape: null,
    knownScapes: {},       // slug → { name, category, playerCount, lastSeen }
    connectedPlayers: {},  // playerId → { scape, lastPing }
    crossMessages: [],     // pending cross-scape messages
  };

  function load() { try { var d=JSON.parse(localStorage.getItem('scape-federation')); if(d) Object.assign(_federation, d); } catch(e) {} }
  function save() { try { localStorage.setItem('scape-federation', JSON.stringify(_federation)); } catch(e) {} }
  load();

  // ═══════════════════════════════════════════
  //  SCAPE DIRECTORY — discoverable rooms
  // ═══════════════════════════════════════════
  var SCAPE_CATALOG = {
    'devroom':           { name:'Dev Room',           category:'builder',   desc:'Blank canvas for building' },
    'sovrians-box-room': { name:'Sovrian Box',        category:'cosmic',    desc:'Deep space sanctum, 113MB' },
    'my-awsome-room':    { name:'My Awesome Room',    category:'builder',   desc:'Custom creation space' },
  };

  function fetchScapeDirectory(cb) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', '/api/rooms', true);
    xhr.timeout = 5000;
    xhr.onload = function() {
      if (xhr.status === 200) {
        try {
          var rooms = JSON.parse(xhr.responseText);
          if (rooms && Array.isArray(rooms)) {
            rooms.forEach(function(r) {
              var slug = r.slug || r.name || '';
              if (slug && !_federation.knownScapes[slug]) {
                _federation.knownScapes[slug] = { name:r.name||slug, category:r.category||'builder', playerCount:r.playerCount||0, lastSeen:Date.now() };
              }
            });
          }
          cb(null, _federation.knownScapes);
        } catch(e) { cb(null, SCAPE_CATALOG); }
      } else {
        cb(null, SCAPE_CATALOG);
      }
    };
    xhr.onerror = function() { cb(null, SCAPE_CATALOG); };
    try { xhr.send(); } catch(e) { cb(null, SCAPE_CATALOG); }
  }

  // ═══════════════════════════════════════════
  //  CROSS-SCAPE CHAT — @scape-name messages
  // ═══════════════════════════════════════════
  function sendCrossMessage(targetScape, text) {
    var source = window._roomSlug || 'unknown';
    var msg = {
      type: 'cross-scape-chat',
      from: source,
      to: targetScape,
      text: text,
      player: localStorage.getItem('vps_token')?.slice(0,8) || 'anon',
      time: Date.now(),
    };

    // Send via WebSocket if available
    if (typeof window._ws !== 'undefined' && window._ws && window._ws.readyState === 1) {
      try { window._ws.send(JSON.stringify(msg)); } catch(e) {}
    }

    // Also POST to server
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/federation/message', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.send(JSON.stringify(msg));
    } catch(e) {}

    _federation.crossMessages.push(msg);
    if (_federation.crossMessages.length > 50) _federation.crossMessages.shift();
    save();
    return msg;
  }

  function receiveCrossMessage(msg) {
    _federation.crossMessages.push(msg);
    if (_federation.crossMessages.length > 50) _federation.crossMessages.shift();
    save();

    // Display in room chat
    if (typeof window.onRoomChatMessage === 'function') {
      window.onRoomChatMessage({
        type: 'room-chat',
        playerId: 'federation',
        playerName: '🌐 ' + msg.from,
        text: '→ ' + msg.to + ': ' + msg.text,
        time: msg.time,
      });
    }
  }

  // ═══════════════════════════════════════════
  //  FEDERATION PORTAL — improved portal with multiplayer sync
  // ═══════════════════════════════════════════
  function createFederationPortal(targetScape, position) {
    if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;

    var group = new THREE.Group();
    group.name = 'federation-portal-' + targetScape;
    group.position.set(position[0], position[1], position[2]);

    // Outer ring
    var ringGeo = new THREE.TorusGeometry(1.2, 0.06, 16, 64);
    var ringMat = new THREE.MeshStandardMaterial({
      color: '#7170ff', emissive: '#7170ff', emissiveIntensity: 0.8,
      roughness: 0.2, metalness: 0.9,
    });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    group.add(ring);

    // Inner portal surface (shimmer)
    var surfaceGeo = new THREE.CircleGeometry(1.0, 32);
    var surfaceMat = new THREE.MeshBasicMaterial({
      color: '#7170ff', transparent: true, opacity: 0.3,
      side: THREE.DoubleSide,
    });
    var surface = new THREE.Mesh(surfaceGeo, surfaceMat);
    surface.rotation.y = Math.PI / 2;
    group.add(surface);

    // Destination label
    var scapeInfo = SCAPE_CATALOG[targetScape] || { name: targetScape, category: 'builder' };
    var catEmoji = { sanctum:'🏛', cosmic:'🌌', arcade:'🎮', builder:'🏗', nature:'🌿', cyberpunk:'🏙', gallery:'🎨', workshop:'⚙️' }[scapeInfo.category] || '🚪';

    var canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#7170ff';
    ctx.font = 'bold 14px "JetBrains Mono",monospace';
    ctx.textAlign = 'center';
    ctx.fillText(catEmoji + ' ' + scapeInfo.name, 128, 36);
    var tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    var spriteMat = new THREE.SpriteMaterial({ map:tex, transparent:true, depthTest:false });
    var sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(2.5, 0.6, 1);
    sprite.position.y = 1.8;
    group.add(sprite);

    // Player count indicator
    var countCanvas = document.createElement('canvas');
    countCanvas.width = 64; countCanvas.height = 32;
    var cctx = countCanvas.getContext('2d');
    cctx.fillStyle = '#3fb950';
    cctx.font = 'bold 16px "JetBrains Mono",monospace';
    cctx.textAlign = 'center';
    cctx.fillText('👥 0', 32, 22);
    var countTex = new THREE.CanvasTexture(countCanvas);
    countTex.minFilter = THREE.LinearFilter;
    var countSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:countTex, transparent:true }));
    countSprite.scale.set(1, 0.4, 1);
    countSprite.position.y = 2.2;
    group.add(countSprite);

    group.userData = {
      isFederationPortal: true,
      targetScape: targetScape,
      countSprite: countSprite,
      countCanvas: countCanvas,
      countCtx: cctx,
    };

    builderScene.add(group);

    // Detection loop
    var detectionIv = setInterval(function() {
      if (!group.parent) { clearInterval(detectionIv); return; }
      var cam = typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null;
      if (!cam) return;
      var dx = cam.position.x - position[0];
      var dz = cam.position.z - position[2];
      var dist = Math.sqrt(dx*dx + dz*dz);

      // Glow intensity based on proximity
      ringMat.emissiveIntensity = 0.4 + (Math.max(0, 1 - dist/4)) * 1.2;
      surfaceMat.opacity = 0.1 + (Math.max(0, 1 - dist/4)) * 0.5;

      // Update player count every 5s
      if (Math.floor(Date.now()/5000) !== group.userData._lastCountUpdate) {
        group.userData._lastCountUpdate = Math.floor(Date.now()/5000);
        updatePlayerCount(group, targetScape);
      }

      // Trigger transition
      if (dist < 1.5 && !group.userData._triggered) {
        group.userData._triggered = true;
        transitionToScape(targetScape);
        setTimeout(function() { group.userData._triggered = false; }, 3000);
      }
    }, 150);

    console.log('[S13] Federation portal created: → ' + targetScape);
    return group;
  }

  function updatePlayerCount(group, scape) {
    var count = _federation.knownScapes[scape]?.playerCount || 0;
    var ud = group.userData;
    if (!ud || !ud.countCtx) return;
    ud.countCtx.clearRect(0, 0, 64, 32);
    ud.countCtx.fillStyle = count > 0 ? '#3fb950' : '#4a505c';
    ud.countCtx.font = 'bold 16px "JetBrains Mono",monospace';
    ud.countCtx.textAlign = 'center';
    ud.countCtx.fillText('👥 ' + count, 32, 22);
    if (ud.countSprite && ud.countSprite.material && ud.countSprite.material.map) {
      ud.countSprite.material.map.needsUpdate = true;
    }
  }

  // ═══════════════════════════════════════════
  //  TRANSITION TO ANOTHER SCAPE
  // ═══════════════════════════════════════════
  function transitionToScape(targetSlug) {
    // Fade overlay
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:100000;background:#08090a;opacity:0;transition:opacity 0.4s;display:flex;align-items:center;justify-content:center;font-family:"JetBrains Mono",monospace;font-size:14px;color:#7170ff;';
    overlay.textContent = '◆ Entering ' + targetSlug + '...';
    document.body.appendChild(overlay);
    setTimeout(function() { overlay.style.opacity = '1'; }, 20);

    // Leave current scape
    if (window._roomSlug && typeof window.leaveRoom === 'function') {
      try { window.leaveRoom(); } catch(e) {}
    }

    // Navigate
    setTimeout(function() {
      window.location.hash = 'room/' + targetSlug;
      setTimeout(function() {
        overlay.style.opacity = '0';
        setTimeout(function() { overlay.remove(); }, 500);
      }, 600);
    }, 400);
  }

  // ═══════════════════════════════════════════
  //  SPAWN FEDERATION PORTALS
  // ═══════════════════════════════════════════
  function spawnFederationPortals() {
    var slug = window._roomSlug || window.location.hash.replace('#', '').replace('room/', '') || '';

    // Remove old federation portals
    if (typeof builderScene !== 'undefined' && builderScene) {
      var toRemove = [];
      builderScene.traverse(function(o) { if (o.userData && o.userData.isFederationPortal) toRemove.push(o); });
      toRemove.forEach(function(o) { if (o.parent) o.parent.remove(o); });
    }

    // Spawn portals to other scapes
    var portals = [
      { from:'devroom',           to:['sovrians-box-room', 'my-awsome-room'], positions:[[0,1.5,-5], [5,1.5,0]] },
      { from:'sovrians-box-room', to:['devroom', 'my-awsome-room'],           positions:[[8,1.5,0], [-8,1.5,0]] },
      { from:'my-awsome-room',    to:['sovrians-box-room', 'devroom'],        positions:[[0,1.5,5], [-5,1.5,0]] },
    ];

    var config = portals.find(function(p) { return p.from === slug; });
    if (config) {
      config.to.forEach(function(target, i) {
        if (config.positions[i]) {
          createFederationPortal(target, config.positions[i]);
        }
      });
    }

    // Also add a portal to DingDong in every scape
    if (slug) {
      createDingDongPortal(slug);
    }
  }

  function createDingDongPortal(fromSlug) {
    if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;
    // Simple ring portal to DingDong
    var group = new THREE.Group();
    group.position.set(0, 1.5, -8);

    var ringGeo = new THREE.TorusGeometry(1.0, 0.08, 16, 64);
    var ringMat = new THREE.MeshStandardMaterial({ color:'#ff66cc', emissive:'#ff66cc', emissiveIntensity:0.8, roughness:0.2, metalness:0.9 });
    group.add(new THREE.Mesh(ringGeo, ringMat));

    // Label
    var canvas = document.createElement('canvas'); canvas.width=256; canvas.height=64;
    var ctx = canvas.getContext('2d'); ctx.fillStyle='#ff66cc'; ctx.font='bold 16px monospace'; ctx.textAlign='center'; ctx.fillText('🏛 DingDong Cabinet', 128, 38);
    var tex = new THREE.CanvasTexture(canvas); tex.minFilter = THREE.LinearFilter;
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true }));
    sprite.scale.set(2.8, 0.7, 1); sprite.position.y = 1.6;
    group.add(sprite);

    group.userData = { isFederationPortal: true, targetScape:'dingdong' };
    builderScene.add(group);

    var pos = group.position;
    setInterval(function() {
      if (!group.parent) return;
      var cam = typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null;
      if (!cam) return;
      var dx = cam.position.x - pos.x, dz = cam.position.z - pos.z;
      var dist = Math.sqrt(dx*dx + dz*dz);
      ringMat.emissiveIntensity = 0.4 + Math.max(0, 1-dist/4)*1.5;
      if (dist < 1.5) { window.open('https://dreamballz.com/dingdong/ballroom', '_blank'); }
    }, 200);
  }

  // ═══════════════════════════════════════════
  //  FEDERATION PANEL — HUDL integration
  // ═══════════════════════════════════════════
  function injectFederationPanel() {
    var iv = setInterval(function() {
      var body = document.querySelector('#hudl-master .hm-body[data-tab="scene"]');
      if (!body) return;
      clearInterval(iv);
      if (document.getElementById('s13-fed-panel')) return;

      var div = document.createElement('div');
      div.id = 's13-fed-panel';
      div.style.cssText = 'margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.04);';
      div.innerHTML = [
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">',
        '<span style="color:#6b7280;font-size:9px;font-weight:600;">🌐 FEDERATION (S13)</span>',
        '<span style="color:#4a505c;font-size:8px;">' + Object.keys(_federation.knownScapes).length + ' scapes</span>',
        '</div>',
        '<div style="color:#4a505c;font-size:8px;margin-bottom:6px;" id="s13-scape-list">Loading...</div>',
        '<div style="display:flex;gap:4px;flex-wrap:wrap;" id="s13-portal-btns"></div>',
      ].join('');
      body.appendChild(div);

      fetchScapeDirectory(function(err, scapes) {
        var listEl = document.getElementById('s13-scape-list');
        var btnEl = document.getElementById('s13-portal-btns');
        if (!listEl || !btnEl) return;
        var slugs = Object.keys(scapes);
        listEl.textContent = slugs.length + ' scapes: ' + slugs.join(', ');

        slugs.forEach(function(slug) {
          if (slug === (window._roomSlug||'')) return;
          var s = scapes[slug];
          var btn = document.createElement('button');
          btn.textContent = '🚪 ' + (s.name||slug);
          btn.style.cssText = 'background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.15);border-radius:4px;padding:4px 10px;cursor:pointer;font-size:8px;font-family:monospace;';
          btn.onclick = function() { transitionToScape(slug); };
          btnEl.appendChild(btn);
        });
      });
    }, 1000);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  var initCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene) {
      clearInterval(initCheck);
      setTimeout(function() {
        _federation.currentScape = window._roomSlug || '';
        spawnFederationPortals();
        injectFederationPanel();
        console.log('[S13] Federation active — ' + Object.keys(_federation.knownScapes).length + ' known scapes');
      }, 3000);
    }
  }, 500);

  // ═══════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════
  window.ScapeFederation = {
    send: sendCrossMessage,
    receive: receiveCrossMessage,
    transition: transitionToScape,
    spawn: spawnFederationPortals,
    directory: function(cb) { fetchScapeDirectory(cb); },
    scapes: _federation.knownScapes,
  };

  console.log('[S13] Multi-Scape Federation loaded');
})();
