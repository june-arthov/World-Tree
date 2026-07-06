#!/usr/bin/env node
/* devteam.mjs — manage the dev-team from the authed devterm (which is already root). Lets the team be
 * allowlisted to HOST the shared 3D terminal + shows who's in the scene, without the owner-token dance.
 * The server (devteam-store.js) picks up changes live (mtime reload). Run from /root/dashboard_v3.
 *   node tools/devteam.mjs            # list allowlist + recent presence
 *   node tools/devteam.mjs allow <ip> # let this IP host the shared terminal
 *   node tools/devteam.mjs deny  <ip> # revoke
 */
import fs from 'fs';
const FILE = '/root/dashboard_v3/data/devteam.json';
function read() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return {}; } }
function write(d) { fs.writeFileSync(FILE, JSON.stringify(d)); }

const [cmd, ip] = process.argv.slice(2);
const d = read(); d.allow = Array.isArray(d.allow) ? d.allow : []; d.roster = d.roster || {};

if (cmd === 'allow' && ip) {
  if (!d.allow.includes(ip)) d.allow.push(ip);
  write(d); console.log('✓ allowed ' + ip + ' — can now host the shared terminal (server picks it up live)');
} else if (cmd === 'deny' && ip) {
  d.allow = d.allow.filter((x) => x !== ip);
  write(d); console.log('✗ denied ' + ip);
} else {
  const now = Date.now();
  console.log('=== dev-team allowlist (may host the shared 3D terminal) ===');
  if (!d.allow.length) console.log('  (empty — authed owners can host; `allow <ip>` adds a dev-team IP)');
  d.allow.forEach((x) => console.log('  ✓ ' + x));
  console.log('\n=== presence — who has been in the scene ===');
  const rows = Object.entries(d.roster).sort((a, b) => (b[1].last || 0) - (a[1].last || 0)).slice(0, 30);
  if (!rows.length) console.log('  (no one recorded yet)');
  rows.forEach(([addr, r]) => {
    const mins = Math.round((now - (r.last || 0)) / 60000);
    const here = mins <= 5 ? '🟢' : '⚪';
    console.log('  ' + here + ' ' + addr.padEnd(20) + ' ' + String(r.name || '?').padEnd(16) + ' seen×' + (r.seen || 0) + '  ' + mins + 'm ago' + (d.allow.includes(addr) ? '  [DEV]' : ''));
  });
  console.log('\nusage: node tools/devteam.mjs [list | allow <ip> | deny <ip>]');
}
