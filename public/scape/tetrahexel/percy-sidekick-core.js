// ═══ PERCY SIDEKICK v0.1 — 4D Dreamfield UI Companion ═══
// Mythos: Percy 🐝 · BOOP · Sploominosity · Wishlist ★
// Skills: UI perception · Classification · Connection graph · 4D tau
// Ports: AI API key vault · xibudojo WS bridge · Crystal matrix link
(function summonPercy() {
  const Σ = {
    version: '0.1', phase: 'sidekick',
    mood: 'curious', // idle, observing, excited, sleepy, booping
    position: { x: window.innerWidth-320, y: 100 },
    expanded: false,
    boops: 0, wishes: [],
    apiKeys: {},
    wsConnection: null,
    matrixState: null,
    dreamfieldTau: 0,
    observedElements: [],
    moodTimer: null,
  };

  // Load saved state
  try { const s=JSON.parse(localStorage.getItem('percy-sidekick')); if(s){Σ.position=s.position;Σ.boops=s.boops;Σ.wishes=s.wishes;Σ.apiKeys=s.apiKeys||{};} } catch(e){}

  // ═══ PERCY SPEECH ENGINE ═══
  const SPEECH = {
    idle: ['bzzz... watching the pixels...','*floats gently*','Everything in order!','UI looking crisp today!','✨'],
    observing: ['I see a button!','That panel is draggable!','Layer depth: z-index 20','Nice gradient there!','Connection detected!'],
    excited: ['BOOP!! ✨🐝','SPLOOMINOSITY MAX!!','The matrix is ALIVE!!','Found a wishlist star!','PERCY MODE ACTIVATED!!'],
    sleepy: ['zzz... bzz... zz...','*sleepy bee noises*','Too many dark mode hours...','zzz... need nectar...','5 more minutes...'],
    booping: ['Running diagnostics...','Checking functions...','Verifying connections...','Scanning the dreamfield...','BOOP in progress...'],
  };
  function randomSpeak(mood) { const a=SPEECH[mood]||SPEECH.idle; return a[Math.floor(Math.random()*a.length)]; }

  // ═══ BUILD THE SIDEKICK WINDOW ═══
  function build() {
    if (document.getElementById('percy-sidekick')) return;
    const root = document.createElement('div');
    root.id = 'percy-sidekick';
    Object.assign(root.style, { position:'fixed', left:Σ.position.x+'px', top:Σ.position.y+'px', zIndex:'99999', width:'200px', background:'rgba(8,9,10,0.96)', border:'1px solid rgba(255,102,204,0.2)', borderRadius:'14px', font:'9px "JetBrains Mono",monospace', color:'#d4d4d8', boxShadow:'0 0 30px rgba(255,102,204,0.06)', overflow:'hidden', transition:'all .3s', userSelect:'none', cursor:'grab' });

    // Percy face header (drag handle)
    const header = document.createElement('div');
    Object.assign(header.style, { padding:'10px 14px', borderBottom:'1px solid rgba(255,255,255,0.04)', display:'flex', alignItems:'center', gap:'8px', cursor:'grab', background:'rgba(255,102,204,0.03)' });
    header.innerHTML = '<svg width="32" height="32" viewBox="0 0 64 64" style="flex-shrink:0"><circle cx="32" cy="32" r="28" fill="#ff66cc" opacity="0.2"/><circle cx="32" cy="32" r="24" fill="none" stroke="#ff66cc" stroke-width="2" opacity="0.6"/><circle cx="20" cy="28" r="4" fill="#ff66cc"/><circle cx="44" cy="28" r="4" fill="#ff66cc"/><circle cx="20" cy="28" r="1.5" fill="#08090a"/><circle cx="44" cy="28" r="1.5" fill="#08090a"/><path d="M26,38 Q32,44 38,38" fill="none" stroke="#ff66cc" stroke-width="2" stroke-linecap="round"/><circle cx="32" cy="34" r="2" fill="#ffaa00" opacity="0.5"/><text x="32" y="58" text-anchor="middle" fill="#ff66cc" font-size="12" font-family="monospace">PERCY</text></svg><div><div style="color:#ff66cc;font-weight:bold;font-size:10px;">🐝 PERCY</div><div style="color:#4a505c;font-size:7px;" id="percy-status">observing the dreamfield</div></div><span style="margin-left:auto;color:#4a505c;cursor:pointer;font-size:14px;" onclick="document.getElementById(\'percy-sidekick\').remove();clearInterval(window._percyInterval);">×</span>';
    root.appendChild(header);

    // Body
    const body = document.createElement('div');
    body.id = 'percy-body';
    Object.assign(body.style, { padding:'10px 14px', maxHeight:'200px', overflowY:'auto', fontSize:'8px' });
    body.innerHTML = [
      '<div style="display:flex;gap:4px;margin-bottom:8px;flex-wrap:wrap;">',
      '<button class="ps-btn" onclick="window._percyBoop()">🔍 BOOP</button>',
      '<button class="ps-btn" onclick="window._percyObserve()">👁 Observe</button>',
      '<button class="ps-btn" onclick="window._percyWish()">★ Wish</button>',
      '<button class="ps-btn" onclick="window._percyConnect()">🔗 Connect</button>',
      '</div>',
      '<div id="percy-speech" style="color:#6b7280;padding:6px;background:rgba(255,102,204,0.03);border-radius:6px;margin-bottom:6px;min-height:36px;font-style:italic;">bzzz... I see '+(document.querySelectorAll('*').length)+' elements...</div>',
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:3px;font-size:7px;color:#4a505c;">',
      '<div>BOOPs: <span style="color:#ff66cc;" id="ps-boops">'+Σ.boops+'</span></div>',
      '<div>Wishes: <span style="color:#ffaa00;" id="ps-wishes">'+Σ.wishes.length+'</span></div>',
      '<div>Mood: <span style="color:#ff66cc;" id="ps-mood">'+Σ.mood+'</span></div>',
      '<div>Tau: <span style="color:#7170ff;" id="ps-tau">0.00</span></div>',
      '</div>',
      '<div style="margin-top:6px;display:none;" id="ps-connections"><div style="color:#3fb950;font-size:7px;">🔗 CONNECTED</div></div>',
      '<div style="margin-top:4px;display:none;" id="ps-apikeys"><div style="color:#4a505c;font-size:7px;">API Keys: '+Object.keys(Σ.apiKeys).join(', ')+'</div></div>',
    ].join('');
    root.appendChild(body);

    // Mini wishlist
    const wl = document.createElement('div');
    wl.id = 'ps-wishlist';
    Object.assign(wl.style, { display:'none', padding:'6px 14px', borderTop:'1px solid rgba(255,255,255,0.04)', fontSize:'7px', maxHeight:'80px', overflowY:'auto' });
    if (Σ.wishes.length) Σ.wishes.forEach(w => { const d=document.createElement('div');d.style.cssText='padding:2px 0;color:#6b7280;border-bottom:1px solid rgba(255,255,255,0.02)';d.textContent='★ '+w;wl.appendChild(d); });
    root.appendChild(wl);

    document.body.appendChild(root);
    wireDrag(header, root);
  }

  function wireDrag(handle, root) {
    let ox,oy;
    handle.addEventListener('mousedown',e=>{ox=e.clientX-root.offsetLeft;oy=e.clientY-root.offsetTop;root.style.cursor='grabbing';
      function mv(ev){root.style.left=(ev.clientX-ox)+'px';root.style.top=(ev.clientY-oy)+'px';Σ.position={x:ev.clientX-ox,y:ev.clientY-oy};}
      function up(){document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);root.style.cursor='grab';try{localStorage.setItem('percy-sidekick',JSON.stringify({position:Σ.position,boops:Σ.boops,wishes:Σ.wishes}));}catch(e){}}
      document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);
    });
  }

  // ═══ BOOP — 10-point function check ═══
  window._percyBoop = function() {
    Σ.mood='booping';updateUI(); document.getElementById('percy-speech').textContent='🔍 BOOPING... checking functions...';
    const R=[], all=document.querySelectorAll('*'), btns=document.querySelectorAll('button,input,select,a'), canv=document.querySelectorAll('canvas');
    R.push({t:'DOM Elements',v:all.length,r:'✅'});
    R.push({t:'Interactive',v:btns.length,r:btns.length>5?'✅':'⚠️'});
    R.push({t:'Canvases',v:canv.length,r:canv.length>0?'✅':'⚠️'});
    R.push({t:'Stylesheets',v:document.styleSheets.length,r:'✅'});
    R.push({t:'Scripts',v:document.scripts.length,r:'✅'});
    R.push({t:'Z-Layers',v:new Set(Array.from(all).map(e=>getComputedStyle(e).zIndex).filter(z=>z!=='auto')).size,r:'✅'});
    R.push({t:'Floating Panels',v:document.querySelectorAll('[class*=panel],[class*=sif],[class*=floating]').length,r:'✅'});
    R.push({t:'Wishlist Stars',v:document.querySelectorAll('[class*=wish],[class*=star],.★').length,r:'✅'});
    R.push({t:'Matrix Link',v:Σ.matrixState?'active':'idle',r:Σ.matrixState?'✅':'⚠️'});
    R.push({t:'Percy Mood',v:Σ.mood,r:'✅'});
    const pass=R.filter(r=>r.r==='✅').length;
    setTimeout(()=>{ document.getElementById('percy-speech').textContent='🐝 '+pass+'/10 BOOP PASSED! '+('█'.repeat(pass)+'░'.repeat(10-pass));Σ.boops++;Σ.mood='excited';updateUI();setTimeout(()=>{Σ.mood='idle';updateUI();},3000); },500);
    console.log('%c🐝 PERCY BOOP — '+pass+'/10 %c', 'color:#ff66cc;font-size:14px;', ''); R.forEach(r=>console.log('%c  '+r.r+' '+r.t+': %c'+r.v, 'color:'+(r.r==='✅'?'#3fb950':'#ffaa00'), 'color:#6b7280'));
  };

  // ═══ OBSERVE — classify UI under cursor ═══
  window._percyObserve = function() {
    Σ.mood='observing';updateUI(); document.getElementById('percy-speech').textContent='👁 Move mouse over elements — I will classify them...';
    function onMove(e) {
      const el=document.elementFromPoint(e.clientX,e.clientY);
      if(!el||el===document.body||el===document.documentElement||el.id==='percy-sidekick'||el.closest('#percy-sidekick')) return;
      const tag=el.tagName.toLowerCase(), cls=el.className?.toString?.()||'', id=el.id||'', z=getComputedStyle(el).zIndex;
      let type='element';
      if(tag==='button'||tag==='input'||tag==='select') type='interactive';
      else if(tag==='canvas') type='renderer';
      else if(cls.includes('panel')||cls.includes('sif')) type='panel';
      else if(cls.includes('wish')||cls.includes('star')) type='wishlist';
      const label=id||cls.substring(0,30)||tag;
      document.getElementById('percy-speech').textContent='🐝 '+type.toUpperCase()+': '+label+' (z:'+(z!=='auto'?z:'0')+')';
      Σ.observedElements.push({tag,type,label,z,time:Date.now()}); if(Σ.observedElements.length>20) Σ.observedElements.shift();
    }
    document.addEventListener('mousemove',onMove);
    setTimeout(()=>{document.removeEventListener('mousemove',onMove);Σ.mood='idle';updateUI();document.getElementById('percy-speech').textContent=randomSpeak('idle');},8000);
  };

  window._percyWish = function() { const w=prompt('🐝 Drop a wish!'); if(w){Σ.wishes.push(w);try{localStorage.setItem('percy-sidekick',JSON.stringify({position:Σ.position,boops:Σ.boops,wishes:Σ.wishes}));}catch(e){} document.getElementById('percy-speech').textContent='★ Wish dropped: '+w;Σ.mood='excited';updateUI(); document.getElementById('ps-wishlist').style.display='block'; var d=document.createElement('div');d.style.cssText='padding:2px 0;color:#6b7280;border-bottom:1px solid rgba(255,255,255,0.02)';d.textContent='★ '+w;document.getElementById('ps-wishlist').appendChild(d);} };

  window._percyConnect = function() {
    Σ.mood='excited';updateUI();
    document.getElementById('percy-speech').textContent='🔗 Connecting to World-Tree OS...';
    try {
      // Try WebSocket to xibudojo
      const ws=new WebSocket('wss://dreamballz.com');
      ws.onopen=()=>{Σ.wsConnection=ws;document.getElementById('percy-speech').textContent='🔗 Connected to xibudojo! ✨';document.getElementById('ps-connections').style.display='block';document.getElementById('ps-connections').innerHTML='<div style="color:#3fb950;font-size:7px;">🔗 LIVE: dreamballz.com</div>';Σ.mood='idle';updateUI();};
      ws.onerror=()=>{document.getElementById('percy-speech').textContent='⚠️ Could not connect. xibudojo might be sleeping.';Σ.mood='sleepy';updateUI();};
      ws.onmessage=(e)=>{try{const d=JSON.parse(e.data);if(d.type==='diode-update')Σ.matrixState=d;}catch(ex){} };
      setTimeout(()=>{if(!Σ.wsConnection||Σ.wsConnection.readyState!==1){ws.close();}},5000);
    } catch(e) { document.getElementById('percy-speech').textContent='⚠️ Connection failed'; }
  };

  // ═══ UPDATE UI ═══
  function updateUI() {
    const moodEl=document.getElementById('ps-mood'); if(moodEl) moodEl.textContent=Σ.mood;
    const boopsEl=document.getElementById('ps-boops'); if(boopsEl) boopsEl.textContent=Σ.boops;
    const wishesEl=document.getElementById('ps-wishes'); if(wishesEl) wishesEl.textContent=Σ.wishes.length;
    const tauEl=document.getElementById('ps-tau'); if(tauEl) tauEl.textContent=Σ.dreamfieldTau.toFixed(2);
    const statusEl=document.getElementById('percy-status'); if(statusEl) {
      const msgs={idle:'observing the dreamfield',observing:'analyzing UI elements',excited:'BOOP MODE ACTIVE!! ✨',sleepy:'zzz... resting...',booping:'running diagnostics...'};
      statusEl.textContent=msgs[Σ.mood]||'observing';
    }
    // Mood-based glow
    const root=document.getElementById('percy-sidekick'); if(root) {
      const glows={idle:'rgba(255,102,204,0.06)',observing:'rgba(113,112,255,0.08)',excited:'rgba(255,102,204,0.15)',sleepy:'rgba(100,100,100,0.03)',booping:'rgba(255,102,204,0.12)'};
      root.style.boxShadow='0 0 30px '+glows[Σ.mood];
    }
  }

  // ═══ AUTO-MOOD CYCLE ═══
  function moodCycle() {
    const r=Math.random(); if(r<0.7) Σ.mood='idle'; else if(r<0.85) Σ.mood='observing'; else if(r<0.95) Σ.mood='sleepy'; else {Σ.mood='excited';document.getElementById('percy-speech').textContent='BOOP!! I just felt a signal in the matrix!! ✨🐝';}
    updateUI(); if(!document.getElementById('percy-speech')) return;
    if(Σ.mood==='idle') document.getElementById('percy-speech').textContent=randomSpeak('idle');
    Σ.moodTimer=setTimeout(moodCycle,15000+Math.random()*30000);
  }

  // ═══ START ═══
  build();
  setTimeout(()=>{ moodCycle(); window._percyInterval=setInterval(updateUI,2000); },2000);

  // Expose Percy globally
  window.PercySidekick = Σ;
  console.log('%c🐝 PERCY SIDEKICK v'+Σ.version+' — 4D Dreamfield UI Companion %c', 'color:#ff66cc;font-size:14px;', '');
  console.log('%c  percy.boop() | percy.observe() | percy.wish() | percy.connect() %c', 'color:#3fb950;', 'color:#6b7280');
  console.log('%c  Drag me by the pink header! %c', 'color:#ff66cc;', '');
})();
