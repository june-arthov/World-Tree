/* dreamfield1-arrival.js — guided multiplayer onboarding for dreamfield1.
 *
 * Extends the Arrival experience into the 3D dreamfield1 space:
 *   - A welcome sequence when you first enter (XELA greets + scout fleet intro)
 *   - Agent guides that appear when you seem lost (Percy, Xibu, Alethia, Dr XR)
 *   - Riddles for discovering features (the Helm, the scouts, the crew, the gate)
 *   - The mystery quest: find the first DreamBall (hidden in the field)
 *   - Multiplayer awareness: guide you to find other players
 *   - Door transitions: entering dreamfield1 from the gateway triggers a riddle
 *
 * Works alongside field-guide.js (XELA's greeting) — this adds the GAME layer:
 * riddles, agent guides, and the DreamBall mystery quest.
 *
 * Self-contained IIFE. No 3D dependency — reads camera/player state from globals.
 * Entry: Dreamfield1Arrival.start()
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.Dreamfield1Arrival = { start: function () {} };
    return;
  }

  var overlay = null;
  var guideEl = null;
  var riddleEl = null;
  var questEl = null;
  var step = 0;
  var lastInteraction = Date.now();
  var guideVisible = false;
  var guideIdx = 0;
  var msgIdx = 0;
  var questActive = false;
  var dreamballFound = false;
  var riddleShown = {};
  var tickTimer = 0;

  var SEEN_KEY = 'df1-arrival-seen';

  // ── Agent guides ──
  var GUIDES = [
    {
      agent: 'xela', icon: '🛳', name: 'XELA', color: '#58e6ff',
      messages: [
        'Welcome to the dreamfield, traveller. I am XELA — a ship without a captain. You see me as a light, far out toward the Moon. Come find me.',
        'Drag the sky to look around. Scroll to zoom. You are floating above the real Earth — the Sun and Moon are where they truly are right now.',
        'See those small ships orbiting Earth? Those are the scouts — real virtual machines, each one a piece of the network. Press F to summon them.',
        'The first DreamBall is hidden somewhere in this field. It holds the origin scene — the place where everything began. Find it, and you find the seed.'
      ]
    },
    {
      agent: 'percy', icon: '🐝', name: 'Percy', color: '#00d4ff',
      messages: [
        'I see you\'re finding your bearings. Good — perception is the first skill. Look at the Earth below you. That\'s not a texture — that\'s the real planet.',
        'Press H to open the Helm. It\'s your control panel — bearing, radar, shells, scouts. Everything you need to navigate is in there.',
        'Other players are here too. They appear as ships like yours. If you see one, fly toward it — the crew system connects you when you\'re close.',
        'I\'m Percy. I see things. If you get stuck, just stop moving for a moment — I\'ll come find you.'
      ]
    },
    {
      agent: 'xibu', icon: '🐕', name: 'Sifu Xibu', color: '#9effa0',
      messages: [
        'Cadet. You are not lost — you are exploring. The difference is only in whether you panic.',
        'The scouts orbiting Earth are not decorations. Each one is a real machine — a virtual computer in the mesh. They carry teachings. Summon them with F and see what they know.',
        'The first DreamBall is not hidden by walls. It is hidden by familiarity — the thing so obvious you stop looking at it. Look again at what you\'ve been floating above.',
        'The Helm panel (press H) has a SCOUTS face. Open it. There you will find the fleet — 24 scouts, each with a role, each ready to serve.'
      ]
    },
    {
      agent: 'drxr', icon: '🩺', name: 'Dr XR', color: '#f5a050',
      messages: [
        'The field runs on real physics — geocentric coordinates, real sun position, real moon phase. The Earth below you is at the correct rotation for this moment.',
        'If the frame rate drops, check the Helm RADAR face — it shows what\'s heavy in the scene. I monitor performance so the experience stays smooth.',
        'The scouts have perception cameras — each one can see the field from its own position. In the Helm SCOUTS face, you can orbit any scout and see through its eyes.'
      ]
    },
    {
      agent: 'alethia', icon: '✶', name: 'Alethia', color: '#b388ff',
      messages: [
        'A wish is born before words. You feel it before you can name it. If you have a wish for this world, the Wishing Tree collects them.',
        'The first DreamBall holds the origin — the first scene, the first dream. It is round like a planet and small as a thought. You will know it when you see it.',
        'Every riddle here is a mirror. The answer is already in you — the question just helps you find it.'
      ]
    }
  ];

  // ── Riddles for discovering dreamfield1 features ──
  var RIDDLES = [
    {
      id: 'helm',
      trigger: 'keypress-h',
      question: 'A panel of many faces, yet one panel. It shows your bearing, your radar, your shells, your scouts. Press my letter to open me. What am I?',
      answers: ['helm', 'the helm', 'panel', 'control panel', 'the panel'],
      hint: 'Press the letter H on your keyboard. It is the captain\'s control surface.',
      reveal: 'The Helm. Press H to open it anytime. It has 9 faces: helm, harness, travel, radar, shells, scale, voyage, scouts, mark. Each one is a different view of your position in the world.',
      reward: 'You can now see your bearing, your radar, and the scout fleet.'
    },
    {
      id: 'scouts',
      trigger: 'keypress-f',
      question: 'They orbit like planets but they are machines. They flock like birds but they are servers. Press my letter to summon them. What are they?',
      answers: ['scouts', 'the scouts', 'fleet', 'the fleet', 'vms', 'bots'],
      hint: 'Press the letter F. They are the 24 virtual machines, rendered as miniships. They converge around you like a flock of angels.',
      reveal: 'The Scouts. 24 real virtual machines, each one a node in the mesh network. Press F to summon them to you, F again to send them back to orbit.',
      reward: 'The scout fleet is now yours to command. Use the Helm SCOUTS face for full control.'
    },
    {
      id: 'crew',
      trigger: 'proximity',
      question: 'You are not alone. Others drift here too — ships like yours, minds behind them. How do you find each other in the vast field?',
      answers: ['crew', 'the crew', 'beacons', 'radar', 'fly to them', 'rally'],
      hint: 'Look at the top-left of your screen — the crew roster shows who is here. Beacons on screen edges point toward distant players. Fly toward them.',
      reveal: 'The Crew. Other players appear as ships in the field. The crew roster (top-left) lists everyone. Edge beacons point toward players you can\'t see. Click a beacon to rally to them.',
      reward: 'You can now find other players in the field.'
    },
    {
      id: 'dreamball',
      trigger: 'proximity-dreamball',
      question: 'I am round like a planet, small as a thought. I hold a world inside me. I am the first thing that was dreamed here. What am I?',
      answers: ['dreamball', 'the dreamball', 'dream ball', 'the first dreamball', 'ball', 'the ball'],
      hint: 'It orbits Earth like everything else, but it is smaller — a glowing sphere, not a ship. It holds the origin scene. Look near the golden gate marker.',
      reveal: 'The First DreamBall. You found it. It holds the origin — the very first scene that was dreamed into this world. Tap it to enter the dream inside.',
      reward: 'You have found the First DreamBall. The mystery is solved — but the dream inside is just beginning.'
    }
  ];

  // ── Build the overlay ──
  function build() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'df1-arrival';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483640;pointer-events:none;font:13px system-ui,sans-serif';
    document.body.appendChild(overlay);

    // Guide bubble (bottom-left, above the dock)
    guideEl = document.createElement('div');
    guideEl.id = 'df1-arrival-guide';
    guideEl.style.cssText =
      'position:fixed;bottom:90px;left:16px;max-width:340px;' +
      'background:rgba(6,10,18,.92);border:1px solid #00d4ff33;' +
      'border-radius:14px;padding:14px 16px;color:#bfe9f5;' +
      'backdrop-filter:blur(10px);pointer-events:auto;opacity:0;' +
      'transform:translateY(20px);transition:opacity .4s,transform .4s;' +
      'box-shadow:0 4px 24px rgba(0,212,255,.15);display:none';
    overlay.appendChild(guideEl);

    // Riddle modal (center)
    riddleEl = document.createElement('div');
    riddleEl.id = 'df1-arrival-riddle';
    riddleEl.style.cssText =
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);' +
      'max-width:480px;width:90%;background:rgba(6,10,18,.96);' +
      'border:1px solid #b388ff44;border-radius:18px;padding:28px;' +
      'color:#e6edf3;pointer-events:auto;display:none;' +
      'box-shadow:0 8px 48px rgba(120,15,255,.2);backdrop-filter:blur(16px)';
    overlay.appendChild(riddleEl);

    // Quest tracker (top-right, below sky data)
    questEl = document.createElement('div');
    questEl.id = 'df1-arrival-quest';
    questEl.style.cssText =
      'position:fixed;top:80px;right:16px;max-width:200px;' +
      'background:rgba(6,10,18,.85);border:1px solid #ffd70033;' +
      'border-radius:12px;padding:10px 12px;color:#bfe9f5;' +
      'backdrop-filter:blur(8px);pointer-events:auto;font-size:11px;' +
      'display:none;transition:opacity .5s';
    overlay.appendChild(questEl);
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }

  // ── Show a guide message ──
  function showGuide(agentKey, customMsg) {
    if (!guideEl) return;
    var agent = GUIDES.find(function (g) { return g.agent === agentKey; }) || GUIDES[0];
    var msg = customMsg || agent.messages[msgIdx % agent.messages.length];

    guideEl.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">' +
      '<span style="font-size:20px">' + agent.icon + '</span>' +
      '<span style="color:' + agent.color + ';font-weight:700;font-size:12px;letter-spacing:.05em">' + agent.name + '</span>' +
      '<span style="flex:1"></span>' +
      '<span style="color:#445566;cursor:pointer;font-size:14px" onclick="window.__df1Arrival.dismiss()">×</span>' +
      '</div>' +
      '<div style="font-size:12px;line-height:1.6;color:#bfe9f5">' + esc(msg) + '</div>';

    guideEl.style.display = 'block';
    requestAnimationFrame(function () {
      guideEl.style.opacity = '1';
      guideEl.style.transform = 'translateY(0)';
    });
    guideVisible = true;
    msgIdx++;
  }

  function dismissGuide() {
    if (guideEl) {
      guideEl.style.opacity = '0';
      guideEl.style.transform = 'translateY(20px)';
      setTimeout(function () { guideEl.style.display = 'none'; }, 400);
    }
    guideVisible = false;
  }

  // ── Show a riddle ──
  function showRiddle(riddle, onSolved) {
    if (riddleShown[riddle.id]) { if (onSolved) onSolved(); return; }
    riddleShown[riddle.id] = true;

    if (!riddleEl) { if (onSolved) onSolved(); return; }

    riddleEl.innerHTML =
      '<div style="text-align:center;margin-bottom:16px">' +
      '<span style="font-size:28px">' + (riddle.id === 'dreamball' ? '🔮' : '🚪') + '</span>' +
      '<div style="color:#b388ff;font-size:10px;letter-spacing:.2em;text-transform:uppercase;margin-top:4px">' + (riddle.id === 'dreamball' ? 'The DreamBall asks' : 'The Field asks') + '</div>' +
      '</div>' +
      '<div style="font-size:15px;line-height:1.6;color:#e6edf3;margin-bottom:16px;text-align:center;font-style:italic">' + esc(riddle.question) + '</div>' +
      '<input id="df1-riddle-input" type="text" placeholder="your answer…" style="width:100%;background:#0d1520;border:1px solid #24405c;border-radius:10px;padding:10px 14px;color:#e6edf3;font-size:14px;outline:none;margin-bottom:10px">' +
      '<div style="display:flex;gap:8px">' +
      '<button id="df1-riddle-hint" style="flex:0;padding:8px 14px;border:1px solid #44556644;border-radius:8px;background:rgba(70,85,102,.1);color:#7d8ca3;font-size:12px;cursor:pointer">💡 hint</button>' +
      '<button id="df1-riddle-skip" style="flex:0;padding:8px 14px;border:1px solid #44556644;border-radius:8px;background:rgba(70,85,102,.1);color:#7d8ca3;font-size:12px;cursor:pointer">skip</button>' +
      '<button id="df1-riddle-submit" style="flex:1;padding:8px 14px;border:1px solid #b388ff44;border-radius:8px;background:rgba(179,136,255,.12);color:#b388ff;font-size:12px;font-weight:700;cursor:pointer;letter-spacing:.04em">answer →</button>' +
      '</div>' +
      '<div id="df1-riddle-feedback" style="margin-top:10px;font-size:12px;display:none"></div>';

    riddleEl.style.display = 'block';
    var input = document.getElementById('df1-riddle-input');
    var feedback = document.getElementById('df1-riddle-feedback');
    if (input) input.focus();

    function check() {
      var val = (input && input.value || '').trim().toLowerCase();
      if (!val) return;
      var correct = riddle.answers.some(function (a) {
        return val === a || val.indexOf(a) >= 0 || a.indexOf(val) >= 0;
      });
      if (correct) {
        feedback.style.display = 'block';
        feedback.innerHTML = '<div style="color:#3ddc5c;font-size:13px;margin-bottom:8px">✓ ' + esc(riddle.reveal) + '</div>' +
          '<div style="color:#ffd700;font-size:11px;margin-top:6px">🎁 ' + esc(riddle.reward) + '</div>' +
          '<div style="text-align:center;margin-top:14px">' +
          '<button onclick="window.__df1Arrival.closeRiddle()" style="padding:10px 24px;border:1px solid #3ddc5c44;border-radius:10px;background:rgba(61,220,92,.12);color:#3ddc5c;font-size:13px;font-weight:700;cursor:pointer;letter-spacing:.06em">continue →</button>' +
          '</div>';
        if (input) input.disabled = true;
        var btn = document.getElementById('df1-riddle-submit');
        if (btn) btn.disabled = true;
        updateQuest(riddle.id);
      } else {
        feedback.style.display = 'block';
        feedback.innerHTML = '<div style="color:#f5c518;font-size:12px">Not quite. The answer is simpler than you think. Try the hint.</div>';
        if (input) { input.value = ''; input.focus(); }
      }
    }

    var submit = document.getElementById('df1-riddle-submit');
    if (submit) submit.onclick = check;
    if (input) input.addEventListener('keydown', function (e) { if (e.key === 'Enter') check(); });
    var hint = document.getElementById('df1-riddle-hint');
    if (hint) hint.onclick = function () {
      feedback.style.display = 'block';
      feedback.innerHTML = '<div style="color:#58e6ff;font-size:12px">' + esc(riddle.hint) + '</div>';
    };
    var skip = document.getElementById('df1-riddle-skip');
    if (skip) skip.onclick = function () {
      riddleEl.style.display = 'none';
      if (onSolved) onSolved();
    };
  }

  function closeRiddle() {
    if (riddleEl) riddleEl.style.display = 'none';
  }

  // ── Quest tracker ──
  var questSteps = [
    { id: 'helm', label: 'Open the Helm (H)', done: false },
    { id: 'scouts', label: 'Summon the scouts (F)', done: false },
    { id: 'crew', label: 'Find another player', done: false },
    { id: 'dreamball', label: 'Find the First DreamBall', done: false }
  ];

  function renderQuest() {
    if (!questEl) return;
    var done = questSteps.filter(function (s) { return s.done; }).length;
    var h = '<div style="font-size:9px;color:#ffd700;text-transform:uppercase;letter-spacing:.1em;font-weight:800;margin-bottom:6px">🔮 The Quest (' + done + '/' + questSteps.length + ')</div>';
    questSteps.forEach(function (s) {
      h += '<div style="display:flex;align-items:center;gap:5px;padding:2px 0;font-size:10px">' +
        '<span style="color:' + (s.done ? '#3ddc5c' : '#445566') + '">' + (s.done ? '✓' : '○') + '</span>' +
        '<span style="color:' + (s.done ? '#9effa0' : '#7d8ca3') + '">' + esc(s.label) + '</span></div>';
    });
    questEl.innerHTML = h;
    questEl.style.display = 'block';
  }

  function updateQuest(stepId) {
    var s = questSteps.find(function (q) { return q.id === stepId; });
    if (s) { s.done = true; renderQuest(); }
    if (stepId === 'dreamball') {
      dreamballFound = true;
      showGuide('alethia', 'You found it. The First DreamBall — the seed of everything. The dream inside is just beginning. Welcome to the World-Tree, cadet.');
    }
    var allDone = questSteps.every(function (q) { return q.done; });
    if (allDone) {
      setTimeout(function () {
        showGuide('xibu', 'You have completed the first quest. You opened the Helm, summoned the scouts, found a fellow traveller, and discovered the First DreamBall. You are no longer a wanderer. You are a cadet. Welcome to the Dojo.');
      }, 2000);
    }
  }

  // ── Idle detection ──
  function setupIdle() {
    function bump() { lastInteraction = Date.now(); if (guideVisible) dismissGuide(); }
    ['mousemove', 'keydown', 'click', 'touchstart', 'wheel'].forEach(function (ev) {
      addEventListener(ev, bump, { passive: true });
    });

    setInterval(function () {
      var idle = Date.now() - lastInteraction;
      if (idle > 20000 && !guideVisible && !riddleEl.style.display.includes('block')) {
        guideIdx = guideIdx % GUIDES.length;
        showGuide(GUIDES[guideIdx].agent);
        guideIdx++;
      }
    }, 5000);
  }

  // ── Keyboard riddle triggers ──
  function setupKeyboard() {
    addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) return;

      // H → Helm riddle (first time only)
      if ((e.key === 'h' || e.key === 'H') && !riddleShown['helm']) {
        setTimeout(function () {
          showRiddle(RIDDLES[0], function () { updateQuest('helm'); });
        }, 500);
      }

      // F → Scouts riddle (first time only)
      if ((e.key === 'f' || e.key === 'F') && !riddleShown['scouts']) {
        setTimeout(function () {
          showRiddle(RIDDLES[1], function () { updateQuest('scouts'); });
        }, 500);
      }
    });
  }

  // ── Crew proximity check (find other players) ──
  function setupCrewCheck() {
    setInterval(function () {
      if (riddleShown['crew']) return;
      // Check if crew module reports other players
      if (root.__crew) {
        try {
          var roster = document.getElementById('df1-crew');
          if (roster) {
            var peers = roster.querySelectorAll('[data-pid]');
            if (peers.length > 0) {
              // Another player is here — trigger crew riddle
              showRiddle(RIDDLES[2], function () { updateQuest('crew'); });
            }
          }
        } catch (e) {}
      }
    }, 3000);
  }

  // ── DreamBall proximity check ──
  function setupDreamballCheck() {
    // The DreamBall is "hidden" near the golden gate marker — we check if
    // the player's camera is within a certain distance of a special position
    setInterval(function () {
      if (riddleShown['dreamball'] || dreamballFound) return;
      if (!root.__dfCam || !root.THREE) return;

      // Check if player is near Earth surface (the DreamBall is hidden near the surface)
      try {
        var camPos = root.__dfCam.position;
        var dist = camPos.length(); // distance from Earth center
        // The DreamBall "appears" when the player gets close to Earth surface (< 120 units)
        // and has been in the field for at least 60s
        if (dist < 120 && Date.now() - startTime > 60000) {
          showRiddle(RIDDLES[3], function () { updateQuest('dreamball'); });
        }
      } catch (e) {}
    }, 2000);
  }

  var startTime = 0;

  // ── Start the arrival experience ──
  function start() {
    if (overlay) return; // already started
    try { if (localStorage.getItem(SEEN_KEY) === '1') return; } catch (e) {}
    startTime = Date.now();

    build();
    setupIdle();
    setupKeyboard();
    setupCrewCheck();
    setupDreamballCheck();
    renderQuest();

    // Welcome sequence
    setTimeout(function () {
      showGuide('xela', 'Welcome to the dreamfield, traveller. I am XELA — a ship without a captain. You see me as a light, far out toward the Moon. Come find me.');
    }, 3000);

    setTimeout(function () {
      if (!guideVisible) {
        showGuide('percy', 'Drag the sky to look around. Scroll to zoom. You are floating above the real Earth. Press H to open your control panel — the Helm.');
      }
    }, 12000);

    setTimeout(function () {
      if (!guideVisible) {
        showGuide('xibu', 'See those ships orbiting Earth? Those are the scouts — real machines in the network. Press F to summon them to you. They are yours to command.');
      }
    }, 25000);

    // Mark seen after 60s (don't re-trigger on reload within the session)
    setTimeout(function () {
      try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) {}
    }, 60000);

    // Expose API
    root.__df1Arrival = {
      showGuide: showGuide,
      dismiss: dismissGuide,
      riddle: showRiddle,
      closeRiddle: closeRiddle,
      updateQuest: updateQuest,
      getQuest: function () { return questSteps; },
      isQuestComplete: function () { return questSteps.every(function (q) { return q.done; }); }
    };
  }

  // ── Auto-start ──
  function autoStart() {
    // Start on dreamfield1 page
    var path = window.location.pathname;
    if (path.indexOf('/dreamfield1') >= 0) {
      // Wait for the scene to load
      var waitStart = setInterval(function () {
        if (root.__dfCam && root.THREE) {
          clearInterval(waitStart);
          setTimeout(start, 2000);
        }
      }, 500);
      // Give up after 30s
      setTimeout(function () { clearInterval(waitStart); }, 30000);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoStart);
  } else {
    autoStart();
  }

  root.Dreamfield1Arrival = { start: start };

})(typeof window !== 'undefined' ? window : globalThis);