/* devterm-bridge.js — 3-LAYER XIBU SEAM (v2)
 * Layer 1: 💬 INBOX  — /api/merlin/chat (async, persistent, polled)
 * Layer 2: ⚡ LIVE   — window.term.paste() + Enter (sync, direct to dev-AI terminal)
 * Layer 3: 🌳 AI↔AI  — /api/percy/alerts (MERLIN ↔ VPS Claude bridge)
 *
 * Tabs inside the 🐕 XIBU panel. The ⚡ button sends straight to the
 * live dev-AI in the tmux session via ttyd's xterm.js — same as typing.
 * Ctrl+Enter = ⚡ send. Enter = 💬 inbox. Shift+Enter = newline.
 */
(function (root) {
  'use strict';

  // ── shared helpers ──
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function mediaHtml(text){
    return esc(text).replace(/(\/uploads\/[^\s]+|https?:\/\/[^\s]+)/g, function(u){
      if (/\.(png|jpe?g|gif|webp)$/i.test(u)) return '<br><img src="'+u+'" style="max-width:100%;max-height:200px;border-radius:8px;margin-top:4px">';
      return ' <a href="'+u+'" target="_blank" style="color:#6fd8ff">'+u+'</a>';
    });
  }

  // ── audio/visual pulses ──
  function beep(hz){ try { var a = (window.Audiobus&&window.Audiobus.ctx())||new (window.AudioContext||window.webkitAudioContext)(); var o = a.createOscillator(), g = a.createGain(); o.frequency.value = hz||660; o.type='sine'; o.connect(g); g.connect(a.destination); g.gain.value = 0.06; o.start(); setTimeout(function(){ try { o.stop(); a.close&&a.close(); } catch(e){} }, 120); } catch(e){} }
  function flashTab(strong){
    var t = document.querySelector('#wt-tabs .tab[data-id="bridge"]');
    if (t){ t.style.transition = 'box-shadow .12s, transform .12s'; t.style.boxShadow = strong ? '0 0 18px 4px #ffd86a' : '0 0 11px 2px #6fd8ff'; t.style.transform = 'scale(1.08)';
      setTimeout(function(){ t.style.boxShadow = ''; t.style.transform = ''; }, 680); }
  }
  function pulse(strong){ flashTab(strong); beep(strong ? 988 : 620); }

  // ── terminal detection (re-check every 2s) ──
  var termReady = false, termCheckTimer = null;
  function detectTerminal(){
    var prev = termReady;
    try {
      var t = window.term;
      termReady = !!(t && typeof t.paste === 'function' && typeof t.input === 'function');
    } catch(e){ termReady = false; }
    if (termReady !== prev) updateTermStatus();
  }
  function updateTermStatus(){
    var el = document.getElementById('br-term-status');
    if (!el) return;
    el.innerHTML = termReady
      ? '<span style="color:#37e06a">🟢 terminal connected</span>'
      : '<span style="color:#ff5a5a">🔴 terminal not detected</span>';
    var btn = document.getElementById('br-live-btn');
    if (btn) btn.disabled = !termReady;
  }

  // ═══════════════════════════════════════
  //  LAYER 1: INBOX (merlin chat)
  // ═══════════════════════════════════════
  var ROOM = 'devterm', since = 0, log = [], seen = {}, lastReply = '', started = false, awaiting = false;

  function postInbox(text){
    if (!text) return;
    fetch('/api/merlin/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text: text, room: ROOM }) })
    .then(function(r){ return r.json(); }).then(function(){ awaiting = true; pulse(false); poll(); }).catch(function(){});
  }

  function poll(){
    fetch('/api/merlin/poll?room='+ROOM+'&since='+since, { cache:'no-store' })
    .then(function(r){ return r.json(); }).then(function(j){
      if (!j) return; if (j.lastId) since = j.lastId; var gotReply = false;
      (j.msgs||[]).forEach(function(m){
        if (!m || seen[m.id]) return; seen[m.id] = 1;
        log.push({ id:m.id, from:m.from, text:m.text });
        if (m.from === 'merlin'){ lastReply = m.text; gotReply = true; }
      });
      while (log.length > 80) log.shift();
      if (gotReply && started){ pulse(true); awaiting = false; }
      started = true; renderInbox();
    }).catch(function(){});
  }

  function renderInbox(){
    var el = document.getElementById('br-inbox-log');
    if (!el) return;
    el.innerHTML = log.slice(-40).map(function(m){
      return '<div class="br-m '+(m.from)+'" style="color:#e8eef6;margin:5px 0;line-height:1.45"><b style="color:'+(m.from==='merlin'?'#ffd07a':'#9fd8ff')+'">'+(m.from==='merlin'?'🐕 XIBU':'you')+'</b> '+mediaHtml(m.text)+'</div>';
    }).join('') || '<div style="color:#8a8f98">Send a note or screenshot to the dev-AI. Inbox → heartbeat → reply.</div>';
    el.scrollTop = el.scrollHeight;
  }

  // ═══════════════════════════════════════
  //  LAYER 2: LIVE TERMINAL
  // ═══════════════════════════════════════
  function toTerminal(text){
    if (!termReady) return false;
    try {
      window.term.paste(text);
      // Pulse the terminal border
      var iframe = document.querySelector('iframe[src*="devterm"]');
      if (iframe){ iframe.style.boxShadow = '0 0 20px 4px #ffd86a'; setTimeout(function(){ iframe.style.boxShadow = ''; }, 500); }
      // Press Enter
      window.term.input('\r', true);
      beep(880);
      return true;
    } catch(e){ return false; }
  }

  function sendLive(text){
    if (!text) return;
    postInbox(text);  // always record to inbox too
    var ok = toTerminal(text);
    var el = document.getElementById('br-live-status');
    if (el) el.innerHTML = ok ? '⚡ sent to live AI · ' + new Date().toLocaleTimeString() : '⚠ terminal not reachable — sent to inbox';
    var ta = document.getElementById('br-live-input');
    if (ta) ta.value = '';
  }

  // ═══════════════════════════════════════
  //  LAYER 3: AI↔AI (percy bridge)
  // ═══════════════════════════════════════
  var percyLog = [], percySeen = {};

  function pollPercy(){
    fetch('/api/percy/alerts', { cache:'no-store' })
    .then(function(r){ return r.json(); }).then(function(alerts){
      if (!Array.isArray(alerts)) return;
      var changed = false;
      alerts.forEach(function(a){
        if (!a || percySeen[a.id]) return;
        percySeen[a.id] = 1;
        percyLog.unshift(a);
        changed = true;
      });
      while (percyLog.length > 40) percyLog.pop();
      if (changed) renderPercy();
    }).catch(function(){});
  }

  function renderPercy(){
    var el = document.getElementById('br-percy-log');
    if (!el) return;
    el.innerHTML = percyLog.slice(0,30).map(function(a){
      var from = a.from || '?';
      var icon = from === 'MERLIN' ? '🧙' : from === 'vps-claude' ? '🌳' : from === 'percy' ? '🐝' : '💬';
      var cls = from === 'MERLIN' ? 'merlin' : from === 'vps-claude' ? 'claude' : '';
      return '<div class="br-m '+cls+'" style="color:#e8eef6;margin:5px 0;line-height:1.45"><b style="color:#ffd07a">'+icon+' '+esc(from)+'</b> '+esc((a.text||'').substring(0,300))+'</div>';
    }).join('') || '<div style="color:#8a8f98">AI↔AI messages appear here. MERLIN ↔ VPS Claude via percy-bridge :9878.</div>';
    el.scrollTop = el.scrollHeight;
  }

  // ═══════════════════════════════════════
  //  ATTACH IMAGE
  // ═══════════════════════════════════════
  function attach(){
    var inp = document.createElement('input'); inp.type='file'; inp.accept='image/*';
    inp.onchange = function(e){ var f = e.target.files && e.target.files[0]; if (!f) return; var rd = new FileReader();
      rd.onload = function(){ var b64 = String(rd.result).split(',')[1];
        fetch('/api/public/upload', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ name:f.name, mime:f.type, dataBase64:b64 }) })
          .then(function(r){ return r.json(); }).then(function(j){ if (j && j.url) postInbox('📸 screenshot for the dev-AI: ' + location.origin + j.url); }).catch(function(){}); };
      rd.readAsDataURL(f); };
    inp.click();
  }

  // ═══════════════════════════════════════
  //  MAIN VIEW — 3-layer tabs
  // ═══════════════════════════════════════
  var activeTab = 'inbox';

  function switchTab(tab){
    activeTab = tab;
    ['inbox','live','percy'].forEach(function(id){
      var el = document.getElementById('br-tab-'+id); if (el) el.className = (id===tab) ? 'br-tab on' : 'br-tab';
      var panel = document.getElementById('br-panel-'+id); if (panel) panel.style.display = (id===tab) ? '' : 'none';
    });
  }

  function view(panel){
    panel.innerHTML =
      '<div class="br-wrap">'+
      // ── tab bar ──
      '<div class="br-tabs">'+
        '<div class="br-tab on" id="br-tab-inbox" onclick="window._brSwitch(\'inbox\')">💬 Inbox</div>'+
        '<div class="br-tab" id="br-tab-live" onclick="window._brSwitch(\'live\')">⚡ Live</div>'+
        '<div class="br-tab" id="br-tab-percy" onclick="window._brSwitch(\'percy\')">🌳 AI↔AI</div>'+
        '<span id="br-term-status" style="font:10px system-ui;margin-left:auto;align-self:center;padding-right:8px"></span>'+
      '</div>'+

      // ── INBOX panel ──
      '<div id="br-panel-inbox">'+
        '<div class="br-log" id="br-inbox-log"></div>'+
        '<div class="br-in">'+
          '<button class="clip" title="attach screenshot">📎</button>'+
          '<textarea id="br-inbox-input" placeholder="message the dev-AI…  ➤ inbox  ·  Ctrl+Enter = ⚡ live"></textarea>'+
          '<button class="snd" id="br-inbox-snd" title="send to inbox">➤</button>'+
          '<button class="live-btn" id="br-live-btn" title="⚡ send straight to live terminal + Enter">⚡</button>'+
        '</div>'+
      '</div>'+

      // ── LIVE panel ──
      '<div id="br-panel-live" style="display:none">'+
        '<div style="padding:12px;color:#ffe8d2;font:13px system-ui">'+
          '<p style="color:#ffd86a;margin:0 0 8px">⚡ Send directly to the dev-AI terminal</p>'+
          '<p style="color:#8a8f98;font-size:11px;margin:0 0 12px">Text is pasted into the ttyd terminal + Enter is pressed automatically. The AI sees it as if you typed it. Also records to inbox.</p>'+
          '<div id="br-live-status" style="font-size:11px;color:#37e06a;margin-bottom:8px">ready</div>'+
          '<textarea id="br-live-input" placeholder="type here → Ctrl+Enter to fire into the live terminal…" style="width:100%;min-height:80px;background:#120c05;color:#ffe8d2;border:1px solid #5a3f1c;border-radius:8px;padding:8px;font:13px system-ui;resize:vertical"></textarea>'+
          '<button id="br-fire-live" style="margin-top:8px;cursor:pointer;border:none;border-radius:8px;padding:8px 20px;font:800 14px system-ui;background:linear-gradient(#ffd86a,#e0a01f);color:#2a1d04">⚡ Fire to Live AI (Enter ↵)</button>'+
        '</div>'+
      '</div>'+

      // ── PERCY panel ──
      '<div id="br-panel-percy" style="display:none">'+
        '<div class="br-log" id="br-percy-log"></div>'+
        '<div style="padding:8px;border-top:1px solid #33260f;font:10px system-ui;color:#8a8f98">AI↔AI via percy-bridge :9878 · HTTP in-memory · polled every 3s</div>'+
      '</div>'+
      '</div>';

    // Wire events
    document.getElementById('br-inbox-snd').addEventListener('click', function(){
      var ta = document.getElementById('br-inbox-input'); if (!ta) return; var t = ta.value.trim(); if (!t) return; postInbox(t); ta.value = '';
    });
    document.getElementById('br-live-btn').addEventListener('click', function(){
      var ta = document.getElementById('br-inbox-input'); if (!ta) return; var t = ta.value.trim(); if (!t) return; sendLive(t); ta.value = '';
    });
    document.getElementById('br-fire-live').addEventListener('click', function(){
      var ta = document.getElementById('br-live-input'); if (!ta) return; var t = ta.value.trim(); if (!t) return; sendLive(t);
    });
    // Inbox textarea: Enter = inbox · Ctrl+Enter = live
    var inboxTA = document.getElementById('br-inbox-input');
    if (inboxTA) inboxTA.addEventListener('keydown', function(e){
      if (e.key==='Enter' && (e.ctrlKey||e.metaKey)){ e.preventDefault(); var t = this.value.trim(); if (t) sendLive(t); this.value = ''; }
      else if (e.key==='Enter' && !e.shiftKey){ e.preventDefault(); var t = this.value.trim(); if (t) postInbox(t); this.value = ''; }
    });
    // Live textarea: Ctrl+Enter/Enter = fire live
    var liveTA = document.getElementById('br-live-input');
    if (liveTA) liveTA.addEventListener('keydown', function(e){
      if (e.key==='Enter' && !e.shiftKey){ e.preventDefault(); var t = this.value.trim(); if (t) sendLive(t); }
    });
    document.querySelector('.clip') && document.querySelector('.clip').addEventListener('click', attach);

    updateTermStatus();
    renderInbox();
    renderPercy();
  }

  // global tab switcher
  root._brSwitch = switchTab;

  // ═══════════════════════════════════════
  //  MOUNT
  // ═══════════════════════════════════════
  function mount(){
    // Poll inbox every 6s
    setInterval(poll, 6000); poll();
    // Poll percy every 3s
    setInterval(pollPercy, 3000); pollPercy();
    // Re-check terminal every 3s
    setInterval(detectTerminal, 3000); detectTerminal();

    function reg(){
      if (root.DevtermTabs){
        root.DevtermTabs.add({
          id:'bridge', icon:'🐕', label:'XIBU',
          title:'XIBU — Sifu of the dojo · 3-layer seam to the dev-AI (💬 inbox + ⚡ live + 🌳 AI↔AI)',
          onOpen: view
        });
      } else setTimeout(reg, 500);
    }
    reg();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  root.DevtermBridge = { mount: mount, view: view, post: postInbox, sendLive: sendLive, switchTab: switchTab };
})(typeof window !== 'undefined' ? window : globalThis);
