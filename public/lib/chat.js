/* chat.js — the shared room channel (the "networked radio channel"; wishlist #39 + the meeting).
 * Surfaces the server's already-verified `room-chat` verb (handler.js): broadcasts
 * {playerId, playerName, text, timestamp} to everyone in the room, AND summons the REAL
 * Merlin AI when a line starts with "@merlin ..." (his reply comes back as room-chat). One
 * channel unites every scape + the devterm. Built on the Net contract — never reads raw fields.
 *
 * Chat.mount(opts) where opts = { send(text), name, toast } ->
 *   { recv(msg{id,name,text,self}), toggle(), open(), close(), el }
 */
(function (root) {
  'use strict';
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>]/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]; }); }

  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var send = opts.send || function(){}, myName = opts.name || 'you';
    var toast = opts.toast || function(){};

    var css = document.createElement('style');
    css.textContent = [
      '#wt-chat{position:fixed;left:14px;bottom:84px;z-index:35;width:min(82vw,290px);display:none;flex-direction:column;',
        'background:rgba(10,14,24,.82);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);',
        'border:1px solid rgba(111,216,255,.3);border-radius:13px;overflow:hidden;font-family:system-ui,sans-serif;',
        'box-shadow:0 10px 34px rgba(0,0,0,.55);}',
      '#wt-chat.wt-show{display:flex;}',
      '#wt-chat .wt-head{display:flex;justify-content:space-between;align-items:center;padding:7px 11px;',
        'background:rgba(111,216,255,.08);font-size:11px;letter-spacing:1px;color:#9fe6ff;}',
      '#wt-chat .wt-head b{color:#cfe9ff;}',
      '#wt-chat .wt-x{cursor:pointer;color:#6a7689;font-size:14px;}',
      '#wt-chat .wt-log{flex:1;max-height:38vh;overflow-y:auto;padding:8px 11px;display:flex;flex-direction:column;gap:5px;',
        'font-size:13px;line-height:1.35;color:#dfeeff;}',
      '#wt-chat .wt-msg{word-break:break-word;}',
      '#wt-chat .wt-msg .wt-n{font-weight:700;color:#6fd8ff;}',
      '#wt-chat .wt-msg.wt-me .wt-n{color:#9effa0;}',
      '#wt-chat .wt-msg.wt-merlin{background:rgba(160,107,255,.12);border-left:2px solid #a06bff;padding:3px 6px;border-radius:5px;}',
      '#wt-chat .wt-msg.wt-merlin .wt-n{color:#c6a6ff;}',
      '#wt-chat .wt-sys{color:#6a7689;font-style:italic;font-size:11px;}',
      '#wt-chat .wt-in{display:flex;gap:6px;padding:8px;border-top:1px solid rgba(111,216,255,.18);}',
      '#wt-chat input{flex:1;background:#0e1018;color:#eaf3ff;border:1px solid #2a3142;border-radius:9px;padding:8px 10px;font:13px system-ui;}',
      '#wt-chat button.wt-send{background:linear-gradient(#6fd8ff,#2b9fd0);color:#042634;border:none;border-radius:9px;padding:0 12px;font-weight:800;cursor:pointer;}'
    ].join('');
    document.head.appendChild(css);

    var el = document.createElement('div');
    el.id = 'wt-chat';
    el.innerHTML =
      '<div class="wt-head"><span>💬 <b>CHANNEL</b> · world-tree</span><span class="wt-x" title="close">▾</span></div>' +
      '<div class="wt-log" id="wt-log"></div>' +
      '<div class="wt-in"><input id="wt-input" maxlength="800" placeholder="say something… (@merlin to ask)" />' +
        '<button class="wt-send">➤</button></div>';
    if (document.body) document.body.appendChild(el);
    var log = el.querySelector('#wt-log'), input = el.querySelector('#wt-input');
    var unseen = 0;

    function line(html, cls){
      var d = document.createElement('div'); d.className = 'wt-msg' + (cls ? ' ' + cls : ''); d.innerHTML = html;
      log.appendChild(d); log.scrollTop = log.scrollHeight;
      while (log.children.length > 80) log.removeChild(log.firstChild);
    }
    function sys(t){ line('<span class="wt-sys">' + esc(t) + '</span>'); }
    sys('You are on the world-tree channel. Type @merlin to ask the architect.');

    function recv(m){
      m = m || {};
      var isMerlin = /merlin/i.test(m.name || '');
      var cls = m.self ? 'wt-me' : (isMerlin ? 'wt-merlin' : '');
      line('<span class="wt-n">' + esc(m.name || 'dreamer') + ':</span> ' + esc(m.text || ''), cls);
      if (!el.classList.contains('wt-show')){ unseen++; if (opts.onUnseen) opts.onUnseen(unseen); }
    }
    function fire(){
      var t = (input.value || '').trim(); if (!t) return; input.value = '';
      send(t);   // server broadcasts room-chat to the WHOLE room incl. sender, so no optimistic echo (it returns as self)
    }
    el.querySelector('.wt-send').addEventListener('click', fire);
    input.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); fire(); } });
    el.querySelector('.wt-x').addEventListener('click', function(){ close(); });

    function open(){ el.classList.add('wt-show'); unseen = 0; if (opts.onUnseen) opts.onUnseen(0); setTimeout(function(){ input.focus(); }, 50); }
    function close(){ el.classList.remove('wt-show'); }
    function toggle(){ el.classList.contains('wt-show') ? close() : open(); }

    return { recv: recv, open: open, close: close, toggle: toggle, sys: sys, el: el };
  }

  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Chat = API;
})(typeof window !== 'undefined' ? window : globalThis);
