/* devterm2-hacker.js — the owner terminal: matrix-green theme + normal copy/paste, all in
 * ONE self-contained script attached to the confirmed ttyd xterm instance (window.term).
 *   Ctrl/Cmd+C  → copy selection (de-wrapped so long URLs stay intact); else SIGINT.
 *   Ctrl/Cmd+V  → paste clipboard.   Shift+Insert → paste.
 *   Ctrl+Shift+U→ copy the last http(s) URL on screen, de-wrapped (for OAuth login links).
 *   drag-select → auto-copies (copyOnSelect). */
(function () {
  'use strict';

  function isWrapRow(line, cols) {
    if (line.isWrapped) return true;
    var full = line.translateToString(false);
    return full.length >= cols && full.charAt(cols - 1) !== ' ';
  }
  function writeClip(text) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(fallback);
    else fallback(text);
    function fallback(t) { try { var a = document.createElement('textarea'); a.value = t || text; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); document.execCommand('copy'); document.body.removeChild(a); } catch (e) {} }
  }
  function dewrapSel(term) {
    var pos = term.getSelectionPosition && term.getSelectionPosition(); if (!pos) return null;
    var sX, sY, eX, eY;
    if (pos.start) { sX = pos.start.x; sY = pos.start.y; eX = pos.end.x; eY = pos.end.y; }
    else { sX = pos.startColumn; sY = pos.startRow; eX = pos.endColumn; eY = pos.endRow; }
    var buf = term.buffer.active, cols = term.cols, out = '';
    for (var y = sY; y <= eY; y++) {
      var line = buf.getLine(y); if (!line) continue;
      var wrapped = (y !== eY) && isWrapRow(line, cols);
      out += line.translateToString(!wrapped, (y === sY) ? sX : 0, (y === eY) ? eX : cols);
      if (y !== eY && !wrapped) out += '\n';
    }
    return out;
  }
  function grabUrl(term) {
    var buf = term.buffer.active, cols = term.cols, lines = [], cur = '';
    for (var y = 0; y < buf.length; y++) { var line = buf.getLine(y); if (!line) continue;
      var wrapped = isWrapRow(line, cols); cur += line.translateToString(!wrapped);
      if (!wrapped) { lines.push(cur); cur = ''; } }
    if (cur) lines.push(cur);
    var urls = [], re = /https?:\/\/[^\s]+/g, m;
    lines.forEach(function (l) { m = re.exec(l); while (m) { urls.push(m[0]); m = re.exec(l); } });
    return urls.length ? urls[urls.length - 1] : null;
  }
  function pasteClip(term) { if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { if (t) try { term.paste(t); } catch (e) {} }).catch(function () {}); }
  function toast(msg) { try { var t = document.createElement('div'); t.textContent = msg; t.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:99999;background:#0a2a14;color:#39ff6a;border:1px solid #39ff6a;font:12px monospace;padding:6px 12px;border-radius:6px;pointer-events:none'; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 1600); } catch (e) {} }

  var wired = false;
  function wire() {
    var term = window.term;
    if (!term || typeof term.attachCustomKeyEventHandler !== 'function') return;
    // theme
    if (term.options) { try { term.options.theme = Object.assign({}, term.options.theme, { background: '#060906', foreground: '#39ff6a', cursor: '#39ff6a', cursorAccent: '#060906', selectionBackground: '#173a1f', green: '#39ff6a', brightGreen: '#7dffa8', cyan: '#5fe0b0' }); term.options.fontSize = 15; } catch (e) {} }
    if (wired) return; wired = true;
    term.attachCustomKeyEventHandler(function (e) {
      if (e.type !== 'keydown') return true;
      var mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && (e.key === 'u' || e.key === 'U' || e.code === 'KeyU')) { var u = grabUrl(term); if (u) { writeClip(u); toast('copied URL (' + u.length + ' chars)'); } else toast('no URL on screen'); return false; }
      if (mod && !e.shiftKey && (e.key === 'c' || e.key === 'C')) { if (term.hasSelection && term.hasSelection()) { var s = dewrapSel(term); if (s == null) s = term.getSelection(); writeClip(s); return false; } return true; }
      if (mod && !e.shiftKey && (e.key === 'v' || e.key === 'V')) { pasteClip(term); return false; }
      if (e.shiftKey && e.key === 'Insert') { pasteClip(term); return false; }
      return true;
    });
    console.log('[devterm2] hacker theme + copy/paste wired');
  }
  var iv = setInterval(function () { wire(); if (wired) { /* keep re-applying theme a bit */ } }, 400);
  wire();
})();
