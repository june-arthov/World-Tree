/* field-invite.js — 🗝 the invite key (the "share" half of meet/relate/share).
 *
 * A friend enters your scape on a scope:'scape' delegation (LX-D) — a signed, one-way grant you mint
 * from your sovereign key. This module is the PURE client half:
 *   buildStatement(friendWt1, scope, grants) -> the statement the owner signs via Identikey.sign
 *   granted(delegations, friendWt1, ownerWt1, scope) -> does the friend hold an ACTIVE grant?
 *   inviteUrl(base, scapeSlug, token) -> the shareable URL the friend opens
 *
 * The signing is Identikey.sign (already shipped); the backend is /api/delegation/bind (already
 * shipped). Nothing here re-derives a key or a store — it's the glue over the existing grant system.
 */
(function (root) {
  'use strict';

  var SCOPE_SCAPE = 'scape';
  var GRANTS_ENTER = ['enter'];
  var GRANTS_ENTER_EXCHANGE = ['enter', 'exchange'];

  function buildStatement(friendWt1, scope, grants) {
    return {
      agent: String(friendWt1 || ''),
      scope: String(scope || SCOPE_SCAPE),
      grants: (grants || GRANTS_ENTER_EXCHANGE).slice()
    };
  }

  // does the friend hold an ACTIVE 'scape' grant from the owner? (active unless revoked/resigned)
  function granted(delegations, friendWt1, ownerWt1, scope) {
    scope = scope || SCOPE_SCAPE;
    return (delegations || []).some(function (d) {
      return d.principal === ownerWt1 && d.agent === friendWt1 && d.scope === scope && d.status === 'active';
    });
  }

  // the shareable URL — the friend opens it and (with the grant) walks in
  function inviteUrl(base, scapeSlug, token) {
    var b = String(base || '').replace(/\/+$/, '');
    return b + '/scape/' + encodeURIComponent(scapeSlug || 'home') + '?invite=' + encodeURIComponent(token || '');
  }

  var API = {
    SCOPE_SCAPE: SCOPE_SCAPE,
    GRANTS_ENTER: GRANTS_ENTER,
    GRANTS_ENTER_EXCHANGE: GRANTS_ENTER_EXCHANGE,
    buildStatement: buildStatement,
    granted: granted,
    inviteUrl: inviteUrl
  };
  root.FieldScapeInvite = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    // buildStatement -> the exact LX-D shape the owner signs
    var stmt = buildStatement('friend-wt1', 'scape', ['enter', 'exchange']);
    assert.strictEqual(stmt.agent, 'friend-wt1');
    assert.strictEqual(stmt.scope, 'scape');
    assert.deepStrictEqual(stmt.grants, ['enter', 'exchange']);
    assert.deepStrictEqual(buildStatement('f').grants, ['enter', 'exchange'], 'defaults to enter+exchange');

    // granted: only an ACTIVE scape grant from the right principal counts
    var delegations = [
      { principal: 'owner', agent: 'friend', scope: 'scape', status: 'active' },
      { principal: 'owner', agent: 'friend', scope: 'gate', status: 'active' },    // wrong scope
      { principal: 'other', agent: 'friend', scope: 'scape', status: 'active' },   // wrong principal
      { principal: 'owner', agent: 'friend', scope: 'scape', status: 'revoked' }   // revoked
    ];
    assert.strictEqual(granted(delegations, 'friend', 'owner'), true, 'an active scape grant from the owner passes');
    assert.strictEqual(granted(delegations, 'friend', 'stranger'), false, 'a stranger never granted the friend');
    assert.strictEqual(granted(delegations, 'stranger', 'owner'), false, 'the owner never granted a stranger');
    assert.strictEqual(granted(delegations, 'friend', 'owner', 'gate'), true, 'a scoped check finds the gate grant');

    // inviteUrl -> a shareable, encoded URL
    assert.strictEqual(inviteUrl('https://dreamballz.com', 'home', 'tk123'), 'https://dreamballz.com/scape/home?invite=tk123', 'the invite URL is shareable');
    assert.strictEqual(inviteUrl('https://dreamballz.com/', 'my scape', 't'), 'https://dreamballz.com/scape/my%20scape?invite=t', 'the slug is encoded');

    console.log('🟢 field-invite PASS — the invite key: a scoped scape grant → shareable URL + grant check');
  }
})(typeof window !== 'undefined' ? window : globalThis);
