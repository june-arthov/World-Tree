/* identity.js — PILLAR I (rnd/PILLARS-A-I.md): the ROOT. One place that answers "who am I" for a
 * user, a guest, or an AI agent — so every resource (node·portal·seed·wish·dreamball·feedevt) can
 * carry an owner. Ownership by ARCHITECTURE is what makes MyScape yours (H) and governance real (F).
 *
 * Sovereignty-first + selective disclosure: the owner handle is a stable id + a display name, never
 * raw credentials. A member is keyed by their account; a GUEST gets a STABLE id (persisted once) so
 * even anonymous contributions are consistently theirs. AI agents (percy/merlin/…) are first-class
 * identities too — the root of "both users AND ai".
 *
 *   Identity.me()          -> { id, name, kind:'member'|'guest' }
 *   Identity.agent('percy') -> { id:'agent:percy', name:'percy', kind:'agent' }
 *   Identity.label(id)     -> the human handle from an owner id
 *
 * Pure helpers resolveId / label / shortId are node-testable: `node identity.js`.
 */
(function (root) {
  'use strict';

  var GKEY = 'wt_guest_id';
  function shortId(id) { id = String(id == null ? '' : id); return id.length > 12 ? id.slice(0, 12) : id; }
  function label(id) { id = String(id == null ? '' : id); var i = id.indexOf(':'); return i >= 0 ? id.slice(i + 1) : id; }
  // pure: derive the identity from the stored signals (user object, token, stable guest id, ff name)
  function resolveId(user, token, guestId, ffName) {
    if (token && user && (user.id || user.sub || user.email)) {
      var key = String(user.id || user.sub || user.email);
      var nm = (user.name || user.email || ffName || 'dreamer'); nm = String(nm).split('@')[0].slice(0, 24);
      return { id: 'user:' + key, name: nm, kind: 'member' };
    }
    var gid = String(guestId || 'anon');
    return { id: 'guest:' + gid, name: (ffName ? String(ffName).slice(0, 24) : 'Guest-' + gid.slice(0, 4)), kind: 'guest' };
  }

  function genGuest() { try { return 'g' + Math.random().toString(36).slice(2, 10); } catch (e) { return 'anon'; } }
  function me() {
    if (typeof localStorage === 'undefined') return { id: 'anon', name: 'anon', kind: 'guest' };
    var user = null, token = null, ff = null, gid = null;
    try { user = JSON.parse(localStorage.getItem('vps_user') || 'null'); } catch (e) {}
    try { token = localStorage.getItem('vps_token'); } catch (e) {}
    try { ff = localStorage.getItem('ff_name'); } catch (e) {}
    try { gid = localStorage.getItem(GKEY); if (!gid) { gid = genGuest(); localStorage.setItem(GKEY, gid); } } catch (e) { gid = 'anon'; }
    return resolveId(user, token, gid, ff);
  }
  function agent(key) { key = String(key || 'agent').slice(0, 24); return { id: 'agent:' + key, name: key, kind: 'agent' }; }

  var API = { me: me, agent: agent, resolveId: resolveId, label: label, shortId: shortId };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Identity = API;

  // ── self-test (node): `node identity.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var m = resolveId({ email: 'juna@xibu.live', name: 'Juna' }, 'tok', 'g1', null);
    assert.strictEqual(m.kind, 'member'); assert.strictEqual(m.id, 'user:juna@xibu.live'); assert.strictEqual(m.name, 'Juna');
    var m2 = resolveId({ email: 'a@b.co' }, 'tok', 'g1', null);
    assert.strictEqual(m2.name, 'a');                                  // email local-part when no name
    var g = resolveId(null, null, 'gABCDEF', null);
    assert.strictEqual(g.kind, 'guest'); assert.strictEqual(g.id, 'guest:gABCDEF'); assert.strictEqual(g.name, 'Guest-gABC');
    var g2 = resolveId(null, null, 'gABCDEF', 'Skywalker');
    assert.strictEqual(g2.name, 'Skywalker');                          // ff_name wins for a guest handle
    var noTok = resolveId({ email: 'x@y.z' }, null, 'g9', null);
    assert.strictEqual(noTok.kind, 'guest');                           // user without token -> still guest
    assert.strictEqual(label('user:juna@xibu.live'), 'juna@xibu.live');
    assert.strictEqual(label('guest:g123'), 'g123');
    assert.strictEqual(label('plain'), 'plain');
    assert.strictEqual(shortId('abcdefghijklmnop'), 'abcdefghijkl');
    assert.strictEqual(agent('percy').id, 'agent:percy'); assert.strictEqual(agent('percy').kind, 'agent');
    assert.strictEqual(me().kind, 'guest');                            // node (no localStorage) -> guest anon
    console.log('identity self-test: 13/13 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
