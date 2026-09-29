// ava-bubbles.js — 🗨 clickable speech bubbles for the Ava scout bots (dreamfield1 + anywhere).
//
// A bubble floats above a bot. CLICK it to open a text box and talk back in realtime; the bot
// answers via /api/bot/ask in its OWN voice (name + soul/telos + the grounded brain), and the
// wish: / quest: / rnd: verbs become real, durable work.
//
// Drop-in (after the scene loads):
//     window.AvaBubbles.bind('Perseus', mesh);   // a THREE.Object3D — we project its world pos
//     window.AvaBubbles.bind('Ava', function(){ return {x,y}; });  // or your own screen-pos fn
//     window.AvaBubbles.say('Ava', 'the flock is awake', 6000);    // one-off bubble, no click
//     window.AvaBubbles.ask('Ava', 'wish: light the eastern beacon');  // talk programmatically

(function () {
  'use strict';
  var layer = null, bots = {}, activeChat = null;

  function build() {
    if (document.getElementById('ava-bubble-layer')) return;
    layer = document.createElement('div');
    layer.id = 'ava-bubble-layer';
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99990;';
    document.body.appendChild(layer);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function bind(scoutName, posFn) {
    build();
    if (bots[scoutName]) { if (posFn) bots[scoutName].pos = posFn; return bots[scoutName]; }
    var b = document.createElement('div');
    b.className = 'ava-bubble';
    b.style.cssText = 'position:fixed;max-width:230px;padding:6px 10px;border-radius:12px;font-size:10px;line-height:1.4;font-family:monospace;' +
      'background:rgba(8,10,14,0.94);border:1px solid rgba(212,175,55,0.5);color:#e8e6dd;cursor:pointer;pointer-events:auto;' +
      'opacity:0;transition:opacity 0.3s;box-shadow:0 2px 12px rgba(0,0,0,0.5);display:none;white-space:pre-wrap;';
    b.title = 'click to talk';
    b.addEventListener('click', function (e) { e.stopPropagation(); openChat(scoutName); });
    layer.appendChild(b);
    bots[scoutName] = { el: b, pos: posFn, timer: null };
    return bots[scoutName];
  }

  function say(scoutName, text, dur) {
    var bot = bind(scoutName);
    bot.el.textContent = scoutName + ' — ' + text;
    bot.el.style.display = 'block';
    bot.el.style.opacity = '1';
    clearTimeout(bot.timer);
    if (dur !== 0) bot.timer = setTimeout(function () { bot.el.style.opacity = '0'; setTimeout(function () { bot.el.style.display = 'none'; }, 300); }, dur || 6000);
  }

  function screenPos(bot) {
    if (!bot.pos) return null;
    var p = bot.pos;
    if (p && p.isObject3D) {                              // a THREE.Object3D (Group/Mesh) — world pos → project
      var cam = window.camera || window.builderCamera;
      if (!cam) return null;
      var V = p.position && p.position.constructor;        // THREE.Vector3 (get a fresh one)
      if (!V) return null;
      var v = p.getWorldPosition(new V());
      v.y += 1.8;                                          // above the mesh
      var pr = v.project(cam);
      if (pr.z > 1 || pr.z < 0) return null;               // behind the camera
      return { x: (pr.x * 0.5 + 0.5) * innerWidth, y: (-pr.y * 0.5 + 0.5) * innerHeight };
    }
    if (p && typeof p.project === 'function') {            // a THREE.Vector3 — project it
      var cam = window.camera || window.builderCamera;
      if (!cam) return null;
      var v = p.clone(); v.y += 1.8;                       // above the mesh
      var pr = v.project(cam);
      if (pr.z > 1 || pr.z < 0) return null;               // behind the camera
      return { x: (pr.x * 0.5 + 0.5) * innerWidth, y: (-pr.y * 0.5 + 0.5) * innerHeight };
    }
    if (typeof p === 'function') return p();               // caller's own projection
    return p;                                              // a literal {x,y}
  }

  function updatePositions() {
    for (var id in bots) {
      var bot = bots[id];
      if (bot.el.style.display === 'none') continue;
      var sp = screenPos(bot);
      if (!sp) { bot.el.style.opacity = '0'; continue; }
      bot.el.style.left = sp.x + 'px';
      bot.el.style.top = sp.y + 'px';
      bot.el.style.transform = 'translate(-50%,-100%)';
    }
  }

  function openChat(scoutName) {
    if (!bots[scoutName]) return;
    closeChat();
    activeChat = scoutName;
    var box = document.createElement('div');
    box.id = 'ava-chat-box';
    box.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:99995;pointer-events:auto;' +
      'background:rgba(8,10,14,0.97);border:1px solid rgba(212,175,55,0.5);border-radius:12px;padding:10px;width:min(92vw,420px);font-family:monospace;';
    box.innerHTML = '<div style="color:#d4af37;font-size:11px;margin-bottom:6px;">talk to <b>' + esc(scoutName) + '</b> <span style="color:#666;font-size:9px;">(wish: / quest: / rnd:)</span></div>' +
      '<input id="ava-chat-input" style="width:100%;box-sizing:border-box;background:#0c0f16;border:1px solid rgba(255,255,255,0.1);border-radius:8px;color:#e8e6dd;padding:8px;font-family:monospace;font-size:12px;" placeholder="say something…">' +
      '<div style="text-align:right;margin-top:6px;"><button id="ava-chat-send" style="background:#d4af37;color:#111;border:none;border-radius:8px;padding:6px 14px;font-family:monospace;cursor:pointer;">send</button></div>';
    document.body.appendChild(box);
    var input = document.getElementById('ava-chat-input');
    input.focus();
    function send() {
      var t = input.value.trim(); if (!t) return;
      input.value = ''; input.placeholder = '…';
      ask(scoutName, t);
    }
    document.getElementById('ava-chat-send').addEventListener('click', send);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });
  }

  function closeChat() {
    var box = document.getElementById('ava-chat-box'); if (box) box.remove();
    activeChat = null;
  }

  async function ask(scoutName, text) {
    bind(scoutName);
    say(scoutName, text, 4000);   // echo the traveler's words
    try {
      var r = await fetch('/api/bot/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to: scoutName, from: 'dreamer', text: text }) });
      var j = await r.json();
      if (j.reply) say(scoutName, j.reply, 10000);
      if (j.actions && j.actions.length) j.actions.forEach(function (a) {
        if (a.type === 'wish') say(scoutName, '🌱 wish planted', 5000);
        else if (a.type === 'quest') say(scoutName, '⭐ quest woven', 5000);
        else if (a.type === 'rnd') say(scoutName, '📝 noted to R&D', 5000);
      });
    } catch (e) { say(scoutName, '(the star is quiet)', 4000); }
  }

  document.addEventListener('click', function (e) {
    if (activeChat && e.target.id !== 'ava-chat-input' && e.target.id !== 'ava-chat-send') closeChat();
  });

  setInterval(updatePositions, 100);

  window.AvaBubbles = { bind: bind, say: say, ask: ask };
  console.log('[ava-bubbles] clickable speech bubbles ready — AvaBubbles.bind(name, meshOrPosFn)');
})();
