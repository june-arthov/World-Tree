/* pulse.js — the upgrade loop, felt by users IN the scape. A 💓 panel that surfaces the
 * BOOP next-quest + top wishes (live) and lets a dreamer plant a wish right from the 3D world
 * — so the self-upgrading loop (cornerstones->heartbeat->BOOP->build) is visible and
 * participatory, not just a dev-console thing. Mountable, default-on.
 *   Pulse.mount({ scape, toast })
 */
(function (root) {
  'use strict';
  function tag(t){ return String(t||'').replace(/^\[[^\]]*\]\s*/,'').slice(0,70); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>]/g,function(c){return ({'&':'&amp;','<':'&lt;','>':'&gt;'})[c];}); }
  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var scape = opts.scape || 'scape', toast = opts.toast || function(){};

    var css = document.createElement('style');
    css.textContent = [
      '#wt-pulse-b{position:fixed;right:14px;bottom:160px;z-index:36;cursor:pointer;background:linear-gradient(#222838,#171c28);',
        'color:#ff7ad0;border:2px solid #ff7ad0;border-radius:12px;font-size:16px;font-weight:800;padding:8px 11px;box-shadow:0 3px 0 #0c1018;}',
      '#wt-pulse-b:active{transform:translateY(3px);box-shadow:0 0 0 #0c1018;}',
      '#wt-pulse{position:fixed;right:14px;bottom:206px;z-index:37;display:none;width:min(86vw,300px);',
        'background:rgba(16,10,18,.95);border:1px solid rgba(255,122,208,.45);border-radius:13px;padding:12px;',
        'font-family:system-ui,sans-serif;color:#f3e3ea;box-shadow:0 12px 40px rgba(0,0,0,.6);}',
      '#wt-pulse.show{display:block;}',
      '#wt-pulse h4{margin:0 0 6px;font-size:12px;color:#ff7ad0;}',
      '#wt-pulse .sec{font-size:10px;letter-spacing:1px;color:#9c8090;margin-top:8px;}',
      '#wt-pulse .q{background:rgba(255,122,208,.12);border:1px solid rgba(255,122,208,.35);border-radius:8px;padding:8px;font-size:13px;color:#ffd1ea;}',
      '#wt-pulse .li{font-size:12.5px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.05);}',
      '#wt-pulse .row{display:flex;gap:6px;margin-top:9px;}',
      '#wt-pulse button{flex:1;border-radius:8px;padding:9px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid #3a2a32;background:#1b1118;color:#f3e3ea;}',
      '#wt-pulse #wt-plant{background:linear-gradient(#9effa0,#2bd04f)!important;color:#053316!important;border:none;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'wt-pulse-b'; btn.textContent = '💓'; btn.title = 'the upgrade pulse — what the world wants next';
    var pop = document.createElement('div'); pop.id = 'wt-pulse';
    document.body.appendChild(btn); document.body.appendChild(pop);

    function jget(u){ return fetch(u,{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}); }
    function render(){
      Promise.all([ jget('/api/public/boop'), jget('/api/wishlist') ]).then(function(r){
        var board = r[0]||{}, wl = (r[1]&&r[1].wishes)||[];
        var pending = wl.filter(function(w){return w.status!=='dispatched'&&w.status!=='done';});
        var top = pending.slice(0,3);
        var html = '<h4>💓 The Pulse <span style="font-weight:400;color:#9c8090">· '+pending.length+' wishes alive</span></h4>';
        html += '<div class="sec">NEXT QUEST</div><div class="q">'+(board.next?('👉 '+esc(tag(board.next.title))):'plant the first wish →')+'</div>';
        html += '<div class="sec">RISING WISHES</div>';
        html += top.length ? top.map(function(w){return '<div class="li">🔥'+(w.heat||0)+' · '+esc(tag(w.text))+'</div>';}).join('') : '<div class="li" style="color:#6a6070">none yet</div>';
        html += '<div class="row"><button id="wt-plant">🌱 plant a wish</button><button id="wt-pulse-x">close</button></div>';
        pop.innerHTML = html;
        pop.querySelector('#wt-pulse-x').onclick = function(){ pop.classList.remove('show'); };
        pop.querySelector('#wt-plant').onclick = plant;
      });
    }
    function plant(){
      var text = prompt('🌱 what should the world-tree grow next?',''); if(!text)return;
      fetch('/api/wishlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({agent:'pulse',source:'pulse-'+scape,text:'['+scape+'] '+text,priority:3})})
        .then(function(r){return r.json();}).then(function(j){ toast(j&&j.deduped?'🌱 already growing — raised it':'🌱 planted in the world-tree'); render(); }).catch(function(){ toast('tree unreachable'); });
    }
    btn.addEventListener('click', function(){ var s=!pop.classList.contains('show'); pop.classList.toggle('show',s); if(s)render(); });
    return { render: render };
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Pulse = API;
})(typeof window !== 'undefined' ? window : globalThis);
