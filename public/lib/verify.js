/* verify.js — "prove the meeting" in-world checklist (the verification phase).
 * The whole MP stack is cold-verified (protocol/harness) but needs a LIVE human pass.
 * This makes it one tap: a 🧪 panel that auto-polls what the browser can know (libs,
 * WS, joined, peer-present, voice link, VR hands) and gives tap-tick rows for the
 * human-eyes parts (see avatar, hear voice, their block appeared, @merlin replied,
 * thumb controls move me). A 📋 copy-report button hands the result back. Default-on
 * for every multiplayer VR scape.
 *
 * Verify.mount(opts) where opts = {
 *   scape, libs:[names], wsOpen():bool, selfId():id, peerCount():n,
 *   voiceLinks():n, isPresenting():bool, getSession():xrSession, caps
 * }
 */
(function (root) {
  'use strict';
  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var scape = opts.scape || 'scape';
    var wsOpen = opts.wsOpen || function(){ return false; };
    var selfId = opts.selfId || function(){ return null; };
    var peerCount = opts.peerCount || function(){ return 0; };
    var voiceLinks = opts.voiceLinks || function(){ return 0; };
    var isPresenting = opts.isPresenting || function(){ return false; };
    var getSession = opts.getSession || function(){ return null; };
    var caps = opts.caps || {};
    var wantLibs = opts.libs || ['THREE','Net','Avatar','Chat','Touch','ScapeCheck'];
    var TARGET = opts.target || 8;   // minimum-people pass quorum

    var css = document.createElement('style');
    css.textContent = [
      '#wt-vbtn{position:fixed;right:14px;top:14px;z-index:46;cursor:pointer;background:linear-gradient(#2a3344,#161c28);',
        'color:#9fe6ff;border:2px solid #4a586c;border-radius:11px;font-size:14px;font-weight:800;padding:7px 11px;box-shadow:0 3px 0 #0b0f18;}',
      '#wt-vbtn:active{transform:translateY(3px);box-shadow:0 0 0 #0b0f18;}',
      '#wt-vpanel{position:fixed;right:14px;top:54px;z-index:46;display:none;width:min(88vw,320px);max-height:78vh;overflow:auto;',
        'background:rgba(10,14,24,.94);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(111,216,255,.4);',
        'border-radius:13px;padding:12px;font-family:system-ui,sans-serif;color:#eaf3ff;box-shadow:0 14px 44px rgba(0,0,0,.6);}',
      '#wt-vpanel.show{display:block;}',
      '#wt-vpanel h4{margin:0 0 4px;font-size:13px;color:#9fe6ff;letter-spacing:.5px;}',
      '#wt-vpanel .sub{color:#7a8699;font-size:11px;margin-bottom:9px;}',
      '#wt-vpanel .grp{color:#6fd8ff;font-size:10px;letter-spacing:1px;margin:9px 0 3px;}',
      '#wt-vpanel .r{display:flex;align-items:center;gap:8px;padding:5px 0;font-size:13px;border-bottom:1px solid rgba(255,255,255,.05);}',
      '#wt-vpanel .r .dot{width:18px;text-align:center;}',
      '#wt-vpanel .r.man{cursor:pointer;} #wt-vpanel .r.man:active{opacity:.7;}',
      '#wt-vpanel .r .lbl{flex:1;} #wt-vpanel .r .hint{color:#7a8699;font-size:11px;}',
      '#wt-vpanel .acts{display:flex;gap:6px;margin-top:11px;}',
      '#wt-vpanel button{flex:1;border-radius:9px;padding:9px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid #2f3a4a;background:#1b1f2b;color:#cfe9ff;}',
      '#wt-vpanel #wt-vcopy{background:linear-gradient(#6fd8ff,#2b9fd0);color:#042634;border:none;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'wt-vbtn'; btn.textContent = '🧪';
    var panel = document.createElement('div'); panel.id = 'wt-vpanel';
    document.body.appendChild(btn); document.body.appendChild(panel);

    // auto checks (polled) + manual checks (tap to tick)
    var AUTO = [
      { id:'three', lbl:'Three.js r128 loaded', fn:function(){ return !!root.THREE; } },
      { id:'libs',  lbl:'shared libs present', fn:function(){ return wantLibs.every(function(n){ return !!root[n]; }); } },
      { id:'ws',    lbl:'WebSocket connected', fn:function(){ return wsOpen(); } },
      { id:'join',  lbl:'joined the room (have id)', fn:function(){ return !!selfId(); } },
      { id:'peer',  lbl:'another dreamer present', fn:function(){ return peerCount() > 0; }, hint:'needs a 2nd person' },
      { id:'quorum',lbl:(TARGET+'-person quorum'), fn:function(){ return (peerCount()+1) >= TARGET; }, hint:function(){ return (peerCount()+1)+'/'+TARGET+' here'; } },
      { id:'voice', lbl:'voice link established', fn:function(){ return voiceLinks() > 0; }, hint:'2nd person + mics on' },
      { id:'hands', lbl:'VR hand controllers', fn:function(){ var s=getSession(); if(!s) return null; var n=0; for(var i=0;i<(s.inputSources||[]).length;i++){ if(s.inputSources[i].handedness) n++; } return n>=1; }, hint:'enter VR' }
    ];
    var MAN = [
      { id:'see',    lbl:'I SEE their avatar + name', hint:'eyes' },
      { id:'hear',   lbl:'I HEAR them (spatial voice)', hint:'ears' },
      { id:'build',  lbl:'their block/ball appeared for me', hint:'co-build' },
      { id:'merlin', lbl:'@merlin replied in chat', hint:'type @merlin hi' },
      { id:'touch',  lbl:'thumb controls move me', hint:'phone only' }
    ];
    var manState = {};

    function dot(v){ return v===true ? '✅' : v===false ? '⬜' : '➖'; }
    function render(){
      var rows = '<h4>🧪 Prove the meeting — ' + scape + '</h4>' +
        '<div class="sub">green = auto-confirmed · tap a ⬜ row once it is true · then 📋 copy & send back</div>' +
        '<div class="grp">AUTO (the browser knows)</div>';
      AUTO.forEach(function(c){ var v=c.fn(); var hn=(typeof c.hint==='function')?c.hint():c.hint; rows += '<div class="r"><span class="dot">'+dot(v)+'</span><span class="lbl">'+c.lbl+'</span>'+(hn?'<span class="hint">'+hn+'</span>':'')+'</div>'; });
      rows += '<div class="grp">BY EYE (tap when true)</div>';
      MAN.forEach(function(c){ rows += '<div class="r man" data-m="'+c.id+'"><span class="dot">'+dot(manState[c.id]===true?true:false)+'</span><span class="lbl">'+c.lbl+'</span><span class="hint">'+c.hint+'</span></div>'; });
      rows += '<div class="acts"><button id="wt-vcopy">📋 copy report</button><button id="wt-vclose">close</button></div>';
      panel.innerHTML = rows;
      panel.querySelector('#wt-vclose').addEventListener('click', function(){ panel.classList.remove('show'); });
      panel.querySelector('#wt-vcopy').addEventListener('click', copy);
      Array.prototype.forEach.call(panel.querySelectorAll('.r.man'), function(r){ r.addEventListener('click', function(){ var k=r.dataset.m; manState[k]=!manState[k]; render(); }); });
    }
    function report(){
      var L=['🧪 VERIFY — '+scape+' · '+(caps.device||'?')];
      AUTO.forEach(function(c){ var v=c.fn(); L.push((v===true?'✅':v===false?'❌':'➖')+' '+c.lbl); });
      MAN.forEach(function(c){ L.push((manState[c.id]?'✅':'⬜')+' '+c.lbl+' (by eye)'); });
      return L.join('\n');
    }
    function copy(){ var t=report(); try{ navigator.clipboard.writeText(t); }catch(e){} var b=panel.querySelector('#wt-vcopy'); if(b){ b.textContent='✓ copied — paste to Sifu'; setTimeout(function(){ if(b) b.textContent='📋 copy report'; },1800); } }

    btn.addEventListener('click', function(){ var s=!panel.classList.contains('show'); panel.classList.toggle('show', s); if(s) render(); });
    var iv = setInterval(function(){ if(panel.classList.contains('show')) render(); }, 1500);
    return { report: report, render: render, stop: function(){ clearInterval(iv); } };
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Verify = API;
})(typeof window !== 'undefined' ? window : globalThis);
