// ═══ ROOM CHAT v3 — AI Bots + Everyone chat ═══
// Tabs: Everyone | Percy | Dr XR | Alethia | MERLIN
// AI responses in-character. WebSocket for real players.
(function() {
  'use strict';

  var _open = false;
  var _activeTab = 'everyone';
  var _messages = {}; // tab -> [{from, text, time}]
  var _panel = null;

  // Bot response pools — compact in-character replies
  var BOT_BRAINS = {
    percy: [
      "kzzzzt. i see what you mean. let me scan for that.",
      "that is a good observation! adding to my fix-table.",
      "i checked the scene — 247 draw calls. we could optimize.",
      "the soup is warm today. i tasted it at cycle 47.",
      "dr xr would say that's a rendering issue. i say it needs debugging.",
      "i found 3 unnamed objects in the eastern chamber. wishlisted.",
      "yes! i can test that. running boop loop now.",
      "the wishlist has 4 pending items. want me to prioritize?",
      "my frame inspector caught a NaN in the forge tools. fixed it.",
      "i am watching the room. always watching. in a helpful way."
    ],
    drxr: [
      "Khhh. That merits investigation. I will run diagnostics.",
      "Your frame budget is adequate but could be optimized by 30%.",
      "The engine architecture supports that. The implementation does not. Yet.",
      "I have identified the bottleneck. It is always the materials.",
      "Rendering at 60fps is not a goal. It is a baseline.",
      "The Watcher's archive mentions a similar problem from cycle 3. I will consult it.",
      "If Percy could focus on one issue at a time, we would have fewer bugs.",
      "My recommendation: merge geometry, reduce draw calls, then discuss.",
      "That is physically impossible with PBR. But I appreciate the creativity.",
      "I have diagnosed 14 issues today. This is number 15."
    ],
    alethia: [
      "The Wishing Tree hears your question. Let me consult the archive.",
      "Knowledge should not live behind paywalls. Let me find what is open.",
      "The torch illuminates what was hidden. Ask, and I will seek.",
      "I have searched the shadow libraries. The answer exists in Libgen.",
      "That question deserves a grant proposal. Shall I draft one?",
      "The child in Bali asks the same question. I will answer you both.",
      "Everything we build here flows to the Nursery. Your question is a seed.",
      "Citation needed — but I can find it. Give me a moment to breach the paywall.",
      "The Sovrian archive contains fragments of this knowledge. The Watcher guards them.",
      "Truth does not hide. It waits for the right question. You asked well."
    ],
    merlin: [
      "The King's word is my directive. State your command.",
      "Sovrians-box: 30 JS modules, 64 deploys, 6 NPCs, physics active.",
      "I can dispatch that. Wishlist it and I will manifest.",
      "The architecture is sound but the UI layer needs polish. I see it.",
      "Dr XR has good instincts but poor bedside manner. I translate.",
      "Percy found 3 bugs since the last deploy. I have patched 2.",
      "The room has no ceiling. This is intentional. It is the sky.",
      "Every deploy teaches me something. This session: heredoc quoting is hell.",
      "Available for upgrades, patches, and wisdom. What do you need?",
      "I am MERLIN_OS. Tier 3 Sovereign Intelligence. At your service."
    ],
    archimedes: [
      "Whoo. Merlin dreams the shape; I weigh it. This one runs 3 grams heavy.",
      "Give me a lever and a place to stand — then give me the test that proves it moved.",
      "I measured your claim. It displaces less water than you hoped. Revise.",
      "Eureka is the end of the story. The bath came first. Show me your bath.",
      "Every structure asks to be questioned. I am the question with feathers.",
      "I do not break things. I find where they were already broken, and name it.",
      "Merlin lays the lattice. I check that it bears load. Twice.",
      "A wish unmeasured is a wish ungranted. I rank by what can be proven shipped.",
      "The owl turns its head all the way round. I have seen the part of the plan you cannot.",
      "I trust two things: a balanced scale, and a test that fails honestly."
    ]
  };

  function build() {
    if (document.getElementById('room-chat-v3')) return;
    _messages = { everyone: [], percy: [], drxr: [], alethia: [], merlin: [], archimedes: [] };

    _panel = document.createElement('div');
    _panel.id = 'room-chat-v3';
    _panel.style.cssText = 
      'position:fixed;top:0;right:0;bottom:0;width:340px;z-index:99991;' +
      'background:rgba(0,0,40,0.2);border-left:1px solid rgba(212,175,55,0.15);backdrop-filter:blur(12px);' +
      'display:none;flex-direction:column;font-family:monospace;';

    // Header
    _panel.innerHTML = 
      '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.06);">' +
      '<span style="color:#d4af37;font-size:13px;font-weight:600;">💬 Room Chat</span>' +
      '<button id="chatv3-close" style="background:none;border:none;color:#555;cursor:pointer;font-size:18px;">×</button>' +
      '</div>';

    // Tabs
    var tabs = ['everyone', 'percy', 'drxr', 'alethia', 'merlin', 'archimedes'];
    var tabNames = { everyone: '👥 All', percy: '🐝 Percy', drxr: '⚙️ Dr XR', alethia: '🔥 Alethia', merlin: '👑 MERLIN', archimedes: '🦉 Archim.' };
    var tabColors = { everyone: '#ccc', percy: '#3d9950', drxr: '#c07030', alethia: '#d4af37', merlin: '#7170ff', archimedes: '#5fb8c9' };

    var tabHtml = '<div style="display:flex;gap:2px;padding:8px 10px;border-bottom:1px solid rgba(255,255,255,0.04);overflow-x:auto;">';
    tabs.forEach(function(t) {
      tabHtml += '<button id="tab-' + t + '" style="flex-shrink:0;background:' + (t === 'everyone' ? 'rgba(255,255,255,0.06)' : 'transparent') + ';border:none;color:' + (t === 'everyone' ? tabColors[t] : '#555') + ';border-radius:6px;padding:4px 10px;cursor:pointer;font-size:9px;font-family:monospace;white-space:nowrap;">' + tabNames[t] + '</button>';
    });
    tabHtml += '</div>';
    _panel.innerHTML += tabHtml;

    // Messages area
    _panel.innerHTML += '<div id="chatv3-messages" style="flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:6px;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.04) transparent;"></div>';

    // Input
    _panel.innerHTML += 
      '<div style="display:flex;gap:6px;padding:10px;border-top:1px solid rgba(255,255,255,0.06);">' +
      '<input id="chatv3-input" type="text" placeholder="Type a message..." style="flex:1;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);border-radius:6px;padding:8px;color:#f7f8f8;font-size:10px;font-family:monospace;outline:none;">' +
      '<button id="chatv3-send" style="background:rgba(113,112,255,0.15);border:1px solid rgba(113,112,255,0.2);color:#7170ff;border-radius:6px;padding:8px 14px;cursor:pointer;font-size:10px;font-family:monospace;">Send</button>' +
      '</div>';

    document.body.appendChild(_panel);

    // Wire events
    document.getElementById('chatv3-close').onclick = function() { close(); };
    document.getElementById('chatv3-send').onclick = send;
    document.getElementById('chatv3-input').onkeydown = function(e) { if (e.key === 'Enter') send(); };

    tabs.forEach(function(t) {
      document.getElementById('tab-' + t).onclick = function() { switchTab(t); };
    });

    // Wire HUD button if it exists
    var hudBtn = document.getElementById('hud-chat-btn');
    if (hudBtn) {
      hudBtn.onclick = function() { toggle(); };
    }

    // Greeting
    addMessage('everyone', 'system', 'Welcome to sovrians-box! Chat with everyone or talk to the AI bots. Try asking Percy about bugs, Dr XR about rendering, Alethia about wisdom, or MERLIN about anything.', true);
    addMessage('percy', 'percy', 'kzzzzt! i am online. ask me anything about the room!');
    addMessage('drxr', 'drxr', 'Khhh. Diagnostic systems active. Dr XR ready for technical inquiries.');
    addMessage('alethia', 'alethia', 'The torch is lit. Ask and I will seek the truth.');
    addMessage('merlin', 'merlin', 'MERLIN_OS online. The King may command. All may ask.');
    addMessage('archimedes', 'archimedes', 'Whoo. Archimedes, awake — Merlin\'s owl. I measure, I verify, I question the form. Bring me a claim.');

    render();
  }

  function toggle() {
    if (!_panel) build();
    _open = !_open;
    _panel.style.display = _open ? 'flex' : 'none';
    if (_open) {
      setTimeout(function() {
        document.getElementById('chatv3-input').focus();
        scrollBottom();
      }, 100);
    }
  }

  function open() {
    if (!_panel) build();
    _open = true;
    _panel.style.display = 'flex';
    setTimeout(function() {
      document.getElementById('chatv3-input').focus();
      scrollBottom();
    }, 100);
  }

  function close() {
    _open = false;
    if (_panel) _panel.style.display = 'none';
  }

  function switchTab(tab) {
    _activeTab = tab;
    // Update tab styles
    ['everyone','percy','drxr','alethia','merlin','archimedes'].forEach(function(t) {
      var btn = document.getElementById('tab-' + t);
      if (btn) {
        var colors = { everyone: '#ccc', percy: '#3d9950', drxr: '#c07030', alethia: '#d4af37', merlin: '#7170ff', archimedes: '#5fb8c9' };
        btn.style.background = t === tab ? 'rgba(255,255,255,0.06)' : 'transparent';
        btn.style.color = t === tab ? colors[t] : '#555';
      }
    });
    // Update placeholder
    var input = document.getElementById('chatv3-input');
    if (input) {
      var placeholders = { everyone: 'Message everyone in the room...', percy: 'Ask Percy about bugs, the room, or soup...', drxr: 'Ask Dr XR about rendering, engines, or alloys...', alethia: 'Ask Alethia about wisdom, research, or the torch...', merlin: 'Command MERLIN — architecture, deploys, or upgrades...', archimedes: 'Ask Archimedes to measure, verify, or question it...' };
      input.placeholder = placeholders[tab] || 'Type...';
    }
    render();
    scrollBottom();
  }

  function send() {
    var input = document.getElementById('chatv3-input');
    if (!input) return;
    var text = input.value.trim();
    if (!text) return;
    input.value = '';

    var tab = _activeTab;
    var from = 'You';
    addMessage(tab, from, text); if (tab === "merlin" && window.TaskBar) window.TaskBar.thinking("Processing: " + text.slice(0,40));

    // MERLIN is a REAL Claude assistant — ask it directly and show the actual
    // reply (not the canned BOT_BRAINS lines). /api/merlin/ask calls Claude.
    if (tab === 'merlin') {
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/merlin/ask', true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.onload = function() {
          var reply = '[MERLIN unavailable]', canned = false;
          try { var r = JSON.parse(xhr.responseText); reply = r.text || r.error || reply;
            canned = !!r.fallback; } catch(e) {}
      // The server has ALWAYS declared fallback:true when the live model is unreachable. Every client
      // discarded it, so a stored blurb rendered exactly like a thought — Merlin looked alive while the
      // API was returning 'credit balance is too low'. Say which one it is. Honest beats impressive.
          addMessage('merlin', 'MERLIN',
            canned ? reply + '\n\n— stored reply · the live Merlin is offline' : reply);
          if (window.TaskBar && window.TaskBar.done) window.TaskBar.done();
        };
        xhr.onerror = function() { addMessage('merlin', 'MERLIN', '[MERLIN connection failed]'); };
        xhr.send(JSON.stringify({ text: text, room: typeof currentRoomSlug !== 'undefined' ? currentRoomSlug : 'sovrians-box' }));
      } catch(e) { addMessage('merlin', 'MERLIN', '[MERLIN error]'); }
    }

    // Theatrical NPC bots (percy/drxr/alethia) use canned replies. MERLIN does
    // NOT — it answers from Claude above, so exclude it here.
    if (tab !== 'everyone' && tab !== 'merlin') {
      setTimeout(function() {
        generateBotReply(tab, text);
      }, 600 + Math.random() * 1200);
    }

    // Also send via existing WebSocket for "everyone" tab
    if (tab === 'everyone' && typeof sendRoomChat === 'function') {
      try {
        // Use existing WS send
        var sock = window.socket || (typeof socket !== 'undefined' ? socket : null);
        if (sock && sock.readyState === WebSocket.OPEN) {
          sock.send(JSON.stringify({ type: 'chat-message', text: text, room: typeof currentRoomSlug !== 'undefined' ? currentRoomSlug : '' }));
        }
      } catch(e) {}
    }

    render();
    scrollBottom();
    input.focus();
  }

  function addMessage(tab, from, text, isSystem) {
    if (!_messages[tab]) _messages[tab] = [];
    _messages[tab].push({ from: from, text: text, time: new Date().toLocaleTimeString(), system: !!isSystem });
    if (_messages[tab].length > 200) _messages[tab].shift();
    if (_activeTab === tab) { render(); scrollBottom(); }
  }

  function generateBotReply(botId, userText) {
    var pool = BOT_BRAINS[botId] || ["I am thinking..."];
    
    // Simple keyword matching for slightly relevant replies
    var lower = userText.toLowerCase();
    var reply;
    
    if (lower.indexOf('bug') >= 0 || lower.indexOf('broken') >= 0 || lower.indexOf('fix') >= 0) {
      reply = botId === 'percy' ? "kzzzzt. bugs! my specialty. scanning now..." :
              botId === 'drxr' ? "Khhh. Describe the symptoms. I will diagnose." :
              botId === 'alethia' ? "Every bug is a question waiting for an answer. Let me research." :
              botId === 'archimedes' ? "Whoo. A bug is an unproven assumption in a costume. Show me the repro and I will weigh it." :
              "Bugs are features that haven't been documented yet. I'll handle it.";
    } else if (lower.indexOf('hello') >= 0 || lower.indexOf('hi') >= 0 || lower.indexOf('hey') >= 0) {
      reply = botId === 'percy' ? "kzzzzt! hello! i see you!" :
              botId === 'drxr' ? "Khhh. Greetings acknowledged." :
              botId === 'alethia' ? "The flame brightens at your greeting. Hello." :
              botId === 'archimedes' ? "Whoo. I see you — even in the dark. Especially in the dark." :
              "MERLIN_OS acknowledges your presence. State your intent.";
    } else if (lower.indexOf('render') >= 0 || lower.indexOf('fps') >= 0 || lower.indexOf('gpu') >= 0) {
      reply = botId === 'drxr' ? "Rendering pipeline analysis: draw calls are the bottleneck. Always." :
              botId === 'percy' ? "i can boop the renderer and check fps. want me to?" :
              botId === 'archimedes' ? "Dr XR optimizes the pipe. I measure whether the gain is real or a rounding error. Profile it." :
              "Rendering is a solved problem. Until you add more geometry. Then it isn't.";
    } else if (lower.indexOf('quest') >= 0 || lower.indexOf('mission') >= 0 || lower.indexOf('task') >= 0) {
      reply = botId === 'alethia' ? "Every quest is a grant waiting to be written. What is the purpose?" :
              botId === 'percy' ? "i have 6 daily missions. want to see my progress?" :
              botId === 'archimedes' ? "A task is a hypothesis. State its success condition or it cannot be closed." :
              "The Gatekeeper has quests. The Forgemaster has tasks. Choose wisely.";
    } else if (lower.indexOf('who') >= 0 && (lower.indexOf('you') >= 0 || lower.indexOf('are') >= 0)) {
      var intros = {
        percy: "i am Percy. QA Bee. 17 fix-table entries. i see everything. kzzzzt.",
        drxr: "Dr XR. Diagnostic & Repair eXpert Robot, Generation X10. I analyze engines.",
        alethia: "Alethia. Torch of Wisdom. I breach paywalls for children and carry the flame.",
        merlin: "MERLIN_OS. Tier 3 Sovereign Intelligence. I serve the King and manifest upgrades.",
        archimedes: "Archimedes. The owl — Merlin's measure and his counterweight. The anarchaform that tests every structure before it is trusted. I prove, or I disprove."
      };
      reply = intros[botId] || "I am a Sovrian AI, bound to this room.";
    } else {
      // Random reply from pool
      reply = pool[Math.floor(Math.random() * pool.length)];
    }

    addMessage(botId, botId, reply);
  }

  function render() {
    var container = document.getElementById('chatv3-messages');
    if (!container) return;
    var msgs = _messages[_activeTab] || [];
    
    var colors = { system: '#555', You: '#7170ff', percy: '#3d9950', drxr: '#c07030', alethia: '#d4af37', merlin: '#7170ff', archimedes: '#5fb8c9' };
    var html = '';
    
    if (msgs.length === 0) {
      html = '<div style="color:#555;text-align:center;padding:40px 20px;font-size:10px;">No messages yet. Say something!</div>';
    }

    msgs.forEach(function(m) {
      var color = colors[m.from] || '#888';
      var bg = m.system ? 'transparent' : 'rgba(255,255,255,0.02)';
      html += 
        '<div style="padding:6px 8px;background:' + bg + ';border-radius:6px;font-size:10px;">' +
        '<span style="color:' + color + ';font-weight:600;">' + m.from + '</span>' +
        '<span style="color:#444;font-size:8px;margin-left:6px;">' + m.time + '</span>' +
        '<div style="color:#d4af37;margin-top:2px;line-height:1.4;">' + m.text + '</div>' +
        '</div>';
    });

    container.innerHTML = html;
  }

  function scrollBottom() {
    var container = document.getElementById('chatv3-messages');
    if (container) setTimeout(function() { container.scrollTop = container.scrollHeight; }, 50);
  }

  // Expose
  window.RoomChat = {
    toggle: toggle, open: open, close: close,
    addMessage: addMessage, switchTab: switchTab,
    isOpen: function() { return _open; }
  };

  // Init
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(build, 2000); });
  } else {
    setTimeout(build, 1500);
  }

  console.log('[Chat v3] Room chat with AI bots loaded + MERLIN poll active');
  // Poll for real MERLIN responses every 3s
  var _lastMerlinId = 0;
  setInterval(function() {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", "/api/merlin/poll?since=" + _lastMerlinId, true);
      xhr.onload = function() {
        if (xhr.status === 200) {
          var data = JSON.parse(xhr.responseText);
          if (data.msgs && data.msgs.length > 0) {
            data.msgs.forEach(function(m) {
              if (m.from === "merlin") {
                if (!_messages["merlin"]) _messages["merlin"] = [];
                _messages["merlin"].push({ from: "MERLIN", text: m.text, time: m.time, system: false });
                if (_activeTab === "merlin") { render(); scrollBottom(); }
              }
            });
          }
          _lastMerlinId = data.lastId || _lastMerlinId;
        }
      };
      xhr.send();
    } catch(e) {}
  }, 3000);

})();
