#!/usr/bin/env node
/* comm-tests.js — the COMMUNICATION CORNERSTONE: every multiplayer round-trip we proved,
 * combined into one repeatable test loop (was scattered throwaway harnesses). Run it against
 * a live server before/after touching the WS contract or any scape. This is the "stack of dev
 * cornerstones of communication test loops" made stable.
 *
 *   node tools/comm-tests.js            (defaults to ws://127.0.0.1:3000)
 *   WT_HOST=ws://127.0.0.1:3000 node tools/comm-tests.js
 *
 * Covers: auth+join · chat · object-sync add/remove · follow · summon · ready-check ·
 * online beacon · 8+ capacity (same IP). Exit 0 = all green.
 */
const WebSocket = require(require('path').join(__dirname, '..', 'node_modules', 'ws'));
const WS = process.env.WT_HOST || 'ws://127.0.0.1:3000';
const HTTP = WS.replace(/^ws/, 'http');
const ROOM = 'world-tree-dojo';
const Z = String.fromCharCode(0x2063);
const FOLLOW = Z+'wtfollow'+Z, SUMMON = Z+'wtsummon'+Z, READYCK = Z+'wtreadyck'+Z, READY = Z+'wtready'+Z;

function client(name){
  return new Promise((res, rej) => {
    const ws = new WebSocket(WS); const got = [];
    const to = setTimeout(() => rej(new Error('join timeout: ' + name)), 5000);
    ws.on('message', d => { try { got.push(JSON.parse(d)); } catch(e){} });
    ws.on('error', rej);
    ws.on('open', () => ws.send(JSON.stringify({ type:'auth', guest:true, password:'worldtree' })));
    let joined = false;
    ws.on('message', function once(d){ const m = JSON.parse(d);
      if (m.type==='init' || m.type==='auth-ok'){ ws.send(JSON.stringify({ type:'join-room', slug:ROOM, playerName:name, avatarConfig:{} })); }
      else if (m.type==='room-joined' && !joined){ joined = true; ws.off('message', once); clearTimeout(to); res({ ws, got, id:m.yourId, send:(o)=>ws.send(JSON.stringify(o)), chat:(t)=>ws.send(JSON.stringify({type:'room-chat',text:t})) }); }
    });
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const has = (arr, fn) => arr.some(fn);

const TESTS = [
  ['auth + join + room-joined', async () => { const a = await client('A'); a.ws.close(); return !!a.id; }],
  ['chat round-trip', async () => {
    const a = await client('A'), b = await client('B'); await sleep(300); b.got.length=0;
    a.chat('hello world-tree'); await sleep(300);
    const ok = has(b.got, m => m.type==='room-chat' && m.text==='hello world-tree' && m.playerName==='A' && m.playerId);
    a.ws.close(); b.ws.close(); return ok;
  }],
  ['object-sync add + remove', async () => {
    const a = await client('A'), b = await client('B'); await sleep(300); b.got.length=0;
    a.send({type:'room-object-sync',action:'add',objectData:{scape:'commtest',id:'skynode-x',kind:'skynode',nid:'x',pos:[1,2,3]}});
    a.send({type:'room-object-sync',action:'remove',objectData:{scape:'commtest',id:'skynode-x',kind:'skynode'}});
    await sleep(300);
    const ok = has(b.got, m => m.type==='room-object-sync' && m.action==='add' && m.objectData.id==='skynode-x' && m.playerId)
            && has(b.got, m => m.type==='room-object-sync' && m.action==='remove');
    a.ws.close(); b.ws.close(); return ok;
  }],
  ['object-sync update (edit gizmo)', async () => {
    const a = await client('A'), b = await client('B'); await sleep(300); b.got.length=0;
    a.send({type:'room-object-sync',action:'update',objectData:{scape:'commtest',id:'skynode-1',kind:'skynode',pos:[2,3,1],rot:[0,1.5,0],scale:1.5}});
    await sleep(300);
    const ok = has(b.got, m => m.type==='room-object-sync' && m.action==='update' && m.objectData.scale===1.5 && m.playerId);
    a.ws.close(); b.ws.close(); return ok;
  }],
  ['follow (channel-surf / enter-together)', async () => {
    const a = await client('A'), b = await client('B'); await sleep(300); b.got.length=0;
    a.chat(FOLLOW + JSON.stringify({url:'/farm',scape:'farmforge',name:'A'})); await sleep(300);
    const ok = has(b.got, m => m.type==='room-chat' && m.text && m.text.indexOf(FOLLOW)===0);
    a.ws.close(); b.ws.close(); return ok;
  }],
  ['summon (assemble rally)', async () => {
    const a = await client('A'), b = await client('B'); await sleep(300); b.got.length=0;
    a.chat(SUMMON + JSON.stringify({name:'A',scape:'lobby'})); await sleep(300);
    const ok = has(b.got, m => m.type==='room-chat' && m.text && m.text.indexOf(SUMMON)===0);
    a.ws.close(); b.ws.close(); return ok;
  }],
  ['ready-check + tally', async () => {
    const a = await client('A'), b = await client('B'); await sleep(300); a.got.length=0; b.got.length=0;
    a.chat(READYCK + JSON.stringify({name:'A'})); await sleep(150);
    b.chat(READY + JSON.stringify({name:'B'})); await sleep(300);
    const ok = has(b.got, m => m.type==='room-chat' && m.text && m.text.indexOf(READYCK)===0)
            && has(a.got, m => m.type==='room-chat' && m.text && m.text.indexOf(READY)===0);
    a.ws.close(); b.ws.close(); return ok;
  }],
  ['online beacon (who\'s online)', async () => {
    const a = await client('Mark'), b = await client('Fred'); await sleep(300);
    const j = await fetch(HTTP + '/api/public/online').then(r => r.json());
    const ok = j.inWorld >= 2 && j.names.includes('Mark') && j.names.includes('Fred');
    a.ws.close(); b.ws.close(); return ok;
  }],
  ['8+ capacity (9 sockets, one IP)', async () => {
    const cs = []; for (let i=0;i<9;i++){ try { cs.push(await client('cap'+i)); } catch(e){} }
    const ok = cs.length >= 8; cs.forEach(c => c.ws.close()); return ok;
  }],
];

(async () => {
  console.log('🔌 comm-tests against ' + WS + '\n');
  let pass = 0, fail = 0;
  for (const [name, fn] of TESTS){
    try { const ok = await fn(); console.log((ok?'  ✅':'  ❌') + ' ' + name); ok ? pass++ : fail++; }
    catch (e){ console.log('  ❌ ' + name + '  (' + e.message + ')'); fail++; }
    await sleep(120);
  }
  console.log('\n' + pass + '/' + (pass+fail) + ' communication cornerstones green');
  process.exit(fail ? 1 : 0);
})();
