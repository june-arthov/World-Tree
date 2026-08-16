/* devterm-layers.js — LY1 of plan 44: the Photoshop LAYERS panel for the scroll frame.
 * A grabbable panel that surfaces every HUD layer (front UX · mid · back terminal · hidden) with, per
 * layer: 👁 show/hide, and an expand ▸ button that opens SUB-FIELDS of properties — opacity, blend
 * mode, and tier (front/mid/back/hidden) so you can bring a hidden layer to front. One registry ends
 * the scattered-z-index wars: modules call DevtermLayers.register({id,name,el,tier,blend}). A layer is
 * a node — the seed of node-to-node wiring in 3D VR (LY4-6). Injected HUD only; root shell untouched.
 *
 * Pure helpers tierZ / clamp01 are node-testable: `node devterm-layers.js`.
 */
(function (root) {
  'use strict';

  // MEASURED against the live HUD, not guessed (devterm2 found the regression 2026-08-16). The
  // background compositor/stage sits at 2147483630, the frame at 640, and the control bars — dt-pod
  // (645) and dt-mobile-bar (646) — at the top. The registry used to anchor 'front' at 999996, which
  // is ~2 BILLION z-levels BELOW the compositor, so any panel brought "to front" rendered UNDER the
  // wallpaper: it looked half-there, not broken. The registry meant to end the z-war had been left
  // behind when the war climbed to INT_MAX. Rebased into the live band:
  //   front  — above the frame, BELOW the control bars, so a front panel is visible yet never covers
  //            the pod or the mobile bar (the same slot devterm-vault's tab sensibly chose).
  //   mid    — above the compositor/stage, below the frame.
  //   back   — just above the wallpaper, so a "back" layer is still readable rather than buried.
  //   hidden — genuinely out.
  var COMPOSITOR_FLOOR = 2147483630;   // dtc-stage — anything at/below this is under the wallpaper
  var CONTROL_BARS = 2147483645;       // dt-pod / dt-mobile-bar — a panel must stay below these
  function tierZ(t){ return ({ front: 2147483644, mid: 2147483638, back: 2147483632, hidden: 0 })[t]; }   // undefined for unknown tier
  function clamp01(v){ v = +v; if (v !== v) return 1; return v < 0 ? 0 : (v > 1 ? 1 : v); }

  if (typeof document === 'undefined') {
    var API0 = { tierZ: tierZ, clamp01: clamp01 };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(tierZ('front') > tierZ('mid'), true);
      assert.strictEqual(tierZ('mid') > tierZ('back'), true);
      assert.strictEqual(tierZ('back') > tierZ('hidden'), true);
      assert.strictEqual(tierZ('nope'), undefined);
      // THE REGRESSION devterm2 caught: front must sit ABOVE the background compositor, or a panel
      // brought to front renders under the wallpaper. And front must stay BELOW the control bars, or a
      // registered panel could cover the pod / mobile bar.
      assert.ok(tierZ('front') > COMPOSITOR_FLOOR, 'front renders ABOVE the wallpaper, not under it');
      assert.ok(tierZ('back') > COMPOSITOR_FLOOR, 'even back stays above the wallpaper — a back layer is readable');
      assert.ok(tierZ('front') < CONTROL_BARS, 'front never covers the pod / mobile-bar controls');
      assert.strictEqual(clamp01(1.5), 1); assert.strictEqual(clamp01(-1), 0); assert.strictEqual(clamp01(0.5), 0.5); assert.strictEqual(clamp01('x'), 1);
      // Was a hard-coded '8/8' that drifted the moment an assertion was added. assert throws on
      // failure, so reaching this line IS the result — say what it proves, not a number that lies.
      console.log('devterm-layers self-test PASS — tiers ordered front>mid>back>hidden, front above the '
        + 'compositor floor and below the control bars (the regression devterm2 caught cannot return)');
    }
    return;
  }

  var TIERS = ['front','mid','back','hidden'], BLENDS = ['normal','screen','lighten','multiply','overlay'];
  var layers = {}, order = [], panel = null, list = null, styled = false;
  var KEY = 'devterm-layers-state';
  function saveState(){ try { var s = {}; for (var id in layers){ var L = layers[id]; s[id] = { visible:L.visible, opacity:L.opacity, blend:L.blend, tier:L.tier, expanded:L.expanded, reveals:L.reveals }; } localStorage.setItem(KEY, JSON.stringify(s)); return s; } catch(e){} }
  function loadState(){ try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch(e){ return {}; } }

  function apply(L){
    var el = L.el; if (!el) return;
    el.style.display = L.visible ? '' : 'none';
    el.style.opacity = String(L.opacity);
    el.style.mixBlendMode = (L.blend && L.blend !== 'normal') ? L.blend : '';
    var z = tierZ(L.tier); if (z !== undefined && L.tier !== 'back') el.style.zIndex = String(z);
  }

  function ensureStyle(){
    if (styled) return; styled = true;
    var css = document.createElement('style');
    css.textContent = [
      '#wt-ly-b{position:fixed;top:8px;left:8px;z-index:999997;cursor:pointer;width:34px;height:34px;display:flex;align-items:center;justify-content:center;',
        'background:linear-gradient(160deg,#12202c,#0a141c);border:2px solid #6fd8ff;border-radius:9px;color:#bfefff;font:16px system-ui;box-shadow:0 0 12px rgba(111,216,255,.35);}',
      '#wt-ly{position:fixed;top:50px;left:8px;z-index:999996;display:none;width:min(90vw,300px);max-height:74vh;overflow:auto;',
        'background:linear-gradient(180deg,rgba(10,18,26,.98),rgba(6,12,18,.98));border:1px solid #6fd8ff;border-radius:13px;padding:10px;',
        '-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:0 16px 46px rgba(0,0,0,.7),0 0 22px rgba(111,216,255,.12) inset;font-family:system-ui,sans-serif;color:#cfe9ff;}',
      '#wt-ly.show{display:block;}',
      '#wt-ly h4{margin:0 0 8px;font:800 12px system-ui;letter-spacing:2px;color:#6fd8ff;display:flex;justify-content:space-between;}',
      '#wt-ly h4 .x{cursor:pointer;color:#7a97ab;}',
      '#wt-ly .ly{border:1px solid #223442;border-radius:10px;margin:5px 0;background:rgba(255,255,255,.02);}',
      '#wt-ly .lh{display:flex;align-items:center;gap:8px;padding:8px 9px;cursor:pointer;}',
      '#wt-ly .lh .eye{cursor:pointer;font-size:15px;width:20px;text-align:center;}',
      '#wt-ly .lh .nm{flex:1;font:700 12px system-ui;color:#eaf3ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '#wt-ly .lh .tg{font:700 9px system-ui;color:#8fb6d8;border:1px solid #2f4a5a;border-radius:6px;padding:2px 5px;}',
      '#wt-ly .lh .car{color:#6fd8ff;font-size:11px;}',
      '#wt-ly .ly.off .nm,#wt-ly .ly.off .tg{opacity:.4;}',
      '#wt-ly .sub{display:none;padding:4px 10px 10px;border-top:1px solid #223442;}',
      '#wt-ly .ly.open .sub{display:block;}',
      '#wt-ly .fld{display:flex;align-items:center;gap:8px;margin:7px 0;font:11px system-ui;color:#9fc0d8;}',
      '#wt-ly .fld label{width:56px;} #wt-ly .fld input[type=range]{flex:1;} #wt-ly .fld select{flex:1;background:#0e2230;color:#cfe9ff;border:1px solid #2f4a5a;border-radius:6px;padding:4px;}',
      '#wt-ly .fld .v{width:34px;text-align:right;color:#6fd8ff;}',
      '#wt-ly .qk{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;}',
      '#wt-ly .qk button{cursor:pointer;flex:1;min-width:60px;font:700 10px system-ui;color:#bfefff;background:#0e2230;border:1px solid #2f4a5a;border-radius:7px;padding:6px 4px;}',
      '#wt-ly .qk button:hover{border-color:#6fd8ff;box-shadow:0 0 10px rgba(111,216,255,.4);color:#eaf3ff;}'
    ].join('');
    css.textContent += ' #wt-ly-setups .wt-ly-sbtn{min-height:44px;padding:0 9px;border:1px solid #24405c;background:#0d1626;color:#7fa8c8;font:700 11px ui-monospace,monospace;cursor:pointer}';
    document.head.appendChild(css);
  }

  function build(){
    ensureStyle();
    var btn = document.createElement('div'); btn.id = 'wt-ly-b'; btn.title = 'Layers'; btn.textContent = '🗂';
    panel = document.createElement('div'); panel.id = 'wt-ly';
    panel.innerHTML = '<h4>🗂 LAYERS <span><span class="g" title="graph view" style="cursor:pointer;color:#9fc0d8;margin-right:10px">◇ graph</span><span class="x" title="close">✕</span></span></h4><svg id="wt-ly-graph" style="display:none;width:100%;height:150px;background:rgba(4,12,20,.5);border:1px solid #223442;border-radius:9px;margin-bottom:8px"></svg><div id="wt-ly-list"></div>';
    document.body.appendChild(btn); document.body.appendChild(panel);
    list = panel.querySelector('#wt-ly-list');
    // NAMED SETUPS bar — compose an arrangement, name it, save it; recall or delete any saved setup.
    // Each devterm keeps its own setups (localStorage, per box); the live autosave is untouched by saving.
    (function () {
      var bar = document.createElement('div'); bar.id = 'wt-ly-setups';
      bar.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;padding:6px 8px;border-top:1px solid #24405c';
      bar.innerHTML = '<input id="wt-ly-name" placeholder="name this setup" '
        + 'style="flex:1;min-width:90px;min-height:44px;background:#0a1220;border:1px solid #24405c;'
        + 'border-radius:8px;color:#dff;padding:0 8px;font:11px ui-monospace,monospace">'
        + '<button id="wt-ly-save" class="wt-ly-sbtn" style="border-color:#58e6ff;color:#58e6ff">save</button>'
        + '<select id="wt-ly-pick" style="min-height:44px;background:#0a1220;border:1px solid #24405c;'
        + 'border-radius:8px;color:#7fa8c8;font:11px ui-monospace,monospace;padding:0 6px"></select>'
        + '<button id="wt-ly-load" class="wt-ly-sbtn">load</button>'
        + '<button id="wt-ly-share" class="wt-ly-sbtn" title="share the picked setup to the board">⇧</button>'
        + '<button id="wt-ly-pull" class="wt-ly-sbtn" title="pull shared layouts from the board">⤓</button>'
        + '<button id="wt-ly-live" class="wt-ly-sbtn" title="live sync this desk with other devterms (off by default)">⇄</button>'
        + '<button id="wt-ly-del" class="wt-ly-sbtn">✕</button>';
      panel.appendChild(bar);
      function refreshSetups() {
        var pick = bar.querySelector('#wt-ly-pick'); var names = listSetups();
        pick.innerHTML = names.length
          ? names.map(function (n) { return '<option>' + n.replace(/[<>&]/g, '') + '</option>'; }).join('')
          : '<option value="">no setups yet</option>';
      }
      bar.querySelector('#wt-ly-save').onclick = function () {
        var nm = bar.querySelector('#wt-ly-name').value; if (!nm.trim()) return;
        saveSetup(nm); bar.querySelector('#wt-ly-name').value = ''; refreshSetups();
      };
      bar.querySelector('#wt-ly-load').onclick = function () {
        var nm = bar.querySelector('#wt-ly-pick').value; if (nm) { loadSetup(nm); render(); }
      };
      bar.querySelector('#wt-ly-del').onclick = function () {
        var nm = bar.querySelector('#wt-ly-pick').value; if (nm) { deleteSetup(nm); refreshSetups(); }
      };
      bar.querySelector('#wt-ly-share').onclick = function () {
        var nm = bar.querySelector('#wt-ly-pick').value; if (!nm) return;
        var b = bar.querySelector('#wt-ly-share'); b.textContent = '…';
        shareSetup(nm).then(function (j) { b.textContent = (j && j.ok) ? '✓' : '⚠';
          setTimeout(function () { b.textContent = '⇧'; }, 1400); });
      };
      bar.querySelector('#wt-ly-pull').onclick = function () {
        var b = bar.querySelector('#wt-ly-pull'); b.textContent = '…';
        pullLayouts().then(function (j) { b.textContent = (j && j.ok) ? ('+' + j.added) : '⚠';
          refreshSetups(); setTimeout(function () { b.textContent = '⤓'; }, 1600); });
      };
      bar.querySelector('#wt-ly-live').onclick = function () {
        var b = bar.querySelector('#wt-ly-live');
        if (liveSyncOn()) { disableLiveSync(); b.textContent = '⇄'; b.style.color = '#7fa8c8'; b.style.borderColor = '#24405c'; }
        else { enableLiveSync(); b.textContent = '⇄●'; b.style.color = '#58e6ff'; b.style.borderColor = '#58e6ff'; }
      };
      refreshSetups();
    })();
    btn.addEventListener('click', function(){ panel.classList.toggle('show'); if (panel.classList.contains('show')) render(); });
    panel.querySelector('.x').addEventListener('click', function(){ panel.classList.remove('show'); });
    panel.querySelector('.g').addEventListener('click', function(){ var g = panel.querySelector('#wt-ly-graph'); var on = g.style.display === 'none'; g.style.display = on ? 'block' : 'none'; this.style.color = on ? '#6fd8ff' : '#9fc0d8'; if (on) drawGraph(); });
    // grab: the panel is draggable + persists (lazy-load draggable)
    function drag(){ if (root.Draggable){ root.Draggable.make(panel, { key:'devterm-ly-pos' }); root.Draggable.make(btn, { key:'devterm-ly-btn' }); } }
    if (root.Draggable) drag(); else { var s = document.createElement('script'); s.src = '/farmforge/lib/draggable.js?v=2'; s.onload = drag; s.onerror = function(){}; document.head.appendChild(s); }
  }

  function register(spec){
    if (!spec || !spec.id) return; if (!panel) build();
    var saved = loadState()[spec.id] || {};
    var L = layers[spec.id];
    if (!L){ L = layers[spec.id] = {}; order.push(spec.id); }
    L.id = spec.id; L.name = spec.name || spec.id; L.el = spec.el || L.el || null;
    L.tier = saved.tier || L.tier || spec.tier || 'mid';
    L.blend = saved.blend || L.blend || spec.blend || 'normal';
    L.opacity = (saved.opacity != null ? saved.opacity : (L.opacity != null ? L.opacity : 1));
    L.visible = (saved.visible != null ? saved.visible : (L.visible != null ? L.visible : true));
    L.expanded = saved.expanded || false;
    L.reveals = (saved.reveals != null ? saved.reveals : (L.reveals || spec.reveals || ''));   // node link: this layer reveals ->
    apply(L); render();
    return L;
  }

  function render(){
    if (!list) return;
    // front first, then mid, back, hidden
    var sorted = order.slice().sort(function(a,b){ return TIERS.indexOf(layers[a].tier) - TIERS.indexOf(layers[b].tier); });
    list.innerHTML = '';
    sorted.forEach(function(id){ var L = layers[id];
      var row = document.createElement('div'); row.className = 'ly' + (L.visible ? '' : ' off') + (L.expanded ? ' open' : '');
      row.innerHTML =
        '<div class="lh"><span class="eye" title="show/hide">'+(L.visible?'👁':'🙈')+'</span>' +
          '<span class="nm">'+String(L.name).replace(/[<>]/g,'')+'</span><span class="tg">'+L.tier+'</span><span class="car">'+(L.expanded?'▾':'▸')+'</span></div>' +
        '<div class="sub">' +
          '<div class="fld"><label>opacity</label><input type="range" class="op" min="0" max="1" step="0.05" value="'+L.opacity+'"><span class="v">'+Math.round(L.opacity*100)+'%</span></div>' +
          '<div class="fld"><label>blend</label><select class="bl">'+BLENDS.map(function(b){return '<option'+(b===L.blend?' selected':'')+'>'+b+'</option>';}).join('')+'</select></div>' +
          '<div class="fld"><label>tier</label><select class="ti">'+TIERS.map(function(t){return '<option'+(t===L.tier?' selected':'')+'>'+t+'</option>';}).join('')+'</select></div>' +
          '<div class="fld"><label>reveals →</label><select class="rv"><option value="">(none)</option>'+order.filter(function(o){return o!==id;}).map(function(o){return '<option value="'+o+'"'+(o===L.reveals?' selected':'')+'>'+String(layers[o].name).replace(/[<>]/g,'')+'</option>';}).join('')+'</select></div>' +
          '<div class="qk"><button data-q="solo">◉ solo</button><button data-q="glow">✨ glow</button><button data-q="ghost">👻 ghost</button><button data-q="reset">↺ reset</button></div>' +
        '</div>';
      var eye = row.querySelector('.eye'), head = row.querySelector('.lh');
      head.addEventListener('click', function(e){ if (e.target === eye) return; L.expanded = !L.expanded; render(); saveState(); });
      eye.addEventListener('click', function(e){ e.stopPropagation(); L.visible = !L.visible; if (L.visible) revealChain(L, {}); apply(L); render(); saveState(); });
      row.querySelector('.op').addEventListener('input', function(){ L.opacity = clamp01(this.value); apply(L); this.parentNode.querySelector('.v').textContent = Math.round(L.opacity*100)+'%'; saveState(); });
      row.querySelector('.bl').addEventListener('change', function(){ L.blend = this.value; apply(L); saveState(); });
      row.querySelector('.ti').addEventListener('change', function(){ L.tier = this.value; apply(L); render(); saveState(); });   // bring hidden -> front here
      row.querySelector('.rv').addEventListener('change', function(){ L.reveals = this.value; saveState(); if (L.reveals && L.visible) revealChain(L, {}); apply(L); });
      Array.prototype.forEach.call(row.querySelectorAll('.qk button'), function(qb){ qb.addEventListener('click', function(e){ e.stopPropagation(); quick(L, qb.dataset.q); }); });
      list.appendChild(row);
    });
    drawGraph();
  }

  // ◇ graph view (LY4 capstone): layers as nodes in tier-lanes, reveal-links as arrows — SkyGraph-lite
  function drawGraph(){
    var svg = panel && panel.querySelector('#wt-ly-graph'); if (!svg || svg.style.display === 'none') return;
    var W = svg.clientWidth || 260, H = 150, laneY = { front:26, mid:60, back:94, hidden:128 }, pos = {};
    var byTier = { front:[], mid:[], back:[], hidden:[] };
    order.forEach(function(id){ (byTier[layers[id].tier] || byTier.mid).push(id); });
    var NS = 'http://www.w3.org/2000/svg', out = ['<defs><marker id="wt-ar" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0,0L6,3L0,6" fill="#6fd8ff"/></marker></defs>'];
    Object.keys(byTier).forEach(function(t){ var arr = byTier[t]; arr.forEach(function(id, i){ var x = 26 + i * ((W-52)/Math.max(1,arr.length-1||1)); if (arr.length===1) x = W/2; pos[id] = { x:x, y:laneY[t] }; }); });
    Object.keys(laneY).forEach(function(t){ out.push('<text x="4" y="'+(laneY[t]-10)+'" fill="#4a6478" font-size="8" font-family="system-ui">'+t+'</text>'); });
    // reveal arrows
    order.forEach(function(id){ var L = layers[id]; if (L.reveals && pos[id] && pos[L.reveals]){ var a=pos[id], b=pos[L.reveals]; out.push('<line x1="'+a.x+'" y1="'+a.y+'" x2="'+b.x+'" y2="'+b.y+'" stroke="#6fd8ff" stroke-width="1.5" opacity=".7" marker-end="url(#wt-ar)"/>'); } });
    // nodes
    order.forEach(function(id){ var L = layers[id], p = pos[id]; if (!p) return;
      out.push('<circle cx="'+p.x+'" cy="'+p.y+'" r="7" fill="'+(L.visible?'#0e2230':'#1a1a1a')+'" stroke="'+(L.visible?'#6fd8ff':'#3a4a56')+'" stroke-width="2"/>');
      out.push('<text x="'+p.x+'" y="'+(p.y+15)+'" fill="#9fc0d8" font-size="8" font-family="system-ui" text-anchor="middle">'+String(L.name).replace(/[<>&]/g,'').split(' ')[0].slice(0,10)+'</text>'); });
    svg.setAttribute('viewBox', '0 0 '+W+' '+H); svg.innerHTML = out.join('');
  }

  // node link (LY4): showing a layer cascades to reveal the layer it points at (cycle-guarded)
  function revealChain(L, seen){ if (!L || seen[L.id]) return; seen[L.id] = 1; var tgt = L.reveals && layers[L.reveals];
    if (tgt){ tgt.visible = true; apply(tgt); revealChain(tgt, seen); } }

  // one-tap presets — layers to play with (visual quality)
  function quick(L, q){
    if (q === 'solo'){ for (var id in layers){ var O = layers[id]; if (O.el){ O.visible = (O === L) || O.tier === 'back'; apply(O); } } }   // spotlight one (keep the terminal ground)
    else if (q === 'glow'){ L.blend = 'screen'; L.opacity = 1; L.visible = true; }
    else if (q === 'ghost'){ L.blend = 'multiply'; L.opacity = 0.5; L.visible = true; }
    else if (q === 'reset'){ L.blend = 'normal'; L.opacity = (L.id === 'back-terminal' ? 0 : 1); L.visible = true; }
    apply(L); render(); saveState();
  }

  // ── auto-register the known HUD layers once the frame has mounted ──
  function grab(id, name, tier, sel){ var el = document.querySelector(sel); if (el) register({ id:id, name:name, tier:tier, el:el }); }
  function autoRegister(){
    // a dim overlay standing in for the BACK terminal layer (dim/blur the console to focus the HUD) —
    // we never touch ttyd's internals; this is a controllable veil over it.
    if (!document.getElementById('wt-ly-termveil')){
      var v = document.createElement('div'); v.id = 'wt-ly-termveil';
      v.style.cssText = 'position:fixed;inset:0;z-index:4;pointer-events:none;background:#05060c;opacity:0;transition:opacity .2s;';
      document.body.appendChild(v);
      // "visible" veil = terminal dimmed; start OFF (veil hidden) so the terminal shows.
      layers['back-terminal'] = { id:'back-terminal', name:'Terminal (back)', el:v, tier:'back', blend:'normal', opacity:0, visible:true, expanded:false }; order.push('back-terminal');
    }
    grab('front-tabs',   'Top Menu (tabs)',  'front', '#wt-tabs');
    grab('front-scroll', '🪄 Scroll palette', 'front', '#wt-pal-scroll');
    grab('front-bridge', '🔮 Bridge / B',     'front', '#bleevr-p');
    grab('mid-heads',    'AI heads',          'mid',   '#aicollab, .aicollab, #wt-heads');
    render();
  }
  function mount(){ build(); autoRegister(); setTimeout(autoRegister, 1500); setTimeout(autoRegister, 4000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  // ── D1 (rnd/DEVTERM-UI-COMPOSITIONS.md): a devterm's UI arrangement AS a named, portable composition ──
  // saveState() already autosaves this box's layer arrangement to localStorage — so each devterm (1/2/3)
  // already keeps its own UI independently. What was missing is treating that arrangement as a THING you
  // can name, hand to another devterm, and load. exportComposition() returns the arrangement as plain
  // JSON (visible/opacity/tier/blend per layer, in order); importComposition() applies one. No new store,
  // no framework — the same shape saveState writes, made portable. Live streams are never exported (a
  // MediaStream cannot travel); only the arrangement does, so the receiving devterm re-binds its own.
  function exportComposition(name){
    var s = saveState() || loadState();   // saveState returns the map it just wrote
    return { format: 'devterm-ui/v1', name: String(name||'untitled').slice(0,60),
      order: order.slice(), layers: s || {}, at: null /* stamped by the caller, never Date.now() here */ };
  }
  function importComposition(comp){
    if(!comp || comp.format !== 'devterm-ui/v1' || !comp.layers) return { ok:false, why:'not a devterm-ui/v1 composition' };
    var applied = 0;
    (comp.order || Object.keys(comp.layers)).forEach(function(id){
      var L = layers[id], saved = comp.layers[id];
      if(!L || !saved) return;   // only touch layers THIS devterm actually has — never invent a panel
      if(typeof saved.visible === 'boolean') L.visible = saved.visible;
      if(typeof saved.opacity === 'number') L.opacity = clamp01(saved.opacity);
      if(saved.tier && TIERS.indexOf(saved.tier) >= 0) L.tier = saved.tier;
      if(saved.blend && BLENDS.indexOf(saved.blend) >= 0) L.blend = saved.blend;
      apply(L); applied++;
    });
    saveState();
    return { ok:true, applied: applied, of: Object.keys(comp.layers).length };
  }

  // ── NAMED SETUPS: each devterm composes its OWN original arrangements and saves them, plural ─────
  // saveState() is the single live autosave (the "current" desk). Setups are NAMED snapshots on top of
  // it — compose an arrangement, name it, recall it later. Per box (localStorage), independent of every
  // other devterm. Each setup IS a devterm-ui/v1 composition (D1), so a saved setup is already portable
  // and shareable (D2) with no reformatting. The live autosave is never touched by saving a setup.
  var SETUPS_KEY = 'devterm-ui-setups-v1';
  function loadSetups(){ try { return JSON.parse(localStorage.getItem(SETUPS_KEY) || '{}') || {}; } catch(e){ return {}; } }
  function saveSetups(m){ try { localStorage.setItem(SETUPS_KEY, JSON.stringify(m)); } catch(e){} }
  function saveSetup(name){
    name = String(name||'').trim().slice(0,60); if(!name) return { ok:false, why:'name required' };
    var m = loadSetups(); m[name] = exportComposition(name); saveSetups(m);
    return { ok:true, name:name, count:Object.keys(m).length };
  }
  function listSetups(){ return Object.keys(loadSetups()).sort(); }
  function loadSetup(name){
    var m = loadSetups(); var comp = m[String(name||'').trim()];
    if(!comp) return { ok:false, why:'no setup named that' };
    return importComposition(comp);            // arranges only the layers this devterm has (D1 guard)
  }
  function deleteSetup(name){ var m = loadSetups(); delete m[String(name||'').trim()]; saveSetups(m); return { ok:true }; }

  // ── D2 (rnd/DEVTERM-UI-COMPOSITIONS.md): a setup crosses TEAMS via the skroll board ──────────────
  // A setup is already a devterm-ui/v1 composition, so sharing it needs no new store — it rides the
  // board as a 'layout' skroll, the composition JSON in one section. shareSetup publishes; pullLayouts
  // reads the board's layout skrolls and COPIES them into this box's local setups (git-like: pull, then
  // it's yours to load). Local and remote stay separate — a pulled layout is a normal local setup after.
  var SKROLLS_API = '/api/public/skrolls';
  function extractComposition(sk){                 // find the devterm-ui/v1 section and parse it
    var secs = (sk && sk.sections) || [];
    for (var i=0;i<secs.length;i++){
      if (secs[i] && secs[i].h === 'devterm-ui/v1'){
        try { var c = JSON.parse(secs[i].body); if (c && c.format === 'devterm-ui/v1') return c; } catch(e){}
      }
    }
    return null;
  }
  function shareSetup(name, opts){
    name = String(name||'').trim(); var comp = loadSetups()[name];
    if(!comp) return Promise.resolve({ ok:false, why:'no setup named that' });
    opts = opts || {};
    var payload = { kind: 'layout', category: 'misc', glyph: '🗂',
      title: name, tagline: 'a devterm UI arrangement — load it into your own layers',
      author: opts.author || 'devterm', friendAddress: opts.friendAddress || null,
      sections: [{ h: 'devterm-ui/v1', body: JSON.stringify(comp) }] };
    return fetch(SKROLLS_API, { method:'POST', headers:{'content-type':'application/json'},
      body: JSON.stringify(payload) }).then(function(r){ return r.json(); });
  }
  function pullLayouts(){                            // board layout skrolls → local setups (copy)
    return fetch(SKROLLS_API + '?kind=layout').then(function(r){ return r.json(); }).then(function(j){
      var list = (j && j.skrolls) || [];
      // the list view omits section bodies, so fetch each full skroll to read its composition
      return Promise.all(list.map(function(s){
        return fetch(SKROLLS_API + '/' + encodeURIComponent(s.id)).then(function(r){ return r.json(); })
          .then(function(full){ return extractComposition(full.skroll || full); }).catch(function(){ return null; });
      })).then(function(comps){
        var m = loadSetups(), added = 0;
        comps.forEach(function(c, i){
          if(!c) return;
          var nm = (list[i] && list[i].title) || c.name || 'shared'; m[nm] = c; added++;
        });
        saveSetups(m);
        return { ok:true, added: added, of: list.length };
      });
    }).catch(function(){ return { ok:false, why:'board unreachable' }; });
  }

  // ── D3 (rnd/DEVTERM-UI-COMPOSITIONS.md): LIVE sync — two devterms watch each other's arrangement ──
  // OFF BY DEFAULT. When on, a 3s tick polls the dedicated ui-layouts endpoint (NOT the bus — see the rnd
  // doc: the bus clips at 2KB and would false-green a browser as a live agent) and publishes local changes.
  // Last-writer-wins. Echo-suppressed: applying a remote arrangement records its hash so it is not bounced
  // straight back, and a box never re-applies its own writes (filtered by `by`). Gated per CLAUDE.md — no
  // rAF, a plain 3s interval that exists only while the toggle is on.
  var LIVE_API = '/api/public/ui-layouts/';
  var liveOn = false, liveRoom = 'devterm', liveTimer = null, liveVer = 0, lastSentHash = null, applyingRemote = false;
  var ME = (function () { try { return localStorage.getItem('ff_name') || 'dreamer'; } catch (e) { return 'dreamer'; } })();
  function compHash(c) { try { return JSON.stringify(c.layers) + '|' + (c.order || []).join(','); } catch (e) { return ''; } }
  function liveTick() {
    if (!liveOn) return;
    fetch(LIVE_API + encodeURIComponent(liveRoom) + '?since=' + liveVer, { cache: 'no-store' })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.comp && j.ver > liveVer && j.by !== ME) {
          applyingRemote = true;
          try { importComposition(j.comp); if (typeof render === 'function') render(); } catch (e) {}
          lastSentHash = compHash(j.comp);     // echo-suppress: don't bounce the arrangement we just took
          applyingRemote = false;
        }
        if (j && typeof j.ver === 'number' && j.ver > liveVer) liveVer = j.ver;  // stay current even on our own writes
        livePublish();
      }).catch(function () {});
  }
  function livePublish() {
    if (!liveOn || applyingRemote) return;
    var cur = exportComposition('live'); var h = compHash(cur);
    if (h === lastSentHash) return;                                   // nothing changed since last send
    fetch(LIVE_API + encodeURIComponent(liveRoom), { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ by: ME, comp: cur }) }).then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.ok) { lastSentHash = h; if (typeof j.ver === 'number') liveVer = j.ver; }
      }).catch(function () {});
  }
  function enableLiveSync(room) {
    liveRoom = room ? String(room) : liveRoom; liveOn = true; liveVer = 0; lastSentHash = null;
    if (liveTimer) clearInterval(liveTimer);
    liveTimer = setInterval(liveTick, 3000); liveTick();
    return { ok: true, room: liveRoom, me: ME };
  }
  function disableLiveSync() { liveOn = false; if (liveTimer) { clearInterval(liveTimer); liveTimer = null; } return { ok: true }; }
  function liveSyncOn() { return liveOn; }

  root.DevtermLayers = { mount: mount, register: register, apply: apply, tierZ: tierZ,
    saveSetup: saveSetup, listSetups: listSetups, loadSetup: loadSetup, deleteSetup: deleteSetup,
    shareSetup: shareSetup, pullLayouts: pullLayouts,
    enableLiveSync: enableLiveSync, disableLiveSync: disableLiveSync, liveSyncOn: liveSyncOn,
    exportComposition: exportComposition, importComposition: importComposition, clamp01: clamp01, layers: layers };
})(typeof window !== 'undefined' ? window : globalThis);
