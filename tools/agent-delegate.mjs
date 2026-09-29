#!/usr/bin/env node
/* agent-delegate.mjs — 🫱 signed delegation (the command spine): one agent grants a scope to another.
 *
 *   node tools/agent-delegate.mjs --key data/agent-keys/ava.json --agent wt1... --scope quest --grants folder-tree,grow-seed
 *
 * Loads the principal's IdentiKey, signs a scoped grant, and POSTs it to /api/delegation/bind.
 * scope:quest = hand a quest · scope:hand = delegate a hand · scope:gate = name a gate protector.
 * One primitive, the whole command hierarchy. Private key never printed.
 */
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';

const BASE = process.env.API_BASE || 'http://127.0.0.1:3000';
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
function base32(bytes) { let o = '', bits = 0, val = 0; for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { o += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) o += B32[(val << (5 - bits)) & 31]; return o; }
const nameFromPub = (pub) => (pub.length === 32 ? 'wt1' + base32(pub) : '');

function args() { const a = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i++) { const t = av[i]; if (t.startsWith('--')) { const k = t.slice(2); const v = (av[i + 1] && !av[i + 1].startsWith('--')) ? av[++i] : true; a[k] = v; } } return a; }

const a = args();
if (!a.key || !a.agent || !a.scope) { console.error('usage: node tools/agent-delegate.mjs --key <principal keyfile> --agent <wt1> --scope <id> [--grants a,b,c]'); process.exit(2); }

const k = JSON.parse(readFileSync(a.key, 'utf8'));
const priv = await webcrypto.subtle.importKey('jwk', k.priv, { name: 'Ed25519' }, false, ['sign']);
const pub = Buffer.from(k.pub, 'base64');
const name = nameFromPub(pub);
const enc = new TextEncoder();
const sign = async (s) => Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, priv, enc.encode(s))).toString('base64');

const statement = JSON.stringify({ agent: String(a.agent).slice(0, 64), scope: String(a.scope).replace(/[^a-z0-9_-]/g, '').slice(0, 40), grants: (a.grants || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 24) });
const ts = Date.now();
const sig = await sign(statement + '|' + ts);
const body = { pub: pub.toString('base64'), name, statement, ts, sig };

const r = await fetch(BASE + '/api/delegation/bind', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const j = await r.json().catch(() => ({}));
console.log(`${j.success ? '🫱' : '✗'} ${name.slice(0, 12)}… → ${a.agent.slice(0, 12)}… scope=${a.scope} grants=[${(a.grants || '')}] ${j.success ? 'bound' : (j.error || 'failed')}`);
process.exit(j.success ? 0 : 1);
