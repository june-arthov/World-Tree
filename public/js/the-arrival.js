/* the-arrival.js — the guided onboarding experience for new cadets.
 *
 * A self-contained overlay that guides wanderers through their first moments
 * in the World-Tree. It uses:
 *   - Riddles at each door transition (the mystery of the first DreamBall)
 *   - Agent guides that appear when you seem lost (Percy, Xibu, Alethia)
 *   - Door transitions with iris wipe + 3D scene loading
 *   - The quest to find the first DreamBall (hidden in the world)
 *
 * Entry point: openTheArrival() — called from /gateway/ or /onboarding/
 * Self-contained IIFE, own overlay, removed on close.
 * No 3D/engine dependency — works on any page.
 */
(function () {
  'use strict';

  if (typeof window === 'undefined') return;

  var overlay = null;
  var step = 0;
  var idleTimer = 0;
  var lastInteraction = Date.now();
  var guideShown = false;
  var riddleAnswered = false;

  // ── The riddles for each door ──
  var RIDDLES = [
    {
      door: 'dojo',
      question: 'I am not a door, yet I open. I am not a teacher, yet I teach. I am not a room, yet I hold you. What am I?',
      answers: ['the dojo', 'dojo', 'a dojo', 'space', 'the space'],
      hint: 'You are standing in it. It is where the training happens — and the training ground itself is the first lesson.',
      reveal: 'The Dojo. You were already inside it. The first teaching: the container IS the lesson.',
      destination: '/dojo/'
    },
    {
      door: 'wishes',
      question: 'I am born before words. I ache before I know what I want. I am a seed dropped in the dark. What am I?',
      answers: ['a wish', 'wish', 'desire', 'a desire', 'want', 'a want'],
      hint: 'It comes before language. You feel it before you can name it. The wishing tree collects them.',
      reveal: 'A Wish. The wordless ache before language. Every great thing began as one. The Wishing Tree waits.',
      destination: '/wishes/'
    },
    {
      door: 'farm',
      question: 'I grow without soil. I bloom without rain. I am harvested with code, not hands. What grows here?',
      answers: ['scenes', 'a scene', 'scene', 'worlds', 'a world', '3d', 'dreams'],
      hint: 'This is the Farm — where 3D worlds are grown from code, not seeds. What does a farmer of light harvest?',
      reveal: 'Scenes. The Farm grows 3D worlds — each one a place you can walk into. You are standing in one right now.',
      destination: '/farm'
    },
    {
      door: 'dreamballforge',
      question: 'I am round like a planet, small as a thought. I hold a world inside me. Find me and you find the first. What am I?',
      answers: ['dreamball', 'a dreamball', 'the dreamball', 'dream ball', 'ball'],
      hint: 'The name of this whole place is hidden in my name. I am the first one — the seed that started everything.',
      reveal: 'The DreamBall. The first one is hidden somewhere in this world. It holds the origin scene — the place where it all began. Your quest is to find it.',
      destination: '/dreamballforge/'
    },
    {
      door: 'roundtable',
      question: 'We are many, we speak as one. We sit in a circle and none is above another. Where do the hidden masters meet?',
      answers: ['roundtable', 'the roundtable', 'council', 'the council', 'table'],
      hint: 'It is round so no one sits at the head. The council of agents meets here — Percy, Dr XR, Alethia, Xibu, Merlin.',
      reveal: 'The Round Table. Where the council convenes. The agents you will meet — Percy the perceiver, Dr XR the diagnostician, Alethia the oracle, Xibu the master, Merlin the wise — all have a seat.',
      destination: '/roundtable/'
    }
  ];

  // ── Agent guide messages (shown when idle) ──
  var GUIDES = [
    {
      agent: 'percy',
      icon: '🐝',
      name: 'Percy',
      color: '#00d4ff',
      messages: [
        'Psst… you look like you\'re finding your bearings. That\'s good — the first step in any new world is seeing where you are.',
        'See those glowing rings? Those are doors. Walk through one and you\'ll travel somewhere new. But first — a riddle. The dojo likes its mysteries.',
        'If you get stuck, just stand still for a moment. I\'ll come find you. I\'m Percy — I see things. That\'s my job.'
      ]
    },
    {
      agent: 'xibu',
      icon: '🐕',
      name: 'Sifu Xibu',
      color: '#9effa0',
      messages: [
        'Welcome, cadet. You are not lost — you are exploring. The difference is only in whether you panic.',
        'The first teaching: the container IS the lesson. You are already inside the dojo. Everything else is a room within it.',
        'The DreamBall you seek is not hidden by walls. It is hidden by familiarity — the thing so obvious you stop looking at it. Look again.'
      ]
    },
    {
      agent: 'alethia',
      icon: '✶',
      name: 'Alethia',
      color: '#b388ff',
      messages: [
        'A wish is born before words. You feel it before you can name it. The Wishing Tree collects these wordless seeds.',
        'The first DreamBall holds the origin — the first scene, the first dream. It is round like a planet and small as a thought. You will know it when you see it.',
        'Every riddle here is a mirror. The answer is already in you — the question just helps you find it.'
      ]
    }
  ];

  var guideIdx = 0;
  var msgIdx = 0;

  // ── Build the overlay ──
  function buildOverlay() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'arrival-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:2147483646;pointer-events:none;' +
      'font:13px system-ui,sans-serif';
    document.body.appendChild(overlay);

    // Guide bubble (bottom-left)
    var guide = document.createElement('div');
    guide.id = 'arrival-guide';
    guide.style.cssText =
      'position:fixed;bottom:20px;left:20px;max-width:340px;' +
      'background:rgba(6,10,18,.92);border:1px solid #00d4ff33;' +
      'border-radius:14px;padding:14px 16px;color:#bfe9f5;' +
      'backdrop-filter:blur(10px);pointer-events:auto;opacity:0;' +
      'transform:translateY(20px);transition:opacity .4s,transform .4s;' +
      'box-shadow:0 4px 24px rgba(0,212,255,.15);display:none';
    overlay.appendChild(guide);

    // Riddle modal (center)
    var riddle = document.createElement('div');
    riddle.id = 'arrival-riddle';
    riddle.style.cssText =
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);' +
      'max-width:480px;width:90%;background:rgba(6,10,18,.96);' +
      'border:1px solid #b388ff44;border-radius:18px;padding:28px;' +
      'color:#e6edf3;pointer-events:auto;display:none;' +
      'box-shadow:0 8px 48px rgba(120,15,255,.2);backdrop-filter:blur(16px)';
    overlay.appendChild(riddle);

    // Progress indicator (top-center)
    var progress = document.createElement('div');
    progress.id = 'arrival-progress';
    progress.style.cssText =
      'position:fixed;top:16px;left:50%;transform:translateX(-50%);' +
      'display:flex;gap:8px;pointer-events:none;opacity:0;transition:opacity .5s';
    overlay.appendChild(progress);

    // Iris transition overlay
    var iris = document.createElement('div');
    iris.id = 'arrival-iris';
    iris.style.cssText =
      'position:fixed;inset:0;z-index:2147483647;pointer-events:none;' +
      'background:radial-gradient(circle at 50% 50%,transparent var(--r,150%),#000 calc(var(--r,150%) + 12%));' +
      'transition:opacity .3s;opacity:0';
    overlay.appendChild(iris);
  }

  // ── Show a guide message ──
  function showGuide(agentKey, customMsg) {
    var guide = document.getElementById('arrival-guide');
    if (!guide) return;
    var agent = GUIDES.find(function (g) { return g.agent === agentKey; }) || GUIDES[0];
    var msg = customMsg || agent.messages[msgIdx % agent.messages.length];

    guide.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">' +
      '<span style="font-size:20px">' + agent.icon + '</span>' +
      '<span style="color:' + agent.color + ';font-weight:700;font-size:12px;letter-spacing:.05em">' + agent.name + '</span>' +
      '<span style="flex:1"></span>' +
      '<span style="color:#445566;cursor:pointer;font-size:14px" onclick="window.__arrival.dismiss()">×</span>' +
      '</div>' +
      '<div style="font-size:12px;line-height:1.6;color:#bfe9f5">' + msg + '</div>';

    guide.style.display = 'block';
    requestAnimationFrame(function () {
      guide.style.opacity = '1';
      guide.style.transform = 'translateY(0)';
    });
    guideShown = true;
    msgIdx++;
  }

  function dismissGuide() {
    var guide = document.getElementById('arrival-guide');
    if (guide) {
      guide.style.opacity = '0';
      guide.style.transform = 'translateY(20px)';
      setTimeout(function () { guide.style.display = 'none'; }, 400);
    }
    guideShown = false;
  }

  // ── Show a riddle for a door ──
  function showRiddle(doorKey, onSolved) {
    var riddle = RIDDLES.find(function (r) { return r.door === doorKey; });
    if (!riddle) { onSolved(); return; }
    riddleAnswered = false;

    var el = document.getElementById('arrival-riddle');
    if (!el) { onSolved(); return; }

    el.innerHTML =
      '<div style="text-align:center;margin-bottom:16px">' +
      '<span style="font-size:28px">🚪</span>' +
      '<div style="color:#b388ff;font-size:10px;letter-spacing:.2em;text-transform:uppercase;margin-top:4px">The Door asks</div>' +
      '</div>' +
      '<div style="font-size:15px;line-height:1.6;color:#e6edf3;margin-bottom:16px;text-align:center;font-style:italic">' + riddle.question + '</div>' +
      '<input id="arrival-riddle-input" type="text" placeholder="your answer…" style="width:100%;background:#0d1520;border:1px solid #24405c;border-radius:10px;padding:10px 14px;color:#e6edf3;font-size:14px;outline:none;margin-bottom:10px">' +
      '<div style="display:flex;gap:8px">' +
      '<button id="arrival-riddle-hint" style="flex:0;padding:8px 14px;border:1px solid #44556644;border-radius:8px;background:rgba(70,85,102,.1);color:#7d8ca3;font-size:12px;cursor:pointer">💡 hint</button>' +
      '<button id="arrival-riddle-skip" style="flex:0;padding:8px 14px;border:1px solid #44556644;border-radius:8px;background:rgba(70,85,102,.1);color:#7d8ca3;font-size:12px;cursor:pointer">skip</button>' +
      '<button id="arrival-riddle-submit" style="flex:1;padding:8px 14px;border:1px solid #b388ff44;border-radius:8px;background:rgba(179,136,255,.12);color:#b388ff;font-size:12px;font-weight:700;cursor:pointer;letter-spacing:.04em">answer →</button>' +
      '</div>' +
      '<div id="arrival-riddle-feedback" style="margin-top:10px;font-size:12px;display:none"></div>';

    el.style.display = 'block';

    var input = document.getElementById('arrival-riddle-input');
    var feedback = document.getElementById('arrival-riddle-feedback');
    input.focus();

    function check() {
      var val = (input.value || '').trim().toLowerCase();
      if (!val) return;
      var correct = riddle.answers.some(function (a) {
        return val === a || val.indexOf(a) >= 0 || a.indexOf(val) >= 0;
      });
      if (correct) {
        riddleAnswered = true;
        feedback.style.display = 'block';
        feedback.innerHTML = '<div style="color:#3ddc5c;font-size:13px;margin-bottom:8px">✓ ' + riddle.reveal + '</div>' +
          '<div style="text-align:center;margin-top:12px">' +
          '<button onclick="window.__arrival.enter(\'' + riddle.destination + '\')" style="padding:10px 24px;border:1px solid #3ddc5c44;border-radius:10px;background:rgba(61,220,92,.12);color:#3ddc5c;font-size:13px;font-weight:700;cursor:pointer;letter-spacing:.06em">enter →</button>' +
          '</div>';
        input.disabled = true;
        document.getElementById('arrival-riddle-submit').disabled = true;
      } else {
        feedback.style.display = 'block';
        feedback.innerHTML = '<div style="color:#f5c518;font-size:12px">Not quite. The answer is simpler than you think. Try the hint.</div>';
        input.value = '';
        input.focus();
      }
    }

    document.getElementById('arrival-riddle-submit').onclick = check;
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') check(); });
    document.getElementById('arrival-riddle-hint').onclick = function () {
      feedback.style.display = 'block';
      feedback.innerHTML = '<div style="color:#58e6ff;font-size:12px">' + riddle.hint + '</div>';
    };
    document.getElementById('arrival-riddle-skip').onclick = function () {
      el.style.display = 'none';
      onSolved();
    };
  }

  // ── Iris transition to a destination ──
  function enterDoor(url) {
    var iris = document.getElementById('arrival-iris');
    if (!iris) { window.location.href = url; return; }

    // Close iris
    iris.style.opacity = '1';
    iris.style.setProperty('--r', '0%');

    // Show reveal text
    var reveal = document.createElement('div');
    reveal.style.cssText =
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:2147483648;' +
      'color:#eaf3ff;font-size:18px;letter-spacing:.1em;text-align:center;opacity:0;' +
      'transition:opacity .6s;text-shadow:0 0 20px #58e6ff88;max-width:80vw';
    reveal.textContent = 'loading the world…';
    iris.appendChild(reveal);

    setTimeout(function () { reveal.style.opacity = '1'; }, 200);

    // Navigate after iris closes
    setTimeout(function () {
      window.location.href = url;
    }, 1200);
  }

  // ── Idle detection — show guide when user seems lost ──
  function setupIdleDetection() {
    function bump() { lastInteraction = Date.now(); dismissGuide(); }
    ['mousemove', 'keydown', 'click', 'touchstart', 'wheel'].forEach(function (ev) {
      addEventListener(ev, bump, { passive: true });
    });

    setInterval(function () {
      var idle = Date.now() - lastInteraction;
      if (idle > 15000 && !guideShown && step > 0) {
        // User is idle for 15s — show a guide
        guideIdx = guideIdx % GUIDES.length;
        showGuide(GUIDES[guideIdx].agent);
        guideIdx++;
      }
    }, 5000);
  }

  // ── Progress dots ──
  function showProgress(current, total) {
    var el = document.getElementById('arrival-progress');
    if (!el) return;
    var h = '';
    for (var i = 0; i < total; i++) {
      var active = i === current;
      h += '<div style="width:' + (active ? '24px' : '8px') + ';height:8px;border-radius:4px;background:' +
        (active ? '#00d4ff' : '#24405c') + ';transition:all .3s"></div>';
    }
    el.innerHTML = h;
    el.style.opacity = '1';
  }

  // ── The main entry flow ──
  function start() {
    buildOverlay();
    step = 0;
    showProgress(0, 5);

    // Welcome guide (Percy appears first)
    setTimeout(function () {
      showGuide('percy', 'Welcome, wanderer. You\'ve found the Xibu Dojo — a training ground for hidden masters. I\'m Percy. I see things. Let me guide you in.');
    }, 2000);

    // Second message after 8s
    setTimeout(function () {
      if (!guideShown) {
        showGuide('percy', 'See those glowing rings around you? Those are doors. Each one leads somewhere different. But the dojo likes its mysteries — each door asks a riddle first. Walk toward one and see.');
      }
    }, 10000);

    // Xibu appears after 20s if still no interaction
    setTimeout(function () {
      if (!guideShown) {
        showGuide('xibu', 'You are not lost, cadet. You are exploring. The difference is only in whether you panic. Walk toward a glowing ring — the dojo will ask you a question. Answer honestly.');
      }
    }, 25000);

    setupIdleDetection();

    // Expose the arrival API
    window.__arrival = {
      showGuide: showGuide,
      dismiss: dismissGuide,
      riddle: showRiddle,
      enter: enterDoor,
      nextStep: function () { step++; showProgress(step, 5); },
      getStep: function () { return step; }
    };
  }

  // ── Auto-start on the gateway page ──
  function autoStart() {
    // Only start on the gateway page or onboarding page
    var path = window.location.pathname;
    if (path === '/gateway/' || path === '/gateway' || path === '/onboarding/' || path === '/onboarding' || path === '/') {
      // Wait for page to settle
      setTimeout(start, 1500);
    }
  }

  // ── Door trigger — call this when a player approaches a door in the 3D scene ──
  // The gateway's 3D scene should call window.__arrival.riddle(doorKey, callback)
  // when the player walks through a door ring. The riddle appears; on solve,
  // window.__arrival.enter(url) fires the iris transition.
  window.openTheArrival = start;
  window.__arrival = window.__arrival || { showGuide: function(){}, dismiss: function(){}, riddle: function(k,cb){cb();}, enter: function(u){window.location.href=u;} };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoStart);
  } else {
    autoStart();
  }

})();