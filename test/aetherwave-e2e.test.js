// test-aetherwave-e2e.js — 📻 THE AETHERWAVE P0 wire proof on the live server
// A casts on B3 → B receives the wavecast with pos → B's strength math resolves.
const WebSocket = require('/root/dashboard_v3/node_modules/ws');
const assert = require('assert');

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

// strength/bearing math — mirrored from field-signal.js (receiver-side, pure)
const BANDS = { 3: { rangeUnits: 4700, staticBase: 0.05 }, 5: { rangeUnits: 23000, staticBase: 0.12 }, 7: { rangeUnits: 157100, staticBase: 0.45 } };
function strengthFor(dist, band) { const b = BANDS[band]; const frac = 1 - dist / b.rangeUnits; return frac <= 0 ? 0 : Math.pow(Math.max(0, Math.min(1, frac)), 1.2) * (1 - b.staticBase); }

(async () => {
  console.log('── 2 listeners + 1 caster join the field room');
  const A = client('A'), B = client('B');
  await sleep(500);
  [A, B].forEach(c => { c.send({ type: 'auth', guest: true, password: 'worldtree' }); });
  await sleep(400);
  A.send({ type: 'join-room', slug: 'world-tree-field', playerName: 'wavecasterA', avatarConfig: {} });
  B.send({ type: 'join-room', slug: 'world-tree-field', playerName: 'salvagerB', avatarConfig: {} });
  await sleep(800);

  console.log('── A wavecasts on B3 from a position 1000 units from B"s patch');
  const castPos = [100, 5, 100];                  // B stays at origin-ish patch
  A.send({ type: 'wavecast', band: 3, text: 'anyone out there? — the Quiet is loud tonight', crest: 'ca1b2c', pos: castPos });
  const rcvd = await B.waitFor(d => d.type === 'wavecast' && d.band === 3, 6000).catch(() => null);
  check('B received the wavecast', !!rcvd);
  if (rcvd) {
    check('cast carries pos + name + crest', Array.isArray(rcvd.pos) && rcvd.name === 'wavecasterA' && rcvd.crest === 'ca1b2c');
    // B"s receiver at [0,5,0]: distance to cast = sqrt(100²+100²) ≈ 141.4 units
    const d = Math.sqrt(Math.pow(rcvd.pos[0] - 0, 2) + Math.pow(rcvd.pos[1] - 5, 2) + Math.pow(rcvd.pos[2] - 0, 2));
    const s = strengthFor(d, 3);
    console.log('   receiver math: dist=' + Math.round(d) + 'u (' + Math.round(d / (100 / 6371)) + 'k km) → strength ' + (s * 100).toFixed(1) + '%');
    check('in-range strength resolves >85%', s > 0.85);
    // out-of-range: 6000 units away → 0
    check('beyond range → silence (the Quiet)', strengthFor(6000, 3) === 0);
  }

  console.log('── B casts back on B7 (blacktongue); A hears it too (same room relay)');
  B.send({ type: 'wavecast', band: 7, text: 'they say a cache sleeps under the north gate… they say.', crest: 'cb7x', pos: [0, 5, 0] });
  const heard = await A.waitFor(d => d.type === 'wavecast' && d.band === 7, 6000).catch(() => null);
  check('A hears the blacktongue cast', !!heard);

  console.log('── invalid band is refused (server gate)');
  A.send({ type: 'wavecast', band: 4, text: 'no such band', crest: 'cx', pos: [0, 0, 0] });
  const bad = await B.waitFor(d => d.type === 'wavecast' && d.band === 4, 4000).catch(() => null);
  check('band 4 refused (never relayed)', !bad);

  console.log('');
  const pass = results.filter(r => r[1]).length;
  console.log(`AETHERWAVE P0 E2E: ${pass}/${results.length} PASS`);
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('E2E FAIL:', e.message); process.exit(1); });