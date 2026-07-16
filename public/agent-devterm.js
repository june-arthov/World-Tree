/* agent-devterm.js — embedded dev terminal on the /agent/ landing page.
 * Team/owner only. Lazy-loads /devterm/ (ttyd) into an in-page HUD panel
 * instead of navigating away. Isolated add-on: no edits to page logic.
 */
(function () {
  'use strict';

  function isTeam() {
    try {
      return !!(localStorage.getItem('xagent_team') || localStorage.getItem('xagent_owner'));
    } catch (e) { return false; }
  }

  var CSS = [
    '#xterm-btn{position:fixed;left:16px;bottom:18px;z-index:40;display:none;align-items:center;gap:8px;',
    'height:34px;padding:0 15px;border-radius:999px;cursor:pointer;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;',
    'font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#5fe0b0;',
    'border:1px solid rgba(95,224,176,.32);background:rgba(9,18,24,.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);',
    'transition:border-color .15s,background .15s,color .15s}',
    '#xterm-btn:hover{color:#9af5d3;border-color:rgba(95,224,176,.6);background:rgba(95,224,176,.12)}',
    '#xterm-btn.live{display:inline-flex}',
    '#xterm-btn .dot{width:7px;height:7px;border-radius:50%;background:#30d158;box-shadow:0 0 8px #30d158}',

    '#xterm-wrap{position:fixed;inset:0;z-index:60;display:none;place-items:center;',
    'background:rgba(4,7,13,.82);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);animation:xtermfade .18s}',
    '#xterm-wrap.show{display:grid}',
    '@keyframes xtermfade{from{opacity:0}to{opacity:1}}',
    '#xterm-box{width:min(1180px,94vw);height:min(780px,90vh);display:flex;flex-direction:column;',
    'border:1px solid rgba(95,224,176,.28);border-radius:16px;overflow:hidden;',
    'background:#060a0e;box-shadow:0 30px 90px rgba(0,0,0,.6),0 0 0 1px rgba(95,224,176,.06)}',
    '#xterm-head{display:flex;align-items:center;gap:10px;height:42px;padding:0 8px 0 15px;flex:0 0 auto;',
    'border-bottom:1px solid rgba(95,224,176,.16);background:rgba(9,18,24,.9);',
    'font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#5fe0b0}',
    '#xterm-head .dot{width:7px;height:7px;border-radius:50%;background:#30d158;box-shadow:0 0 8px #30d158;flex:0 0 auto}',
    '#xterm-head .sp{flex:1}',
    '#xterm-head a,#xterm-head button{font-family:inherit;font-size:10px;letter-spacing:.14em;text-transform:uppercase;',
    'color:#7fa;background:transparent;border:1px solid rgba(95,224,176,.22);border-radius:8px;height:26px;padding:0 11px;',
    'cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;transition:border-color .15s,color .15s}',
    '#xterm-head a:hover,#xterm-head button:hover{color:#cffdec;border-color:rgba(95,224,176,.55)}',
    '#xterm-head .x{color:#ff6b63;border-color:rgba(255,107,99,.3)}',
    '#xterm-head .x:hover{color:#ff9d97;border-color:rgba(255,107,99,.6)}',
    '#xterm-frame{flex:1;width:100%;border:0;background:#060906;display:block}',
    '#xterm-frame.loading{opacity:0}',
    '@media(max-width:640px){#xterm-box{width:100vw;height:100vh;border-radius:0;border:0}}'
  ].join('');

  function mount() {
    if (document.getElementById('xterm-btn')) return;

    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    var btn = document.createElement('button');
    btn.id = 'xterm-btn';
    btn.type = 'button';
    btn.title = 'Open the dev terminal here (team access)';
    btn.innerHTML = '<span class="dot"></span>Terminal';

    var wrap = document.createElement('div');
    wrap.id = 'xterm-wrap';
    wrap.innerHTML =
      '<div id="xterm-box">' +
        '<div id="xterm-head">' +
          '<span class="dot"></span><span>Dev Terminal · /devterm</span>' +
          '<span class="sp"></span>' +
          '<a id="xterm-pop" href="/devterm/" target="_blank" rel="noopener">Open tab ↗</a>' +
          '<button class="x" id="xterm-close" type="button">Close ✕</button>' +
        '</div>' +
        '<iframe id="xterm-frame" class="loading" title="Dev Terminal" ' +
          'allow="clipboard-read; clipboard-write; microphone" ' +
          'referrerpolicy="no-referrer"></iframe>' +
      '</div>';

    document.body.appendChild(btn);
    document.body.appendChild(wrap);

    var frame = wrap.querySelector('#xterm-frame');
    var box = wrap.querySelector('#xterm-box');
    var loaded = false;

    function open() {
      if (!loaded) {
        frame.src = '/devterm/';
        frame.addEventListener('load', function () { frame.classList.remove('loading'); }, { once: true });
        loaded = true;
      }
      wrap.classList.add('show');
    }
    function close() { wrap.classList.remove('show'); }

    btn.addEventListener('click', open);
    wrap.querySelector('#xterm-close').addEventListener('click', close);
    // click backdrop (outside the box) closes; clicks inside the box do not
    wrap.addEventListener('mousedown', function (e) { if (!box.contains(e.target)) close(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && wrap.classList.contains('show')) close();
    });

    refresh();
    // reflect unlock/sign-out done in another tab without a reload
    window.addEventListener('storage', function (e) {
      if (e.key === 'xagent_team' || e.key === 'xagent_owner') refresh();
    });
  }

  function refresh() {
    var btn = document.getElementById('xterm-btn');
    if (!btn) return;
    btn.classList.toggle('live', isTeam());
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
