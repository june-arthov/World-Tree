// ═══ I1-I4: RAYTRACE INTERACTION SYSTEM ═══
// Unified desktop/VR/gamepad point-and-click with raytracing
// Right-click pull-down menu on hit objects
// Priority phase — merged S5 upgrade

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  RAYTRACE ENGINE — shared across all inputs
  // ═══════════════════════════════════════════
  var RayEngine = {
    _raycaster: new THREE.Raycaster(),
    _lastHit: null,
    _lastHitTime: 0,
    _hitCache: null,
    _hitCacheTime: 0,
    _reticle: null,

    init: function() {
      this._raycaster.far = 100;
      this._raycaster.near = 0.1;
      this._buildReticle();
    },

    _buildReticle: function() {
      // Floating reticle for gamepad/VR pointer
      if (this._reticle) return;
      var geo = new THREE.RingGeometry(0.02, 0.04, 16);
      var mat = new THREE.MeshBasicMaterial({ color: 0x7170ff, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false });
      this._reticle = new THREE.Mesh(geo, mat);
      this._reticle.name = '__raytrace_reticle__';
      this._reticle.visible = false;
      if (typeof builderScene !== 'undefined' && builderScene) builderScene.add(this._reticle);
    },

    // Cast ray from origin + direction. Returns {object, point, normal, distance, rootObject, category}
    cast: function(origin, direction) {
      if (typeof builderScene === 'undefined' || !builderScene) return null;
      
      // Cache for 50ms (same frame)
      var now = performance.now();
      if (this._hitCache && (now - this._hitCacheTime) < 50) return this._hitCache;

      this._raycaster.set(origin, direction);
      var hits = this._raycaster.intersectObjects(builderScene.children, true);
      
      if (hits.length === 0) {
        this._lastHit = null;
        this._hitCache = null;
        this._hideReticle();
        return null;
      }

      var hit = hits[0];
      var obj = hit.object;

      // Walk up to find root object with userData
      var root = obj;
      var category = 'object';
      while (root && root.parent !== builderScene) {
        if (root.userData) {
          if (root.userData.isPossessed || root.userData.personality) { category = 'bot'; break; }
          if (root.userData.isPlayer) { category = 'player'; break; }
          if (root.userData.isPortal) { category = 'portal'; break; }
          if (root.userData.npcId) { category = 'bot'; break; }
          if (root.userData.isBillboard) { category = 'bot'; break; }
          if (root.userData.myScapeMedia) { category = 'media'; break; }
          if (root.userData.isEnvironment) { category = 'environment'; break; }
          if (root.userData.isWalkable) { category = 'floor'; break; }
          if (root.name === '__scape_portal__') { category = 'portal'; break; }
        }
        root = root.parent;
      }

      // Material analysis
      var materialInfo = {};
      if (obj.material) {
        var mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (mat.color) materialInfo.hex = '#' + mat.color.getHexString();
        if (mat.roughness !== undefined) materialInfo.roughness = mat.roughness.toFixed(2);
        if (mat.metalness !== undefined) materialInfo.metalness = mat.metalness.toFixed(2);
      }

      var result = {
        object: root,
        hitObject: obj,
        point: hit.point.clone(),
        normal: hit.face ? hit.face.normal.clone() : new THREE.Vector3(0,1,0),
        distance: hit.distance,
        category: category,
        name: root.name || obj.name || 'Object',
        uuid: root.uuid,
        material: materialInfo,
        hasRigidBody: !!(root.userData && root.userData._rb),
        hasUserData: !!(root.userData && Object.keys(root.userData).length > 0)
      };

      this._lastHit = result;
      this._lastHitTime = now;
      this._hitCache = result;
      this._hitCacheTime = now;

      // Update reticle position
      this._showReticle(hit.point, hit.face ? hit.face.normal : new THREE.Vector3(0,1,0));

      return result;
    },

    _showReticle: function(point, normal) {
      if (!this._reticle) return;
      if (typeof builderScene === 'undefined' || !builderScene) return;
      if (!this._reticle.parent) builderScene.add(this._reticle);
      this._reticle.position.copy(point).add(normal.clone().multiplyScalar(0.01));
      this._reticle.lookAt(point.clone().add(normal));
      this._reticle.visible = true;
    },

    _hideReticle: function() {
      if (this._reticle) this._reticle.visible = false;
    },

    getLastHit: function() { return this._lastHit; }
  };

  // ═══════════════════════════════════════════
  //  I2: ENHANCED CONTEXT MENU — object-specific
  // ═══════════════════════════════════════════
  var ContextMenu = {
    _menu: null,
    _open: false,
    _hit: null,

    build: function() {
      if (document.getElementById('ray-context-menu')) return;
      var menu = document.createElement('div');
      menu.id = 'ray-context-menu';
      menu.style.cssText = 
        'position:fixed;background:rgba(5,5,10,0.97);border:1px solid rgba(113,112,255,0.25);border-radius:8px;' +
        'padding:3px 0;z-index:99999;font-family:monospace;display:none;min-width:180px;max-height:420px;overflow-y:auto;' +
        'box-shadow:0 4px 20px rgba(0,0,0,0.7);scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.04) transparent;';
      document.body.appendChild(menu);
      this._menu = menu;
    },

    show: function(x, y, hit) {
      if (!this._menu) this.build();
      this._hit = hit;
      this._open = true;

      var items = this._getItems(hit);
      var html = '';
      
      // Header showing what was hit
      html += '<div style="padding:5px 12px;color:#555;font-size:7px;border-bottom:1px solid rgba(255,255,255,0.04);margin-bottom:3px;">' +
        '🎯 ' + hit.category.toUpperCase() + ': ' + (hit.name || 'object') + 
        (hit.material.hex ? ' · ' + hit.material.hex : '') +
        '</div>';

      items.forEach(function(item) {
        if (item === '---') { html += '<div style="border-top:1px solid rgba(255,255,255,0.03);margin:2px 0;"></div>'; return; }
        html += '<div style="padding:5px 12px;color:#ccc;font-size:9px;cursor:pointer;" ' +
          'onmouseenter="this.style.background=\'rgba(113,112,255,0.12)\';this.style.color=\'#7170ff\'" ' +
          'onmouseleave="this.style.background=\'transparent\';this.style.color=\'#ccc\'" ' +
          'onclick="window._doAction(\'' + item.action + '\',\'' + item.data + '\');document.getElementById(\'ray-context-menu\').style.display=\'none\'">' +
          item.icon + ' ' + item.label + (item.hotkey ? '<span style="color:#555;font-size:7px;margin-left:4px;">' + item.hotkey + '</span>' : '') +
          '</div>';
      });

      this._menu.innerHTML = html;
      this._menu.style.left = Math.min(x, window.innerWidth - 200) + 'px';
      this._menu.style.top = Math.min(y, window.innerHeight - 300) + 'px';
      this._menu.style.display = 'block';
    },

    hide: function() {
      this._open = false;
      if (this._menu) this._menu.style.display = 'none';
    },

    _getItems: function(hit) {
      var cat = hit.category;
      var name = hit.name || '';

      if (cat === 'bot') {
        var botId = (hit.object.userData && (hit.object.userData.personality || hit.object.userData.npcId)) || name;
        return [
          {icon:'💬',label:'Talk to ' + name, action:'talk-bot', data:botId, hotkey:'T'},
          {icon:'👤',label:'View Profile', action:'profile-bot', data:botId},
          {icon:'🔍',label:'BOOP Verify', action:'boop-bot', data:botId, hotkey:'B'},
          {icon:'🎯',label:'Assign Quest', action:'quest-bot', data:botId},
          '---',
          {icon:'🔧',label:'BOT PROPS', action:'props-bot', data:botId},
          {icon:'📡',label:'COMS Settings', action:'coms-bot', data:botId},
          {icon:'🍬',label:'Manage Jellybeans', action:'jellybeans-bot', data:botId},
          '---',
          {icon:'👁️',label:'Follow Me', action:'follow-bot', data:botId},
          {icon:'📍',label:'Send Home', action:'home-bot', data:botId},
          {icon:'🔮',label:'Open MyScape', action:'myscape-bot', data:botId},
        ];
      }

      if (cat === 'object') return [
        {icon:'🔍',label:'Inspect ' + name, action:'inspect-obj', data:hit.uuid, hotkey:'I'},
        {icon:'✏️',label:'Edit Transform', action:'edit-obj', data:hit.uuid},
        {icon:'🏷️',label:'Tag Object', action:'tag-obj', data:hit.uuid},
        {icon:'📋',label:'Copy Position', action:'copy-pos', data:JSON.stringify({x:Math.round(hit.point.x*100)/100,y:Math.round(hit.point.y*100)/100,z:Math.round(hit.point.z*100)/100})},
        '---',
        {icon:'🎨',label:'Change Material', action:'material-obj', data:hit.uuid},
        {icon:'🔄',label:'Make Walkable', action:'walkable-obj', data:hit.uuid},
        {icon:'💡',label:'Add Point Light Here', action:'light-here', data:JSON.stringify(hit.point)},
        '---',
        {icon:'📦',label:'Add to Inventory', action:'inv-obj', data:hit.uuid},
        {icon:'🗑️',label:'Delete', action:'delete-obj', data:hit.uuid, hotkey:'Del'},
      ];

      if (cat === 'portal') return [
        {icon:'🚪',label:'Enter Gateway', action:'enter-portal', data:hit.object.userData ? hit.object.userData.destination : '', hotkey:'E'},
        {icon:'🔒',label:'Lock Gateway', action:'lock-portal'},
        {icon:'🔗',label:'Set Destination Scape', action:'dest-portal'},
        {icon:'🗑️',label:'Remove Portal', action:'delete-portal'},
      ];

      if (cat === 'media') return [
        {icon:'👁️',label:'View Media', action:'view-media', data:hit.uuid},
        {icon:'💾',label:'Download', action:'download-media', data:hit.uuid},
        {icon:'🗑️',label:'Remove from MyScape', action:'delete-media', data:hit.uuid},
      ];

      if (cat === 'floor') return [
        {icon:'📍',label:'Teleport Here', action:'teleport-here', data:JSON.stringify(hit.point), hotkey:'G'},
        {icon:'💡',label:'Place Light', action:'light-here', data:JSON.stringify(hit.point)},
        {icon:'🌱',label:'Plant Seed', action:'plant-seed', data:JSON.stringify(hit.point)},
      ];

      // Default scape menu
      return [
        {icon:'🌌',label:'Scape Settings', action:'scape-settings'},
        {icon:'💾',label:'Save Scape', action:'save-scape', hotkey:'Ctrl+S'},
        {icon:'📸',label:'Take Screenshot', action:'screenshot'},
        {icon:'📦',label:'Export .scape', action:'export-scape'},
        '---',
        {icon:'✨',label:'Spawn Elemental', action:'spawn-element'},
        {icon:'🤖',label:'AI Build...', action:'ai-build'},
        {icon:'🔮',label:'Open Terminal', action:'open-term'},
        {icon:'🚪',label:'Place Portal', action:'place-portal'},
      ];
    }
  };

  // ═══════════════════════════════════════════
  //  ACTION DISPATCHER
  // ═══════════════════════════════════════════
  window._doAction = function(action, data) {
    console.log('[RAYTRACE] Action:', action, data);
    
    if (action === 'talk-bot' && data && window.RoomChat) { window.RoomChat.open(); window.RoomChat.switchTab(data); }
    if (action === 'props-bot' && data && window.BotProps) window.BotProps.open(data);
    if (action === 'coms-bot' && data && window.COMS) window.COMS.open(data);
    if (action === 'myscape-bot' && data && window.MyScape) window.MyScape.open(data);
    if (action === 'boop-bot' && window.TaskBar) window.TaskBar.thinking('BOOP: verifying bot...');
    if (action === 'open-term' && window.AgentTerminal) window.AgentTerminal.toggle();
    if (action === 'save-scape' && typeof window.saveRoomScene === 'function') window.saveRoomScene();
    if (action === 'export-scape' && window.ExportScape) window.ExportScape();
    if (action === 'ai-build') {
      var desc = prompt('🤖 Describe what to build:');
      if (desc && window.SceneBuilder) window.SceneBuilder.build(desc);
    }
    if (action === 'teleport-here' && data) {
      try { var p = JSON.parse(data); if (window.camera) { window.camera.position.set(p.x, p.y+1.6, p.z); } } catch(e) {}
    }
    if (action === 'light-here' && data && typeof builderScene !== 'undefined' && builderScene) {
      try { var lp = JSON.parse(data); var light = new THREE.PointLight(0xd4af37, 1, 10); light.position.set(lp.x, lp.y+1, lp.z); builderScene.add(light); } catch(e) {}
    }
    if (action === 'delete-obj' && data && typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) { if (o.uuid === data) { o.parent.remove(o); if(o.geometry)o.geometry.dispose(); if(o.material)o.material.dispose(); } });
    }
    if (action === 'copy-pos' && data) { navigator.clipboard.writeText(data).catch(function(){}); }
    if (action === 'walkable-obj' && data && typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) { if (o.uuid === data) { o.userData.walkable = true; if(window.TaskBar)window.TaskBar.done('Tagged as walkable'); } });
    }
    if (action === 'plant-seed' && data) { if (window.TaskBar) window.TaskBar.done('Seed planted'); }
    if (action === 'spawn-element') { if (window.SceneBuilder) window.SceneBuilder.build('a glowing elemental orb'); }
    if (action === 'place-portal') { if (window.SpawnPortal && window.camera) window.SpawnPortal(window.camera.position.clone(), 'new-scape', 0x7170ff); }
    
    ContextMenu.hide();
  };

  // ═══════════════════════════════════════════
  //  I1: DESKTOP RIGHT-CLICK (raytrace)
  // ═══════════════════════════════════════════
  function setupDesktop() {
    document.addEventListener('contextmenu', function(e) {
      var canvas = document.querySelector('canvas');
      if (!canvas) return;
      var rect = canvas.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
      e.preventDefault();

      // Raytrace from camera through mouse
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      var raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(mouse, window.camera || window.builderCamera);
      
      var hits = raycaster.intersectObjects(builderScene.children, true);
      var hit = null;
      if (hits.length > 0) {
        var obj = hits[0].object;
        var root = obj;
        while (root && root.parent !== builderScene) {
          if (root.userData && (root.userData.isPossessed || root.userData.personality || root.userData.npcId || root.userData.isPortal)) break;
          root = root.parent;
        }
        var cat = 'object';
        if (root.userData) {
          if (root.userData.isPossessed || root.userData.personality || root.userData.npcId) cat = 'bot';
          else if (root.userData.isPortal) cat = 'portal';
        }
        var matInfo = {};
        if (obj.material) {
          var mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (mat.color) matInfo.hex = '#' + mat.color.getHexString();
        }
        hit = { object: root, hitObject: obj, point: hits[0].point.clone(), category: cat, name: root.name || obj.name || 'Object', uuid: root.uuid, material: matInfo };
      }

      ContextMenu.show(e.clientX, e.clientY, hit || {category:'scape',name:'scape',uuid:'',material:{},object:{userData:{}}});
    });

    // Left click to dismiss
    document.addEventListener('click', function() { ContextMenu.hide(); });
  }

  // ═══════════════════════════════════════════
  //  I3: VR CONTROLLER INTERACTION
  // ═══════════════════════════════════════════
  function setupVR() {
    if (!window.VRSystem) { setTimeout(setupVR, 2000); return; }

    // Hook into VR controller for context menu
    var origSetup = window.VRSystem._setupControllers;
    if (origSetup) {
      window.VRSystem._setupControllers = function() {
        origSetup.call(window.VRSystem);
        
        // Add right-click equivalent: long-press trigger on right controller
        var pressStart = 0;
        window.VRSystem._controllers.forEach(function(ctrl, i) {
          if (i === 1) { // Right controller
            ctrl.addEventListener('selectstart', function() { pressStart = Date.now(); });
            ctrl.addEventListener('selectend', function() {
              if (Date.now() - pressStart > 500) {
                // Long press = context menu
                var hit = RayEngine.cast(ctrl.position, new THREE.Vector3(0,0,-1).applyQuaternion(ctrl.quaternion));
                if (hit) {
                  ContextMenu.show(window.innerWidth/2, window.innerHeight/2, hit);
                }
              }
            });
          }
          // Grip button = context menu immediately
          if (i === 0) { // Left controller
            ctrl.addEventListener('squeezestart', function() {
              var hit = RayEngine.cast(ctrl.position, new THREE.Vector3(0,-1,0).applyQuaternion(ctrl.quaternion));
              if (hit) ContextMenu.show(window.innerWidth/2, window.innerHeight/2, hit);
            });
          }
        });
      };
    }

    console.log('[I3] VR context menu wired');
  }

  // ═══════════════════════════════════════════
  //  I4: GAMEPAD SUPPORT
  // ═══════════════════════════════════════════
  var GamepadSystem = {
    _active: false,
    _pointer: new THREE.Vector2(0.5, 0.5),
    _sensitivity: 0.03,
    _menuOpen: false,
    _lastButtonState: {},

    init: function() {
      window.addEventListener('gamepadconnected', function(e) {
        console.log('[I4] Gamepad connected:', e.gamepad.id);
        GamepadSystem._active = true;
      });
      window.addEventListener('gamepaddisconnected', function() {
        GamepadSystem._active = false;
      });
      this._loop();
    },

    _loop: function() {
      var gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
      var gp = gamepads[0];
      if (!gp || !GamepadSystem._active) { requestAnimationFrame(GamepadSystem._loop); return; }

      // Left stick → move reticle
      var lx = gp.axes[0], ly = gp.axes[1];
      if (Math.abs(lx) > 0.1 || Math.abs(ly) > 0.1) {
        GamepadSystem._pointer.x += lx * GamepadSystem._sensitivity;
        GamepadSystem._pointer.y -= ly * GamepadSystem._sensitivity;
        GamepadSystem._pointer.x = Math.max(0, Math.min(1, GamepadSystem._pointer.x));
        GamepadSystem._pointer.y = Math.max(0, Math.min(1, GamepadSystem._pointer.y));
      }

      // A button (index 0) = click / select
      if (gp.buttons[0] && gp.buttons[0].pressed && !GamepadSystem._lastButtonState[0]) {
        GamepadSystem._click();
      }

      // B button (index 1) = context menu
      if (gp.buttons[1] && gp.buttons[1].pressed && !GamepadSystem._lastButtonState[1]) {
        GamepadSystem._contextMenu();
      }

      // X button (index 2) = teleport to reticle
      if (gp.buttons[2] && gp.buttons[2].pressed && !GamepadSystem._lastButtonState[2]) {
        GamepadSystem._teleport();
      }

      // Y button (index 3) = dismiss menu
      if (gp.buttons[3] && gp.buttons[3].pressed && !GamepadSystem._lastButtonState[3]) {
        ContextMenu.hide();
      }

      // Store button states
      for (var i = 0; i < gp.buttons.length; i++) {
        GamepadSystem._lastButtonState[i] = gp.buttons[i].pressed;
      }

      // Raytrace from camera through reticle position
      if (typeof builderScene !== 'undefined' && builderScene && (window.camera || window.builderCamera)) {
        var cam = window.camera || window.builderCamera;
        var dir = new THREE.Vector3(0, 0, -1);
        dir.applyQuaternion(cam.quaternion);
        // Offset by reticle position
        var offsetX = (GamepadSystem._pointer.x - 0.5) * 0.5;
        var offsetY = (GamepadSystem._pointer.y - 0.5) * 0.3;
        dir.x += offsetX; dir.y += offsetY; dir.normalize();
        var hit = RayEngine.cast(cam.position, dir);
        
        // Show reticle indicator on screen
        var indicator = document.getElementById('gamepad-reticle');
        if (!indicator) {
          indicator = document.createElement('div');
          indicator.id = 'gamepad-reticle';
          indicator.style.cssText = 'position:fixed;width:16px;height:16px;border:2px solid #7170ff;border-radius:50%;pointer-events:none;z-index:99999;transform:translate(-50%,-50%);';
          document.body.appendChild(indicator);
        }
        indicator.style.left = (GamepadSystem._pointer.x * window.innerWidth) + 'px';
        indicator.style.top = (GamepadSystem._pointer.y * window.innerHeight) + 'px';
        indicator.style.display = GamepadSystem._active ? 'block' : 'none';
      }

      requestAnimationFrame(GamepadSystem._loop);
    },

    _click: function() {
      var hit = RayEngine.getLastHit();
      if (hit && hit.category === 'portal') {
        window._doAction('enter-portal', hit.object.userData ? hit.object.userData.destination : '');
      }
      // Select object
      if (hit && window.WireframeSelect) window.WireframeSelect.select(hit.object);
    },

    _contextMenu: function() {
      var hit = RayEngine.getLastHit();
      if (hit) {
        ContextMenu.show(window.innerWidth/2, window.innerHeight/2, hit);
      }
    },

    _teleport: function() {
      var hit = RayEngine.getLastHit();
      if (hit && hit.point && window.camera) {
        window.camera.position.set(hit.point.x, hit.point.y + 1.6, hit.point.z);
      }
    }
  };

  // ═══════════════════════════════════════════
  //  KEYBOARD SHORTCUTS
  // ═══════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    var hit = RayEngine.getLastHit();
    if (!hit) return;
    if (e.target.closest('input,textarea')) return;

    if (e.key === 't' && hit.category === 'bot') window._doAction('talk-bot', hit.object.userData ? (hit.object.userData.personality || hit.object.userData.npcId) : hit.name);
    if (e.key === 'b' && hit.category === 'bot') window._doAction('boop-bot');
    if (e.key === 'i' && hit.category === 'object') window._doAction('inspect-obj', hit.uuid);
    if (e.key === 'Delete' && hit.category === 'object') window._doAction('delete-obj', hit.uuid);
    if (e.key === 'g') window._doAction('teleport-here', JSON.stringify(hit.point));
    if (e.key === 'e' && hit.category === 'portal') window._doAction('enter-portal', hit.object.userData ? hit.object.userData.destination : '');
  });

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  RayEngine.init();
  ContextMenu.build();
  setupDesktop();
  setTimeout(setupVR, 3000);
  GamepadSystem.init();

  window.RayEngine = RayEngine;
  window.ContextMenu = ContextMenu;
  window.GamepadSystem = GamepadSystem;
  console.log('[I1-I4] Raytrace interaction system loaded — desktop/VR/gamepad');
})();
