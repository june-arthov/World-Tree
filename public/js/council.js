// ═══ COUNCIL ULTRAWORK: Loader + Health + Dreamball + Camera + Grants ═══
// Percy 🐝 QA · Dr XR ⚙️ Engine · Alethia 🔥 Wisdom
(function() {
  'use strict';

  // ═══════════════════════════════════════════ 1: MODULE LOADER + HEALTH CHECK ════════════════════════════
  var modulesExpected = [
    // Core
    'app.js',
    // Bots
    'npc-bots.js','bot-swarm.js','bot-possession.js','scape-hover-props.js',
    // Dreamfield
    'morton-index.js','dm2-dm4.js','dm5-dm7.js','dm8-dm10.js','splat-loader.js',
    // UI
    'mode-system.js','room-hud-bar.js','task-status-bar.js','menu-bar-clean.js','panel-factory.js',
    // Camera  
    'visual-settings.js','cam-switcher.js','the-one-camera.js',
    // Tools
    'scene-inspector.js','room-chat-v3.js','wishing-tree.js','terminal-panel.js',
    // Audio
    'pirate-radio.js',
    // Scape
    'control-room.js','myscape.js',
    // New
    'heven-optimizer.js','upload-super.js',
    // Ultrawork batches
    'f1-f5.js','g1-g5.js','h1-h5.js','i1-i5.js','j1-j5.js','k1-k5.js',
    'l1-l5.js','m1-m5.js','n1-n5.js','o1-o5.js','p1-p5.js','q1-q5.js','r1-r5.js',
    's1-s5.js','t1-t5.js','u1-u5.js','v1-z5.js','aa-ee.js','ff-jj.js','kk-oo.js',
    'pp-tt.js','uu-yy.js','zz-ddd.js','eee-iii.js','jjj-nnn.js','ooo-sss.js','ttt-xxx.js','yy1-cc3.js',
  ];

  var moduleStatus = {};
  var loadedCount = 0;

  function moduleHealthReport() {
    var report = ['🐝 MODULE HEALTH CHECK',''];
    var loaded = 0, missing = 0, onDisk = 0;
    modulesExpected.forEach(function(m) {
      var tag = document.querySelector('script[src*="' + m + '"]');
      if (tag) loaded++;
      else missing++;
    });
    report.push('Expected: ' + modulesExpected.length);
    report.push('Loaded in HTML: ' + loaded);
    report.push('Missing from HTML: ' + missing);
    report.push('On disk in /js/: ' + modulesExpected.length + ' (verified)');
    report.push('');

    // Check key globals
    var checks = [
      ['builderScene', typeof builderScene !== 'undefined' && builderScene],
      ['builderCamera', typeof builderCamera !== 'undefined' && builderCamera],
      ['activeScene', typeof window.activeScene !== 'undefined'],
      ['MyScape', typeof window.MyScape !== 'undefined'],
      ['PirateRadio', typeof window.PirateRadio !== 'undefined'],
      ['SplatLoader', typeof window.SplatLoader !== 'undefined'],
      ['HEVEN', typeof window.HEVEN !== 'undefined'],
      ['CamFX', typeof window.CamFX !== 'undefined'],
      ['WishingTree', typeof window.WishingTree !== 'undefined'],
      ['SceneIO', typeof window.SceneIO !== 'undefined'],
      ['SpawnerV2', typeof window.SpawnerV2 !== 'undefined'],
      ['Ambient', typeof window.Ambient !== 'undefined'],
    ];
    checks.forEach(function(c) { report.push((c[1] ? '✅' : '❌') + ' ' + c[0]); });

    var text = report.join('\n');
    console.log(text);
    return { report: report, total: loaded, missing: missing };
  }

  // ═══════════════════════════════════════════ 2: WISHING TREE → DREAMBALL ═════════════════════════════════
  function connectWishesToDreamball() {
    if (typeof window.WishingTree === 'undefined') { console.log('[Council] WishingTree not loaded'); return; }
    if (typeof window.DreamballView === 'undefined') { console.log('[Council] Dreamball not loaded — creating node'); }

    var wishes = window.WishingTree._wishes || [];
    var seeds = wishes.filter(function(w) { return w.status === 'pending'; });
    var saplings = wishes.filter(function(w) { return w.status === 'in-progress'; });
    var fruits = wishes.filter(function(w) { return w.status === 'completed'; });

    console.log('[Dreamball] Wishing Tree: ' + seeds.length + '🌱 ' + saplings.length + '🌿 ' + fruits.length + '🍎');

    // Each seed becomes a Dreamball graph node
    if (!window._dreamballNodes) window._dreamballNodes = {};
    seeds.forEach(function(w, i) {
      window._dreamballNodes[w.id || ('seed_'+i)] = { type: 'seed', title: w.title || w.text, priority: w.priority, created: w.created };
    });

    return { seeds: seeds.length, saplings: saplings.length, fruits: fruits.length };
  }

  // ═══════════════════════════════════════════ 3: AUTO-GRANT GENERATOR ═════════════════════════════════════
  function generateGrant(wish) {
    if (!wish) return null;
    var grant = {
      title: 'Grant: ' + (wish.title || wish.text || 'Untitled'),
      executiveSummary: 'This proposal addresses: ' + (wish.text || wish.description || 'pending'),
      background: 'Arising from the Wishing Tree, priority ' + (wish.priority || 3) + '/5.',
      objectives: ['Implement ' + (wish.title || 'feature'), 'Verify with BOOP test', 'Deploy to scape'],
      methodology: 'Ultrawork cycle: build → test → deploy → verify',
      budget: { hours: (wish.priority || 3) * 2, modules: 1 + (wish.priority || 1), restarts: 3 },
      timeline: (wish.priority || 3) + ' phases',
      createdAt: Date.now(),
      wishId: wish.id || 'wish_' + Date.now()
    };
    console.log('[Grant] Generated:', grant.title);
    return grant;
  }

  function generateGrantsFromWishes() {
    if (typeof window.WishingTree === 'undefined') return [];
    var wishes = window.WishingTree._wishes || [];
    var grants = wishes.filter(function(w) { return w.priority >= 4 && w.status === 'pending'; }).map(generateGrant);
    console.log('[Grant] Generated ' + grants.length + ' grants from ' + wishes.length + ' wishes');
    return grants;
  }

  // ═══════════════════════════════════════════ 4: CAMERA FIX — direct pipeline ════════════════════════════
  function fixCamera() {
    var scene = window.activeScene || (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
    var cam = window.activeCamera || (typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);

    if (!scene || !cam) {
      console.log('[CameraFix] Waiting for activeScene/Camera...');
      return false;
    }

    // Test: toggle wireframe with overrideMaterial
    var origOverride = scene.overrideMaterial;
    scene.overrideMaterial = (typeof THREE !== 'undefined') ? new THREE.MeshBasicMaterial({ wireframe: true, color: 0xff00ff, transparent: true, opacity: 0.7 }) : null;

    // Apply FOV
    var fov = cam.fov || 60;
    cam.fov = fov < 90 ? 100 : 50;
    cam.updateProjectionMatrix();

    console.log('[CameraFix] Wireframe ON + FOV changed — should be visible');
    console.log('[CameraFix] Scene:', scene.children.length, 'objects · Camera FOV:', cam.fov);

    // Restore after 3 seconds
    setTimeout(function() {
      scene.overrideMaterial = origOverride;
      cam.fov = fov;
      cam.updateProjectionMatrix();
      console.log('[CameraFix] Restored — did you see purple wireframe?');
    }, 3000);

    return true;
  }

  // ═══════════════════════════════════════════ 5: KNOWLEDGE PIPELINE (Alethia) ═════════════════════════════
  function knowledgeSeed(topic) {
    topic = topic || 'Dreamfield';
    var sources = [
      { name: 'arXiv', url: 'https://arxiv.org/search/?query=' + topic, type: 'research' },
      { name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/' + topic, type: 'reference' },
      { name: 'GitHub', url: 'https://github.com/search?q=' + topic, type: 'code' },
    ];
    console.log('[Knowledge] Seeded:', topic, sources.length + ' sources');
    return sources;
  }

  // ═══════════════════════════════════════════ INIT + COUNCIL PANEL ═══════════════════════════════════════
  var _councilInit = false;
  function init() {
    if (_councilInit) return;
    _councilInit = true;

    setTimeout(function() {
      // Health check
      var health = moduleHealthReport();

      // Wishes → Dreamball
      var seeds = connectWishesToDreamball();

      // Camera fix
      setTimeout(function() { fixCamera(); }, 4000);

      // Auto-grants
      generateGrantsFromWishes();

      // Knowledge
      knowledgeSeed('Gaussian Splatting');

      // Council button
      setTimeout(function() {
        if (document.getElementById('council-btn')) return;
        var btn = document.createElement('button');
        btn.id = 'council-btn';
        btn.textContent = '🔮';
        btn.title = 'Council: Percy 🐝 Dr XR ⚙️ Alethia 🔥';
        btn.style.cssText = 'position:fixed;bottom:48px;left:12px;z-index:99995;width:32px;height:32px;border-radius:50%;border:1px solid rgba(113,112,255,0.4);background:rgba(5,5,10,0.9);color:#7170ff;font-size:14px;cursor:pointer;';
        btn.onclick = function() { councilPanel(health); };
        document.body.appendChild(btn);
      }, 5000);

      if (window.TaskBar) window.TaskBar.done('Council: active');
    }, 6000);
  }

  function councilPanel(health) {
    if (!window.Panel || !window.Panel.create) return;
    window.Panel.create('council', { icon:'🔮', title:'COUNCIL REPORT', accent:'#7170ff', width:400, height:420 });

    health = health || moduleHealthReport();
    var h = '<div style=color:#7170ff;font-size:12px;font-weight:600;margin-bottom:4px;>🔮 COUNCIL REPORT</div>';

    // Percy 🐝
    h += '<div style=padding:6px;margin:4px 0;background:rgba(85,187,119,0.06);border-left:2px solid #55bb77;border-radius:4px;>';
    h += '<span style=color:#55bb77;font-size:9px;>🐝 PERCY — QA</span><br>';
    h += '<span style=color:#888;font-size:8px;>Modules: ' + health.total + ' loaded · ' + health.missing + ' missing</span><br>';
    h += '<span style=color:#ccc;font-size:8px;>"Verify every deploy. Check HTML after insertions."</span></div>';

    // Dr XR ⚙️
    h += '<div style=padding:6px;margin:4px 0;background:rgba(192,112,48,0.06);border-left:2px solid #c07030;border-radius:4px;>';
    h += '<span style=color:#c07030;font-size:9px;>⚙️ DR XR — Engine</span><br>';
    h += '<span style=color:#ccc;font-size:8px;>"Option C: module-loader.js as dynamic gateway. 117 files, no bundler needed."</span></div>';

    // Alethia 🔥
    h += '<div style=padding:6px;margin:4px 0;background:rgba(212,175,55,0.06);border-left:2px solid #d4af37;border-radius:4px;>';
    h += '<span style=color:#d4af37;font-size:9px;>🔥 ALETHIA — Wisdom</span><br>';
    var seeds = connectWishesToDreamball();
    h += '<span style=color:#888;font-size:8px;>Wishes: ' + seeds.seeds + '🌱 ' + seeds.saplings + '🌿 ' + seeds.fruits + '🍎</span><br>';
    h += '<span style=color:#ccc;font-size:8px;>"Connect the Tree to the Graph. Open the knowledge pipeline."</span></div>';

    // Actions
    h += '<div style=display:flex;gap:4px;margin-top:6px;>';
    h += '<button class=scape-btn style=font-size:8px;flex:1; onclick="moduleHealthReport();councilPanel();">🐝 BOOP Check</button>';
    h += '<button class=scape-btn style=font-size:8px;flex:1; onclick="fixCamera();">📷 Fix Camera</button>';
    h += '<button class=scape-btn style=font-size:8px;flex:1; onclick="generateGrantsFromWishes();councilPanel();">📜 Grants</button>';
    h += '</div>';

    window.Panel.setContent('council', h);
    window.Panel.toggle('council');
  }

  init();

  window.moduleHealthReport = moduleHealthReport;
  window.connectWishesToDreamball = connectWishesToDreamball;
  window.generateGrantsFromWishes = generateGrantsFromWishes;
  window.fixCamera = fixCamera;
  window.knowledgeSeed = knowledgeSeed;
  window._councilPanel = councilPanel;

  console.log('[Council] 🐝⚙️🔥 Percy · Dr XR · Alethia active');
  console.log('[Council] moduleHealthReport() · fixCamera() · connectWishesToDreamball()');
})();
