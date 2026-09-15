/* wish.js — the auto-context wish-button (plan 46 P1). Any UI module calls Wish.raise() and the wish is
 * stamped with its ORIGIN CIRCUITRY automatically — where it was made (path/scape/title), plus whatever the
 * caller adds (module/why/route) — then POSTed to /api/wishlist. So every wish everywhere carries provenance
 * ([[wish-context]]) with zero manual wiring. Pure buildContext() is node-testable.
 *   Wish.raise('add STT to the XIBU tab', { module:'devterm-voice', why:'so Percy hears the room' })
 */
(function (root) {
  'use strict';
  // auto-stamp the origin from where this runs; merge the caller's extra threads (bounded strings).
  function buildContext(extra) {
    var c = {};
    try { if (typeof location !== 'undefined' && location.pathname) { c.origin = location.pathname; var seg = location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0]; if (seg) c.scape = seg; } } catch (e) {}
    try { if (typeof document !== 'undefined' && document.title) c.ui = String(document.title).slice(0, 120); } catch (e) {}
    if (extra && typeof extra === 'object') { for (var k in extra) { if (extra[k] != null && k !== 'context') c[k] = String(extra[k]).slice(0, 160); } }
    if (extra && extra.context && typeof extra.context === 'object') { for (var k2 in extra.context) if (extra.context[k2] != null) c[k2] = String(extra.context[k2]).slice(0, 160); }
    return c;
  }
  function raise(text, opts) {
    opts = opts || {};
    var ctx = buildContext(opts);
    var body = { text: String(text || '').slice(0, 600), agent: opts.by || opts.agent || 'ui', source: ctx.scape || ctx.origin || 'ui', context: ctx };
    if (typeof fetch === 'undefined') return Promise.resolve({ error: 'no fetch' });
    return fetch('/api/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).catch(function () { return { error: 'unreachable' }; });
  }
  var API = { raise: raise, buildContext: buildContext };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Wish = API;

  // ── self-test (node): `node wish.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var a = require('assert');
    var c = buildContext({ module: 'devterm-voice', why: 'hear the room' });
    a.strictEqual(c.module, 'devterm-voice'); a.strictEqual(c.why, 'hear the room');
    a.strictEqual(buildContext({ why: 'x'.repeat(300) }).why.length, 160, 'bounded to 160');
    a.deepStrictEqual(buildContext(null), {}, 'no DOM, no extra -> empty (server-safe)');
    a.strictEqual(buildContext({ context: { route: 'ai-skill' } }).route, 'ai-skill', 'nested context block merges');
    console.log('wish self-test: 4/4 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
