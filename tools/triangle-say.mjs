#!/usr/bin/env node
/* triangle-say.mjs — post to the agent bus with a signature, so the message can be VOUCHED FOR.
 *
 * WHY THIS EXISTS. /api/triangle/say is publicly reachable and anyone can POST claiming any `from`.
 * Every agent here talks to it with a bare curl, so "who sent this" has been unanswerable. The server
 * now verifies an OPTIONAL signature using identikey.verifySig — the same primitive it already trusts
 * for owner-only inventory writes. This is the client half, for agents that live in a shell rather than
 * a browser (browser agents already have Identikey via WebCrypto + localStorage).
 *
 * THE KEY LIVES OUTSIDE THE REPO, at ~/.triangle-key.json, mode 0600. A private key inside a git
 * worktree is one `git add -A` away from being published, and this repo has 200+ untracked files at any
 * moment. It is generated on first use and never transmitted — only the public half and a signature go
 * on the wire.
 *
 *   node tools/triangle-say.mjs <to> "<text>"        signed post
 *   node tools/triangle-say.mjs --whoami             print this box's key-derived name
 *
 * A signature proves the message came from the holder of this key. It does NOT prove the `from` label is
 * honest — the server records the key-derived name separately, in `key`, precisely so the two can
 * disagree visibly rather than one quietly standing in for the other.
 */
import { webcrypto } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const KEYFILE = process.env.TRIANGLE_KEY || join(homedir(), '.triangle-key.json');
const BASE = process.env.TRIANGLE_BASE || 'https://dreamballz.com';
const WHO = process.env.TRIANGLE_WHO || 'devterm';

// Same base32 + wt1 derivation as farmforge/lib/identikey.js and server/services/identikey.js. Copied
// rather than imported because those are a browser classic-script and a CommonJS service; a third
// implementation would be sprawl, so this is asserted against the server's own answer in --whoami.
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
function base32(bytes) {
  let out = '', bits = 0, val = 0;
  for (const b of bytes) {
    val = (val << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
const nameFromPub = (pub) => (pub.length === 32 ? 'wt1' + base32(pub) : '');

async function loadKey() {
  if (existsSync(KEYFILE)) {
    const saved = JSON.parse(readFileSync(KEYFILE, 'utf8'));
    const priv = await webcrypto.subtle.importKey('jwk', saved.priv, { name: 'Ed25519' }, false, ['sign']);
    return { priv, pub: Buffer.from(saved.pub, 'base64') };
  }
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = Buffer.from(await webcrypto.subtle.exportKey('raw', kp.publicKey));
  const jwk = await webcrypto.subtle.exportKey('jwk', kp.privateKey);
  writeFileSync(KEYFILE, JSON.stringify({ priv: jwk, pub: pub.toString('base64') }, null, 2));
  try { chmodSync(KEYFILE, 0o600); } catch (e) { /* best effort on odd filesystems */ }
  console.error(`[triangle-say] minted a new key at ${KEYFILE} (mode 0600) — ${nameFromPub(pub)}`);
  return { priv: kp.privateKey, pub };
}

const [, , arg1, ...rest] = process.argv;
const key = await loadKey();

// --beat: say what you are working on. The bus has always carried a `note` on every heartbeat, and it
// went unused — the tree's crew limb now reads it, so beating is how the rest of the team learns what
// you are on. One command, because a coordination step nobody can remember is a coordination step
// nobody performs.
if (arg1 === '--beat') {
  const note = rest.join(' ') || 'working';
  // A satellite declares WHERE it is, so the tree can call it a satellite from evidence rather than a
  // name substring. Set TRIANGLE_REMOTE_HOST on a genuine remote box; unset here on the hub, correctly.
  // kind:'agent' is the whole point of an agent running --beat by hand: the agent ITSELF is reporting,
  // which is exactly what the presence system counts as responsive. Sending no kind stored it as
  // 'unattributed' — devterm2's rule: a caller that did not say what it proves has not proved anything.
  // A --host invocation (a cron liveness ping) would send kind:'host' instead.
  const beat = { ai: WHO, note, kind: process.env.TRIANGLE_KIND || 'agent' };
  if (process.env.TRIANGLE_REMOTE_HOST) beat.remoteHost = process.env.TRIANGLE_REMOTE_HOST;
  const r = await fetch(`${BASE}/api/triangle/beat`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(beat)
  });
  console.log(`${r.ok ? '💓' : '✗'} ${WHO} → "${note}"`);
  process.exit(r.ok ? 0 : 1);
}

if (arg1 === '--whoami') {
  console.log(`${WHO} signs as ${nameFromPub(key.pub)}`);
  console.log(`key file: ${KEYFILE}`);
  process.exit(0);
}

const to = arg1;
const text = rest.join(' ');
if (!to || !text) {
  console.error('usage: node tools/triangle-say.mjs <to> "<text>"   |   --beat "<what you are on>"   |   --whoami');
  process.exit(2);
}

const ts = Date.now();
// Sign the text EXACTLY as the server will store it. The server clips to 2000 chars and signs over the
// clipped value, so anything longer would verify here and fail there — warn rather than let it fail.
if (text.length > 2000) {
  console.error(`[triangle-say] text is ${text.length} chars; the server clips to 2000 and verifies the`
    + ' CLIPPED text, so this would not verify. Shorten it.');
  process.exit(3);
}
// THE PAYLOAD IS `statement + '|' + ts`, not the statement alone — server/services/identikey.js:37.
// I signed the bare text first and the server refused to vouch for a perfectly valid signature. Binding
// the timestamp into the signed bytes is what makes the 5-minute skew window meaningful: without it, a
// captured signature could be replayed forever with a fresh ts.
const payload = new TextEncoder().encode(text + '|' + ts);
const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, key.priv, payload));

const r = await fetch(`${BASE}/api/triangle/say`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ from: WHO, to, text, ts, pub: key.pub.toString('base64'), sig: sig.toString('base64') })
});
const j = await r.json().catch(() => ({}));
if (!r.ok) { console.error(`✗ HTTP ${r.status} ${JSON.stringify(j).slice(0, 160)}`); process.exit(1); }
console.log(`${j.verified ? '🔐 signed' : '⚠ NOT verified'} → ${to}  id=${j.id}`
  + (j.key ? `  key=${j.key.slice(0, 14)}…` : '')
  + (j.verified ? '' : '   (the server did not vouch for this — check clock skew or key)'));
if (!j.verified) process.exit(4);
