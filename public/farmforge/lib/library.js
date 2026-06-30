/* library.js — SF1 of plan 26: enter scenes as FOLDERS. A foldered scene browser — the many worlds
 * grouped into collapsible folders with live 👥 population counts; tap a scene to enter. A VIEW over
 * the existing Doors.WORLDS + travel (doors.go) — no new travel engine, so "bring everyone"/follow
 * still apply. Reachable from a 🗂 tool button or the wrist-palette.
 *
 *   var lib = Library.mount({ worlds:Doors.WORLDS, current, peers:fn->map, go:fn(url,key), toast });
 *   lib.toggle()/open()/close() · lib.el
 *
 * Pure helpers foldersOf / counts are node-testable: `node library.js`.
 */
(function (root) {
  'use strict';

  // curated folders (by world.key); anything unmapped lands in 📦 More
  var FOLDERS = [
    { name:'🏛 Worlds',  keys:['egg','dojo','ballroom','roundtable','starseed'] },
    { name:'🛠 Build',   keys:['farmforge','dreamballforge','ballroomdevterm'] },
    { name:'🌀 Beyond',  keys:['dongiverse','dingaverse','start'] }
  ];
  // pure: group a WORLDS list into [{name, scenes:[world]}], preserving folder order, leftovers -> More
  function foldersOf(worlds){
    worlds = worlds || [];
    var byKey = {}; worlds.forEach(function(w){ byKey[w.key] = w; });
    var used = {}, out = [];
    FOLDERS.forEach(function(f){
      var scenes = []; f.keys.forEach(function(k){ if (byKey[k]){ scenes.push(byKey[k]); used[k] = 1; } });
      if (scenes.length) out.push({ name:f.name, scenes:scenes });
    });
    var more = worlds.filter(function(w){ return !used[w.key]; });
    if (more.length) out.push({ name:'📦 More', scenes:more });
    return out;
  }
  // pure: live counts per scape from a peers map (+ self in current)
  function counts(peersMap, current){
    var c = {}, ps = peersMap || {};
    for (var id in ps){ var s = ps[id] && ps[id].scene; if (s) c[s] = (c[s]||0)+1; }
    if (current) c[current] = (c[current]||0)+1;
    return c;
  }

  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var worlds = opts.worlds || (root.Doors && root.Doors.WORLDS) || [];
    var current = opts.current || '';
    var peers = opts.peers || function(){ return {}; };
    var go = opts.go || function(url){ if (url) location.href = url; };
    var toast = opts.toast || function(){};
    var openFolders = {};   // name -> collapsed?

    var css = document.createElement('style');
    css.textContent = [
      '#wt-lib{position:fixed;right:14px;top:54px;z-index:47;display:none;width:min(88vw,300px);max-height:74vh;overflow:auto;',
        'background:rgba(10,16,26,.97);border:1px solid rgba(159,230,255,.4);border-radius:13px;padding:11px;',
        'font-family:system-ui,sans-serif;color:#eaf3ff;box-shadow:0 16px 46px rgba(0,0,0,.6);}',
      '#wt-lib.show{display:block;}',
      '#wt-lib h4{margin:0 0 8px;font-size:12px;color:#9fe6ff;letter-spacing:1px;display:flex;justify-content:space-between;}',
      '#wt-lib .fld{margin:6px 0;}',
      '#wt-lib .fhdr{cursor:pointer;font-size:12px;color:#bcd6ee;padding:6px 4px;border-bottom:1px solid #1e2a38;display:flex;justify-content:space-between;}',
      '#wt-lib .sc{display:flex;align-items:center;gap:8px;padding:8px 8px;border-radius:9px;cursor:pointer;font-size:14px;}',
      '#wt-lib .sc:active{background:rgba(111,216,255,.16);}',
      '#wt-lib .sc.here{border:1px solid rgba(111,216,255,.5);background:rgba(111,216,255,.1);}',
      '#wt-lib .sc .lbl{flex:1;}','#wt-lib .sc .pop{font-size:11px;color:#9effa0;min-width:38px;text-align:right;}',
      '#wt-lib .x{cursor:pointer;color:#6a8299;}'
    ].join('');
    document.head.appendChild(css);
    var el = document.createElement('div'); el.id = 'wt-lib'; document.body.appendChild(el);

    function render(){
      var folders = foldersOf(worlds), c = counts(peers(), current);
      var html = '<h4>🗂 SCENE FOLDERS <span class="x" id="wt-lib-x">✕</span></h4>';
      folders.forEach(function(f){
        var collapsed = openFolders[f.name] === true;   // default expanded
        html += '<div class="fld"><div class="fhdr" data-f="'+f.name+'"><span>'+f.name+'</span><span>'+(collapsed?'▸':'▾')+'</span></div>';
        if (!collapsed){
          f.scenes.forEach(function(w){
            var here = w.key === current, n = c[w.key];
            html += '<div class="sc'+(here?' here':'')+'" data-url="'+w.url+'" data-key="'+w.key+'" data-here="'+here+'">' +
              '<span class="lbl">'+w.label+'</span>' + (typeof n==='number' ? '<span class="pop">👥 '+n+'</span>' : '<span class="pop" style="color:#5a6b7d">—</span>') +
              (here?' ':'') + '</div>';
          });
        }
        html += '</div>';
      });
      el.innerHTML = html;
      el.querySelector('#wt-lib-x').addEventListener('click', close);
      Array.prototype.forEach.call(el.querySelectorAll('.fhdr'), function(h){ h.addEventListener('click', function(){ var nm=h.dataset.f; openFolders[nm] = !openFolders[nm]; render(); }); });
      Array.prototype.forEach.call(el.querySelectorAll('.sc'), function(s){ s.addEventListener('click', function(){ if (s.dataset.here==='true'){ toast('you are here'); return; } go(s.dataset.url, s.dataset.key); }); });
    }
    var iv = null;
    function open(){ render(); el.classList.add('show'); if (!iv) iv = setInterval(function(){ if (el.classList.contains('show')) render(); }, 1500); }
    function close(){ el.classList.remove('show'); if (iv){ clearInterval(iv); iv = null; } }
    function toggle(){ if (el.classList.contains('show')) close(); else open(); }
    // drop-in self-mounted button (pass button:false to drive it from a host tool/palette instead)
    if (opts.button !== false){
      var b = document.createElement('div'); b.id = 'wt-lib-b'; b.textContent = '🗂'; b.title = 'scene folders — enter other worlds';
      b.style.cssText = 'position:fixed;right:190px;top:14px;z-index:46;cursor:pointer;background:linear-gradient(#3a8f5a,#256b3a);color:#eaffe9;border:2px solid #9effa0;border-radius:11px;font-size:14px;font-weight:800;padding:7px 11px;box-shadow:0 3px 0 #163a22;';
      b.addEventListener('click', toggle); document.body.appendChild(b);
    }
    return { toggle: toggle, open: open, close: close, el: el };
  }

  var API = { mount: mount, foldersOf: foldersOf, counts: counts, FOLDERS: FOLDERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Library = API;

  // ── self-test (node): `node library.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var W = [{key:'egg',url:'/egg',label:'🥚'},{key:'roundtable',url:'/roundtable',label:'⭕'},{key:'farmforge',url:'/farm',label:'🝔'},{key:'zzz',url:'/zzz',label:'?'}];
    var f = foldersOf(W);
    var worldsF = f.find(function(x){ return x.name==='🏛 Worlds'; });
    assert.ok(worldsF && worldsF.scenes.length === 2);                 // egg + roundtable
    var moreF = f.find(function(x){ return x.name==='📦 More'; });
    assert.ok(moreF && moreF.scenes.length === 1 && moreF.scenes[0].key === 'zzz');   // unmapped -> More
    assert.ok(f.every(function(x){ return x.scenes.length > 0; }));    // no empty folders
    var c = counts({ a:{scene:'roundtable'}, b:{scene:'roundtable'}, d:{scene:'egg'} }, 'roundtable');
    assert.strictEqual(c.roundtable, 3);   // 2 peers + self
    assert.strictEqual(c.egg, 1);
    assert.deepStrictEqual(counts(null,'x'), { x:1 });
    console.log('library self-test: 6/6 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
