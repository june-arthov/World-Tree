// ═══ TETRAHEXEL PRESETS + MINI DISPLAY + PROPERTIES ═══
// Light show presets, corner Dreamfield unit, tetrahedral properties panel

(function augment() {
  if (window._presetsAugmented) return;
  window._presetsAugmented = true;

  // ═══ LIGHT SHOW PRESETS ═══
  window.TETRA_PRESETS = {
    'Cosmic Storm': function(nodes) {
      nodes.forEach(function(n, i) {
        var t = (i / nodes.length) * Math.PI * 8;
        var dist = Math.sqrt(n.pos[0]*n.pos[0] + n.pos[1]*n.pos[1] + n.pos[2]*n.pos[2]);
        var hue = (Math.sin(t + dist * 0.3) + 1) / 2;
        var bright = 0.3 + Math.abs(Math.sin(dist * 0.5)) * 0.7;
        var rgb = hsl2rgb(hue, 0.9, bright * 0.6);
        n.emissive = [rgb[0], rgb[1], rgb[2], bright * 0.8];
        n.awareness = bright;
        n.scale = [0.03, 0.03 + bright * 0.15, 0.03];
      });
    },
    'Neon Pulse': function(nodes) {
      nodes.forEach(function(n, i) {
        var y = n.pos[1]; var normY = (y + GRID*CELL/2) / (GRID*CELL);
        var hue = normY * 0.7 + 0.55; // pink to blue
        var rgb = hsl2rgb(hue % 1, 1, 0.5);
        n.emissive = [rgb[0], rgb[1], rgb[2], 0.8];
        n.awareness = 0.6;
        n.scale = [0.04, 0.04 + normY * 0.1, 0.04];
      });
    },
    'Fire Spiral': function(nodes) {
      nodes.forEach(function(n, i) {
        var angle = Math.atan2(n.pos[2], n.pos[0]);
        var dist = Math.sqrt(n.pos[0]*n.pos[0] + n.pos[2]*n.pos[2]);
        var spiral = (angle + dist * 0.3) / (Math.PI * 2);
        var hue = 0.05 + spiral * 0.1; // fire colors
        var bright = 0.3 + Math.max(0, 1 - dist / (GRID*CELL/1.5)) * 0.7;
        var rgb = hsl2rgb(hue % 1, 1, bright * 0.5);
        n.emissive = [rgb[0], rgb[1], rgb[2], bright * 0.9];
        n.awareness = bright;
        n.scale = [0.05, 0.05 + bright * 0.12, 0.05];
      });
    },
    'Ocean Wave': function(nodes) {
      nodes.forEach(function(n, i) {
        var wave = Math.sin(n.pos[0] * 0.3) * Math.cos(n.pos[2] * 0.3) * 0.5 + 0.5;
        var hue = 0.55 + wave * 0.1; // blue-green
        var rgb = hsl2rgb(hue % 1, 0.8, wave * 0.6);
        n.emissive = [rgb[0], rgb[1], rgb[2], wave * 0.8];
        n.awareness = wave;
        n.scale = [0.04, 0.04 + wave * 0.1, 0.04];
      });
    },
    'Aurora': function(nodes) {
      nodes.forEach(function(n, i) {
        var y = n.pos[1]; var normY = (y + GRID*CELL/2) / (GRID*CELL);
        var ripple = Math.sin(n.pos[0] * 0.2 + n.pos[2] * 0.15) * 0.3;
        var hue = 0.55 + ripple + normY * 0.3;
        var bright = 0.2 + Math.abs(ripple) * 2;
        var rgb = hsl2rgb(hue % 1, 0.7, Math.min(1, bright));
        n.emissive = [rgb[0], rgb[1], rgb[2], Math.min(1, bright) * 0.7];
        n.awareness = Math.min(1, bright);
        n.scale = [0.03, 0.03 + Math.min(1, bright) * 0.15, 0.03];
      });
    },
    'Data Stream': function(nodes) {
      nodes.forEach(function(n, i) {
        var stream = Math.floor((n.pos[2] + GRID*CELL/2) / CELL) % 3;
        var colors = [[0.15, 0.8, 1], [0.8, 0.2, 1], [0.2, 1, 0.6]];
        var c = colors[stream];
        n.emissive = [c[0], c[1], c[2], 0.7];
        n.awareness = 0.5;
        n.scale = [0.03, 0.08, 0.03];
      });
    },
    'Void Meditation': function(nodes) {
      nodes.forEach(function(n, i) {
        var dist = Math.sqrt(n.pos[0]*n.pos[0] + n.pos[1]*n.pos[1] + n.pos[2]*n.pos[2]);
        var center = 1 - Math.min(1, dist / (GRID*CELL/2));
        var rgb = hsl2rgb(0.7, 0.5, center * 0.3); // soft violet
        n.emissive = [rgb[0], rgb[1], rgb[2], center * 0.4];
        n.awareness = center * 0.3;
        n.scale = [0.06, 0.06, 0.06];
      });
    },
  };

  function hsl2rgb(h,s,l){var a=s*Math.min(l,1-l);var f=function(n){var k=(n+h*12)%12;return l-a*Math.max(-1,Math.min(k-3,Math.min(9-k,1)));};return[f(0),f(8),f(4)];}
  var GRID = window.GRID || 12; var CELL = window.CELL || 0.6;

  window.applyPreset = function(name) {
    if (!window.nodes) return;
    var fn = window.TETRA_PRESETS[name];
    if (!fn) return;
    fn(window.nodes);
    if (window.updateDisplay) window.updateDisplay();
    if (window.status) window.status('Preset: ' + name + ' ✦');
    if (window.showLoading) { window.showLoading(name, 100); setTimeout(window.hideLoading, 600); }
  };

  // ═══ MINI DREAMFIELD DISPLAY (bottom-left corner) ═══
  var miniContainer = document.createElement('div');
  miniContainer.id = 'mini-dreamfield';
  miniContainer.style.cssText = [
    'position:fixed;bottom:50px;left:16px;z-index:50;',
    'width:140px;height:140px;border-radius:12px;',
    'background:rgba(8,9,10,0.9);border:1px solid rgba(113,112,255,0.15);',
    'overflow:hidden;cursor:pointer;transition:all .3s;',
  ].join('');
  miniContainer.title = 'Dreamfield Unit — Tetrahedral Gaussian Splat Pixel';

  var miniCanvas = document.createElement('canvas');
  miniCanvas.width = 140; miniCanvas.height = 140;
  miniCanvas.style.cssText = 'width:100%;height:100%;';
  miniContainer.appendChild(miniCanvas);

  // Properties label
  var miniLabel = document.createElement('div');
  miniLabel.style.cssText = 'position:absolute;bottom:4px;left:0;right:0;text-align:center;color:#7170ff;font-size:7px;font-family:"JetBrains Mono",monospace;';
  miniLabel.textContent = '🝔 1 unit';
  miniContainer.appendChild(miniLabel);

  document.body.appendChild(miniContainer);

  // Mini 3D renderer — tetrahedron with 5 Gaussian splats
  var miniScene, miniCamera, miniRenderer, miniTetra;
  function initMiniDisplay() {
    miniScene = new THREE.Scene();
    miniScene.background = new THREE.Color(0x08090a);
    miniCamera = new THREE.PerspectiveCamera(45, 1, 0.01, 10);
    miniCamera.position.set(1.5, 1.2, 1.8); miniCamera.lookAt(0, 0, 0);
    miniRenderer = new THREE.WebGLRenderer({ canvas: miniCanvas, antialias: true, alpha: true });
    miniRenderer.setSize(140, 140);
    miniRenderer.setPixelRatio(2);

    // Tetrahedron wireframe
    var tGeo = new THREE.TetrahedronGeometry(0.5);
    var tEdges = new THREE.EdgesGeometry(tGeo);
    miniTetra = new THREE.LineSegments(tEdges, new THREE.LineBasicMaterial({ color: '#7170ff', transparent: true, opacity: 0.4 }));
    miniScene.add(miniTetra);

    // 5 Gaussian splats (4 vertices + 1 center)
    var vertices = [
      [0, 0.5, 0],
      [0.47, -0.25, -0.27],
      [-0.24, -0.25, 0.47],
      [-0.24, -0.25, -0.47],
      [0, 0, 0], // center
    ];
    var colors = ['#ff66cc', '#00ff88', '#ffaa00', '#60d0ff', '#7170ff'];

    vertices.forEach(function(v, i) {
      var gGeo = new THREE.SphereGeometry(0.06, 8, 8);
      var gMat = new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: 0.9 });
      var g = new THREE.Mesh(gGeo, gMat);
      g.position.set(v[0], v[1], v[2]);
      g.userData = { basePos: [v[0], v[1], v[2]], color: colors[i], index: i };
      miniScene.add(g);

      // Glow ring
      var rGeo = new THREE.TorusGeometry(0.08, 0.015, 8, 16);
      var rMat = new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: 0.5 });
      var r = new THREE.Mesh(rGeo, rMat);
      r.position.copy(g.position);
      miniScene.add(r);
      g.userData.ring = r;
    });

    // Particle field around tetrahedron
    var pGeo = new THREE.BufferGeometry();
    var pCount = 40;
    var pPos = new Float32Array(pCount * 3);
    for (var pi = 0; pi < pCount; pi++) {
      pPos[pi*3] = (Math.random() - 0.5) * 2;
      pPos[pi*3+1] = (Math.random() - 0.5) * 2;
      pPos[pi*3+2] = (Math.random() - 0.5) * 2;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    var pMat = new THREE.PointsMaterial({ color: '#7170ff', size: 0.02, blending: THREE.AdditiveBlending, depthWrite: false });
    miniScene.add(new THREE.Points(pGeo, pMat));

    function animMini() {
      requestAnimationFrame(animMini);
      var t = performance.now() * 0.001;
      miniTetra.rotation.x += 0.003; miniTetra.rotation.y += 0.005;
      miniScene.children.forEach(function(c) {
        if (c.userData && c.userData.basePos) {
          var s = 1 + Math.sin(t * 3 + c.userData.index) * 0.1;
          c.scale.setScalar(s);
          if (c.userData.ring) c.userData.ring.rotation.z += 0.02;
        }
      });
      miniRenderer.render(miniScene, miniCamera);
    }
    animMini();
  }

  setTimeout(initMiniDisplay, 2000);

  // Click mini to toggle full properties
  miniContainer.addEventListener('click', function() {
    var panel = document.getElementById('tetra-props');
    if (panel) { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; return; }
    showTetraProperties();
  });

  // ═══ TETRAHEDRON PROPERTIES PANEL ═══
  function showTetraProperties() {
    var panel = document.createElement('div');
    panel.id = 'tetra-props';
    panel.style.cssText = [
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:200;',
      'background:rgba(8,9,10,0.97);border:1px solid rgba(113,112,255,0.2);border-radius:12px;',
      'padding:20px;min-width:320px;font-family:"JetBrains Mono",monospace;font-size:9px;color:#d4d4d8;',
      'box-shadow:0 0 60px rgba(113,112,255,0.08);'
    ].join('');

    panel.innerHTML = [
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">',
      '<span style="color:#7170ff;font-size:12px;font-weight:bold;">🝔 TETRAHEXEL PIXEL</span>',
      '<span style="color:#4a505c;font-size:8px;">4DGS · v0.1</span>',
      '</div>',
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">',
      '<div><span style="color:#6b7280;">Vertices</span><br><span style="color:#7170ff;">4 + 1 center</span></div>',
      '<div><span style="color:#6b7280;">Splats</span><br><span style="color:#7170ff;">5 Gaussian</span></div>',
      '<div><span style="color:#6b7280;">Geometry</span><br><span style="color:#7170ff;">Tetrahedron</span></div>',
      '<div><span style="color:#6b7280;">Channels</span><br><span style="color:#7170ff;">RGBA emissive</span></div>',
      '<div><span style="color:#6b7280;">Dimension</span><br><span style="color:#7170ff;">4D (xyz+tau)</span></div>',
      '<div><span style="color:#6b7280;">Lattice</span><br><span style="color:#7170ff;">Diamond cubic</span></div>',
      '</div>',
      '<div style="padding:8px;background:rgba(113,112,255,0.04);border-radius:6px;margin-bottom:12px;">',
      '<div style="color:#6b7280;font-size:8px;margin-bottom:4px;">POSITION IN DIMENSIONAL SPACE</div>',
      '<div style="display:flex;gap:10px;">',
      '<div>X: <span style="color:#ff66cc;" id="prop-x">0.00</span></div>',
      '<div>Y: <span style="color:#00ff88;" id="prop-y">0.00</span></div>',
      '<div>Z: <span style="color:#60d0ff;" id="prop-z">0.00</span></div>',
      '<div>T: <span style="color:#ffaa00;" id="prop-t">0.00</span></div>',
      '</div>',
      '</div>',
      '<div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:10px;">',
      Object.keys(window.TETRA_PRESETS || {}).map(function(p) {
        return '<button style="background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.15);border-radius:6px;padding:5px 10px;cursor:pointer;font-family:monospace;font-size:8px;" onclick="window.applyPreset(\'' + p + '\');document.getElementById(\'tetra-props\').remove();">' + p + '</button>';
      }).join(''),
      '</div>',
      '<button style="width:100%;background:#16181d;color:#4a505c;border:1px solid rgba(255,255,255,0.04);border-radius:6px;padding:6px;cursor:pointer;font-family:monospace;font-size:9px;" onclick="document.getElementById(\'tetra-props\').remove()">✕ Close</button>',
    ].join('');
    document.body.appendChild(panel);

    // Update position live
    setInterval(function() {
      if (!document.getElementById('tetra-props')) return;
      if (window.camera) {
        document.getElementById('prop-x').textContent = window.camera.position.x.toFixed(2);
        document.getElementById('prop-y').textContent = window.camera.position.y.toFixed(2);
        document.getElementById('prop-z').textContent = window.camera.position.z.toFixed(2);
      }
      document.getElementById('prop-t').textContent = (window.tau || 0).toFixed(2);
    }, 500);

    // Close on click outside
    setTimeout(function() {
      document.addEventListener('click', function handler(e) {
        if (!panel.contains(e.target) && e.target !== miniContainer) {
          panel.remove(); document.removeEventListener('click', handler);
        }
      });
    }, 100);
  }

  // ═══ PRESET BUTTONS IN HUDL ═══
  function addPresetButtons() {
    var iv = setInterval(function() {
      var hudlContent = document.getElementById('hudl-content');
      if (!hudlContent) return;
      clearInterval(iv);
      
      // Enhance the Field tab with presets
      var origUpdate = window.updateHudlContent;
      // Add preset buttons to field tab
      var fieldTab = document.getElementById('tab-field');
      if (fieldTab) {
        fieldTab.addEventListener('click', function() {
          setTimeout(function() {
            var content = document.getElementById('hudl-content');
            if (!content || content.querySelector('.preset-row')) return;
            var presetRow = document.createElement('div');
            presetRow.className = 'preset-row';
            presetRow.style.cssText = 'margin-top:8px;';
            presetRow.innerHTML = [
              '<div style="color:#6b7280;font-size:7px;margin-bottom:4px;">PRESETS</div>',
              '<div style="display:flex;gap:4px;flex-wrap:wrap;">',
              Object.keys(window.TETRA_PRESETS || {}).map(function(p) {
                return '<button style="background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.1);border-radius:4px;padding:3px 8px;cursor:pointer;font-family:monospace;font-size:7px;white-space:nowrap;" onclick="window.applyPreset(\'' + p + '\')">' + p + '</button>';
              }).join(''),
              '</div>',
            ].join('');
            content.appendChild(presetRow);
          }, 200);
        });
      }
    }, 2000);
  }

  setTimeout(addPresetButtons, 3000);

  console.log('[Tetrahexel] Presets + Mini Display + Properties loaded — 7 light shows, tetrahedral pixel, dimensional position tracker');
})();
