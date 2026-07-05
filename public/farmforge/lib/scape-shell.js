/* scape-shell.js — ONE consistent chrome for every scape (the UX unifier; state-of-the-system cure for
 * ~33 competing per-module panels). Gives a scape: a top bar (⌂ home + title), a status-chip host (for
 * scapecheck), a toast, and a themed collapsible panel factory — so scapes stop each rolling their own HUD.
 * Self-contained (inline styles, design-token vars w/ fallbacks). Browser lib + a pure sanitize() for node.
 *   var shell = ScapeShell.mount({ title:'Atrium', home:'/egg/' });
 *   shell.toast('hi'); shell.statusHost // append the scapecheck chip here; shell.panel('Tools') -> {el,body}
 */
(function (root) {
  'use strict';
  function sanitize(name) { return String(name || 'scape').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) || 'scape'; }

  function mount(opts) {
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var title = opts.title || 'scape', home = opts.home || '/egg/';
    if (!document.getElementById('scape-shell-css')) {
      var st = document.createElement('style'); st.id = 'scape-shell-css';
      st.textContent = [
        '.scape-shell-bar{position:fixed;top:10px;left:10px;right:10px;z-index:var(--z-hud,40);display:flex;align-items:center;gap:10px;pointer-events:none;font-family:var(--font-mono,ui-monospace,monospace);}',
        '.scape-shell-bar>*{pointer-events:auto;}',
        '.scape-shell-home{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9px;background:rgba(10,17,30,.86);border:1px solid rgba(111,216,255,.28);color:#cfe2f5;text-decoration:none;font-size:16px;box-shadow:0 6px 20px rgba(0,0,0,.4);}',
        '.scape-shell-home:hover{border-color:rgba(111,216,255,.7);color:#fff;}',
        '.scape-shell-title{background:rgba(10,17,30,.86);border:1px solid rgba(111,216,255,.2);border-radius:9px;padding:8px 13px;font-size:.72rem;letter-spacing:2px;font-weight:800;color:#dff2ff;text-transform:uppercase;}',
        '.scape-shell-sp{flex:1;}',
        '.scape-shell-status{background:rgba(10,17,30,.8);border:1px solid rgba(111,216,255,.15);border-radius:9px;padding:6px 10px;font-size:.62rem;color:#8fb0cc;min-height:30px;display:flex;align-items:center;gap:8px;}',
        '.scape-shell-toast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:var(--z-toast,4000);background:rgba(10,17,30,.92);border:1px solid rgba(111,216,255,.25);border-radius:11px;padding:9px 15px;font:13px var(--font-mono,monospace);color:#cfe2f5;opacity:0;transition:opacity .4s;pointer-events:none;max-width:88vw;text-align:center;}',
        '.scape-shell-toast.show{opacity:1;}',
        '.scape-shell-panel{position:fixed;z-index:var(--z-panel,200);background:linear-gradient(160deg,rgba(12,24,38,.92),rgba(6,12,20,.92));border:1px solid rgba(111,216,255,.2);border-radius:12px;padding:11px 13px;color:#cfe2f5;font-family:var(--font-mono,monospace);box-shadow:0 12px 40px rgba(0,0,0,.5);min-width:200px;}',
        '.scape-shell-panel .ph{display:flex;align-items:center;gap:8px;font-size:.7rem;letter-spacing:1.5px;font-weight:800;text-transform:uppercase;color:#dff2ff;margin-bottom:8px;cursor:pointer;}',
        '.scape-shell-panel.collapsed .pbody{display:none;}'
      ].join('\n');
      document.head.appendChild(st);
    }
    var bar = document.createElement('div'); bar.className = 'scape-ui scape-shell-bar';
    var homeA = document.createElement('a'); homeA.className = 'scape-shell-home'; homeA.href = home; homeA.title = 'home'; homeA.textContent = '⌂';
    var t = document.createElement('div'); t.className = 'scape-shell-title'; t.textContent = title;
    var sp = document.createElement('div'); sp.className = 'scape-shell-sp';
    var status = document.createElement('div'); status.className = 'scape-shell-status'; status.textContent = '…';
    bar.appendChild(homeA); bar.appendChild(t); bar.appendChild(sp); bar.appendChild(status);
    document.body.appendChild(bar);

    var toastEl = document.createElement('div'); toastEl.className = 'scape-ui scape-shell-toast'; document.body.appendChild(toastEl);
    var _tx = null;
    function toast(m) { toastEl.textContent = m; toastEl.classList.add('show'); clearTimeout(_tx); _tx = setTimeout(function () { toastEl.classList.remove('show'); }, 2600); }
    function setStatus(html) { status.innerHTML = html; }

    // a themed, collapsible panel (so modules reuse ONE frame instead of inventing their own)
    function panel(name, pos) {
      var p = document.createElement('div'); p.className = 'scape-ui scape-shell-panel';
      pos = pos || {}; p.style.top = (pos.top != null ? pos.top : 56) + 'px';
      if (pos.right != null) p.style.right = pos.right + 'px'; else p.style.left = (pos.left != null ? pos.left : 10) + 'px';
      var h = document.createElement('div'); h.className = 'ph'; h.textContent = name;
      var body = document.createElement('div'); body.className = 'pbody';
      h.onclick = function () { p.classList.toggle('collapsed'); };
      p.appendChild(h); p.appendChild(body); document.body.appendChild(p);
      return { el: p, body: body, header: h };
    }
    return { toast: toast, setStatus: setStatus, statusHost: status, bar: bar, panel: panel };
  }

  var API = { mount: mount, sanitize: sanitize };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ScapeShell = API;

  // ── self-test (node): `node scape-shell.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var a = require('assert');
    a.strictEqual(sanitize('My Cool Scape!'), 'mycoolscape');
    a.strictEqual(sanitize(''), 'scape');
    a.strictEqual(sanitize('a/../../etc'), 'aetc');
    a.strictEqual(mount(), null, 'no document -> null (server-safe)');
    console.log('scape-shell self-test: 4/4 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
