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
    { key:'farmforge',      url:'/farm',           label:'🝔 FarmForge' },
    { key:'dreamballforge', url:'/dreamballforge', label:'🔮 DreamballForge' },
    { key:'start',          url:'/start',          label:'✦ All Worlds' }
  ];

  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var current = opts.current || '';
    var peers = opts.peers || function(){ return {}; };
    var toast = opts.toast || function(){};
    var busy = false;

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
    function go(url){ if (busy) return; busy = true; toast('🌀 traveling…'); setTimeout(function(){ location.href = url; }, 300); }
    function render(){
      var c = counts();
      var html = '<h4>🌀 WORLDS — travel together</h4>';
      WORLDS.forEach(function(w){
        var here = w.key === current;
        var n = c[w.key];
        var pop = (typeof n === 'number') ? ('<span class="pop">👥 ' + n + '</span>') : (here ? '' : '<span class="pop" style="color:#6a7689">—</span>');
        html += '<div class="w'+(here?' here':'')+'" data-url="'+w.url+'" data-here="'+here+'">' +
          '<span class="lbl">'+w.label+'</span>' + pop +
          (here ? ' <span class="here-tag">you are here</span>' : '') + '</div>';
      });
      panel.innerHTML = html;
      Array.prototype.forEach.call(panel.querySelectorAll('.w'), function(el){
        el.addEventListener('click', function(){ if (el.dataset.here === 'true') return; go(el.dataset.url); });
      });
    }
    btn.addEventListener('click', function(){ var s = !panel.classList.contains('show'); panel.classList.toggle('show', s); if (s) render(); });
    var iv = setInterval(function(){ if (panel.classList.contains('show')) render(); }, 1500);
    return { render: render, go: go, stop: function(){ clearInterval(iv); }, WORLDS: WORLDS };
  }
  var API = { mount: mount, WORLDS: WORLDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Doors = API;
})(typeof window !== 'undefined' ? window : globalThis);
