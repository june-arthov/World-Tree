// ═══ BOT SPAWNER — Ensures Percy/DrXR/Alethia glass spheres exist in scene ═══
// bot-possession.js needs named objects to possess — this creates them
// Percy 🐝 → Wanderer (pink glass) · Dr XR ⚙️ → ForgeMaster (green glass) · Alethia 🔥 → Gatekeeper (gold glass)

(function() {
  'use strict';

  function spawnBots() {
    if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) {
      setTimeout(spawnBots, 2000);
      return;
    }

    var BOTS = [
      { name:'wanderer',  personality:'percy',   color:'#ff66cc', pos:[ -6, 1.5,  4 ], role:'Wanderer' },
      { name:'forgemaster', personality:'drxr',  color:'#00ff88', pos:[  0, 1.5,  6 ], role:'ForgeMaster' },
      { name:'gatekeeper', personality:'alethia', color:'#ffaa00', pos:[  6, 1.5,  4 ], role:'Gatekeeper' },
    ];

    BOTS.forEach(function(bot) {
      // Check if already exists
      var exists = false;
      builderScene.traverse(function(o) {
        if (o.name === bot.name || o.userData?.personality === bot.personality) exists = true;
      });
      if (exists) return;

      // Glass sphere
      var geo = new THREE.SphereGeometry(0.5, 32, 32);
      var mat = new THREE.MeshPhysicalMaterial({
        color: bot.color,
        metalness: 0,
        roughness: 0,
        ior: 1.5,
        transmission: 0.8,
        thickness: 0.5,
        clearcoat: 1,
        clearcoatRoughness: 0,
        specularIntensity: 1,
      });
      var sphere = new THREE.Mesh(geo, mat);
      sphere.position.set(bot.pos[0], bot.pos[1], bot.pos[2]);
      sphere.name = bot.name;
      sphere.userData = {
        npcId: bot.name,
        personality: bot.personality,
        isPossessed: false,
        role: bot.role,
        jellybeans: 100,
        goals: ['protect the scape', 'help builders', 'patrol for slop'],
        tone: bot.personality === 'percy' ? 'excited_buzz' : bot.personality === 'drxr' ? 'clinical' : 'mythic',
      };

      // Billboard face
      var canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 128;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(8,9,10,0.92)';
      ctx.beginPath(); ctx.roundRect(0,0,256,128,8); ctx.fill();
      ctx.fillStyle = bot.color;
      ctx.font = 'bold 20px "JetBrains Mono",monospace';
      ctx.textAlign = 'center';
      ctx.fillText(bot.role, 128, 40);
      ctx.fillStyle = '#f7f8f8';
      ctx.font = '14px "JetBrains Mono",monospace';
      ctx.fillText(bot.personality === 'percy' ? '🐝 Inspecting...' : bot.personality === 'drxr' ? '⚙️ Scanning...' : '🔥 Watching...', 128, 70);
      var tex = new THREE.CanvasTexture(canvas);
      tex.minFilter = THREE.LinearFilter;
      var spriteMat = new THREE.SpriteMaterial({ map:tex, transparent:true, depthTest:false });
      var sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(1, 0.5, 1);
      sprite.position.y = 0.9;
      sprite.name = bot.name + '-billboard';
      sphere.add(sprite);

      // Inner glow
      var glowGeo = new THREE.SphereGeometry(0.35, 16, 16);
      var glowMat = new THREE.MeshBasicMaterial({ color:bot.color, transparent:true, opacity:0.3 });
      var glow = new THREE.Mesh(glowGeo, glowMat);
      sphere.add(glow);

      builderScene.add(sphere);
      console.log('[BotSpawner] Created ' + bot.role + ' (' + bot.personality + ') at ' + bot.pos.join(','));
    });

    // Trigger possession
    if (typeof window.POSSESS_BOTS === 'function') {
      setTimeout(function() { window.POSSESS_BOTS(); }, 1000);
    } else if (typeof window.takeoverBots === 'function') {
      setTimeout(function() { window.takeoverBots(); }, 1000);
    }

    console.log('[BotSpawner] 3 bots spawned — waiting for possession takeover');
  }

  // Wait for scene to be ready
  var iv = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene) {
      clearInterval(iv);
      setTimeout(spawnBots, 2000);
    }
  }, 500);

})();
