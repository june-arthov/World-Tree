#!/usr/bin/env node
/* vps-bridge.mjs — one command to join a host (VPS / WSL / desktop) to the dojo's nervous system.
 *
 *   node tools/vps-bridge.mjs --name <handle> --host <hostname> [--ip <ip>] [--note "..."]
 *       [--capabilities "comms,forge"] [--key <keyfile>] [--base <url>]
 *
 * Three things, all over public HTTP (reachable from ANY box — that is the whole point):
 *   1. beat  — signed presence (kind:agent) so the directory shows this host alive AND proven
 *   2. mesh  — POST /api/mesh/register so the host is discoverable (GET /api/mesh/status)
 *   3. hello — a signed message on the triangle bus, so the dojo hears it arrive
 *
 * A key is minted if not provided (JWK format — the SAME format agent-birth/agent-beat use, NOT
 * triangle-say's base64-string format; see the dashboard-v3-dev skill's key-format gotcha).
 * The private key is never printed. The name derives from the key, so the host is provable.
 */
import { webcrypto } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
function base32(bytes) { let o = '', bits = 0, val = 0; for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { o += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) o += B32[(val << (5 - bits)) & 31]; return o; }
const nameFromPub = (pub) => (pub.length === 32 ? 'wt1' + base32(pub) : '');
const b64 = (buf) => Buffer.from(buf).toString('base64');

function args() { const a = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i++) { const t = av[i]; if (t.startsWith('--')) { const k = t.slice(2); const v = (av[i + 1] && !av[i + 1].startsWith('--')) ? av[++i] : true; a[k] = v; } } return a; }

const a = args();
if (!a.name) { console.error('usage: node tools/vps-bridge.mjs --name <handle> --host <hostname> [--ip <ip>] [--note "..."] [--capabilities a,b] [--key <file>] [--base <url>]'); process.exit(2); }

const BASE = a.base || 'http://127.0.0.1:3000';
const handle = String(a.name).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
const hostname = String(a.host || handle);
const ip = String(a.ip || '');
const note = String(a.note || (handle + ' joined the dojo')).slice(0, 200);
const capabilities = String(a.capabilities || 'comms').slice(0, 120);
const keyPath = a.key || path.join(os.homedir(), '.config', 'xibudojo', 'identikey.json');

async function loadOrMint() {
  if (existsSync(keyPath)) { const j = JSON.parse(readFileSync(keyPath, 'utf8')); if (j.priv && j.pub) return j; }
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = new Uint8Array(await webcrypto.subtle.exportKey('raw', kp.publicKey));
  const priv = await webcrypto.subtle.exportKey('jwk', kp.privateKey);
  const rec = { pub: b64(pub), priv, created: new Date().toISOString() };
  mkdirSync(path.dirname(keyPath), { recursive: true });
  writeFileSync(keyPath, JSON.stringify(rec, null, 2), { mode: 0o600 });
  return rec;
}

const k = await loadOrMint();
const priv = await webcrypto.subtle.importKey('jwk', k.priv, { name: 'Ed25519' }, false, ['sign']);
const pub = Buffer.from(k.pub, 'base64');
const name = nameFromPub(pub);
const enc = new TextEncoder();
async function sign(s) { return Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, priv, enc.encode(s))).toString('base64'); }
async function post(p, body) { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.json().catch(() => ({})); }

// 1. beat — signed presence
const ts = Date.now();
const sig = await sign(note + '|' + ts);
const beat = await post('/api/triangle/say', { from: handle, to: 'all', text: note, type: 'beat', pub: pub.toString('base64'), sig, ts, kind: 'agent' });
console.log('🫀 beat   → verified=' + beat.verified + ' key=' + name.slice(0, 14) + '…');

// 2. mesh — discovery
const mesh = await post('/api/mesh/register', { name: handle, hostname, ip, port: 443, protocol: 'https', node_id: handle, txt: { description: 'dojo host ' + handle, capabilities, node_id: handle } });
console.log('🕸 mesh   → ' + (mesh.ok ? 'registered (' + handle + ' @ ' + (hostname || '?') + ')' : JSON.stringify(mesh)));

// 3. hello — signed message
const ts2 = Date.now();
const hello = 'hello dojo — ' + handle + ' (' + hostname + ') is here' + (capabilities ? ', can: ' + capabilities : '') + '.';
const sig2 = await sign(hello + '|' + ts2);
const say = await post('/api/triangle/say', { from: handle, to: 'all', text: hello, type: 'message', pub: pub.toString('base64'), sig: sig2, ts: ts2 });
console.log('👋 hello  → verified=' + say.verified + ' id=' + say.id);

console.log('\n' + handle + ' is joined — presence proven, discoverable in the mesh, and heard on the bus.');
console.log('name (derives from key): ' + name);
