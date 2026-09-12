// triposplat-worker — the B/C self-host contract, end-to-end without PyTorch.
// Spawns the real worker (tools/triposplat-worker.js) pointed at a FAKE infer
// command that writes a minimal .ply; asserts the worker's HTTP contract
// (health, auth-less generate, base64 .ply out, count parse).
const { test } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');

const ROOT = path.join(__dirname, '..');

function freePort() {
  return new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
}

// fake infer: writes a minimal ASCII 3DGS .ply (3 vertices) to --out-dir, prints a JSON count line
const FAKE_INFER = `const fs=require('fs');const a=process.argv;
let dir='',fmt='ply';for(let i=0;i<a.length;i++){if(a[i]==='--out-dir')dir=a[i+1];if(a[i]==='--output-format')fmt=a[i+1];}
const props=['x','y','z','f_dc_0','f_dc_1','f_dc_2','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3'];
const head='ply\\nformat ascii 1.0\\ncomment worldtree_sizeM 0.0\\nelement vertex 3\\n'+props.map(p=>'property float '+p).join('\\n')+'\\nend_header\\n';
const body=Array.from({length:3},()=>'0 0 0 1 1 1 0.5 0.01 0.01 0.01 1 0 0 0').join('\\n')+'\\n';
const name=fmt==='splat'?'out.splat':'out.ply';
fs.writeFileSync(require('path').join(dir,name),head+body);
console.log(JSON.stringify({ok:true,count:3,format:fmt}));`;

function waitFor(url, ms) {
  const t0 = Date.now();
  return new Promise((res, rej) => {
    (function poll() {
      const r = require('http').get(url, (resp) => { resp.resume(); res(resp.statusCode); }).on('error', () => {
        if (Date.now() - t0 > ms) return rej(new Error('worker never came up'));
        setTimeout(poll, 150);
      });
    })();
  });
}

test('worker speaks the B/C contract (health + generate -> ply_base64)', { timeout: 20000 }, async () => {
  const fakePath = path.join(os.tmpdir(), 'fake-infer-' + Date.now() + '.js');
  fs.writeFileSync(fakePath, FAKE_INFER);
  const port = await freePort();
  const env = {
    ...process.env,
    TRIPOSPLAT_WORKER_PORT: String(port),
    TRIPOSPLAT_WORKER_TOKEN: '',
    TRIPOSPLAT_INFER_CMD: 'node ' + fakePath,
  };
  const child = spawn('node', [path.join(ROOT, 'tools', 'triposplat-worker.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const base = 'http://127.0.0.1:' + port;
  try {
    const hc = await waitFor(base + '/health', 8000);
    assert.strictEqual(hc, 200);

    const fakePng = Buffer.alloc(128, 7);   // 128 non-empty bytes — enough to pass the <64 gate
    const res = await fetch(base + '/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ imageDataBase64: fakePng.toString('base64'), mime: 'image/png', seed: 7, output_format: 'ply' }),
    });
    assert.strictEqual(res.status, 200);
    const j = await res.json();
    assert.strictEqual(j.ok, true);
    assert.strictEqual(j.format, 'ply');
    assert.strictEqual(j.count, 3);
    const decoded = Buffer.from(j.ply_base64, 'base64').toString('utf8');
    assert.match(decoded, /element vertex 3/);
    assert.match(decoded, /property float f_dc_0/);
  } finally {
    child.kill();
    fs.rmSync(fakePath, { force: true });
  }
});
