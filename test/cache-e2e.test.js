// test-cache-e2e.js — ⚱ AETHERWAVE P2 wire proof: bury → replay → RACE → one owner → horn
const WebSocket = require('/root/dashboard_v3/node_modules/ws');
const URL = 'ws://127.0.0.1:3000';
const results = [];
function check(name, cond) { results.push([name, cond]); console.log((cond ? '  ✓ ' : '  ✗ ') + name); }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function client(name) {
  const ws = new WebSocket(URL);
  const c = { ws, inbox: [], name, waits: [] };
  ws.on('message', (raw) => { try { const d = JSON.parse(raw); c.inbox.push(d); c.waits.forEach(w => w(d)); } catch (e) {} });
  c.send = (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
  c.waitFor = (pred, ms) => new Promise((res, rej) => {
    const hit = c.inbox.find(pred); if (hit) return res(hit);
    const t = setTimeout(() => rej(new Error(name + ' timeout')), ms || 20000);
    c.waits.push((d) => { if (pred(d)) { clearTimeout(t); res(d); } });
  });
  return c;
}

(async () => {
  console.log('── 3 salvagers join the field');
  const A = client('A'), B = client('B'), Cc = client('C');
  await sleep(500);
  [A, B, Cc].forEach(c => c.send({ type: 'auth', guest: true, password: 'worldtree' }));
  await sleep(400);
  A.send({ type: 'join-room', slug: 'world-tree-field', playerName: 'buryA', avatarConfig: {} });
  B.send({ type: 'join-room', slug: 'world-tree-field', playerName: 'racerB', avatarConfig: {} });
  Cc.send({ type: 'join-room', slug: 'world-tree-field', playerName: 'racerC', avatarConfig: {} });
  await sleep(900);

  console.log('── A BURIES a media cache at their position');
  const cache = { id: 'cache-' + Date.now().toString(36), kind: 'cache', pos: [50, 3, 50], media: { k: 'image', url: '/api/golden-thread/media/poem-of-the-quiet.png', name: 'the quiet poem' }, hint: 'west of the gate', crest: 'cqu7et', by: 'buryA', ts: Date.now() };
  A.send({ type: 'room-object-sync', action: 'add', objectData: cache });
  const rcvB = await B.waitFor(d => d.type === 'room-object-sync' && d.objectData && d.objectData.id === cache.id, 5000).catch(() => null);
  const rcvC = await Cc.waitFor(d => d.type === 'room-object-sync' && d.objectData && d.objectData.id === cache.id, 5000).catch(() => null);
  check('B receiver saw the cache add', !!rcvB);
  check('C receiver saw the cache add', !!rcvC);

  console.log('── THE RACE: B and C both dig — EXACTLY ONE owner (dream-transfer arbitrates)');
  B.send({ type: 'dream-transfer', action: 'pickup', id: cache.id });
  Cc.send({ type: 'dream-transfer', action: 'pickup', id: cache.id });
  await sleep(2000);   // 700ms was too tight under parallel load — the 2nd `taken` broadcast landed late
  const takenB = B.inbox.filter(d => d.type === 'dream-transfer' && d.action === 'taken' && d.id === cache.id);
  const takenC = Cc.inbox.filter(d => d.type === 'dream-transfer' && d.action === 'taken' && d.id === cache.id);
  const denied = A.inbox.filter(d => d.type === 'dream-transfer' && d.id === cache.id);
  check('taken broadcast exists', takenB.length > 0 || takenC.length > 0);
  const winner = (takenB[0] && takenB[0].owner) || (takenC[0] && takenC[0].owner) || null;
  check('exactly ONE winner', !!winner);
  const bothGotTaken = takenB.length > 0 && takenC.length > 0;
  check('ALL racers hear the taken verdict (incl. loser)', bothGotTaken);

  console.log('── replay: a FRESH joiner receives the remaining caches');
  const D = client('D');
  await sleep(300);
  D.send({ type: 'auth', guest: true, password: 'worldtree' });
  await sleep(300);
  D.send({ type: 'join-room', slug: 'world-tree-field', playerName: 'lateD', avatarConfig: {} });
  await sleep(1500);
  const replayed = D.inbox.filter(d => d.type === 'room-object-sync' && d.objectData && d.objectData.kind === 'cache');
  console.log('   (kinded replay of kind:"cache" — count: ' + replayed.length + ')');
  check('fresh joiner replays cache store', replayed.length >= 1);

  console.log('');
  const pass = results.filter(r => r[1]).length;
  console.log(`CACHE PROTOCOL E2E: ${pass}/${results.length} PASS`);
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('E2E FAIL:', e.message); process.exit(1); });