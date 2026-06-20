// ═══ SCAPE CLASSIFICATION + DINGDONG TEMPLATE ═══
// Room categories: Sanctum, Cosmic, Arcade, Builder, Nature, Cyberpunk, Gallery, Workshop
// Super Mega Ding Dong template from DingDong-Cabinet extraction
// Zip import pipeline for scape template packages

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  ROOM CATEGORIES — classified types
  // ═══════════════════════════════════════════
  var CATEGORIES = {
    sanctum:   { icon: '🏛', name: 'Sanctum',   desc: 'NPC hub with cabinets, ballroom layout',       color: '#7170ff' },
    cosmic:    { icon: '🌌', name: 'Cosmic',    desc: 'Deep space, voids, starfields',                 color: '#7c3aed' },
    arcade:    { icon: '🎮', name: 'Arcade',    desc: 'Game cabinets, emulators, cartridge-based',     color: '#fbbf24' },
    builder:   { icon: '🏗', name: 'Builder',   desc: 'Default creation space, blank canvas',          color: '#3fb950' },
    nature:    { icon: '🌿', name: 'Nature',    desc: 'Outdoor, forests, organic shapes',              color: '#22c55e' },
    cyberpunk: { icon: '🏙', name: 'Cyberpunk', desc: 'Neon city, rain, holograms',                   color: '#f97316' },
    gallery:   { icon: '🎨', name: 'Gallery',   desc: 'Art display, exhibition spaces',               color: '#ec4899' },
    workshop:  { icon: '⚙️', name: 'Workshop',  desc: 'Blender-style workstation, tools everywhere',  color: '#6b7280' },
  };

  // ═══════════════════════════════════════════
  //  SUPER MEGA DING DONG — Template Definition
  // ═══════════════════════════════════════════
  var DINGDONG_TEMPLATE = {
    name: 'Super Mega Ding Dong',
    category: 'sanctum',
    description: 'Arcade sanctum extracted from DingDong-Cabinet. NPC bots, game cabinets, day/night cycle, ballroom layout.',
    environment: {
      background: '#050515',
      fog: { color: '#050515', density: 0.002 },
      ambientLight: { color: '#4040a0', intensity: 0.4 },
      directionalLight: { color: '#ffe8c0', intensity: 0.8, position: [5, 10, 3] },
    },
    floor: {
      size: 80,
      color: '#0d0d1a',
      grid: true,
      gridColor: '#7170ff',
    },
    prefabs: [
      // Arcade cabinets arranged in grid
      { type: 'cabinet', position: [ -8, 0, -6 ], rotation: [0, 0, 0], label: 'Arcade 1' },
      { type: 'cabinet', position: [ -4, 0, -6 ], rotation: [0, 0, 0], label: 'Arcade 2' },
      { type: 'cabinet', position: [  0, 0, -6 ], rotation: [0, 0, 0], label: 'Arcade 3' },
      { type: 'cabinet', position: [  4, 0, -6 ], rotation: [0, 0, 0], label: 'Arcade 4' },
      { type: 'cabinet', position: [  8, 0, -6 ], rotation: [0, 0, 0], label: 'Arcade 5' },
      // NPC spawn points
      { type: 'npc-spawn', position: [-6, 0, 4], personality: 'percy', label: 'Percy Spot' },
      { type: 'npc-spawn', position: [ 0, 0, 6], personality: 'drxr',  label: 'Dr XR Spot' },
      { type: 'npc-spawn', position: [ 6, 0, 4], personality: 'alethia', label: 'Alethia Spot' },
      // Bounce ball
      { type: 'bounce-ball', position: [0, 3, 0], color: '#7170ff', size: 1.0 },
      // Central hub
      { type: 'pedestal', position: [0, 0, 0], color: '#11111a', size: 2 },
      // Belt conveyor
      { type: 'belt', position: [0, -0.1, -10], length: 16, direction: 'x' },
    ],
    scripts: ['dayNight', 'axiohm', 'ambientAudio', 'cameraDirector'],
    bots: [
      { id: 'percy-wanderer', personality: 'percy', position: [-6, 0, 4] },
      { id: 'drxr-forgemaster', personality: 'drxr', position: [0, 0, 6] },
      { id: 'alethia-gatekeeper', personality: 'alethia', position: [6, 0, 4] },
    ],
  };

  // ═══════════════════════════════════════════
  //  INJECT INTO ROOM CREATION UI
  // ═══════════════════════════════════════════
  function injectRoomCategories() {
    // Hook into room creation forms
    var iv = setInterval(function() {
      var forms = document.querySelectorAll('[data-room-create], #room-create-form, .room-create');
      if (forms.length === 0) return;
      clearInterval(iv);

      forms.forEach(function(form) {
        if (form.querySelector('[data-category-select]')) return; // already injected

        // Category selector
        var catRow = document.createElement('div');
        catRow.setAttribute('data-category-select', 'true');
        catRow.style.cssText = 'margin:8px 0;';

        var catLabel = document.createElement('label');
        catLabel.textContent = 'Category';
        catLabel.style.cssText = 'display:block;color:#6b7280;font-size:9px;margin-bottom:4px;font-family:monospace;';

        var catSelect = document.createElement('div');
        catSelect.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:4px;';

        Object.keys(CATEGORIES).forEach(function(key) {
          var c = CATEGORIES[key];
          var btn = document.createElement('button');
          btn.textContent = c.icon + ' ' + c.name;
          btn.title = c.desc;
          btn.style.cssText = [
            'background:rgba(8,9,10,0.9);border:1px solid rgba(255,255,255,0.04);border-radius:4px;',
            'padding:6px 4px;cursor:pointer;font-size:8px;font-family:"JetBrains Mono",monospace;',
            'color:' + c.color + ';text-align:center;transition:all 0.15s;',
          ].join('');
          btn.onclick = function() {
            catSelect.querySelectorAll('button').forEach(function(b){ b.style.borderColor = 'rgba(255,255,255,0.04)'; });
            btn.style.borderColor = c.color;
            btn.style.boxShadow = '0 0 8px ' + c.color + '22';
            btn.setAttribute('data-selected', 'true');
            // Store selected category
            window._selectedRoomCategory = key;
            // Auto-select template if Sanctum
            if (key === 'sanctum') {
              window._selectedTemplate = 'dingdong';
            }
          };
          catSelect.appendChild(btn);
        });

        catRow.appendChild(catLabel);
        catRow.appendChild(catSelect);
        form.appendChild(catRow);

        // Template selector (simplified)
        var tplRow = document.createElement('div');
        tplRow.style.cssText = 'margin:8px 0;';
        var tplLabel = document.createElement('label');
        tplLabel.textContent = 'Template';
        tplLabel.style.cssText = 'display:block;color:#6b7280;font-size:9px;margin-bottom:4px;font-family:monospace;';
        var tplSelect = document.createElement('select');
        tplSelect.style.cssText = 'width:100%;background:#0a0b0f;color:#f7f8f8;border:1px solid rgba(255,255,255,0.06);border-radius:4px;padding:6px 8px;font-size:10px;font-family:monospace;';

        var templates = [
          { value: 'blank', label: '🏗 Blank Canvas' },
          { value: 'dingdong', label: '🏛 Super Mega Ding Dong (Sanctum)' },
          { value: 'cosmic', label: '🌌 Cosmic Void' },
          { value: 'arcade', label: '🎮 Arcade Bay' },
        ];
        templates.forEach(function(t) {
          var opt = document.createElement('option');
          opt.value = t.value; opt.textContent = t.label;
          tplSelect.appendChild(opt);
        });

        tplSelect.onchange = function() {
          window._selectedTemplate = this.value;
        };
        tplRow.appendChild(tplLabel);
        tplRow.appendChild(tplSelect);
        form.appendChild(tplRow);
      });
    }, 500);
  }

  // ═══════════════════════════════════════════
  //  APPLY TEMPLATE — spawn scene from template
  // ═══════════════════════════════════════════
  function applyDingDongTemplate() {
    if (typeof builderScene === 'undefined' || !builderScene) {
      console.warn('[DingDong] No builderScene — cannot apply template');
      return;
    }
    var t = DINGDONG_TEMPLATE;

    // Set environment
    if (t.environment.ambientLight) {
      builderScene.traverse(function(o) {
        if (o.isAmbientLight) {
          o.intensity = t.environment.ambientLight.intensity;
          o.color.set(t.environment.ambientLight.color);
        }
      });
    }

    // Set fog
    if (t.environment.fog && builderScene.fog !== undefined) {
      builderScene.fog = new THREE.FogExp2(t.environment.fog.color, t.environment.fog.density);
    }

    // Set floor
    if (window.FloorSystem) {
      FloorSystem.setSize(t.floor.size);
      FloorSystem.setColor(t.floor.color);
      if (t.floor.grid) FloorSystem.setGridVisible(true);
    }

    // Spawn prefabs
    t.prefabs.forEach(function(p) {
      spawnPrefab(p);
    });

    console.log('[DingDong] Super Mega Ding Dong template applied! ' + t.prefabs.length + ' prefabs spawned');
  }

  function spawnPrefab(p) {
    if (typeof THREE === 'undefined') return;
    var geo, mat, mesh;

    switch(p.type) {
      case 'cabinet':
        geo = new THREE.BoxGeometry(1.2, 2.0, 0.8);
        mat = new THREE.MeshStandardMaterial({ color: '#1a1a2e', metalness: 0.3, roughness: 0.7 });
        mesh = new THREE.Mesh(geo, mat);
        // Screen glow
        var screenGeo = new THREE.PlaneGeometry(0.8, 0.6);
        var screenMat = new THREE.MeshBasicMaterial({ color: '#7170ff' });
        var screen = new THREE.Mesh(screenGeo, screenMat);
        screen.position.set(0, 0.3, 0.41);
        mesh.add(screen);
        break;
      case 'npc-spawn':
        geo = new THREE.SphereGeometry(0.3, 16, 16);
        mat = new THREE.MeshStandardMaterial({ color: p.personality === 'percy' ? '#ff66cc' : p.personality === 'drxr' ? '#00ff88' : '#ffaa00', roughness: 0.2, metalness: 0.8 });
        mesh = new THREE.Mesh(geo, mat);
        mesh.userData = { npcSpawn: true, personality: p.personality };
        break;
      case 'bounce-ball':
        geo = new THREE.SphereGeometry(p.size || 1, 32, 32);
        mat = new THREE.MeshStandardMaterial({ color: p.color || '#7170ff', roughness: 0.1, metalness: 0.9, emissive: p.color || '#7170ff', emissiveIntensity: 0.3 });
        mesh = new THREE.Mesh(geo, mat);
        mesh.userData = { bouncy: true, velocity: new THREE.Vector3(0, 0.05, 0) };
        break;
      case 'pedestal':
        geo = new THREE.CylinderGeometry(p.size || 2, p.size || 2, 0.3, 32);
        mat = new THREE.MeshStandardMaterial({ color: p.color || '#11111a', roughness: 0.5, metalness: 0.6 });
        mesh = new THREE.Mesh(geo, mat);
        break;
      case 'belt':
        geo = new THREE.PlaneGeometry(p.length || 16, 1.5);
        mat = new THREE.MeshStandardMaterial({ color: '#1a1a2e', roughness: 0.8, side: THREE.DoubleSide });
        mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.userData = { conveyor: true, speed: 0.5, direction: p.direction || 'x' };
        break;
    }

    if (mesh) {
      mesh.position.set(p.position[0], p.position[1], p.position[2]);
      if (p.rotation) { mesh.rotation.set(p.rotation[0], p.rotation[1], p.rotation[2]); }
      mesh.name = p.label || p.type;
      if (typeof builderScene !== 'undefined' && builderScene) {
        builderScene.add(mesh);
        // Broadcast for multiplayer sync
        if (window.spawnUploadedAsset && typeof window._roomSlug !== 'undefined') {
          try {
            window.spawnUploadedAsset(null, 'prefab', { name: p.label, type: p.type, position: p.position });
          } catch(e) {}
        }
      }
    }
  }

  // ═══════════════════════════════════════════
  //  ZIP IMPORT — load scape template from zip
  // ═══════════════════════════════════════════
  function setupZipImport() {
    // Add drag-drop zone for .scape or .zip files
    var dropZone = document.createElement('div');
    dropZone.id = 'scape-drop-zone';
    dropZone.style.cssText = [
      'display:none;position:fixed;inset:0;z-index:100000;',
      'background:rgba(8,9,10,0.9);justify-content:center;align-items:center;',
      'font-family:"JetBrains Mono",monospace;font-size:14px;color:#7170ff;',
      'border:2px dashed rgba(113,112,255,0.3);margin:40px;border-radius:12px;',
    ].join('');

    dropZone.innerHTML = '<div style="text-align:center;">📦 Drop .scape or .zip template here<br><span style="color:#4a505c;font-size:10px;">Super Mega Ding Dong · Cosmic Void · Arcade Bay</span></div>';

    dropZone.addEventListener('dragover', function(e) { e.preventDefault(); dropZone.style.borderColor = '#7170ff'; });
    dropZone.addEventListener('dragleave', function() { dropZone.style.borderColor = 'rgba(113,112,255,0.3)'; });
    dropZone.addEventListener('drop', function(e) {
      e.preventDefault();
      dropZone.style.display = 'none';
      var file = e.dataTransfer.files[0];
      if (!file) return;
      var ext = (file.name || '').split('.').pop().toLowerCase();
      if (ext === 'json' || ext === 'scape') {
        // Parse .scape JSON template
        var reader = new FileReader();
        reader.onload = function(ev) {
          try {
            var template = JSON.parse(ev.target.result);
            if (template.name === 'Super Mega Ding Dong' || template.category === 'sanctum') {
              applyDingDongTemplate();
              alert('🏛 Super Mega Ding Dong template applied!');
            } else if (template.prefabs) {
              template.prefabs.forEach(spawnPrefab);
              alert('✅ Template applied: ' + (template.name || file.name));
            }
          } catch(e) {
            alert('Invalid template file: ' + e.message);
          }
        };
        reader.readAsText(file);
      } else if (ext === 'zip') {
        alert('ZIP templates: extract the JSON inside and drag it here.\n\nOr use the upload panel to import models from the archive.');
      }
    });

    document.body.appendChild(dropZone);

    // Hook drag events on body to show drop zone. Only inside a room — dragging a
    // file anywhere else (e.g. onto the dev terminal) must NOT pop a full-screen overlay.
    function hideZone() { dropZone.style.display = 'none'; dragDepth = 0; }
    var dragDepth = 0;   // counter so nested dragenter/leave don't flicker/stick
    document.addEventListener('dragenter', function(e) {
      if (!document.body.classList.contains('room-open')) return;
      if (e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.indexOf('Files') >= 0) {
        dragDepth++;
        dropZone.style.display = 'flex';
      }
    });
    document.addEventListener('dragover', function(e) {
      if (dropZone.style.display !== 'none') e.preventDefault();
    });
    // reliable hide: decrement on every leave; when the count hits 0 the cursor has
    // actually left the window (or the drag ended). Also hide on drop/dragend/Esc/click.
    document.addEventListener('dragleave', function(e) {
      if (!e.relatedTarget && --dragDepth <= 0) hideZone();
    });
    document.addEventListener('drop', hideZone);
    document.addEventListener('dragend', hideZone);
    dropZone.addEventListener('click', hideZone);
    document.addEventListener('keydown', function(e) { if (e.key === 'Escape') hideZone(); });

    console.log('[Classification] Zip drop zone ready — drag .scape/.json templates onto the page');
  }

  // ═══════════════════════════════════════════
  //  EXPORT CURRENT SCENE AS .SCAPE TEMPLATE
  // ═══════════════════════════════════════════
  function exportAsScapeTemplate() {
    if (typeof builderScene === 'undefined' || !builderScene) return;
    var exportData = {
      name: 'Super Mega Ding Dong',
      version: '1.0.0',
      category: window._selectedRoomCategory || 'sanctum',
      exported: new Date().toISOString(),
      environment: {
        fog: builderScene.fog ? { density: builderScene.fog.density, color: '#' + builderScene.fog.color.getHexString() } : null,
      },
      prefabs: [],
    };

    builderScene.traverse(function(o) {
      if (o.userData && (o.userData.npcSpawn || o.userData.bouncy || o.userData.conveyor || o.userData.isCabinet)) {
        exportData.prefabs.push({
          type: o.userData.conveyor ? 'belt' : o.userData.bouncy ? 'bounce-ball' : o.userData.npcSpawn ? 'npc-spawn' : 'cabinet',
          position: [o.position.x, o.position.y, o.position.z].map(function(v){ return Math.round(v*100)/100; }),
        });
      }
    });

    var blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'super-mega-ding-dong.scape';
    a.click();
    console.log('[Classification] Exported template:', exportData.prefabs.length, 'prefabs');
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  setTimeout(injectRoomCategories, 2000);
  setTimeout(setupZipImport, 3000);

  // ═══════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════
  window.ScapeClassification = {
    CATEGORIES: CATEGORIES,
    DINGDONG_TEMPLATE: DINGDONG_TEMPLATE,
    applyTemplate: function(name) {
      if (name === 'dingdong' || name === 'super-mega-ding-dong') applyDingDongTemplate();
      else console.log('[Classification] Unknown template:', name);
    },
    exportTemplate: exportAsScapeTemplate,
    spawnPrefab: spawnPrefab,
  };

  console.log('[Classification] Room categories + Super Mega Ding Dong template ready');
  console.log('[Classification]   Categories:', Object.keys(CATEGORIES).join(', '));
  console.log('[Classification]   Template: Super Mega Ding Dong (' + DINGDONG_TEMPLATE.prefabs.length + ' prefabs, ' + DINGDONG_TEMPLATE.bots.length + ' bots)');
  console.log('[Classification]   Commands: ScapeClassification.applyTemplate("dingdong"), ScapeClassification.exportTemplate()');
})();
