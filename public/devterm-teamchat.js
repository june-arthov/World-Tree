/* devterm-teamchat.js — WS6 of the Wizard Scroll (plan 43): the TEAM CHAT (Crew class).
 * A real chat on the dev-scroll that rides the SAME world channel as every scape (room-chat on
 * world-tree-dojo) — so a message here reaches the Round Table and back: ONE team channel across the
 * whole world. @merlin works (same channel = the real AI). 📎 media (image/video/audio) uploads via
 * /api/public/upload and posts the URL, rendered inline — WhatsApp-like. Reuses net.js; no server change.
 * Registers itself as the 💬 Team tab (and fills the Crew tab) on DevtermTabs.
 *
 * Pure helpers pushCapped / esc / mediaHtml are node-testable: `node devterm-teamchat.js`.
 */
(function (root) {
  'use strict';

  function pushCapped(arr, item, cap){ arr.push(item); while (arr.length > (cap||50)) arr.shift(); return arr; }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  // render an in-message /uploads URL as inline media by extension; plain links otherwise
  function mediaHtml(text){
    return esc(text).replace(/(\/uploads\/[^\s]+|https?:\/\/[^\s]+)/g, function(u){
      if (/\.(png|jpe?g|gif|webp)$/i.test(u)) return '<br><img src="'+u+'" style="max-width:100%;max-height:180px;border-radius:8px;margin-top:4px">';
      if (/\.(mp4|webm|mov)$/i.test(u)) return '<br><video src="'+u+'" controls style="max-width:100%;max-height:200px;border-radius:8px;margin-top:4px"></video>';
      if (/\.(mp3|ogg|wav|m4a)$/i.test(u)) return '<br><audio src="'+u+'" controls style="width:100%;margin-top:4px"></audio>';
      return ' <a href="'+u+'" target="_blank" style="color:#6fd8ff">'+u+'</a>';
    });
  }

  if (typeof document === 'undefined') {
    var API0 = { pushCapped: pushCapped, esc: esc, mediaHtml: mediaHtml };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var a = []; pushCapped(a, 1, 3); pushCapped(a, 2, 3); pushCapped(a, 3, 3); pushCapped(a, 4, 3);
      assert.deepStrictEqual(a, [2,3,4]);                                  // capped ring
      assert.strictEqual(esc('<b>&"'), '&lt;b&gt;&amp;&quot;');            // escaped
      assert.ok(mediaHtml('see /uploads/x.png now').indexOf('<img') >= 0); // image inline
      assert.ok(mediaHtml('clip /uploads/x.mp4').indexOf('<video') >= 0);  // video inline
      assert.ok(mediaHtml('hi there').indexOf('<') < 0);                   // plain text untouched
      assert.ok(mediaHtml('go http://x.io/a').indexOf('<a ') >= 0);        // link
      console.log('devterm-teamchat self-test: 6/6 OK');
    }
    return;
  }

  var ws = null, myId = null, ready = false, msgs = [], bodyEl = null, retry = 0;
  var MYNAME = (function(){ try { var u = JSON.parse(localStorage.getItem('vps_user')||'{}'); if (u.name||u.email) return (u.name||u.email).split('@')[0]; } catch(e){}
    var n = localStorage.getItem('ff_name'); if (!n){ n = 'Dreamer-' + Math.floor(Math.random()*900+100); try { localStorage.setItem('ff_name', n); } catch(e){} } return n; })();

  function loadNet(cb){ if (root.Net) return cb(); var s = document.createElement('script'); s.src = '/farmforge/lib/net.js?v=3'; s.onload = cb; s.onerror = function(){}; document.head.appendChild(s); }
  function connect(){
    loadNet(function(){
      if (!root.Net) return;
      try { ws = new WebSocket((location.protocol==='https:'?'wss://':'ws://') + location.host); } catch(e){ return; }
      ws.onopen = function(){ ws.send(JSON.stringify(root.Net.buildAuth(localStorage.getItem('vps_token')))); };
      ws.onmessage = function(ev){ var d; try { d = JSON.parse(ev.data); } catch(e){ return; } var n = root.Net.parse(d);
        if (n.kind==='init'){ ready = true; retry = 0; ws.send(JSON.stringify(root.Net.buildJoin('world-tree-dojo', MYNAME))); }
        else if (n.kind==='joined'){ myId = n.self; }
        else if (n.kind==='chat'){ pushCapped(msgs, { name:n.name, text:n.text, self:n.id===myId }, 60); render(); } };
      ws.onclose = function(){ ready = false; if (retry < 6){ retry++; setTimeout(connect, 4000); } };
    });
  }
  function send(text){ if (!ready || !ws || ws.readyState!==1 || !text) return; ws.send(JSON.stringify(root.Net.buildChat(text))); }

  function uploadMedia(){
    var inp = document.createElement('input'); inp.type='file'; inp.accept='image/*,video/*,audio/*';
    inp.onchange = function(e){ var f = e.target.files && e.target.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function(){ var b64 = String(rd.result).split(',')[1];
        fetch('/api/public/upload', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ name:f.name, mime:f.type, dataBase64:b64 }) })
          .then(function(r){ return r.json(); }).then(function(j){ if (j && j.url) send('📎 ' + location.origin + j.url); }).catch(function(){}); };
      rd.readAsDataURL(f); };
    inp.click();
  }

  function render(){
    if (!bodyEl) return;
    bodyEl.querySelector('.tc-log').innerHTML = msgs.map(function(m){
      return '<div class="tc-m'+(m.self?' me':'')+'"><b>'+esc(m.name||'dreamer')+'</b> '+mediaHtml(m.text)+'</div>';
    }).join('') || '<div style="color:#8a8f98">the team channel — say hi (or @merlin to ask the AI)</div>';
    var log = bodyEl.querySelector('.tc-log'); log.scrollTop = log.scrollHeight;
  }
  function view(panel){
    bodyEl = panel;
    panel.innerHTML =
      '<style>' +
      '.tc-wrap{display:flex;flex-direction:column;height:100%;}' +
      '.tc-log{flex:1;overflow:auto;padding:10px;font:13px system-ui;color:#ffe8d2;}' +
      '.tc-m{padding:5px 8px;border-radius:9px;margin:3px 0;background:rgba(255,255,255,.03);}' +
      '.tc-m.me{background:rgba(255,184,77,.12);}' +
      '.tc-m b{color:#e8c98c;}' +
      '.tc-in{display:flex;gap:6px;padding:8px;border-top:1px solid #33260f;}' +
      '.tc-in input{flex:1;background:#120c05;color:#ffe8d2;border:1px solid #5a3f1c;border-radius:8px;padding:9px;font:13px system-ui;}' +
      '.tc-in button{cursor:pointer;border:none;border-radius:8px;padding:0 12px;font:800 15px system-ui;background:linear-gradient(#ffb84d,#c86a1e);color:#241000;}' +
      '.tc-in .clip{background:#1a1207;color:#ffdcae;border:1px solid #5a3f1c;}' +
      '</style>' +
      '<div class="tc-wrap"><div class="tc-log"></div><div class="tc-in">' +
      '<button class="clip" title="attach media">📎</button>' +
      '<input type="text" placeholder="message the team… (@merlin to ask AI)" maxlength="800">' +
      '<button class="snd">➤</button></div></div>';
    var input = panel.querySelector('.tc-in input');
    function fire(){ var t = input.value.trim(); if (!t) return; send(t); input.value=''; }
    panel.querySelector('.snd').addEventListener('click', fire);
    input.addEventListener('keydown', function(e){ if (e.key==='Enter') fire(); });
    panel.querySelector('.clip').addEventListener('click', uploadMedia);
    render();
  }

  function mount(){
    connect();
    // register as a 💬 Team tab (and refresh the Crew tab) if the top-menu is present
    function reg(){ if (root.DevtermTabs){ root.DevtermTabs.add({ id:'team', icon:'💬', label:'Team', title:'team chat — the world channel (+@merlin, 📎 media)', onOpen: view }); } else setTimeout(reg, 500); }
    reg();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  root.DevtermTeamChat = { mount: mount, view: view, send: send, pushCapped: pushCapped, esc: esc, mediaHtml: mediaHtml };
})(typeof window !== 'undefined' ? window : globalThis);
