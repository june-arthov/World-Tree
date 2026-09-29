#!/usr/bin/env node
// tree-weave.mjs — closes the self-upgrading loop: Alethia's promote beat.
//
// Percy's sweep (tools/percy-sweep.js) PLANTED wishes; this fires POST /api/alethia/promote
// (counsel-driven, merge-aware) so those wishes don't sit pending — they get ROUTED to their
// doers: tagged for an agent's pickup, or minted as a quest on the board. That completes the
// cycle the master asked for:
//   scout sees (vision) → tree routes (this beat) → doer builds → baton VERIFYs (different hand)
//   → Alethia seals.
//
// Bounded: promote caps wishes at 3/call, the baton never lets a hand verify its own build, and
// this beat is a trigger with a kill-switch (TREE_WEAVE=off), not a runaway. No seed is spent —
// the seed-bearing Rite stays the deliberate manual ceremony; this is the quiet auto-route.
//
//   node tools/tree-weave.mjs            # one weave
//   TREE_WEAVE=off node ...              # kill-switch (env)
'use strict';
import http from 'node:http';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { signBeat } = require('../server/services/council-sign.js');   // alethia signs her own beat (kind=agent)

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

function post(pathname, body) {
  return new Promise((resolve) => {
    const data = Buffer.from(JSON.stringify(body || {}));
    const q = http.request({ host: '127.0.0.1', port: 3000, path: pathname, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }, timeout: 120000 },
      (res) => { let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { resolve(null); } }); });
    q.on('error', () => resolve(null)); q.on('timeout', () => { q.destroy(); resolve(null); });
    q.write(data); q.end();
  });
}
function get(pathname) {
  return new Promise((resolve) => {
    http.get('http://127.0.0.1:3000' + pathname, (res) => { let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => resolve(d)); }).on('error', () => resolve(''));
  });
}

async function main() {
  if (process.env.TREE_WEAVE === 'off') { console.log('[tree-weave] kill-switch (TREE_WEAVE=off)'); return; }

  // health gate — never weave a dead tree
  const health = await get('/api/health');
  if (!/200|healthy/i.test(health) && health.length && !health.includes('ok')) {
    console.log('[tree-weave] server unhealthy — skipping'); return;
  }

  // ✶ Alethia signs her own presence — the weave beat is HER, alive and routing (kind=agent, signed)
  try { const sb = await signBeat('alethia', 'Alethia weave beat — auto-routing the now-list'); await post('/api/triangle/beat', sb); } catch (e) {}

  const r = await post('/api/alethia/promote', {});
  if (!r || r.ok === false) { console.log('[tree-weave] nothing woven: ' + ((r && r.error) || 'no structured counsel')); return; }

  const promoted = r.promoted || [];
  const merged = r.merged || [];
  const skipped = r.skipped || [];
  console.log(`[tree-weave] promoted ${promoted.length} · merged ${merged.length} · skipped ${skipped.length}`);
  promoted.forEach((p) => console.log(`  → ${p.kind} · ${p.doer} · ${p.questId || '(agent-tagged)'} · ${p.id}`));
  merged.forEach((m) => console.log(`  ⇄ merged ${m.id} → ${m.into}`));

  // log the weave to the shared crew feed so the tribe sees what got routed (best-effort)
  await post('/api/rnd/log', { agent: 'alethia', area: 'wishing-tree', kind: 'log',
    what: `weave beat — ${promoted.length} thread(s) routed to doers, ${merged.length} merged, ${skipped.length} skipped` });
}

main().catch((e) => { console.error('[tree-weave]', e.message); process.exit(1); });
