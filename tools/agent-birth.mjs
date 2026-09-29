#!/usr/bin/env node
/* agent-birth.mjs — P5 spawn path (rnd/LIMEN-HARNESS-AUGMENTATIONS.md P5): mint (or load) an
 * IdentiKey, announce it, and register the agent in the roster the day it is born — so every
 * future scout/persona walks the same door a human does, automatically.
 *
 *   node tools/agent-birth.mjs --key <path> --class <id> [--role <text>] [--glyph <e>]
 *        [--kind ai|human] [--skills a,b,c] [--tools x,y] [--quests q]
 *
 * --key: the keypair file ({priv: JWK, pub: base64}); created (mode 0600) if missing.
 * Never prints the private key. Signs with it; only pub + sig go on the wire.
 * Same Ed25519 + wt1/base32 derivation as lib/identikey.js and server/services/identikey.js.
 */
import { webcrypto } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';

const BASE = process.env.API_BASE || 'http://127.0.0.1:3000';
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
function base32(bytes) { let o = '', bits = 0, val = 0; for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { o += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) o += B32[(val << (5 - bits)) & 31]; return o; }
const nameFromPub = (pub) => (pub.length === 32 ? 'wt1' + base32(pub) : '');

function args() {
  const a = {}; const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) { const t = argv[i]; if (t.startsWith('--')) { const k = t.slice(2); const v = (argv[i + 1] && !argv[i + 1].startsWith('--')) ? argv[++i] : true; a[k] = v; } }
  return a;
}

async function loadOrMint(keyfile) {
  if (existsSync(keyfile)) {
    const k = JSON.parse(readFileSync(keyfile, 'utf8'));
    const priv = await webcrypto.subtle.importKey('jwk', k.priv, { name: 'Ed25519' }, false, ['sign']);
    return { priv, pub: Buffer.from(k.pub, 'base64') };
  }
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = Buffer.from(await webcrypto.subtle.exportKey('raw', kp.publicKey));
  const priv = await webcrypto.subtle.exportKey('jwk', kp.privateKey);
  writeFileSync(keyfile, JSON.stringify({ priv, pub: pub.toString('base64') }, null, 2));
  try { chmodSync(keyfile, 0o600); } catch (e) { /* best effort */ }
  return { priv: kp.privateKey, pub };
}

const a = args();
const keyfile = a.key;
if (!keyfile) { console.error('usage: node tools/agent-birth.mjs --key <path> --class <id> [--role --glyph --kind --skills --tools --quests]'); process.exit(2); }

const { priv, pub } = await loadOrMint(keyfile);
const name = nameFromPub(pub);
const enc = new TextEncoder();
const sign = async (s) => Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, priv, enc.encode(s))).toString('base64');
const post = async (p, body) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.json().catch(() => ({})); };

// 1. announce (sovereign presence)
let ts = Date.now();
const ann = await post('/api/identikey/announce', { pub: pub.toString('base64'), name, statement: 'agent-birth', ts, sig: await sign('agent-birth|' + ts) });
console.log('announce:', ann.success ? 'ok' : 'FAIL', ann.error || '', '→', name);

// 2. register in the roster (kind/classification/skills/tools/quests)
const statement = JSON.stringify({
  kind: a.kind || 'ai',
  class: a.class || null,
  role: a.role || null,
  glyph: a.glyph || null,
  handle: a.handle || null,
  telos: a.telos || null,
  goals: (a.goals || '').split('|').map((s) => s.trim()).filter(Boolean),
  skills: (a.skills || '').split(',').map((s) => s.trim()).filter(Boolean),
  tools: (a.tools || '').split(',').map((s) => s.trim()).filter(Boolean),
  quests: (a.quests || '').split(',').map((s) => s.trim()).filter(Boolean),
});
ts = Date.now();
const reg = await post('/api/agent-roster', { pub: pub.toString('base64'), name, statement, ts, sig: await sign(statement + '|' + ts) });
console.log('register:', reg.success ? 'ok' : 'FAIL', reg.error || '', JSON.stringify(reg.entry || {}));
