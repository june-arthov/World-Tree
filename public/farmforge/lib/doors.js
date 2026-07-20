/* doors.js — the World-Doors bridge: ONE consistent way to travel between every scape,
 * mounted in every scape (THE FOLD / world-doors-unification — make the islands one world).
 * Because all scapes join the same room (world-tree-dojo), each client already receives
 * peers from every scape tagged by their scene (animState). So this also shows LIVE
 * cross-scape population — "how many dreamers are inside each world" (the open-sky north-star).
 *   Doors.mount({ current, peers():map, toast })
 *     current = this scape's key (e.g. 'ballroom')
 *     peers   = fn -> the peers map; each peer has .scene (its scape) — used for live counts
 */
(function (root) {
  'use strict';
  var WORLDS = [
    { key:'egg',            url:'/egg',            label:'🥚 Eggshell' },
    { key:'dojo',           url:'/dojo/',          label:'🥋 Dojo' },
    { key:'ballroom',       url:'/ballroom',       label:'💃 Ballroom' },
    { key:'kindness',       url:'/kindness/',      label:'🌸 Kindness Garden' },
    { key:'palace',         url:'/palace/',        label:'📜 Memory Palace' },
    { key:'farmforge',      url:'/farm',           label:'🝔 FarmForge' },
    { key:'dreamballforge', url:'/dreamballforge', label:'🔮 DreamballForge' },
    { key:'ballroomdevterm',url:'/ballroomdevterm', label:'🖥 DevTerm Cockpit' },
    { key:'starseed',       url:'/starseed',       label:'🌟 Star Seed' },
    { key:'soundgarden',    url:'/soundgarden',    label:'🌻 Soundgarden' },
    { key:'dongiverse',     url:'/dingdong/dongiverse-scene.html', label:'🌀 Dongiverse' },
    { key:'dingaverse',     url:'/dingdong/dingaverse-scene.html', label:'🛸 Dingaverse' },
    { key:'start',          url:'/start',          label:'✦ All Worlds' }
  ];

  // control prefixes piggybacked on room-chat (invisible U+2063 sentinel; explicit so the
  // staging /lobby and the in-scape doors agree byte-for-byte on summon/follow/ready).
  var Z = String.fromCharCode(0x2063);
  var FOLLOW = Z+'wtfollow'+Z, SUMMON = Z+'wtsummon'+Z, READYCK = Z+'wtreadyck'+Z, READY = Z+'wtready'+Z;
  var CONSOLE = Z+'wtconsole'+Z;   // "open the in-scene console for everyone" (DTD2)
  var DRIVER = Z+'wtdriver'+Z;     // "I'm driving the shared tmux console" (DTD3)

  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var current = opts.current || '';
    var peers = opts.peers || function(){ return {}; };
    var toast = opts.toast || function(){};
    var send = opts.send || null;          // room-chat sender (for "move together")
    var myName = opts.name || 'a dreamer';
    var bringEveryone = false, busy = false;
    function labelFor(key){ for (var i=0;i<WORLDS.length;i++){ if (WORLDS[i].key===key) return WORLDS[i].label; } return key; }

    var css = document.createElement('style');
    css.textContent = [
      '#wt-doors-b{position:fixed;right:110px;top:14px;z-index:46;cursor:pointer;background:linear-gradient(#a06bff,#6a3ad0);',
        'color:#fff;border:2px solid #d8bcff;border-radius:11px;font-size:14px;font-weight:800;padding:7px 11px;box-shadow:0 3px 0 #3a1e7a;}',
      '#wt-doors-b:active{transform:translateY(3px);box-shadow:0 0 0 #3a1e7a;}',
      '#wt-doors-p{position:fixed;right:14px;top:54px;z-index:46;display:none;width:min(86vw,300px);',
        'background:rgba(10,14,24,.95);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(160,107,255,.45);',
        'border-radius:13px;padding:11px;font-family:system-ui,sans-serif;color:#eaf3ff;box-shadow:0 14px 44px rgba(0,0,0,.6);}',
      '#wt-doors-p.show{display:block;}',
      '#wt-doors-p h4{margin:0 0 8px;font-size:12px;color:#c6a6ff;letter-spacing:1px;}',
      '#wt-doors-p .w{display:flex;align-items:center;gap:8px;padding:9px 8px;border-radius:9px;cursor:pointer;font-size:14px;border:1px solid transparent;}',
      '#wt-doors-p .w:active{background:rgba(160,107,255,.18);}',
      '#wt-doors-p .w.here{border-color:rgba(160,107,255,.5);background:rgba(160,107,255,.12);cursor:default;}',
      '#wt-doors-p .w .lbl{flex:1;}',
      '#wt-doors-p .w .pop{font-size:11px;color:#9effa0;min-width:42px;text-align:right;}',
      '#wt-doors-p .w .here-tag{font-size:10px;color:#c6a6ff;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'wt-doors-b'; btn.textContent = '🌀'; btn.title = 'travel between worlds';
    var panel = document.createElement('div'); panel.id = 'wt-doors-p';
    document.body.appendChild(btn); document.body.appendChild(panel);

    function counts(){
      var c = {}; var ps = peers() || {};
      for (var id in ps){ var s = ps[id] && ps[id].scene; if (s){ c[s] = (c[s]||0) + 1; } }
      c[current] = (c[current]||0) + 1;   // include self
      return c;
    }
    function go(url, key){
      if (busy) return; busy = true;
      if (bringEveryone && send && key){ try { send(FOLLOW + JSON.stringify({ url: url, scape: key, name: myName })); } catch(e){} toast('🫂 bringing everyone to ' + labelFor(key)); }
      else toast('🌀 traveling…');
      setTimeout(function(){ location.href = url; }, bringEveryone ? 550 : 300);   // let the follow signal flush
    }
    function render(){
      var c = counts();
      var html = '<h4>🌀 WORLDS — travel together</h4>';
      WORLDS.forEach(function(w){
        var here = w.key === current;
        var n = c[w.key];
        var pop = (typeof n === 'number') ? ('<span class="pop">👥 ' + n + '</span>') : (here ? '' : '<span class="pop" style="color:#6a7689">—</span>');
        html += '<div class="w'+(here?' here':'')+'" data-url="'+w.url+'" data-key="'+w.key+'" data-here="'+here+'">' +
          '<span class="lbl">'+w.label+'</span>' + pop +
          (here ? ' <span class="here-tag">you are here</span>' : '') + '</div>';
      });
      if (send) html += '<label style="display:flex;align-items:center;gap:7px;margin-top:9px;font-size:12px;color:#c6a6ff;cursor:pointer">' +
        '<input type="checkbox" id="wt-bring"'+(bringEveryone?' checked':'')+'/> 🫂 bring everyone with me</label>' +
        '<button id="wt-summon" style="width:100%;margin-top:9px;border:none;border-radius:9px;padding:10px;font-weight:800;cursor:pointer;background:linear-gradient(#ffd86a,#e0a01f);color:#2a1d04">📣 summon the team</button>' +
        '<button id="wt-readyck" style="width:100%;margin-top:6px;border:1px solid #2f3a4a;border-radius:9px;padding:9px;font-weight:700;cursor:pointer;background:#1b2230;color:#9effa0">🙋 start ready-check</button>' +
        '<button id="wt-console" style="width:100%;margin-top:6px;border:1px solid #2f3a4a;border-radius:9px;padding:9px;font-weight:700;cursor:pointer;background:#101820;color:#36e6ff">📟 open console for all</button>' +
        '<button id="wt-driver" style="width:100%;margin-top:6px;border:1px solid #2f3a4a;border-radius:9px;padding:8px;font-size:12px;cursor:pointer;background:#1a1020;color:#ffb86a">🕹 I\'m driving the console</button>';
      var sndOn = !(root.Chime && root.Chime.isMuted && root.Chime.isMuted());
      html += '<button id="wt-snd" style="width:100%;margin-top:6px;border:1px solid #2f3a4a;border-radius:9px;padding:8px;font-size:12px;cursor:pointer;background:#0e1018;color:#9fb0c8">' + (sndOn?'🔔 sounds on':'🔕 sounds off') + '</button>';
      panel.innerHTML = html;
      var bring = panel.querySelector('#wt-bring'); if (bring) bring.addEventListener('change', function(){ bringEveryone = bring.checked; });
      var sm = panel.querySelector('#wt-summon'); if (sm) sm.addEventListener('click', summon);
      var rc = panel.querySelector('#wt-readyck'); if (rc) rc.addEventListener('click', startReadyCheck);
      var cn = panel.querySelector('#wt-console'); if (cn) cn.addEventListener('click', consoleAll);
      var dv = panel.querySelector('#wt-driver'); if (dv) dv.addEventListener('click', claimDriver);
      var snd = panel.querySelector('#wt-snd'); if (snd) snd.addEventListener('click', function(){ if (root.Chime){ var m = !root.Chime.isMuted(); root.Chime.setMuted(m); if (!m) root.Chime.ping(); } render(); });
      Array.prototype.forEach.call(panel.querySelectorAll('.w'), function(el){
        el.addEventListener('click', function(){ if (el.dataset.here === 'true') return; go(el.dataset.url, el.dataset.key); });
      });
    }
    btn.addEventListener('click', function(){ var s = !panel.classList.contains('show'); panel.classList.toggle('show', s); if (s) render(); });
    var iv = setInterval(function(){ if (panel.classList.contains('show')) render(); }, 1500);

    // ── "move together": intercept a follow-control piggybacked on room-chat ──
    // The scape calls doors.onChat(msg) for every room-chat; returns true if it was a
    // control message (so the scape does NOT render it as chat). Shows a Follow banner.
    function summon(){
      var who = myName;
      if (send){ try { send(SUMMON + JSON.stringify({ name: who, scape: current })); } catch(e){} }
      if (root.Chime) root.Chime.summon();
      toast('📣 you called the team');
    }
    function openConsole(){ if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('wt-open-console')); }
    function consoleAll(){
      if (send){ try { send(CONSOLE + JSON.stringify({ name: myName })); } catch(e){} }
      openConsole(); if (root.Chime) root.Chime.ping(); toast('📟 console opened for everyone');
    }
    function claimDriver(){
      if (send){ try { send(DRIVER + JSON.stringify({ name: myName })); } catch(e){} }
      toast('🕹 you have the console — the shared screen is yours to drive');
    }
    // ── ready-check / roll-call (TA1) ──
    var readyBy = null, readyNames = null, readyEl = null;
    function startReadyCheck(){ if (send){ try { send(READYCK + JSON.stringify({ name: myName })); } catch(e){} } openReady(myName); }
    function imReady(){ if (send){ try { send(READY + JSON.stringify({ name: myName })); } catch(e){} } if (readyNames) readyNames[myName] = 1; renderReady(); }
    function openReady(by){ readyBy = by; readyNames = {}; renderReady(); }
    function renderReady(){
      if (!readyNames) return;
      var n = 0; for (var k in readyNames) n++;
      if (!readyEl){
        readyEl = document.createElement('div');
        readyEl.style.cssText = 'position:fixed;left:50%;top:108px;transform:translateX(-50%);z-index:48;display:flex;gap:9px;align-items:center;' +
          'background:rgba(8,24,14,.96);border:1px solid #2bd04f;border-radius:12px;padding:10px 14px;color:#cfffd8;font:13px system-ui;box-shadow:0 10px 36px rgba(0,0,0,.6);';
        document.body.appendChild(readyEl);
      }
      var meReady = readyNames[myName];
      readyEl.innerHTML = '<span>🙋 ready-check by <b>'+(''+readyBy).replace(/[<>]/g,'')+'</b> — <b id="wt-rn">'+n+'</b> ready</span>' +
        (meReady ? '<span style="color:#9effa0">✓ you</span>' : '<button id="wt-imready" style="background:linear-gradient(#9effa0,#2bd04f);color:#053316;border:none;border-radius:8px;padding:7px 11px;font-weight:800;cursor:pointer">✅ I\'m ready</button>') +
        '<button id="wt-rcx" style="background:#102016;color:#9effd8;border:1px solid #2bd04f;border-radius:8px;padding:7px 9px;cursor:pointer">✕</button>';
      var ir = readyEl.querySelector('#wt-imready'); if (ir) ir.addEventListener('click', imReady);
      readyEl.querySelector('#wt-rcx').addEventListener('click', function(){ if (readyEl){ readyEl.remove(); readyEl = null; } readyNames = null; });
    }
    function onChat(msg){
      if (!msg || typeof msg.text !== 'string') return false;
      if (msg.text.indexOf(READYCK) === 0){
        if (msg.self) return true; var rk; try { rk = JSON.parse(msg.text.slice(READYCK.length)); } catch(e){ rk = {}; }
        if (root.Chime) root.Chime.ping(); openReady((rk && rk.name) || msg.name || 'a teammate'); return true;
      }
      if (msg.text.indexOf(READY) === 0){
        if (msg.self) return true; var rv; try { rv = JSON.parse(msg.text.slice(READY.length)); } catch(e){ rv = {}; }
        if (readyNames && rv && rv.name){ readyNames[rv.name] = 1; renderReady(); }
        return true;
      }
      if (msg.text.indexOf(SUMMON) === 0){
        if (msg.self) return true;
        var s; try { s = JSON.parse(msg.text.slice(SUMMON.length)); } catch(e){ s = {}; }
        if (root.Chime) root.Chime.summon();
        rallyBanner((s && s.name) || msg.name || 'a teammate', (s && s.scape) || '');
        return true;
      }
      if (msg.text.indexOf(CONSOLE) === 0){
        if (msg.self) return true;
        var cc; try { cc = JSON.parse(msg.text.slice(CONSOLE.length)); } catch(e){ cc = {}; }
        if (root.Chime) root.Chime.ping(); openConsole();
        rallyBanner(((cc && cc.name) || msg.name || 'a teammate') + ' opened the 📟 console', '');
        return true;
      }
      if (msg.text.indexOf(DRIVER) === 0){
        if (msg.self) return true;
        var dd; try { dd = JSON.parse(msg.text.slice(DRIVER.length)); } catch(e){ dd = {}; }
        rallyBanner('🕹 ' + ((dd && dd.name) || msg.name || 'a teammate') + ' is driving the console — watch the shared screen', '');
        return true;
      }
      if (msg.text.indexOf(FOLLOW) !== 0) return false;
      if (msg.self) return true;   // swallow my own echoed follow signal
      var data; try { data = JSON.parse(msg.text.slice(FOLLOW.length)); } catch(e){ return true; }
      if (!data || !data.url || data.scape === current) return true;   // already there
      followBanner(data.name || (msg.name||'a dreamer'), data.scape, data.url);
      return true;
    }
    function rallyBanner(who, scape){
      if (banner) banner.remove();
      banner = document.createElement('div');
      banner.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:48;display:flex;gap:9px;align-items:center;' +
        'background:rgba(40,30,6,.96);border:1px solid #ffd86a;border-radius:12px;padding:10px 14px;color:#ffe9a6;font:13px system-ui;box-shadow:0 10px 36px rgba(0,0,0,.6);';
      banner.innerHTML = '<span>📣 <b>'+(''+who).replace(/[<>]/g,'')+'</b> calls the team — assemble!'+(scape?(' ('+labelFor(scape)+')'):'')+'</span>' +
        '<button id="wt-rally-x" style="background:#241f12;color:#ffe9a6;border:1px solid #5a4a22;border-radius:8px;padding:6px 10px;cursor:pointer">ok</button>';
      document.body.appendChild(banner);
      banner.querySelector('#wt-rally-x').addEventListener('click', function(){ banner.remove(); banner = null; });
      setTimeout(function(){ if (banner){ banner.remove(); banner = null; } }, 10000);
    }
    var banner = null;
    function followBanner(who, scape, url){
      if (banner) banner.remove();
      banner = document.createElement('div');
      banner.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:48;display:flex;gap:9px;align-items:center;' +
        'background:rgba(20,12,40,.96);border:1px solid #a06bff;border-radius:12px;padding:10px 13px;color:#eaf3ff;font:13px system-ui;box-shadow:0 10px 36px rgba(0,0,0,.6);';
      banner.innerHTML = '<span>🫂 <b>'+(''+who).replace(/[<>]/g,'')+'</b> → '+labelFor(scape)+'</span>' +
        '<button id="wt-follow" style="background:linear-gradient(#a06bff,#6a3ad0);color:#fff;border:none;border-radius:8px;padding:7px 12px;font-weight:800;cursor:pointer">follow</button>' +
        '<button id="wt-stay" style="background:#1b1f2b;color:#9fb0c8;border:1px solid #2f3a4a;border-radius:8px;padding:7px 10px;cursor:pointer">stay</button>';
      document.body.appendChild(banner);
      banner.querySelector('#wt-follow').addEventListener('click', function(){ go(url); });
      banner.querySelector('#wt-stay').addEventListener('click', function(){ banner.remove(); banner = null; });
      setTimeout(function(){ if (banner){ banner.remove(); banner = null; } }, 12000);
    }

    return { render: render, go: go, onChat: onChat, stop: function(){ clearInterval(iv); }, WORLDS: WORLDS };
  }
  var API = { mount: mount, WORLDS: WORLDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Doors = API;
})(typeof window !== 'undefined' ? window : globalThis);
