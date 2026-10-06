// verify-seat2.js — compact verification; NEVER dump the JSON (read counts only)
const fs = require('fs');
const P = '/var/www/scenes/e806cf45/scene.glb.rigged';
const inspect = require('/root/dashboard_v3/server/services/model-inspect');
const st = fs.statSync(P);
const meta = inspect.inspectGLB(P, st.size);
if (!meta) { console.log('FAIL: inspectGLB returned null'); process.exit(1); }
console.log('inspectGLB ok: meshes=' + meta.meshes + ' triangles=' + meta.triangles);
// JSON reparse (quiet):
const buf = fs.readFileSync(P);
let off = 12, json = null;
while (off < buf.length) { const clen = buf.readUInt32LE(off), ct = buf.readUInt32LE(off + 4); if (ct === 0x4E4F534A) { json = JSON.parse(buf.slice(off + 8, off + 8 + clen).toString('utf8')); break; } off += 8 + clen; }
const added = json.nodes.slice(64, 67).map(n => n.name + '@' + JSON.stringify(n.translation));
console.log('injected nodes:', added.join(' | '));
console.log('scene roots include new nodes:', (json.scenes[0].nodes || []).includes(64) && (json.scenes[0].nodes || []).includes(66));
console.log('node count 64 ->', json.nodes.length);
process.exit(0);