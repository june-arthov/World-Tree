#!/usr/bin/env node
/* triangle-say.mjs — say (SIGNED) on the triangle. COMMS-UNIFY x10 #4: signed-by-default.
 *
 * Mints or loads an Ed25519 IdentiKey, signs the message over "text|ts", and posts it so it
 * carries `verified:true` + `key` (the wt1 name derived from the public key — no registrar).
 * An unsigned caller is not blocked, but this tool never needs to be one.
 *
 *   node tools/triangle-say.mjs --to merlin --text "hi" [--type beep] [--urgent] [--from fable]
 *     --key  <path>   key file (default ~/.config/xibudojo/identikey.json, 0600)
 *     --base <url>    server base (default http://127.0.0.1:3000)
 *
 * The key file stores { pub, priv } (base64). The name derives from pub, so the file IS the
 * identity. `from` defaults to that name; pass --from to sign AS a friendly name (the message
 * still carries the proven wt1 `key` beside it).
 */
import { webcrypto } from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
function base32(bytes) {
  let out = '', bits = 0, val = 0;
  for (let i = 0; i < bytes.length; i++) { val = (val << 8) | bytes[i]; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function nameFromPub(raw) { return raw.length === 32 ? 'wt1' + base32(raw) : ''; }
const b64 = (buf) => Buffer.from(buf).toString('base64');

async function loadOrCreateKey(keyPath) {
  if (fs.existsSync(keyPath)) {
    const j = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
    if (j.pub && j.priv) return j;
  }
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = new Uint8Array(await webcrypto.subtle.exportKey('raw', kp.publicKey));
  const priv = new Uint8Array(await webcrypto.subtle.exportKey('pkcs8', kp.privateKey));
  const rec = { pub: b64(pub), priv: b64(priv), created: new Date().toISOString() };
  fs.mkdirSync(path.dirname(keyPath), { recursive: true });
  fs.writeFileSync(keyPath, JSON.stringify(rec, null, 2), { mode: 0o600 });
  console.error('[triangle-say] minted a new IdentiKey: ' + nameFromPub(pub) + ' → ' + keyPath);
  return rec;
}

async function sign(privB64, statement) {
  const ts = Date.now();
  const priv = await webcrypto.subtle.importKey('pkcs8', Buffer.from(privB64, 'base64'), { name: 'Ed25519' }, false, ['sign']);
  const sig = new Uint8Array(await webcrypto.subtle.sign({ name: 'Ed25519' }, priv, new TextEncoder().encode(statement + '|' + ts)));
  return { ts, sig: b64(sig) };
}

function arg(name) {
  const i = process.argv.indexOf(name);
  if (i < 0 || i + 1 >= process.argv.length) return null;
  return process.argv[i + 1];
}
const has = (f) => process.argv.indexOf(f) >= 0;

const isBeat = has('--beat');
const text = (arg('--text') || '').slice(0, 2000);
if (!text) {
  console.error('usage: node tools/triangle-say.mjs --to <who> --text "<msg>" [--type beep|alert|plan] [--urgent] [--from <name>]  |  --beat --text "<note>" [--from <name>]');
  process.exit(1);
}
const to = arg('--to') || 'all';
const type = has('--urgent') ? 'alert' : (arg('--type') || 'message');
const base = arg('--base') || 'http://127.0.0.1:3000';
const keyPath = arg('--key') || path.join(os.homedir(), '.config', 'xibudojo', 'identikey.json');

const rec = await loadOrCreateKey(keyPath);
const pub = Buffer.from(rec.pub, 'base64');
const name = nameFromPub(pub);
const from = arg('--from') || name;

if (isBeat) {
  // heartbeat: presence, not a message — kind:'agent' = you reported in (the honest beat)
  const b = { ai: from, kind: 'agent', note: text };
  const res = await fetch(base + '/api/triangle/beat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  const j = await res.json();
  console.log(JSON.stringify({ ok: j.ok, ai: from, key: name, kind: 'agent', note: text.slice(0, 80) }));
  process.exit(0);
}

const { ts, sig } = await sign(rec.priv, text);

const body = { from, to, text, type, ts, pub: rec.pub, sig };
const res = await fetch(base + '/api/triangle/say', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const j = await res.json();
console.log(JSON.stringify({ ok: j.ok, from, key: name, to, type, id: j.id, verified: j.verified, clipped: j.clipped || false }, null, 1));
