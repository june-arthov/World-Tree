#!/usr/bin/env node
// triposplat-worker.js — standalone self-host worker speaking the forge B/C contract.
//
// The forge (server/services/triposplat.js) POSTs to a self-host backend:
//   in : {imageDataBase64, mime, seed, steps, guidance_scale, num_gaussians,
//         output_format, shift, erode_radius, backend}
//   out: {ok, ply_base64, format, count}   (or {ok, url} — this worker returns base64)
//
// This worker decodes the image and shells out to the Python infer script
// (tools/triposplat-infer.py → TripoSplatPipeline.run). Run it ON the CUDA box:
//
//   TRIPOSPLAT_WORKER_TOKEN=<secret> \
//   TRIPOSPLAT_INFER_CMD="python3 /path/triposplat-infer.py" \
//   node tools/triposplat-worker.js            # listens :8787
//
// Then point the forge at it:  TRIPOSPLAT_CUSTOM_URL=http://<box>:8787/generate
// (+ TRIPOSPLAT_CUSTOM_TOKEN=<secret>). No forge code change.
const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = parseInt(process.env.TRIPOSPLAT_WORKER_PORT || '8787', 10);
const TOKEN = process.env.TRIPOSPLAT_WORKER_TOKEN || ''; // secretscan:allow (reads env, never a hardcoded secret)
const INFER_CMD = (process.env.TRIPOSPLAT_INFER_CMD || 'python3 tools/triposplat-infer.py').split(/\s+/).filter(Boolean);
const MAX_BODY = 22 * 1024 * 1024;   // 20MB base64 image + envelope

function clampInt(v, d, lo, hi) { let n = parseInt(v, 10); if (Number.isNaN(n)) n = d; return Math.max(lo, Math.min(hi, n)); }
function clampNum(v, d, lo, hi) { let n = parseFloat(v); if (Number.isNaN(n)) n = d; return Math.max(lo, Math.min(hi, n)); }

function readBody(req) {
  return new Promise((res, rej) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { rej(new Error('body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => res(Buffer.concat(chunks)));
    req.on('error', rej);
  });
}

function json(res, code, obj) {
  const b = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, { 'content-type': 'application/json', 'content-length': b.length });
  res.end(b);
}

function countPlyVertices(buf) {
  const head = buf.toString('utf8', 0, Math.min(buf.length, 4096));
  const m = /element\s+vertex\s+(\d+)/i.exec(head);
  return m ? parseInt(m[1], 10) : 0;
}

function runInfer(imageFile, params) {
  return new Promise((resolve) => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-worker-'));
    const args = [
      '--image', imageFile,
      '--seed', String(params.seed),
      '--steps', String(params.steps),
      '--guidance-scale', String(params.guidance_scale),
      '--shift', String(params.shift),
      '--num-gaussians', String(params.num_gaussians),
      '--erode-radius', String(params.erode_radius),
      '--output-format', params.output_format,
      '--out-dir', outDir,
    ];
    if (process.env.TRIPOSPLAT_INFER_CKPT_DIR) args.push('--ckpt-dir', process.env.TRIPOSPLAT_INFER_CKPT_DIR);
    let stdout = '', stderr = '';
    const child = spawn(INFER_CMD[0], INFER_CMD.slice(1).concat(args), { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (c) => { stdout += c; if (stdout.length > 4096) stdout = stdout.slice(-4096); });
    child.stderr.on('data', (c) => { stderr += c; if (stderr.length > 8192) stderr = stderr.slice(-8192); });
    child.on('error', (e) => resolve({ error: 'infer command failed to spawn: ' + e.message }));
    child.on('close', (code) => {
      const fmt = params.output_format;
      const fname = fmt === 'splat' ? 'out.splat' : 'out.ply';
      const fp = path.join(outDir, fname);
      if (code !== 0) {
        resolve({ error: 'infer exited ' + code + ': ' + (stderr.trim() || 'no stderr') });
      } else if (!fs.existsSync(fp)) {
        resolve({ error: 'infer produced no ' + fname + ': ' + (stderr.trim() || '') });
      } else {
        const buf = fs.readFileSync(fp);
        let count = countPlyVertices(buf);
        const line = stdout.split('\n').map((s) => s.trim()).filter(Boolean).find((s) => s.startsWith('{'));
        if (line) { try { const j = JSON.parse(line); if (j.count) count = j.count; } catch (_) {} }
        resolve({ ok: true, ply_base64: buf.toString('base64'), format: fmt, count });
      }
      try { fs.rmSync(outDir, { recursive: true, force: true }); } catch (_) {}
    });
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') return json(res, 200, { ok: true, worker: 'triposplat', infer: INFER_CMD.join(' ') });
  if (req.method !== 'POST' || req.url !== '/generate') return json(res, 404, { error: 'not found' });

  if (TOKEN) {
    const auth = (req.headers.authorization || '');
    if (auth !== 'Bearer ' + TOKEN) return json(res, 401, { error: 'bad token' });
  }

  let body;
  try { body = JSON.parse((await readBody(req)).toString('utf8') || '{}'); }
  catch (e) { return json(res, 400, { error: 'invalid JSON: ' + e.message }); }

  const b64 = String(body.imageDataBase64 || '').replace(/^data:[^;,]+,?/, '');
  if (!b64 || b64.length < 64) return json(res, 400, { error: 'imageDataBase64 required' });

  const params = {
    seed: clampInt(body.seed, 42, 0, 2147483647),
    steps: clampInt(body.steps, 20, 1, 50),
    guidance_scale: clampNum(body.guidance_scale, 3.0, 1, 10),
    shift: clampNum(body.shift, 3.0, 0.5, 7),
    num_gaussians: clampInt(body.num_gaussians, 262144, 32768, 262144),
    erode_radius: clampInt(body.erode_radius, 1, 0, 32),
    output_format: (body.output_format === 'splat' ? 'splat' : 'ply'),
  };

  let tmpFile = null;
  try {
    const img = Buffer.from(b64, 'base64');
    const ext = (String(body.mime || '').split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '');
    tmpFile = path.join(os.tmpdir(), 'ts-in-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + ext);
    fs.writeFileSync(tmpFile, img);
    const out = await runInfer(tmpFile, params);
    if (out.error) return json(res, 502, { error: out.error });
    json(res, 200, out);
  } catch (e) {
    json(res, 502, { error: 'worker error: ' + e.message });
  } finally {
    if (tmpFile) { try { fs.rmSync(tmpFile, { force: true }); } catch (_) {} }
  }
});

server.listen(PORT, () => {
  console.log('triposplat-worker listening :' + PORT + '  infer=' + INFER_CMD.join(' ') + (TOKEN ? '  (token set)' : '  (NO token — open)'));
});
