/* field-wish.js — ✦ the UI wish → the REAL wishing tree.
 *
 * The HUDL ✦ button stores wishes in localStorage (per-panel, UI-local). This bridges that to the
 * actual work queue: a wish made from the field POSTs to /api/wishlist, so it lands in the tree and
 * gets swept/weaved by the percy-sweep + tree-weave loop — a UI improvement becomes a real deed.
 * Pure core (buildWish) + a thin fetch wrapper (wishToTree).
 */
(function (root) {
  'use strict';

  // pure: the /api/wishlist payload — text (the wish), source, tags (mode/panel), context
  function buildWish(text, opts) {
    opts = opts || {};
    var t = String(text == null ? '' : text).slice(0, 500);
    return {
      text: t,
      title: opts.title || t.slice(0, 80),
      source: opts.source || 'hudl',
      tags: Array.isArray(opts.tags) ? opts.tags : [],
      context: opts.context || {}
    };
  }

  function wishToTree(text, opts) {
    var payload = buildWish(text, opts);
    if (typeof fetch !== 'function') return Promise.resolve({ ok: false, error: 'no fetch' });
    return fetch('/api/wishlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false }; });
    });
  }

  var API = { buildWish: buildWish, wishToTree: wishToTree };
  root.FieldWish = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var w = buildWish('improve the cockpit', { source: 'hudl', tags: ['game'], context: { panel: 'cockpit' } });
    assert.strictEqual(w.text, 'improve the cockpit');
    assert.strictEqual(w.title, 'improve the cockpit');
    assert.strictEqual(w.source, 'hudl');
    assert.deepStrictEqual(w.tags, ['game']);
    assert.deepStrictEqual(w.context, { panel: 'cockpit' });
    assert.ok(w.title.length <= 80, 'title capped');
    assert.strictEqual(buildWish('x'.repeat(1000)).text.length, 500, 'text capped at 500');
    assert.deepStrictEqual(buildWish('x', {}).tags, [], 'tags default to []');
    assert.deepStrictEqual(buildWish('x').context, {}, 'context defaults to {}');
    console.log('🟢 field-wish PASS — the ✦ → wishing-tree bridge: payload shape + caps');
  }
})(typeof window !== 'undefined' ? window : globalThis);
