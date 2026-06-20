// ═══ ROOT INSTANCE UI — Master shard parented to camera ═══
// Edit the root → all 4096 instances change simultaneously
// Nanite-style LOD: reduce detail at distance
(function() {
  if (window._rootInstance) return; window._rootInstance = true;

  var RI = {
    rootMesh: null, rootGroup: null,
    editMode: false,
    params: {
      scale: 1.0, emissive: 0.5, roughness: 0.15, metalness: 0.05,
      hue: 0.5, saturation: 0.9, opacity: 0.85,
      wireframe: false, showVertices: false, showNormals: false,
      vertexSize: 0.03,
    },
    vertexMarkers: [],
  };

  // ═══ BUILD ROOT INSTANCE (parented to camera) ═══
  function spawnRoot() {
    if (!window.Matrix || !window.Matrix.leafGeo || !window.camera) { setTimeout(spawnRoot, 500); return; }

    RI.rootGroup = new THREE.Group();
    RI.rootGroup.name = 'root-instance';

    // Master tetrahedron
    var geo = window.Matrix.leafGeo.clone();
    RI.rootMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(0.5, 0.9, 0.5),
      roughness: 0.15, metalness: 0.05,
      emissive: new THREE.Color().setHSL(0.5, 0.9, 0.2),
      emissiveIntensity: 0.5,
      wireframe: false,
    }));
    RI.rootMesh.name = 'root-shard';
    RI.rootGroup.add(RI.rootMesh);

    // Wireframe overlay
    var wGeo = new THREE.EdgesGeometry(geo);
    var wLine = new THREE.LineSegments(wGeo, new THREE.LineBasicMaterial({ color: '#7170ff', transparent: true, opacity: 0.3 }));
    wLine.name = 'root-wireframe';
    wLine.visible = false;
    RI.rootGroup.add(wLine);

    // Vertex markers (4 dots)
    var pos = geo.attributes.position;
    for (var v = 0; v < 4; v++) {
      var dotGeo = new THREE.SphereGeometry(0.03, 8, 8);
      var dotMat = new THREE.MeshBasicMaterial({ color: ['#ff66cc','#3fb950','#ffaa00','#60d0ff'][v] });
      var dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.set(pos.getX(v), pos.getY(v), pos.getZ(v));
      dot.name = 'vertex-' + v;
      dot.visible = false;
      RI.rootGroup.add(dot);
      RI.vertexMarkers.push(dot);
    }

    // Normal arrows
    for (var n = 0; n < 4; n++) {
      var normal = new THREE.Vector3(pos.getX(n), pos.getY(n), pos.getZ(n)).normalize();
      var arrow = new THREE.ArrowHelper(normal, new THREE.Vector3(pos.getX(n), pos.getY(n), pos.getZ(n)), 0.08, 0x7170ff);
      arrow.name = 'normal-' + n;
      arrow.visible = false;
      RI.rootGroup.add(arrow);
    }

    // Position at bottom-right of camera view
    RI.rootGroup.position.set(0.6, -0.4, -1.2);
    RI.rootGroup.scale.setScalar(0.8);
    window.camera.add(RI.rootGroup);

    // ═══ BUILD EDITOR PANEL ═══
    buildRootPanel();

    console.log('[Root] Master instance spawned — edit me to change all 4096 shards');
  }

  // ═══ ROOT EDITOR PANEL ═══
  function buildRootPanel() {
    if (document.getElementById('root-panel')) return;
    var panel = document.createElement('div');
    panel.id = 'root-panel';
    panel.style.cssText = 'position:fixed;left:10px;bottom:80px;z-index:460;background:rgba(8,9,10,0.96);border:1px solid rgba(113,112,255,0.15);border-radius:12px;padding:12px;width:240px;font:8px "JetBrains Mono",monospace;color:#d4d4d8;max-height:60vh;overflow-y:auto;';

    panel.innerHTML = [
      '<div style="color:#7170ff;font-size:10px;font-weight:bold;margin-bottom:8px;">◆ ROOT INSTANCE</div>',
      '<div style="color:#6b7280;font-size:7px;margin-bottom:6px;">Edit here → all 4096 shards update</div>',
      
      rs('Scale','root-scale',RI.params.scale,0.5,3,0.01),
      rs('Emission','root-emission',RI.params.emissive,0,3,0.01),
      rs('Roughness','root-roughness',RI.params.roughness,0,1,0.01),
      rs('Metalness','root-metalness',RI.params.metalness,0,1,0.01),
      rs('Hue','root-hue',RI.params.hue,0,1,0.001),
      rs('Saturation','root-saturation',RI.params.saturation,0,1,0.01),
      rs('Opacity','root-opacity',RI.params.opacity,0,1,0.01),

      '<div style="margin-top:8px;display:flex;gap:3px;flex-wrap:wrap;">',
      '<button class="rs-btn" onclick="window._rootToggle(\'wireframe\')">Wireframe '+(RI.params.wireframe?'ON':'OFF')+'</button>',
      '<button class="rs-btn" onclick="window._rootToggle(\'showVertices\')">Vertices '+(RI.params.showVertices?'ON':'OFF')+'</button>',
      '<button class="rs-btn" onclick="window._rootToggle(\'showNormals\')">Normals '+(RI.params.showNormals?'ON':'OFF')+'</button>',
      '</div>',

      '<div style="margin-top:6px;color:#6b7280;font-size:7px;">Vertex Colors:</div>',
      '<div style="display:flex;gap:3px;margin-top:3px;">',
      '<input type="color" value="#ff66cc" id="root-vc0" style="width:20px;height:16px;border:none;cursor:pointer;padding:0;background:none;" title="Vertex 0">',
      '<input type="color" value="#3fb950" id="root-vc1" style="width:20px;height:16px;border:none;cursor:pointer;padding:0;background:none;" title="Vertex 1">',
      '<input type="color" value="#ffaa00" id="root-vc2" style="width:20px;height:16px;border:none;cursor:pointer;padding:0;background:none;" title="Vertex 2">',
      '<input type="color" value="#60d0ff" id="root-vc3" style="width:20px;height:16px;border:none;cursor:pointer;padding:0;background:none;" title="Vertex 3">',
      '</div>',

      '<div style="margin-top:8px;font-size:7px;color:#4a505c;">Nanite LOD: <span style="color:#3fb950;" id="root-lod">OFF</span></div>',
      '<button class="rs-btn" style="width:100%;margin-top:4px;" onclick="window._toggleNanite()">Toggle Nanite LOD</button>',
    ].join('');
    document.body.appendChild(panel);

    // Wire sliders
    panel.querySelectorAll('input[type=range]').forEach(function(s) {
      s.addEventListener('input', function() { RI._applySlider(this.id, this.value); });
    });
    // Wire vertex colors
    for (var v = 0; v < 4; v++) {
      var el = document.getElementById('root-vc'+v);
      if (el) el.addEventListener('input', function() {
        var vi = parseInt(this.id.replace('root-vc',''));
        RI.vertexMarkers[vi].material.color.set(this.value);
      });
    }
  }

  function rs(label, id, value, min, max, step) {
    return '<div style="margin-bottom:5px;"><div style="display:flex;justify-content:space-between;font-size:7px;"><span style="color:#6b7280;">'+label+'</span><span style="color:#7170ff;font-size:7px;" id="root-'+id+'-val">'+value+'</span></div><input type="range" id="root-'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" style="width:100%;accent-color:#7170ff;height:2px;"></div>';
  }

  RI._applySlider = function(id, value) {
    var valEl = document.getElementById('root-'+id+'-val'); if (valEl) valEl.textContent = parseFloat(value).toFixed(2);

    if (id === 'root-scale') {
      RI.rootMesh.scale.setScalar(parseFloat(value));
      // Apply to all instances
      if (window.Matrix && window.Matrix.diodes) {
        window.Matrix.diodes.forEach(function(d, i) {
          if (window.Matrix.dummy) {
            window.Matrix.dummy.position.set(d.x, d.y, d.z);
            window.Matrix.dummy.scale.setScalar(0.6 + d.emission * 0.9 * parseFloat(value));
            window.Matrix.dummy.updateMatrix();
            if (window.Matrix.mesh) window.Matrix.mesh.setMatrixAt(i, window.Matrix.dummy.matrix);
            if (window.Matrix.bloom) {
              window.Matrix.dummy.scale.setScalar((0.6 + d.emission * 0.9) * parseFloat(value) * 1.2);
              window.Matrix.dummy.updateMatrix();
              window.Matrix.bloom.setMatrixAt(i, window.Matrix.dummy.matrix);
            }
          }
        });
        if (window.Matrix.mesh) window.Matrix.mesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (id === 'root-emission') {
      RI.rootMesh.material.emissiveIntensity = parseFloat(value);
      if (window.Matrix && window.Matrix.diodes) {
        window.Matrix.diodes.forEach(function(d) { d.target = parseFloat(value); });
      }
    }

    if (id === 'root-roughness') { RI.rootMesh.material.roughness = parseFloat(value); }
    if (id === 'root-metalness') { RI.rootMesh.material.metalness = parseFloat(value); }
    if (id === 'root-hue') {
      RI.rootMesh.material.color.setHSL(parseFloat(value), RI.params.saturation, 0.5);
      RI.rootMesh.material.emissive.setHSL(parseFloat(value), RI.params.saturation, 0.2);
    }
    if (id === 'root-saturation') {
      RI.rootMesh.material.color.setHSL(RI.params.hue, parseFloat(value), 0.5);
    }
    if (id === 'root-opacity') { RI.rootMesh.material.opacity = parseFloat(value); RI.rootMesh.material.transparent = true; }
  };

  // ═══ TOGGLES ═══
  window._rootToggle = function(feature) {
    RI.params[feature] = !RI.params[feature];
    if (feature === 'wireframe') {
      var wf = RI.rootGroup.getObjectByName('root-wireframe');
      if (wf) wf.visible = RI.params.wireframe;
      if (window.Matrix && window.Matrix.mesh) {
        window.Matrix.mesh.material.wireframe = RI.params.wireframe;
        window.Matrix.mesh.material.needsUpdate = true;
      }
    }
    if (feature === 'showVertices') {
      RI.vertexMarkers.forEach(function(d) { d.visible = RI.params.showVertices; });
    }
    if (feature === 'showNormals') {
      for (var n = 0; n < 4; n++) {
        var arrow = RI.rootGroup.getObjectByName('normal-'+n);
        if (arrow) arrow.visible = RI.params.showNormals;
      }
    }
    // Refresh panel
    document.getElementById('root-panel')?.remove(); buildRootPanel();
  };

  // ═══ NANITE-STYLE LOD ═══
  window._naniteOn = false;
  window._toggleNanite = function() {
    window._naniteOn = !window._naniteOn;
    document.getElementById('root-lod').textContent = window._naniteOn ? 'ON' : 'OFF';

    if (window._naniteOn && window.Matrix && window.Matrix.diodes) {
      // Reduce detail at distance: scale down far diodes, boost near ones
      window.Matrix.diodes.forEach(function(d, i) {
        var dist = Math.sqrt(d.x*d.x + d.y*d.y + d.z*d.z);
        var lodFactor = Math.max(0.2, 1 - dist / 15);
        d._lodScale = lodFactor;
      });
    } else if (window.Matrix && window.Matrix.diodes) {
      window.Matrix.diodes.forEach(function(d) { d._lodScale = 1; });
    }
  };

  // ═══ ANIMATE ROOT ═══
  function animRoot() {
    if (!RI.rootMesh) { requestAnimationFrame(animRoot); return; }
    var t = performance.now() * 0.001;
    RI.rootMesh.rotation.x = t * 0.3;
    RI.rootMesh.rotation.y = t * 0.5;
    RI.rootMesh.rotation.z = t * 0.2;
    requestAnimationFrame(animRoot);
  }

  // ═══ STYLES ═══
  var style = document.createElement('style');
  style.textContent = '.rs-btn{background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.1);border-radius:4px;padding:3px 6px;cursor:pointer;font:7px monospace;transition:all .2s}.rs-btn:hover{background:rgba(113,112,255,0.08);}';
  document.head.appendChild(style);

  // ═══ INIT ═══
  setTimeout(function() {
    if (window.Matrix && window.Matrix.leafGeo && window.camera) {
      spawnRoot();
      animRoot();
    } else { setTimeout(arguments.callee, 500); }
  }, 1000);
})();
