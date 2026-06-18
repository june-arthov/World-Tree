// === FORGE IMPORTER — Multi-format Media Uploader ===
// GLTF/GLB, FBX, OBJ, STL, PLY, SPLAT, HDR, MP3/WAV, PNG/JPG
// Auto-detect format, correct loader, scale/rotation controls
// Attaches to window.ForgeImporter
(function() {
  "use strict";

  var _importSettings = {
    scale: 1.0,
    scaleUnit: 'meters',
    rotX: 0, rotY: 0, rotZ: 0,
    autoCenter: true,
    autoGround: true,
    preserveMaterials: true,
    mergeGeometries: false
  };

  try {
    var s = JSON.parse(localStorage.getItem('forge-import-settings'));
    if (s) Object.assign(_importSettings, s);
  } catch(e) {}

  function save() {
    try { localStorage.setItem('forge-import-settings', JSON.stringify(_importSettings)); } catch(e) {}
  }

  // Format dispatch map
  var FORMAT_MAP = {
    'glb':   { loader: 'GLTFLoader',    label: 'GLB (Binary glTF)',     icon: '▦', category: 'model' },
    'gltf':  { loader: 'GLTFLoader',    label: 'GLTF (JSON glTF)',     icon: '▦', category: 'model' },
    'fbx':   { loader: 'FBXLoader',     label: 'FBX (Autodesk)',       icon: '▦', category: 'model' },
    'obj':   { loader: 'OBJLoader',     label: 'OBJ (Wavefront)',      icon: '▫', category: 'model' },
    'stl':   { loader: 'STLLoader',     label: 'STL (3D Print)',       icon: '▫', category: 'model' },
    'ply':   { loader: 'PLYLoader',     label: 'PLY (Point Cloud)',    icon: '◈', category: 'volume' },
    'splat': { loader: 'SplatLoader',   label: 'SPLAT (Gaussian)',     icon: '◈', category: 'volume' },
    'ksplat':{ loader: 'SplatLoader',   label: 'KSPLAT (Gaussian)',    icon: '◈', category: 'volume' },
    'hdr':   { loader: 'RGBELoader',    label: 'HDR (Environment)',    icon: '◎', category: 'env' },
    'exr':   { loader: 'EXRLoader',     label: 'EXR (Environment)',    icon: '◎', category: 'env' },
    'png':   { loader: 'TextureLoader', label: 'PNG (Image)',          icon: '🖼', category: 'image' },
    'jpg':   { loader: 'TextureLoader', label: 'JPG (Image)',          icon: '🖼', category: 'image' },
    'jpeg':  { loader: 'TextureLoader', label: 'JPEG (Image)',         icon: '🖼', category: 'image' },
    'mp3':   { loader: 'AudioLoader',   label: 'MP3 (Audio)',          icon: '♫', category: 'audio' },
    'wav':   { loader: 'AudioLoader',   label: 'WAV (Audio)',          icon: '♫', category: 'audio' },
    'ogg':   { loader: 'AudioLoader',   label: 'OGG (Audio)',          icon: '♫', category: 'audio' },
    'mp4':   { loader: 'VideoLoader',   label: 'MP4 (Video)',          icon: '🎬', category: 'video' },
    'webm':  { loader: 'VideoLoader',   label: 'WebM (Video)',         icon: '🎬', category: 'video' }
  };

  function detectFormat(filename) {
    var ext = filename.split('.').pop().toLowerCase();
    return FORMAT_MAP[ext] || { loader: 'Unknown', label: 'Unknown (' + ext + ')', icon: '?', category: 'unknown' };
  }

  // ── SCALE UNIT CONVERSION ────────────────────────────────
  var UNIT_SCALE = {
    'mm': 0.001,
    'cm': 0.01,
    'meters': 1.0,
    'inches': 0.0254,
    'feet': 0.3048,
    'blender': 1.0  // Blender default = meters
  };

  function getScaleFactor() {
    return (_importSettings.scale || 1) * (UNIT_SCALE[_importSettings.scaleUnit] || 1);
  }

  // ── LOADING ENGINE ───────────────────────────────────────
  function importFile(file) {
    var fmt = detectFormat(file.name);
    var scene = window.builderScene;
    if (!scene) { alert('Enter a room first to import objects.'); return; }

    console.log('[ForgeImporter] Loading ' + file.name + ' as ' + fmt.label);
    var url = URL.createObjectURL(file);
    var scale = getScaleFactor();
    var rot = new THREE.Euler(
      _importSettings.rotX * Math.PI / 180,
      _importSettings.rotY * Math.PI / 180,
      _importSettings.rotZ * Math.PI / 180
    );

    switch (fmt.loader) {
      case 'GLTFLoader':
        if (typeof THREE === 'undefined' || !THREE.GLTFLoader) {
          alert('GLTFLoader not available. Three.js r128 CDN may not include it.');
          return;
        }
        new THREE.GLTFLoader().load(url, function(gltf) {
          var obj = gltf.scene;
          processLoaded(obj, file.name, scale, rot, scene);
        }, undefined, function(err) {
          console.error('[ForgeImporter] GLTF load failed:', err);
          alert('Failed to load ' + file.name + '. Check console.');
        });
        break;

      case 'FBXLoader':
        if (typeof THREE === 'undefined' || !THREE.FBXLoader) {
          alert('FBXLoader not available in r128 CDN. Use GLB format instead.');
          return;
        }
        new THREE.FBXLoader().load(url, function(obj) {
          processLoaded(obj, file.name, scale, rot, scene);
        });
        break;

      case 'OBJLoader':
        if (typeof THREE === 'undefined' || !THREE.OBJLoader) {
          alert('OBJLoader not available.');
          return;
        }
        new THREE.OBJLoader().load(url, function(obj) {
          processLoaded(obj, file.name, scale, rot, scene);
        });
        break;

      case 'STLLoader':
        if (typeof THREE === 'undefined' || !THREE.STLLoader) {
          alert('STLLoader not available.');
          return;
        }
        new THREE.STLLoader().load(url, function(geo) {
          var mat = new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.5, metalness: 0.1 });
          var mesh = new THREE.Mesh(geo, mat);
          mesh.name = file.name.replace(/\.[^.]+$/, '');
          processLoaded(mesh, file.name, scale, rot, scene);
        });
        break;

      case 'SplatLoader':
        if (window.GaussianSplatLoader) {
          window.GaussianSplatLoader.loadFromFile(file).then(function(result) {
            processLoaded(result.pointCloud, file.name, scale, rot, scene);
          }).catch(function(err) {
            alert('Splat load failed: ' + err.message);
          });
        } else {
          // Fallback: try PLY parsing
          alert('GaussianSplatLoader not loaded. Install splat-tools.js');
        }
        break;

      case 'PLYLoader':
        if (window.GaussianSplatLoader) {
          window.GaussianSplatLoader.loadFromFile(file).then(function(result) {
            processLoaded(result.pointCloud, file.name, scale, rot, scene);
          });
        } else if (typeof THREE !== 'undefined' && THREE.PLYLoader) {
          new THREE.PLYLoader().load(url, function(geo) {
            var mat = new THREE.PointsMaterial({ size: 0.01, vertexColors: true });
            var pts = new THREE.Points(geo, mat);
            pts.name = file.name.replace(/\.[^.]+$/, '');
            processLoaded(pts, file.name, scale, rot, scene);
          });
        }
        break;

      case 'RGBELoader':
      case 'EXRLoader':
        if (typeof THREE !== 'undefined' && THREE.RGBELoader) {
          new THREE.RGBELoader().load(url, function(tex) {
            tex.mapping = THREE.EquirectangularReflectionMapping;
            scene.background = tex;
            scene.environment = tex;
            scene.backgroundRotation = new THREE.Euler(0, rot.y, 0);
            console.log('[ForgeImporter] HDRI environment applied.');
          });
        }
        break;

      case 'TextureLoader':
        new THREE.TextureLoader().load(url, function(tex) {
          // Create textured plane
          var ratio = tex.image ? tex.image.width / tex.image.height : 1;
          var w = ratio > 1 ? 2 : 2 * ratio;
          var h = ratio > 1 ? 2 / ratio : 2;
          var geo = new THREE.PlaneGeometry(w, h);
          var mat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide });
          var plane = new THREE.Mesh(geo, mat);
          plane.name = file.name.replace(/\.[^.]+$/, '');
          processLoaded(plane, file.name, scale, rot, scene);
        });
        break;

      case 'AudioLoader':
        if (window.SpatialAudio) {
          window.SpatialAudio.loadSound(url, { x: 0, y: 1.6, z: 0 }, false);
          var audioMarker = new THREE.Object3D();
          audioMarker.name = 'Audio_' + file.name.replace(/\.[^.]+$/, '');
          audioMarker.userData = { mediaType: 'Sound', url: url, volume: 1, loop: false, spatial: true };
          processLoaded(audioMarker, file.name, scale, rot, scene);
        } else {
          alert('SpatialAudio not loaded.');
        }
        break;

      case 'VideoLoader':
        var video = document.createElement('video');
        video.src = url;
        video.loop = true;
        video.muted = true;
        video.crossOrigin = 'anonymous';
        video.onloadedmetadata = function() {
          var ratio = video.videoWidth / video.videoHeight;
          var w = ratio > 1 ? 2 : 2 * ratio;
          var h = ratio > 1 ? 2 / ratio : 2;
          var tex = new THREE.VideoTexture(video);
          var plane = new THREE.Mesh(
            new THREE.PlaneGeometry(w, h),
            new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
          );
          plane.name = 'Video_' + file.name.replace(/\.[^.]+$/, '');
          processLoaded(plane, file.name, scale, rot, scene);
          video.play();
        };
        break;

      default:
        alert('Unsupported format: .' + file.name.split('.').pop() + '\n\nSupported: glb, gltf, fbx, obj, stl, ply, splat, ksplat, hdr, exr, png, jpg, mp3, wav, ogg, mp4, webm');
        return;
    }
  }

  function processLoaded(obj, filename, scale, rot, scene) {
    if (!obj) return;

    // Apply scale
    obj.scale.setScalar(scale);

    // Apply rotation
    obj.rotation.copy(rot);

    // Auto-center
    if (_importSettings.autoCenter) {
      var box = new THREE.Box3().setFromObject(obj);
      var center = box.getCenter(new THREE.Vector3());
      obj.position.sub(center);
    }

    // Auto-ground (place on y=0)
    if (_importSettings.autoGround) {
      var box2 = new THREE.Box3().setFromObject(obj);
      obj.position.y -= box2.min.y;
    }

    // Preserve materials
    if (_importSettings.preserveMaterials) {
      obj.traverse(function(child) {
        if (child.material && child.material.userData) {
          // Keep custom material properties
        }
      });
    }

    // Tag as imported
    obj.traverse(function(child) {
      child.userData = child.userData || {};
      child.userData._importedFrom = filename;
      child.userData._importTime = new Date().toISOString();
    });

    scene.add(obj);

    // Refresh outliner
    if (window.JellyOutliner && window.JellyOutliner.refresh) {
      setTimeout(function() { window.JellyOutliner.refresh(); }, 300);
    }

    console.log('[ForgeImporter] Imported: ' + filename + ' (scale: ' + scale + ', format: ' + detectFormat(filename).label + ')');
  }

  // ── PANEL ────────────────────────────────────────────────
  var _panel = null;

  function createPanel() {
    if (_panel) return _panel;
    _panel = document.createElement('div');
    _panel.id = 'forge-importer-panel';
    _panel.style.cssText = 'position:fixed;right:8px;top:200px;width:280px;max-height:70vh;background:rgba(5,7,12,0.94);border:1px solid rgba(255,200,50,0.2);border-radius:8px;z-index:8015;padding:10px;overflow-y:auto;font-family:monospace;font-size:8px;color:#c8ccd0;display:none;pointer-events:auto;';
    _panel.innerHTML = buildHTML();
    _panel.addEventListener('change', handleChange);
    _panel.addEventListener('click', handleClick);
    document.body.appendChild(_panel);
    return _panel;
  }

  function buildHTML() {
    var s = _importSettings;
    return '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid rgba(255,200,50,0.15);padding-bottom:6px;">' +
      '<span style="color:#ffc832;font-weight:600;font-size:10px;">⬇ FORGE IMPORTER</span>' +
      '<span onclick="document.getElementById(\'forge-importer-panel\').style.display=\'none\'" style="color:#555;cursor:pointer;font-size:11px;">\u00d7</span></div>' +

      '<div style="margin-bottom:8px;padding:8px;border:1px dashed rgba(255,200,50,0.15);border-radius:4px;text-align:center;cursor:pointer;" onclick="ForgeImporter.openFileDialog()" onmouseenter="this.style.borderColor=\'#ffc832\'" onmouseleave="this.style.borderColor=\'rgba(255,200,50,0.15)\'">' +
      '<div style="color:#ffc832;font-size:20px;">\u2b07</div><div style="color:#888;font-size:8px;">DROP FILES OR CLICK</div>' +
      '<div style="color:#555;font-size:7px;margin-top:2px;">glb \u00b7 gltf \u00b7 fbx \u00b7 obj \u00b7 stl \u00b7 ply \u00b7 splat \u00b7 hdr \u00b7 mp3 \u00b7 mp4 \u00b7 png</div></div>' +

      '<div style="color:#ffc832;font-size:8px;margin:8px 0 4px;">SCALE</div>' +
      '<div style="display:flex;gap:4px;align-items:center;margin-bottom:4px;">' +
      '<input type="number" value="' + s.scale + '" step="0.01" min="0.001" data-key="scale" style="width:60px;background:rgba(0,0,0,0.3);border:1px solid rgba(255,255,255,0.06);color:#c8ccd0;padding:3px;font-size:9px;border-radius:3px;">' +
      '<input type="range" min="0.01" max="10" step="0.01" value="' + s.scale + '" data-key="scale" style="flex:1;height:3px;">' +
      '<select data-key="scaleUnit" style="width:70px;background:rgba(0,0,0,0.3);border:1px solid rgba(255,255,255,0.06);color:#c8ccd0;padding:3px;font-size:8px;border-radius:3px;">' +
      ['mm','cm','meters','inches','feet','blender'].map(function(u){return '<option '+(s.scaleUnit===u?'selected':'')+'>'+u+'</option>';}).join('') + '</select></div>' +

      '<div style="color:#ffc832;font-size:8px;margin:8px 0 4px;">ROTATION (\u00b0)</div>' +
      '<div style="display:flex;gap:4px;margin-bottom:4px;">' +
      '<div style="flex:1;"><span style="color:#888;font-size:7px;">X</span><input type="number" value="' + s.rotX + '" data-key="rotX" style="width:100%;background:rgba(0,0,0,0.3);border:1px solid rgba(255,255,255,0.06);color:#c8ccd0;padding:2px;font-size:8px;border-radius:3px;"></div>' +
      '<div style="flex:1;"><span style="color:#888;font-size:7px;">Y</span><input type="number" value="' + s.rotY + '" data-key="rotY" style="width:100%;background:rgba(0,0,0,0.3);border:1px solid rgba(255,255,255,0.06);color:#c8ccd0;padding:2px;font-size:8px;border-radius:3px;"></div>' +
      '<div style="flex:1;"><span style="color:#888;font-size:7px;">Z</span><input type="number" value="' + s.rotZ + '" data-key="rotZ" style="width:100%;background:rgba(0,0,0,0.3);border:1px solid rgba(255,255,255,0.06);color:#c8ccd0;padding:2px;font-size:8px;border-radius:3px;"></div></div>' +

      '<div style="margin:4px 0;">' +
      '<label style="display:flex;justify-content:space-between;align-items:center;"><span style="color:#888;font-size:8px;">Auto-Center</span><input type="checkbox" ' + (s.autoCenter?'checked':'') + ' data-key="autoCenter" style="accent-color:#ffc832;"></label>' +
      '<label style="display:flex;justify-content:space-between;align-items:center;"><span style="color:#888;font-size:8px;">Auto-Ground</span><input type="checkbox" ' + (s.autoGround?'checked':'') + ' data-key="autoGround" style="accent-color:#ffc832;"></label>' +
      '<label style="display:flex;justify-content:space-between;align-items:center;"><span style="color:#888;font-size:8px;">Preserve Materials</span><input type="checkbox" ' + (s.preserveMaterials?'checked':'') + ' data-key="preserveMaterials" style="accent-color:#ffc832;"></label></div>' +

      '<div style="margin-top:8px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.04);font-size:7px;color:#555;">' +
      'Blender \u2192 GLTF/GLB (Kronos standard) \u2192 Forge<br>' +
      'FBX, OBJ, STL, PLY, SPLAT, 4DGS (R&D)<br>' +
      'Materials, textures, JSON keys preserved</div>';
  }

  function handleChange(e) {
    var t = e.target;
    var key = t.dataset.key;
    if (!key) return;
    var val = t.type === 'checkbox' ? t.checked : (isNaN(parseFloat(t.value)) ? t.value : parseFloat(t.value));
    _importSettings[key] = val;
    save();
  }

  function handleClick(e) {
    if (e.target.closest('[onclick*="openFileDialog"]') || e.target.closest('[onclick*="ForgeImporter"]')) {
      window.ForgeImporter.openFileDialog();
    }
  }

  window.ForgeImporter = {
    show: function() { createPanel(); _panel.style.display = 'block'; },
    hide: function() { if (_panel) _panel.style.display = 'none'; },
    toggle: function() { if (!_panel || _panel.style.display === 'none') this.show(); else this.hide(); },

    openFileDialog: function() {
      var input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      input.accept = '.glb,.gltf,.fbx,.obj,.stl,.ply,.splat,.ksplat,.hdr,.exr,.png,.jpg,.jpeg,.mp3,.wav,.ogg,.mp4,.webm';
      input.onchange = function(e) {
        var files = Array.from(e.target.files);
        files.forEach(function(file) {
          importFile(file);
        });
      };
      input.click();
    },

    getSettings: function() { return _importSettings; },

    importFromURL: function(url, filename) {
      fetch(url).then(function(r) { return r.blob(); }).then(function(blob) {
        var file = new File([blob], filename || url.split('/').pop());
        importFile(file);
      });
    }
  };

  console.log('[ForgeImporter] Multi-format uploader ready. GLTF/GLB/FBX/OBJ/STL/PLY/SPLAT/HDR/MP3/MP4/PNG.');
})();
