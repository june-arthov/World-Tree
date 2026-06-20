// ═══ TETRAHEXEL HUDL v1 — Loading bars + wishlist + floating HUDL ═══
// Adds to tetrahexel-sif.js: progress bars, HUDL bottom bar, ★ on all panels

(function augment() {
  if (window._hudlAugmented) return;
  window._hudlAugmented = true;

  // ═══ LOADING BAR (top center) ═══
  const loadingBar = document.createElement('div');
  loadingBar.id = 'loading-bar';
  loadingBar.style.cssText = [
    'position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:100;',
    'width:300px;height:3px;background:transparent;border-radius:0 0 4px 4px;',
    'overflow:hidden;opacity:0;transition:opacity .3s;pointer-events:none;'
  ].join('');
  loadingBar.innerHTML = '<div id="loading-fill" style="height:100%;background:linear-gradient(90deg,#7170ff,#a78bfa);width:0%;transition:width .3s;border-radius:0 0 4px 4px;"></div>';
  document.body.appendChild(loadingBar);

  window.showLoading = function(msg, progress) {
    const bar = document.getElementById('loading-bar');
    const fill = document.getElementById('loading-fill');
    if (bar) bar.style.opacity = '1';
    if (fill) fill.style.width = Math.min(100, Math.max(0, progress || 0)) + '%';
    if (msg && window.status) window.status(msg);
  };

  window.hideLoading = function() {
    const bar = document.getElementById('loading-bar');
    if (bar) { setTimeout(function() { bar.style.opacity = '0'; }, 300); }
    const fill = document.getElementById('loading-fill');
    if (fill) setTimeout(function() { fill.style.width = '0%'; }, 400);
  };

  // ═══ HUDL BOTTOM BAR ═══
  const hudl = document.createElement('div');
  hudl.id = 'tetrahexel-hudl';
  hudl.style.cssText = [
    'position:fixed;bottom:0;left:0;right:0;z-index:90;height:36px;',
    'background:rgba(8,9,10,0.95);border-top:1px solid rgba(113,112,255,0.1);',
    'display:flex;align-items:center;justify-content:center;gap:2px;',
    'font-family:"JetBrains Mono",monospace;font-size:9px;'
  ].join('');

  const tabs = [
    { id:'tab-field', icon:'🝔', label:'Field', active:true },
    { id:'tab-media', icon:'📁', label:'Media' },
    { id:'tab-camera', icon:'📷', label:'Camera' },
    { id:'tab-wish', icon:'★', label:'Wishlist' },
  ];

  let activeTab = 'tab-field';

  tabs.forEach(function(tab) {
    const btn = document.createElement('button');
    btn.id = tab.id;
    btn.style.cssText = [
      'background:' + (tab.active ? 'rgba(113,112,255,0.1)' : 'transparent') + ';',
      'color:' + (tab.active ? '#7170ff' : '#4a505c') + ';',
      'border:1px solid ' + (tab.active ? 'rgba(113,112,255,0.15)' : 'transparent') + ';',
      'border-radius:6px;padding:4px 14px;cursor:pointer;',
      'font-family:"JetBrains Mono",monospace;font-size:9px;',
      'transition:all .2s;display:flex;align-items:center;gap:5px;'
    ].join('');
    btn.innerHTML = tab.icon + ' ' + tab.label;
    btn.addEventListener('click', function() {
      document.querySelectorAll('#tetrahexel-hudl button').forEach(function(b) {
        b.style.background = 'transparent'; b.style.borderColor = 'transparent'; b.style.color = '#4a505c';
      });
      btn.style.background = 'rgba(113,112,255,0.1)'; btn.style.borderColor = 'rgba(113,112,255,0.15)'; btn.style.color = '#7170ff';
      activeTab = tab.id;
      updateHudlContent(tab.id);
    });
    hudl.appendChild(btn);
  });

  // Node count display
  const nodeCount = document.createElement('span');
  nodeCount.id = 'hudl-nodes';
  nodeCount.style.cssText = 'position:absolute;right:16px;color:#4a505c;font-size:8px;';
  nodeCount.textContent = '0 nodes';
  hudl.appendChild(nodeCount);

  document.body.appendChild(hudl);

  // ═══ HUDL CONTENT PANEL ═══
  const hudlContent = document.createElement('div');
  hudlContent.id = 'hudl-content';
  hudlContent.style.cssText = [
    'position:fixed;bottom:40px;left:50%;transform:translateX(-50%);z-index:89;',
    'background:rgba(8,9,10,0.95);border:1px solid rgba(113,112,255,0.1);',
    'border-radius:8px 8px 0 0;padding:14px;min-width:400px;max-width:90vw;',
    'font-family:"JetBrains Mono",monospace;font-size:9px;color:#d4d4d8;',
    'display:none;max-height:200px;overflow-y:auto;'
  ].join('');
  document.body.appendChild(hudlContent);

  function updateHudlContent(tabId) {
    const content = document.getElementById('hudl-content');
    if (!content) return;
    content.style.display = 'block';

    if (tabId === 'tab-field') {
      content.innerHTML = [
        '<div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span style="color:#7170ff;">🝔 FIELD CONTROLS</span><button style="background:none;border:none;color:#4a505c;cursor:pointer;font-size:14px;" onclick="document.getElementById(\"hudl-content\").style.display=\"none\"">×</button></div>',
        '<div style="display:flex;gap:10px;flex-wrap:wrap;">',
        '<div style="flex:1;min-width:80px;"><div style="color:#6b7280;font-size:7px;margin-bottom:2px;">LATTICE</div><select id="hudl-lattice" style="width:100%;background:#0f1115;border:1px solid rgba(255,255,255,0.05);border-radius:4px;color:#d4d4d8;font-size:8px;padding:3px;font-family:monospace;"><option value=8>8³</option><option value=12 selected>12³</option><option value=16>16³</option><option value=20>20³</option></select></div>',
        '<div style="flex:1;min-width:80px;"><div style="color:#6b7280;font-size:7px;margin-bottom:2px;">CELL</div><select id="hudl-cell" style="width:100%;background:#0f1115;border:1px solid rgba(255,255,255,0.05);border-radius:4px;color:#d4d4d8;font-size:8px;padding:3px;font-family:monospace;"><option value=0.4>0.4</option><option value=0.6 selected>0.6</option><option value=0.8>0.8</option><option value=1>1.0</option></select></div>',
        '</div>',
        '<div style="margin-top:8px;"><div style="color:#6b7280;font-size:7px;margin-bottom:2px;">DEPTH</div><input type="range" id="hudl-depth" min=0 max=3 step=0.1 value=2 style="width:100%;accent-color:#7170ff;height:3px;"></div>',
        '<button style="width:100%;margin-top:8px;background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.15);border-radius:6px;padding:6px;cursor:pointer;font-family:monospace;font-size:9px;" onclick="window._rebuildField()">🝔 Rebuild Field</button>',
      ].join('');
      // Wire controls
      setTimeout(function() {
        var hl = document.getElementById('hudl-lattice'); if (hl) hl.addEventListener('change', function() { window._latticeSize = parseInt(this.value); });
        var hc = document.getElementById('hudl-cell'); if (hc) hc.addEventListener('change', function() { window._cellSize = parseFloat(this.value); });
        var hd = document.getElementById('hudl-depth'); if (hd) hd.addEventListener('input', function() { window._depthVal = parseFloat(this.value); });
      }, 100);
    } else if (tabId === 'tab-media') {
      content.innerHTML = [
        '<div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span style="color:#7170ff;">📁 MEDIA INFO</span><button style="background:none;border:none;color:#4a505c;cursor:pointer;font-size:14px;" onclick="document.getElementById(\"hudl-content\").style.display=\"none\"">×</button></div>',
        '<div style="color:#6b7280;font-size:8px;line-height:1.6;">',
        'Type: <span style="color:#d4d4d8;" id="hudl-media-type">none</span><br>',
        'Resolution: <span style="color:#d4d4d8;" id="hudl-res">—</span><br>',
        'Format: <span style="color:#d4d4d8;" id="hudl-format">—</span><br>',
        'Nodes active: <span style="color:#7170ff;" id="hudl-active-nodes">0</span>',
        '</div>',
      ].join('');
    } else if (tabId === 'tab-camera') {
      content.innerHTML = [
        '<div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span style="color:#7170ff;">📷 CAMERA</span><button style="background:none;border:none;color:#4a505c;cursor:pointer;font-size:14px;" onclick="document.getElementById(\"hudl-content\").style.display=\"none\"">×</button></div>',
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">',
        '<div><div style="color:#6b7280;font-size:7px;">FOV</div><input type="range" id="hudl-fov" min=30 max=120 value=65 style="width:100%;accent-color:#7170ff;height:3px;"><span style="color:#7170ff;font-size:8px;" id="hudl-fov-val">65°</span></div>',
        '<div><div style="color:#6b7280;font-size:7px;">DISTANCE</div><input type="range" id="hudl-dist" min=2 max=30 value=10 style="width:100%;accent-color:#7170ff;height:3px;"><span style="color:#7170ff;font-size:8px;" id="hudl-dist-val">10</span></div>',
        '<div><div style="color:#6b7280;font-size:7px;">DAMPING</div><input type="range" id="hudl-damp" min=0.02 max=0.3 step=0.02 value=0.08 style="width:100%;accent-color:#7170ff;height:3px;"><span style="color:#7170ff;font-size:8px;" id="hudl-damp-val">0.08</span></div>',
        '<div style="display:flex;align-items:flex-end;"><button style="width:100%;background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.15);border-radius:4px;padding:4px;cursor:pointer;font-family:monospace;font-size:8px;" onclick="window._resetCam()">⟲ Reset</button></div>',
        '</div>',
      ].join('');
    } else if (tabId === 'tab-wish') {
      content.innerHTML = [
        '<div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span style="color:#ffaa00;">★ WISHLIST</span><button style="background:none;border:none;color:#4a505c;cursor:pointer;font-size:14px;" onclick="document.getElementById(\"hudl-content\").style.display=\"none\"">×</button></div>',
        '<div style="color:#6b7280;font-size:8px;line-height:1.6;">',
        '★ Gaussian splat renderer (gsplat.js)<br>',
        '★ Real-time audio visualization<br>',
        '★ 4D Tau timeline scrubbing<br>',
        '★ Depth estimator for images<br>',
        '★ Export .ply point cloud<br>',
        '★ MERLIN observer node<br>',
        '★ Portal to World-Tree scapes<br>',
        '</div>',
        '<input placeholder="Add wish..." style="width:100%;margin-top:6px;background:#0f1115;border:1px solid rgba(255,255,255,0.05);border-radius:4px;color:#d4d4d8;font-size:8px;padding:4px 8px;font-family:monospace;" id="wish-input">',
        '<button style="width:100%;margin-top:4px;background:#16181d;color:#ffaa00;border:1px solid rgba(255,170,0,0.15);border-radius:6px;padding:5px;cursor:pointer;font-family:monospace;font-size:9px;" onclick="var w=document.getElementById(\"wish-input\");if(w&&w.value){alert(\"★ Wish dropped: \"+w.value);w.value=\"\"}">★ Drop Wish</button>',
      ].join('');
    }
  }

  // ═══ WISHLIST STARS ON ALL PANELS ═══
  function addWishlistStars() {
    setTimeout(function() {
      document.querySelectorAll('.sif-panel-header').forEach(function(header) {
        if (header.querySelector('.wish-star')) return;
        const star = document.createElement('span');
        star.className = 'wish-star';
        star.style.cssText = 'cursor:pointer;color:#ffaa00;font-size:12px;margin-left:6px;opacity:0.5;transition:opacity .2s;';
        star.textContent = '★';
        star.title = 'Drop a wish for this panel';
        star.addEventListener('click', function(e) {
          e.stopPropagation();
          star.style.opacity = '1';
          setTimeout(function() { star.style.opacity = '0.5'; }, 1000);
          // Switch to wishlist tab
          document.getElementById('tab-wish').click();
        });
        header.appendChild(star);
      });
    }, 1000);
  }
  addWishlistStars();

  // ═══ PROGRESS HOOKS ═══
  window._origHandleFile = window.handleFile;
  window.handleFile = async function(file) {
    showLoading('Reading file...', 10);
    await new Promise(function(r) { setTimeout(r, 100); });
    showLoading('Sampling media...', 30);
    try {
      if (window._origHandleFile) await window._origHandleFile(file);
    } catch(e) { console.error(e); }
    showLoading('Projecting onto lattice...', 70);
    await new Promise(function(r) { setTimeout(r, 200); });
    showLoading('Rendering field...', 90);
    await new Promise(function(r) { setTimeout(r, 100); });
    showLoading('Complete', 100);
    setTimeout(function() { hideLoading(); }, 500);
  };

  // ═══ GLOBALS FOR HUDL ═══
  window._rebuildField = function() {
    showLoading('Rebuilding lattice...', 50);
    setTimeout(function() {
      if (window.clearField) window.clearField();
      if (window.generateLattice) window.generateLattice(window._latticeSize || 12, window._cellSize || 0.6);
      if (window.updateDisplay) window.updateDisplay();
      showLoading('Field rebuilt', 100);
      setTimeout(hideLoading, 400);
    }, 300);
  };
  window._resetCam = function() {
    if (window.camera) { window.camera.position.set(0,3,10); window.camera.lookAt(0,0,0); }
    if (window.controls) { window.controls.target.set(0,0,0); window.controls.update(); }
  };

  // ═══ NODE COUNT UPDATER ═══
  setInterval(function() {
    const nc = document.getElementById('hudl-nodes');
    if (nc && window.nodes) {
      const active = window.nodes.filter(function(n) { return n.awareness > 0.001; }).length;
      nc.textContent = active + ' / ' + window.nodes.length + ' nodes';
    }
  }, 1000);

  // ═══ CLICK HUDL TAB TO TOGGLE CONTENT ═══
  document.querySelectorAll('#tetrahexel-hudl button').forEach(function(btn) {
    btn.addEventListener('click', function() {
      const content = document.getElementById('hudl-content');
      if (content.style.display === 'block' && btn.id === activeTab) {
        content.style.display = 'none';
      }
    });
  });

  console.log('[HUDL] Loading bars + HUDL + Wishlist ★ augmented');
})();
