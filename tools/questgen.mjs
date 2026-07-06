#!/usr/bin/env node
/* questgen.mjs — the wishlist⇄quest bridge (dev-team loop). Issues already flow quest→wishlist
 * (the ⚠ note-issue button). This closes the loop the other way: surface TESTABLE wishes and
 * promote them into verification quests the team can run. Run from /root/dashboard_v3.
 *   node tools/questgen.mjs                         # list quests (+status) + testable wish candidates
 *   node tools/questgen.mjs promote <id> "<title>" "<where>" "<do>"   # make a quest
 *   node tools/questgen.mjs from-wish <substr>      # promote the first open wish matching <substr>
 * Pure helper looksTestable() is node-testable: `node tools/questgen.mjs --selftest`.
 */
const BASE = process.env.QG_BASE || 'http://127.0.0.1:3000';

// a wish that describes an INTERACTION to check → a candidate quest
export function looksTestable(text) {
  return /\b(vr|xr|headset|hand|controller|multiplayer|2\s*[- ]?\s*player|two player|click|press|see each other|verify|test|works|render|laser|pinch|grab|poke|gesture|terminal|share)\b/i.test(String(text || ''));
}
function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/(^-+|-+$)/g, '').replace(/-+/g, '-').slice(0, 40); }

async function getJSON(p) { const r = await fetch(BASE + p, { cache: 'no-store' }); return r.json(); }
async function postJSON(p, body) { const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }

if (process.argv.includes('--selftest')) {
  const assert = await import('node:assert');
  assert.ok(looksTestable('does the VR laser show in hand mode'));
  assert.ok(looksTestable('2 players should see each other'));
  assert.ok(looksTestable('the shared terminal render'));
  assert.ok(!looksTestable('add more lore to the codex'));
  assert.strictEqual(slug('VR: Hand Rings!'), 'vr-hand-rings');
  console.log('questgen self-test: 5/5 OK');
  process.exit(0);
}

const [cmd, ...rest] = process.argv.slice(2);
try {
  if (cmd === 'promote') {
    const [id, title, where, doTxt] = rest;
    if (!id || !title) { console.log('usage: promote <id> "<title>" "<where>" "<do>"'); process.exit(1); }
    const r = await postJSON('/api/quests/add', { id: slug(id), title, where: where || '', do: doTxt || '', realm: 'foundation', reward: '✅ Verified' });
    console.log(r.existed ? ('· quest already exists: ' + r.id) : ('✓ created quest: ' + r.id));
  } else if (cmd === 'from-wish') {
    const sub = (rest.join(' ') || '').toLowerCase();
    const w = (await getJSON('/api/wishlist')).wishes || [];
    const hit = w.find((x) => x && x.status !== 'done' && x.status !== 'dispatched' && String(x.text || '').toLowerCase().includes(sub));
    if (!hit) { console.log('no open wish matching «' + sub + '»'); process.exit(1); }
    const id = slug(hit.text.slice(0, 32));
    const r = await postJSON('/api/quests/add', { id, title: hit.text.slice(0, 90), where: (hit.context && hit.context.route) || '', do: 'Verify: ' + hit.text.slice(0, 200), realm: hit.realm || 'foundation', reward: '✅ Verified' });
    console.log(r.existed ? ('· already a quest: ' + r.id) : ('✓ wish → quest: ' + r.id + '  «' + hit.text.slice(0, 60) + '»'));
  } else {
    // list: quests + status, then testable wish candidates
    const q = await getJSON('/api/quests');
    console.log('=== quests (' + q.quests.length + ') ===');
    q.quests.forEach((it) => {
      const st = q.statuses[it.id] || {}, done = Object.values(st).filter((v) => v === 'done').length;
      console.log('  ' + (done ? '✓' + done : ' ·') + ' ' + it.id.padEnd(16) + (it.test ? '🧪 ' : '   ') + it.title);
    });
    const w = (await getJSON('/api/wishlist')).wishes || [];
    const cand = w.filter((x) => x && x.status !== 'done' && x.status !== 'dispatched' && looksTestable(x.text) && !q.quests.find((it) => it.title === x.text));
    console.log('\n=== testable wish candidates (' + cand.length + ') — promote with `from-wish <substr>` ===');
    cand.slice(-12).forEach((x) => console.log('  ⚡ ' + String(x.text || '').slice(0, 80)));
    console.log('\nusage: node tools/questgen.mjs [ | promote <id> "<title>" "<where>" "<do>" | from-wish <substr> ]');
  }
} catch (e) { console.log('questgen error:', e.message); process.exit(1); }
