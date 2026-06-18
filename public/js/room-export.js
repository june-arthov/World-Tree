// ═══ X8: .SOVRIANS EXPORT FORMAT ═══
// Portable room export: ZIP(manifest.json + assets/ + thumb.png)
// Deployed: Ultrawork Rush, Phase X8

window.RoomExport = {
  // ── EXPORT ROOM AS .sovrians ──
  exportRoom: async function(options) {
    options = options || {};
    if (typeof builderScene === 'undefined' || !builderScene) {
      console.warn('[X8] No builderScene for export');
      return null;
    }

    console.log('[X8] Exporting room...');
    var manifest = this._buildManifest(options);
    
    // Try to use JSZip if available (CDN), otherwise fallback to JSON download
    if (typeof JSZip !== 'undefined') {
      return this._exportZip(manifest, options);
    } else {
      return this._exportJson(manifest, options);
    }
  },

  // ── BUILD MANIFEST ──
  _buildManifest: function(options) {
    var objects = [];
    var lights = [];
    var materials = {};
    var materialIndex = 0;

    builderScene.traverse(function(o) {
      if (o === builderScene) return;

      // Objects
      if (o.isMesh || o.isGroup) {
        var entry = {
          id: o.uuid,
          name: o.name || '',
          type: o.type || (o.isMesh ? 'Mesh' : 'Group'),
          visible: o.visible,
          position: { x: o.position.x, y: o.position.y, z: o.position.z },
          rotation: { x: o.rotation.x, y: o.rotation.y, z: o.rotation.z },
          scale: { x: o.scale.x, y: o.scale.y, z: o.scale.z },
          userData: o.userData || {},
          parent: o.parent ? o.parent.uuid : null
        };

        if (o.isMesh && o.geometry) {
          entry.geometryType = o.geometry.type;
          if (o.material) {
            var matKey = o.material.uuid;
            if (!materials[matKey]) {
              var mat = {
                id: 'mat-' + (materialIndex++),
                type: o.material.type,
                color: o.material.color ? '#' + o.material.color.getHexString() : '#ffffff',
                roughness: o.material.roughness,
                metalness: o.material.metalness,
                opacity: o.material.opacity,
                transparent: o.material.transparent,
                emissive: o.material.emissive ? '#' + o.material.emissive.getHexString() : '#000000',
                emissiveIntensity: o.material.emissiveIntensity,
                wireframe: o.material.wireframe,
                side: o.material.side
              };
              materials[matKey] = mat;
            }
            entry.material = materials[matKey].id;
          }
        }

        objects.push(entry);
      }

      // Lights
      if (o.isLight) {
        lights.push({
          id: o.uuid,
          name: o.name || '',
          type: o.type || o.constructor.name,
          color: o.color ? '#' + o.color.getHexString() : '#ffffff',
          intensity: o.intensity,
          position: { x: o.position.x, y: o.position.y, z: o.position.z },
          visible: o.visible
        });
      }
    });

    // Environment
    var env = {};
    try {
      var savedEnv = JSON.parse(localStorage.getItem('wt-room-env') || '{}');
      env = savedEnv;
    } catch(e) {}

    // NPC config
    var npcs = [];
    if (window.SovrianNPCs) {
      window.SovrianNPCs.getAllIds().forEach(function(id) {
        npcs.push({ id: id, profile: window.SovrianNPCs.profiles[id].name });
      });
    }

    var manifest = {
      format: 'sovrians-v1',
      exportedAt: new Date().toISOString(),
      poem: {
        title: options.title || 'sovrians-box export',
        author: options.author || 'unknown',
        description: options.description || '',
        tags: options.tags || [],
        license: options.license || 'CC-BY-SA-4.0'
      },
      scene: {
        objectCount: objects.length,
        lightCount: lights.length,
        materialCount: Object.keys(materials).length
      },
      objects: objects,
      lights: lights,
      materials: Object.values(materials),
      environment: env,
      npcs: npcs,
      scripts: options.scripts || []
    };

    return manifest;
  },

  // ── EXPORT AS ZIP (with JSZip) ──
  _exportZip: async function(manifest, options) {
    var zip = new JSZip();
    
    // Add manifest
    zip.file('manifest.json', JSON.stringify(manifest, null, 2));
    
    // Add README
    zip.file('README.md', '# ' + (options.title || 'sovrians-box') + '\n\n' +
      'Exported: ' + new Date().toISOString() + '\n' +
      'Objects: ' + manifest.scene.objectCount + '\n' +
      'Lights: ' + manifest.scene.lightCount + '\n' +
      'Materials: ' + manifest.scene.materialCount + '\n\n' +
      'Open with: World-Tree OS / Dreamball Composer\n' +
      'Format: sovrians-v1\n');

    // Add assets placeholder
    var assetsFolder = zip.folder('assets');
    assetsFolder.file('.gitkeep', '');

    // Generate thumbnail from canvas
    try {
      var canvas = document.querySelector('canvas');
      if (canvas) {
        var thumbData = canvas.toDataURL('image/png', 0.5).split(',')[1];
        zip.file('thumb.png', thumbData, { base64: true });
      }
    } catch(e) {}

    // Generate and download
    var blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    this._download(blob, (options.title || 'sovrians-box') + '.sovrians');
    console.log('[X8] Export complete: ' + manifest.scene.objectCount + ' objects, ' + manifest.scene.lightCount + ' lights');
    return true;
  },

  // ── EXPORT AS JSON (fallback) ──
  _exportJson: function(manifest, options) {
    var json = JSON.stringify(manifest, null, 2);
    var blob = new Blob([json], { type: 'application/json' });
    this._download(blob, (options.title || 'sovrians-box') + '.sovrians.json');
    console.log('[X8] JSON export: ' + manifest.scene.objectCount + ' objects (no JSZip — zip export unavailable)');
    return true;
  },

  // ── DOWNLOAD HELPER ──
  _download: function(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function() {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  },

  // ── IMPORT .sovrians ──
  importRoom: async function(file) {
    console.log('[X8] Importing:', file.name);
    
    if (file.name.endsWith('.sovrians') && typeof JSZip !== 'undefined') {
      return this._importZip(file);
    } else if (file.name.endsWith('.sovrians.json') || file.name.endsWith('.json')) {
      return this._importJson(file);
    } else {
      console.warn('[X8] Unknown format:', file.name);
      return null;
    }
  },

  _importZip: async function(file) {
    var zip = await JSZip.loadAsync(file);
    var manifestFile = zip.file('manifest.json');
    if (!manifestFile) { console.warn('[X8] No manifest.json in .sovrians'); return null; }
    var manifest = JSON.parse(await manifestFile.async('string'));
    return this._applyManifest(manifest);
  },

  _importJson: async function(file) {
    var text = await file.text();
    var manifest = JSON.parse(text);
    return this._applyManifest(manifest);
  },

  _applyManifest: function(manifest) {
    if (!manifest || !manifest.objects) { console.warn('[X8] Invalid manifest'); return null; }
    if (typeof builderScene === 'undefined' || !builderScene) { console.warn('[X8] No scene to import into'); return null; }

    // Clear existing (except players + NPCs)
    var toRemove = [];
    builderScene.traverse(function(o) {
      if (o !== builderScene && !o.userData.isPlayer && !o.userData.isNPC && !o.userData.isEnvironment) {
        toRemove.push(o);
      }
    });
    toRemove.forEach(function(o) {
      builderScene.remove(o);
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(function(m) { m.dispose(); });
        else o.material.dispose();
      }
    });

    // Rebuild materials
    var mats = {};
    (manifest.materials || []).forEach(function(m) {
      mats[m.id] = new THREE.MeshStandardMaterial({
        color: parseInt(m.color.replace('#', ''), 16),
        roughness: m.roughness || 0.5,
        metalness: m.metalness || 0,
        opacity: m.opacity || 1,
        transparent: m.transparent || false,
        emissive: parseInt((m.emissive || '#000000').replace('#', ''), 16),
        emissiveIntensity: m.emissiveIntensity || 0,
        wireframe: m.wireframe || false
      });
    });

    // Rebuild objects
    var objMap = {};
    (manifest.objects || []).forEach(function(o) {
      var mesh;
      if (o.type === 'Mesh' || o.isMesh) {
        var geo;
        switch (o.geometryType) {
          case 'BoxGeometry': geo = new THREE.BoxGeometry(1, 1, 1); break;
          case 'SphereGeometry': geo = new THREE.SphereGeometry(0.5, 16, 16); break;
          case 'CylinderGeometry': geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 16); break;
          case 'PlaneGeometry': geo = new THREE.PlaneGeometry(1, 1); break;
          default: geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
        }
        var mat = o.material && mats[o.material] ? mats[o.material] : new THREE.MeshStandardMaterial({ color: 0x888888 });
        mesh = new THREE.Mesh(geo, mat);
      } else {
        mesh = new THREE.Group();
      }

      mesh.name = o.name;
      mesh.uuid = o.id;
      mesh.position.set(o.position.x, o.position.y, o.position.z);
      mesh.rotation.set(o.rotation.x, o.rotation.y, o.rotation.z);
      mesh.scale.set(o.scale.x, o.scale.y, o.scale.z);
      mesh.visible = o.visible !== false;
      mesh.userData = o.userData || {};

      objMap[o.id] = mesh;
    });

    // Rebuild hierarchy
    manifest.objects.forEach(function(o) {
      var obj = objMap[o.id];
      if (!obj) return;
      if (o.parent && objMap[o.parent]) {
        objMap[o.parent].add(obj);
      } else {
        builderScene.add(obj);
      }
    });

    // Rebuild lights
    (manifest.lights || []).forEach(function(l) {
      var light;
      var color = parseInt(l.color.replace('#', ''), 16);
      switch (l.type) {
        case 'PointLight': light = new THREE.PointLight(color, l.intensity); break;
        case 'SpotLight': light = new THREE.SpotLight(color, l.intensity); break;
        case 'DirectionalLight': light = new THREE.DirectionalLight(color, l.intensity); break;
        case 'AmbientLight': light = new THREE.AmbientLight(color, l.intensity); break;
        default: light = new THREE.PointLight(color, l.intensity || 1);
      }
      light.name = l.name;
      light.position.set(l.position.x, l.position.y, l.position.z);
      light.visible = l.visible !== false;
      builderScene.add(light);
    });

    // Restore environment
    if (manifest.environment && Object.keys(manifest.environment).length > 0) {
      try { localStorage.setItem('wt-room-env', JSON.stringify(manifest.environment)); } catch(e) {}
    }

    console.log('[X8] Import complete: ' + manifest.scene.objectCount + ' objects, ' + manifest.scene.lightCount + ' lights');
    
    if (window.showSaveToast) {
      window.showSaveToast(manifest.scene.objectCount, manifest.scene.lightCount, null, 0);
    }
    
    return manifest;
  },

  // ── ADD EXPORT BUTTON ──
  addExportButton: function() {
    var existing = document.getElementById('room-export-btn');
    if (existing) return;

    var btn = document.createElement('button');
    btn.id = 'room-export-btn';
    btn.textContent = '📦 EXPORT';
    btn.style.cssText = 
      'position:fixed;top:50px;right:80px;background:rgba(212,175,55,0.1);' +
      'border:1px solid rgba(212,175,55,0.25);color:#d4af37;border-radius:6px;' +
      'padding:4px 10px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;' +
      'transition:all 0.2s;';
    btn.onmouseenter = function() { btn.style.background = 'rgba(212,175,55,0.2)'; };
    btn.onmouseleave = function() { btn.style.background = 'rgba(212,175,55,0.1)'; };
    btn.onclick = function() { window.RoomExport.exportRoom({ title: 'sovrians-box-export', author: 'host' }); };
    document.body.appendChild(btn);

    // Also add JSZip CDN if not present
    if (typeof JSZip === 'undefined') {
      var script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
      script.onload = function() { console.log('[X8] JSZip loaded'); };
      document.head.appendChild(script);
    }

    console.log('[X8] Export button added');
  }
};

// Wire into forge importer for .sovrians support
setTimeout(function() {
  if (window.ForgeImporter && window.ForgeImporter.supportedFormats) {
    if (window.ForgeImporter.supportedFormats.indexOf('.sovrians') === -1) {
      window.ForgeImporter.supportedFormats.push('.sovrians');
    }
  }
  // Add export button
  window.RoomExport.addExportButton();
}, 4000);

console.log('[X8] RoomExport module loaded');
