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
  function refit()     { try { window.term.fit && window.term.fit(); } catch (e) {} }

  waitForTerm(function () {
    var bar = document.createElement('div');
    bar.id = 'dt-mobile-bar';
    bar.innerHTML = [
      '<div id="dt-row-keys">',
        '<button data-k="esc"   class="dt-k">Esc</button>',
        '<button data-k="tab"   class="dt-k">Tab</button>',
        '<button data-k="cc"    class="dt-k">^C</button>',
        '<button data-k="up"    class="dt-k">▲</button>',
        '<button data-k="down"  class="dt-k">▼</button>',
        '<button data-k="left"  class="dt-k">◀</button>',
        '<button data-k="right" class="dt-k">▶</button>',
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
        'background:#16161c;border-top:1px solid #2c2c38;font-family:system-ui,sans-serif;' +
        'padding:5px 6px calc(5px + env(safe-area-inset-bottom)) 6px;box-sizing:border-box;' +
        'box-shadow:0 -2px 12px rgba(0,0,0,.5);}' +
      '#dt-mobile-bar button{background:#262633;color:#d8d8e4;border:1px solid #3a3a4a;' +
        'border-radius:7px;font-size:15px;line-height:1;padding:9px 10px;min-width:38px;' +
        'cursor:pointer;-webkit-tap-highlight-color:transparent;}' +
      '#dt-mobile-bar button:active{background:#3a3a52;}' +
      '#dt-row-keys{display:flex;gap:5px;margin-bottom:5px;flex-wrap:wrap;}' +
      '#dt-collapse{margin-left:auto;}' +
      '#dt-row-paste{display:flex;gap:5px;align-items:flex-end;}' +
      '#dt-text{flex:1;min-width:0;resize:none;max-height:120px;background:#0e0e14;' +
        'color:#eaeaf2;border:1px solid #3a3a4a;border-radius:7px;padding:9px;' +
        'font:14px/1.3 ui-monospace,Menlo,monospace;box-sizing:border-box;}' +
      '#dt-mobile-bar.dt-min #dt-row-keys{margin-bottom:0;}' +
      '#dt-mobile-bar.dt-min #dt-row-paste,' +
      '#dt-mobile-bar.dt-min .dt-k:not(#dt-collapse){display:none;}' +
      '#dt-mobile-bar.dt-min #dt-collapse{margin-left:0;}';
    document.head.appendChild(css);

    var KEYS = { esc:'\x1b', tab:'\t', cc:'\x03',
                 up:'\x1b[A', down:'\x1b[B', right:'\x1b[C', left:'\x1b[D' };
    var ta = bar.querySelector('#dt-text');

    // auto-grow the textarea
    function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; }
    ta.addEventListener('input', grow);

    bar.querySelector('#dt-row-keys').addEventListener('click', function (e) {
      var b = e.target.closest('.dt-k'); if (!b) return;
      if (b.id === 'dt-collapse') {
        var min = bar.classList.toggle('dt-min');
        b.textContent = min ? '▴' : '▾';
        setTimeout(refit, 60);
        return;
      }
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
    setTimeout(refit, 200);
    window.addEventListener('resize', function () { setTimeout(refit, 60); });
  });
})();
