/*
 * agent-orb.js — the Agent, everywhere. A self-contained floating launcher injected
 * into scape pages: a glowing orb (bottom-right) that opens a compact Agent panel
 * (ask by text/voice, get a spoken reply, jump to any world). Reuses /api/agent/ask
 * and /api/agent/tts. No dependencies, fully namespaced (xagent-*), safe to inject
 * anywhere. Skips itself on the full /agent/ landing and guards double-inject.
 */
(function () {
  'use strict';
  if (window.__xagentOrb) return;                       // already injected
  if (location.pathname.replace(/\/+$/, '') === '/agent') return; // full landing already IS the agent
  window.__xagentOrb = true;

  var C = '#5fe0b0', G = '#ffd426';
  var css = ''
    + '#xa-orb{position:fixed;right:18px;bottom:18px;width:54px;height:54px;border-radius:50%;z-index:2147483000;'
    + 'cursor:pointer;border:1px solid rgba(95,224,176,.6);background:radial-gradient(circle at 50% 40%,'+C+'cc,#0a1a1e 72%);'
    + 'box-shadow:0 0 18px rgba(95,224,176,.5),0 6px 20px rgba(0,0,0,.5);display:grid;place-items:center;'
    + 'font:600 20px ui-monospace,monospace;color:#04120c;transition:transform .2s;animation:xa-pulse 3s infinite}'
    + '#xa-orb:hover{transform:scale(1.08)}'
    + '@keyframes xa-pulse{50%{box-shadow:0 0 26px rgba(95,224,176,.8),0 6px 20px rgba(0,0,0,.5)}}'
    + '#xa-panel{position:fixed;right:18px;bottom:84px;width:min(340px,92vw);z-index:2147483000;'
    + 'background:rgba(8,18,22,.86);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);'
    + 'border:1px solid rgba(95,224,176,.35);border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.6),inset 0 0 24px rgba(95,224,176,.05);'
    + 'color:#eafff7;font-family:ui-monospace,monospace;transform:translateY(12px) scale(.96);opacity:0;pointer-events:none;'
    + 'transition:.25s cubic-bezier(.2,.8,.2,1);overflow:hidden}'
    + '#xa-panel.open{transform:none;opacity:1;pointer-events:auto}'
    + '#xa-hd{display:flex;align-items:center;justify-content:space-between;padding:11px 14px;border-bottom:1px solid rgba(95,224,176,.18);'
    + 'font-size:11px;letter-spacing:.28em;color:'+C+'}'
    + '#xa-hd b{color:'+G+'}#xa-x{cursor:pointer;color:#7fb8c9;font-size:15px;letter-spacing:0}'
    + '#xa-model{background:rgba(95,224,176,.08);color:'+C+';border:1px solid rgba(95,224,176,.3);border-radius:8px;'
    + 'font:inherit;font-size:10px;letter-spacing:.1em;padding:3px 6px;margin-left:auto;margin-right:10px;cursor:pointer;outline:none}'
    + '#xa-model option{background:#0a1a1e;color:#eafff7}'
    + '#xa-dev{cursor:pointer;color:#ffd426;margin-right:10px;font-size:13px}#xa-dev.on{color:'+C+'}'
    + '#xa-body{padding:12px 14px;max-height:46vh;overflow:auto}'
    + '#xa-reply{font-size:13px;line-height:1.6;min-height:1.5em;white-space:pre-wrap;text-shadow:0 0 10px rgba(95,224,176,.3)}'
    + '#xa-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}'
    + '.xa-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid rgba(95,224,176,.35);'
    + 'border-radius:999px;font-size:11px;color:#eafff7;text-decoration:none;background:rgba(95,224,176,.06)}'
    + '.xa-chip:hover{border-color:'+C+';box-shadow:0 0 12px rgba(95,224,176,.3)}'
    + '.xa-chip i{width:7px;height:7px;border-radius:50%;background:'+C+';box-shadow:0 0 7px '+C+'}'
    + '#xa-bar{display:flex;align-items:center;gap:7px;padding:10px 12px;border-top:1px solid rgba(95,224,176,.18)}'
    + '#xa-q{flex:1;background:none;border:0;outline:0;color:#eafff7;font:inherit;font-size:13px;min-width:0}'
    + '#xa-q::placeholder{color:#7fb8c9;opacity:.7}'
    + '.xa-btn{flex:none;width:32px;height:32px;border-radius:50%;border:1px solid rgba(95,224,176,.35);background:rgba(95,224,176,.06);'
    + 'color:'+C+';cursor:pointer;display:grid;place-items:center;font-size:13px}'
    + '.xa-btn:hover{background:rgba(95,224,176,.16)}'
    + '#xa-mic.on{background:#ff6961;color:#1a0000;border-color:#ff6961;animation:xa-pulse 1s infinite}'
    + '#xa-spk.off{opacity:.5}';

  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var orb = el('div', { id: 'xa-orb', title: 'Ask the Agent' }); orb.textContent = '◆';
  var panel = el('div', { id: 'xa-panel' });
  panel.innerHTML =
    '<div id="xa-hd"><span>◆ <b>AGENT</b></span>'
    + '<select id="xa-model" title="brain model"><option value="sonnet">SONNET</option><option value="opus">OPUS</option><option value="fable">FABLE</option></select>'
    + '<span id="xa-dev" title="dev / team access">🔓</span><span id="xa-x">✕</span></div>'
    + '<div id="xa-body"><div id="xa-reply">Standing by, master. What do you need?</div><div id="xa-chips"></div></div>'
    + '<form id="xa-bar"><input id="xa-q" autocomplete="off" placeholder="ask, or say what you want to do…">'
    + '<button id="xa-spk" class="xa-btn" type="button" title="voice on">🔊</button>'
    + '<button id="xa-mic" class="xa-btn" type="button" title="speak">🎙</button>'
    + '<button id="xa-send" class="xa-btn" type="submit" title="send">➤</button></form>';
  document.body.appendChild(orb); document.body.appendChild(panel);

  var replyEl = panel.querySelector('#xa-reply'), chipsEl = panel.querySelector('#xa-chips');
  var q = panel.querySelector('#xa-q'), form = panel.querySelector('#xa-bar');
  var modelSel = panel.querySelector('#xa-model');
  function isTeam(){ try{ return !!(localStorage.getItem('xagent_team')||localStorage.getItem('xagent_owner')); }catch(e){ return false; } }
  // Opus + Fable are dev-team only; public locked to Sonnet (server enforces too).
  if(!isTeam()){ Array.prototype.slice.call(modelSel.options).forEach(function(o){ if(o.value!=='sonnet') modelSel.removeChild(o); }); }
  try{ var sm=localStorage.getItem('xagent_model'); if(sm && Array.prototype.some.call(modelSel.options,function(o){return o.value===sm;})) modelSel.value=sm; }catch(e){}
  modelSel.addEventListener('change', function(){ try{ localStorage.setItem('xagent_model', modelSel.value); }catch(e){} });
  function model(){ return modelSel.value || 'sonnet'; }
  function ownerHeaders(){ var h={'Content-Type':'application/json'};
    try{ var o=localStorage.getItem('xagent_owner'); if(o) h['x-agent-owner']=o; }catch(e){}
    try{ var t=localStorage.getItem('xagent_team'); if(t) h['x-agent-team']=t; }catch(e){}
    return h; }

  // dev / team unlock — paste token once, reveals build/ship/propose + Opus/Fable
  var dev=panel.querySelector('#xa-dev');
  if(isTeam()) dev.classList.add('on');
  dev.addEventListener('click', function(){
    var t=prompt('Paste your dev / team access token (from your dev / admin):'); if(!t) return; t=t.trim(); if(!t) return;
    fetch('/api/agent/whoami',{method:'POST',headers:{'x-agent-team':t,'x-agent-owner':t}}).then(function(r){return r.json();}).then(function(j){
      if(j&&(j.tier==='team'||j.tier==='owner')){
        try{ localStorage.setItem('xagent_team',t); localStorage.setItem('xagent_owner',t); }catch(e){}
        ['opus','fable'].forEach(function(v){ if(!Array.prototype.some.call(modelSel.options,function(o){return o.value===v;})){ var o=document.createElement('option'); o.value=v; o.textContent=v.toUpperCase(); modelSel.appendChild(o); } });
        dev.classList.add('on'); typeReply('Dev access unlocked, master ('+j.tier+'). You can now build, ship, and propose.');
      } else typeReply('That token was not recognised, master.');
    }).catch(function(){ typeReply('Could not verify the token, master.'); });
  });
  var open = false;
  function toggle(v){ open = (v==null?!open:v); panel.classList.toggle('open', open); if(open){ prime(); q.focus(); } }
  orb.addEventListener('click', function(){ toggle(); });
  panel.querySelector('#xa-x').addEventListener('click', function(){ toggle(false); });

  function typeReply(t){ replyEl.textContent=''; var i=0; (function s(){ replyEl.textContent=t.slice(0,i++); if(i<=t.length) setTimeout(s,14); })(); }
  function chips(list){ chipsEl.innerHTML=''; (list||[]).forEach(function(p){
    var a=el('a',{class:'xa-chip',href:p.url,target:'_blank',rel:'noopener'}); a.innerHTML='<i></i>'+esc(p.nm); chipsEl.appendChild(a); }); }

  // ---- brain ----
  var thinking=false;
  form.addEventListener('submit', function(e){ e.preventDefault(); var text=q.value.trim(); if(!text||thinking) return;
    q.value=''; prime(); thinking=true; typeReply('· · ·'); chipsEl.innerHTML='';
    fetch('/api/agent/ask',{method:'POST',headers:ownerHeaders(),body:JSON.stringify({text:text,model:model(),context:whereAmI()})})
      .then(function(r){ return r.json(); })
      .then(function(j){ thinking=false; if(!j||!j.reply){ typeReply("I'm here, master, but my brain link wavered. Try again."); return; }
        typeReply(j.reply); speak(j.reply); chips(resolve(j.projects)); })
      .catch(function(){ thinking=false; typeReply('Connection lost, master.'); });
  });

  // Minimal catalog for chip links (name -> url). Mirrors the landing.
  var CAT = {"Forge Workshop":"/forge/","Theater":"/theater/","Blenderz Gallery":"/blenderz/gallery/","SuperSplat":"/supersplat/","Epinoia Ball":"/epinoiaball/","SkyGraph":"/skygraph/","Roundtable":"/roundtable","Wishes":"/wishes/","FarmForge":"/farmforge/","DreamBall Forge":"/dreamballforge/","Ballroom XR":"/ballroom/","Ding Dong":"/dingdong/","Dojo":"/dojo/","Noda":"/noda/","The Egg":"/noda/egg/","Sigil":"/sigil/","Boop":"/boop/","Starseed":"/starseed/","Splat Lab":"/splat/","Blenderz":"/blenderz/","Start":"/start/","Shop":"/shop.html","Dashboard":"/index.html","World-Tree Editor":"/editor/","SculptGL":"/sculpt/","BlockBench":"/blocks/","Upload":"/upload/","Command Center":"/command/","Dev Console":"/devterm/","World-Tree OS":"/app/"};
  function resolve(names){ return (names||[]).map(function(n){ return CAT[n]?{nm:n,url:CAT[n]}:null; }).filter(Boolean); }
  // where is the orb right now? reverse-match the path against the catalogue (longest wins)
  function whereAmI(){
    var p=(location.pathname||'/').replace(/\/+$/,'')||'/', best=null, bl=-1;
    for(var nm in CAT){ var u=(CAT[nm]||'').replace(/\/+$/,''); if(u && (p===u || p.indexOf(u+'/')===0) && u.length>bl){ best=nm; bl=u.length; } }
    var sc=null; try{ sc=new URLSearchParams(location.search).get('scene'); }catch(e){}
    return { path: location.pathname, scape: best, scene: sc };
  }

  // ---- voice (WebAudio BufferSource — iOS-proof, ignores silent switch) ----
  var voiceOn=true, ac=null, primed=false;
  function ensureAC(){ if(ac) return ac; try{ var A=window.AudioContext||window.webkitAudioContext; if(!A) return null; ac=(window.Audiobus&&window.Audiobus.ctx())||new A(); }catch(e){ ac=null; } return ac; }
  function prime(){ if(primed) return; primed=true; try{ var c=ensureAC(); if(c&&c.state!=='running') c.resume(); }catch(e){} }
  function speak(text){ if(!voiceOn||!text) return; var c=ensureAC(); if(!c){ return; }
    (c.state!=='running'?c.resume():Promise.resolve()).then(function(){
      return fetch('/api/agent/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text})}); })
      .then(function(r){ if(!r.ok) throw 0; return r.arrayBuffer(); })
      .then(function(b){ return c.decodeAudioData(b); })
      .then(function(buf){ var s=c.createBufferSource(); s.buffer=buf; s.connect(c.destination); s.start(0); })
      .catch(function(){ try{ if(window.speechSynthesis){ var u=new SpeechSynthesisUtterance(text); u.rate=1; window.speechSynthesis.speak(u); } }catch(e){} });
  }
  var spk=panel.querySelector('#xa-spk');
  spk.addEventListener('click', function(){ voiceOn=!voiceOn; spk.textContent=voiceOn?'🔊':'🔇'; spk.classList.toggle('off',!voiceOn); });

  var SR=window.SpeechRecognition||window.webkitSpeechRecognition, mic=panel.querySelector('#xa-mic');
  if(SR){ var rec=null,listening=false,guard=null;
    function stop(){ listening=false; mic.classList.remove('on'); q.placeholder='ask, or say what you want to do…'; if(guard){clearTimeout(guard);guard=null;} }
    mic.addEventListener('click', function(){ if(listening){ try{rec.stop();}catch(e){} return; } prime();
      try{ rec=new SR(); rec.lang='id-ID'; rec.interimResults=true; rec.maxAlternatives=1;
        rec.onstart=function(){ listening=true; mic.classList.add('on'); q.placeholder='listening…'; };
        rec.onresult=function(e){ var t=''; for(var i=0;i<e.results.length;i++) t+=e.results[i][0].transcript; q.value=t; };
        rec.onerror=function(){ stop(); };
        rec.onend=function(){ stop(); if(q.value.trim()) form.requestSubmit(); };
        rec.start(); guard=setTimeout(function(){ try{rec.stop();}catch(e){} },9000);
      }catch(err){ stop(); } });
  } else { mic.style.opacity='.4'; mic.title='voice input: use Chrome/Android'; }

  function el(t,a){ var e=document.createElement(t); if(a) for(var k in a) e.setAttribute(k,a[k]); return e; }
  function esc(s){ return String(s).replace(/[&<>]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;'}[c];}); }
})();
