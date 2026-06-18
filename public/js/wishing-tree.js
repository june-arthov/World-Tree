// ═══ WISHING TREE — Alethia's living wishlist ═══
// Seeds → Saplings → Branches → Fruit · awareness grows wishes
// Bot wishes get context · grants sprout from high-priority seeds

(function() {
  'use strict';

  var WishingTree = {
    _seeds: [], _saplings: [], _fruit: [], _grants: [], _treeAge: 0, _totalAwareness: 0,

    init: function() {
      this._load();
      this._treeAge = this._seeds.length > 0 ? Math.floor((Date.now() - new Date(this._seeds[0].created || Date.now()).getTime()) / 86400000) : 0;
      console.log('🌳 Tree: ' + this._seeds.length + ' seeds · ' + this._saplings.length + ' saplings · ' + this._fruit.length + ' fruit');
    },

    plant: function(opts) {
      var seed = {
        id: 'seed-' + Date.now(), title: opts.title || 'Seed', description: opts.description || '',
        priority: opts.priority || 3, source: opts.source || 'unknown', context: opts.context || '',
        category: opts.category || this._categorize(opts.title || ''),
        status: 'seed', awareness: 0, votes: 0, planted: new Date().toISOString(),
        waterings: 0, lastWatered: null, grantId: null, parentSeed: opts.parentSeed || null, tags: opts.tags || []
      };
      this._seeds.push(seed);
      if (seed.priority >= 4) this._sproutGrant(seed);
      this._save();
      console.log('🌱 Planted:', seed.title.slice(0,40), '|', seed.source);
      return seed;
    },

    water: function(seedId) {
      var seed = this._seeds.find(function(s) { return s.id === seedId; });
      if (!seed) return;
      seed.votes++; seed.waterings++;
      seed.awareness = Math.min(100, seed.awareness + 5 + seed.votes * 0.5);
      seed.lastWatered = new Date().toISOString();
      if (seed.awareness >= 50 && seed.status === 'seed') {
        seed.status = 'sapling'; this._saplings.push(seed);
        this._seeds = this._seeds.filter(function(s) { return s.id !== seedId; });
        console.log('🌿 Sprouted:', seed.title.slice(0,40));
      }
      this._save();
    },

    harvest: function(seedId) {
      var all = this._seeds.concat(this._saplings);
      var wish = all.find(function(w) { return w.id === seedId; });
      if (!wish) return;
      wish.status = 'fruit'; wish.harvested = new Date().toISOString();
      this._fruit.push(wish);
      this._seeds = this._seeds.filter(function(s) { return s.id !== seedId; });
      this._saplings = this._saplings.filter(function(s) { return s.id !== seedId; });
      this._totalAwareness += wish.awareness;
      this._save();
      if (window.TaskBar) window.TaskBar.done('🍎 ' + wish.title.slice(0,30));
    },

    _sproutGrant: function(seed) {
      var g = { id: 'grant-' + seed.id, seedId: seed.id, title: 'Grant: ' + seed.title,
        agency: 'Wishing Tree Foundation', amount: seed.priority >= 5 ? '$200K-$500K' : '$50K-$200K', created: new Date().toISOString() };
      seed.grantId = g.id;
      this._grants.push(g);
      if (this._grants.length > 50) this._grants.shift();
    },

    generateBotWish: function(botId) {
      var pools = {
        percy: [{ title: 'BOOP verification for all scene objects', desc: 'Auto-BOOP scan all meshes', cat: 'qa' },
          { title: 'GAZE dot should track attention metrics', desc: 'Show observation duration per object', cat: 'perception' },
          { title: 'Fix-table: overlapping UI panels in edit mode', desc: 'Panels collide when cascading', cat: 'ui' }],
        drxr: [{ title: 'Optimize Morton index rebuild', desc: 'Target <4ms from current 12ms', cat: 'engine' },
          { title: 'WebGPU compute shader pipeline', desc: 'Replace canvas2D Gaussian fallback', cat: 'rendering' },
          { title: 'Frame budget profiling for 67 modules', desc: 'Per-module main-thread cost analysis', cat: 'performance' }],
        alethia: [{ title: 'MyScape library sync with open access', desc: 'Shadow library for bot knowledge bases', cat: 'knowledge' },
          { title: 'Auto-grant from wish density clusters', desc: '5+ wishes in same category = grant proposal', cat: 'grants' },
          { title: 'Lightweight .scape viewer for students', desc: 'Read-only client for low-end devices', cat: 'access' }],
        watcher: [{ title: 'Archive bot conversation history', desc: 'Store all swarm chats for timeline', cat: 'archive' },
          { title: 'Cross-scape wish aggregation', desc: 'Merge wishlists from all regions', cat: 'network' }]
      };
      var pool = pools[botId] || pools.percy;
      var pick = pool[Math.floor(Math.random() * pool.length)];
      return this.plant(Object.assign(pick, { source: botId, context: 'Auto-wish from ' + botId + ' swarm', priority: 2 + Math.floor(Math.random() * 3) }));
    },

    _categorize: function(t) {
      var l=t.toLowerCase();
      if (l.indexOf('render')>=0||l.indexOf('shader')>=0) return 'rendering';
      if (l.indexOf('ui')>=0||l.indexOf('panel')>=0) return 'ui';
      if (l.indexOf('bot')>=0||l.indexOf('percy')>=0) return 'bots';
      if (l.indexOf('physics')>=0) return 'physics';
      if (l.indexOf('export')>=0||l.indexOf('scape')>=0) return 'export';
      if (l.indexOf('grant')>=0||l.indexOf('knowledge')>=0) return 'knowledge';
      return 'general';
    },

    getStats: function() { return { seeds: this._seeds.length, saplings: this._saplings.length, fruit: this._fruit.length, grants: this._grants.length, awareness: Math.round(this._totalAwareness), age: this._treeAge }; },

    exportMarkdown: function() {
      var md = '# 🌳 The Wishing Tree\n\n**Seeds:** ' + this._seeds.length + ' | **Saplings:** ' + this._saplings.length + ' | **Fruit:** ' + this._fruit.length + ' | **Grants:** ' + this._grants.length + '\n\n';
      if (this._seeds.length > 0) {
        md += '## 🌱 Seeds\n\n';
        this._seeds.slice().reverse().forEach(function(s) { md += '### ' + s.title + '\n- ' + s.source + ' | ⭐'.repeat(s.priority) + ' | ' + Math.round(s.awareness) + '%\n- ' + (s.description||'') + '\n\n'; });
      }
      if (this._fruit.length > 0) { md += '## 🍎 Fruit\n\n'; this._fruit.slice(-5).reverse().forEach(function(f) { md += '- ✅ ' + f.title + '\n'; }); }
      var blob = new Blob([md], {type:'text/markdown'}); var url = URL.createObjectURL(blob); var a = document.createElement('a');
      a.href = url; a.download = 'wishing-tree.md'; a.click(); setTimeout(function(){URL.revokeObjectURL(url);},100);
    },

    _load: function() { try { var d=JSON.parse(localStorage.getItem('wishing-tree')||'{}'); this._seeds=d.seeds||[]; this._saplings=d.saplings||[]; this._fruit=d.fruit||[]; this._grants=d.grants||[]; } catch(e) {} },
    _save: function() { try { localStorage.setItem('wishing-tree', JSON.stringify({seeds:this._seeds,saplings:this._saplings,fruit:this._fruit,grants:this._grants,totalAwareness:this._totalAwareness})); } catch(e) {} }
  };

  // Panel
  function showTreePanel() {
    var ex = document.getElementById('tree-panel'); if (ex) { ex.remove(); return; }
    var s = WishingTree.getStats();
    var panel = document.createElement('div'); panel.id = 'tree-panel'; panel.className = 'scape-ui';
    panel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:380px;max-height:500px;background:rgba(5,5,10,0.97);border:1px solid rgba(212,175,55,0.2);border-radius:14px;padding:14px;z-index:99998;font-family:monospace;overflow-y:auto;box-shadow:0 0 40px rgba(212,175,55,0.1);';

    var html = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">' +
      '<span style="font-size:28px;">🌳</span><div><span style="color:#d4af37;font-size:14px;font-weight:600;">THE WISHING TREE</span>' +
      '<span style="color:#555;font-size:8px;margin-left:4px;">' + s.age + ' days</span></div>' +
      '<button onclick="document.getElementById(\"tree-panel\").remove()" style="margin-left:auto;background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button></div>' +

      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px;">' +
      '<div style="padding:8px;background:rgba(85,187,119,0.05);border-radius:8px;text-align:center;"><div style="font-size:24px;">🌱</div><div style="color:#55bb77;font-size:20px;">'+s.seeds+'</div><div style="color:#555;font-size:7px;">Seeds</div></div>' +
      '<div style="padding:8px;background:rgba(212,175,55,0.05);border-radius:8px;text-align:center;"><div style="font-size:24px;">🌿</div><div style="color:#d4af37;font-size:20px;">'+s.saplings+'</div><div style="color:#555;font-size:7px;">Saplings</div></div>' +
      '<div style="padding:8px;background:rgba(204,85,85,0.05);border-radius:8px;text-align:center;"><div style="font-size:24px;">🍎</div><div style="color:#cc5555;font-size:20px;">'+s.fruit+'</div><div style="color:#555;font-size:7px;">Fruit</div></div>' +
      '</div>' +

      '<div style="display:flex;gap:4px;margin-bottom:10px;">' +
      '<button class="scape-btn" onclick="WishingTree.exportMarkdown()" style="flex:1;font-size:8px;">📄 Export</button>' +
      '<button class="scape-btn green" onclick="window._treePlant()" style="flex:1;font-size:8px;">🌱 Plant</button>' +
      '<button class="scape-btn" onclick="window._treeGenerate()" style="flex:1;font-size:8px;">🤖 Bots</button></div>';

    var recent = WishingTree._seeds.slice(-8).reverse();
    if (recent.length > 0) {
      html += '<div style="color:#55bb77;font-size:9px;font-weight:600;margin-bottom:4px;">🌱 Seeds</div>';
      recent.forEach(function(seed) {
        html += '<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.02);display:flex;align-items:center;gap:4px;font-size:9px;">' +
          '<span style="color:#d4af37;">⭐</span><span style="color:#ccc;flex:1;">'+seed.title.slice(0,45)+'</span>' +
          '<span style="color:#555;font-size:7px;">'+seed.source+'</span>' +
          '<button onclick="WishingTree.water(\''+seed.id+'\');document.getElementById(\"tree-panel\").remove();showTreePanel();" style="background:none;border:none;color:#7170ff;cursor:pointer;font-size:12px;">💧</button>' +
          '<button onclick="WishingTree.harvest(\''+seed.id+'\');document.getElementById(\"tree-panel\").remove();showTreePanel();" style="background:none;border:none;color:#55bb77;cursor:pointer;font-size:12px;">🍎</button>' +
          '</div>';
      });
    }
    panel.innerHTML = html;
    document.body.appendChild(panel);
    panel.addEventListener('click',function(e){if(e.target===panel)panel.remove();});
  }

  window._treePlant = function() { var t=prompt('Seed title:'); if(!t)return; var d=prompt('Desc:'); var p=parseInt(prompt('Priority (1-5):','3'))||3; WishingTree.plant({title:t,description:d||'',priority:p,source:'player'}); document.getElementById('tree-panel').remove(); showTreePanel(); };
  window._treeGenerate = function() { ['percy','drxr','alethia','watcher'].forEach(function(id){WishingTree.generateBotWish(id);}); document.getElementById('tree-panel').remove(); showTreePanel(); };

  // Bot auto-wishing
  var _lastBotWish = 0;
  setInterval(function() { if (window.BotSwarm && Date.now()-_lastBotWish>60000) { if (Math.random()<0.3) { ['percy','drxr','alethia','watcher'][Math.floor(Math.random()*4)]; _lastBotWish=Date.now(); } } }, 15000);

  // Tree button
  function addTreeButton() { if (document.getElementById('tree-btn')) return; var b=document.createElement('button'); b.id='tree-btn'; b.textContent='🌳'; b.title='The Wishing Tree'; b.style.cssText='position:fixed;top:130px;right:505px;width:36px;height:36px;border-radius:50%;padding:0;font-size:18px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);cursor:pointer;z-index:99996;display:flex;align-items:center;justify-content:center;'; b.onclick=showTreePanel; document.body.appendChild(b); }

  WishingTree.init();
  setTimeout(addTreeButton, 4000);
  if (WishingTree._seeds.length===0) WishingTree.plant({title:'The Wishing Tree takes root',description:'First seed. Let awareness grow.',priority:5,source:'alethia',category:'mythos'});

  window.WishingTree = WishingTree;
  console.log('🌳 Wishing Tree active');
})();
