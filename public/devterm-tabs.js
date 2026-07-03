/* devterm-tabs.js — WS2b of the Wizard Scroll (plan 43): the TOP MENU of CLASSES (lenses).
 * A slim, draggable top bar of "class" tabs — each a lens onto the SAME shared workbench:
 *   🪄 Scroll (tools/palettes) · 🌌 SkyGraph (the big-picture world-tree map) · ⭐ Wishes ·
 *   🗂 Folders (scenes/scrolls) · 🏺 Palace (POEM memory) · 🐕 Crew · ➕ (evolve the frame).
 * Clicking a tab opens its view in a shared, draggable content panel (SkyGraph/Palace embed the real
 * same-origin page in an iframe; Wishes fetches /api/wishlist live). Modules add classes with
 *   DevtermTabs.add({ id, icon, label, url? , onOpen(panelEl)? })  — so the team appends lenses.
 * Injected HUD only; the ttyd root shell + its auth are untouched.
 *
 * Pure helpers slug / labelFor are node-testable: `node devterm-tabs.js`.
 */
(function (root) {
  'use strict';

  function slug(s){ return String(s==null?'':s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'') || 'x'; }
  function labelFor(t){ return (t && (t.icon ? t.icon+' ' : '') + (t.label||t.id)) || ''; }

  if (typeof document === 'undefined') {
    var API0 = { slug: slug, labelFor: labelFor };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(slug('SkyGraph'), 'skygraph');
      assert.strictEqual(slug('The Palace!'), 'the-palace');
      assert.strictEqual(slug(''), 'x');
      assert.strictEqual(labelFor({ icon:'🌌', label:'SkyGraph', id:'sky' }), '🌌 SkyGraph');
      assert.strictEqual(labelFor({ id:'raw' }), 'raw');
      console.log('devterm-tabs self-test: 5/5 OK');
    }
    return;
  }

  var tabs = [], active = null, bar = null, view = null, styled = false;

  function ensureStyle(){
    if (styled) return; styled = true;
    var css = document.createElement('style');
    css.textContent = [
      '#wt-tabs{position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:999995;display:flex;gap:4px;align-items:center;',
        'background:linear-gradient(180deg,rgba(20,14,6,.97),rgba(12,9,4,.97));border:1px solid #b9863c;border-radius:12px;padding:4px 6px;',
        'box-shadow:0 8px 26px rgba(0,0,0,.55);font-family:system-ui,sans-serif;max-width:96vw;overflow-x:auto;}',
      '#wt-tabs .tab{cursor:pointer;white-space:nowrap;font:800 12px system-ui;color:#e8c98c;background:transparent;border:1px solid transparent;border-radius:9px;padding:6px 9px;}',
      '#wt-tabs .tab:hover{background:rgba(255,184,77,.12);}',
      '#wt-tabs .tab.on{background:linear-gradient(#ffb84d,#c86a1e);color:#241000;border-color:#ffd9a0;}',
      '#wt-tabs .grip{color:#7a5a2c;cursor:grab;padding:0 3px;font-size:13px;}',
      '#wt-tab-view{position:fixed;top:46px;left:50%;transform:translateX(-50%);z-index:999994;display:none;',
        'width:min(94vw,860px);height:min(72vh,620px);background:rgba(12,9,4,.98);border:1px solid #b9863c;border-radius:12px;',
        'box-shadow:0 18px 50px rgba(0,0,0,.7);overflow:hidden;flex-direction:column;}',
      '#wt-tab-view.show{display:flex;}',
      '#wt-tab-view .vh{display:flex;justify-content:space-between;align-items:center;padding:7px 11px;background:rgba(185,134,60,.12);color:#e8c98c;font:800 12px system-ui;letter-spacing:1px;}',
      '#wt-tab-view .vh .x{cursor:pointer;color:#c89060;}',
      '#wt-tab-view .vb{flex:1;overflow:auto;position:relative;}',
      '#wt-tab-view iframe{width:100%;height:100%;border:0;background:#05060c;}',
      '#wt-tab-view .list{padding:12px;color:#ffe8d2;font:13px system-ui;}',
      '#wt-tab-view .list .r{padding:7px 9px;border-bottom:1px solid #33260f;}'
    ].join('');
    document.head.appendChild(css);
  }

  function build(){
    ensureStyle();
    bar = document.createElement('div'); bar.id = 'wt-tabs';
    bar.innerHTML = '<span class="grip" title="drag the menu">⠿</span>';
    view = document.createElement('div'); view.id = 'wt-tab-view';
    view.innerHTML = '<div class="vh"><span id="wt-tab-title">—</span><span class="x" title="close">✕</span></div><div class="vb" id="wt-tab-body"></div>';
    document.body.appendChild(bar); document.body.appendChild(view);
    view.querySelector('.x').addEventListener('click', function(){ view.classList.remove('show'); setActive(null); });
    // persist the menu position (lazy-load draggable if needed)
    function drag(){ if (root.Draggable) root.Draggable.make(bar, { key: 'devterm-tabs-pos' }); }
    if (root.Draggable) drag(); else { var s=document.createElement('script'); s.src='/farmforge/lib/draggable.js?v=2'; s.onload=drag; s.onerror=function(){}; document.head.appendChild(s); }
  }

  function setActive(id){ active = id; if (!bar) return;
    Array.prototype.forEach.call(bar.querySelectorAll('.tab'), function(b){ b.classList.toggle('on', b.dataset.id===id); }); }

  function open(t){
    if (!view) return;
    if (active === t.id){ view.classList.remove('show'); setActive(null); return; }   // toggle off
    setActive(t.id);
    document.getElementById('wt-tab-title').textContent = labelFor(t);
    var body = document.getElementById('wt-tab-body'); body.innerHTML = '';
    view.classList.add('show');
    if (t.url){ var f = document.createElement('iframe'); f.src = t.url; f.title = t.id; body.appendChild(f); }   // same-origin embed (skygraph/palace)
    else if (t.onOpen){ try { t.onOpen(body); } catch(e){ body.innerHTML = '<div class="list">…</div>'; } }
    else body.innerHTML = '<div class="list">(coming soon)</div>';
  }

  function add(t){
    if (!t || !t.id) return; ensureStyle(); if (!bar) build();
    if (tabs.some(function(x){ return x.id===t.id; })) return;
    tabs.push(t);
    var b = document.createElement('div'); b.className = 'tab'; b.dataset.id = t.id; b.textContent = labelFor(t); b.title = t.title || t.label || t.id;
    b.addEventListener('click', function(){ open(t); });
    bar.appendChild(b);
    return b;
  }

  // ── the starter classes (lenses onto the shared workbench) ──
  function wishesView(body){
    body.innerHTML = '<div class="list">loading wishes…</div>';
    fetch('/api/wishlist', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(j){
      var w = (j && j.wishes) || []; var open = w.filter(function(x){ return x.status!=='dispatched' && x.status!=='done'; });
      body.innerHTML = '<div class="list"><div style="color:#e8c98c;margin-bottom:6px">⭐ '+open.length+' open · '+w.length+' total</div>' +
        open.slice(0,60).map(function(x){ return '<div class="r">'+String(x.text||'').replace(/[<>]/g,'').slice(0,140)+'</div>'; }).join('') + '</div>';
    }).catch(function(){ body.innerHTML = '<div class="list">wishing tree unreachable</div>'; });
  }
  function foldersView(body){
    var worlds = [['⭕ Round Table','/roundtable'],['🥚 Eggshell','/egg'],['💃 Ballroom','/ballroom'],['🌟 Star Seed','/starseed'],['🝔 FarmForge','/farm'],['🔮 DreamballForge','/dreamballforge'],['🖥 DevTerm Cockpit','/ballroomdevterm'],['✦ All Worlds','/start']];
    body.innerHTML = '<div class="list">'+worlds.map(function(w){ return '<div class="r" style="cursor:pointer" onclick="window.open(\''+w[1]+'\',\'_blank\')">'+w[0]+' <span style="color:#b9863c">→ open</span></div>'; }).join('')+'</div>';
  }
  function mount(){
    ensureStyle(); build();
    add({ id:'scroll',  icon:'🪄', label:'Scroll',   title:'tools & palettes', onOpen:function(b){ b.innerHTML='<div class="list">🪄 Your tool palettes live on the scroll (drag them anywhere). Close this to use them.</div>'; } });
    add({ id:'skygraph',icon:'🌌', label:'SkyGraph',  title:'the big-picture world-tree: scapes · users · skills', url:'/skygraph/' });
    add({ id:'palace',  icon:'🏺', label:'Palace',    title:'POEM — walkable memory', url:'/egg' });
    add({ id:'wishes',  icon:'⭐', label:'Wishes',    title:'the wishing tree', onOpen:wishesView });
    add({ id:'folders', icon:'🗂', label:'Folders',   title:'scenes & scrolls', onOpen:foldersView });
    add({ id:'crew',    icon:'🐕', label:'Crew',      title:'the crew & Council', onOpen:function(b){ b.innerHTML='<div class="list">🐕 The crew floats on the scroll (heads + speech). Team chat lands here next (WS6).</div>'; } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  root.DevtermTabs = { mount: mount, add: add, open: open, slug: slug, labelFor: labelFor };
})(typeof window !== 'undefined' ? window : globalThis);
