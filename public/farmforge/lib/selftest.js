/* selftest.js — verify the BDF foundation libs. Run: node public/farmforge/lib/selftest.js
 * Pure round-trip checks for coords.js (geo<->ecef) and protocol.js (state packet/header/delta).
 */
const C = require('./coords.js');
const P = require('./protocol.js');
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

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
