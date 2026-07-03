/* devterm-bridge.js — WS(bridge) of the Wizard Scroll (plan 43): the two-way seam to the dev-AI.
 * A 🔮 class on the scroll that widens the terminal seam: post a message (or attach a screenshot/
 * image) from the browser -> it lands in the merlin-inbox (/api/merlin/chat, room 'devterm'); the
 * dev-AI reads it (in a session, or surfaced by the 20-min heartbeat) and replies via
 * /api/merlin/respond; this panel polls /api/merlin/poll and shows the reply. Async, safe (no
 * autonomous root-shell daemon) — user -> AI -> user. Distinct from quick in-world @merlin: this is
 * the channel to the DEV AI with the codebase + memory.
 *
 * Pure helpers unanswered / esc are node-testable: `node devterm-bridge.js`.
 */
(function (root) {
  'use strict';

  // pure: how many user messages are awaiting a reply (from:'user' after the last from:'merlin')
  function unanswered(msgs){
    if (!msgs || !msgs.length) return 0;
    var lastMerlin = -1;
    for (var i = 0; i < msgs.length; i++) if (msgs[i] && msgs[i].from === 'merlin') lastMerlin = i;
    var n = 0; for (var j = lastMerlin + 1; j < msgs.length; j++) if (msgs[j] && msgs[j].from === 'user') n++;
    return n;
  }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function mediaHtml(text){
    return esc(text).replace(/(\/uploads\/[^\s]+|https?:\/\/[^\s]+)/g, function(u){
      if (/\.(png|jpe?g|gif|webp)$/i.test(u)) return '<br><img src="'+u+'" style="max-width:100%;max-height:200px;border-radius:8px;margin-top:4px">';
      return ' <a href="'+u+'" target="_blank" style="color:#6fd8ff">'+u+'</a>';
    });
  }

  if (typeof document === 'undefined') {
    var API0 = { unanswered: unanswered, esc: esc, mediaHtml: mediaHtml };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(unanswered([]), 0);
      assert.strictEqual(unanswered([{from:'user'},{from:'user'}]), 2);          // none answered yet
      assert.strictEqual(unanswered([{from:'user'},{from:'merlin'}]), 0);        // answered
      assert.strictEqual(unanswered([{from:'user'},{from:'merlin'},{from:'user'}]), 1); // one new since reply
      assert.strictEqual(esc('<a>&'), '&lt;a&gt;&amp;');
      assert.ok(mediaHtml('see /uploads/x.png').indexOf('<img') >= 0);
      console.log('devterm-bridge self-test: 6/6 OK');
    }
    return;
  }

  var ROOM = 'devterm', since = 0, log = [], seen = {}, bodyEl = null, lastReply = '', started = false;
  // ── the "remote enter" pulse — both ends of the seam light up when a message crosses ──
  function beep(hz){ try { var a = new (window.AudioContext||window.webkitAudioContext)(); var o = a.createOscillator(), g = a.createGain(); o.frequency.value = hz||660; o.type='sine'; o.connect(g); g.connect(a.destination); g.gain.value = 0.06; o.start(); setTimeout(function(){ try { o.stop(); a.close&&a.close(); } catch(e){} }, 120); } catch(e){} }
  function flashTab(strong){
    var t = document.querySelector('#wt-tabs .tab[data-id="bridge"]');   // the 🔮 tab in the top menu (felt even if the panel is closed)
    if (t){ t.style.transition = 'box-shadow .12s, transform .12s'; t.style.boxShadow = strong ? '0 0 18px 4px #ffd86a' : '0 0 11px 2px #6fd8ff'; t.style.transform = 'scale(1.08)';
      setTimeout(function(){ t.style.boxShadow = ''; t.style.transform = ''; }, 680); }
    if (bodyEl){ bodyEl.style.transition = 'box-shadow .12s'; bodyEl.style.boxShadow = strong ? 'inset 0 0 40px rgba(255,216,106,.35)' : 'inset 0 0 30px rgba(111,216,255,.25)'; setTimeout(function(){ bodyEl.style.boxShadow = ''; }, 680); }
  }
  function pulse(strong){ flashTab(strong); beep(strong ? 988 : 620); }   // send = soft blue blip · reply = gold "remote enter"
  function briefToast(m){ var t = document.getElementById('wt-br-toast'); if (!t){ t = document.createElement('div'); t.id='wt-br-toast'; t.style.cssText='position:fixed;top:44px;left:50%;transform:translateX(-50%);z-index:1000001;background:rgba(18,12,5,.97);border:1px solid #ffd86a;color:#ffe8d2;padding:6px 12px;border-radius:9px;font:12px system-ui;opacity:0;transition:.2s;pointer-events:none;'; document.body.appendChild(t); } t.textContent=m; t.style.opacity='1'; clearTimeout(t._x); t._x=setTimeout(function(){ t.style.opacity='0'; }, 1800); }

  // ── status indicator: ● live · ✓ sent · … thinking (awaiting reply) · ⏎ received ──
  var awaiting = false, statusEl = null;
  function setStatus(txt, color){ if (statusEl){ statusEl.textContent = txt; statusEl.style.color = color || '#37e06a'; } }
  // post -> inbox; no optimistic echo — poll() reflects it (with its real id) so nothing duplicates.
  // Then fire the real-time @merlin (/api/merlin/ask) for an INSTANT reply so "thinking" never hangs;
  // the reply is persisted via /respond (memory) and poll() renders it + pulses. (Instant reply is the
  // canned Merlin fallback until ANTHROPIC_API_KEY is set in .env, then it becomes real Claude.)
  function post(text){ if (!text) return; setStatus('✓ sent', '#ffb84d');
    fetch('/api/merlin/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text: text, room: ROOM }) })
    .then(function(r){ return r.json(); }).then(function(){ awaiting = true; setStatus('… thinking', '#ffd86a'); pulse(false); poll(); askMerlin(text); }).catch(function(){ setStatus('✗ send failed', '#ff5a5a'); }); }
  // the "instant relationship": type the text into the BACK terminal layer (ttyd's xterm) + hit Enter,
  // reaching the live dev-AI (the claude in tmux) directly — same as if you typed it there yourself
  // (you're already authed to the terminal; this injects nothing new, just your text + a return).
  function toTerminal(text){
    var t = window.term;
    if (!t || typeof t.paste !== 'function') return false;
    try { t.paste(text); if (typeof t.input === 'function') t.input('\r', true); return true; } catch(e){ return false; }
  }
  function askMerlin(text){
    if (/^📸/.test(text)) return;   // images go to the dev-AI to look at, not the text model
    fetch('/api/merlin/ask', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text: text, username: 'scroll' }) })
      .then(function(r){ return r.json(); }).then(function(j){ if (j && j.text){
        fetch('/api/merlin/respond', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text: j.text, room: ROOM }) }).then(function(){ poll(); }); } })
      .catch(function(){});
  }
  // MEMORY: since=0 on load backfills the FULL persisted conversation (your msgs + mine, incl. the
  // images/links) from the server inbox (merlin-inbox.json) — survives reload + other devices. Deduped by id.
  function poll(){ fetch('/api/merlin/poll?room='+ROOM+'&since='+since, { cache:'no-store' })
    .then(function(r){ return r.json(); }).then(function(j){ if (!j) return; if (j.lastId) since = j.lastId; var gotReply = false;
      (j.msgs||[]).forEach(function(m){ if (!m || seen[m.id]) return; seen[m.id] = 1; log.push({ id:m.id, from:m.from, text:m.text }); if (m.from === 'merlin'){ lastReply = m.text; gotReply = true; } });
      while (log.length > 80) log.shift();
      if (gotReply && started){ pulse(true); briefToast('⏎ dev-AI replied'); awaiting = false; setStatus('⏎ received', '#ffd86a'); setTimeout(function(){ if (!awaiting) setStatus('● live'); }, 1600); }   // remote-enter only on genuinely new replies, not the load backfill
      started = true; render(); }).catch(function(){}); }

  function attach(){
    var inp = document.createElement('input'); inp.type='file'; inp.accept='image/*';
    inp.onchange = function(e){ var f = e.target.files && e.target.files[0]; if (!f) return; var rd = new FileReader();
      rd.onload = function(){ var b64 = String(rd.result).split(',')[1];
        fetch('/api/public/upload', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ name:f.name, mime:f.type, dataBase64:b64 }) })
          .then(function(r){ return r.json(); }).then(function(j){ if (j && j.url) post('📸 screenshot for the dev-AI: ' + location.origin + j.url); }).catch(function(){}); };
      rd.readAsDataURL(f); };
    inp.click();
  }

  function render(){
    if (!bodyEl) return; var l = bodyEl.querySelector('.br-log'); if (!l) return;
    l.innerHTML = log.slice(-40).map(function(m){ return '<div class="br-m '+(m.from)+'"><b>'+(m.from==='merlin'?'🐕 XIBU':'you')+'</b> '+mediaHtml(m.text)+'</div>'; }).join('')
      || '<div style="color:#8a8f98">Send a note or a screenshot to the dev-AI. It lands in the inbox; the heartbeat surfaces it; the reply appears here.</div>';
    l.scrollTop = l.scrollHeight;
  }
  function view(panel){
    bodyEl = panel;
    panel.innerHTML =
      '<style>' +
      '.br-wrap{display:flex;flex-direction:column;height:100%;}' +
      '.br-log{flex:1;overflow:auto;padding:10px;font:13px system-ui;color:#ffe8d2;}' +
      '.br-m{padding:6px 9px;border-radius:9px;margin:3px 0;background:rgba(255,255,255,.03);}' +
      '.br-m.merlin{background:rgba(111,216,255,.10);} .br-m.user{background:rgba(255,184,77,.10);}' +
      '.br-m b{color:#e8c98c;}' +
      '.br-in{display:flex;gap:6px;padding:8px;border-top:1px solid #33260f;}' +
      '.br-in textarea{flex:1;background:#120c05;color:#ffe8d2;border:1px solid #5a3f1c;border-radius:8px;padding:8px;font:13px system-ui;resize:none;height:44px;}' +
      '.br-in button{cursor:pointer;border:none;border-radius:8px;padding:0 12px;font:800 14px system-ui;background:linear-gradient(#6fd8ff,#2b7fd0);color:#042634;}' +
      '.br-in .clip{background:#1a1207;color:#ffdcae;border:1px solid #5a3f1c;}' +
      '.br-bar{display:flex;gap:6px;padding:6px 8px 0;}' +
      '.br-bar button{cursor:pointer;font:700 11px system-ui;background:#1a1207;color:#ffdcae;border:1px solid #5a3f1c;border-radius:7px;padding:5px 8px;}' +
      '</style>' +
      '<div class="br-wrap"><div class="br-bar"><span class="br-status" style="font:700 11px system-ui;color:#37e06a;align-self:center;margin-right:auto">● live</span><button class="cp">⧉ copy last reply</button></div>' +
      '<div class="br-log"></div><div class="br-in">' +
      '<button class="clip" title="attach a screenshot/image for the AI">📎</button>' +
      '<textarea placeholder="message the dev-AI…  ➤ inbox+@merlin  ·  ⚡ straight to live-AI in the terminal"></textarea>' +
      '<button class="snd" title="send to inbox + instant @merlin reply">➤</button>' +
      '<button class="live" title="⚡ send straight to the LIVE dev-AI in the terminal (types it + Enter)" style="background:linear-gradient(#ffd86a,#e0a01f);color:#2a1d04">⚡</button></div></div>';
    statusEl = panel.querySelector('.br-status'); setStatus(awaiting ? '… thinking' : '● live', awaiting ? '#ffd86a' : '#37e06a');
    var ta = panel.querySelector('textarea');
    function fire(){ var t = ta.value.trim(); if (!t) return; post(t); ta.value=''; }
    function fireLive(){ var t = ta.value.trim(); if (!t) return; post(t);   // record it (inbox) too
      var ok = toTerminal(t); setStatus(ok ? '⚡ to live-AI' : '➤ inbox (terminal not reachable)', ok ? '#ffd86a' : '#ffb84d');
      briefToast(ok ? '⚡ sent straight to the live AI in the terminal' : 'terminal layer not reachable — sent to inbox'); ta.value=''; }
    panel.querySelector('.snd').addEventListener('click', fire);
    panel.querySelector('.live').addEventListener('click', fireLive);
    // Enter = inbox+@merlin · Shift+Enter = newline · Ctrl/Cmd+Enter = ⚡ straight to the live terminal-AI
    ta.addEventListener('keydown', function(e){ if (e.key==='Enter' && (e.ctrlKey||e.metaKey)){ e.preventDefault(); fireLive(); } else if (e.key==='Enter' && !e.shiftKey){ e.preventDefault(); fire(); } });
    panel.querySelector('.clip').addEventListener('click', attach);
    panel.querySelector('.cp').addEventListener('click', function(){ if (lastReply && navigator.clipboard) navigator.clipboard.writeText(lastReply).catch(function(){}); });
    render();
  }

  function mount(){
    setInterval(poll, 6000); poll();
    function reg(){ if (root.DevtermTabs){ root.DevtermTabs.add({ id:'bridge', icon:'🐕', label:'XIBU', title:'XIBU — Sifu of the dojo · the two-way seam to the dev-AI (inbox + heartbeat + wishing tree)', onOpen: view }); } else setTimeout(reg, 500); }
    reg();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  root.DevtermBridge = { mount: mount, view: view, post: post, unanswered: unanswered, esc: esc, mediaHtml: mediaHtml };
})(typeof window !== 'undefined' ? window : globalThis);
