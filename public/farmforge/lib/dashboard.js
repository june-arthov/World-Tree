/* dashboard.js — the "dashboard phase" between transition and 3D scene (plan 16 DD3,
 * adopted from DingDong's flow: transition → DASHBOARD → enter the 3D scene). Enriches a
 * scape's entry veil with a live preview: who's in the world now (the online beacon) +
 * what's inside (the tools) + quick portals to sibling worlds — so a dreamer knows what
 * they're stepping into before they commit. One include + Dashboard.mount() per scape.
 *   Dashboard.mount({ el, scape, blurb, tools:[{icon,label}], worlds:[{label,url}] })
 */
(function (root) {
  'use strict';
  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var el = opts.el; if (!el) return null;
    var scape = opts.scape || 'scape';
    var tools = opts.tools || [];
    var worlds = opts.worlds || [];

    var css = document.createElement('style');
    css.textContent = [
      '.wt-dash{margin-top:16px;width:min(86vw,360px);text-align:left;background:rgba(10,14,24,.5);border:1px solid rgba(111,216,255,.22);border-radius:13px;padding:12px 14px;}',
      '.wt-dash .dl{font-size:10px;letter-spacing:1px;color:#7a8699;margin:2px 0 5px;}',
      '.wt-dash .on{font-size:.92rem;color:#9effa0;font-weight:600;}',
      '.wt-dash .on .nm{color:#cfe9ff;font-weight:400;font-size:.82rem;}',
      '.wt-dash .chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:3px;}',
      '.wt-dash .chip{background:rgba(111,216,255,.08);border:1px solid rgba(111,216,255,.2);border-radius:7px;padding:4px 8px;font-size:.76rem;color:#cfe9ff;}',
      '.wt-dash .wlist{display:flex;flex-wrap:wrap;gap:6px;margin-top:3px;}',
      '.wt-dash .wlink{text-decoration:none;background:rgba(160,107,255,.12);border:1px solid rgba(160,107,255,.3);border-radius:7px;padding:4px 9px;font-size:.78rem;color:#d8bcff;}'
    ].join('');
    document.head.appendChild(css);

    var box = document.createElement('div'); box.className = 'wt-dash';
    var chips = tools.map(function(t){ return '<span class="chip">' + (t.icon||'') + ' ' + (t.label||'') + '</span>'; }).join('');
    var wl = worlds.map(function(w){ return '<a class="wlink" href="' + w.url + '">' + w.label + '</a>'; }).join('');
    box.innerHTML =
      '<div class="dl">WHO\'S IN THE WORLD</div><div class="on" id="wt-dash-on">● checking…</div>' +
      (chips ? '<div class="dl" style="margin-top:10px">WHAT\'S INSIDE</div><div class="chips">' + chips + '</div>' : '') +
      (wl ? '<div class="dl" style="margin-top:10px">OR HOP TO</div><div class="wlist">' + wl + '</div>' : '');
    el.appendChild(box);

    var on = box.querySelector('#wt-dash-on');
    function poll(){
      fetch('/api/public/online', { cache:'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
        if (!j) return; var n = j.inWorld || 0;
        on.innerHTML = n > 0
          ? ('🟢 <b>' + n + '</b> here now <span class="nm">' + ((j.names||[]).slice(0,5).join(', ').replace(/[<>]/g,'')) + '</span>')
          : '○ be the first in — bring a friend with 📨';
      }).catch(function(){});
    }
    poll(); var iv = setInterval(function(){ if (el.offsetParent !== null) poll(); }, 5000);
    return { poll: poll, stop: function(){ clearInterval(iv); }, el: box };
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Dashboard = API;
})(typeof window !== 'undefined' ? window : globalThis);
