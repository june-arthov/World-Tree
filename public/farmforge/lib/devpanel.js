/* devpanel.js — the live dev terminal, in every 3D scene, with us. A 🖥 button drops the /devterm/
 * console in as an in-scene panel (lazy-loaded; nginx serves it). v4 adds a COMMAND BAR under the
 * terminal — shared across every scape that mounts DevPanel (the "across the whole system" upgrade):
 *   • a command input + Send (feeds the same-origin ttyd term, then Enter)
 *   • ◀ / ▶ MEMORY buttons — walk back/forward through your command history (persisted in localStorage)
 *   • 📋 Wishlist view — pulls /api/wishlist; click a wish to drop it into the command line
 * So you can recall what you typed last and turn wishes into commands without leaving the world.
 *   DevPanel.mount({ toast }) -> { toggle, panel, kbd, send, history }
 * Pure helpers pushHist / histStep / cmdAt are node-testable: `node devpanel.js`.
 */
(function (root) {
  'use strict';

  // ── pure history helpers ──
  function pushHist(arr, cmd, cap){ arr = arr ? arr.slice() : []; cmd = (cmd==null?'':String(cmd)).trim();
    if (!cmd) return arr; if (arr[arr.length-1] === cmd) return arr;   // skip empty + consecutive dupes
    arr.push(cmd); cap = cap||50; if (arr.length > cap) arr = arr.slice(arr.length-cap); return arr; }
  function histStep(idx, dir, len){ var n = idx + (dir||0); if (n < 0) n = 0; if (n > len) n = len; return n; }   // len = the "empty current" slot
  function cmdAt(arr, idx){ arr = arr||[]; return (idx>=0 && idx<arr.length) ? arr[idx] : ''; }

  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var toast = opts.toast || function(){};
    var loaded = false;
    var KEY = 'wt_cmd_hist';
    var hist = (function(){ try { return JSON.parse(localStorage.getItem(KEY)||'[]'); } catch(e){ return []; } })();
    var hidx = hist.length;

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
      '#wt-dev iframe{flex:1;border:0;background:#000;width:100%;}',
      '#wt-dev .cmd{display:flex;gap:5px;align-items:center;padding:7px;background:rgba(54,230,255,.06);border-top:1px solid rgba(54,230,255,.25);}',
      '#wt-dev .cmd button{cursor:pointer;border:1px solid #2f4a5a;background:#0e2230;color:#9fe6ff;border-radius:8px;padding:7px 9px;font-size:13px;}',
      '#wt-dev .cmd button.send{background:linear-gradient(#36e6ff,#2b7fd0);color:#042634;font-weight:800;border-color:#bfefff;}',
      '#wt-dev .cmd input{flex:1;background:#04100a;color:#9effa0;border:1px solid #2f4a5a;border-radius:8px;padding:8px 10px;font:13px ui-monospace,Menlo,monospace;}',
      '#wt-dev-wish{display:none;max-height:34%;overflow:auto;background:#06121a;border-top:1px solid rgba(54,230,255,.25);padding:6px;}',
      '#wt-dev-wish.show{display:block;}',
      '#wt-dev-wish .w{cursor:pointer;padding:7px 8px;border-radius:7px;font-size:12px;color:#cfe9ff;border:1px solid transparent;}',
      '#wt-dev-wish .w:active{background:rgba(158,255,160,.15);} #wt-dev-wish .w b{color:#9effa0;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'wt-dev-b'; btn.textContent = '🖥'; btn.title = 'open the dev terminal in-scene';
    var panel = document.createElement('div'); panel.id = 'wt-dev';
    panel.innerHTML =
      '<div class="bar"><span>🖥 <b>DevTerm</b> · live console, in-world</span><span><span class="x" id="wt-dev-kbd" title="virtual keyboard">⌨</span> <span class="x" id="wt-dev-x">▾ close</span></span></div>' +
      '<iframe id="wt-dev-if" title="devterm"></iframe>' +
      '<div id="wt-dev-wish"></div>' +
      '<div class="cmd"><button id="wt-dev-prev" title="previous command (history)">◀</button><button id="wt-dev-next" title="next command">▶</button>' +
        '<input id="wt-dev-in" placeholder="type a command + Enter…" autocomplete="off" />' +
        '<button id="wt-dev-fw" title="plant this line as a wish">🌱</button><button id="wt-dev-wbtn" title="wishlist → commands">📋</button><button class="send" id="wt-dev-send">Send</button></div>';
    document.body.appendChild(btn); document.body.appendChild(panel);

    var input = panel.querySelector('#wt-dev-in'), wishBox = panel.querySelector('#wt-dev-wish');

    // feed keystrokes into the same-origin ttyd term (no physical keyboard needed)
    function feedTerm(seq){
      try { var f = panel.querySelector('#wt-dev-if'), w = f && f.contentWindow;
        if (w && w.term && w.term.input){ w.term.input(seq, true); return true; }
        toast('open the terminal first'); return false;
      } catch (e) { toast('terminal not ready'); return false; }
    }
    function send(cmd){ cmd = (cmd==null?input.value:cmd); if (!String(cmd).trim()) return;
      if (feedTerm(cmd + '\r')){ hist = pushHist(hist, cmd); try { localStorage.setItem(KEY, JSON.stringify(hist)); } catch(e){} hidx = hist.length; input.value = ''; } }
    function recall(dir){ hidx = histStep(hidx, dir, hist.length); input.value = cmdAt(hist, hidx); input.focus(); }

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
    panel.querySelector('#wt-dev-send').addEventListener('click', function(){ send(); });
    panel.querySelector('#wt-dev-prev').addEventListener('click', function(){ recall(-1); });
    panel.querySelector('#wt-dev-next').addEventListener('click', function(){ recall(1); });
    input.addEventListener('keydown', function(e){
      if (e.key === 'Enter'){ send(); }
      else if (e.key === 'ArrowUp'){ e.preventDefault(); recall(-1); }
      else if (e.key === 'ArrowDown'){ e.preventDefault(); recall(1); }
    });

    // 📋 wishlist → commands
    function loadWishes(){
      wishBox.innerHTML = '<div class="w" style="color:#6a8299">loading wishes…</div>';
      fetch('/api/wishlist', { cache:'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
        var ws = (j && j.wishes) || [];
        var open = ws.filter(function(w){ return w.status !== 'dispatched' && w.status !== 'done'; }).slice(0, 40);
        if (!open.length){ wishBox.innerHTML = '<div class="w" style="color:#6a8299">no open wishes</div>'; return; }
        wishBox.innerHTML = open.map(function(w){ var t=(''+(w.text||'')).replace(/[<>]/g,'').slice(0,90); return '<div class="w" data-t="'+t.replace(/"/g,'&quot;')+'"><b>•</b> '+t+'</div>'; }).join('');
        Array.prototype.forEach.call(wishBox.querySelectorAll('.w'), function(el){ if (!el.dataset.t) return; el.addEventListener('click', function(){ input.value = el.dataset.t; input.focus(); wishBox.classList.remove('show'); }); });
      }).catch(function(){ wishBox.innerHTML = '<div class="w" style="color:#ff8fa0">wishlist unreachable</div>'; });
    }
    panel.querySelector('#wt-dev-wbtn').addEventListener('click', function(){ var s = !wishBox.classList.contains('show'); wishBox.classList.toggle('show', s); if (s) loadWishes(); });
    // 🌱 plant the command line as a wish (two-way: terminal -> wishlist, not just wishlist -> terminal)
    panel.querySelector('#wt-dev-fw').addEventListener('click', function(){ var t = input.value.trim(); if (!t){ toast('type a wish first'); return; }
      fetch('/api/wishlist', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ agent:'dreamer', source:'devterm', text:t, priority:3 }) })
        .then(function(r){ return r.json(); }).then(function(j){ toast(j&&j.success?'🌱 wish planted':'wish failed'); if (j&&j.success) input.value=''; }).catch(function(){ toast('🌳 tree unreachable'); }); });

    if (typeof window !== 'undefined') window.addEventListener('wt-open-console', function(){ if (!panel.classList.contains('show')) toggle(); });
    return { toggle: toggle, panel: panel, kbd: kbd, send: send, history: function(){ return hist.slice(); } };
  }

  var API = { mount: mount, pushHist: pushHist, histStep: histStep, cmdAt: cmdAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DevPanel = API;

  // ── self-test (node): `node devpanel.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var h = pushHist([], 'ls'); h = pushHist(h, 'pwd'); h = pushHist(h, 'pwd');   // consecutive dupe skipped
    assert.deepStrictEqual(h, ['ls','pwd']);
    assert.deepStrictEqual(pushHist(['a'], '  '), ['a']);                          // empty skipped
    assert.strictEqual(pushHist([], 'x', 2).length, 1);
    var capped = pushHist(pushHist(pushHist([], 'a', 2), 'b', 2), 'c', 2);
    assert.deepStrictEqual(capped, ['b','c']);                                     // cap keeps newest
    assert.strictEqual(histStep(2, -1, 2), 1); assert.strictEqual(histStep(0, -1, 2), 0);   // clamp low
    assert.strictEqual(histStep(2, 1, 2), 2);                                      // clamp high (== len)
    assert.strictEqual(cmdAt(['ls','pwd'], 0), 'ls'); assert.strictEqual(cmdAt(['ls','pwd'], 2), '');   // len slot = empty
    console.log('devpanel self-test: 8/8 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
