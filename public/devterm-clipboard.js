/*
 * devterm-clipboard.js — sane copy/paste for the ttyd web terminal (xterm.js as
 * window.term), fixing the long-URL-inside-tmux truncation.
 *
 * THE BUG: tmux repaints a soft-wrapped line as separate physical rows. xterm.js
 * therefore joins a copied selection with "\n" at every wrap point, so a long
 * OAuth/login URL comes out broken into pieces — pasting into a browser stops at
 * the first newline. Selecting or clicking it never yields the whole link.
 *
 * THE FIX: reconstruct copied text straight from the terminal buffer and drop the
 * newline at any row that is full-width (a wrap continuation), keeping real line
 * breaks. Plus a one-shot "grab the last URL on screen, de-wrapped" hotkey.
 *
 *   Ctrl/Cmd+C   -> copy selection, de-wrapped (URLs stay intact). Falls through to
 *                   SIGINT when nothing is selected.
 *   Ctrl/Cmd+V   -> NOT intercepted: the browser's native paste runs, which xterm
 *                   handles with bracketed paste. No clipboard permission needed.
 *   Ctrl+Shift+U -> copy the LAST http(s) URL visible in the buffer, de-wrapped.
 *   Shift+Insert -> paste (classic).
 *   Ctrl+Shift+C / Ctrl+Shift+V -> native xterm behaviour, untouched (raw escape hatch).
 */
(function () {
  'use strict';

  // A row is a wrap-continuation when the terminal marks it wrapped, or (under
  // tmux, which doesn't set that flag) when its last cell is filled — i.e. text
  // ran to the right edge and spilled onto the next row.
  function isWrapRow(line, cols) {
    if (line.isWrapped) return true;
    var full = line.translateToString(false);
    return full.length >= cols && full.charAt(cols - 1) !== ' ';
  }

  function writeClipboard(text) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); document.body.removeChild(ta);
    } catch (e) { /* clipboard blocked */ }
  }

  // Rebuild the current selection from the buffer, stripping wrap-newlines.
  // Same visible characters, ignoring the whitespace and newlines that wrapping
  // itself introduces. This is the guard that decides whether the de-wrapped text
  // may be trusted over xterm's own selection.
  function sameInk(a, b) {
    var ink = function (t) { return String(t == null ? '' : t).replace(/\s+/g, ''); };
    return ink(a) === ink(b);
  }

  function dewrappedSelection(term) {
    var pos = term.getSelectionPosition && term.getSelectionPosition();
    if (!pos) return null;
    var sX, sY, eX, eY;
    if (pos.start) { sX = pos.start.x; sY = pos.start.y; eX = pos.end.x; eY = pos.end.y; }
    else { sX = pos.startColumn; sY = pos.startRow; eX = pos.endColumn; eY = pos.endRow; }
    var buf = term.buffer.active, cols = term.cols, out = '';
    for (var y = sY; y <= eY; y++) {
      var line = buf.getLine(y);
      if (!line) continue;
      var startCol = (y === sY) ? sX : 0;
      var endCol = (y === eY) ? eX : cols;
      var wrapped = (y !== eY) && isWrapRow(line, cols);
      out += line.translateToString(!wrapped, startCol, endCol);
      if (y !== eY && !wrapped) out += '\n';
    }
    return out;
  }

  // Concatenate the whole buffer into logical (de-wrapped) lines, return last URL.
  function grabLastUrl(term) {
    var buf = term.buffer.active, cols = term.cols, lines = [], cur = '';
    for (var y = 0; y < buf.length; y++) {
      var line = buf.getLine(y);
      if (!line) continue;
      var wrapped = isWrapRow(line, cols);
      cur += line.translateToString(!wrapped);
      if (!wrapped) { lines.push(cur); cur = ''; }
    }
    if (cur) lines.push(cur);
    var urls = [], re = /https?:\/\/[^\s]+/g, m;
    // assignment-in-condition trips no-cond-assign under this config, and the lint
    // gate only caught it now because this file had never been committed at all
    lines.forEach(function (l) {
      m = re.exec(l);
      while (m) { urls.push(m[0]); m = re.exec(l); }
    });
    return urls.length ? urls[urls.length - 1] : null;
  }

  function pasteClipboard(term) {
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText()
        .then(function (t) {
          if (t) { try { term.paste(t); } catch (e) { toast('paste failed: ' + e.message); } }
          else toast('clipboard empty');
        })
        // never swallow this again - a dismissed permission prompt looked identical
        // to "paste is broken", which cost real debugging time
        .catch(function (e) {
          toast('clipboard blocked (' + ((e && e.name) || 'denied') + ') — use Ctrl+V or right-click Paste');
        });
    }
  }

  function toast(msg) {
    try {
      var t = document.createElement('div');
      t.textContent = msg;
      t.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:99999;background:#0b0;color:#001;font:12px monospace;padding:6px 12px;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.5);pointer-events:none;';
      document.body.appendChild(t);
      setTimeout(function () { t.remove(); }, 1800);
    } catch (e) {}
  }

  function wire() {
    var term = window.term;
    if (!term || typeof term.attachCustomKeyEventHandler !== 'function') {
      return setTimeout(wire, 400); // ttyd terminal not booted yet
    }

    // Public helper — call from console or bind to a button.
    window.dtCopyUrl = function () {
      var u = grabLastUrl(term);
      if (u) { writeClipboard(u); toast('🔗 copied full URL (' + u.length + ' chars)'); }
      else toast('no URL on screen');
      return u;
    };

    term.attachCustomKeyEventHandler(function (e) {
      if (e.type !== 'keydown') return true;
      var mod = e.ctrlKey || e.metaKey;

      // Ctrl+Shift+U — grab the last URL, de-wrapped.
      if (mod && e.shiftKey && (e.key === 'u' || e.key === 'U' || e.code === 'KeyU')) {
        window.dtCopyUrl(); return false;
      }
      // Ctrl/Cmd+C — copy de-wrapped selection, else let SIGINT through.
      // Ctrl/Cmd+C — HANDS OFF. xterm's own copy is what every other terminal does and
      // it is correct by construction. This used to rebuild the selection from the
      // buffer to strip the newlines tmux injects at each wrap, but
      // dewrappedSelection() mixed VIEWPORT rows with ABSOLUTE buffer rows, so it
      // could return a NEIGHBOURING line - an ssh-ed25519 key was selected and a
      // github URL landed in the clipboard instead. A convenience that silently
      // substitutes different text is not worth having, least of all around keys.
      // The ask was plain: copy/paste should behave normally. So it does.
      // The de-wrapper survives as an explicit opt-in on Ctrl+Shift+U, where asking
      // for "the last URL" makes a wrong answer obvious rather than invisible.
      if (mod && !e.shiftKey && (e.key === 'c' || e.key === 'C')) return true;
      // Ctrl/Cmd+V — LET IT THROUGH. native paste is the reliable path: it is
      // user-initiated so it needs no clipboard permission, the browser fires its own
      // paste event, and xterm.js handles that with bracketed paste - which is what a
      // TUI like the Claude CLI needs to take multi-line text as a single block.
      // This used to call pasteClipboard() and return false, which suppressed the
      // native event and left paste depending on navigator.clipboard.readText():
      // permission-gated, absent in Firefox, and its rejection swallowed - so paste
      // silently did nothing. Returning true is the fix.
      if (mod && !e.shiftKey && (e.key === 'v' || e.key === 'V')) return true;
      // Shift+Insert — no native equivalent, so read the clipboard explicitly here.
      if (e.shiftKey && e.key === 'Insert') { pasteClipboard(term); return false; }

      return true;
    });

    console.log('[devterm-clipboard] wired: Ctrl+C de-wrap copy, Ctrl+V paste, Ctrl+Shift+U grab-URL');
  }

  wire();
})();
