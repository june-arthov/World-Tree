/* dock.js — one ✦ menu that tames the corner-button sprawl (wishlist 🔥46: "menus / inventory
 * of interfaces"; CLAUDE.md anti-sprawl). Instead of N floating corner buttons (🧪📨🌀🐝👁🖥💓
 * 😄🔊🖌…), it RE-PARENTS them into a single collapsible dock — their click handlers come with
 * them (no rewiring). One tidy inventory of tools, VR/mobile-friendlier. Mount LAST.
 *   Dock.mount({ toast }) -> { collect(), el }
 */
(function (root) {
  'use strict';
  // the floating lib buttons to gather (each lib mounts one of these)
  var IDS = ['wt-vbtn','wt-invite','wt-doors-b','wt-percy-b','wt-lens-b','wt-dev-b','wt-pulse-b','wt-emo-b','wt-tts-b','wt-splat-b'];

  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var toast = opts.toast || function(){};

    var css = document.createElement('style');
    css.textContent = [
      '#wt-dock-b{position:fixed;right:14px;top:14px;z-index:47;cursor:pointer;background:linear-gradient(#2a2440,#181428);color:#ffd86a;',
        'border:2px solid #ffd86a;border-radius:12px;font-size:16px;font-weight:800;padding:7px 11px;box-shadow:0 3px 0 #0c0a18;}',
      '#wt-dock-b:active{transform:translateY(3px);box-shadow:0 0 0 #0c0a18;}',
      '#wt-dock{position:fixed;right:14px;top:56px;z-index:47;display:none;flex-direction:column;gap:6px;max-height:80vh;overflow:auto;',
        'background:rgba(14,12,26,.95);border:1px solid rgba(255,216,106,.4);border-radius:13px;padding:9px;box-shadow:0 14px 44px rgba(0,0,0,.6);}',
      '#wt-dock.show{display:flex;}',
      '#wt-dock .wt-docked{position:static!important;right:auto!important;left:auto!important;top:auto!important;bottom:auto!important;',
        'box-shadow:none!important;margin:0!important;width:100%;text-align:center;}',
      '#wt-dock .dl{font-size:10px;letter-spacing:1px;color:#9c8060;text-align:center;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'wt-dock-b'; btn.textContent = '✦'; btn.title = 'tools — your inventory of interfaces';
    var panel = document.createElement('div'); panel.id = 'wt-dock';
    panel.innerHTML = '<div class="dl">TOOLS</div>';
    document.body.appendChild(btn); document.body.appendChild(panel);

    var got = 0;
    function collect(){
      IDS.forEach(function(id){ var el = document.getElementById(id);
        if (el && el.parentNode !== panel){ el.classList.add('wt-docked'); panel.appendChild(el); got++; }
      });
    }
    collect();
    var n = 0, iv = setInterval(function(){ collect(); if (++n > 12) clearInterval(iv); }, 700);   // catch late-mounting libs ~8s

    btn.addEventListener('click', function(){ collect(); panel.classList.toggle('show'); });
    return { collect: collect, el: panel, btn: btn };
  }
  var API = { mount: mount, IDS: IDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Dock = API;
})(typeof window !== 'undefined' ? window : globalThis);
