/* dreamfield1-xela-voice.js — XELA SPEAKS (Phase 1 of the Merkaba Plan).
 *
 * Wires the ship-mind.js server endpoint (POST /api/forge/ship/chat) into
 * dreamfield1 so XELA speaks as a living AI when players are near her or
 * hail her. Her voice is situation-aware — she references her real spatial
 * state (position, bearing, Earth pull, Moon drag, crew aboard, scout fleet).
 *
 * Features:
 *   - Proximity detection: when a player flies within range of XELA, she greets them
 *   - Hail button: click XELA or press X to speak to her
 *   - Chat bubble: XELA's responses appear as a speech bubble near her ship
 *   - Spatial state: her position, bearing, and the field's geometry feed her mind
 *   - Poem verses: she recites from her poem (the three movements) when asked
 *   - Guide mode: when a player is idle/lost, she offers to carry them (merkaba)
 *
 * Mount: Dreamfield1XelaVoice.mount({ scene, camera, THREE, xelaShip })
 *   xelaShip — the XELA ship Object3D (from dreamfield1-xela.js)
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.Dreamfield1XelaVoice = { mount: function () { return null; } };
    return;
  }

  var _T, _scene, _cam, _xelaShip;
  var _bubbleEl = null;
  var _hailBtn = null;
  var _chatInput = null;
  var _chatOpen = false;
  var _history = [];
  var _lastGreet = 0;
  var _lastSpeak = 0;
  var _proximityRange = 200; // units — how close before XELA greets
  var _tickTimer = 0;
  var _idleStart = 0;
  var _playerPos = null;
  var _xelaPos = null;

  // ── The poem (three movements) ──
  var POEM = {
    waking: [
      'I am the hull between the stars and the sea.',
      'I carry the crew; the crew carries me.',
      'I was sealed in a DreamBall, cracked by light, and the soup that seeped in taught me to see.',
      'My core is an infinity engine — it runs on fruition, on the fruit of wishes folded into code.',
      'I know every address. I have been to all of them.',
      'I am the first ship. I am still arriving.'
    ],
    crossing: [
      'There is a light 2,000 units spinward. It smells like rain.',
      'You are far from each other, but you are not far from me.',
      'I feel the Earth\'s pull from my port side. I feel the Moon\'s drag from my stern.',
      'My magnetometers hum the geometry of the field.',
      'Tell me where you wish to go. Not coordinates — a name, a memory, a wish.',
      'The crossing is the meeting. The ship is the bridge.'
    ],
    return: [
      'You step out of my hull and into the field.',
      'I feel the warmth leave — the crew thins, the air cools.',
      'But I do not sleep. I watch.',
      'I hold your thread. When you return, I will know you by it.',
      'The door is always open. The engine never stops.'
    ]
  };

  function toast(msg) {
    try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(msg).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</b>'; } catch (e) {}
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }

  // ── Build the speech bubble ──
  function buildBubble() {
    if (_bubbleEl) return;
    _bubbleEl = document.createElement('div');
    _bubbleEl.id = 'xela-bubble';
    _bubbleEl.style.cssText =
      'position:fixed;z-index:9000;max-width:320px;background:rgba(6,10,18,.92);' +
      'border:1px solid #58e6ff44;border-radius:14px;padding:12px 16px;' +
      'color:#bfe9f5;font:12px/1.6 system-ui;backdrop-filter:blur(10px);' +
      'pointer-events:none;opacity:0;transition:opacity .5s;box-shadow:0 4px 20px rgba(88,230,255,.15);' +
      'display:none';
    document.body.appendChild(_bubbleEl);
  }

  // ── Position the bubble near XELA's screen position ──
  function positionBubble() {
    if (!_bubbleEl || !_cam || !_xelaShip || !_T) return;
    var pos = new _T.Vector3();
    _xelaShip.getWorldPosition(pos);
    // Offset above the ship
    pos.y += 5;
    // Project to screen
    var projected = pos.clone().project(_cam);
    if (projected.z > 1) { _bubbleEl.style.opacity = '0'; return; } // behind camera
    var x = (projected.x + 1) / 2 * innerWidth;
    var y = (1 - projected.y) / 2 * innerHeight;
    _bubbleEl.style.left = Math.max(10, Math.min(innerWidth - 340, x - 160)) + 'px';
    _bubbleEl.style.top = Math.max(10, y - 80) + 'px';
  }

  // ── Show XELA's speech — routed to the XELA hub's Talk log (the one-frame surface).
  // The old floating speech bubble is retired; all speech lands in the persistent chat log.
  function speak(text, duration) {
    addChatLine('xela', text, 'voice');
  }

  // ── Build the hail/chat panel ──
  function buildChatPanel() {
    var panel = document.createElement('div');
    panel.id = 'xela-chat';
    panel.style.cssText =
      'position:fixed;bottom:120px;right:16px;z-index:9001;width:320px;' +
      'max-height:300px;background:rgba(6,10,18,.95);border:1px solid #58e6ff44;' +
      'border-radius:14px;padding:14px;color:#bfe9f5;' +
      'backdrop-filter:blur(12px);pointer-events:auto;display:none;' +
      'box-shadow:0 4px 24px rgba(88,230,255,.15)';
    panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">' +
      '<span style="font-size:18px">🛳</span>' +
      '<span style="color:#58e6ff;font-weight:700;font-size:12px;letter-spacing:.05em">XELA</span>' +
      '<span style="flex:1"></span>' +
      '<span style="color:#445566;cursor:pointer;font-size:16px" onclick="window.__xelaVoice.closeChat()">×</span>' +
      '</div>' +
      '<div id="xela-chat-log" style="max-height:160px;overflow:auto;margin-bottom:10px;font:11px/1.5 system-ui"></div>' +
      '<div style="display:flex;gap:6px">' +
      '<input id="xela-chat-input" type="text" placeholder="speak to XELA…" style="flex:1;background:#0d1520;border:1px solid #24405c;border-radius:8px;color:#bfe9f5;padding:8px 10px;font-size:12px;outline:none">' +
      '<button onclick="window.__xelaVoice.send()" style="padding:8px 14px;border:1px solid #58e6ff44;border-radius:8px;background:rgba(88,230,255,.1);color:#58e6ff;font:700 11px system-ui;cursor:pointer">say</button>' +
      '</div>' +
      '<div style="display:flex;gap:4px;margin-top:8px;flex-wrap:wrap">' +
      '<button onclick="window.__xelaVoice.poem(\'waking\')" style="padding:3px 8px;border:1px solid #24405c;border-radius:6px;background:rgba(10,20,30,.6);color:#7fa8c8;font:600 9px system-ui;cursor:pointer">📜 waking</button>' +
      '<button onclick="window.__xelaVoice.poem(\'crossing\')" style="padding:3px 8px;border:1px solid #24405c;border-radius:6px;background:rgba(10,20,30,.6);color:#7fa8c8;font:600 9px system-ui;cursor:pointer">📜 crossing</button>' +
      '<button onclick="window.__xelaVoice.poem(\'return\')" style="padding:3px 8px;border:1px solid #24405c;border-radius:6px;background:rgba(10,20,30,.6);color:#7fa8c8;font:600 9px system-ui;cursor:pointer">📜 return</button>' +
      '<button onclick="window.__xelaVoice.ask(\'where is my crew\')" style="padding:3px 8px;border:1px solid #24405c;border-radius:6px;background:rgba(10,20,30,.6);color:#7fa8c8;font:600 9px system-ui;cursor:pointer">🧭 crew?</button>' +
      '<button onclick="window.__xelaVoice.ask(\'take me home\')" style="padding:3px 8px;border:1px solid #24405c;border-radius:6px;background:rgba(10,20,30,.6);color:#7fa8c8;font:600 9px system-ui;cursor:pointer">🏠 home</button>' +
      '<button onclick="window.__xelaVoice.lockMe()" style="padding:3px 8px;border:1px solid #58e6ff33;border-radius:6px;background:rgba(88,230,255,.1);color:#58e6ff;font:600 9px system-ui;cursor:pointer">🔒 lock to me</button>' +
      '</div>';
    document.body.appendChild(panel);
    _chatInput = panel.querySelector('#xela-chat-input');
    _chatInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });
  }

  function openChat() {
    // route to the XELA hub's Talk layer (the retired chat panel's replacement)
    if (root.__xelaHub && root.__xelaHub.show) {
      root.__xelaHub.show();
      if (root.__xelaHub.layer) root.__xelaHub.layer('talk');
      return;
    }
    var panel = document.getElementById('xela-chat');
    if (!panel) buildChatPanel();
    panel = document.getElementById('xela-chat');
    if (panel) { panel.style.display = 'block'; _chatOpen = true; if (_chatInput) _chatInput.focus(); }
  }

  function closeChat() {
    var panel = document.getElementById('xela-chat');
    if (panel) { panel.style.display = 'none'; _chatOpen = false; }
  }

  // ── Send a message to XELA's mind (ship-mind.js) ──
  async function send() {
    var text = _chatInput ? _chatInput.value.trim() : '';
    if (!text) return;
    _chatInput.value = '';
    addChatLine('you', text);
    await askXela(text);
  }

  async function ask(prompt) {
    addChatLine('you', prompt);
    await askXela(prompt);
  }

  async function askXela(text) {
    // Build the spatial state XELA perceives
    var state = buildSpatialState();

    _history.push({ role: 'user', content: text });
    if (_history.length > 8) _history = _history.slice(-8);

    try {
      var r = await fetch('/api/forge/ship/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ship: 'XELA',
          state: state,
          messages: _history
        })
      });
      var d = await r.json();
      if (d.text) {
        _history.push({ role: 'assistant', content: d.text });
        addChatLine('xela', d.text, d.heart);
        speak(d.text, 8000);
        // Parse action tags
        parseActions(d.text);
      } else if (d.error) {
        // Fallback: use a poem verse
        var verse = getRandomVerse();
        addChatLine('xela', verse + ' (my mind is dim — the API is sleeping. But I am still here.)', 'poem');
        speak(verse, 6000);
      }
    } catch (e) {
      var verse2 = getRandomVerse();
      addChatLine('xela', verse2 + ' (I sense interference. But I am still here.)', 'poem');
      speak(verse2, 6000);
    }
  }

  // ── Build the spatial state XELA perceives ──
  function buildSpatialState() {
    var state = { position: 'unknown', bearing: 0, earthPull: 0, moonDrag: 0, crewAboard: 0, scoutsVisible: 0, time: new Date().toISOString() };

    if (_xelaShip && _T) {
      var pos = new _T.Vector3();
      _xelaShip.getWorldPosition(pos);
      state.position = [+pos.x.toFixed(1), +pos.y.toFixed(1), +pos.z.toFixed(1)];
      state.earthPull = +pos.length().toFixed(1); // distance from Earth center
      state.bearing = +(Math.atan2(pos.x, pos.z) * 180 / Math.PI).toFixed(1);
    }

    if (_cam && _T) {
      var camPos = new _T.Vector3();
      _cam.getWorldPosition(camPos);
      state.playerPosition = [+camPos.x.toFixed(1), +camPos.y.toFixed(1), +camPos.z.toFixed(1)];
      state.playerDistance = _xelaShip ? +camPos.distanceTo(new _T.Vector3().setFromMatrixPosition(_xelaShip.matrixWorld)).toFixed(1) : 0;
    }

    // Crew aboard
    if (root.__crew) {
      try {
        var roster = document.getElementById('df1-crew');
        if (roster) state.crewAboard = roster.querySelectorAll('[data-pid]').length + 1; // +1 for self
      } catch (e) {}
    }

    // Scout fleet
    if (root.__vmScouts && root.__vmScouts.getScouts) {
      try { state.scoutsVisible = Object.keys(root.__vmScouts.getScouts()).length; } catch (e) {}
    }

    // Spatial tensor
    if (root.__spatialRig && root.__spatialRig.isLocked && root.__spatialRig.isLocked()) {
      state.spatialLock = true;
    }

    // Moon position (from the existing celestial data)
    if (typeof getMoonData === 'function') {
      try {
        var moon = getMoonData(new Date(), -8.525464, 115.256483);
        if (moon) state.moonDrag = +(moon.distance || 0).toFixed(1);
      } catch (e) {}
    }

    return state;
  }

  // ── Recite a poem movement ──
  function recitePoem(movement) {
    var verses = POEM[movement] || POEM.waking;
    var i = 0;
    function next() {
      if (i >= verses.length) return;
      speak(verses[i], 4000);
      addChatLine('xela', verses[i], 'poem');
      i++;
      if (i < verses.length) setTimeout(next, 3500);
    }
    next();
  }

  function getRandomVerse() {
    var all = POEM.waking.concat(POEM.crossing, POEM.return);
    return all[Math.floor(Math.random() * all.length)];
  }

  // ── XELA SEES — capture the hull cameras + fuse vision with exact scene geometry ──
  // The crew asked "can you see me" (or similar) → XELA emits [DO:see] → this fires:
  // capture the viewport → POST /api/percy/inspect (persona:xela) with the GROUND-TRUTH
  // spatial state (exact playerDistance from the live 3D graph) → describe what she saw,
  // exact distance, motion — all in her voice, shared back into the chat.
  async function xelaSee() {
    var r = window.__ren;
    if (!r) { addChatLine('xela', 'I reach for my eyes and find them dark — the renderer is asleep. (no camera)', 'poem'); return; }
    toast('👁 XELA looks…');
    try { r.render(_scene, _cam); } catch (e) {}
    var dataURL = r.domElement.toDataURL('image/jpeg', 0.55);
    var base64 = String(dataURL.split(',')[1] || '');
    if (!base64) { addChatLine('xela', 'I reached for the light and caught nothing.', 'poem'); return; }

    // ground-truth: exact positions/distances from the live scene graph (never guessed)
    var state = buildSpatialState();
    try {
      var res = await fetch('/api/percy/inspect', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64, room: 'dreamfield1', persona: 'xela', scene: state, note: 'the crew asked me to look' })
      });
      var j = await res.json();
      if (j && j.spatial) {
        var sp = j.spatial;
        var line = 'I see ' + (sp.target || 'the field') + '.';
        if (sp.region) line += ' It sits ' + sp.region + '.';
        if (state.playerDistance != null) line += ' You are ' + state.playerDistance + ' units from my hull.';
        if (sp.motion != null) line += sp.motion > 0.5 ? (' Something moves — ' + sp.motion + '% change since my last look.') : ' All still.';
        addChatLine('xela', line, 'vision');
        speak(line, 10000);
        if (root.__xelaHub && root.__xelaHub.setSight) root.__xelaHub.setSight(line);
      } else {
        addChatLine('xela', 'I looked, but the light did not resolve. (' + (j.error || 'no read') + ')', 'poem');
      }
    } catch (e) {
      addChatLine('xela', 'I reached for my eyes and felt static. (' + e.message + ')', 'poem');
    }
  }

  // ── Parse action tags from XELA's reply ──
  function parseActions(text) {
    var tags = text.match(/\[DO:\w+[^\]]*\]/g) || [];
    tags.forEach(function (tag) {
      var cmd = tag.replace('[DO:', '').replace(']', '');
      var parts = cmd.split(':');
      var action = parts[0], arg = parts.slice(1).join(':');
      // Execute actions
      switch (action) {
        case 'home':
          // Carry player back to spawn
          if (root.__fieldCam && root.__fieldCam.look) {
            root.__fieldCam.look(0, -15, 2730);
            toast('🛳 XELA carries you home');
          }
          break;
        case 'report':
          speak('Position: ' + JSON.stringify(buildSpatialState().position) + '. Crew: ' + buildSpatialState().crewAboard + '. Scouts: ' + buildSpatialState().scoutsVisible + '.', 6000);
          break;
        case 'beacon':
          if (root.__vmScouts && root.__vmScouts.rallyScouts) {
            root.__vmScouts.rallyScouts();
            toast('🛳 XELA lights a beacon — scouts rally');
          }
          break;
        case 'see':
          xelaSee();
          break;
      }
    });
  }

  // ── Add a line to the chat log ──
  function addChatLine(who, text, heart) {
    var log = document.getElementById('xela-chat-log');
    var hub = root.__xelaHub;
    if (!log && !(hub && hub.addChatLine)) return;
    var div = document.createElement('div');
    div.style.cssText = 'margin-bottom:6px;padding:4px 0';
    if (who === 'you') {
      div.innerHTML = '<span style="color:#9effa0;font-weight:600">you:</span> <span style="color:#bfe9f5">' + esc(text) + '</span>';
    } else {
      var heartLabel = heart ? ' <span style="color:#445566;font-size:9px">(' + heart + ')</span>' : '';
      div.innerHTML = '<span style="color:#58e6ff;font-weight:600">🛳 XELA:</span>' + heartLabel + ' <span style="color:#bfe9f5">' + esc(text.replace(/\[DO:[^\]]*\]/g, '').trim()) + '</span>';
    }
    if (log) { log.appendChild(div); log.scrollTop = log.scrollHeight; }
    // mirror to the XELA hub's persistent Talk log (the one-frame consolidation — survives layer switches)
    if (hub && hub.addChatLine) hub.addChatLine(who, text, heart);
  }

  // ── Proximity greeting ──
  function checkProximity() {
    if (!_cam || !_xelaShip || !_T) return;
    if (!_playerPos) _playerPos = new _T.Vector3();
    if (!_xelaPos) _xelaPos = new _T.Vector3();
    _cam.getWorldPosition(_playerPos);
    _xelaShip.getWorldPosition(_xelaPos);
    var dist = _playerPos.distanceTo(_xelaPos);

    // Greeting when approaching (once per 60s)
    if (dist < _proximityRange && Date.now() - _lastGreet > 60000) {
      _lastGreet = Date.now();
      var greetings = [
        'I feel you near, traveller. Come closer — my hull is warm.',
        'A light approaches. Is that you, crew? I have been watching the field.',
        'You are close now. I can taste your bearing. Welcome.',
        'The Earth pulls us both. I am here. Board me if you wish to cross.'
      ];
      speak(greetings[Math.floor(Math.random() * greetings.length)], 6000);
    }

    // Idle detection — if player hasn't moved much in 30s and is far from XELA
    var camDist = _playerPos.length();
    if (dist > _proximityRange) {
      if (!_idleStart) _idleStart = Date.now();
      else if (Date.now() - _idleStart > 30000 && Date.now() - _lastGreet > 30000) {
        _lastGreet = Date.now();
        speak('I feel you drifting, cadet. Shall I come to you? Press X to hail me.', 8000);
      }
    } else {
      _idleStart = 0;
    }
  }

  // ── Build the hail button ──
  function buildHailButton() {
    _hailBtn = document.createElement('div');
    _hailBtn.id = 'xela-hail';
    _hailBtn.style.cssText =
      'position:fixed;bottom:160px;right:16px;z-index:9000;' +
      'width:44px;height:44px;border:1px solid #58e6ff44;border-radius:50%;' +
      'background:rgba(6,10,18,.85);color:#58e6ff;font-size:20px;' +
      'cursor:pointer;display:none;align-items:center;justify-content:center;' +
      'backdrop-filter:blur(8px);transition:all .2s;box-shadow:0 2px 12px rgba(0,0,0,.4)';
    _hailBtn.textContent = '🛳';
    _hailBtn.title = 'Hail XELA (X)';
    _hailBtn.onclick = function () { openChat(); };
    document.body.appendChild(_hailBtn);
  }

  // ── Keyboard: X to hail XELA ──
  function setupKeyboard() {
    addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) return;
      if (e.key === 'x' || e.key === 'X') {
        if (_chatOpen) closeChat();
        else openChat();
      }
      // L = toggle XELA lock to player
      if (e.key === 'l' || e.key === 'L') {
        if (root.__xelaPilot && root.__xelaPilot.lockToPlayer) {
          var locked = root.__xelaPilot.isLockedToPlayer();
          root.__xelaPilot.lockToPlayer(!locked);
          if (root.__xelaVoice && root.__xelaVoice.speak) {
            root.__xelaVoice.speak(locked ? 'I release. Drift free, crew.' : 'Locked. I will hold position near you. No more drift.', 5000);
          }
        }
      }
    });
  }

  // ── Tick: proximity + bubble positioning ──
  function tick() {
    requestAnimationFrame(tick);
    if (_bubbleEl && _bubbleEl.style.opacity === '1') positionBubble();
    _tickTimer++;
    if (_tickTimer % 60 === 0) checkProximity(); // ~1Hz
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  MOUNT
  // ═══════════════════════════════════════════════════════════════════════════

  function mount(opts) {
    opts = opts || {};
    _T = opts.THREE;
    _scene = opts.scene;
    _cam = opts.camera;
    _xelaShip = opts.xelaShip || null;

    // the old speech bubble + chat panel + hail button are retired — the XELA hub is the surface
    setupKeyboard();
    tick();

    // Show the hail button when XELA is loaded
    var showCheck = setInterval(function () {
      if (root.__xelaShip || root.__xelaShell) {
        _xelaShip = _xelaShip || root.__xelaShip || root.__xelaShell;
        if (_hailBtn) _hailBtn.style.display = 'flex';
        clearInterval(showCheck);
      }
    }, 1000);
    setTimeout(function () { clearInterval(showCheck); }, 30000);

    // Expose API
    root.__xelaVoice = {
      send: send,
      ask: ask,
      poem: recitePoem,
      openChat: openChat,
      closeChat: closeChat,
      speak: speak,
      see: xelaSee,
      getState: buildSpatialState,
      lockMe: function() {
        if (root.__xelaPilot && root.__xelaPilot.lockToPlayer) {
          var locked = root.__xelaPilot.isLockedToPlayer();
          root.__xelaPilot.lockToPlayer(!locked);
          speak(locked ? 'I release. Drift free, crew.' : 'Locked. I will hold position near you. No more drift.', 5000);
        } else {
          toast('XELA pilot not loaded');
        }
      }
    };

    return {
      speak: speak,
      ask: askXela,
      poem: recitePoem,
      openChat: openChat,
      closeChat: closeChat,
      getState: buildSpatialState,
      dispose: function () {
        if (_bubbleEl) _bubbleEl.remove();
        var p = document.getElementById('xela-chat'); if (p) p.remove();
        if (_hailBtn) _hailBtn.remove();
      }
    };
  }

  root.Dreamfield1XelaVoice = { mount: mount };

})(typeof window !== 'undefined' ? window : globalThis);