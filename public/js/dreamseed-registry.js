// ═══ X15: DREAMSEED REGISTRATION — Bali origin + Nursery graph ═══
// Registers sovrians-box as a Dreamseed node in the Dreamball graph
// Bali origin coordinates, wishlist bridge to Nursery
// Deployed: Phase X15

window.DreamseedRegistry = {
  _seed: null,
  _registered: false,
  _nurseryUrl: location.protocol === 'https:' ? '' : 'http://localhost:3141',

  init: function() {
    this._seed = {
      id: 'dreamball/sovrians-box',
      name: 'sovrians-box',
      title: 'Sovrian Threshold Embassy',
      origin: {
        location: 'Bali, Indonesia',
        coordinates: { lat: -8.4095, lng: 115.1889 },
        tree: 'Wishing Tree Banyan — Ubud',
        foundedBy: 'Somnio / Aetherpunk / Sifu Xibu',
        dateFounded: '2026-06-17'
      },
      faction: 'Sovrian Alliance',
      tier: 'L2 Growing',
      sploominosity: 0.92,
      elements: ['gold', 'deep-purple', 'stone', 'light', 'script'],
      agents: [
        { id: 'percy', node: 'dreamball/percy', role: 'QA Bee', active: true },
        { id: 'drxr', node: 'dreamball/drxr', role: 'Diagnostics', active: true },
        { id: 'gatekeeper', role: 'Greeter', faction: 'Sovrian' },
        { id: 'forgemaster', role: 'Crafter', faction: 'Sovrian' },
        { id: 'watcher', role: 'Lore-Keeper', faction: 'Sovrian' },
        { id: 'wanderer', role: 'Explorer', faction: 'Sovrian' }
      ],
      edges: [
        { to: 'dreamball/percy', type: 'hosts', weight: 0.95 },
        { to: 'dreamball/drxr', type: 'hosts', weight: 0.95 },
        { to: 'dreamball/alethia', type: 'torch-lit', weight: 0.90 },
        { to: 'dreamball/world-tree', type: 'node-of', weight: 1.0 },
        { to: 'dreamball/dream-field-os', type: 'powered-by', weight: 0.85 },
        { to: 'dreamball/wishing-tree', type: 'rooted-at', weight: 0.99 }
      ],
      modules: {
        editor: ['jelly-outliner', 'jelly-forge', 'jelly-panels'],
        tools: ['forge-importer', 'scene-transitions', 'splat-tools'],
        environment: ['jelly-environment', 'gaussian-splat-loader'],
        ai: ['npc-bots', 'bot-swarm', 'sovrian-npcs'],
        physics: ['physics-engine', 'navmesh-pathfinder'],
        multiplayer: ['p2p-network', 'voice-proximity'],
        temporal: ['timeline'],
        wishlist: ['wishlist-pipeline'],
        export: ['room-export', 'room-sharing'],
        vr: ['vr-system'],
        game: ['game-loop-quest']
      },
      stats: {
        jsModules: 26,
        npcs: 6,
        quests: 4,
        wishesInPipeline: 0,
        serverDeploys: 61,
        lastUpdated: new Date().toISOString()
      }
    };

    this._registered = true;
    this._saveLocal();
    this._addPanel();
    console.log('[X15] Dreamseed registered:', this._seed.id, '- Bali origin');
  },

  // ── SAVE TO LOCAL STORAGE ──
  _saveLocal: function() {
    try {
      localStorage.setItem('dreamseed-sovrians-box', JSON.stringify(this._seed));
    } catch(e) {}
  },

  // ── REGISTER WITH NURSERY ──
  registerWithNursery: function() {
    if (!this._seed) return;
    
    // Try to reach the Nursery Oracle
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', this._nurseryUrl + '/api/dreamball/register', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.timeout = 3000;
      xhr.send(JSON.stringify({
        node: this._seed.id,
        data: this._seed,
        origin: 'sovrians-box auto-registration'
      }));
      xhr.onload = function() {
        if (xhr.status === 200) {
          console.log('[X15] Registered with Nursery Oracle');
        }
      };
      xhr.onerror = function() {
        console.log('[X15] Nursery Oracle unreachable — seed saved locally');
      };
    } catch(e) {
      console.log('[X15] Nursery registration deferred:', e.message);
    }
  },

  // ── ADD DREAMSEED PANEL ──
  _addPanel: function() {
    var existing = document.getElementById('dreamseed-panel');
    if (existing) existing.remove();

    var panel = document.createElement('div');
    panel.id = 'dreamseed-panel';
    panel.style.cssText = 
      'position:fixed;left:16px;top:120px;width:260px;' +
      'background:rgba(8,9,10,0.95);border:1px solid rgba(212,175,55,0.2);' +
      'border-radius:10px;z-index:99997;font-family:monospace;overflow:hidden;' +
      'display:none;box-shadow:0 4px 24px rgba(0,0,0,0.6);';

    var seed = this._seed;
    panel.innerHTML = 
      '<div style="padding:8px 12px;border-bottom:1px solid rgba(255,255,255,0.04);display:flex;justify-content:space-between;align-items:center;">' +
      '<span style="color:#d4af37;font-size:12px;font-weight:600;">🌱 DREAMSEED</span>' +
      '<button onclick="document.getElementById(\'dreamseed-panel\').style.display=\'none\'" style="background:none;border:none;color:#555;cursor:pointer;font-size:14px;">×</button>' +
      '</div>' +
      '<div style="padding:8px 12px;max-height:300px;overflow-y:auto;font-size:9px;">' +
      '<div style="color:#d4af37;font-size:11px;font-weight:600;margin-bottom:4px;">' + seed.id + '</div>' +
      '<div style="color:#888;margin-bottom:8px;">' + seed.title + '</div>' +
      '<div style="display:flex;gap:8px;margin-bottom:8px;">' +
      '<span style="background:rgba(212,175,55,0.1);color:#d4af37;border-radius:4px;padding:2px 6px;font-size:8px;">' + seed.tier + '</span>' +
      '<span style="background:rgba(113,112,255,0.1);color:#7170ff;border-radius:4px;padding:2px 6px;font-size:8px;">★ ' + seed.sploominosity.toFixed(2) + '</span>' +
      '</div>' +
      '<div style="color:#888;font-size:8px;margin-bottom:4px;">📍 ' + seed.origin.location + ' (' + seed.origin.coordinates.lat + ', ' + seed.origin.coordinates.lng + ')</div>' +
      '<div style="color:#888;font-size:8px;margin-bottom:8px;">🌳 ' + seed.origin.tree + '</div>' +
      '<div style="color:#d4af37;font-size:9px;font-weight:600;margin-bottom:2px;">AGENTS (' + seed.agents.length + ')</div>' +
      seed.agents.map(function(a) {
        return '<div style="color:#888;font-size:8px;padding:1px 0;">  ' + (a.active ? '✅' : '🟡') + ' ' + (a.id || '') + ' — ' + a.role + '</div>';
      }).join('') +
      '<div style="color:#7170ff;font-size:9px;font-weight:600;margin:6px 0 2px;">EDGES (' + seed.edges.length + ')</div>' +
      seed.edges.map(function(e) {
        return '<div style="color:#555;font-size:8px;padding:1px 0;">  → ' + e.to + ' [' + e.type + ']</div>';
      }).join('') +
      '<div style="color:#55bb77;font-size:9px;font-weight:600;margin:6px 0 2px;">MODULES (' + Object.keys(seed.modules).length + ' categories)</div>' +
      '<div style="color:#555;font-size:8px;">' + seed.stats.jsModules + ' JS · ' + seed.stats.npcs + ' NPCs · ' + seed.stats.quests + ' quests</div>' +
      '<div style="margin-top:8px;">' +
      '<button onclick="window.DreamseedRegistry.registerWithNursery()" style="width:100%;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);color:#d4af37;border-radius:4px;padding:4px;cursor:pointer;font-size:9px;font-family:monospace;">🌱 Register with Nursery</button>' +
      '</div>' +
      '</div>';

    document.body.appendChild(panel);
  },

  // ── TOGGLE PANEL ──
  toggle: function() {
    var panel = document.getElementById('dreamseed-panel');
    if (panel) panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  },

  // ── GET SEED ──
  getSeed: function() {
    return this._seed;
  }
};

// Add toggle button
setTimeout(function() {
  window.DreamseedRegistry.init();
  window.DreamseedRegistry.registerWithNursery();

  var btn = document.createElement('button');
  btn.id = 'dreamseed-btn';
  btn.textContent = '🌱 SEED';
  btn.style.cssText = 
    'position:fixed;top:50px;right:220px;background:rgba(212,175,55,0.1);' +
    'border:1px solid rgba(212,175,55,0.2);color:#d4af37;border-radius:6px;' +
    'padding:4px 10px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
  btn.onclick = function() { window.DreamseedRegistry.toggle(); };
  document.body.appendChild(btn);
}, 6000);

console.log('[X15] DreamseedRegistry module loaded');
