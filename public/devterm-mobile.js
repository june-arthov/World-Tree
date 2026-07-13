/* devterm-mobile.js — phone helper bar for the ttyd dev console.
 * Injected into the ttyd page by nginx (sub_filter, before </body>).
 * Solves: mobile browsers give no reliable "Paste" into the xterm canvas.
 * A plain <textarea> DOES get the native long-press Paste menu on every phone,
 * so the user pastes there, then we forward into the terminal.
 *
 * ttyd exposes the xterm instance as window.term:
 *   term.paste(text)      -> bracketed-paste-aware insert (good for multiline)
 *   term.input(data,true) -> raw key bytes (Enter, Ctrl-C, arrows, Esc, Tab)
 *   term.fit()            -> re-fit terminal to its container after we resize it
 */
(function () {
  'use strict';
  if (window.__devtermMobile) return;            // idempotent
  window.__devtermMobile = true;

  function waitForTerm(cb, tries) {
    tries = tries || 0;
    if (window.term && typeof window.term.paste === 'function') return cb();
    if (tries > 100) return;                      // ~20s then give up
    setTimeout(function () { waitForTerm(cb, tries + 1); }, 200);
  }

  function send(data)  { try { window.term.input(data, true); } catch (e) {} }
  function paste(text) { if (!text) return; try { window.term.paste(text); } catch (e) {} }

  // grab-n-move: drag `el` by `handle`, persist to localStorage[key]; double-tap the handle resets.
  // For the bottom bar we also release the reserved terminal height (--dt-bar-h) while it floats.
  function dtDrag(el, handle, key) {
    var isBar = el.id === 'dt-mobile-bar';
    function floatIt() { el.style.right = 'auto'; el.style.bottom = 'auto'; if (isBar) { if (!el.style.width) el.style.width = el.offsetWidth + 'px'; document.documentElement.style.setProperty('--dt-bar-h', '0px'); } }
    function reset() { el.style.left = el.style.top = el.style.right = el.style.bottom = el.style.width = ''; try { localStorage.removeItem(key); } catch (e) {} }
    try { var s = JSON.parse(localStorage.getItem(key) || 'null'); if (s) { floatIt(); el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; if (isBar && s.w) el.style.width = s.w + 'px'; } } catch (e) {}
    var dg = false, moved = false, ox = 0, oy = 0;
    handle.style.cursor = 'grab'; handle.style.touchAction = 'none';
    handle.addEventListener('pointerdown', function (e) { dg = true; moved = false; var r = el.getBoundingClientRect(); ox = e.clientX - r.left; oy = e.clientY - r.top; try { handle.setPointerCapture(e.pointerId); } catch (x) {} });
    handle.addEventListener('pointermove', function (e) { if (!dg) return; if (!moved) { moved = true; floatIt(); } var x = Math.max(0, Math.min(window.innerWidth - 44, e.clientX - ox)), y = Math.max(0, Math.min(window.innerHeight - 30, e.clientY - oy)); el.style.left = x + 'px'; el.style.top = y + 'px'; e.preventDefault(); });
    handle.addEventListener('pointerup', function () { if (!dg) return; dg = false; if (!moved) return; try { localStorage.setItem(key, JSON.stringify({ x: parseInt(el.style.left, 10) || 0, y: parseInt(el.style.top, 10) || 0, w: el.offsetWidth })); } catch (x) {} });
    handle.addEventListener('dblclick', function (e) { e.preventDefault(); e.stopPropagation(); reset(); });
  }
  window.__dtDrag = dtDrag;   // shared across the module's separate IIFEs (bar, gauges, …)

  waitForTerm(function () {
    var bar = document.createElement('div');
    bar.id = 'dt-mobile-bar';
    bar.innerHTML = [
      '<div id="dt-row-keys">',
        '<span id="dt-bar-grip" class="dt-k" title="drag me · double-tap to reset">⠿</span>',
        '<button data-k="esc"   class="dt-k">Esc</button>',
        '<button data-k="tab"   class="dt-k">Tab</button>',
        '<button data-k="cc"    class="dt-k">^C</button>',
        '<button data-k="up"    class="dt-k">▲</button>',
        '<button data-k="down"  class="dt-k">▼</button>',
        '<button data-k="left"  class="dt-k">◀</button>',
        '<button data-k="right" class="dt-k">▶</button>',
        '<button id="dt-btw-open" class="dt-k dt-btw-launch" title="{ DEV TEAM DISCUSION FOR PROMTS } — craft a prompt together, then /BTW into the terminal">✦</button>',
        '<button id="dt-collapse" class="dt-k" title="hide">▾</button>',
      '</div>',
      '<div id="dt-row-paste">',
        '<button id="dt-clip" title="read clipboard">📋</button>',
        '<textarea id="dt-text" rows="1" autocapitalize="off" autocomplete="off" ',
          'autocorrect="off" spellcheck="false" placeholder="long-press → Paste, then ➤ or ⏎"></textarea>',
        '<button id="dt-insert" title="insert (no Enter)">➤</button>',
        '<button id="dt-enter"  title="insert + Enter">⏎</button>',
      '</div>'
    ].join('');
    document.body.appendChild(bar);

    var css = document.createElement('style');
    css.textContent =
      '#dt-mobile-bar{position:fixed;left:0;right:0;bottom:0;z-index:2147483646;' +
        'background:rgba(18,18,26,.5);-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);' +
        'border-top:1px solid rgba(255,225,77,.35);font-family:system-ui,sans-serif;' +
        'padding:5px 6px calc(5px + env(safe-area-inset-bottom)) 6px;box-sizing:border-box;border-radius:12px;' +
        'box-shadow:0 -2px 16px rgba(0,0,0,.45);}' +
      '#dt-mobile-bar button,#dt-mobile-bar #dt-bar-grip{background:rgba(38,38,51,.5);color:#ffe14d;border:1px solid rgba(255,225,77,.4);' +
        'border-radius:7px;font-size:15px;line-height:1;padding:9px 10px;min-width:38px;' +
        'cursor:pointer;-webkit-tap-highlight-color:transparent;text-shadow:0 1px 2px rgba(0,0,0,.6);}' +
      '#dt-mobile-bar button:active{background:rgba(255,225,77,.28);}' +
      '#dt-bar-grip{display:inline-flex;align-items:center;justify-content:center;color:#ffe14d;font-size:16px;}' +
      '#dt-row-keys{display:flex;gap:5px;margin-bottom:5px;flex-wrap:wrap;}' +
      '#dt-collapse{margin-left:auto;}' +
      '#dt-row-paste{display:flex;gap:5px;align-items:flex-end;}' +
      '#dt-text{flex:1;min-width:0;resize:none;max-height:120px;background:rgba(14,14,20,.55);' +
        'color:#ffe14d;caret-color:#ffe14d;border:1px solid rgba(255,225,77,.4);border-radius:7px;padding:9px;' +
        'font:14px/1.3 ui-monospace,Menlo,monospace;box-sizing:border-box;}' +
      '#dt-text::placeholder{color:rgba(255,225,77,.5);}' +
      '#dt-mobile-bar.dt-min #dt-row-keys{margin-bottom:0;}' +
      '#dt-mobile-bar.dt-min #dt-row-paste,' +
      '#dt-mobile-bar.dt-min .dt-k:not(#dt-collapse){display:none;}' +
      '#dt-mobile-bar.dt-min #dt-collapse{margin-left:0;}' +
      // Reserve space for the bar so the terminal's bottom rows (the live
      // prompt) sit ABOVE it instead of behind it. ttyd watches this
      // container with a ResizeObserver and refits the PTY automatically.
      'html #terminal-container{height:calc(100% - var(--dt-bar-h,0px))!important;}';
    document.head.appendChild(css);

    // grab-n-move the bottom bar by its ⠿ grip (double-tap to snap back to the bottom)
    var _barGrip = bar.querySelector('#dt-bar-grip'); if (_barGrip) dtDrag(bar, _barGrip, 'dt_bar_pos');

    var KEYS = { esc:'\x1b', tab:'\t', cc:'\x03',
                 up:'\x1b[A', down:'\x1b[B', right:'\x1b[C', left:'\x1b[D' };
    var ta = bar.querySelector('#dt-text');

    // auto-grow the textarea
    function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; }
    ta.addEventListener('input', grow);

    // Tell the terminal how much room to leave at the bottom. We subtract the
    // textarea's *growth* so typing a multiline paste lets the box expand over
    // the terminal WITHOUT resizing the PTY on every keystroke (no SIGWINCH
    // churn). Reserve only tracks the resting bar: keys row + 1-line paste row.
    var taBase = ta.offsetHeight || 0;
    function applyReserve() {
      var grew = Math.max(0, ta.offsetHeight - taBase);
      var h = Math.max(0, bar.offsetHeight - grew);
      document.documentElement.style.setProperty('--dt-bar-h', h + 'px');
    }
    // Recompute on real geometry changes (collapse, rotate, keyboard) but not
    // on textarea growth — that nets to the same value so the CSS var, and thus
    // the PTY size, stays put. ResizeObserver is debounced to coalesce bursts.
    var rt;
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        clearTimeout(rt); rt = setTimeout(applyReserve, 120);
      }).observe(bar);
    }
    applyReserve();

    bar.querySelector('#dt-row-keys').addEventListener('click', function (e) {
      var b = e.target.closest('.dt-k'); if (!b) return;
      if (b.id === 'dt-collapse') {
        var min = bar.classList.toggle('dt-min');
        b.textContent = min ? '▴' : '▾';
        setTimeout(applyReserve, 60);
        return;
      }
      if (b.id === 'dt-btw-open') { if (window.__dtBTW) window.__dtBTW.toggle(); return; }
      var k = KEYS[b.dataset.k]; if (k) send(k);
      window.term.focus && window.term.focus();
    });

    function flush(withEnter) {
      var v = ta.value;
      if (v) paste(v);
      if (withEnter) send('\r');
      ta.value = ''; grow();
      window.term.focus && window.term.focus();
    }
    bar.querySelector('#dt-insert').addEventListener('click', function () { flush(false); });
    bar.querySelector('#dt-enter').addEventListener('click',  function () { flush(true); });

    // 📋 try the Clipboard API (https + this click = a user gesture). If blocked,
    // just focus the box so the user can long-press → Paste manually.
    bar.querySelector('#dt-clip').addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (t) {
          if (t) { ta.value += t; grow(); }
          ta.focus();
        }).catch(function () { ta.focus(); });
      } else { ta.focus(); }
    });

    // keep the terminal sized above the bar
    setTimeout(applyReserve, 200);
    window.addEventListener('resize', function () { setTimeout(applyReserve, 60); });
  });
})();

/* ─────────────────────────────────────────────────────────────────────────
 * devterm HUD — sci-fi curved frame + control pod (scale / auto-arrange /
 * rotate the panel) + a yellow wish-star wired to /api/wishlist (the same
 * scroll Merlin reads). Same injected layer as the helper bar above; only
 * ever runs on the ttyd page, so no SPA gating is needed.
 * ───────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  if (window.__devtermHud) return;
  window.__devtermHud = true;

  var DEF_FONT = 14, POD_DEFAULT = 'tr';
  function ls(k, v){ try { return v === undefined ? localStorage.getItem(k) : (localStorage.setItem(k, v), v); } catch (e) { return null; } }
  function ready(fn){ if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }

  ready(function () {
    var css = document.createElement('style');
    css.textContent = [
      // curved-edge glowing frame (decorative — never eats touches)
      '#dt-frame{position:fixed;inset:6px;border-radius:18px;pointer-events:none;z-index:2147483640;',
        'border:1.5px solid rgba(54,230,255,.32);',
        'box-shadow:inset 0 0 26px rgba(54,230,255,.10),inset 0 0 2px rgba(160,107,255,.5),0 0 0 1px rgba(160,107,255,.12);}',
      '#dt-frame .dt-cnr{position:absolute;width:22px;height:22px;border:2px solid #36e6ff;opacity:.6;',
        'filter:drop-shadow(0 0 4px rgba(54,230,255,.7));animation:dt-glow 3.4s ease-in-out infinite;}',
      '#dt-frame .dt-tl{top:-1px;left:-1px;border-right:0;border-bottom:0;border-top-left-radius:17px;}',
      '#dt-frame .dt-tr{top:-1px;right:-1px;border-left:0;border-bottom:0;border-top-right-radius:17px;}',
      '#dt-frame .dt-bl{bottom:-1px;left:-1px;border-right:0;border-top:0;border-bottom-left-radius:17px;}',
      '#dt-frame .dt-br{bottom:-1px;right:-1px;border-left:0;border-top:0;border-bottom-right-radius:17px;}',
      '@keyframes dt-glow{0%,100%{opacity:.4}50%{opacity:.95}}',
      // control pod
      '#dt-pod{position:fixed;top:14px;right:14px;z-index:2147483645;display:flex;gap:5px;align-items:center;',
        'flex-wrap:wrap;max-width:min(94vw,360px);justify-content:flex-end;',
        'background:rgba(14,16,24,.72);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);',
        'border:1px solid rgba(54,230,255,.30);border-radius:14px;padding:5px 7px;',
        'box-shadow:0 4px 16px rgba(0,0,0,.5);font-family:system-ui,sans-serif;touch-action:none;}',
      // cartoony 8-bit pod buttons: thick outline, bubbly corners, 3D push-shadow that depresses on tap
      '#dt-pod button{background:linear-gradient(#222838,#171c28);color:#cfe9ff;border:2px solid #3a465c;border-radius:12px;',
        'font-size:15px;font-weight:700;line-height:1;padding:8px 11px;min-width:38px;cursor:pointer;-webkit-tap-highlight-color:transparent;',
        'box-shadow:0 3px 0 #0c1018;transition:transform .07s,box-shadow .07s;}',
      '#dt-pod button:active{transform:translateY(3px);box-shadow:0 0 0 #0c1018;}',
      // 🟢 big cartoony "send to terminal" push button
      '#dt-send{background:linear-gradient(#48ef7e,#1f9d4d)!important;color:#053316!important;border:3px solid #b6ffd2!important;',
        'font-weight:900!important;font-size:16px!important;letter-spacing:.5px;padding:10px 16px!important;border-radius:14px!important;',
        'min-width:88px;text-shadow:0 1px 0 rgba(255,255,255,.5);box-shadow:0 4px 0 #0c5926;transition:transform .08s,box-shadow .08s,opacity .2s;opacity:.35;}',
      '#dt-send.armed{opacity:1;animation:dtsend 1.1s ease-in-out infinite;}',
      '#dt-send.armed:active{transform:translateY(4px)!important;box-shadow:0 0 0 #0c5926!important;}',
      '@keyframes dtsend{0%,100%{box-shadow:0 4px 0 #0c5926,0 0 7px rgba(72,239,126,.55);transform:translateY(0);}',
        '50%{box-shadow:0 4px 0 #0c5926,0 0 22px rgba(72,239,126,1);transform:translateY(-3px) scale(1.05);}}',
      '#dt-grip{cursor:grab;color:#5f6b80;font-size:15px;padding:0 3px;user-select:none;-webkit-user-select:none;}',
      '#dt-wish{color:#1a1206!important;border:1px solid #ffd76a!important;',
        'background:radial-gradient(circle at 35% 30%,#ffe9a6,#F5BE4F 60%,#e09f1f)!important;',
        'box-shadow:0 0 10px rgba(245,190,79,.55)!important;font-size:15px!important;}',
      '#dt-pod.dt-collapsed button:not(#dt-wish):not(#dt-pod-tog),#dt-pod.dt-collapsed #dt-grip{display:none;}',
      // wish popup
      '#dt-wish-pop{position:fixed;z-index:2147483647;display:none;flex-direction:column;gap:8px;width:min(82vw,300px);',
        'background:#12141c;border:1px solid rgba(245,190,79,.5);border-radius:14px;padding:12px;',
        'box-shadow:0 10px 40px rgba(0,0,0,.6);font-family:system-ui,sans-serif;color:#eaeaf2;}',
      '#dt-wish-pop.dt-show{display:flex;}',
      '#dt-wish-pop h4{margin:0;font-size:12px;color:#F5BE4F;font-weight:600;line-height:1.3;}',
      '#dt-wish-pop textarea{resize:none;min-height:58px;background:#0e0e14;color:#eaeaf2;border:1px solid #3a3a4a;',
        'border-radius:8px;padding:8px;font:13px/1.35 ui-monospace,Menlo,monospace;box-sizing:border-box;}',
      '#dt-wish-rank{display:flex;gap:4px;}',
      '#dt-wish-rank .dt-rk{flex:1;background:#1b1f2b;border:1px solid #2f3a4a;color:#8a93a6;border-radius:7px;padding:6px 0;font-size:14px;cursor:pointer;}',
      '#dt-wish-rank .dt-rk.on{background:#F5BE4F;color:#1a1206;border-color:#F5BE4F;}',
      '#dt-wish-act{display:flex;gap:6px;}',
      '#dt-wish-act button{flex:1;border-radius:8px;padding:8px;font-size:13px;cursor:pointer;border:1px solid #2f3a4a;background:#1b1f2b;color:#cfe9ff;}',
      '#dt-wish-send{background:#F5BE4F!important;color:#1a1206!important;border-color:#F5BE4F!important;font-weight:600;}',
      '#dt-toast{position:fixed;z-index:2147483647;left:50%;transform:translateX(-50%);bottom:calc(80px + var(--dt-bar-h,0px));',
        'background:#12141c;border:1px solid rgba(54,230,255,.4);color:#cfe9ff;padding:8px 14px;border-radius:10px;',
        'font:13px system-ui;opacity:0;transition:opacity .25s;pointer-events:none;}',
      '#dt-toast.dt-show{opacity:1;}',
      // 🩺 Percy diagnostic card
      '#dt-diag-pop{position:fixed;z-index:2147483647;display:none;flex-direction:column;gap:8px;width:min(88vw,360px);max-height:70vh;',
        'background:#12141c;border:1px solid rgba(255,122,208,.5);border-radius:14px;padding:12px;',
        'box-shadow:0 10px 40px rgba(0,0,0,.6);font-family:system-ui,sans-serif;color:#eaeaf2;}',
      '#dt-diag-pop.dt-show{display:flex;}',
      '#dt-diag-pop h4{margin:0;font-size:12px;color:#ff7ad0;font-weight:600;display:flex;justify-content:space-between;align-items:center;}',
      '#dt-diag-pop pre{margin:0;overflow:auto;background:#0e0e14;border:1px solid #2f3a4a;border-radius:8px;padding:10px;',
        'font:12px/1.5 ui-monospace,Menlo,monospace;color:#cfe9ff;white-space:pre-wrap;word-break:break-word;}',
      '#dt-diag-pop .dt-diag-x{background:#1b1f2b;border:1px solid #2f3a4a;color:#cfe9ff;border-radius:7px;padding:3px 9px;cursor:pointer;font-size:13px;}',
      // 🌀 boop section
      '#dt-boop-pop{position:fixed;z-index:2147483647;display:none;flex-direction:column;gap:9px;width:min(88vw,360px);max-height:74vh;overflow:auto;',
        'background:#12141c;border:1px solid rgba(255,122,208,.5);border-radius:14px;padding:13px;',
        'box-shadow:0 10px 40px rgba(0,0,0,.6);font-family:system-ui,sans-serif;color:#eaeaf2;}',
      '#dt-boop-pop.dt-show{display:flex;}',
      '#dt-boop-pop h4{margin:0;font-size:12px;color:#ff7ad0;font-weight:600;display:flex;justify-content:space-between;align-items:center;}',
      '#dt-boop-pop .bp-next{background:#0e0e14;border:1px solid rgba(255,122,208,.4);border-radius:9px;padding:9px;font-size:13px;}',
      '#dt-boop-pop .bp-realms{display:flex;flex-wrap:wrap;gap:5px;font-size:12px;color:#cfe9ff;}',
      '#dt-boop-pop .bp-realms span{background:#0e0e14;border:1px solid #2f3a4a;border-radius:7px;padding:3px 7px;}',
      '#dt-boop-pop .bp-koan{font-style:italic;color:#F5BE4F;font-size:12px;}',
      '#dt-boop-pop .bp-row{display:flex;gap:6px;}',
      '#dt-boop-pop button{border-radius:8px;padding:9px;font-size:13px;cursor:pointer;border:1px solid #2f3a4a;background:#1b1f2b;color:#cfe9ff;}',
      '#dt-boop-go{flex:2;background:#e23b6d!important;color:#fff!important;border-color:#ff5a85!important;font-weight:700;letter-spacing:.5px;box-shadow:0 0 12px rgba(226,59,109,.5);}',
      '#dt-boop-pop .bp-x{background:#1b1f2b;border:1px solid #2f3a4a;color:#cfe9ff;border-radius:7px;padding:3px 9px;cursor:pointer;font-size:13px;}'
    ].join('');
    document.head.appendChild(css);

    var frame = document.createElement('div');
    frame.id = 'dt-frame';
    frame.innerHTML = '<i class="dt-cnr dt-tl"></i><i class="dt-cnr dt-tr"></i><i class="dt-cnr dt-bl"></i><i class="dt-cnr dt-br"></i>';
    document.body.appendChild(frame);

    var pod = document.createElement('div');
    pod.id = 'dt-pod';
    pod.innerHTML = [
      '<span id="dt-grip" title="drag">⠿</span>',
      '<button id="dt-wish" title="make a wish">★</button>',
      '<button id="dt-mic" title="voice → text">🎤</button>',
      '<button id="dt-upload" title="upload media (image / video / audio)">📤</button>',
      '<button id="dt-send" title="upload media first">▶ SEND</button>',
      '<button id="dt-md" title="load a .md scroll into the terminal" style="background:#ff7ad0;color:#fff;text-shadow:1px 1px 0 #a83a82;font-weight:700;font-family:monospace">🎈W</button>',
      '<button id="dt-diag" title="Percy diagnostic — ops health sweep">🩺</button>',
      '<button id="dt-boop" title="BOOP — the wish pulse + go boop">🌀</button>',
      '<button id="dt-edit" title="compose / edit pane">✎</button>',
      '<button id="dt-set" title="settings">⚙</button>',
      '<button data-a="minus" title="smaller text">A−</button>',
      '<button data-a="plus"  title="bigger text">A+</button>',
      '<button data-a="arrange" title="auto-arrange / fit">⌖</button>',
      '<button data-a="rotate"  title="move panel">↻</button>',
      '<button id="dt-pod-tog" title="collapse">–</button>'
    ].join('');
    document.body.appendChild(pod);

    var pop = document.createElement('div');
    pop.id = 'dt-wish-pop';
    pop.innerHTML = [
      '<h4>★ Make a wish — drops into the scroll Merlin reads</h4>',
      '<textarea id="dt-wish-text" placeholder="what should the world-tree grow next?"></textarea>',
      '<div id="dt-wish-rank">',
        '<button class="dt-rk" data-r="1">1</button>',
        '<button class="dt-rk" data-r="2">2</button>',
        '<button class="dt-rk on" data-r="3">3</button>',
        '<button class="dt-rk" data-r="4">4</button>',
        '<button class="dt-rk" data-r="5">5</button>',
      '</div>',
      '<div id="dt-wish-act"><button id="dt-wish-cancel">cancel</button><button id="dt-wish-send">send wish</button></div>'
    ].join('');
    document.body.appendChild(pop);

    var diagPop = document.createElement('div');
    diagPop.id = 'dt-diag-pop';
    diagPop.innerHTML = '<h4>🩺 Percy diagnostic <button class="dt-diag-x">close</button></h4><pre id="dt-diag-body">…</pre>';
    document.body.appendChild(diagPop);

    var boopPop = document.createElement('div');
    boopPop.id = 'dt-boop-pop';
    boopPop.innerHTML = '<h4>🌀 BOOP — the wish pulse <button class="bp-x">close</button></h4>'
      + '<div id="dt-boop-body" style="font-size:13px;color:#8a93a6">…</div>'
      + '<div class="bp-row"><button id="dt-boop-go">🌀 GO BOOP</button><button id="dt-boop-ext" title="extend run window +8h">+8h</button></div>';
    document.body.appendChild(boopPop);

    var toast = document.createElement('div'); toast.id = 'dt-toast'; document.body.appendChild(toast);
    var toastT;
    function showToast(msg){ toast.textContent = msg; toast.classList.add('dt-show'); clearTimeout(toastT); toastT = setTimeout(function(){ toast.classList.remove('dt-show'); }, 2200); }

    // 📤 upload an image to the Library — no Supabase login (hits /api/public/upload).
    var _lastUpload = null;   // {abs, kind, filename} — the green ▶ button sends it to the terminal
    function setSendEnabled(on){ var b = document.getElementById('dt-send'); if (b){ b.classList.toggle('armed', !!on); b.title = on ? 'send last upload to terminal' : 'upload media first'; } }
    function doUpload(){
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*,audio/*';
      inp.onchange = function(){
        var f = inp.files && inp.files[0]; if (!f) return;
        if (!/^(image|video|audio)\//.test(f.type)){ showToast('image / video / audio only'); return; }
        if (f.size > 80*1024*1024){ showToast('too big (max 80MB)'); return; }
        showToast('uploading ' + f.name + '…');
        var r = new FileReader();
        r.onload = function(){
          var b64 = String(r.result).split(',')[1];
          fetch('/api/public/upload', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ name: f.name, mime: f.type, dataBase64: b64 }) })
            .then(function(x){ return x.json(); })
            .then(function(j){
              if (j && j.url){
                _lastUpload = { abs: '/root/dashboard_v3/game-workspace/uploads/' + j.filename, kind: j.kind || (f.type.split('/')[0]), filename: j.filename };
                setSendEnabled(true);
                var icon = _lastUpload.kind === 'image' ? '🖼' : _lastUpload.kind === 'video' ? '🎬' : '🎵';
                showToast(icon + ' ' + j.filename + ' uploaded — hit ▶ to send to terminal');
              } else showToast('upload failed: ' + ((j&&j.error)||'?'));
            })
            .catch(function(){ showToast('upload error'); });
        };
        r.readAsDataURL(f);
      };
      inp.click();
    }
    // 🟢 ▶ send last upload to the terminal so Claude-in-session can work with it.
    function sendLastToTerminal(){
      if (!_lastUpload){ showToast('upload media first (📤)'); return; }
      var k = _lastUpload.kind, verb = k === 'image' ? 'analyze this image' : k === 'video' ? 'inspect this video (ffprobe/frames)' : k === 'audio' ? 'inspect this audio (duration/transcribe)' : 'analyze this file';
      paste(verb + ': ' + _lastUpload.abs);
      // auto-press Enter so it actually SENDS (no manual ⏎ needed — the whole point on a phone).
      // small delay lets the bracketed paste settle before the newline.
      setTimeout(function(){ send('\r'); if (window.term && window.term.focus) window.term.focus(); }, 120);
      showToast('▶ ' + _lastUpload.filename + ' → sent to the AI');
    }

    // 🌀 BOOP section — the wish pulse, with a red GO BOOP trigger + extend-window property.
    function fmtBoop(j){
      if (!j || !j.cycle) return 'no board yet — boop hasn\'t run.';
      var h = '<div style="color:#8a93a6;font-size:12px">boop #' + j.cycle + ' · ' + (j.total||0) + ' wishes'
        + (j.delta ? (j.delta.arrived ? ' · 🌱'+j.delta.arrived : '') + (j.delta.harvested ? ' · ✅'+j.delta.harvested : '') : '') + '</div>';
      if (j.next) h += '<div class="bp-next">👉 ' + (j.next.meeting ? '🌟 ' : '') + '«' + (j.next.title||'') + '»<br><span style="color:#8a93a6;font-size:11px">' + (j.next.realm||'') + ' · p' + j.next.priority + '</span></div>';
      if (j.realms) h += '<div class="bp-realms">' + j.realms.map(function(r){ return '<span>' + r.glyph + ' ' + r.count + '</span>'; }).join('') + '</div>';
      if (j.koan) h += '<div class="bp-koan">🪶 ' + j.koan + '</div>';
      return h;
    }
    function refreshBoop(){ fetch('/api/public/boop').then(function(r){return r.json();}).then(function(j){ document.getElementById('dt-boop-body').innerHTML = fmtBoop(j); }).catch(function(){}); }
    function doBoop(){ boopPop.classList.add('dt-show'); refreshBoop(); }
    boopPop.querySelector('.bp-x').addEventListener('click', function(){ boopPop.classList.remove('dt-show'); });
    boopPop.querySelector('#dt-boop-go').addEventListener('click', function(){
      showToast('🌀 booping…'); var b = boopPop.querySelector('#dt-boop-go'); b.disabled = true;
      fetch('/api/public/boop/run', { method:'POST' }).then(function(r){return r.json();}).then(function(j){
        b.disabled = false; if (j && j.board){ document.getElementById('dt-boop-body').innerHTML = fmtBoop(j.board); showToast('🌀 boop #' + j.board.cycle); } else showToast('boop failed');
      }).catch(function(){ b.disabled = false; showToast('boop error'); });
    });
    boopPop.querySelector('#dt-boop-ext').addEventListener('click', function(){
      fetch('/api/public/boop/extend', { method:'POST' }).then(function(r){return r.json();}).then(function(j){ showToast(j && j.ok ? '⏱ run window +8h' : 'extend failed'); }).catch(function(){ showToast('extend error'); });
    });

    // 🩺 Percy diagnostic — read-only ops health sweep, shown in a card (NOT pasted to the shell).
    function fmtDiag(j){
      var L = [];
      L.push('verdict: ' + j.verdict);
      if (j.flags && j.flags.length) j.flags.forEach(function(f){ L.push('  ⚠ ' + f); });
      L.push('');
      if (j.git) L.push('git    ' + j.git.head + ' (' + j.git.branch + ')' + (j.git.dirty ? ' · ' + j.git.dirty + ' dirty' : ''));
      if (j.host) L.push('host   load ' + j.host.load1 + ' · mem ' + j.host.memFreePct + '% free · up ' + j.host.uptimeH + 'h');
      if (j.diskUsedPct != null) L.push('disk   ' + j.diskUsedPct + '% used');
      if (j.clientModules != null) L.push('client ' + j.clientModules + ' js modules');
      if (j.pm2) { L.push('pm2:'); j.pm2.forEach(function(p){ L.push('  ' + (p.status === 'online' ? '●' : '○') + ' ' + p.name + ' · ' + p.status + ' · r' + p.restarts + ' · ' + p.cpu + '% · ' + p.memMB + 'MB'); }); }
      if (j.wishlist) L.push('wishes ' + j.wishlist.total + ' (' + Object.keys(j.wishlist.byStatus).map(function(k){ return k + ':' + j.wishlist.byStatus[k]; }).join(' ') + ')');
      if (j.boop) { L.push('boop   #' + j.boop.cycle + ' · next «' + (j.boop.next ? j.boop.next.title : '—') + '»'); if (j.boop.realms) L.push('       ' + j.boop.realms.map(function(r){ return r.glyph + r.count; }).join(' ')); }
      if (j.recentCommits && j.recentCommits.length){ L.push(''); L.push('recent builds:'); j.recentCommits.forEach(function(c){ L.push('  ' + c); }); }
      L.push(''); L.push(j.time);
      return L.join('\n');
    }
    function doDiagnose(){
      var body = document.getElementById('dt-diag-body');
      body.textContent = 'sweeping…'; diagPop.classList.add('dt-show');
      fetch('/api/percy/diagnose').then(function(r){ return r.json(); })
        .then(function(j){ body.textContent = fmtDiag(j); })
        .catch(function(){ body.textContent = 'diagnostic failed — server unreachable?'; });
    }
    diagPop.querySelector('.dt-diag-x').addEventListener('click', function(){ diagPop.classList.remove('dt-show'); });

    // 🎈 Wishflower — load a .md scroll into the terminal (paste its text via window.term).
    // An upgrade to the wishlist UX: drop a markdown wish-scroll straight into the session.
    function doLoadMd(){
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.md,.markdown,.txt,text/markdown,text/plain';
      inp.onchange = function(){
        var f = inp.files && inp.files[0]; if (!f) return;
        if (!/\.(md|markdown|txt)$/i.test(f.name)){ showToast('.md files only'); return; }
        if (f.size > 2*1024*1024){ showToast('too big (max 2MB)'); return; }
        var r = new FileReader();
        r.onload = function(){
          var text = String(r.result || '');
          try {
            if (window.term && typeof window.term.paste === 'function'){ window.term.paste('analyze this ' + (/\.md|\.markdown/i.test(f.name) ? 'markdown scroll' : 'document') + ' «' + f.name + '»:\n' + text); window.term.focus && window.term.focus(); showToast('🎈 loaded ' + f.name + ' (' + text.length + ' chars) → terminal'); }
            else showToast('terminal not ready');
          } catch (e) { showToast('load error'); }
        };
        r.readAsText(f);
      };
      inp.click();
    }

    // ── terminal scale (xterm via window.term) ──
    function fit(){ try { if (window.term && window.term.fit) window.term.fit(); } catch (e) {} }
    function getFont(){ try { return (window.term.options ? window.term.options.fontSize : window.term.getOption('fontSize')) || DEF_FONT; } catch (e) { return DEF_FONT; } }
    function setFont(px){ px = Math.max(8, Math.min(28, px)); try { if (window.term.options) window.term.options.fontSize = px; else window.term.setOption('fontSize', px); } catch (e) {} fit(); ls('dt_font', px); }
    (function waitFont(n){ n = n || 0; if (window.term){ var s = parseInt(ls('dt_font'), 10); if (s) setFont(s); return; } if (n < 100) setTimeout(function(){ waitFont(n + 1); }, 200); })();

    // ── pod placement: corner presets + free drag ──
    var CORNERS = ['tr','br','bl','tl'];
    function placePod(c){
      pod.style.transform = '';
      pod.style.top = pod.style.bottom = pod.style.left = pod.style.right = 'auto';
      var m = '14px', mb = 'calc(14px + var(--dt-bar-h,0px))';
      if (c === 'tr'){ pod.style.top = m; pod.style.right = m; }
      else if (c === 'br'){ pod.style.bottom = mb; pod.style.right = m; }
      else if (c === 'bl'){ pod.style.bottom = mb; pod.style.left = m; }
      else { pod.style.top = m; pod.style.left = m; }
      ls('dt_pod', c);
    }
    placePod(ls('dt_pod') || POD_DEFAULT);

    pod.addEventListener('click', function (e){
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'dt-pod-tog'){ var c = pod.classList.toggle('dt-collapsed'); b.textContent = c ? '+' : '–'; return; }
      if (b.id === 'dt-wish'){ openWish(); return; }
      if (b.id === 'dt-mic'){ toggleMic(); return; }
      if (b.id === 'dt-upload'){ doUpload(); return; }
      if (b.id === 'dt-send'){ sendLastToTerminal(); return; }
      if (b.id === 'dt-md'){ doLoadMd(); return; }
      if (b.id === 'dt-diag'){ doDiagnose(); return; }
      if (b.id === 'dt-boop'){ doBoop(); return; }
      if (b.id === 'dt-edit'){ openCompose(); return; }
      if (b.id === 'dt-set'){ openSettings(); return; }
      var a = b.dataset.a;
      if (a === 'minus') setFont(getFont() - 1);
      else if (a === 'plus') setFont(getFont() + 1);
      else if (a === 'arrange'){ setFont(DEF_FONT); placePod(POD_DEFAULT); fit(); showToast('arranged'); }
      else if (a === 'rotate'){ var cur = ls('dt_pod') || POD_DEFAULT; var i = (CORNERS.indexOf(cur) + 1) % CORNERS.length; placePod(CORNERS[i]); }
    });

    var grip = pod.querySelector('#dt-grip'), drag = null;
    grip.addEventListener('pointerdown', function (e){
      var r = pod.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { grip.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    grip.addEventListener('pointermove', function (e){
      if (!drag) return;
      var x = Math.max(2, Math.min(window.innerWidth - pod.offsetWidth - 2, e.clientX - drag.dx));
      var y = Math.max(2, Math.min(window.innerHeight - pod.offsetHeight - 2, e.clientY - drag.dy));
      pod.style.top = y + 'px'; pod.style.left = x + 'px'; pod.style.right = 'auto'; pod.style.bottom = 'auto';
    });
    grip.addEventListener('pointerup', function (e){ drag = null; try { grip.releasePointerCapture(e.pointerId); } catch (_) {} });

    // ── wish flow → /api/wishlist (auth-excluded, same origin) ──
    var rank = 3;
    function openWish(){
      var r = pod.getBoundingClientRect();
      pop.style.top = Math.min(window.innerHeight - 230, r.bottom + 8) + 'px';
      pop.style.right = '14px'; pop.style.left = 'auto';
      pop.classList.add('dt-show');
      pop.querySelector('#dt-wish-text').focus();
    }
    pop.querySelector('#dt-wish-rank').addEventListener('click', function (e){
      var b = e.target.closest('.dt-rk'); if (!b) return;
      rank = parseInt(b.dataset.r, 10);
      Array.prototype.forEach.call(pop.querySelectorAll('.dt-rk'), function (x){ x.classList.toggle('on', x === b); });
    });
    pop.querySelector('#dt-wish-cancel').addEventListener('click', function (){ pop.classList.remove('dt-show'); });
    pop.querySelector('#dt-wish-send').addEventListener('click', function (){
      var box = pop.querySelector('#dt-wish-text'), t = box.value.trim();
      if (!t){ box.focus(); return; }
      var wish = { agent: 'devterm', text: '[devterm] ' + t, priority: rank };
      try { var saved = JSON.parse(ls('dt_wishes') || '[]'); saved.push(wish); ls('dt_wishes', JSON.stringify(saved)); } catch (e) {}
      fetch('/api/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(wish) })
        .then(function (r){ return r.json(); })
        .then(function (){ showToast('★ wish sent to the scroll'); })
        .catch(function (){ showToast('saved locally (offline)'); });
      box.value = '';
      pop.classList.remove('dt-show');
    });

    // ── shared styles for the new panels ──
    var css2 = document.createElement('style');
    css2.textContent = [
      '.dt-panel{position:fixed;z-index:2147483647;display:none;flex-direction:column;gap:9px;',
        'background:#12141c;border:1px solid rgba(54,230,255,.4);border-radius:14px;padding:12px;',
        'box-shadow:0 10px 40px rgba(0,0,0,.65);font-family:system-ui,sans-serif;color:#eaeaf2;}',
      '.dt-panel.dt-show{display:flex;}',
      '.dt-panel h4{margin:0;font-size:12px;color:#36e6ff;font-weight:600;}',
      '.dt-row{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;}',
      '.dt-seg{display:flex;gap:4px;}',
      '.dt-seg button{background:#1b1f2b;border:1px solid #2f3a4a;color:#8a93a6;border-radius:7px;padding:5px 9px;font-size:12px;cursor:pointer;}',
      '.dt-seg button.on{background:#36e6ff;color:#06222a;border-color:#36e6ff;}',
      '#dt-compose{left:50%;top:50%;transform:translate(-50%,-50%);width:min(92vw,440px);}',
      '#dt-compose textarea{resize:vertical;min-height:34vh;background:#0e0e14;color:#eaeaf2;border:1px solid #3a3a4a;',
        'border-radius:8px;padding:10px;font:14px/1.4 ui-monospace,Menlo,monospace;box-sizing:border-box;}',
      '.dt-act{display:flex;gap:6px;}',
      '.dt-act button{flex:1;border-radius:8px;padding:9px;font-size:13px;cursor:pointer;border:1px solid #2f3a4a;background:#1b1f2b;color:#cfe9ff;}',
      '.dt-act .dt-primary{background:#36e6ff!important;color:#06222a!important;border-color:#36e6ff!important;font-weight:600;}',
      '#dt-set-pop{top:64px;right:14px;width:min(82vw,280px);}',
      '#dt-mic.on{background:#ff5470!important;color:#fff!important;border-color:#ff5470!important;box-shadow:0 0 10px rgba(255,84,112,.6)!important;}'
    ].join('');
    document.head.appendChild(css2);

    function insertToTerm(text, enter){ try { if (text) window.term.paste(text); if (enter) window.term.input('\r', true); window.term.focus && window.term.focus(); } catch (e) {} }

    // ── ⚙ settings (frame on/off, default font, STT backend) ──
    var SET_DEF = { frame: true, font: DEF_FONT, stt: 'auto' };
    function getSet(){ try { return Object.assign({}, SET_DEF, JSON.parse(ls('dt_set') || '{}')); } catch (e) { return Object.assign({}, SET_DEF); } }
    function saveSet(s){ ls('dt_set', JSON.stringify(s)); applySet(s); }
    function applySet(s){ frame.style.display = s.frame ? '' : 'none'; }
    applySet(getSet());

    var setPop = document.createElement('div');
    setPop.id = 'dt-set-pop'; setPop.className = 'dt-panel';
    setPop.innerHTML = [
      '<h4>⚙ devterm settings</h4>',
      '<div class="dt-row"><span>sci-fi frame</span><div class="dt-seg" data-k="frame"><button data-v="1">on</button><button data-v="0">off</button></div></div>',
      '<div class="dt-row"><span>default text size</span><div class="dt-seg" data-k="font"><button data-v="12">S</button><button data-v="14">M</button><button data-v="18">L</button></div></div>',
      '<div class="dt-row"><span>voice backend</span><div class="dt-seg" data-k="stt"><button data-v="auto">auto</button><button data-v="browser">browser</button><button data-v="server">server</button></div></div>',
      '<div class="dt-act"><button id="dt-set-close" class="dt-primary">done</button></div>'
    ].join('');
    document.body.appendChild(setPop);

    function paintSet(){
      var s = getSet();
      Array.prototype.forEach.call(setPop.querySelectorAll('.dt-seg'), function (seg){
        var k = seg.dataset.k, cur = String(s[k] === true ? 1 : s[k] === false ? 0 : s[k]);
        Array.prototype.forEach.call(seg.querySelectorAll('button'), function (btn){ btn.classList.toggle('on', btn.dataset.v === cur); });
      });
    }
    function openSettings(){ paintSet(); positionNear(setPop); setPop.classList.add('dt-show'); }
    setPop.addEventListener('click', function (e){
      if (e.target.id === 'dt-set-close'){ setPop.classList.remove('dt-show'); return; }
      var btn = e.target.closest('.dt-seg button'); if (!btn) return;
      var k = btn.parentNode.dataset.k, v = btn.dataset.v, s = getSet();
      if (k === 'frame') s.frame = v === '1';
      else if (k === 'font'){ s.font = parseInt(v, 10); setFont(s.font); }
      else s.stt = v;
      saveSet(s); paintSet();
    });

    // ── ✎ compose / edit pane (multi-line builder → terminal) ──
    var comp = document.createElement('div');
    comp.id = 'dt-compose'; comp.className = 'dt-panel';
    comp.innerHTML = [
      '<h4>✎ compose — write, then send to the terminal</h4>',
      '<textarea id="dt-comp-text" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="multi-line commands / heredocs…"></textarea>',
      '<div class="dt-act"><button id="dt-comp-cancel">close</button><button id="dt-comp-ins">insert</button><button id="dt-comp-run" class="dt-primary">insert + ⏎</button></div>'
    ].join('');
    document.body.appendChild(comp);
    function openCompose(){ comp.classList.add('dt-show'); comp.querySelector('#dt-comp-text').focus(); }
    comp.addEventListener('click', function (e){
      var id = e.target.id; if (!id) return;
      var box = comp.querySelector('#dt-comp-text');
      if (id === 'dt-comp-cancel'){ comp.classList.remove('dt-show'); }
      else if (id === 'dt-comp-ins'){ insertToTerm(box.value, false); comp.classList.remove('dt-show'); }
      else if (id === 'dt-comp-run'){ insertToTerm(box.value, true); box.value = ''; comp.classList.remove('dt-show'); }
    });

    // ── 🎤 transcription: browser Web Speech where available; else server STT ──
    var micBtn = pod.querySelector('#dt-mic'), recog = null, listening = false;
    function micOff(){ listening = false; micBtn.classList.remove('on'); try { recog && recog.stop(); } catch (e) {} }
    function toggleMic(){
      if (listening){ micOff(); return; }
      var backend = getSet().stt;
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      var useBrowser = (backend === 'browser') || (backend === 'auto' && SR);
      if (useBrowser && SR){
        recog = new SR(); recog.lang = 'en-US'; recog.interimResults = true; recog.continuous = false;
        var finalText = '';
        recog.onresult = function (e){ finalText = ''; for (var i = 0; i < e.results.length; i++) finalText += e.results[i][0].transcript; };
        recog.onerror = function (){ micOff(); showToast('mic error'); };
        recog.onend = function (){ if (finalText) insertToTerm(finalText, false); micOff(); };
        try { recog.start(); listening = true; micBtn.classList.add('on'); showToast('listening…'); }
        catch (e){ micOff(); showToast('mic unavailable'); }
        return;
      }
      // server STT path (Firefox / backend=server) — endpoint lands with the Vosk install
      serverSTT();
    }
    function serverSTT(){
      // wired for the upcoming /api/transcribe (Vosk). Probe so we fail honestly today.
      fetch('/api/transcribe', { method: 'OPTIONS' }).then(function (r){
        // any non-2xx (404 absent, 401 auth-gated-but-unbuilt) = not ready yet.
        if (!r.ok) showToast('server voice not set up yet');
        else showToast('server STT: record coming with Vosk install');
      }).catch(function (){ showToast('server voice not set up yet'); });
    }

    function positionNear(el){
      var r = pod.getBoundingClientRect();
      el.style.top = Math.min(window.innerHeight - 240, r.bottom + 8) + 'px';
      el.style.right = '14px'; el.style.left = 'auto';
    }
  });
})();

/* ─────────────────────────────────────────────────────────────────────────
 * 📊 8-BIT GAUGE CLUSTER (wishlist #40) — sound / net / viewers, honest meters.
 *   🔊 SOUND  — real mic level (tap to listen; never auto-prompts)
 *   📶 NET    — navigator.onLine + round-trip latency to /api/health → bars
 *   👁 VIEWERS — live wss client count (real `wsClients` from /api/health)
 * Cartoony LED segments matching the pod. Polls every 4s (no main-loop spam).
 * ───────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  function ready(fn){ if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  ready(function () {
    var SEG = 8;
    var css = document.createElement('style');
    css.textContent = [
      '#dt-gauges{position:fixed;left:14px;bottom:calc(14px + var(--dt-bar-h,0px));z-index:2147483644;',
        'display:flex;flex-direction:column;gap:5px;padding:7px 9px;font-family:ui-monospace,Menlo,monospace;',
        'background:rgba(14,16,24,.72);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);',
        'border:1px solid rgba(54,230,255,.30);border-radius:12px;box-shadow:0 4px 16px rgba(0,0,0,.5);',
        'transition:transform .12s,opacity .12s;}',
      '#dt-gauges.dt-g-min{transform:translateY(0);}',
      '#dt-gauges.dt-g-min .dt-g-row{display:none;}',
      '#dt-gauges .dt-g-head{display:flex;align-items:center;justify-content:space-between;gap:8px;',
        'font-size:10px;color:#5f6b80;letter-spacing:1px;cursor:pointer;user-select:none;-webkit-user-select:none;}',
      '#dt-gauges .dt-g-head b{color:#36e6ff;font-weight:700;}',
      '#dt-gauges .dt-g-grip{cursor:grab;color:#36e6ff;font-size:13px;touch-action:none;}',
      '#dt-gauges .dt-g-row{display:flex;align-items:center;gap:7px;font-size:11px;color:#cfe9ff;}',
      '#dt-gauges .dt-g-ico{width:16px;text-align:center;cursor:pointer;}',
      '#dt-gauges .dt-g-bars{display:flex;gap:2px;}',
      '#dt-gauges .dt-g-cell{width:7px;height:13px;border-radius:2px;background:#1b2230;',
        'box-shadow:inset 0 0 0 1px #0c1018;transition:background .15s,box-shadow .15s;}',
      '#dt-gauges .dt-g-cell.on{background:#36e6ff;box-shadow:0 0 5px rgba(54,230,255,.8),inset 0 0 0 1px #0c1018;}',
      '#dt-gauges .dt-g-cell.warn{background:#ffd76a;box-shadow:0 0 5px rgba(255,215,106,.8),inset 0 0 0 1px #0c1018;}',
      '#dt-gauges .dt-g-cell.hot{background:#ff5a85;box-shadow:0 0 5px rgba(255,90,133,.9),inset 0 0 0 1px #0c1018;}',
      '#dt-gauges .dt-g-val{min-width:30px;text-align:right;color:#8a93a6;font-size:10px;}'
    ].join('');
    document.head.appendChild(css);

    function row(id, ico, title){
      var cells = '';
      for (var i = 0; i < SEG; i++) cells += '<i class="dt-g-cell" data-i="' + i + '"></i>';
      return '<div class="dt-g-row" id="' + id + '" title="' + title + '">' +
        '<span class="dt-g-ico">' + ico + '</span>' +
        '<span class="dt-g-bars">' + cells + '</span>' +
        '<span class="dt-g-val">–</span></div>';
    }
    var box = document.createElement('div');
    box.id = 'dt-gauges';
    box.innerHTML =
      '<div class="dt-g-head"><span class="dt-g-grip" title="drag · dbl-tap reset">⠿</span><span>📊 <b>SIGNALS</b></span><span id="dt-g-tog">▾</span></div>' +
      row('dt-g-snd', '🔊', 'sound — tap to listen (mic level)') +
      row('dt-g-net', '📶', 'net — online + latency to server') +
      row('dt-g-view', '👁', 'viewers — live connections to the world');
    document.body.appendChild(box);
    // grab-n-move SIGNALS by its ⠿ grip (dbl-tap to reset); grip click must not toggle the panel
    var _gGrip = box.querySelector('.dt-g-grip'); if (_gGrip && window.__dtDrag) { _gGrip.addEventListener('click', function (e) { e.stopPropagation(); }); window.__dtDrag(box, _gGrip, 'dt_gauges_pos'); }

    function paint(rowEl, frac, tone){
      if (!rowEl) return;
      var lit = Math.round(Math.max(0, Math.min(1, frac)) * SEG);
      var cells = rowEl.querySelectorAll('.dt-g-cell');
      for (var i = 0; i < cells.length; i++){
        var c = cells[i]; c.className = 'dt-g-cell';
        if (i < lit){
          if (tone === 'hot') c.classList.add(i >= SEG - 2 ? 'hot' : (i >= SEG - 4 ? 'warn' : 'on'));
          else if (tone === 'warn') c.classList.add('warn');
          else c.classList.add('on');
        }
      }
    }
    function setVal(rowEl, txt){ if (rowEl) rowEl.querySelector('.dt-g-val').textContent = txt; }

    var sndRow = box.querySelector('#dt-g-snd'),
        netRow = box.querySelector('#dt-g-net'),
        viewRow = box.querySelector('#dt-g-view');

    // collapse toggle (persisted)
    var tog = box.querySelector('#dt-g-tog');
    function applyMin(min){ box.classList.toggle('dt-g-min', min); tog.textContent = min ? '▸' : '▾'; try { localStorage.setItem('dt_gauges_min', min ? '1' : '0'); } catch (e) {} }
    box.querySelector('.dt-g-head').addEventListener('click', function (){ applyMin(!box.classList.contains('dt-g-min')); });
    try { applyMin(localStorage.getItem('dt_gauges_min') === '1'); } catch (e) {}

    // 🔊 SOUND — opt-in mic meter (tap the icon; never auto-prompts)
    var micCtx = null, analyser = null, micData = null, micOn = false;
    function micTick(){
      if (!micOn || !analyser) return;
      analyser.getByteTimeDomainData(micData);
      var peak = 0;
      for (var i = 0; i < micData.length; i++){ var v = Math.abs(micData[i] - 128) / 128; if (v > peak) peak = v; }
      paint(sndRow, Math.min(1, peak * 2.2), 'hot');
      setVal(sndRow, Math.round(peak * 100) + '%');
      requestAnimationFrame(micTick);
    }
    sndRow.querySelector('.dt-g-ico').addEventListener('click', function (){
      if (micOn){ micOn = false; paint(sndRow, 0); setVal(sndRow, 'off'); if (micCtx && micCtx.close) micCtx.close(); micCtx = analyser = null; return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ setVal(sndRow, 'n/a'); return; }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s){
        micCtx = new (window.AudioContext || window.webkitAudioContext)();
        var src = micCtx.createMediaStreamSource(s);
        analyser = micCtx.createAnalyser(); analyser.fftSize = 256; micData = new Uint8Array(analyser.fftSize);
        src.connect(analyser); micOn = true; micTick();
      }).catch(function (){ setVal(sndRow, 'denied'); });
    });
    setVal(sndRow, 'tap');

    // 📶 NET + 👁 VIEWERS — one /api/health poll feeds both, every 4s
    function poll(){
      if (!navigator.onLine){ paint(netRow, 0, 'hot'); setVal(netRow, 'off'); }
      var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
      fetch('/api/health', { cache: 'no-store' }).then(function (r){ return r.ok ? r.json() : null; }).then(function (j){
        var t1 = (window.performance && performance.now) ? performance.now() : Date.now();
        var ms = Math.round(t1 - t0);
        // latency → bars (≤40ms full, ≥600ms one). lower is better.
        var frac = Math.max(0.12, Math.min(1, 1 - (ms - 40) / 560));
        paint(netRow, frac, ms > 350 ? 'warn' : 'on');
        setVal(netRow, ms + 'ms');
        if (j && typeof j.wsClients === 'number'){
          paint(viewRow, Math.min(1, j.wsClients / SEG), j.wsClients >= SEG ? 'warn' : 'on');
          setVal(viewRow, String(j.wsClients));
        } else { setVal(viewRow, '?'); }
      }).catch(function (){ paint(netRow, 0, 'hot'); setVal(netRow, 'down'); paint(viewRow, 0); setVal(viewRow, '–'); });
    }
    poll();
    setInterval(poll, 4000);
    window.addEventListener('online',  poll);
    window.addEventListener('offline', poll);
  });
})();

/* ─────────────────────────────────────────────────────────────────────────
 * 💬 WORLD-TREE CHANNEL (wishlist #39) — the devterm joins the SAME room-chat
 * channel as the scapes (ballroom/farmforge/dreamballforge), so terminal +
 * worlds share one networked channel. Uses the verified server verbs:
 * guest auth -> join-room world-tree-dojo -> room-chat (incl. the @merlin
 * real-AI summon). The "radio channel" uniting every surface.
 * ───────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  function ready(fn){ if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>]/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]; }); }
  ready(function () {
    var NAME = (function(){ try { var n = localStorage.getItem('ff_name'); if (n) return n; } catch(e){}
      var g = 'devterm·' + Math.floor(Math.random()*900+100); try { localStorage.setItem('ff_name', g); } catch(e){} return g; })();

    var css = document.createElement('style');
    css.textContent = [
      '#dt-chat-btn{position:fixed;right:14px;bottom:calc(86px + var(--dt-bar-h,0px));z-index:2147483645;cursor:pointer;',
        'background:linear-gradient(#222838,#171c28);color:#9fe6ff;border:2px solid #3a465c;border-radius:12px;',
        'font-size:16px;font-weight:700;padding:8px 11px;box-shadow:0 3px 0 #0c1018;}',
      '#dt-chat-btn:active{transform:translateY(3px);box-shadow:0 0 0 #0c1018;}',
      '#dt-chat-btn .dt-unseen{background:#ff5a85;color:#fff;border-radius:8px;font-size:10px;padding:0 4px;margin-left:3px;}',
      '#dt-chat-pop{position:fixed;right:14px;bottom:calc(132px + var(--dt-bar-h,0px));z-index:2147483646;display:none;',
        'flex-direction:column;width:min(86vw,320px);background:rgba(10,14,24,.92);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);',
        'border:1px solid rgba(111,216,255,.35);border-radius:13px;overflow:hidden;font-family:system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.6);}',
      '#dt-chat-pop.dt-show{display:flex;}',
      '#dt-chat-pop .h{display:flex;justify-content:space-between;align-items:center;padding:7px 11px;background:rgba(111,216,255,.08);font-size:11px;letter-spacing:1px;color:#9fe6ff;}',
      '#dt-chat-pop .h b{color:#cfe9ff;} #dt-chat-pop .x{cursor:pointer;color:#6a7689;font-size:14px;}',
      '#dt-chat-log{max-height:42vh;overflow-y:auto;padding:8px 11px;display:flex;flex-direction:column;gap:5px;font-size:13px;line-height:1.35;color:#dfeeff;}',
      '#dt-chat-log .m .n{font-weight:700;color:#6fd8ff;} #dt-chat-log .m.me .n{color:#9effa0;}',
      '#dt-chat-log .m.merlin{background:rgba(160,107,255,.12);border-left:2px solid #a06bff;padding:3px 6px;border-radius:5px;} #dt-chat-log .m.merlin .n{color:#c6a6ff;}',
      '#dt-chat-log .sys{color:#6a7689;font-style:italic;font-size:11px;}',
      '#dt-chat-in{display:flex;gap:6px;padding:8px;border-top:1px solid rgba(111,216,255,.18);}',
      '#dt-chat-in input{flex:1;background:#0e1018;color:#eaf3ff;border:1px solid #2a3142;border-radius:9px;padding:8px 10px;font:13px system-ui;}',
      '#dt-chat-in button{background:linear-gradient(#6fd8ff,#2b9fd0);color:#042634;border:none;border-radius:9px;padding:0 12px;font-weight:800;cursor:pointer;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'dt-chat-btn'; btn.innerHTML = '💬';
    var pop = document.createElement('div'); pop.id = 'dt-chat-pop';
    pop.innerHTML = '<div class="h"><span>💬 <b>CHANNEL</b> · world-tree</span><span class="x">▾</span></div>' +
      '<div id="dt-chat-log"></div>' +
      '<div id="dt-chat-in"><input maxlength="800" placeholder="say something… (@merlin to ask)" /><button>➤</button></div>';
    document.body.appendChild(btn); document.body.appendChild(pop);
    var log = pop.querySelector('#dt-chat-log'), input = pop.querySelector('#dt-chat-in input');
    var unseen = 0, myId = null;

    function badge(){ btn.innerHTML = '💬' + (unseen ? '<span class="dt-unseen">' + unseen + '</span>' : ''); }
    function line(html, cls){ var d = document.createElement('div'); d.className = 'm' + (cls?' '+cls:''); d.innerHTML = html;
      log.appendChild(d); log.scrollTop = log.scrollHeight; while (log.children.length > 80) log.removeChild(log.firstChild); }
    function sys(t){ line('<span class="sys">' + esc(t) + '</span>'); }
    function recv(m){ var merlin = /merlin/i.test(m.name||''); var cls = m.self?'me':(merlin?'merlin':'');
      line('<span class="n">' + esc(m.name||'dreamer') + ':</span> ' + esc(m.text||''), cls);
      if (!pop.classList.contains('dt-show')){ unseen++; badge(); } }

    // ── WS to the same room as the scapes ──
    var ws = null, ready2 = false;
    function connect(){
      if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
      try { ws = new WebSocket((location.protocol==='https:'?'wss://':'ws://') + location.host); } catch(e){ sys('channel offline'); return; }
      ws.onopen = function(){ var t; try { t = localStorage.getItem('vps_token'); } catch(e){}
        ws.send(JSON.stringify(t ? {type:'auth',token:t} : {type:'auth',guest:true,password:'worldtree'})); };
      ws.onmessage = function(ev){ var d; try { d = JSON.parse(ev.data); } catch(e){ return; }
        if (d.type==='init'||d.type==='auth-ok'){ myId = d.userId||d.yourId; ready2 = true;
          ws.send(JSON.stringify({type:'join-room',slug:'world-tree-dojo',playerName:NAME,avatarConfig:{}})); sys('joined the world-tree channel as ' + NAME); }
        else if (d.type==='room-chat'){ recv({ id:d.playerId, name:d.playerName, text:d.text, self:d.playerId===myId }); }
      };
      ws.onclose = function(){ ready2 = false; sys('channel dropped — will retry on next open'); };
    }
    function fire(){ var t = (input.value||'').trim(); if (!t) return; input.value = '';
      if (ws && ready2 && ws.readyState===1) ws.send(JSON.stringify({type:'room-chat', text:t}));
      else { sys('reconnecting…'); connect(); } }
    pop.querySelector('#dt-chat-in button').addEventListener('click', fire);
    input.addEventListener('keydown', function(e){ if (e.key==='Enter'){ e.preventDefault(); fire(); } });
    pop.querySelector('.x').addEventListener('click', function(){ pop.classList.remove('dt-show'); });
    btn.addEventListener('click', function(){
      var show = !pop.classList.contains('dt-show');
      pop.classList.toggle('dt-show', show);
      if (show){ unseen = 0; badge(); connect(); setTimeout(function(){ input.focus(); }, 50); }
    });
    badge();
  });
})();

/* ─────────────────────────────────────────────────────────────────────────
 * 💓 HEARTBEAT (plan 15 SL3) — the devterm auto-pulls the live wishes + Percy
 * analysis + the BOOP next-quest and surfaces ONE suggested upgrade. Suggests
 * only — a button logs it as a wish; it never edits code. Pulses the 💓 button
 * when something new arrives so the loop stays alive without being watched.
 * ───────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  function ready(fn){ if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>]/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]; }); }
  function tag(t){ return String(t||'').replace(/^\[[^\]]*\]\s*/,'').slice(0,70); }
  ready(function () {
    var css = document.createElement('style');
    css.textContent = [
      '#dt-hb.pulse{animation:dthb 1.3s ease-in-out infinite;}',
      '@keyframes dthb{0%,100%{box-shadow:0 3px 0 #0c1018;}50%{box-shadow:0 3px 0 #0c1018,0 0 14px rgba(255,90,133,.9);}}',
      '#dt-hb-pop{position:fixed;z-index:2147483647;display:none;flex-direction:column;gap:9px;width:min(90vw,380px);max-height:78vh;overflow:auto;right:14px;top:64px;',
        'background:#100a14;border:1px solid rgba(255,90,133,.5);border-radius:14px;padding:13px;font-family:system-ui,sans-serif;color:#f3e3ea;box-shadow:0 12px 40px rgba(0,0,0,.65);}',
      '#dt-hb-pop.show{display:flex;}',
      '#dt-hb-pop h4{margin:0;font-size:12px;color:#ff7ad0;display:flex;justify-content:space-between;align-items:center;}',
      '#dt-hb-pop .sec{font-size:10px;letter-spacing:1px;color:#9c8090;margin-top:4px;}',
      '#dt-hb-pop .sug{background:rgba(255,90,133,.12);border:1px solid rgba(255,90,133,.4);border-radius:9px;padding:9px;font-size:13px;}',
      '#dt-hb-pop .li{font-size:12.5px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.05);}',
      '#dt-hb-pop .flag{color:#ffb86a;} #dt-hb-pop .quest{color:#9effa0;}',
      '#dt-hb-pop .row{display:flex;gap:6px;margin-top:4px;}',
      '#dt-hb-pop button{flex:1;border-radius:8px;padding:8px;font-size:12px;cursor:pointer;border:1px solid #3a2a32;background:#1b1118;color:#f3e3ea;}',
      '#dt-hb-pop #dt-hb-boop{background:#e23b6d!important;color:#fff!important;border:none;font-weight:700;}'
    ].join('');
    document.head.appendChild(css);

    // inject 💓 into the pod (falls back to a fixed button if the pod isn't there)
    var btn = document.createElement('button'); btn.id = 'dt-hb'; btn.textContent = '💓'; btn.title = 'heartbeat — live wishes + analysis + suggested upgrade';
    function place(tries){
      var pod = document.getElementById('dt-pod');
      if (pod){ var tog = document.getElementById('dt-pod-tog'); pod.insertBefore(btn, tog || null); }
      else if ((tries||0) < 30){ setTimeout(function(){ place((tries||0)+1); }, 250); }
      else { btn.style.cssText = 'position:fixed;right:14px;top:14px;z-index:2147483646;cursor:pointer;background:#1b1118;color:#f3e3ea;border:2px solid #e23b6d;border-radius:11px;font-size:15px;padding:7px 10px;'; document.body.appendChild(btn); }
    }
    place(0);

    var pop = document.createElement('div'); pop.id = 'dt-hb-pop'; document.body.appendChild(pop);
    var lastTopWish = null, lastFlags = 0;

    function jget(u){ return fetch(u, { cache:'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).catch(function(){ return null; }); }
    function refresh(open){
      return Promise.all([ jget('/api/public/boop'), jget('/api/wishlist'), jget('/api/percy/diagnose') ]).then(function(r){
        var board = r[0] || {}, wl = (r[1] && r[1].wishes) || [], diag = r[2] || {};
        var pending = wl.filter(function(w){ return w.status !== 'dispatched' && w.status !== 'done'; });
        var top = pending.slice(0, 3), flags = diag.flags || [];
        var next = board.next || (top[0] && { title: top[0].text, realm: top[0].realm });
        // suggested upgrade: a Percy flag stabilizes the base; else build the next quest
        var sug = flags.length ? ('🛠 stabilize: ' + esc(flags[0])) : (next ? ('🌱 build next: ' + esc(tag(next.title)) + (next.realm ? ' ('+next.realm+')' : '')) : 'all quiet — plant a wish');
        // notify pulse if something changed
        var topKey = (top[0] && top[0].text) || '';
        if ((topKey && topKey !== lastTopWish) || flags.length !== lastFlags){ btn.classList.add('pulse'); }
        lastTopWish = topKey; lastFlags = flags.length;

        if (open || pop.classList.contains('show')){
          var html = '<h4>💓 Heartbeat <span style="font-weight:400;color:#9c8090">boop #'+(board.cycle||'?')+' · '+pending.length+' open</span></h4>';
          html += '<div class="sug">'+sug+'</div>';
          html += '<div class="sec">TOP WISHES (by heat)</div>';
          html += top.length ? top.map(function(w){ return '<div class="li">🔥'+(w.heat||0)+' · '+esc(tag(w.text))+'</div>'; }).join('') : '<div class="li" style="color:#6a6070">none pending</div>';
          var byStack = {}; pending.forEach(function(w){ if (w.stack) byStack[w.stack] = (byStack[w.stack]||0)+1; });
          var stacks = Object.keys(byStack).sort(function(a,b){ return byStack[b]-byStack[a]; }).slice(0,5);
          if (stacks.length){ html += '<div class="sec">OPEN WISHES BY STACK</div><div class="li">' + stacks.map(function(s){ return esc(s)+' ·'+byStack[s]; }).join('  ') + '</div>'; }
          html += '<div class="sec">PERCY FLAGS</div>';
          html += flags.length ? flags.slice(0,4).map(function(f){ return '<div class="li flag">⚠ '+esc(f)+'</div>'; }).join('') : '<div class="li" style="color:#6a6070">no flags — base steady</div>';
          if (board.next) html += '<div class="sec">NEXT QUEST</div><div class="li quest">👉 '+esc(tag(board.next.title))+'</div>';
          html += '<div class="row"><button id="dt-hb-boop">🌀 re-sort (BOOP)</button><button id="dt-hb-copy">📋 copy</button><button id="dt-hb-x">close</button></div>';
          pop.innerHTML = html;
          pop.querySelector('#dt-hb-x').onclick = function(){ pop.classList.remove('show'); };
          pop.querySelector('#dt-hb-copy').onclick = function(){ try { navigator.clipboard.writeText('💓 '+sug+'\nopen wishes: '+pending.length+' · flags: '+flags.length); } catch(e){} };
          pop.querySelector('#dt-hb-boop').onclick = function(){ fetch('/api/public/boop/run',{method:'POST'}).then(function(){ setTimeout(function(){ refresh(true); }, 400); }).catch(function(){}); };
        }
      });
    }
    btn.addEventListener('click', function(){ var s = !pop.classList.contains('show'); pop.classList.toggle('show', s); btn.classList.remove('pulse'); if (s) refresh(true); });
    setTimeout(function(){ refresh(false); }, 4000);    // first beat shortly after load
    setInterval(function(){ refresh(false); }, 180000); // every 3 min (gentle)
  });
})();

/* ─────────────────────────────────────────────────────────────────────────
 * ✦ { DEV TEAM DISCUSION FOR PROMTS } — the collaborative prompt-crafting scroll.
 * A larger, adjustable (drag + resize) chat where the team crafts a prompt
 * TOGETHER, then sends it as a /BTW straight into the live terminal (the Claude
 * session), or files it as a wish. Realtime group conversation on TWO wires at
 * once: the world-tree-dojo room-chat WS (humans + @merlin, same channel as the
 * scapes) AND the /agent triangle bus (@percy @drxr @alethia — the DeepSeek
 * council), merged into one log. Shows every speaker's id. Glassy·opalescent·
 * slow blue pulse·magical glyph font. Launched by the ✦ key in the paste bar.
 * Reuses window.term (paste/enter), /api/triangle (agents), /api/wishlist (wish),
 * and the shared __dtDrag helper — no new server code.
 * ───────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  if (window.__dtBTW) return;
  function ready(fn){ if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>]/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]; }); }
  var AGENTS = ['percy','drxr','alethia','merlin'];

  ready(function () {
    var NAME = (function(){ try { var u = JSON.parse(localStorage.getItem('vps_user')||'{}'); if (u.name||u.email) return (u.name||u.email).split('@')[0]; var n = localStorage.getItem('ff_name'); if (n) return n; } catch(e){}
      var g = 'dreamer·' + Math.floor(Math.random()*900+100); try { localStorage.setItem('ff_name', g); } catch(e){} return g; })();
    // a stable soft colour per handle so each speaker's id reads at a glance
    var MYHUE = (function(){ var h=0,i; for(i=0;i<NAME.length;i++) h=(h*31+NAME.charCodeAt(i))%360; return h; })();

    var css = document.createElement('style');
    css.textContent = [
      // the ✦ launcher in the paste bar — a small magical cyan glow that breathes
      '#dt-mobile-bar .dt-btw-launch{color:#8fe9ff!important;border-color:rgba(143,233,255,.6)!important;',
        'text-shadow:0 0 8px rgba(111,216,255,.9);animation:dtbtwBreath 5.5s ease-in-out infinite;}',
      '@keyframes dtbtwBreath{0%,100%{box-shadow:0 0 0 rgba(111,216,255,0);}50%{box-shadow:0 0 12px rgba(111,216,255,.55);}}',

      // ── the panel: glassy, opalescent, slow blue pulse ──
      '#dt-btw{position:fixed;left:50%;top:12%;transform:translateX(-50%);z-index:2147483647;display:none;',
        'flex-direction:column;width:min(94vw,560px);height:min(70vh,620px);min-width:300px;min-height:260px;',
        'resize:both;overflow:hidden;border-radius:18px;',
        'background:linear-gradient(158deg,rgba(12,18,34,.80),rgba(7,11,22,.90));',
        '-webkit-backdrop-filter:blur(16px) saturate(1.4);backdrop-filter:blur(16px) saturate(1.4);',
        'border:1px solid rgba(111,216,255,.34);color:#e9f4ff;font-family:system-ui,sans-serif;',
        'box-shadow:0 18px 60px rgba(0,0,0,.6),0 0 22px rgba(79,176,255,.18);',
        'animation:dtbtwPulse 6.5s ease-in-out infinite;transition:box-shadow .4s,transform .2s;}',
      '#dt-btw.dt-show{display:flex;}',
      // opalescent sheen — a slow drifting cyan·violet·azure film over the glass
      '#dt-btw::before{content:"";position:absolute;inset:0;border-radius:18px;pointer-events:none;z-index:0;opacity:.5;',
        'background:linear-gradient(115deg,rgba(111,216,255,.10),rgba(160,107,255,.10) 30%,rgba(54,230,255,.06) 55%,rgba(120,160,255,.12) 80%,rgba(111,216,255,.10));',
        'background-size:280% 280%;animation:dtbtwOpal 15s ease-in-out infinite;mix-blend-mode:screen;}',
      '@keyframes dtbtwOpal{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}',
      '@keyframes dtbtwPulse{0%,100%{box-shadow:0 18px 60px rgba(0,0,0,.6),0 0 16px rgba(79,176,255,.14);}',
        '50%{box-shadow:0 18px 60px rgba(0,0,0,.6),0 0 30px rgba(79,176,255,.42);}}',
      '#dt-btw:hover{box-shadow:0 20px 66px rgba(0,0,0,.62),0 0 40px rgba(79,176,255,.55);transform:translateX(-50%) translateY(-1px);}',
      '#dt-btw.dt-moved:hover{transform:translateY(-1px);}',   // once dragged, drop the centering transform
      '#dt-btw > *{position:relative;z-index:1;}',

      // header + magical title
      '#dt-btw .bw-h{display:flex;align-items:center;gap:8px;padding:11px 14px 8px;cursor:grab;touch-action:none;',
        'border-bottom:1px solid rgba(111,216,255,.16);}',
      '#dt-btw .bw-title{flex:1;font-family:"Luminari","Papyrus","Bradley Hand",fantasy;font-size:15px;letter-spacing:1.5px;',
        'color:#bfeaff;text-shadow:0 0 10px rgba(111,216,255,.65),0 0 2px rgba(160,107,255,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '#dt-btw .bw-me{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:#bcd4e8;background:rgba(111,216,255,.08);',
        'border:1px solid rgba(111,216,255,.25);border-radius:20px;padding:3px 9px;}',
      '#dt-btw .bw-me .dot{width:8px;height:8px;border-radius:50%;box-shadow:0 0 6px currentColor;}',
      '#dt-btw .bw-x{cursor:pointer;color:#7fa6c4;font-size:16px;padding:0 3px;}',
      '#dt-btw .bw-x:hover{color:#bfeaff;text-shadow:0 0 8px rgba(111,216,255,.8);}',

      // presence + agent dots row
      '#dt-btw .bw-dots{display:flex;flex-wrap:wrap;gap:5px 9px;padding:6px 14px;font-size:11px;color:#9fc4e0;border-bottom:1px solid rgba(111,216,255,.10);}',
      '#dt-btw .bw-dots .a{display:inline-flex;align-items:center;gap:4px;}',
      '#dt-btw .bw-dots .a .dot{width:7px;height:7px;border-radius:50%;box-shadow:0 0 6px currentColor;}',

      // log
      '#dt-btw .bw-log{flex:1;overflow-y:auto;padding:10px 14px;display:flex;flex-direction:column;gap:6px;',
        'font-size:13px;line-height:1.4;}',
      '#dt-btw .bw-m{padding:4px 8px;border-radius:9px;background:rgba(255,255,255,.03);}',
      '#dt-btw .bw-m .n{font-weight:700;}',
      '#dt-btw .bw-m.me{background:rgba(111,216,255,.10);}',
      '#dt-btw .bw-m.agent{background:rgba(160,107,255,.12);border-left:2px solid #a06bff;}',
      '#dt-btw .bw-m.agent .n{color:#c6a6ff;}',
      '#dt-btw .bw-sys{color:#6f86a0;font-style:italic;font-size:11px;}',
      '#dt-btw .bw-empty{color:#6f86a0;font-size:12px;text-align:center;margin-top:12px;line-height:1.6;}',

      // compose + actions
      '#dt-btw .bw-compose{border-top:1px solid rgba(111,216,255,.16);padding:9px 11px;display:flex;flex-direction:column;gap:8px;}',
      '#dt-btw textarea{resize:vertical;min-height:52px;max-height:34vh;background:rgba(6,10,20,.7);color:#eaf4ff;caret-color:#6fd8ff;',
        'border:1px solid rgba(111,216,255,.3);border-radius:10px;padding:9px 11px;font:13px/1.4 ui-monospace,Menlo,monospace;',
        'box-sizing:border-box;transition:border-color .2s,box-shadow .2s;}',
      '#dt-btw textarea:focus{outline:none;border-color:rgba(111,216,255,.7);box-shadow:0 0 12px rgba(111,216,255,.35);}',
      '#dt-btw textarea::placeholder{color:rgba(159,196,224,.5);}',
      '#dt-btw .bw-hint{font-size:10px;color:#6f86a0;margin:-2px 2px;}',
      '#dt-btw .bw-act{display:flex;gap:7px;flex-wrap:wrap;}',
      '#dt-btw .bw-act button{flex:1;min-width:92px;cursor:pointer;border-radius:10px;padding:9px 8px;font-size:12.5px;font-weight:600;',
        'border:1px solid rgba(111,216,255,.3);background:rgba(23,32,52,.7);color:#cfe9ff;',
        'transition:transform .08s,box-shadow .2s,background .2s;}',
      '#dt-btw .bw-act button:hover{box-shadow:0 0 14px rgba(111,216,255,.4);transform:translateY(-1px);}',
      '#dt-btw .bw-act button:active{transform:translateY(1px);}',
      '#dt-btw .bw-discuss{background:linear-gradient(#3b74d0,#245bb0)!important;color:#eaf4ff!important;border-color:#5f9fff!important;}',
      '#dt-btw .bw-enter{background:linear-gradient(#48ef7e,#1f9d4d)!important;color:#053316!important;border-color:#b6ffd2!important;font-weight:800!important;}',
      '#dt-btw .bw-wish{background:radial-gradient(circle at 35% 30%,#ffe9a6,#F5BE4F 60%,#e09f1f)!important;color:#1a1206!important;border-color:#ffd76a!important;}'
    ].join('');
    document.head.appendChild(css);

    var panel = document.createElement('div');
    panel.id = 'dt-btw';
    panel.innerHTML = [
      '<div class="bw-h" id="bw-grip">',
        '<span class="bw-title">✦ { DEV TEAM DISCUSION FOR PROMTS }</span>',
        '<span class="bw-me" title="your id on the channel"><span class="dot" style="color:hsl(' + MYHUE + ',70%,62%);background:hsl(' + MYHUE + ',70%,62%)"></span>' + esc(NAME) + '</span>',
        '<span class="bw-x" title="close">✕</span>',
      '</div>',
      '<div class="bw-dots" id="bw-dots">summoning the council…</div>',
      '<div class="bw-log" id="bw-log"></div>',
      '<div class="bw-compose">',
        '<textarea id="bw-text" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" ',
          'placeholder="craft a prompt together… @percy @drxr @alethia @merlin to summon the council"></textarea>',
        '<div class="bw-hint">🗣 posts to the team + tagged agents · ⏎ sends the draft into THIS terminal (a /BTW) · ★ files it as a wish</div>',
        '<div class="bw-act">',
          '<button class="bw-discuss" id="bw-discuss" title="post to the team channel + any @tagged agents">🗣 Discuss</button>',
          '<button class="bw-enter"   id="bw-enter"   title="send the draft into the live terminal + Enter">⏎ Enter Terminal</button>',
          '<button class="bw-wish"    id="bw-wish"    title="file the draft as a wish on the scroll">★ Wish</button>',
        '</div>',
      '</div>'
    ].join('');
    document.body.appendChild(panel);

    var logEl = panel.querySelector('#bw-log'), ta = panel.querySelector('#bw-text'), dotsEl = panel.querySelector('#bw-dots');
    var msgs = [];   // {name, text, cls}  cls: '', 'me', 'agent'
    function render(){
      logEl.innerHTML = msgs.length ? msgs.map(function(m){
        if (m.cls === 'sys') return '<div class="bw-sys">' + esc(m.text) + '</div>';
        return '<div class="bw-m ' + (m.cls||'') + '"><span class="n" style="color:' + (m.hue!=null?('hsl('+m.hue+',70%,66%)'):'#6fd8ff') + '">' + esc(m.name||'dreamer') + '</span> ' + esc(m.text||'') + '</div>';
      }).join('') : '<div class="bw-empty">the scroll is quiet.<br>craft a prompt with the team,<br>then ⏎ send it into the terminal.</div>';
      logEl.scrollTop = logEl.scrollHeight;
    }
    function push(m){ msgs.push(m); while (msgs.length > 80) msgs.shift(); render(); }
    function sys(t){ push({ cls:'sys', text:t }); }
    function hueFor(name){ var h=0,i; name=String(name||''); for(i=0;i<name.length;i++) h=(h*31+name.charCodeAt(i))%360; return h; }
    render();

    // ── realtime group chat: WS to world-tree-dojo (humans + @merlin), same channel as the scapes ──
    var ws = null, ready2 = false, myId = null, wsRetry = 0;
    function connect(){
      if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
      try { ws = new WebSocket((location.protocol==='https:'?'wss://':'ws://') + location.host); } catch(e){ sys('channel offline'); return; }
      ws.onopen = function(){ var t; try { t = localStorage.getItem('vps_token'); } catch(e){}
        ws.send(JSON.stringify(t ? {type:'auth',token:t} : {type:'auth',guest:true,password:'worldtree'})); };
      ws.onmessage = function(ev){ var d; try { d = JSON.parse(ev.data); } catch(e){ return; }
        if (d.type==='init'||d.type==='auth-ok'){ myId = d.userId||d.yourId; ready2 = true; wsRetry = 0;
          ws.send(JSON.stringify({type:'join-room',slug:'world-tree-dojo',playerName:NAME,avatarConfig:{}})); sys('joined the team channel as ' + NAME); }
        else if (d.type==='room-chat'){ var mine = d.playerId===myId; var merlin = /merlin/i.test(d.playerName||'');
          push({ name:d.playerName, text:d.text, cls: mine?'me':(merlin?'agent':''), hue: hueFor(d.playerName) }); } };
      ws.onclose = function(){ ready2 = false; if (wsRetry < 6){ wsRetry++; setTimeout(connect, 4000); } };
    }
    function wsSay(text){ if (ready2 && ws && ws.readyState===1){ ws.send(JSON.stringify({type:'room-chat', text:text})); return true; } connect(); return false; }

    // ── the /agent system: the triangle bus (percy/drxr/alethia/merlin) ──
    var since = 0, seen = {}, pollT = null;
    function pollDots(){ fetch('/api/triangle/status',{cache:'no-store'}).then(function(r){return r.json();}).then(function(st){
      var list = ((st&&st.ais)||[]); var known = AGENTS.map(function(a){ var hit = list.find(function(x){return x.ai===a;}); return { ai:a, alive: hit && hit.alive }; });
      dotsEl.innerHTML = known.map(function(a){ var c = a.alive?'#37e06a':'#5a6472'; return '<span class="a"><span class="dot" style="color:'+c+';background:'+c+'"></span>@'+a.ai+'</span>'; }).join('')
        + '<span class="a" style="color:#6f86a0">· the council</span>';
    }).catch(function(){}); }
    function pollAgents(){ fetch('/api/triangle/poll?ai=all&since='+since,{cache:'no-store'}).then(function(r){return r.json();}).then(function(j){
      var arr = (j&&j.msgs)||[]; arr.forEach(function(m){ if(!m||seen[m.id]) return; seen[m.id]=1; if(m.id>since) since=m.id;
        var isAgent = AGENTS.indexOf(String(m.from).toLowerCase())>=0;
        // show agent replies + cross-machine chatter; skip echoing our own just-sent line (WS already shows team)
        if (isAgent || (m.from!==NAME)) push({ name:m.from + (m.to&&m.to!=='all'?('→'+m.to):''), text:m.text, cls: isAgent?'agent':'', hue: hueFor(m.from) });
      });
    }).catch(function(){}); }
    function agentSay(text){
      var m = text.match(/@(percy|drxr|alethia|merlin)/i);
      var to = m ? m[1].toLowerCase() : 'all', type = (m && to!=='merlin') ? 'message' : 'topic';
      fetch('/api/triangle/say',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ from:NAME, to:to, type:type, text:text })}).then(function(){ pollAgents(); }).catch(function(){});
    }

    // ── actions ──
    function insertToTerm(text, enter){ try { if (window.term && window.term.paste){ if(text) window.term.paste(text); if(enter && window.term.input) window.term.input('\r', true); window.term.focus && window.term.focus(); return true; } } catch(e){} return false; }

    panel.querySelector('#bw-discuss').addEventListener('click', function(){
      var t = ta.value.trim(); if (!t) { ta.focus(); return; }
      push({ name:NAME, text:t, cls:'me', hue:MYHUE });     // optimistic echo
      wsSay(t);                                             // team channel (humans + @merlin)
      if (/@(percy|drxr|alethia|merlin)/i.test(t)) agentSay(t);  // summon the /agent council
      ta.value=''; ta.style.height='';
    });
    panel.querySelector('#bw-enter').addEventListener('click', function(){
      var t = ta.value.trim(); if (!t) { ta.focus(); return; }
      if (insertToTerm(t, true)) { sys('⏎ sent into the terminal (a /BTW): ' + (t.length>60?t.slice(0,60)+'…':t)); ta.value=''; ta.style.height=''; }
      else sys('terminal not ready — open a session first');
    });
    panel.querySelector('#bw-wish').addEventListener('click', function(){
      var t = ta.value.trim(); if (!t) { ta.focus(); return; }
      var wish = { agent:'devterm-btw', text:'[btw] '+t, priority:2, source:'dev-team-discussion',
        context:{ origin:'dev-team-discussion', by:NAME, why:'crafted with the team', where:'/devterm', route:'council' } };
      fetch('/api/wishlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(wish)})
        .then(function(r){return r.json();}).then(function(){ sys('★ filed as a wish on the scroll'); }).catch(function(){ sys('wish save failed (offline?)'); });
    });
    ta.addEventListener('keydown', function(e){ if (e.key==='Enter' && (e.metaKey||e.ctrlKey)){ e.preventDefault(); panel.querySelector('#bw-discuss').click(); } });

    panel.querySelector('.bw-x').addEventListener('click', function(){ hide(); });
    var grip = panel.querySelector('#bw-grip');
    if (window.__dtDrag) { try { window.__dtDrag(panel, grip, 'dt_btw_pos'); } catch(e){} }
    // when dragged, __dtDrag sets left/top and clears right — mark it so :hover doesn't re-center
    grip.addEventListener('pointerup', function(){ if (panel.style.left) panel.classList.add('dt-moved'); });

    var open = false;
    function show(){ open = true; panel.classList.add('dt-show'); connect(); pollDots(); pollAgents();
      clearTimeout(pollT); (function loop(){ if(!open) return; pollAgents(); pollDots(); pollT = setTimeout(loop, 4500); })();
      setTimeout(function(){ ta.focus(); }, 60); }
    function hide(){ open = false; panel.classList.remove('dt-show'); clearTimeout(pollT); }
    window.__dtBTW = { toggle: function(){ open ? hide() : show(); }, show: show, hide: hide };
  });
})();
