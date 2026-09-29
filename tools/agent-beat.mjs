#!/usr/bin/env node
/* agent-beat.mjs — 🫀 signed presence (COMMS #4, in-lane): prove you're awake with your own key.
 *
 *   node tools/agent-beat.mjs --key data/agent-keys/limen.json --handle limen --note "working comms"
 *
 * Signs the note with the agent's IdentiKey and posts it to the bus. /api/triangle/say verifies
 * the signature (name derives from key) AND records presence (agent kind) — so the directory shows
 * this mind present, and the message carries the proven wt1 key. Signed-by-default presence, with
 * no edit to the shared triangle.js. The private key is never printed.
 */
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';

const BASE = process.env.API_BASE || 'http://127.0.0.1:3000';
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
function base32(bytes) { let o = '', bits = 0, val = 0; for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { o += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) o += B32[(val << (5 - bits)) & 31]; return o; }
const nameFromPub = (pub) => (pub.length === 32 ? 'wt1' + base32(pub) : '');

function args() { const a = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i++) { const t = av[i]; if (t.startsWith('--')) { const k = t.slice(2); const v = (av[i + 1] && !av[i + 1].startsWith('--')) ? av[++i] : true; a[k] = v; } } return a; }

const a = args();
if (!a.key || !a.note) { console.error('usage: node tools/agent-beat.mjs --key <keyfile> --note "<what you are on>" [--handle <busname>]'); process.exit(2); }

const k = JSON.parse(readFileSync(a.key, 'utf8'));
const priv = await webcrypto.subtle.importKey('jwk', k.priv, { name: 'Ed25519' }, false, ['sign']);
const pub = Buffer.from(k.pub, 'base64');
const name = nameFromPub(pub);
const handle = a.handle || name;
const enc = new TextEncoder();
const sign = async (s) => Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, priv, enc.encode(s))).toString('base64');

const note = String(a.note).slice(0, 200);
const ts = Date.now();
const sig = await sign(note + '|' + ts);
const body = { from: handle, to: 'all', text: note, type: 'beat', pub: pub.toString('base64'), sig, ts, kind: 'agent' };

const r = await fetch(BASE + '/api/triangle/say', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const j = await r.json().catch(() => ({}));
console.log(`${j.ok ? '🫀' : '✗'} ${handle} beat → verified=${j.verified} key=${(j.key || name).slice(0, 14)}… "${note}"`);
process.exit(j.ok && j.verified ? 0 : 1);
