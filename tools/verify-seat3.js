// verify-seat3.js — QUIET verification (no JSON dumps, exit codes only, 6 lines of output)
const fs = require('fs');
const P = '/var/www/scenes/e806cf45/scene.glb.rigged';
const inspect = require('/root/dashboard_v3/server/services/model-inspect');
const st = fs.statSync(P);
const meta = inspect.inspectGLB(P, st.size);
if (!meta) { console.log('RESULT: parse FAIL'); process.exit(1); }
console.log('RESULT: parse OK  meshes=' + meta.meshes + '  triangles=' + meta.triangles);
// quiet JSON read
const buf = fs.readFileSync(P);
let off = 12, json = null;
while (off < buf.length) { const clen = buf.readUInt32LE(off), ct = buf.readUInt32LE(off + 4); if (ct === 0x4E4F534A) { json = JSON.parse(buf.slice(off + 8, off + 8 + clen).toString('utf8')); break; } off += 8 + clen; }
const names = json.nodes.slice(64, 67).map(n => n.name).join(',');
console.log('RESULT: nodes=' + json.nodes.length + ' injected=' + names);
console.log('RESULT: rootsIncludeRig=' + (json.scenes[0].nodes || []).includes(64) && (json.scenes[0].nodes || []).includes(66));
console.log('RESULT: meshesUnchanged=' + (meta.meshes === 46));
process.exit(meta.meshes === 46 && names === 'SEAT_P,EYES_P,FACE_P' ? 0 : 1);