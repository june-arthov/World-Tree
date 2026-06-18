// ═══ BOT POSSESSION — Glass spheres + billboards + personality reassign ═══
// Percy → Wanderer sphere · Dr XR → Forgemaster sphere · Alethia → Gatekeeper sphere
// Watcher stays Watcher · Old bee/brass bodies removed
// Billboard faces: name + status + gear icon (clickable)

(function() {
  'use strict';

  var _spheres = {};  // botId → { group, sphere, billboard }
  var _initialized = false;

  // ═══════════════════════════════════════════
  //  BOT CONFIG — personality → sphere form
  // ═══════════════════════════════════════════
  var CONFIG = {
    percy: {
      name: 'Percy', role: 'QA · Perception',
      color: 0x55bb77, emissive: 0x224422, glassColor: '#55bb77',
      icon: '🐝', takeover: 'wanderer',
      accent: '#3d9950'
    },
    drxr: {
      name: 'Dr XR', role: 'Engine · Diagnostic',
      color: 0xc07030, emissive: 0x331100, glassColor: '#c07030',
      icon: '⚙️', takeover: 'forgemaster',
      accent: '#c07030'
    },
    alethia: {
      name: 'Alethia', role: 'Torch · Wisdom',
      color: 0xd4af37, emissive: 0x332200, glassColor: '#d4af37',
      icon: '🔥', takeover: 'gatekeeper',
      accent: '#d4af37'
    }
  };

  var WATCHER_CONFIG = {
    name: 'Watcher', role: 'Lore · Archive',
    color: 0x7170ff, emissive: 0x111133, glassColor: '#7170ff',
    icon: '👁️'
  };

  // ═══════════════════════════════════════════
  //  MAIN — execute the takeover
  // ═══════════════════════════════════════════
  function execute() {
    if (_initialized) return;
    if (typeof builderScene === 'undefined' || !builderScene) {
      setTimeout(execute, 1000); return;
    }

    console.log('[POSSESSION] Beginning bot takeover...');

    // 1. Remove old Percy bee + Dr XR brass
    removeOldBodies();

    // 2. Wait for sovrian spawner
    waitForSovrians(function() {
      // 3. Transform target bots into spheres
      transformBot('wanderer', CONFIG.percy);
      transformBot('forgemaster', CONFIG.drxr);
      transformBot('gatekeeper', CONFIG.alethia);

      // 4. Watcher gets sphere upgrade too
      upgradeWatcher();

      // 5. Wire billboard clicks
      wireBillboards();

      _initialized = true;
      console.log('[POSSESSION] Takeover complete. Percy🐝→Wanderer, DrXR⚙️→ForgeMaster, Alethia🔥→Gatekeeper');
    });
  }

  // ═══════════════════════════════════════════
  //  REMOVE OLD BODIES
  // ═══════════════════════════════════════════
  function removeOldBodies() {
    if (window.NPCBots && window.NPCBots.getBots) {
      var oldBots = window.NPCBots.getBots();
      ['percy', 'drxr'].forEach(function(id) {
        var bot = oldBots[id];
        if (bot && bot.group && bot.group.parent) {
          console.log('[POSSESSION] Removing old', id, 'body');
          // Remove from scene
          builderScene.remove(bot.group);
          // Dispose geometry
          bot.group.traverse(function(child) {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
              if (Array.isArray(child.material)) child.material.forEach(function(m){m.dispose();});
              else child.material.dispose();
            }
          });
          // Remove from NPCBots registry
          delete oldBots[id];
        }
      });
    }
  }

  // ═══════════════════════════════════════════
  //  WAIT FOR SOVRIAN SPAWNER
  // ═══════════════════════════════════════════
  function waitForSovrians(cb) {
    var checks = 0;
    var iv = setInterval(function() {
      checks++;
      if (window.SovrianSpawner && window.SovrianSpawner._spawned) {
        var spawned = window.SovrianSpawner._spawned;
        var ids = Object.keys(spawned);
        if (ids.length >= 4) {
          clearInterval(iv);
          cb();
          return;
        }
      }
      if (checks > 30) { clearInterval(iv); cb(); } // timeout
    }, 500);
  }

  // ═══════════════════════════════════════════
  //  TRANSFORM BOT INTO GLASS SPHERE
  // ═══════════════════════════════════════════
  function transformBot(sovrianId, config) {
    var oldGroup = window.SovrianSpawner._spawned[sovrianId];
    if (!oldGroup) { console.warn('[POSSESSION] Bot not found:', sovrianId); return; }

    var pos = oldGroup.position.clone();

    // Remove old group geometry
    oldGroup.traverse(function(child) {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach(function(m){m.dispose();});
        else child.material.dispose();
      }
    });
    // Clear old children
    while (oldGroup.children.length > 0) {
      oldGroup.remove(oldGroup.children[0]);
    }

    // Keep same group (preserves references in SovrianSpawner + BotSwarm)
    var group = oldGroup;
    group.name = config.name;
    group.userData.npcId = sovrianId;
    group.userData.personality = config.name.toLowerCase();
    group.userData.role = config.role;
    group.userData.isPossessed = true;
    group.userData.settingsAccess = true;

    // ── Glass PBR sphere ──
    var sphereGeo = new THREE.SphereGeometry(0.45, 32, 32);
    var sphereMat = new THREE.MeshPhysicalMaterial({
      color: config.color,
      emissive: config.emissive,
      emissiveIntensity: 0.4,
      roughness: 0.1,
      metalness: 0.0,
      clearcoat: 0.3,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.85,
      envMapIntensity: 0.5
    });
    var sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.name = '__glass_sphere__';
    sphere.userData.botId = config.name.toLowerCase();
    group.add(sphere);

    // ── Inner glow sphere ──
    var innerGeo = new THREE.SphereGeometry(0.35, 16, 16);
    var innerMat = new THREE.MeshBasicMaterial({
      color: config.emissive,
      transparent: true,
      opacity: 0.15,
      depthWrite: false
    });
    var inner = new THREE.Mesh(innerGeo, innerMat);
    inner.name = '__inner_glow__';
    group.add(inner);

    // ── Floating ring ──
    var ringGeo = new THREE.TorusGeometry(0.5, 0.03, 16, 32);
    var ringMat = new THREE.MeshStandardMaterial({
      color: config.color,
      emissive: config.color,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.8
    });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0;
    ring.name = '__orbit_ring__';
    group.add(ring);

    // ── Billboard face (Sprite always facing camera) ──
    var billboard = createBillboard(config);
    billboard.position.y = 0.7;
    billboard.scale.set(0.9, 0.5, 1);
    billboard.name = '__billboard__';
    billboard.userData.botId = config.name.toLowerCase();
    billboard.userData.isBillboard = true;
    group.add(billboard);

    // Store reference
    _spheres[sovrianId] = { group: group, sphere: sphere, billboard: billboard, config: config };

    // Restore position
    group.position.copy(pos);

    // Register with BotSwarm
    if (window.BotSwarm && window.BotSwarm.rescan) {
      setTimeout(function() { window.BotSwarm.rescan(); }, 500);
    }

    console.log('[POSSESSION]', config.icon, config.name, '→', sovrianId, 'sphere at', pos.x.toFixed(1), pos.y.toFixed(1), pos.z.toFixed(1));
  }

  // ═══════════════════════════════════════════
  //  UPGRADE WATCHER TO SPHERE
  // ═══════════════════════════════════════════
  function upgradeWatcher() {
    var oldGroup = window.SovrianSpawner._spawned['watcher'];
    if (!oldGroup) return;

    // Replace body with sphere but keep existing
    var sphereGeo = new THREE.SphereGeometry(0.4, 24, 24);
    var sphereMat = new THREE.MeshPhysicalMaterial({
      color: WATCHER_CONFIG.color,
      emissive: WATCHER_CONFIG.emissive,
      emissiveIntensity: 0.3,
      roughness: 0.15,
      metalness: 0.0,
      clearcoat: 0.2,
      transparent: true,
      opacity: 0.8
    });
    var sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.name = '__glass_sphere__';
    oldGroup.add(sphere);

    // Billboard
    var bb = createBillboard(WATCHER_CONFIG);
    bb.position.y = 0.65;
    bb.scale.set(0.8, 0.45, 1);
    bb.name = '__billboard__';
    oldGroup.add(bb);

    console.log('[POSSESSION] 👁️ Watcher upgraded to sphere');
  }

  // ═══════════════════════════════════════════
  //  CREATE BILLBOARD SPRITE
  // ═══════════════════════════════════════════
  function createBillboard(config) {
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    var ctx = canvas.getContext('2d');

    // Glass card background
    ctx.fillStyle = 'rgba(5,5,10,0.85)';
    roundRect(ctx, 0, 0, 256, 128, 16);
    ctx.fill();

    // Border
    ctx.strokeStyle = config.accent;
    ctx.lineWidth = 2;
    roundRect(ctx, 2, 2, 252, 124, 14);
    ctx.stroke();

    // Icon
    ctx.font = '28px serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(config.icon, 40, 48);

    // Name
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = config.accent;
    ctx.textAlign = 'left';
    ctx.fillText(config.name, 70, 40);

    // Role
    ctx.font = '8px monospace';
    ctx.fillStyle = '#888';
    ctx.fillText(config.role, 70, 56);

    // Status dot
    ctx.beginPath();
    ctx.arc(70, 72, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#55bb77';
    ctx.fill();

    // Status text
    ctx.font = '7px monospace';
    ctx.fillStyle = '#55bb77';
    ctx.fillText('ONLINE', 80, 75);

    // Settings gear
    ctx.font = '16px serif';
    ctx.fillStyle = '#888';
    ctx.fillText('⚙', 230, 40);

    // Settings label
    ctx.font = '6px monospace';
    ctx.fillStyle = '#555';
    ctx.textAlign = 'center';
    ctx.fillText('SETTINGS', 230, 56);

    var tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    var mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    var sprite = new THREE.Sprite(mat);
    sprite.userData.isBillboard = true;
    return sprite;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // ═══════════════════════════════════════════
  //  WIRE BILLBOARD CLICKS → SETTINGS
  // ═══════════════════════════════════════════
  function wireBillboards() {
    // Use raycaster on click to detect billboard clicks
    document.addEventListener('click', function(e) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      if (e.target.closest('#room-hud-bar, #room-chat-v3, .jelly-panel, #bot-props-panel')) return;

      var canvas = document.querySelector('canvas');
      if (!canvas) return;
      var rect = canvas.getBoundingClientRect();
      var mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );

      var raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(mouse, window.camera || window.builderCamera);
      
      // Only check sprites
      var sprites = [];
      builderScene.traverse(function(o) {
        if (o.userData && o.userData.isBillboard && o.isSprite) sprites.push(o);
      });

      var hits = raycaster.intersectObjects(sprites);
      if (hits.length > 0) {
        var botId = hits[0].object.userData.botId;
        if (botId) {
          console.log('[POSSESSION] Billboard clicked:', botId);
          if (window.BotProps) window.BotProps.open(botId);
          else showSettingsPanel(botId);
        }
      }
    });
  }

  // ═══════════════════════════════════════════
  //  SIMPLE SETTINGS PANEL (until BOT PROPS built)
  // ═══════════════════════════════════════════
  function showSettingsPanel(botId) {
    var config = CONFIG[botId] || WATCHER_CONFIG;
    
    var existing = document.getElementById('bot-quick-settings');
    if (existing) existing.remove();

    var panel = document.createElement('div');
    panel.id = 'bot-quick-settings';
    panel.style.cssText = 
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);' +
      'background:rgba(5,5,10,0.97);border:1px solid ' + config.accent + ';' +
      'border-radius:12px;padding:16px;z-index:99995;font-family:monospace;' +
      'min-width:260px;box-shadow:0 4px 32px rgba(0,0,0,0.8);';

    panel.innerHTML = 
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
      '<span style="font-size:24px;">' + config.icon + '</span>' +
      '<span style="color:' + config.accent + ';font-size:14px;font-weight:600;">' + config.name + '</span>' +
      '<button onclick="document.getElementById(\"bot-quick-settings\").remove()" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button>' +
      '</div>' +
      '<div style="color:#888;font-size:9px;margin-bottom:12px;">' + config.role + '</div>' +
      '<div style="display:flex;flex-direction:column;gap:6px;">' +
      '<button style="background:rgba(113,112,255,0.1);border:1px solid rgba(113,112,255,0.2);color:#7170ff;border-radius:6px;padding:8px;cursor:pointer;font-size:9px;font-family:monospace;">💬 Talk to ' + config.name + '</button>' +
      '<button style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:6px;padding:8px;cursor:pointer;font-size:9px;font-family:monospace;">👤 Persona Settings</button>' +
      '<button style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:6px;padding:8px;cursor:pointer;font-size:9px;font-family:monospace;">🎯 Goals & Backstory</button>' +
      '<button style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:6px;padding:8px;cursor:pointer;font-size:9px;font-family:monospace;">🍬 Jellybeans (0 installed)</button>' +
      '</div>';

    document.body.appendChild(panel);

    // Close on backdrop click
    panel.addEventListener('click', function(ev) {
      if (ev.target === panel) panel.remove();
    });
  }

  // ═══════════════════════════════════════════
  //  START
  // ═══════════════════════════════════════════
  var startCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      clearInterval(startCheck);
      setTimeout(execute, 5000); // Wait for sovrian spawner
    }
  }, 500);

  window.BotPossession = {
    execute: execute,
    getSpheres: function() { return _spheres; },
    getConfig: function(botId) { return CONFIG[botId]; }
  };

  console.log('[POSSESSION] Bot Possession module loaded — takeover pending scene ready');
})();
