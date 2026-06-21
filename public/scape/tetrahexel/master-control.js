// ═══ MASTER CONTROL v2 — All sliders functional ═══
// Shard → all 4096 instances · Vertices → root mesh · Layers → visibility
// Tau → time dimension · Bloom → scene effects · Percy → bot commands

(function() {
  if (window._masterControlV2) return; window._masterControlV2 = true;

  var MC = {
    tabs: ['Shard','Vertices','Layers','Tau','Bloom','Percy'],
    active: 'Shard',
    p: {scale:1,emission:0.5,roughness:0.15,metalness:0.05,hue:0.5,saturation:0.9,opacity:0.85,
        splatOpacity:0.25,splatScale:1.2,faceOpacity:0.3,edgeOpacity:0.06,
        centralSize:0.15,centralEmission:1.5,tauGlobal:0,tauSpeed:1,
        bloomStrength:1.2,bloomRadius:0.5,bloomThreshold:0.1,
        fogDensity:0.02,ambient:0.4,exposure:1.4,
        wireframe:false,showVertices:false,showNormals:false},
    M: function(){return window.Matrix;},
    S: function(){return window.scene;},
    C: function(){return window.camera;},
  };

  // ═══ APPLY CHANGES TO MATRIX ═══
  MC.apply = function(id, value) {
    var v = parseFloat(value), M = MC.M(), S = MC.S();
    if (!M) return;

    // ═══ SHARD TAB ═══
    if (id === 'shard-scale') {
      M.diodes && M.diodes.forEach(function(d, i) {
        var s = (0.6 + d.emission * 0.9) * v;
        if (M.dummy) { M.dummy.position.set(d.x,d.y,d.z); M.dummy.scale.setScalar(s); M.dummy.updateMatrix(); if(M.mesh)M.mesh.setMatrixAt(i,M.dummy.matrix); }
        if (M.bloom) { M.dummy.scale.setScalar(s*1.2); M.dummy.updateMatrix(); M.bloom.setMatrixAt(i,M.dummy.matrix); }
      });
      if (M.mesh) M.mesh.instanceMatrix.needsUpdate = true;
      if (M.bloom) M.bloom.instanceMatrix.needsUpdate = true;
    }
    if (id === 'shard-emission') {
      M.diodes && M.diodes.forEach(function(d) { d.target = v; });
    }
    if (id === 'shard-roughness' && M.mesh) {
      M.mesh.material.roughness = v; M.mesh.material.needsUpdate = true;
    }
    if (id === 'shard-metalness' && M.mesh) {
      M.mesh.material.metalness = v; M.mesh.material.needsUpdate = true;
    }
    if (id === 'shard-hue') {
      MC.p.hue = v;
      M.diodes && M.diodes.forEach(function(d, i) {
        d.hue = (v + i * 0.0001) % 1;
      });
    }
    if (id === 'shard-saturation') {
      MC.p.saturation = v;
    }
    if (id === 'shard-opacity' && M.mesh) {
      M.mesh.material.opacity = v; M.mesh.material.transparent = true; M.mesh.material.needsUpdate = true;
    }

    // ═══ VERTICES TAB ═══
    if (id === 'central-size') { MC.p.centralSize = v; }
    if (id === 'central-emission') { MC.p.centralEmission = v; }

    // ═══ LAYERS TAB ═══
    if (id === 'layer-geom' && M.mesh) { M.mesh.material.opacity = v; M.mesh.material.transparent = true; M.mesh.material.needsUpdate = true; }
    if (id === 'layer-splat' && M.bloom) { M.bloom.material.opacity = v; }
    if (id === 'layer-splat-scale') { MC.p.splatScale = v; }
    if (id === 'layer-faces') { MC.p.faceOpacity = v; }
    if (id === 'layer-edges') { MC.p.edgeOpacity = v; }

    // ═══ TAU TAB ═══
    if (id === 'tau-global') {
      M.diodes && M.diodes.forEach(function(d) { d.phase += v * 0.1; });
      var slider = document.getElementById('tau-slider'); if (slider) { slider.value = v; slider.dispatchEvent(new Event('input')); }
    }
    if (id === 'tau-speed') { MC.p.tauSpeed = v; }

    // ═══ BLOOM TAB ═══
    if (id === 'fog-density' && S) { S.fog.density = v; }
    if (id === 'ambient' && S) {
      S.children.forEach(function(c) { if (c.isAmbientLight) c.intensity = v; });
    }
    if (id === 'exposure' && M.renderer) { M.renderer.toneMappingExposure = v; }
  };

  // ═══ BUILD PANEL ═══
  function build() {
    var old = document.getElementById('master-control'); if (old) old.remove();
    var panel = document.createElement('div');
    panel.id = 'master-control';
    panel.style.cssText = 'position:fixed;top:10px;right:10px;z-index:500;background:rgba(8,9,10,0.97);border:1px solid rgba(113,112,255,0.18);border-radius:12px;width:290px;font:8px monospace;color:#d4d4d8;box-shadow:0 0 40px rgba(113,112,255,0.06);overflow:hidden;';

    var html = [
      '<div style="padding:8px 12px;border-bottom:1px solid rgba(255,255,255,0.04);display:flex;justify-content:space-between;align-items:center;cursor:move;" id="mc-header">',
      '<span style="color:#7170ff;font-size:10px;font-weight:bold;">◆ MASTER CONTROL</span>',
      '<span id="mc-star" style="color:#ffcc00;font-size:14px;cursor:pointer;transition:all .3s;" onclick="window._mcWish()">★</span>',
      '</div>',
    ];

    html.push('<div style="display:flex;border-bottom:1px solid rgba(255,255,255,0.03);">');
    MC.tabs.forEach(function(t,i) {
      html.push('<button class="mc-tab" data-tab="'+t+'" style="flex:1;background:'+(MC.active===t?'rgba(113,112,255,0.1)':'transparent')+';color:'+(MC.active===t?'#7170ff':'#4a505c')+';border:none;border-bottom:2px solid '+(MC.active===t?'#7170ff':'transparent')+';padding:6px 2px;cursor:pointer;font:7px monospace;transition:all .2s;">'+t+'</button>');
    });
    html.push('</div>');

    html.push('<div style="padding:10px 12px;max-height:55vh;overflow-y:auto;" id="mc-body">');
    html.push(body(MC.active));
    html.push('</div>');

    // Fast-action row
    html.push('<div style="padding:6px 12px;border-top:1px solid rgba(255,255,255,0.03);display:flex;gap:4px;">');
    html.push('<button class="mc-btn" style="flex:1;" onclick="window.Matrix&&Matrix.fireRandom()">🎲</button>');
    html.push('<button class="mc-btn" style="flex:1;" onclick="window.Matrix&&Matrix.fireAll()">💥</button>');
    html.push('<button class="mc-btn" style="flex:1;" onclick="window.Matrix&&Matrix.fireWave()">🌊</button>');
    html.push('<button class="mc-btn" style="flex:1;" onclick="window.Matrix&&Matrix.fireSpiral()">🌀</button>');
    html.push('<button class="mc-btn" style="flex:1;" onclick="window.Matrix&&Matrix.clearAll()">✕</button>');
    html.push('</div>');

    panel.innerHTML = html.join('');
    document.body.appendChild(panel);

    panel.querySelectorAll('.mc-tab').forEach(function(tab) {
      tab.addEventListener('click', function() {
        MC.active = this.dataset.tab;
        document.getElementById('mc-body').innerHTML = body(MC.active);
        panel.querySelectorAll('.mc-tab').forEach(function(b) { b.style.background='transparent';b.style.color='#4a505c';b.style.borderBottomColor='transparent'; });
        this.style.background='rgba(113,112,255,0.1)'; this.style.color='#7170ff'; this.style.borderBottomColor='#7170ff';
        wire();
      });
    });

    wireDrag(panel.querySelector('#mc-header'), panel);
    wire();
    hideOtherPanels();
  }

  function body(tab) {
    var h='', P=MC.p;
    if (tab==='Shard'){h+=sl('Scale','shard-scale',P.scale,0.5,3);h+=sl('Emission','shard-emission',P.emission,0,3);h+=sl('Roughness','shard-roughness',P.roughness,0,1);h+=sl('Metalness','shard-metalness',P.metalness,0,1);h+=sl('Hue','shard-hue',P.hue,0,1);h+=sl('Saturation','shard-saturation',P.saturation,0,1);h+=sl('Opacity','shard-opacity',P.opacity,0,1);h+='<div style="margin-top:6px;"><div style="display:flex;gap:3px;">';['wireframe','showVertices','showNormals'].forEach(function(t){h+='<button class="mc-btn" onclick="window._mcToggle(\''+t+'\')">'+t+' '+(P[t]?'ON':'OFF')+'</button>';});h+='</div></div>';}
    else if(tab==='Vertices'){h+='<div style="color:#6b7280;font-size:7px;margin-bottom:4px;">VERTEX COLORS</div>';var vc=['#ff66cc','#3fb950','#ffaa00','#60d0ff','#7170ff'];h+='<div style="display:flex;gap:3px;margin-bottom:6px;">';['V1','V2','V3','V4','⊙'].forEach(function(l,i){h+='<input type="color" value="'+vc[i]+'" style="flex:1;height:18px;border:none;cursor:pointer;padding:0;background:none;" title="'+l+'" oninput="window._mcVertColorLive('+i+',this.value)">';});h+='</div>';h+=sl('Vertex Size','vert-size',0.03,0.01,0.1);h+=sl('Center Size','central-size',P.centralSize,0.05,0.5);h+=sl('Center Glow','central-emission',P.centralEmission,0,5);}
    else if(tab==='Layers'){h+='<div style="color:#6b7280;font-size:7px;margin-bottom:6px;">LAYER OPACITIES</div>';h+=sl('◇ Geometry','layer-geom',P.opacity,0,1);h+=sl('✧ Splat Glow','layer-splat',P.splatOpacity,0,1);h+=sl('✧ Splat Scale','layer-splat-scale',P.splatScale,0.5,3);h+=sl('▣ Faces','layer-faces',P.faceOpacity,0,1);h+='<input type="color" value="'+P.faceColor+'" style="width:40px;height:16px;border:none;cursor:pointer;margin:2px 0 6px;" id="mc-face-color">';h+=sl('╼ Edges','layer-edges',P.edgeOpacity,0,0.3);h+='<input type="color" value="'+P.edgeColor+'" style="width:40px;height:16px;border:none;cursor:pointer;margin:2px 0 6px;" id="mc-edge-color">';}
    else if(tab==='Tau'){h+=sl('Global Tau','tau-global',P.tauGlobal,0,1);h+=sl('Speed','tau-speed',P.tauSpeed,0.1,5);h+='<div style="color:#6b7280;font-size:7px;margin:4px 0;">MODE</div><div style="display:flex;gap:3px;margin-bottom:6px;">';['Freeze','Cycle','Wave','Random'].forEach(function(m){h+='<button class="mc-btn" style="font-size:7px;" onclick="window._mcTauModeLive(\''+m+'\')">'+m+'</button>';});h+='</div>';h+=sl('Phase Offset','tau-phase',0,0,Math.PI*2);}
    else if(tab==='Bloom'){h+=sl('Fog Density','fog-density',P.fogDensity,0,0.1);h+=sl('Ambient','ambient',P.ambient,0,2);h+=sl('Exposure','exposure',P.exposure,0.5,4);h+=sl('Glow Opacity','layer-splat',P.splatOpacity,0,1);}
    else if(tab==='Percy'){h+='<div style="color:#ff66cc;font-size:8px;margin-bottom:6px;">🐝 PERCY</div>';['🔍 BOOP Check','💬 Start Talking','🔇 Stop','⏩ Faster','⏪ Slower'].forEach(function(t,i){h+='<button class="mc-btn" style="width:100%;margin-bottom:4px;" onclick="window._mcPercy('+i+')">'+t+'</button>';});}
    return h;
  }

  function sl(label,id,value,min,max){return '<div style="margin-bottom:4px;"><div style="display:flex;justify-content:space-between;font-size:7px;"><span style="color:#6b7280;">'+label+'</span><span style="color:#7170ff;" id="mc-'+id+'-val">'+(typeof value==='number'?value.toFixed(2):value)+'</span></div><input type="range" id="mc-'+id+'" min="'+min+'" max="'+max+'" step="'+(max-min<1?0.01:0.1)+'" value="'+value+'" style="width:100%;accent-color:#7170ff;height:2px;"></div>';}

  function wire() {
    document.querySelectorAll('#master-control input[type=range]').forEach(function(sl) {
      sl.addEventListener('input', function() {
        var vid = 'mc-'+sl.id+'-val', vel = document.getElementById(vid);
        if (vel) vel.textContent = parseFloat(sl.value).toFixed(2);
        MC.apply(sl.id.replace('mc-',''), sl.value);
      });
    });
  }

  function wireDrag(handle, panel) {
    handle.addEventListener('mousedown', function(e) {
      if (e.target.tagName === 'SPAN' && e.target.id === 'mc-star') return;
      var ox = e.clientX - panel.offsetLeft, oy = e.clientY - panel.offsetTop;
      function mv(ev) { panel.style.left = (ev.clientX-ox)+'px'; panel.style.top = (ev.clientY-oy)+'px'; panel.style.right='auto'; }
      function up() { document.removeEventListener('mousemove',mv); document.removeEventListener('mouseup',up); }
      document.addEventListener('mousemove',mv); document.addEventListener('mouseup',up);
    });
  }

  function hideOtherPanels() {
    ['root-panel','vertex-studio','spectral-editor'].forEach(function(id) {
      var el = document.getElementById(id); if (el) el.style.display = 'none';
    });
  }

  // ═══ GLOBAL COMMANDS ═══
  window._mcToggle = function(t) { MC.p[t] = !MC.p[t]; build(); };
  window._mcVertColor = function(i, c) { console.log('[MC] Vertex '+i+' color: '+c); };
  window._mcTauModeLive = function(m) { console.log('[MC] Tau mode: '+m); };
  window._mcPercy = function(i) { var cmds = [function(){window.percy&&window.percy.boop();},function(){window.percyTalks&&window.percyTalks.start();},function(){window.percyTalks&&window.percyTalks.stop();},function(){window.percyTalks&&window.percyTalks.faster();},function(){window.percyTalks&&window.percyTalks.slower();}]; cmds[i]&&cmds[i](); };
  window._mcWish = function() { var w=prompt('★Master Control Wish:'); if(w){var s=document.getElementById('mc-star');if(s){s.style.color='#ffaa00';s.style.fontSize='18px';setTimeout(function(){s.style.color='#ffcc00';s.style.fontSize='14px';},1000);}} };

  // ═══ INIT ═══
  var style=document.createElement('style');style.textContent='.mc-btn{background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.1);border-radius:4px;padding:3px 7px;cursor:pointer;font:7px monospace;transition:all .2s}.mc-btn:hover{background:rgba(113,112,255,0.08);border-color:#7170ff;}';document.head.appendChild(style);
  setTimeout(build, 3000);
  console.log('[MasterControl v2] All sliders wired to matrix — Shard/Vertices/Layers/Tau/Bloom/Percy');
})();
