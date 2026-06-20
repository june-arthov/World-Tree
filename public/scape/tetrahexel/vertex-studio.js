// ═══ VERTEX STUDIO — Per-diode vertex editor with Gaussian splat layers ═══
// Circular frame · Noodle corner ★ · Layer sliders · Vertex inspector
// Faces / Edges / Central node / Geometry opacity / Splat opacity
(function() {
  if (window._vertexStudio) return; window._vertexStudio = true;

  var STUDIO = {
    diode: null, idx: -1,
    layers: { geometry:true, splat:true, faces:false, edges:true, centralNode:true },
    params: {
      hue:0.5, saturation:0.9, emission:0.5, emissionIntensity:1.0,
      geomOpacity:0.85, splatOpacity:0.25, splatScale:1.2,
      centralNodeSize:0.15, centralNodeEmission:1.5,
      edgeColor:'#7170ff', edgeOpacity:0.06,
      faceOpacity:0.3, faceColor:'#7170ff',
      vertex0:{r:1,g:0.2,b:0.3},vertex1:{r:0.2,g:1,b:0.3},vertex2:{r:0.2,g:0.3,b:1},vertex3:{r:1,g:0.8,b:0.2},
    },
    selectedVertex: -1, // 0-3 for tetra vertices, 4 for central node
  };

  // ═══ CIRCULAR FRAME BUILDER ═══
  function build() {
    if (document.getElementById('vertex-studio')) return;
    var panel = document.createElement('div');
    panel.id = 'vertex-studio';
    panel.style.cssText = 'position:fixed;right:10px;top:10px;z-index:450;width:280px;background:rgba(8,9,10,0.97);border:1px solid rgba(113,112,255,0.15);border-radius:50%/30px;padding:16px;font:8px "JetBrains Mono",monospace;color:#d4d4d8;transition:all .3s;overflow-y:auto;max-height:85vh;';

    var d = STUDIO.diode;
    var html = [];

    // ── HEADER with ★ noodle corner ──
    html.push('<div style="display:flex;align-items:center;margin-bottom:10px;position:relative;">');
    html.push('<div style="flex:1;text-align:center;color:#7170ff;font-size:10px;font-weight:bold;">◆ VERTEX STUDIO</div>');
    html.push('<div style="position:absolute;top:-20px;right:-20px;width:36px;height:36px;background:rgba(255,170,0,0.08);border:1px solid rgba(255,170,0,0.2);border-radius:50% 50% 50% 0;display:flex;align-items:center;justify-content:center;cursor:pointer;transform:rotate(-30deg);" onclick="window._studiowish()" title="Drop a wish">★</div>');
    html.push('</div>');

    if (!d) {
      html.push('<div style="text-align:center;color:#4a505c;padding:20px;">Click a diode to edit its vertices</div>');
    } else {
      html.push('<div style="color:#6b7280;font-size:7px;margin-bottom:6px;">Diode ['+d.ix+','+d.iy+','+d.iz+'] · Hue: '+(d.hue||0.5).toFixed(3)+' · Emission: '+(d.emission||0).toFixed(2)+'</div>');

      // ═══ LAYER TOGGLES ═══
      html.push('<div style="display:flex;gap:3px;margin-bottom:8px;flex-wrap:wrap;">');
      var ls = [
        {id:'geometry',icon:'◇',label:'Geo'},
        {id:'splat',icon:'✧',label:'Splat'},
        {id:'faces',icon:'▣',label:'Faces'},
        {id:'edges',icon:'╼',label:'Edges'},
        {id:'centralNode',icon:'⊙',label:'Center'},
      ];
      ls.forEach(function(l) {
        var on = STUDIO.layers[l.id];
        html.push('<button class="vs-layer-btn" data-layer="'+l.id+'" style="flex:1;padding:3px 2px;background:'+(on?'rgba(113,112,255,0.1)':'#0f1115')+';color:'+(on?'#7170ff':'#4a505c')+';border:1px solid '+(on?'rgba(113,112,255,0.2)':'rgba(255,255,255,0.03)')+';border-radius:4px;cursor:pointer;font:7px monospace;text-align:center;transition:all .2s;">'+l.icon+' '+l.label+'</button>');
      });
      html.push('</div>');

      // ═══ VERTEX SELECTOR — 4 tetra vertices + center ═══
      html.push('<div style="color:#6b7280;font-size:7px;margin-bottom:4px;">VERTICES</div>');
      html.push('<div style="display:flex;gap:4px;margin-bottom:8px;">');
      for (var v = 0; v < 5; v++) {
        var label = v < 4 ? 'V'+(v+1) : '⊙';
        var color = v < 4 ? ['#ff66cc','#3fb950','#ffaa00','#60d0ff'][v] : '#7170ff';
        var sel = STUDIO.selectedVertex === v;
        html.push('<button class="vs-vert-btn" data-vert="'+v+'" style="flex:1;padding:4px;background:'+(sel?'rgba(113,112,255,0.12)':'#0f1115')+';color:'+color+';border:1px solid '+(sel?color:'rgba(255,255,255,0.03)')+';border-radius:6px;cursor:pointer;font:8px monospace;transition:all .2s;">'+label+'</button>');
      }
      html.push('</div>');

      // ═══ GEOMETRY LAYER ═══
      if (STUDIO.layers.geometry) {
        html.push('<div style="border-top:1px solid rgba(255,255,255,0.03);padding-top:6px;margin-top:4px;">');
        html.push('<div style="color:#7170ff;font-size:7px;margin-bottom:4px;">◇ GEOMETRY</div>');
        html.push(vsSlider('Opacity','geom-opacity',STUDIO.params.geomOpacity,0,1,0.01));
        html.push('</div>');
      }

      // ═══ GAUSSIAN SPLAT LAYER ═══
      if (STUDIO.layers.splat) {
        html.push('<div style="border-top:1px solid rgba(255,255,255,0.03);padding-top:6px;margin-top:4px;">');
        html.push('<div style="color:#60d0ff;font-size:7px;margin-bottom:4px;">✧ GAUSSIAN SPLAT</div>');
        html.push(vsSlider('Opacity','splat-opacity',STUDIO.params.splatOpacity,0,1,0.01));
        html.push(vsSlider('Scale','splat-scale',STUDIO.params.splatScale,0.5,3,0.01));
        html.push('</div>');
      }

      // ═══ COLOR (hue/saturation/emission) ═══
      html.push('<div style="border-top:1px solid rgba(255,255,255,0.03);padding-top:6px;margin-top:4px;">');
      html.push('<div style="color:#ffaa00;font-size:7px;margin-bottom:4px;">🎨 COLOR & EMISSION</div>');
      html.push(vsSlider('Hue','hue',STUDIO.params.hue,0,1,0.001));
      html.push(vsSlider('Saturation','saturation',STUDIO.params.saturation,0,1,0.01));
      html.push(vsSlider('Emission','emission',STUDIO.params.emission,0,3,0.01));
      html.push(vsSlider('Emit Intensity','emitIntensity',STUDIO.params.emissionIntensity,0,5,0.01));
      // Color preview
      var h=STUDIO.params.hue,s=STUDIO.params.saturation,l=0.5;
      var c='#'+new (window.THREE?THREE.Color:function(){})().setHSL(h,s,l).getHexString();
      html.push('<div style="width:100%;height:10px;background:'+c+';border-radius:3px;margin-top:3px;border:1px solid rgba(255,255,255,0.05);"></div>');
      html.push('</div>');

      // ═══ FACES LAYER ═══
      if (STUDIO.layers.faces) {
        html.push('<div style="border-top:1px solid rgba(255,255,255,0.03);padding-top:6px;margin-top:4px;">');
        html.push('<div style="color:#3fb950;font-size:7px;margin-bottom:4px;">▣ FACES</div>');
        html.push(vsSlider('Face Opacity','face-opacity',STUDIO.params.faceOpacity,0,1,0.01));
        html.push(vsColorInput('Face Color','face-color',STUDIO.params.faceColor));
        html.push('</div>');
      }

      // ═══ EDGES LAYER ═══
      if (STUDIO.layers.edges) {
        html.push('<div style="border-top:1px solid rgba(255,255,255,0.03);padding-top:6px;margin-top:4px;">');
        html.push('<div style="color:#ff66cc;font-size:7px;margin-bottom:4px;">╼ EDGES</div>');
        html.push(vsSlider('Edge Opacity','edge-opacity',STUDIO.params.edgeOpacity,0,0.3,0.01));
        html.push(vsColorInput('Edge Color','edge-color',STUDIO.params.edgeColor));
        html.push('</div>');
      }

      // ═══ CENTRAL NODE ═══
      if (STUDIO.layers.centralNode) {
        html.push('<div style="border-top:1px solid rgba(255,255,255,0.03);padding-top:6px;margin-top:4px;background:rgba(113,112,255,0.02);border-radius:6px;padding:6px;">');
        html.push('<div style="color:#7170ff;font-size:7px;margin-bottom:4px;">⊙ CENTRAL GAUSSIAN NODE</div>');
        html.push(vsSlider('Node Size','central-size',STUDIO.params.centralNodeSize,0.05,0.5,0.01));
        html.push(vsSlider('Node Emission','central-emission',STUDIO.params.centralNodeEmission,0,5,0.01));
        html.push('</div>');
      }

      // ═══ VERTEX COLOR EDITOR (if vertex selected) ═══
      if (STUDIO.selectedVertex >= 0 && STUDIO.selectedVertex < 4) {
        var vk = 'vertex'+STUDIO.selectedVertex;
        var vp = STUDIO.params[vk];
        html.push('<div style="border-top:1px solid rgba(255,255,255,0.03);padding-top:6px;margin-top:4px;">');
        html.push('<div style="color:#ff66cc;font-size:7px;margin-bottom:4px;">🎯 VERTEX '+(STUDIO.selectedVertex+1)+' COLOR</div>');
        html.push(vsSlider('R','v'+STUDIO.selectedVertex+'-r',vp.r,0,1,0.01));
        html.push(vsSlider('G','v'+STUDIO.selectedVertex+'-g',vp.g,0,1,0.01));
        html.push(vsSlider('B','v'+STUDIO.selectedVertex+'-b',vp.b,0,1,0.01));
        html.push(vsSlider('A','v'+STUDIO.selectedVertex+'-a',1,0,1,0.01));
        html.push('</div>');
      }
    }

    // Close button
    html.push('<button style="width:100%;margin-top:8px;background:#16181d;color:#4a505c;border:1px solid rgba(255,255,255,0.04);border-radius:6px;padding:5px;cursor:pointer;font:8px monospace;" onclick="document.getElementById(\'vertex-studio\').remove();window._vertexStudio=false;">✕ Close</button>');

    panel.innerHTML = html.join('');
    document.body.appendChild(panel);
    wireVertButtons();
    wireLayerButtons();
    wireSliders();
  }

  function vsSlider(label, id, value, min, max, step) {
    return '<div style="margin-bottom:5px;"><div style="display:flex;justify-content:space-between;font-size:7px;"><span style="color:#6b7280;">'+label+'</span><span style="color:#7170ff;font-size:7px;" id="vs-'+id+'-val">'+value+'</span></div><input type="range" id="vs-'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" style="width:100%;accent-color:#7170ff;height:2px;"></div>';
  }

  function vsColorInput(label, id, value) {
    return '<div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;"><span style="color:#6b7280;font-size:7px;flex-shrink:0;">'+label+'</span><input type="color" id="vs-'+id+'" value="'+value+'" style="width:30px;height:16px;background:none;border:1px solid rgba(255,255,255,0.05);border-radius:3px;cursor:pointer;padding:0;"><input type="text" id="vs-'+id+'-txt" value="'+value+'" style="flex:1;background:#0f1115;border:1px solid rgba(255,255,255,0.03);border-radius:3px;color:#d4d4d8;font:7px monospace;padding:3px 5px;"></div>';
  }

  function wireVertButtons() {
    document.querySelectorAll('.vs-vert-btn').forEach(function(b) {
      b.addEventListener('click', function() {
        STUDIO.selectedVertex = parseInt(this.dataset.vert);
        document.getElementById('vertex-studio').remove(); window._vertexStudio = false; build();
      });
    });
  }

  function wireLayerButtons() {
    document.querySelectorAll('.vs-layer-btn').forEach(function(b) {
      b.addEventListener('click', function() {
        STUDIO.layers[this.dataset.layer] = !STUDIO.layers[this.dataset.layer];
        document.getElementById('vertex-studio').remove(); window._vertexStudio = false; build();
      });
    });
  }

  function wireSliders() {
    setInterval(function() {
      var panel = document.getElementById('vertex-studio'); if (!panel) return;
      panel.querySelectorAll('input[type=range]').forEach(function(s) {
        var v = parseFloat(s.value);
        var valEl = document.getElementById('vs-'+s.id+'-val'); if (valEl) valEl.textContent = v.toFixed(2);
        // Sync to diode
        if (STUDIO.diode && s.id === 'vs-hue') { STUDIO.diode.hue = v; STUDIO.params.hue = v; }
        if (STUDIO.diode && s.id === 'vs-emission') { STUDIO.diode.target = v; STUDIO.params.emission = v; }
        if (STUDIO.diode && s.id === 'vs-emitIntensity' && window.mesh && STUDIO.idx >= 0) {
          // Update instance metallic/emissive
        }
      });
    }, 300);
  }

  // ═══ WISHLIST DROP ═══
  window._studiowish = function() {
    var w = prompt('★ Drop a wish for the Vertex Studio!');
    if (w) { console.log('★ Vertex Studio Wish: '+w); if(window.toast) window.toast('★ Wish dropped!'); }
  };

  // ═══ CLICK DIODE TO OPEN ═══
  function wireClick() {
    if (!window.renderer || !window.mesh) { setTimeout(wireClick, 500); return; }
    window.renderer.domElement.addEventListener('click', function(e) {
      if (!window.mesh || !window.diodes) return;
      var ms = new THREE.Vector2(); var rc = new THREE.Raycaster();
      ms.x = (e.clientX/window.innerWidth)*2-1; ms.y = -(e.clientY/window.innerHeight)*2+1;
      rc.setFromCamera(ms, window.camera);
      var is = rc.intersectObject(window.mesh);
      if (is.length && is[0].instanceId < window.diodes.length) {
        STUDIO.diode = window.diodes[is[0].instanceId];
        STUDIO.idx = is[0].instanceId;
        STUDIO.params.hue = STUDIO.diode.hue;
        STUDIO.params.emission = STUDIO.diode.emission;
        e.stopPropagation(); e.preventDefault();
        document.getElementById('vertex-studio')?.remove(); window._vertexStudio = false; build();
      }
    });
  }

  setTimeout(function() { wireClick(); if (STUDIO.diode) build(); }, 3000);
  console.log('[VertexStudio] Per-diode vertex editor — click any shard to open');
})();
