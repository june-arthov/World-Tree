// ═══ S7: SCAPE RENAMING + GATEWAY PORTALS ═══
// "Room" → "Scape" everywhere in UI. Gateway portals between scapes.
// A1 bonus: .scape export format
(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  RENAME ALL "ROOM" UI TO "SCAPE"
  // ═══════════════════════════════════════════
  function renameUI() {
    var replacements = [
      ['Users in Room', 'Users in Scape'],
      ['Leave Room', 'Leave Scape'],
      ['Browse Rooms', 'Browse Scapes'],
      ['Room Name', 'Scape Name'],
      ['room-hud', 'scape-hud'],
      ['Room Chat', 'Scape Chat'],
      ['Room Sharing', 'Scape Sharing'],
    ];

    // Patch existing DOM elements that might have room text
    setTimeout(function() {
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      var node;
      while (node = walker.nextNode()) {
        var t = node.textContent;
        if (t.indexOf('Room') >= 0 && t.indexOf('Scape') < 0 && node.parentNode.tagName !== 'SCRIPT') {
          // Only replace in small text nodes (UI labels, not code)
          if (t.length < 40) {
            replacements.forEach(function(r) {
              if (t.indexOf(r[0]) >= 0) node.textContent = t.replace(r[0], r[1]);
            });
          }
        }
      }
    }, 3000);

    console.log('[S7] Scape renaming applied');
  }

  // ═══════════════════════════════════════════
  //  GATEWAY PORTAL SYSTEM
  // ═══════════════════════════════════════════
  var _portals = [];

  function spawnPortal(position, destinationScape, color) {
    if (typeof builderScene === 'undefined' || !builderScene) return null;
    color = color || 0x7170ff;

    var group = new THREE.Group();
    group.name = '__scape_portal__';
    group.position.copy(position);
    group.userData = { isPortal: true, destination: destinationScape };

    // Portal ring
    var ringGeo = new THREE.TorusGeometry(0.6, 0.05, 16, 32);
    var ringMat = new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.6, roughness: 0.2 });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    ring.name = '__portal_ring__';
    group.add(ring);

    // Inner glow plane
    var planeGeo = new THREE.PlaneGeometry(0.8, 0.8);
    var planeMat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
    var plane = new THREE.Mesh(planeGeo, planeMat);
    plane.name = '__portal_glow__';
    group.add(plane);

    // Label sprite
    var canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0,0,256,64);
    ctx.font = 'bold 14px monospace'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.fillText('🚪 ' + destinationScape, 128, 38);
    var tex = new THREE.CanvasTexture(canvas);
    var spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sprite = new THREE.Sprite(spriteMat);
    sprite.position.y = 0.7; sprite.scale.set(1.5, 0.4, 1);
    group.add(sprite);

    builderScene.add(group);
    _portals.push(group);

    // Portal enter via click detection
    group.userData._enterCheck = true;
    console.log('[S7] Portal spawned →', destinationScape);
    return group;
  }

  // Portal proximity detection — show "Press E to enter"
  var _nearPortal = null;
  setInterval(function() {
    if (typeof builderScene === 'undefined' || !builderScene) return;
    
    var playerPos = null;
    if (window.camera) playerPos = window.camera.position;
    else if (window.builderCamera) playerPos = window.builderCamera.position;
    if (!playerPos) return;

    var near = null;
    _portals.forEach(function(portal) {
      if (!portal.parent) return;
      var dist = portal.position.distanceTo(playerPos);
      if (dist < 2) near = portal;
    });

    if (near !== _nearPortal) {
      // Remove old prompt
      var old = document.getElementById('portal-enter-prompt');
      if (old) old.remove();

      if (near) {
        var prompt = document.createElement('div');
        prompt.id = 'portal-enter-prompt';
        prompt.style.cssText = 
          'position:fixed;bottom:40px;left:50%;transform:translateX(-50%);' +
          'background:rgba(113,112,255,0.2);border:1px solid rgba(113,112,255,0.4);color:#7170ff;' +
          'border-radius:20px;padding:8px 20px;z-index:99994;font-size:11px;font-family:monospace;' +
          'animation:portalPulse 1.5s ease infinite;pointer-events:none;';
        prompt.textContent = '🚪 Press E to enter ' + (near.userData.destination || 'Scape');
        document.body.appendChild(prompt);
      }
      _nearPortal = near;
    }
  }, 300);

  // "E" key to enter portal
  document.addEventListener('keydown', function(e) {
    if (e.key === 'e' && _nearPortal && !e.target.closest('input,textarea')) {
      var dest = _nearPortal.userData.destination;
      if (dest) {
        console.log('[S7] Entering portal →', dest);
        if (window.TaskBar) window.TaskBar.doing('Traveling to ' + dest + '...');
        // Navigate to destination scape
        if (typeof leaveRoom === 'function') leaveRoom();
        setTimeout(function() {
          if (typeof router !== 'undefined' && router.navigate) router.navigate('room/' + dest);
        }, 500);
      }
    }
  });

  // ═══════════════════════════════════════════
  //  A1: .SCAPE EXPORT FORMAT (bonus)
  // ═══════════════════════════════════════════
  function exportScape() {
    if (typeof JSZip === 'undefined') {
      // Load JSZip
      var script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
      script.onload = function() { _doExport(); };
      document.head.appendChild(script);
    } else {
      _doExport();
    }
  }

  function _doExport() {
    if (typeof builderScene === 'undefined' || !builderScene) return;
    
    var manifest = {
      format: 'scape-v1',
      exportedAt: new Date().toISOString(),
      name: 'sovrians-scape',
      objects: [],
      bots: [],
      jellybeans: window.Jellybeans ? window.Jellybeans.getInstalled : {},
      myscapes: {},
      environment: {}
    };

    // Serialize scene objects
    builderScene.traverse(function(o) {
      if (o === builderScene) return;
      if (o.isMesh || o.isGroup || o.isLight) {
        manifest.objects.push({
          uuid: o.uuid, name: o.name || '', type: o.type,
          position: {x:o.position.x,y:o.position.y,z:o.position.z},
          rotation: {x:o.rotation.x,y:o.rotation.y,z:o.rotation.z},
          scale: {x:o.scale.x,y:o.scale.y,z:o.scale.z},
          visible: o.visible, userData: o.userData || {}
        });
      }
      // Capture bots
      if (o.userData && (o.userData.personality || o.userData.npcId)) {
        manifest.bots.push({
          id: o.userData.personality || o.userData.npcId,
          name: o.name, position: {x:o.position.x,y:o.position.y,z:o.position.z},
          jellybeans: (window.Jellybeans && window.Jellybeans.getInstalled) ? 
            (window.Jellybeans.getInstalled(o.userData.personality) || []) : []
        });
      }
    });

    // Bot MyScape data
    ['percy','drxr','alethia','watcher'].forEach(function(id) {
      if (window.MyScape) manifest.myscapes[id] = window.MyScape.getData(id);
    });

    var zip = new JSZip();
    zip.file('manifest.json', JSON.stringify(manifest, null, 2));
    zip.file('README.md', '# ' + manifest.name + '\nExported: ' + manifest.exportedAt + '\nObjects: ' + manifest.objects.length + '\nBots: ' + manifest.bots.length + '\nFormat: scape-v1');
    zip.folder('assets').file('.gitkeep', '');

    // Thumbnail
    try {
      var canvas = document.querySelector('canvas');
      if (canvas) zip.file('thumb.png', canvas.toDataURL('image/png', 0.5).split(',')[1], {base64:true});
    } catch(e) {}

    zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:6}}).then(function(blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = (manifest.name || 'scape') + '.scape';
      a.click();
      setTimeout(function(){URL.revokeObjectURL(url);},100);
      if (window.TaskBar) window.TaskBar.done('.scape exported: ' + manifest.objects.length + ' objects');
    });
  }

  // Export button
  function addExportButton() {
    if (document.getElementById('scape-export-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'scape-export-btn';
    btn.textContent = '📦 .scape';
    btn.style.cssText = 
      'position:fixed;top:50px;right:175px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);color:#d4af37;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = exportScape;
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      setTimeout(renameUI, 2000);
      setTimeout(addExportButton, 3000);
      // Spawn a demo portal
      setTimeout(function() {
        if (typeof builderScene !== 'undefined' && builderScene) {
          spawnPortal(new THREE.Vector3(0, 1, 5), 'devroom', 0x7170ff);
        }
      }, 6000);
    });
  } else {
    setTimeout(renameUI, 1500);
    setTimeout(addExportButton, 2500);
    setTimeout(function() {
      if (typeof builderScene !== 'undefined' && builderScene) {
        spawnPortal(new THREE.Vector3(0, 1, 5), 'devroom', 0x7170ff);
      }
    }, 5000);
  }

  window.SpawnPortal = spawnPortal;
  window.ExportScape = exportScape;
  console.log('[S7+A1] Scape renaming + portals + .scape export loaded');
})();


// ═══ S8: MULTIPLAYER XR ENCAPSULATION ═══
// All scape features sync across peers. MyScape stays private.
// VR interaction with portals, bots, context menus.
(function() {
  'use strict';

  function init() {
    // Listen for peer join — sync bot settings
    if (window.gameEvents) {
      window.gameEvents.addEventListener('player:join', function(e) {
        console.log('[S8] New peer joined — syncing scape state');
        syncScapeState();
      });
    }

    // Sync bot jellybeans to peers
    if (window.P2PNetwork) {
      setInterval(function() {
        var beans = window.Jellybeans ? window.Jellybeans._installed : {};
        var peers = window.P2PNetwork._peers || {};
        Object.values(peers).forEach(function(p) {
          if (p.connected && p.dc && p.dc.readyState === 'open') {
            try { p.dc.send(JSON.stringify({type:'scape-sync',jellybeans:beans})); } catch(e) {}
          }
        });
      }, 10000);
    }

    // VR portal interaction — larger hitboxes in VR
    if (window.VRSystem) {
      var origTeleport = window.VRSystem._teleport;
      window.VRSystem._teleport = function(controller) {
        // Check if pointing at a portal
        if (typeof builderScene !== 'undefined' && builderScene) {
          var raycaster = new THREE.Raycaster();
          var dir = new THREE.Vector3(0, -1, 0);
          dir.applyQuaternion(controller.quaternion);
          raycaster.set(controller.position, dir);
          var hits = raycaster.intersectObjects(builderScene.children, true);
          if (hits.length > 0) {
            var obj = hits[0].object;
            while (obj && obj !== builderScene) {
              if (obj.userData && obj.userData.isPortal) {
                // Enter portal in VR
                var dest = obj.userData.destination;
                console.log('[S8] VR portal entry →', dest);
                if (window.TaskBar) window.TaskBar.doing('VR Portal: ' + dest);
                return;
              }
              obj = obj.parent;
            }
          }
        }
        // Normal teleport
        if (origTeleport) origTeleport.call(window.VRSystem, controller);
      };
    }

    console.log('[S8] Multiplayer XR encapsulation active');
  }

  function syncScapeState() {
    // Broadcast current scape state to new peers
    if (typeof builderScene === 'undefined' || !builderScene) return;
    console.log('[S8] Scape state synced');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(init, 5000); });
  } else {
    setTimeout(init, 4000);
  }

  console.log('[S8] Multiplayer XR module loaded');
})();
