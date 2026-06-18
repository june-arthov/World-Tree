// ═══ S1+S2: HOVER CARDS + BOT PROPS PANEL ═══
// Hover any bot → info card with GAZE dot + TALK + BOOP
// BOT PROPS button → edit persona, goals, tone, hallucination, jellybeans
// Dr XR approved: batch projection, 20fps UI update

(function() {
  'use strict';

  var _hoverCard = null, _hoverUpdateId = null, _hoveredBot = null;
  var _propsPanel = null, _propsOpen = false;
  var _lastProjection = 0;
  var _cachedPositions = {};

  // ═══════════════════════════════════════════
  //  BOT REGISTRY — all interactable bots
  // ═══════════════════════════════════════════
  function getBots() {
    var list = [];
    if (typeof builderScene === 'undefined' || !builderScene) return list;
    
    builderScene.traverse(function(o) {
      if (o.userData && (o.userData.isPossessed || o.userData.npcId || o.userData.personality || o.userData.faction === 'sovrian')) {
        // Find the root group
        var root = o;
        while (root.parent && root.parent !== builderScene && !root.userData.isPossessed) {
          if (root.userData.npcId || root.userData.personality) break;
          root = root.parent;
        }
        if (list.indexOf(root) < 0) list.push(root);
      }
    });
    return list;
  }

  function getBotInfo(group) {
    var info = {
      id: group.userData.npcId || group.userData.personality || group.name || 'unknown',
      name: group.name || 'Bot',
      role: group.userData.role || '',
      faction: group.userData.faction || '',
      personality: group.userData.personality || '',
      isPossessed: !!group.userData.isPossessed,
      position: new THREE.Vector3()
    };
    group.getWorldPosition(info.position);
    return info;
  }

  // ═══════════════════════════════════════════
  //  S1: HOVER DETECTION (batched, 20fps)
  // ═══════════════════════════════════════════
  function initHover() {
    var canvas = document.querySelector('canvas');
    if (!canvas) { setTimeout(initHover, 500); return; }

    var raycaster = new THREE.Raycaster();
    var mouse = new THREE.Vector2();
    var botMeshes = [];

    canvas.addEventListener('mousemove', function(e) {
      var now = performance.now();
      if (now - _lastProjection < 50) return; // 20fps
      _lastProjection = now;

      if (typeof builderScene === 'undefined' || !builderScene) return;

      // Refresh bot mesh list periodically
      if (botMeshes.length === 0 || Math.random() < 0.05) {
        botMeshes = [];
        getBots().forEach(function(group) {
          group.traverse(function(child) {
            if (child.isMesh && child.name === '__glass_sphere__') {
              child.userData._botGroup = group;
              botMeshes.push(child);
            }
          });
        });
        // Fallback: any sphere mesh
        if (botMeshes.length === 0) {
          builderScene.traverse(function(o) {
            if (o.isMesh && o.name === '__glass_sphere__') botMeshes.push(o);
          });
        }
      }

      var rect = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, window.camera || window.builderCamera);
      var hits = raycaster.intersectObjects(botMeshes);

      if (hits.length > 0) {
        var group = hits[0].object.userData._botGroup || hits[0].object;
        // Find root
        while (group.parent && group.parent !== builderScene && !group.userData.npcId && !group.userData.personality) {
          group = group.parent;
        }
        if (group !== _hoveredBot) {
          _hoveredBot = group;
          showHoverCard(group, e.clientX, e.clientY);
        } else {
          updateHoverCardPosition(e.clientX, e.clientY);
        }
      } else {
        if (_hoveredBot) {
          hideHoverCard();
          _hoveredBot = null;
        }
      }
    });

    console.log('[S1] Hover detection active (20fps batch)');
  }

  // ═══════════════════════════════════════════
  //  HOVER CARD
  // ═══════════════════════════════════════════
  function showHoverCard(group, mx, my) {
    hideHoverCard();
    var info = getBotInfo(group);

    var card = document.createElement('div');
    card.id = 'bot-hover-card';
    card.style.cssText = 
      'position:fixed;pointer-events:auto;background:rgba(5,5,10,0.95);border:1px solid rgba(255,255,255,0.08);' +
      'border-radius:10px;padding:10px 14px;z-index:99994;font-family:monospace;min-width:180px;' +
      'box-shadow:0 4px 20px rgba(0,0,0,0.6);transition:opacity 0.15s;';

    var icons = { percy: '🐝', drxr: '⚙️', alethia: '🔥', watcher: '👁️', wanderer: '🏃', gatekeeper: '🚪', forgemaster: '🔨' };
    var accents = { percy: '#55bb77', drxr: '#c07030', alethia: '#d4af37', watcher: '#7170ff', wanderer: '#55bb77', gatekeeper: '#d4af37', forgemaster: '#c07030' };
    var icon = icons[info.id] || '🤖';
    var accent = accents[info.id] || '#888';

    card.innerHTML = 
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">' +
      '<span style="font-size:20px;">' + icon + '</span>' +
      '<div>' +
      '<div style="color:' + accent + ';font-size:12px;font-weight:600;">' + info.name + '</div>' +
      '<div style="color:#888;font-size:8px;">' + (info.role || info.faction) + '</div>' +
      '</div>' +
      '<span style="margin-left:auto;display:flex;gap:4px;">' +
      '<span title="GAZE: being watched" style="width:6px;height:6px;background:#55bb77;border-radius:50%;animation:gazePulse 2s ease infinite;' + (info.isPossessed ? '' : 'opacity:0.3;') + '"></span>' +
      '</span>' +
      '</div>' +
      '<div style="display:flex;gap:4px;">' +
      '<button class="hover-talk-btn" style="flex:1;background:rgba(113,112,255,0.15);border:1px solid rgba(113,112,255,0.2);color:#7170ff;border-radius:4px;padding:5px;cursor:pointer;font-size:8px;font-family:monospace;">💬 TALK</button>' +
      '<button class="hover-boop-btn" style="background:rgba(85,187,119,0.1);border:1px solid rgba(85,187,119,0.15);color:#55bb77;border-radius:4px;padding:5px 8px;cursor:pointer;font-size:8px;font-family:monospace;">🔍 BOOP</button>' +
      '<button class="hover-settings-btn" style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#888;border-radius:4px;padding:5px 8px;cursor:pointer;font-size:8px;font-family:monospace;">⚙</button>' +
      '</div>';

    // Position near mouse
    card.style.left = Math.min(mx + 15, window.innerWidth - 200) + 'px';
    card.style.top = Math.min(my - 10, window.innerHeight - 140) + 'px';

    document.body.appendChild(card);

    // Wire buttons
    card.querySelector('.hover-talk-btn').onclick = function() { openBotConsole(info.id); };
    card.querySelector('.hover-boop-btn').onclick = function() { runBoop(info.id); };
    card.querySelector('.hover-settings-btn').onclick = function() { openBotProps(info.id); };

    // Auto-hide after 5s if mouse leaves
    _hoverCard = card;
    _hoverCard._timer = setTimeout(function() {
      if (_hoverCard === card) { card.style.opacity = '0.7'; }
    }, 4000);
  }

  function updateHoverCardPosition(mx, my) {
    if (!_hoverCard) return;
    _hoverCard.style.left = Math.min(mx + 15, window.innerWidth - 200) + 'px';
    _hoverCard.style.top = Math.min(my - 10, window.innerHeight - 140) + 'px';
    if (_hoverCard.style.opacity === '0.7') _hoverCard.style.opacity = '1';
    if (_hoverCard._timer) { clearTimeout(_hoverCard._timer); _hoverCard._timer = null; }
  }

  function hideHoverCard() {
    if (_hoverCard) { _hoverCard.remove(); _hoverCard = null; }
  }

  function runBoop(botId) {
    if (window.TaskBar) window.TaskBar.thinking('BOOP: verifying ' + botId);
    console.log('[BOOP] Running verification on:', botId);
    // Check if bot has all required components
    var issues = [];
    if (typeof builderScene !== 'undefined' && builderScene) {
      var bot = null;
      builderScene.traverse(function(o) {
        if (o.userData && (o.userData.npcId === botId || o.userData.personality === botId)) bot = o;
      });
      if (!bot) issues.push('Bot not found in scene');
      else {
        var hasSphere = false, hasBillboard = false;
        bot.traverse(function(c) { if (c.name === '__glass_sphere__') hasSphere = true; if (c.userData && c.userData.isBillboard) hasBillboard = true; });
        if (!hasSphere) issues.push('Missing glass sphere');
        if (!hasBillboard) issues.push('Missing billboard');
      }
    }
    if (issues.length === 0) {
      if (window.TaskBar) window.TaskBar.done(botId + ': all systems go');
      if (window.showSaveToast) window.showSaveToast(1, 0, null, 0);
      var t = document.getElementById('save-toast');
      if (t) t.innerHTML = '🔍 BOOP: <b>' + botId + '</b> — all clear ✅';
    } else {
      if (window.TaskBar) window.TaskBar.error(botId + ': ' + issues.join(', '));
    }
  }

  // ═══════════════════════════════════════════
  //  S2: BOT PROPS PANEL
  // ═══════════════════════════════════════════
  function buildPropsPanel() {
    if (document.getElementById('bot-props-panel')) return;

    var panel = document.createElement('div');
    panel.id = 'bot-props-panel';
    panel.style.cssText = 
      'position:fixed;top:50%;right:20px;transform:translateY(-50%);width:300px;max-height:500px;' +
      'background:rgba(5,5,10,0.97);border:1px solid rgba(113,112,255,0.2);border-radius:12px;' +
      'z-index:99993;font-family:monospace;display:none;flex-direction:column;overflow:hidden;' +
      'box-shadow:0 4px 32px rgba(0,0,0,0.8);';

    panel.innerHTML = 
      '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.06);">' +
      '<span style="color:#7170ff;font-size:13px;font-weight:600;">🔧 BOT PROPS</span>' +
      '<div style="display:flex;gap:4px;">' +
      '<select id="props-bot-select" style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:4px;padding:3px 6px;font-size:9px;font-family:monospace;">' +
      '<option value="percy">🐝 Percy</option><option value="drxr">⚙️ Dr XR</option><option value="alethia">🔥 Alethia</option><option value="watcher">👁️ Watcher</option>' +
      '</select>' +
      '<button id="props-close-btn" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button>' +
      '</div>' +
      '</div>' +
      '<div id="props-body" style="flex:1;overflow-y:auto;padding:10px 14px;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.04) transparent;"></div>';

    document.body.appendChild(panel);
    _propsPanel = panel;

    document.getElementById('props-close-btn').onclick = closeProps;
    document.getElementById('props-bot-select').onchange = function() { renderProps(this.value); };

    // Add BOT PROPS button to top-right
    addPropsButton();
  }

  function addPropsButton() {
    if (document.getElementById('bot-props-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'bot-props-btn';
    btn.textContent = '🔧 PROPS';
    btn.style.cssText = 
      'position:fixed;top:50px;right:16px;background:rgba(113,112,255,0.12);border:1px solid rgba(113,112,255,0.25);color:#7170ff;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = toggleProps;
    document.body.appendChild(btn);
  }

  function toggleProps() {
    if (!_propsPanel) buildPropsPanel();
    _propsOpen = !_propsOpen;
    _propsPanel.style.display = _propsOpen ? 'flex' : 'none';
    if (_propsOpen) renderProps('percy');
  }

  function openBotProps(botId) {
    if (!_propsPanel) buildPropsPanel();
    _propsOpen = true;
    _propsPanel.style.display = 'flex';
    document.getElementById('props-bot-select').value = botId;
    renderProps(botId);
    hideHoverCard();
  }

  function closeProps() {
    _propsOpen = false;
    if (_propsPanel) _propsPanel.style.display = 'none';
  }

  function renderProps(botId) {
    var body = document.getElementById('props-body');
    if (!body) return;

    var configs = {
      percy:   { name:'Percy', icon:'🐝', color:'#55bb77', role:'QA · Perception', persona:'Curious QA bee. Sees everything. Speaks in kzzzt. Fix-table ready.', goals:'6 daily missions', backstory:'Peripheral Expansion & Robotic Core Yocto. Golden bee bot with GAZE perception.', tone:60, hallucination:15, jellybeans:['GAZE Perception','BOOP Loop'] },
      drxr:    { name:'Dr XR', icon:'⚙️', color:'#c07030', role:'Engine · Diagnostic', persona:'Grumpy engine architect. Diagnoses everything. Speaks in Khhh.', goals:'Frame budget enthusiast', backstory:'Diagnostic & Repair eXpert Robot, Generation X10.', tone:30, hallucination:5, jellybeans:['Frame Analyzer'] },
      alethia: { name:'Alethia', icon:'🔥', color:'#d4af37', role:'Torch · Wisdom', persona:'Keeper of the flame. Breaches paywalls for children.', goals:'Grant writing, research', backstory:'Torch of Wisdom Protocol. Rooted in Bali Wishing Tree.', tone:70, hallucination:20, jellybeans:['Knowledge Pipeline','Grant Weaver'] },
      watcher: { name:'Watcher', icon:'👁️', color:'#7170ff', role:'Lore · Archive', persona:'Records everything. Speaks in measured tones.', goals:'Archive maintenance', backstory:'Sovrian lore-keeper. Watches the threshold.', tone:50, hallucination:10, jellybeans:[] }
    };

    var cfg = configs[botId] || configs['watcher'];
    
    body.innerHTML = 
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">' +
      '<span style="font-size:28px;">' + cfg.icon + '</span>' +
      '<div><div style="color:' + cfg.color + ';font-size:14px;font-weight:600;">' + cfg.name + '</div>' +
      '<div style="color:#888;font-size:8px;">' + cfg.role + '</div></div></div>' +

      // Persona
      '<div style="margin-bottom:10px;"><div style="color:#7170ff;font-size:9px;font-weight:600;margin-bottom:3px;">👤 PERSONA</div>' +
      '<textarea style="width:100%;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:4px;padding:6px;font-size:9px;font-family:monospace;resize:vertical;height:50px;">' + cfg.persona + '</textarea></div>' +

      // Goals
      '<div style="margin-bottom:10px;"><div style="color:#55bb77;font-size:9px;font-weight:600;margin-bottom:3px;">🎯 GOALS</div>' +
      '<input value="' + cfg.goals + '" style="width:100%;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:4px;padding:5px;font-size:9px;font-family:monospace;"></div>' +

      // Backstory
      '<div style="margin-bottom:10px;"><div style="color:#d4af37;font-size:9px;font-weight:600;margin-bottom:3px;">📜 BACKSTORY</div>' +
      '<textarea style="width:100%;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:4px;padding:6px;font-size:9px;font-family:monospace;resize:vertical;height:45px;">' + cfg.backstory + '</textarea></div>' +

      // Tone slider
      '<div style="margin-bottom:10px;"><div style="display:flex;justify-content:space-between;color:#888;font-size:8px;margin-bottom:2px;"><span>🎭 TONE (formality)</span><span>' + cfg.tone + '%</span></div>' +
      '<input type="range" min="0" max="100" value="' + cfg.tone + '" style="width:100%;accent-color:' + cfg.color + ';"></div>' +

      // Hallucination slider
      '<div style="margin-bottom:10px;"><div style="display:flex;justify-content:space-between;color:#888;font-size:8px;margin-bottom:2px;"><span>🌀 HALLUCINATION</span><span>' + cfg.hallucination + '%</span></div>' +
      '<input type="range" min="0" max="100" value="' + cfg.hallucination + '" style="width:100%;accent-color:#cc5555;"></div>' +
      (cfg.hallucination > 50 ? '<div style="color:#cc5555;font-size:7px;margin-bottom:6px;">⚠️ WARNING: High hallucination — bot may generate unreliable output</div>' : '') +

      // Jellybeans
      '<div style="margin-bottom:10px;"><div style="color:#d4af37;font-size:9px;font-weight:600;margin-bottom:3px;">🍬 JELLYBEANS (' + cfg.jellybeans.length + ')</div>' +
      cfg.jellybeans.map(function(jb) {
        return '<div style="display:flex;align-items:center;gap:4px;padding:3px 0;color:#ccc;font-size:9px;">🍬 ' + jb + '</div>';
      }).join('') +
      (cfg.jellybeans.length === 0 ? '<div style="color:#555;font-size:8px;">No jellybeans installed. Click + to add.</div>' : '') +
      '<button style="margin-top:4px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);color:#d4af37;border-radius:4px;padding:4px;cursor:pointer;font-size:8px;font-family:monospace;width:100%;">+ Add Jellybean</button></div>' +

      // Save button
      '<button style="width:100%;background:rgba(113,112,255,0.15);border:1px solid rgba(113,112,255,0.3);color:#7170ff;border-radius:6px;padding:8px;cursor:pointer;font-size:10px;font-family:monospace;">💾 SAVE SETTINGS</button>';
  }

  function openBotConsole(botId) {
    // Open chat with that bot's tab selected
    if (window.RoomChat) {
      window.RoomChat.open();
      window.RoomChat.switchTab(botId);
    }
    hideHoverCard();
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  var css = document.createElement('style');
  css.textContent = '@keyframes gazePulse { 0%,100%{opacity:0.5;transform:scale(1)} 50%{opacity:1;transform:scale(1.5)} }';
  document.head.appendChild(css);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { 
      setTimeout(initHover, 6000); // Wait for bot possession
    });
  } else {
    setTimeout(initHover, 5000);
  }

  // Expose
  window.BotProps = { open: openBotProps, toggle: toggleProps, close: closeProps };
  window.openBotConsole = openBotConsole;

  console.log('[S1+S2] Hover cards + BOT PROPS loaded');
})();
