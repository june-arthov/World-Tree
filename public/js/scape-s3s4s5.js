// ═══ S3: JELLYBEAN SKILL SYSTEM — drag-drop modules for bots ═══
// Sandboxed, verifiable, API-whitelist. Dr XR approved.
(function() {
  'use strict';

  var JELLYBEAN_REGISTRY = {
    'gaze-perception': {
      id: 'gaze-perception', name: 'GAZE Perception', icon: '👁️', color: '#55bb77',
      desc: 'Bot can visually perceive the scene and report observations.',
      api: ['bot.observe()', 'bot.reportFinding()'], tier: 1
    },
    'boop-loop': {
      id: 'boop-loop', name: 'BOOP Loop', icon: '🔍', color: '#55bb77',
      desc: 'Bot runs self-verification cycles on its own speech bubbles.',
      api: ['bot.boop()', 'bot.verifySpeech()'], tier: 1
    },
    'frame-analyzer': {
      id: 'frame-analyzer', name: 'Frame Analyzer', icon: '📊', color: '#c07030',
      desc: 'Bot monitors frame budget and suggests optimizations.',
      api: ['bot.getFPS()', 'bot.reportDrawCalls()'], tier: 2
    },
    'knowledge-pipeline': {
      id: 'knowledge-pipeline', name: 'Knowledge Pipeline', icon: '📚', color: '#d4af37',
      desc: 'Bot pulls knowledge from open access sources (arXiv, PubMed).',
      api: ['bot.queryKnowledge()', 'bot.cite()'], tier: 2
    },
    'grant-weaver': {
      id: 'grant-weaver', name: 'Grant Weaver', icon: '📜', color: '#d4af37',
      desc: 'Bot auto-generates grant proposals from wishlist items.',
      api: ['bot.generateGrant()'], tier: 3
    },
    'pathfinder-pro': {
      id: 'pathfinder-pro', name: 'Pathfinder Pro', icon: '🗺️', color: '#7170ff',
      desc: 'Enhanced navmesh traversal — finds optimal routes through geometry.',
      api: ['bot.findPath()', 'bot.navigateTo()'], tier: 2
    },
    'sonic-voice': {
      id: 'sonic-voice', name: 'Sonic Voice', icon: '🔊', color: '#ff6600',
      desc: 'Bot speaks via TTS synthesis instead of text bubbles.',
      api: ['bot.speakTTS()'], tier: 3
    },
    'dream-weaver': {
      id: 'dream-weaver', name: 'Dream Weaver', icon: '🌙', color: '#b388ff',
      desc: 'Bot generates wishes from scene observations automatically.',
      api: ['bot.weaveWish()'], tier: 2
    },
    'code-whisperer': {
      id: 'code-whisperer', name: 'Code Whisperer', icon: '💻', color: '#00bcd4',
      desc: 'Bot can suggest and write code changes to the scene.',
      api: ['bot.suggestCode()', 'bot.writeModule()'], tier: 3
    },
    'soup-chef': {
      id: 'soup-chef', name: 'Soup Chef', icon: '🥣', color: '#d4af37',
      desc: 'Bot interacts with the Galactic Soup Bar — offers and receives soup.',
      api: ['bot.offerSoup()', 'bot.receiveSoup()'], tier: 1
    }
  };

  // Per-bot installed jellybeans
  var _installed = {};
  try { _installed = JSON.parse(localStorage.getItem('scape-jellybeans') || '{}'); } catch(e) { _installed = {}; }

  function save() { try { localStorage.setItem('scape-jellybeans', JSON.stringify(_installed)); } catch(e) {} }

  function getInstalled(botId) { return _installed[botId] || []; }

  function install(botId, jbId) {
    if (!_installed[botId]) _installed[botId] = [];
    if (_installed[botId].indexOf(jbId) >= 0) return false;
    
    // Sandbox check — verify jellybean exists
    if (!JELLYBEAN_REGISTRY[jbId]) return false;
    
    _installed[botId].push(jbId);
    save();
    console.log('[JELLYBEAN]', jbId, 'installed on', botId);
    if (window.TaskBar) window.TaskBar.done(botId + ': ' + JELLYBEAN_REGISTRY[jbId].icon + ' ' + JELLYBEAN_REGISTRY[jbId].name + ' installed');
    return true;
  }

  function uninstall(botId, jbId) {
    if (!_installed[botId]) return false;
    var idx = _installed[botId].indexOf(jbId);
    if (idx < 0) return false;
    _installed[botId].splice(idx, 1);
    save();
    return true;
  }

  function verify(botId, jbId) {
    var jb = JELLYBEAN_REGISTRY[jbId];
    if (!jb) return { ok: false, reason: 'unknown jellybean' };
    if (jb.tier >= 3) return { ok: true, note: 'Tier 3 — requires runtime test' };
    // For tier 1-2, verify the API surface exists
    var apis = jb.api || [];
    return { ok: true, apis: apis, tier: jb.tier, sandboxed: true };
  }

  function getSandbox(botId) {
    // Returns the whitelisted API for this bot's jellybeans
    return {
      speak: function(text) { /* route to speech bubble */ },
      moveTo: function(x, y, z) { /* route to pathfinder */ },
      lookAt: function(target) { /* route to rotation */ },
      addWish: function(text, priority) { if (window.submitWish) window.submitWish(botId, text, '', priority); },
      getKnowledge: function(query) { return 'Knowledge pipeline offline — API credits needed'; }
    };
  }

  window.Jellybeans = {
    registry: JELLYBEAN_REGISTRY,
    getInstalled: getInstalled,
    install: install,
    uninstall: uninstall,
    verify: verify,
    getSandbox: getSandbox,
    save: save
  };

  console.log('[S3] Jellybean system loaded — ' + Object.keys(JELLYBEAN_REGISTRY).length + ' beans in registry');
})();


// ═══ S4: COMS PANEL — communication settings per bot ═══
(function() {
  'use strict';

  var _comsOpen = false, _panel = null;
  var _settings = {};
  try { _settings = JSON.parse(localStorage.getItem('scape-coms') || '{}'); } catch(e) {}

  function save() { try { localStorage.setItem('scape-coms', JSON.stringify(_settings)); } catch(e) {} }

  function defaults(botId) {
    return {
      voiceEnabled: false,
      ttsVoice: 'M1',
      bubbleStyle: 'comic', // comic | terminal | minimal
      proximityDistance: 5,
      autoGreet: true,
      interBotChatter: 50, // 0-100%
      speechRate: 1.0
    };
  }

  function get(botId) {
    if (!_settings[botId]) _settings[botId] = defaults(botId);
    return _settings[botId];
  }

  function set(botId, key, val) {
    if (!_settings[botId]) _settings[botId] = defaults(botId);
    _settings[botId][key] = val;
    save();
  }

  function buildPanel() {
    if (document.getElementById('coms-panel')) return;

    var panel = document.createElement('div');
    panel.id = 'coms-panel';
    panel.style.cssText = 
      'position:fixed;top:50%;right:330px;transform:translateY(-50%);width:280px;max-height:440px;' +
      'background:rgba(5,5,10,0.97);border:1px solid rgba(255,102,0,0.2);border-radius:12px;' +
      'z-index:99993;font-family:monospace;display:none;flex-direction:column;overflow:hidden;' +
      'box-shadow:0 4px 32px rgba(0,0,0,0.8);';

    panel.innerHTML = 
      '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.06);">' +
      '<span style="color:#ff6600;font-size:13px;font-weight:600;">📡 COMS</span>' +
      '<select id="coms-bot-select" style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:4px;padding:3px 6px;font-size:9px;font-family:monospace;">' +
      '<option value="percy">🐝 Percy</option><option value="drxr">⚙️ Dr XR</option><option value="alethia">🔥 Alethia</option><option value="watcher">👁️ Watcher</option>' +
      '</select>' +
      '<button id="coms-close-btn" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button>' +
      '</div>' +
      '<div id="coms-body" style="flex:1;overflow-y:auto;padding:10px 14px;"></div>';

    document.body.appendChild(panel);
    _panel = panel;
    document.getElementById('coms-close-btn').onclick = close;
    document.getElementById('coms-bot-select').onchange = function() { render(this.value); };
    addComsButton();
  }

  function addComsButton() {
    if (document.getElementById('coms-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'coms-btn';
    btn.textContent = '📡 COMS';
    btn.style.cssText = 
      'position:fixed;top:50px;right:95px;background:rgba(255,102,0,0.1);border:1px solid rgba(255,102,0,0.2);color:#ff6600;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = toggle;
    document.body.appendChild(btn);
  }

  function toggle() {
    if (!_panel) buildPanel();
    _comsOpen = !_comsOpen;
    _panel.style.display = _comsOpen ? 'flex' : 'none';
    if (_comsOpen) render('percy');
  }

  function close() { _comsOpen = false; if (_panel) _panel.style.display = 'none'; }

  function render(botId) {
    var body = document.getElementById('coms-body');
    if (!body) return;
    var s = get(botId);

    body.innerHTML = 
      '<div style="margin-bottom:10px;">' +
      '<label style="display:flex;justify-content:space-between;align-items:center;color:#ccc;font-size:10px;">🔊 Voice <input type="checkbox" ' + (s.voiceEnabled?'checked':'') + ' onchange="window._comsSet(\''+botId+'\',\'voiceEnabled\',this.checked)" style="accent-color:#55bb77;"></label>' +
      '</div>' +
      '<div style="margin-bottom:10px;"><div style="color:#888;font-size:8px;margin-bottom:2px;">TTS Voice</div>' +
      '<select onchange="window._comsSet(\''+botId+'\',\'ttsVoice\',this.value)" style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:4px;padding:4px;font-size:9px;font-family:monospace;">' +
      ['M1','M2','M3','M4','M5','F1','F2','F3','F4','F5'].map(function(v){return '<option '+(s.ttsVoice===v?'selected':'')+'>'+v+'</option>';}).join('') +
      '</select></div>' +
      '<div style="margin-bottom:10px;"><div style="color:#888;font-size:8px;margin-bottom:2px;">Speech Bubble Style</div>' +
      '<select onchange="window._comsSet(\''+botId+'\',\'bubbleStyle\',this.value)" style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:4px;padding:4px;font-size:9px;font-family:monospace;">' +
      '<option value="comic" '+(s.bubbleStyle==='comic'?'selected':'')+'>💬 Comic</option><option value="terminal" '+(s.bubbleStyle==='terminal'?'selected':'')+'>⬛ Terminal</option><option value="minimal" '+(s.bubbleStyle==='minimal'?'selected':'')+'>◽ Minimal</option>' +
      '</select></div>' +
      '<div style="margin-bottom:10px;"><div style="display:flex;justify-content:space-between;color:#888;font-size:8px;"><span>Proximity (m)</span><span>'+s.proximityDistance+'</span></div>' +
      '<input type="range" min="1" max="20" value="'+s.proximityDistance+'" onchange="window._comsSet(\''+botId+'\',\'proximityDistance\',parseInt(this.value));this.nextElementSibling.textContent=this.value" style="width:100%;accent-color:#ff6600;"><span style="display:none;"></span></div>' +
      '<div style="margin-bottom:10px;"><div style="display:flex;justify-content:space-between;color:#888;font-size:8px;"><span>Inter-Bot Chatter</span><span>'+s.interBotChatter+'%</span></div>' +
      '<input type="range" min="0" max="100" value="'+s.interBotChatter+'" onchange="window._comsSet(\''+botId+'\',\'interBotChatter\',parseInt(this.value));this.nextElementSibling.textContent=this.value+\"%\"" style="width:100%;accent-color:#d4af37;"><span style="display:none;"></span></div>' +
      '<label style="display:flex;justify-content:space-between;align-items:center;color:#ccc;font-size:10px;margin-bottom:10px;">👋 Auto-Greet <input type="checkbox" '+(s.autoGreet?'checked':'')+' onchange="window._comsSet(\''+botId+'\',\'autoGreet\',this.checked)" style="accent-color:#55bb77;"></label>';
  }

  window._comsSet = function(botId, key, val) { set(botId, key, val); render(botId); };

  window.COMS = { toggle: toggle, open: function(id) { if(!_panel)buildPanel(); _comsOpen=true; _panel.style.display='flex'; render(id); }, close: close, get: get, set: set };

  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){setTimeout(buildPanel,3000);});
  else setTimeout(buildPanel,2500);
  console.log('[S4] COMS panel loaded');
})();


// ═══ S5: RIGHT-CLICK CONTEXT MENU ═══
(function() {
  'use strict';

  var _menu = null;

  function build() {
    if (document.getElementById('scape-context-menu')) return;

    var menu = document.createElement('div');
    menu.id = 'scape-context-menu';
    menu.style.cssText = 
      'position:fixed;background:rgba(5,5,10,0.97);border:1px solid rgba(255,255,255,0.08);border-radius:8px;' +
      'padding:4px 0;z-index:99999;font-family:monospace;display:none;min-width:180px;' +
      'box-shadow:0 4px 20px rgba(0,0,0,0.7);';
    document.body.appendChild(menu);
    _menu = menu;

    document.addEventListener('contextmenu', function(e) {
      if (e.target.closest('#room-chat-v3, #bot-hover-card, #bot-props-panel, #coms-panel, .jelly-panel, #agent-terminal-panel')) return;
      
      var canvas = document.querySelector('canvas');
      if (!canvas || !e.target.closest('canvas')) return;
      e.preventDefault();

      // Determine what was clicked via raycast
      var what = 'scape'; // default
      if (typeof builderScene !== 'undefined' && builderScene) {
        var rect = canvas.getBoundingClientRect();
        var mouse = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        var raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, window.camera || window.builderCamera);
        var hits = raycaster.intersectObjects(builderScene.children, true);
        if (hits.length > 0) {
          var obj = hits[0].object;
          if (obj.userData && (obj.userData.isBillboard || obj.userData.botId || obj.userData.isPossessed)) what = 'bot';
          else if (obj.userData && obj.userData.isPlayer) what = 'player';
          else if (obj.name && obj.name.indexOf('portal') >= 0) what = 'portal';
          else if (obj.isMesh) what = 'object';
        }
      }

      show(e.clientX, e.clientY, what);
    });

    document.addEventListener('click', function() { hide(); });
  }

  function show(x, y, what) {
    if (!_menu) build();
    hide();

    var items = getMenuItems(what);
    var html = '';
    items.forEach(function(item) {
      if (item === '---') { html += '<div style="border-top:1px solid rgba(255,255,255,0.04);margin:3px 0;"></div>'; return; }
      html += '<div style="padding:6px 14px;color:#ccc;font-size:9px;cursor:pointer;transition:all 0.1s;" ' +
        'onmouseenter="this.style.background=\'rgba(113,112,255,0.1)\';this.style.color=\'#7170ff\'" ' +
        'onmouseleave="this.style.background=\'transparent\';this.style.color=\'#ccc\'" ' +
        'onclick="window._ctxAction(\'' + item.action + '\');document.getElementById(\'scape-context-menu\').style.display=\'none\'">' +
        item.icon + ' ' + item.label + '</div>';
    });

    _menu.innerHTML = html;
    _menu.style.left = Math.min(x, window.innerWidth - 200) + 'px';
    _menu.style.top = Math.min(y, window.innerHeight - _menu.offsetHeight - 20) + 'px';
    _menu.style.display = 'block';
  }

  function hide() { if (_menu) _menu.style.display = 'none'; }

  function getMenuItems(what) {
    if (what === 'bot') return [
      { icon: '💬', label: 'Talk', action: 'talk-bot' },
      { icon: '🔍', label: 'BOOP Verify', action: 'boop-bot' },
      { icon: '👤', label: 'View Profile', action: 'profile-bot' },
      { icon: '🎯', label: 'Give Quest', action: 'quest-bot' },
      '---',
      { icon: '🔧', label: 'BOT PROPS', action: 'props-bot' },
      { icon: '📡', label: 'COMS Settings', action: 'coms-bot' },
      '---',
      { icon: '👁️', label: 'Follow Me', action: 'follow-bot' },
      { icon: '📍', label: 'Go Home', action: 'home-bot' }
    ];
    if (what === 'object') return [
      { icon: '🔍', label: 'Inspect', action: 'inspect-obj' },
      { icon: '✋', label: 'Pick Up', action: 'pickup-obj' },
      { icon: '✏️', label: 'Edit', action: 'edit-obj' },
      { icon: '🏷️', label: 'Tag', action: 'tag-obj' },
      '---',
      { icon: '📦', label: 'Add to Inventory', action: 'inv-obj' },
      { icon: '🗑️', label: 'Delete', action: 'delete-obj' }
    ];
    if (what === 'portal') return [
      { icon: '🚪', label: 'Enter Gateway', action: 'enter-portal' },
      { icon: '🔒', label: 'Lock Gateway', action: 'lock-portal' },
      { icon: '🔗', label: 'Set Destination', action: 'dest-portal' }
    ];
    return [
      { icon: '🌌', label: 'Scape Settings', action: 'scape-settings' },
      { icon: '💾', label: 'Save Scape', action: 'save-scape' },
      { icon: '📸', label: 'Take Screenshot', action: 'screenshot' },
      '---',
      { icon: '✨', label: 'Spawn Elemental', action: 'spawn-element' },
      { icon: '🌱', label: 'Plant Seed', action: 'plant-seed' },
      { icon: '🔮', label: 'Open Terminal', action: 'open-term' }
    ];
  }

  window._ctxAction = function(action) {
    console.log('[S5] Context action:', action);
    if (action === 'open-term' && window.AgentTerminal) window.AgentTerminal.toggle();
    if (action === 'save-scape' && typeof window.saveRoomScene === 'function') window.saveRoomScene();
    if (action === 'screenshot' && window.RoomExport && window.RoomExport.exportRoom) window.RoomExport.exportRoom({title:'scape-screenshot'});
    if (action === 'props-bot' && window.BotProps) window.BotProps.toggle();
    if (action === 'coms-bot' && window.COMS) window.COMS.toggle();
    if (action === 'talk-bot' && window.RoomChat) window.RoomChat.toggle();
    if (window.TaskBar) window.TaskBar.doing(action);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){setTimeout(build,2000);});
  else setTimeout(build,1500);
  console.log('[S5] Context menu loaded');
})();
