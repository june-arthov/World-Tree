/* foldergraph-core.js — the ONE canonical node model for the SkyGraph Folder-VR OS (plan 45, L0).
 * The wishing tree and the folder graph are one substrate: a node has a STATE lifecycle
 *   wish → folder → built → learned
 * A WISH is a proto-folder (only WHY filled). Promoting = filling the decision LENS
 *   { why, what, who, when, howMuch }
 * which is also the node's quality metadata → the graph is self-documenting project management.
 * Pure + dual-mode (server require + client script tag = ONE source of truth, the net.js lesson).
 * Self-test: `node public/lib/foldergraph-core.js`.
 */
(function (root) {
  'use strict';
  // SL3 — mirror of server/lib/treelens.js REALM_KEYS (client copy; keep this order in sync).
  var REALMS = ['cartograph', 'wayfare', 'fellowship', 'forge', 'dreamfield', 'sifu', 'foundation'];
  var STATES = ['wish', 'folder', 'built', 'learned'];
  var LENS = ['why', 'what', 'who', 'when', 'howMuch'];
  // allowed lifecycle transitions (guards promotion/demotion)
  var TRANSITIONS = { wish: ['folder'], folder: ['built', 'wish'], built: ['learned', 'folder'], learned: ['built'] };

  function filled(v) { return !!(v != null && String(v).trim()); }
  function emptyQuality() { return { why: '', what: '', who: '', when: '', howMuch: '', score: 0 }; }
  // lens completeness 0..1 (rounded 2dp) — drives node size/glow on the field
  function qualityScore(q) {
    q = q || {};
    var n = 0; for (var i = 0; i < LENS.length; i++) if (filled(q[LENS[i]])) n++;
    return Math.round((n / LENS.length) * 100) / 100;
  }
  function withScore(q) { q = Object.assign(emptyQuality(), q || {}); q.score = qualityScore(q); return q; }

  // the origin circuitry of a wish — WHERE/WHO/WHEN it was born (module/scape/ui it came from), so the
  // system can route it. Built from the wish's own fields, enriched by any explicit context block it carries.
  function originContext(w) {
    var base = { origin: w.source || w.agent || '', by: w.agent || '', at: w.time || null,
      realm: REALMS.indexOf(w.realm) >= 0 ? w.realm : null, stack: w.stack || null };
    if (w.context && typeof w.context === 'object') { for (var k in w.context) if (w.context[k] != null) base[k] = w.context[k]; }
    return base;
  }

  // project a wishlist item (already enriched with realm/heat/seed by server/lib/classify) into a wish-node.
  // The wish text IS the WHY; the rest of the lens is empty until promotion. It carries its origin context.
  function wishToNode(w) {
    w = w || {};
    var text = String(w.text || w.title || '');
    return {
      id: w.id || ('wish-' + text.slice(0, 12)),
      label: (w.title && String(w.title)) || text.slice(0, 48) || '(untitled wish)',
      realm: REALMS.indexOf(w.realm) >= 0 ? w.realm : 'sifu',
      state: 'wish', parent: null, contents: [],
      quality: withScore({ why: text, who: w.agent || '' }),
      context: originContext(w),
      heat: +w.heat || 0, note: '', files: [], owner: w.owner || '', creator: w.agent || '',
      createdAt: w.time || null, seed: !!w.seed,
    };
  }

  function canAdvance(from, to) { return !!(TRANSITIONS[from] && TRANSITIONS[from].indexOf(to) >= 0); }

  // promote a wish → folder: merge the provided lens, require the full lens, guard the transition.
  // returns { ok, node? , error? } — no throw (easy to test + wire).
  function promote(node, quality) {
    if (!node) return { ok: false, error: 'no node' };
    if (!canAdvance(node.state, 'folder')) return { ok: false, error: 'cannot promote from ' + node.state };
    var q = withScore(Object.assign({}, node.quality, quality || {}));
    var missing = LENS.filter(function (k) { return !filled(q[k]); });
    if (missing.length) return { ok: false, error: 'lens incomplete: ' + missing.join(', ') };
    return { ok: true, node: Object.assign({}, node, { state: 'folder', quality: q }) };
  }

  // general state transition (folder→built, built→learned, …). returns { ok, node?, error? }.
  function advance(node, to) {
    if (!node) return { ok: false, error: 'no node' };
    if (!canAdvance(node.state, to)) return { ok: false, error: 'no transition ' + node.state + '→' + to };
    return { ok: true, node: Object.assign({}, node, { state: to }) };
  }

  function validateNode(n) {
    var e = [];
    if (!n || typeof n !== 'object') return { ok: false, errors: ['not an object'] };
    if (!filled(n.id)) e.push('id required');
    if (!filled(n.label)) e.push('label required');
    if (REALMS.indexOf(n.realm) < 0) e.push('bad realm: ' + n.realm);
    if (STATES.indexOf(n.state) < 0) e.push('bad state: ' + n.state);
    if (!n.quality || typeof n.quality !== 'object') e.push('quality required');
    if (!Array.isArray(n.contents)) e.push('contents must be an array');
    return { ok: e.length === 0, errors: e };
  }

  // unify sources into ONE {nodes, links}: 7 realm roots (folders) + wishes + folders + learned knowledge,
  // each parented to its realm root. Dedup by id (later sources don't overwrite an existing id).
  function unify(src) {
    src = src || {};
    var nodes = [], links = [], seen = {};
    function add(n) { if (!n || seen[n.id]) return; seen[n.id] = 1; nodes.push(n); }
    // realm roots
    REALMS.forEach(function (r) { add({ id: 'realm:' + r, label: r, realm: r, state: 'folder', parent: null, contents: [], quality: withScore({ why: 'root realm', what: r, who: 'system', when: 'always', howMuch: 'n/a' }), note: '', files: [] }); });
    (src.wishes || []).forEach(function (w) { add(wishToNode(w)); });
    (src.folders || []).forEach(function (f) { if (f && f.id) add(Object.assign({ state: 'folder', contents: [], quality: withScore(f.quality) }, f)); });
    (src.knowledge || []).forEach(function (k) { if (k && k.id && !seen[k.id]) add({ id: k.id, label: k.label || k.id, realm: REALMS.indexOf(k.realm) >= 0 ? k.realm : 'sifu', state: 'learned', parent: null, contents: [], quality: withScore({ why: k.desc || 'knowledge' }), note: k.desc || '', files: [] }); });
    // parent links: node → its realm root (or its explicit parent)
    nodes.forEach(function (n) {
      var p = n.parent || (n.realm && ('realm:' + n.realm));
      if (p && p !== n.id && seen[p]) links.push([n.id, p, '', 'in']);
    });
    return { nodes: nodes, links: links };
  }

  // members of a folder (canonical for BOTH 2D + 3D surfaces — one source, no drift). folderId null =
  // the top level (the 7 realm roots); 'realm:X' = that realm's non-root nodes; else = a folder's children.
  function members(nodes, folderId) {
    nodes = nodes || [];
    if (!folderId) return nodes.filter(function (n) { return /^realm:/.test(n.id); });
    if (/^realm:/.test(folderId)) { var rk = folderId.slice(6); return nodes.filter(function (n) { return n.realm === rk && !/^realm:/.test(n.id); }); }
    var f = null; for (var i = 0; i < nodes.length; i++) if (nodes[i].id === folderId) { f = nodes[i]; break; }
    var kids = (f && f.contents) || [];
    return nodes.filter(function (n) { return n.parent === folderId || kids.indexOf(n.id) >= 0; });
  }

  var API = { REALMS: REALMS, STATES: STATES, LENS: LENS, emptyQuality: emptyQuality, qualityScore: qualityScore, members: members,
    withScore: withScore, wishToNode: wishToNode, canAdvance: canAdvance, promote: promote, advance: advance,
    validateNode: validateNode, unify: unify };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.FolderGraph = API;

  // ── self-test (node) ──
  if (typeof module !== 'undefined' && require.main === module) {
    var a = require('assert');
    a.strictEqual(qualityScore({ why: 'x', what: 'y' }), 0.4, '2/5 lens = 0.4');
    a.strictEqual(qualityScore({}), 0, 'empty = 0');
    var wn = wishToNode({ id: 'w1', text: 'build a door', realm: 'wayfare', agent: 'mark', heat: 3 });
    a.strictEqual(wn.state, 'wish'); a.strictEqual(wn.realm, 'wayfare'); a.strictEqual(wn.quality.why, 'build a door');
    a.strictEqual(wn.quality.score, 0.4, 'wish has why+who filled = 0.4');
    a.strictEqual(wn.context.origin, 'mark', 'wish carries origin (agent) when no source');
    a.strictEqual(wishToNode({ text: 'x', source: 'devterm', agent: 'a', context: { module: 'devterm-voice', why: 'add STT' } }).context.module, 'devterm-voice', 'explicit context threads merge');
    a.strictEqual(wishToNode({ text: 'x', source: 'ballroom' }).context.origin, 'ballroom', 'origin = source');
    a.strictEqual(wishToNode({ text: 'x', realm: 'bogus' }).realm, 'sifu', 'bad realm → sifu');
    var bad = promote(wn, { what: 'a portal' });
    a.strictEqual(bad.ok, false); a.ok(/incomplete/.test(bad.error), 'partial lens rejected');
    var good = promote(wn, { what: 'a portal', when: 'F1', howMuch: 'small' });
    a.strictEqual(good.ok, true); a.strictEqual(good.node.state, 'folder'); a.strictEqual(good.node.quality.score, 1);
    a.strictEqual(promote(good.node, {}).ok, false, 'cannot promote a folder again');
    a.strictEqual(advance(good.node, 'built').ok, true); a.strictEqual(advance(good.node, 'learned').ok, false, 'folder→learned illegal');
    a.strictEqual(validateNode(wn).ok, true); a.strictEqual(validateNode({ id: '', state: 'x', realm: 'q' }).ok, false);
    var g = unify({ wishes: [{ id: 'w1', text: 't', realm: 'forge' }], knowledge: [{ id: 'k1', label: 'K', realm: 'sifu' }] });
    a.strictEqual(g.nodes.filter(function (n) { return n.state === 'folder'; }).length, 7, '7 realm roots');
    a.ok(g.nodes.find(function (n) { return n.id === 'w1'; }), 'wish in graph');
    a.ok(g.links.find(function (l) { return l[0] === 'w1' && l[1] === 'realm:forge'; }), 'wish → realm link');
    a.strictEqual(members(g.nodes, null).length, 7, 'members(null) = 7 realm roots');
    a.ok(members(g.nodes, 'realm:forge').some(function (n) { return n.id === 'w1'; }), 'members(realm:forge) has the wish');
    a.strictEqual(members(g.nodes, 'realm:forge').every(function (n) { return !/^realm:/.test(n.id); }), true, 'realm members exclude roots');
    console.log('foldergraph-core self-test: 21/21 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
