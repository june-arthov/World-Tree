'use strict';
/* council-sign.js — the CLIENT half of IdentiKey for the council loops (percy / drxr / alethia /
 * merlin-vps). Each council loop holds ITS OWN Ed25519 keypair (the same shape as the merlin
 * bridge's ~/.wt_identikey.pem) and signs its beat, so the /beat endpoint can PROVE "this really
 * is the agent, not a proxy speaking for it". The server (identikey.js) never holds these private
 * keys — only the agent's own loop does. Same name-derives-from-key rule, same statement|ts format.
 *
 *   const { signBeat } = require('./council-sign');
 *   const beat = await signBeat('merlin-vps', 'VPS council live · DeepSeek brain answering');
 *   // beat = { ai, kind:'agent', note, pub, ts, sig }  →  POST /api/triangle/beat
 *
 * Keys persist at /root/.council-keys/<ai>.json (mode 0600). First run mints one; a later run
 * reuses it, so the name is stable across restarts.
 */
const fs = require('fs');
const path = require('path');
const { webcrypto } = require('crypto');
const identikey = require('./identikey');   // nameFromPub — single source of the derivation

const KEYDIR = '/root/.council-keys';

async function getKey(ai) {
  fs.mkdirSync(KEYDIR, { recursive: true });
  const file = path.join(KEYDIR, String(ai).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) + '.json');
  if (fs.existsSync(file)) {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    const priv = await webcrypto.subtle.importKey('pkcs8', Buffer.from(j.priv, 'base64'), { name: 'Ed25519' }, false, ['sign']);
    const pubRaw = Buffer.from(j.pub, 'base64');
    return { priv, pubRaw, name: identikey.nameFromPub(pubRaw) };
  }
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const privBytes = await webcrypto.subtle.exportKey('pkcs8', kp.privateKey);
  const pubRaw = Buffer.from(await webcrypto.subtle.exportKey('raw', kp.publicKey));
  fs.writeFileSync(file, JSON.stringify({ ai: ai, priv: Buffer.from(privBytes).toString('base64'), pub: pubRaw.toString('base64') }), { mode: 0o600 });
  return { priv: kp.privateKey, pubRaw, name: identikey.nameFromPub(pubRaw) };
}

async function signBeat(ai, note) {
  const k = await getKey(ai);
  const ts = Date.now();
  const sig = await webcrypto.subtle.sign({ name: 'Ed25519' }, k.priv, new TextEncoder().encode(String(note || '') + '|' + ts));
  return { ai: ai, kind: 'agent', note: String(note || ''), pub: k.pubRaw.toString('base64'), ts: ts, sig: Buffer.from(sig).toString('base64') };
}

module.exports = { signBeat };

// self-test: node server/services/council-sign.js
if (require.main === module) {
  const assert = require('assert');
  (async () => {
    const beat = await signBeat('test-council', 'signed liveness');
    assert.strictEqual(beat.kind, 'agent', 'signed beat is kind agent');
    assert.ok(beat.pub && beat.sig && typeof beat.ts === 'number', 'carries pub/ts/sig');
    const v = await identikey.verifySig(beat.pub, beat.note, beat.ts, beat.sig);
    assert.ok(v.ok, 'the beat verifies against identikey.verifySig');
    console.log('council-sign self-test: OK — signed beat verifies as ' + v.name);
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
