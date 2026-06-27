/* selftest.js — verify the BDF foundation libs. Run: node public/farmforge/lib/selftest.js
 * Pure round-trip checks for coords.js (geo<->ecef) and protocol.js (state packet/header/delta).
 */
const C = require('./coords.js');
const P = require('./protocol.js');
const F = require('./field.js');
const CAM = require('./camera.js');
const NET = require('./net.js');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✓' : '✗') + ' ' + m); };

[[0,0,0],[51.4778,-0.0014,45],[-33.8688,151.2093,58],[78.2,15.6,1200],[-89.9,179.9,0]].forEach(([la,ln,h]) => {
  const e = C.geoToECEF(la,ln,h), g = C.ecefToGeo(e.x,e.y,e.z);
  const dLat = Math.abs(g.lat-la), dLng = Math.abs(((g.lng-ln+540)%360)-180), dAlt = Math.abs(g.alt-h);
  ok(dLat<1e-7 && dLng<1e-7 && dAlt<0.01, `coord roundtrip (${la},${ln},${h})`);
});
ok(C.chooseTileLevel(5)===20 && C.chooseTileLevel(500000)===0, 'tile level selection');
ok(Math.abs(C.tileSize(20)-38.2)<1, 'tile size @L20 ~38m');

const s = { lat:51.4778123, lng:-0.0014321, alt:45.5, quat:[0,0.7071,0,0.7071], vel:[1.2,-0.4,3.0], timestamp:1782380000>>>0, seq:42 };
const d = P.decodeState(P.encodeState(s));
ok(P.encodeState(s).byteLength===32, 'state packet = 32 bytes');
ok(Math.abs(d.lat-s.lat)<1e-6 && Math.abs(d.lng-s.lng)<1e-6, 'state lat/lng within 1cm');
ok(Math.abs(d.quat[1]-0.7071)<1e-3, 'state quat within quant');
ok(Math.abs(d.vel[0]-1.2)<0.01, 'state velocity within 1cm/s');
ok(d.seq===42, 'state seq preserved');
const h = P.decodeHeader(P.encodeHeader(P.MessageType.STATE_UPDATE,32,12345));
ok(h.type===0x01 && h.payloadSize===32 && h.lamport===12345, 'header roundtrip');
ok(P.shouldSend({lat:0,lng:0},null)===true, 'delta: first send');
ok(P.shouldSend({lat:0,lng:0,quat:[0,0,0,1]},{lat:0,lng:0,quat:[0,0,0,1]})===false, 'delta: still -> skip');
ok(P.shouldSend({lat:0,lng:0.0001,quat:[0,0,0,1]},{lat:0,lng:0,quat:[0,0,0,1]})===true, 'delta: moved -> send');

// ── field (§4) ──
const field = new F.TetrahexelField(7, 1.2);
ok(field.nodes.length === 7*7*7*8, 'field = grid^3 * 8 = 2744 tetrahexels');
ok(field.nodes.filter(n => n.sublattice === 1).length === 2744/2, 'two equal sublattices');
const near = field.findInRadius([0,0,0], 1.0);
ok(near.length > 0 && near.length < field.nodes.length, `findInRadius returns a subset (${near.length})`);
ok(field.findNearest([0,0,0], 5).length === 5, 'findNearest count');
// synthetic 8x8 image: left half red, right half blue
const W=8,H=8,data=new Uint8Array(W*H*4);
for (let y=0;y<H;y++) for (let x=0;x<W;x++){ const o=(y*W+x)*4; data[o]=x<4?255:0; data[o+2]=x<4?0:255; data[o+3]=255; }
field.projectImage({width:W,height:H,data}, 0, field.half*2, 2.0);
const lit = field.nodes.filter(n => n.awareness > 0.001);
ok(lit.length > 0, `projectImage lit ${lit.length} nodes (BLOOM)`);
ok(lit.some(n => n.emissive[0] > 0.5) && lit.some(n => n.emissive[2] > 0.5), 'projection carried red AND blue regions');
const gs = field.toGaussianSplatFormat();
ok(gs.count === lit.length && gs.positions.length === lit.length*3, 'gaussian export matches active count');
field.clear();
ok(field.nodes.every(n => n.awareness === 0), 'clear() returns field to dormant');
ok(F.morton3(1,2,3) === F.morton3(1,2,3) && F.morton3(1,0,0) !== F.morton3(0,1,0), 'morton deterministic + axis-distinct');

// ── unified camera (mode ladder + orbit math) ──
ok(CAM.pickMode(50000) === 'orbit', 'camera: high altitude -> orbit');
ok(CAM.pickMode(50) === 'fly', 'camera: mid altitude -> fly');
ok(CAM.pickMode(2) === 'walk', 'camera: near ground -> walk');
const op = CAM.orbitPosition([0,0,0], 0, 0, 10);
ok(Math.abs(op[2]-10) < 1e-9 && Math.abs(op[0]) < 1e-9, 'camera: orbit yaw0 sits on +Z');
const v = CAM.flyVelocity([0,0,0], 0, 0, {f:true}, 10, 0.1);
ok(v[2] < 0, 'camera: forward fly moves -Z');
ok(Math.abs(CAM.damp(0, 10, 5, 0.1) - 3.93) < 0.2, 'camera: damp eases toward target');

// ── net contract (regression guard for the 2026-06-26 invisible-peers bug) ──
// These synthetic messages mirror server/ws/handler.js EXACTLY. If the server or a surface
// diverges from the field names, these fail loudly.
ok(NET.parse({type:'room-joined', yourId:'42', players:[{id:'7',name:'Mark'}]}).self === '42', 'net: room-joined -> self=yourId');
ok(NET.parse({type:'room-joined', yourId:'42', players:[{id:'7'}]}).players.length === 1, 'net: room-joined -> players list');
ok(NET.parse({type:'player-join', player:{id:'7',name:'Mark'}}).id === '7', 'net: player-join -> id=player.id (NOT d.id)');
ok(NET.parse({type:'player-leave', playerId:'7'}).id === '7', 'net: player-leave -> id=playerId');
const mv = NET.parse({type:'player-move', playerId:'7', position:{x:1}, animState:'farmforge', xr:{p:0.2}});
ok(mv.kind==='move' && mv.id==='7' && mv.animState==='farmforge' && mv.xr.p===0.2, 'net: player-move -> id=playerId + animState + xr');
ok(NET.buildMove({position:{x:1},rotation:{y:2},animState:'farmforge',xr:{p:1}}).type==='player-move', 'net: buildMove shape');
ok(NET.buildAuth(null).guest===true && NET.buildAuth('tok').token==='tok', 'net: buildAuth guest/token');
// collaboration verbs (chat + object-sync + claim/release) — surfaced 2026-06-26
const ch = NET.parse({type:'room-chat', playerId:'7', playerName:'Mark', text:'hi', timestamp:'t'});
ok(ch.kind==='chat' && ch.id==='7' && ch.name==='Mark' && ch.text==='hi', 'net: room-chat -> chat{id,name,text}');
const obj = NET.parse({type:'room-object-sync', action:'add', objectData:{id:'b1'}, seq:3, playerId:'7'});
ok(obj.kind==='object' && obj.action==='add' && obj.objectData.id==='b1' && obj.id==='7', 'net: room-object-sync -> object{action,objectData,id}');
ok(NET.parse({type:'room-object-claim', uuid:'b1', playerId:'7'}).kind==='claim', 'net: room-object-claim -> claim');
ok(NET.parse({type:'room-object-release', uuid:'b1', playerId:'7'}).kind==='release', 'net: room-object-release -> release');
ok(NET.buildChat('yo').type==='room-chat' && NET.buildObjectSync('add',{id:'b1'}).type==='room-object-sync', 'net: buildChat/buildObjectSync shape');
ok(NET.buildClaim('b1').type==='room-object-claim' && NET.buildRelease('b1').type==='room-object-release', 'net: buildClaim/buildRelease shape');
const em = NET.parse({type:'player-emote', playerId:'7', emoteId:'tada'});
ok(em.kind==='emote' && em.id==='7' && em.emote==='tada', 'net: player-emote -> emote{id,emote}');
ok(NET.buildEmote('tada').type==='player-emote' && NET.buildEmote('tada').emoteId==='tada', 'net: buildEmote shape');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
