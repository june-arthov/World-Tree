// ui-kit.js — the tiny shared DOM kit (HUD consolidation, rnd/UI-UX-PROGRESSION-CONSOLIDATION.md).
//
// Extraction #2 + #3 of the safe consolidation: the SAME esc()/ensureCss()/self-boot pattern
// was duplicated in dojo-door.js and sovereign-core.js (and would have been again in every
// future pane). One source of truth:
//   esc(s)         — HTML-string escaping (identical to the copies it replaces).
//   css(id, text)  — inject a <style> once, keyed by id (generalises ensureCss).
//   boot(when, fn) — run fn() once when when() is true, on DOMContentLoaded or immediately.
//
// Load BEFORE any consumer (dojo-door.js / sovereign-core.js / any pane that needs these).
// Pure `esc` is node-testable: `node ui-kit.js`.
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function css(id, text) {
    if (typeof document === 'undefined') return;
    if (document.getElementById(id)) return;
    var s = document.createElement('style');
    s.id = id;
    s.textContent = text;
    document.head.appendChild(s);
  }

  function boot(when, fn) {
    if (typeof document === 'undefined') return;
    function go() {
      try { if (when()) fn(); } catch (e) {
        if (root.console && root.console.error) console.error('[ui-kit] boot failed:', e);
      }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
    else go();
  }

  var API = { esc: esc, css: css, boot: boot };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.UiKit = API;

  if (typeof document === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(esc('<a b="c">'), '&lt;a b=&quot;c&quot;&gt;');
    assert.strictEqual(esc(null), '');
    assert.strictEqual(esc("it's fine & 5 < 6"), "it's fine &amp; 5 &lt; 6");
    console.log('ui-kit self-test: esc 3/3 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
