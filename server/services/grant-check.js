'use strict';
/* grant-check.js — 🔑 a pure read over the delegation store (LX-D): does `agent` hold an ACTIVE
 * grant from `principal` for `scope`? This is the WS join gate for invite-only scapes — a friend
 * enters on a scope:'scape' delegation (field-invite.js), and this answers "does the grant exist?".
 * It reads the SAME delegations.json that delegation.js writes (via makeGrantReader), so there is
 * one source of truth, not two stores. A sync read on the join path is fine: the file is tiny and
 * joins are infrequent; delegation.js persists it synchronously on every bind/revoke/resign.
 */
const fs = require('fs');
const path = require('path');

// pure: the check — same law as field-invite.granted (active unless revoked/resigned)
function hasActiveGrant(delegations, principal, agent, scope) {
  return (delegations || []).some((d) =>
    d.principal === principal && d.agent === agent && d.scope === scope && d.status === 'active');
}

// a reader bound to DATA_DIR — returns the live delegations.json array ([] if unreadable/absent)
function makeGrantReader(DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'delegations.json');
  return function readGrants() {
    try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return []; }
  };
}

module.exports = { hasActiveGrant, makeGrantReader };

// self-test: node server/services/grant-check.js
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');

  const grants = [
    { principal: 'owner', agent: 'friend', scope: 'scape', status: 'active' },
    { principal: 'owner', agent: 'friend', scope: 'scape', status: 'revoked' },
    { principal: 'owner', agent: 'friend', scope: 'gate', status: 'active' },
    { principal: 'owner', agent: 'other', scope: 'scape', status: 'active' }
  ];
  assert.strictEqual(hasActiveGrant(grants, 'owner', 'friend', 'scape'), true, 'active scape grant found');
  assert.strictEqual(hasActiveGrant(grants, 'owner', 'friend', 'gate'), true, 'a scoped check finds the gate grant');
  assert.strictEqual(hasActiveGrant(grants, 'owner', 'stranger', 'scape'), false, 'no grant for a stranger');
  assert.strictEqual(hasActiveGrant(grants, 'stranger', 'friend', 'scape'), false, 'no grant from a stranger');
  assert.strictEqual(hasActiveGrant([{ principal: 'owner', agent: 'friend', scope: 'scape', status: 'revoked' }], 'owner', 'friend', 'scape'), false, 'a revoked grant alone never passes');
  assert.strictEqual(hasActiveGrant([], 'owner', 'friend', 'scape'), false, 'empty store denies');

  // makeGrantReader: reads the same file delegation.js writes, and [] when absent
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grant-check-'));
  fs.writeFileSync(path.join(dir, 'delegations.json'), JSON.stringify(grants));
  const read = makeGrantReader(dir);
  assert.strictEqual(hasActiveGrant(read(), 'owner', 'friend', 'scape'), true, 'the reader sees the persisted grants');
  assert.strictEqual(hasActiveGrant(makeGrantReader(path.join(dir, 'nope'))(), 'owner', 'friend', 'scape'), false, 'a missing file reads as empty (denies)');
  fs.rmSync(dir, { recursive: true, force: true });

  console.log('🟢 grant-check PASS — the join gate: an active scoped grant (from the delegation store) opens the door');
}
