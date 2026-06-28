/* devpanel.js — the live dev terminal, in every 3D scene, with us. A 🖥 button drops the
 * /devterm/ console in as an in-scene panel (lazy-loaded; nginx serves it, same as the
 * dashboard SSH tab). So the terminal travels with the crew into any scape — read the
 * heartbeat, drop a wish, watch the build, without leaving the world. Default-on, mountable.
 *   DevPanel.mount({ toast })
 * (Per-user panel today; a shared in-3D terminal is a NORTH upgrade.)
 */
(function (root) {
  'use strict';
  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var toast = opts.toast || function(){};
    var loaded = false;

    var css = document.createElement('style');
    css.textContent = [
      '#wt-dev-b{position:fixed;right:14px;bottom:112px;z-index:36;cursor:pointer;background:linear-gradient(#222838,#171c28);',
        'color:#36e6ff;border:2px solid #36e6ff;border-radius:12px;font-size:16px;font-weight:800;padding:8px 11px;box-shadow:0 3px 0 #0c1018;}',
      '#wt-dev-b:active{transform:translateY(3px);box-shadow:0 0 0 #0c1018;}',
      '#wt-dev{position:fixed;z-index:39;display:none;flex-direction:column;right:2vw;top:7vh;width:min(94vw,720px);height:80vh;',
        'background:#06080f;border:1px solid rgba(54,230,255,.45);border-radius:14px;overflow:hidden;box-shadow:0 18px 60px rgba(0,0,0,.7);}',
      '#wt-dev.show{display:flex;}',
      '#wt-dev .bar{display:flex;justify-content:space-between;align-items:center;padding:7px 11px;background:rgba(54,230,255,.08);font-size:12px;color:#9fe6ff;}',
      '#wt-dev .bar b{color:#cfe9ff;} #wt-dev .x{cursor:pointer;color:#9fb0c8;font-size:13px;border:1px solid #2f3a4a;border-radius:7px;padding:3px 9px;}',
      '#wt-dev iframe{flex:1;border:0;background:#000;width:100%;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'wt-dev-b'; btn.textContent = '🖥'; btn.title = 'open the dev terminal in-scene';
    var panel = document.createElement('div'); panel.id = 'wt-dev';
    panel.innerHTML = '<div class="bar"><span>🖥 <b>DevTerm</b> · live console, in-world</span><span><span class="x" id="wt-dev-kbd" title="virtual keyboard (type in VR / mobile)">⌨</span> <span class="x" id="wt-dev-x">▾ close</span></span></div><iframe id="wt-dev-if" title="devterm"></iframe>';
    document.body.appendChild(btn); document.body.appendChild(panel);

    // DTD1 — feed keystrokes into the same-origin ttyd term (no physical keyboard needed)
    function feedTerm(seq){
      try {
        var f = panel.querySelector('#wt-dev-if'), w = f && f.contentWindow;
        if (w && w.term && w.term.input){ w.term.input(seq, true); }
        else { toast('open the terminal first'); }
      } catch (e) { toast('terminal not ready'); }
    }
    var kbd = (root.VRKeys && root.VRKeys.mount) ? root.VRKeys.mount({ onKey: feedTerm, toast: toast }) : null;

    function toggle(){
      var show = !panel.classList.contains('show');
      if (show && !loaded){ panel.querySelector('#wt-dev-if').src = '/devterm/'; loaded = true; toast('🖥 terminal in-scene'); }
      panel.classList.toggle('show', show);
      if (!show && kbd) kbd.hide();
    }
    btn.addEventListener('click', toggle);
    panel.querySelector('#wt-dev-x').addEventListener('click', function(){ panel.classList.remove('show'); if (kbd) kbd.hide(); });
    var kb = panel.querySelector('#wt-dev-kbd'); if (kb) kb.addEventListener('click', function(){ if (kbd) kbd.toggle(); else toast('keyboard lib not loaded'); });
    // DTD2 — a teammate summoned the console for everyone (doors 📟): open mine
    if (typeof window !== 'undefined') window.addEventListener('wt-open-console', function(){ if (!panel.classList.contains('show')) toggle(); });
    return { toggle: toggle, panel: panel, kbd: kbd };
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DevPanel = API;
})(typeof window !== 'undefined' ? window : globalThis);
