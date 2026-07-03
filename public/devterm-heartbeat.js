/* devterm-heartbeat.js — WS8 of the Wizard Scroll (plan 43): the HEARTBEAT CONDUCTOR.
 * A glassy, sparkly control panel that brings the wishing tree alive on a loop, in-browser. Settings:
 * on/off · auto-on · a TIMER (type minutes) · per-ASPECT toggles (🌱 wishes · 🎯 quests · 🔬 R&D ·
 * 📋 planning · 🔭 overscope · 🏺 POEM) · a green GO. While ON, every N minutes it fires each enabled
 * aspect as a pulse into the 🐕 XIBU box (/api/merlin/respond room 'devterm') — wishes deploy a real
 * open wish from /api/wishlist; the rest post their pulse-prompt. Persists. Registers as a layer + tab
 * (layered functions in the UX). Injected HUD only; the server cron (boop-cycle) stays the always-on baseline.
 *
 * Pure helpers clampMin / pulseFor / enabledList are node-testable: `node devterm-heartbeat.js`.
 */
(function (root) {
  'use strict';

  var ASPECTS = [
    { id:'wishes',    icon:'🌱', label:'Wishes' },
    { id:'quests',    icon:'🎯', label:'Quests' },
    { id:'rnd',       icon:'🔬', label:'R&D' },
    { id:'planning',  icon:'📋', label:'Planning' },
    { id:'overscope', icon:'🔭', label:'Overscope' },
    { id:'poem',      icon:'🏺', label:'Upgrade POEM' }
  ];
  var PULSE = {
    quests:    '🎯 quest pulse — take up the next quest on the board.',
    rnd:       '🔬 R&D pulse — name one thing worth researching next.',
    planning:  '📋 planning pulse — what is the next step on the roadmap?',
    overscope: '🔭 zoom out — is the scope still true? what could we cut?',
    poem:      '🏺 memory pulse — what should we remember from today?'
  };
  function clampMin(n){ n = Math.round(+n); if (n !== n) return 20; return n < 1 ? 1 : (n > 1440 ? 1440 : n); }
  function pulseFor(id, wishText){ if (id === 'wishes') return '🌱 the wishing tree stirs — a quest for the dojo: ' + (wishText || 'plant a wish'); return PULSE[id] || ('· ' + id); }
  function enabledList(aspects){ var o = []; for (var i=0;i<ASPECTS.length;i++){ if (aspects && aspects[ASPECTS[i].id]) o.push(ASPECTS[i].id); } return o; }

  if (typeof document === 'undefined') {
    var API0 = { clampMin: clampMin, pulseFor: pulseFor, enabledList: enabledList, ASPECTS: ASPECTS };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(clampMin(0), 1); assert.strictEqual(clampMin(5), 5); assert.strictEqual(clampMin(99999), 1440); assert.strictEqual(clampMin('x'), 20);
      assert.ok(pulseFor('wishes','build the table').indexOf('build the table') >= 0);
      assert.ok(pulseFor('rnd').indexOf('🔬') === 0);
      assert.deepStrictEqual(enabledList({ wishes:true, rnd:false, poem:true }), ['wishes','poem']);
      assert.strictEqual(enabledList({}).length, 0);
      console.log('devterm-heartbeat self-test: 7/7 OK');
    }
    return;
  }

  var KEY = 'devterm-heartbeat', S = load(), timer = null, bodyEl = null;
  function load(){ try { return Object.assign({ on:false, autoOn:false, minutes:20, aspects:{ wishes:true } }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch(e){ return { on:false, autoOn:false, minutes:20, aspects:{ wishes:true } }; } }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} }

  function toXibu(text){ fetch('/api/merlin/respond', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text:text, room:'devterm' }) }).catch(function(){}); }
  function fireAspect(id){
    if (id === 'wishes'){
      fetch('/api/wishlist', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(j){
        var w = ((j && j.wishes) || []).filter(function(x){ return x.status!=='dispatched' && x.status!=='done'; });
        if (!w.length){ return; } var idx = (S._wi || 0) % w.length; S._wi = idx + 1; save();
        toXibu(pulseFor('wishes', String(w[idx].text||'').slice(0,200))); }).catch(function(){});
    } else toXibu(pulseFor(id));
  }
  function beat(){ enabledList(S.aspects).forEach(fireAspect); if (root.Chime && root.Chime.ping) try { root.Chime.ping(); } catch(e){} pulseHeart(); }
  function start(){ stop(); if (!S.on) return; beat(); timer = setInterval(beat, clampMin(S.minutes) * 60000); }
  function stop(){ if (timer){ clearInterval(timer); timer = null; } }
  function pulseHeart(){ if (bodyEl){ var h = bodyEl.querySelector('.hb-heart'); if (h){ h.style.transform = 'scale(1.4)'; setTimeout(function(){ h.style.transform = ''; }, 250); } } }

  function ensureStyle(){
    if (document.getElementById('hb-style')) return; var css = document.createElement('style'); css.id = 'hb-style';
    css.textContent = [
      '@keyframes hb-shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}',
      '@keyframes hb-spark{0%,100%{opacity:.2;transform:scale(.7)}50%{opacity:1;transform:scale(1.2)}}',
      '@keyframes hb-beat{0%,100%{transform:scale(1)}18%{transform:scale(1.28)}36%{transform:scale(1)}}',
      '#hb-panel{position:relative;overflow:hidden;background:linear-gradient(135deg,rgba(20,30,45,.72),rgba(10,18,30,.72));',
        '-webkit-backdrop-filter:blur(12px) saturate(1.4);backdrop-filter:blur(12px) saturate(1.4);border:1px solid rgba(159,230,255,.45);',
        'border-radius:14px;padding:14px;color:#eaf3ff;font-family:system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.5),0 0 30px rgba(111,216,255,.18) inset;}',
      '#hb-panel::before{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.14) 50%,transparent 70%);background-size:200% 100%;animation:hb-shimmer 6s linear infinite;pointer-events:none;}',
      '#hb-panel .spark{position:absolute;width:4px;height:4px;border-radius:50%;background:#bfefff;box-shadow:0 0 8px #6fd8ff;animation:hb-spark 2.6s ease-in-out infinite;pointer-events:none;}',
      '#hb-panel h4{margin:0 0 10px;font:800 13px system-ui;letter-spacing:2px;color:#bfefff;display:flex;align-items:center;gap:8px;position:relative;}',
      '#hb-panel .hb-heart{font-size:18px;transition:transform .25s;}',
      '#hb-panel.on .hb-heart{animation:hb-beat 1.4s ease-in-out infinite;}',
      '#hb-panel .row{display:flex;align-items:center;gap:9px;margin:9px 0;font-size:12px;position:relative;}',
      '#hb-panel .tmr{width:64px;background:rgba(4,12,20,.7);color:#bfefff;border:1px solid #2f4a5a;border-radius:8px;padding:7px;font:700 14px system-ui;text-align:center;}',
      '#hb-panel .asp{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:10px 0;position:relative;}',
      '#hb-panel .a{cursor:pointer;display:flex;align-items:center;gap:6px;padding:8px;border-radius:9px;border:1px solid #2f4a5a;background:rgba(255,255,255,.04);font:700 11px system-ui;color:#9fc0d8;}',
      '#hb-panel .a.on{border-color:#6fd8ff;background:linear-gradient(rgba(111,216,255,.18),rgba(111,216,255,.06));color:#eaf3ff;box-shadow:0 0 12px rgba(111,216,255,.3);}',
      '#hb-panel .tog{cursor:pointer;font:800 11px system-ui;padding:5px 10px;border-radius:8px;border:1px solid #2f4a5a;background:#16202c;color:#9fc0d8;}',
      '#hb-panel .tog.on{background:linear-gradient(#6fd8ff,#2b9fd0);color:#042634;border-color:#bfefff;}',
      '#hb-panel .go{cursor:pointer;width:100%;margin-top:10px;border:none;border-radius:11px;padding:13px;font:900 15px system-ui;color:#053316;',
        'background:linear-gradient(#9effa0,#2bd04f);box-shadow:0 4px 0 #157a30,0 0 20px rgba(158,255,160,.5);letter-spacing:1px;position:relative;}',
      '#hb-panel .go:active{transform:translateY(3px);box-shadow:0 0 0 #157a30;}',
      '#hb-panel .wl{margin-top:10px;font-size:11px;color:#9fc0d8;position:relative;} #hb-panel .wl .r{padding:5px 7px;border-bottom:1px solid #1e2c38;}'
    ].join('');
    document.head.appendChild(css);
  }

  function view(panel){
    ensureStyle(); bodyEl = panel;
    var sp = ''; for (var i=0;i<7;i++){ sp += '<span class="spark" style="left:'+(8+i*13)+'%;top:'+(10+(i*29)%80)+'%;animation-delay:'+(i*0.35)+'s"></span>'; }
    panel.innerHTML = '<div id="hb-panel" class="'+(S.on?'on':'')+'">' + sp +
      '<h4><span class="hb-heart">💓</span> HEARTBEAT — bring the tree alive</h4>' +
      '<div class="row"><span class="tog '+(S.on?'on':'')+'" data-t="on">'+(S.on?'● ON':'○ OFF')+'</span>' +
        '<span class="tog '+(S.autoOn?'on':'')+'" data-t="auto">auto-on</span>' +
        '<span style="margin-left:auto">every</span><input class="tmr" type="number" min="1" max="1440" value="'+clampMin(S.minutes)+'"><span>min</span></div>' +
      '<div class="asp">' + ASPECTS.map(function(a){ return '<div class="a'+(S.aspects[a.id]?' on':'')+'" data-a="'+a.id+'">'+a.icon+' '+a.label+'</div>'; }).join('') + '</div>' +
      '<button class="go">▶ GO — pulse now &amp; loop</button>' +
      '<div class="wl" id="hb-wl">loading wishlist…</div></div>';
    panel.querySelector('.tmr').addEventListener('change', function(){ S.minutes = clampMin(this.value); this.value = S.minutes; save(); if (S.on) start(); });
    Array.prototype.forEach.call(panel.querySelectorAll('.tog'), function(t){ t.addEventListener('click', function(){
      if (t.dataset.t === 'on'){ S.on = !S.on; } else { S.autoOn = !S.autoOn; }
      save(); if (t.dataset.t === 'on'){ S.on ? start() : stop(); } view(panel); }); });
    Array.prototype.forEach.call(panel.querySelectorAll('.a'), function(a){ a.addEventListener('click', function(){ var id = a.dataset.a; S.aspects[id] = !S.aspects[id]; save(); a.classList.toggle('on', !!S.aspects[id]); }); });
    panel.querySelector('.go').addEventListener('click', function(){ S.on = true; save(); start(); view(panel); });
    // the wishlist (of course)
    fetch('/api/wishlist', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(j){
      var w = ((j && j.wishes) || []).filter(function(x){ return x.status!=='dispatched' && x.status!=='done'; });
      var wl = panel.querySelector('#hb-wl'); if (!wl) return;
      wl.innerHTML = '<div style="color:#bfefff;margin-bottom:4px">🌱 '+w.length+' open wishes</div>' + w.slice(0,6).map(function(x){ return '<div class="r">'+String(x.text||'').replace(/[<>]/g,'').slice(0,80)+'</div>'; }).join('');
    }).catch(function(){});
  }

  function mount(){
    if (S.autoOn && S.on) start();
    function regLayer(){ if (root.DevtermLayers) root.DevtermLayers.register({ id:'front-heartbeat', name:'💓 Heartbeat', tier:'front', el:document.getElementById('wt-tab-view') }); }
    function reg(){ if (root.DevtermTabs){ root.DevtermTabs.add({ id:'heartbeat', icon:'💓', label:'Heartbeat', title:'the living heartbeat — timer + aspects that bring the wishing tree alive', onOpen: view }); regLayer(); } else setTimeout(reg, 500); }
    reg();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  root.DevtermHeartbeat = { mount: mount, view: view, start: start, stop: stop, beat: beat, clampMin: clampMin, pulseFor: pulseFor, enabledList: enabledList };
})(typeof window !== 'undefined' ? window : globalThis);
