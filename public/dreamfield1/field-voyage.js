/* field-voyage.js — VOYAGES MVP (rnd/VOYAGES.md). The Dreamfield's core loop:
 * board XELA → pick a real destination → warp-transit through space → arrive → plant a marker → log.
 * SELF-CONTAINED: builds its own Helm panel, runs its own rAF loop, drops its own beacon into the
 * scene. Depends only on THREE + the dreamfield globals already exposed
 * (window.__dfCam, window.__dfTarget, window.__dfScene, window.__orreryRefs, window.__xelaShip).
 * Degrades to a no-op if those aren't present. States: IDLE→MUSTER→TRANSIT→ARRIVED→LOGGED.
 */
(function(){
  'use strict';
  var T = window.THREE;
  function refs(){ return window.__orreryRefs || null; }
  function ready(){ return T && window.__dfCam && window.__dfTarget && window.__dfScene && refs() && refs().moonMesh; }

  var R = 100, EARTH_KM = 6371;
  function u2km(u){ return (u / R) * EARTH_KM; }

  // ── destinations resolve to a LIVE scene position each call (real ephemeris the field computes) ──
  var DESTS = [
    { key:'moon', label:'🌕 The Moon', stand: 3.2, arr: 3.6,
      pos:function(){ return refs().moonMesh.position.clone(); } },
    { key:'orbit', label:'🛰 Low Earth Orbit', stand: 0, arr: 0.4,
      pos:function(){ var c=window.__dfCam.position; return c.clone().normalize().multiplyScalar(R*1.28); } },
    { key:'waypoint', label:'🛳 XELA Waypoint', stand: 1.6, arr: 1.9, standU: 2.0, arrU: 2.6,
      pos:function(){ return (window.__xelaShip? window.__xelaShip.position.clone() : refs().baliPos.clone().multiplyScalar(1.5)); } }
  ];

  // the onion shells at their real scene radii (field-onion-layer: radius = R*(1 + br/12)) — used to
  // announce real shell crossings during the climb out. Ordered low→high.
  var BASE_R = 12;
  var SHELLS = [
    ['D Layer',1.8],['E Layer',3.5],['F1 Layer',6.0],['F2 Layer',9.5],['Plasmasphere',14.5],
    ['Magnetosphere',21.0],['Van Allen belt',30.0],['Magnetopause',42.0],['Solar wind',58.0],
    ['Cislunar space',80.0],['Lunar orbit',104.0]
  ].map(function(s){ return { name:s[0], r: R*(1 + s[1]/BASE_R) }; });

  function readKp(){ try{ var t=(document.getElementById('fd-kp')||{}).textContent||''; var m=t.match(/Kp\s+(\d+(?:\.\d+)?)/i); return m?parseFloat(m[1]):0; }catch(e){ return 0; } }
  function satCount(){ try{ return (window.__fieldOrbits&&window.__fieldOrbits.count)||0; }catch(e){ return 0; } }

  var V = {
    state:'IDLE', dest:null, from:null, to:null, elapsed:0, dur:24, seen:[], beacons:[], _last:0
  };
  window.Voyage = V;

  // ── UI ──
  var el, rows, statusEl, actEl, cardEl;
  function css(){
    if(document.getElementById('voyage-css')) return;
    var s=document.createElement('style'); s.id='voyage-css';
    s.textContent =
      '#voyage-helm{position:fixed;top:70px;left:50%;transform:translateX(-50%);z-index:44;min-width:210px;'
      +'background:rgba(8,10,26,.82);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);'
      +'border:1px solid rgba(120,230,255,.34);border-radius:12px;padding:10px 12px;color:#dff1ff;'
      +'font:12px ui-monospace,monospace;box-shadow:0 8px 30px rgba(0,0,0,.5),0 0 18px rgba(0,255,255,.07);pointer-events:auto}'
      +'#voyage-helm h6{margin:0 0 8px;color:#58e6ff;letter-spacing:.18em;font-size:11px;font-weight:700;cursor:move}'
      +'#voyage-helm .vd{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:6px 8px;margin:3px 0;'
      +'border:1px solid rgba(120,230,255,.18);border-radius:8px;cursor:pointer;transition:background .12s,border-color .12s}'
      +'#voyage-helm .vd:hover{background:rgba(0,255,255,.08);border-color:rgba(120,230,255,.5)}'
      +'#voyage-helm .vd.sel{background:rgba(0,255,255,.12);border-color:#58e6ff}'
      +'#voyage-helm .vd small{color:#7fb2c8;font-size:10px}'
      +'#voyage-helm .vact{width:100%;margin-top:8px;padding:8px;border-radius:8px;border:1px solid #f5b301;'
      +'background:#3a2d05;color:#ffd76a;font:700 12px ui-monospace,monospace;letter-spacing:.1em;cursor:pointer}'
      +'#voyage-helm .vact:hover{background:#5a4608}'
      +'#voyage-status{margin-top:6px;font-size:11px;color:#9fe6ff}'
      +'#voyage-bar{height:5px;border-radius:3px;background:rgba(120,230,255,.15);margin-top:6px;overflow:hidden}'
      +'#voyage-bar>i{display:block;height:100%;width:0;background:linear-gradient(90deg,#58e6ff,#f5b301);transition:width .2s}';
    document.head.appendChild(s);
  }
  function build(){
    css();
    el=document.createElement('div'); el.id='voyage-helm'; el.className='hudl-panel';
    el.innerHTML='<h6>⛵ VOYAGE HELM</h6><div id="voyage-rows"></div>'
      +'<div id="voyage-act"></div>'
      +'<div id="voyage-status">pick a destination → set course</div>'
      +'<div id="voyage-bar"><i></i></div>';
    document.body.appendChild(el);
    rows=el.querySelector('#voyage-rows'); statusEl=el.querySelector('#voyage-status'); actEl=el.querySelector('#voyage-act');
    DESTS.forEach(function(d){
      var r=document.createElement('div'); r.className='vd'; r.dataset.k=d.key;
      r.innerHTML='<span>'+d.label+'</span><small></small>'; r._km=r.querySelector('small');
      r.addEventListener('click',function(){ if(V.state==='TRANSIT')return; select(d); }); rows.appendChild(r);
    });
    makeDraggable(el, el.querySelector('h6'));
    renderAct();
  }
  function select(d){
    V.dest=d; V.state='MUSTER';
    [].forEach.call(rows.children,function(r){ r.classList.toggle('sel', r.dataset.k===d.key); });
    statusEl.textContent='course set: '+d.label.replace(/^..\s/,'');
    renderAct();
  }
  function renderAct(){
    actEl.innerHTML='';
    if(V.state==='MUSTER' && V.dest){ btn('🚀 LAUNCH', launch); }
    else if(V.state==='ARRIVED'){ btn('📍 PLANT MARKER', plant); }
    else if(V.state==='LOGGED'){ btn('↻ NEW VOYAGE', reset); }
  }
  function btn(txt,fn){ var b=document.createElement('button'); b.className='vact'; b.textContent=txt; b.onclick=fn; actEl.appendChild(b); }

  // tiny self-contained drag (title bar handle); leaves the field's camera alone
  function makeDraggable(box,handle){
    handle.addEventListener('pointerdown',function(e){ if(e.target.closest('button'))return; e.preventDefault();
      var r=box.getBoundingClientRect(),sx=e.clientX,sy=e.clientY,ox=r.left,oy=r.top; box.style.transform='none';
      function mv(ev){ box.style.left=(ox+ev.clientX-sx)+'px'; box.style.top=(oy+ev.clientY-sy)+'px'; }
      function up(){ document.removeEventListener('pointermove',mv); document.removeEventListener('pointerup',up); }
      document.addEventListener('pointermove',mv); document.addEventListener('pointerup',up); });
  }

  // ── voyage actions ──
  function launch(){
    if(V.state!=='MUSTER'||!V.dest) return;
    // TAKE THE CAMERA. field-onion-layer owns it in ORBIT/TOP-DOWN/CHASE and lerps it toward its own
    // targets every frame, so a transit's position writes are silently erased — measured 2026-07-29
    // while flying to XELA: the distance oscillated around 3,400u and never closed. FREE is the mode
    // that yields (field-onion-layer.js:600 returns early), so a voyage must ask for it.
    try{ if(window.__fieldCam && window.__fieldCam.state().mode !== 0) window.__fieldCam.setMode(0); }catch(e){}
    var cam=window.__dfCam, tgt=V.dest.pos();
    V.from=cam.position.clone();
    var dir=V.from.clone().sub(tgt).normalize();
    // standU/arrU = an ABSOLUTE standoff in field units, for destinations far smaller than a planet.
    // XELA is drawn at the 0.4u view clamp (≈25 km apparent); the old stand:1.6 meant 1.6·R = 160u, so
    // arriving at the ship put the camera 10,000 km away from a 25 km object — a speck. Planets keep
    // their R-relative standoff.
    var standU = (V.dest.standU != null) ? V.dest.standU : V.dest.stand*R;
    V.to=tgt.clone().add(dir.multiplyScalar(standU));   // stand off so we arrive facing it, not inside it
    V.elapsed=0; V.seen=[]; resetEncounters(); V.state='TRANSIT'; renderAct();
    try{ if(window.FieldWarp&&FieldWarp.pulse) FieldWarp.pulse(); }catch(e){}
    statusEl.textContent='⚡ warp engaged — en route';
  }
  function easeInOut(t){ return t<.5? 2*t*t : 1-Math.pow(-2*t+2,2)/2; }
  function arrive(){
    V.state='ARRIVED'; renderAct();
    statusEl.textContent='✓ arrived · '+V.dest.label.replace(/^..\s/,'')+' — plant your mark';
  }
  function plant(){
    if(V.state!=='ARRIVED') return;
    var p=V.dest.pos(); dropBeacon(p, V.dest.label);
    V.state='LOGGED'; renderAct();
    var when=new Date(refs().moonMesh? Date.now():Date.now());
    logCard({ dest:V.dest.label, at:when, events:V.seen.slice() });
    statusEl.textContent='🕯 voyage logged';
  }
  function reset(){ V.state='IDLE'; V.dest=null; if(V.bar())V.bar().style.width='0';
    [].forEach.call(rows.children,function(r){ r.classList.remove('sel'); }); statusEl.textContent='pick a destination → set course'; renderAct(); }
  V.bar=function(){ return el&&el.querySelector('#voyage-bar>i'); };

  // ── a beacon = a glowing octahedron + halo left at the real coordinate ──
  function dropBeacon(pos,label){
    var sc=window.__earthRoot || window.__dfScene; var g=new T.Group();
    var m=new T.Mesh(new T.OctahedronGeometry(R*0.05,0), new T.MeshBasicMaterial({color:0xffd76a}));
    var halo=new T.Mesh(new T.SphereGeometry(R*0.11,16,16), new T.MeshBasicMaterial({color:0xffd76a,transparent:true,opacity:.28,depthWrite:false}));
    g.add(m); g.add(halo); g.position.copy(pos); g.userData.spin=true; sc.add(g); V.beacons.push(g);
  }

  // ── log card ──
  function logCard(rec){
    if(cardEl) cardEl.remove();
    cardEl=document.createElement('div'); cardEl.className='hudl-panel'; cardEl.style.cssText=
      'position:fixed;bottom:150px;left:50%;transform:translateX(-50%);z-index:60;min-width:240px;'
      +'background:rgba(10,14,30,.9);border:1px solid #f5b301;border-radius:12px;padding:12px 14px;color:#ffe9b0;'
      +'font:12px ui-monospace,monospace;box-shadow:0 10px 34px rgba(0,0,0,.6)';
    var ev=rec.events.length? rec.events.join(' · ') : 'a quiet crossing';
    cardEl.innerHTML='<div style="color:#f5b301;letter-spacing:.16em;font-weight:700;margin-bottom:6px">🕯 VOYAGE LOG</div>'
      +'<div>dest: <b>'+rec.dest.replace(/^..\s/,'')+'</b></div>'
      +'<div style="color:#c9a">'+rec.at.toISOString().slice(0,16).replace('T',' ')+' UTC</div>'
      +'<div style="margin-top:5px;color:#9fe6ff">encounters: '+ev+'</div>'
      +'<div style="margin-top:8px;font-size:10px;color:#7a6">tap NEW VOYAGE to sail again</div>';
    document.body.appendChild(cardEl);
    setTimeout(function(){ if(cardEl){ cardEl.style.transition='opacity 1s'; cardEl.style.opacity='0'; setTimeout(function(){cardEl&&cardEl.remove();cardEl=null;},1000);} }, 9000);
  }

  // ── the tick (own rAF loop; independent of the field's render loop) ──
  function tick(now){
    requestAnimationFrame(tick);
    if(!el) return;
    var dt=Math.min(.05,(now-(V._last||now))/1000); V._last=now;
    // live distance readouts on the Helm rows
    if(V.state!=='TRANSIT'){
      var cam=window.__dfCam;
      [].forEach.call(rows.children,function(r){ var d=DESTS.filter(function(x){return x.key===r.dataset.k;})[0];
        if(d) r._km.textContent=Math.round(u2km(cam.position.distanceTo(d.pos()))).toLocaleString()+' km'; });
    }
    // spin beacons
    V.beacons.forEach(function(b){ b.rotation.y+=dt*0.8; });
    if(V.state!=='TRANSIT') return;
    V.elapsed+=dt;
    var k=Math.min(1,V.elapsed/V.dur), ke=easeInOut(k);
    var tgt=window.__dfTarget;
    tgt.pos.lerpVectors(V.from, V.to, ke);       // the field's loop lerps the camera toward target.pos
    tgt.look.copy(V.dest.pos());                  // auto-pilot: keep the destination framed
    if(V.bar()) V.bar().style.width=Math.round(k*100)+'%';
    encounters();
    // arrive on real proximity to the destination, with the time as a safety cap
    var d=window.__dfCam.position.distanceTo(V.dest.pos());
    if(d < ((V.dest.arrU != null) ? V.dest.arrU : V.dest.arr*R) || k>=1) arrive();
  }
  // ── encounters: REAL shell crossings by altitude, + a satellite-belt ping (real count) + an aurora
  //    storm if NOAA Kp is elevated. Always-something: shell crossings always happen on the climb out.
  var _lastShell=-1;
  function resetEncounters(){ _lastShell=-1; }
  function encounters(){
    var ed=window.__dfCam.position.length();          // earth at origin → distance = altitude proxy
    var idx=-1, i; for(i=0;i<SHELLS.length;i++){ if(ed>=SHELLS[i].r) idx=i; }
    if(idx>_lastShell){
      for(var j=_lastShell+1;j<=idx;j++){
        push('crossed '+SHELLS[j].name);
        if(SHELLS[j].name==='F2 Layer'){ var n=satCount(); if(n) push('satellite belt · '+n+' tracked craft'); }
        if(SHELLS[j].name==='E Layer'||SHELLS[j].name==='F1 Layer'){ var kp=readKp(); if(kp>=5) push('⚡ AURORA STORM · Kp '+kp+' — flying the curtain'); }
      }
    }
    _lastShell=idx;
  }
  function push(msg){ if(V.seen.indexOf(msg)<0){ V.seen.push(msg); flash(msg); } }
  function flash(txt){ statusEl.textContent='⚡ '+txt; }

  // ── boot: wait for the field to be ready, then build + start ──
  var tries=0;
  (function boot(){
    if(ready()){ R=refs().R||100; build(); requestAnimationFrame(tick); return; }
    if(tries++>60) return;   // give up after ~30s
    setTimeout(boot, 500);
  })();
})();
