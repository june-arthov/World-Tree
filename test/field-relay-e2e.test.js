// test-field-relay-e2e.js — walks the REAL scale-relay door over the live WS server
// forge client (world-tree-forge room) plants → server validates/persists/relays
// → field client (world-tree-field room) receives the shrine add. Then remove works.
const WebSocket = require('/root/dashboard_v3/node_modules/ws');
const assert = require('assert');

const URL = 'ws://127.0.0.1:3000';
const log = (...a) => console.log(...a);
const results = [];
function check(name, cond) { results.push([name, cond]); log((cond ? '  ✓ ' : '  ✗ ') + name); }

function client(name) {
  const ws = new WebSocket(URL);
  const inbox = [];
  const c = { ws, inbox, name, waits: [] };
  ws.on('message', (raw) => { try { const d = JSON.parse(raw); inbox.push(d); c.waits.forEach(w => w(d)); } catch (e) {} });
  c.send = (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
  c.waitFor = (pred, ms) => new Promise((res, rej) => {
    const hit = inbox.find(pred); if (hit) return res(hit);
    const t = setTimeout(() => rej(new Error(name + ' timeout')), ms || 20000);
    c.waits.push((d) => { if (pred(d)) { clearTimeout(t); res(d); } });
  });
  return c;
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  log('── connecting 3 clients: forge builder · field crew A · field crew B');
  const forge = client('forge');
  const fieldA = client('fieldA');
  const fieldB = client('fieldB');
  await sleep(600);

  log('── auth (guest worldtree) + join rooms');
  [forge, fieldA, fieldB].forEach(c => c.send({ type: 'auth', guest: true, password: 'worldtree' }));
  await sleep(400);
  forge.send({ type: 'join-room', slug: 'world-tree-forge', playerName: 'builderM', avatarConfig: {} });
  fieldA.send({ type: 'join-room', slug: 'world-tree-field', playerName: 'crewA', avatarConfig: {} });
  fieldB.send({ type: 'join-room', slug: 'world-tree-field', playerName: 'crewB', avatarConfig: {} });
  await sleep(800);

  check('forge in world-tree-forge', forge.inbox.some(d => d.type === 'room-joined'));
  check('fieldA in world-tree-field', fieldA.inbox.some(d => d.type === 'room-joined'));

  log('── THE PLANT: forge builder plants a component (geo: Bali anchor)');
  const comp = {
    id: 'fc-e2e-' + Date.now().toString(36),
    geo: { lat: -8.525464, lon: 115.256483, alt: 2 },
    od: { id: 'fc-e2e', kind: 'forgeobj', prim: 'cube', name: 'The Amber Key', color: '#e8d44d', p: [0, 3.2, 0], r: [0, 0, 0], s: [1, 1, 1], by: 'builderM' },
  };
  forge.send({ type: 'field-component', action: 'plant', comp });
  const seenA = await fieldA.waitFor(d => d.type === 'room-object-sync' && d.objectData && d.objectData.kind === 'fieldcomp' && d.objectData.comp && d.objectData.comp.id === comp.id, 6000).catch(() => null);
  const seenB = await fieldB.waitFor(d => d.type === 'room-object-sync' && d.objectData && d.objectData.kind === 'fieldcomp' && d.objectData.comp && d.objectData.comp.id === comp.id, 6000).catch(() => null);
  check('fieldA received shrine add', !!seenA);
  check('fieldB received shrine add', !!seenB);
  if (seenA) { check('comp payload intact (name+geo)', seenA.objectData.comp.od.name === 'The Amber Key' && Math.abs(seenA.objectData.comp.geo.lat + 8.525) < 0.01); }
  const ack = await forge.waitFor(d => d.type === 'field-component-ack' && d.ok, 5000).catch(() => null);
  check('forge got ack ok', !!ack);

  log('── persistence: the plant survives (fieldcomps.json on disk)');
  const fs = require('fs');
  const p = '/root/dashboard_v3/game-workspace/rooms/world-tree-field/fieldcomps.json';
  let persisted = null;
  for (let i = 0; i < 40 && !persisted; i++) { await sleep(400); try { const j = JSON.parse(fs.readFileSync(p, 'utf8')); if (j[comp.id]) persisted = j; } catch (e) {} }
  check('fieldcomps.json written', !!persisted && !!persisted[comp.id]);

  log('── validation gate: an oversized/invalid component is REFUSED');
  forge.send({ type: 'field-component', action: 'plant', comp: { id: 'fc-bad', geo: { lat: 999 }, od: { id: 'x' } } });
  const nack = await forge.waitFor(d => d.type === 'field-component-ack' && d.ok === false, 4000).catch(() => null);
  check('invalid plant refused (nack)', !!nack);

  log('── THE REMOVE: plant removed → both field crews get remove');
  forge.send({ type: 'field-component', action: 'remove', comp: { id: comp.id } });
  const rmA = await fieldA.waitFor(d => d.type === 'room-object-sync' && d.action === 'remove' && d.objectData.id === comp.id, 6000).catch(() => null);
  check('fieldA got shrine remove', !!rmA);

  log('');
  const pass = results.filter(r => r[1]).length;
  console.log(`SCALE-RELAY DOOR E2E: ${pass}/${results.length} PASS`);
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('E2E FAIL:', e.message); process.exit(1); });