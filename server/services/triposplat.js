// triposplat.js — 🎞 image → 3D gaussian splat via VAST-AI TripoSplat (HF Space)
// -----------------------------------------------------------------------------------
// The forge already RE-RENDERS gaussian splats (farmforge/lib/splatlayer.js — EWA
// covariance + sorted blend) and already SEALS them into dreamballs by URL
// (saveBall → media:{k:'splat',url,name}). What it lacked was GENERATION: a way to
// turn a single image into a .ply capture. This service fills that gap.
//
//   POST /api/triposplat/generate   { imageDataBase64, mime, seed?, steps?, guidance_scale?, num_gaussians? }
//     → { ok, url, count, name }    (the .ply is saved to game-workspace/uploads/triposplat/<id>.ply,
//                                     served at /uploads/…, consumable by SplatLayer.load(THREE, url))
//
// The heavy lift happens on VAST-AI's Zero-GPU space (image → BiRefNet bg-removal →
// DINO v3 → Flux2 VAE → TripoSG diffusion → .ply). It is a THIRD-PARTY, NON-SOVEREIGN
// dependency: cold-starts (first call can take 1–2 min), rate-limited, and may vanish.
// Prototype-grade — the sovereign path is self-hosting the same pipeline (app.py) on our
// own GPU later. Gated hard here (3/hr/IP, image cap, gaussian cap) so a shared workshop
// can't burn the remote GPU.
//
// Gradio HTTP protocol (no client dep): POST /gradio_api/call/generate {data:[…]} → {event_id};
// then GET /gradio_api/call/generate/<event_id> streams SSE, ending in `event: complete` with
// the return data (a FileData whose url/path points at the generated .ply).

'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const SPACE = 'https://vast-ai-triposplat.hf.space';
const RATE_MAX = 3;                 // per-IP generations per hour (Zero-GPU is slow + shared)
const RATE_WINDOW = 3600 * 1000;
const IMAGE_B64_CAP = 20 * 1024 * 1024;   // ~15MB binary
const GENERATE_TIMEOUT = 240 * 1000;      // 4 min — enough for a cold start + 20 diffusion steps

function clampInt(v, dflt, min, max) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
}
function clampNum(v, dflt, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
}

// count the vertex elements in a PLY buffer (header is ASCII, starts with "ply")
function countPlyVertices(buf) {
  const head = buf.slice(0, 2048).toString('latin1');
  const m = head.match(/element\s+vertex\s+(\d+)/i);
  return m ? parseInt(m[1], 10) : 0;
}

async function postJSON(url, body, timeoutMs) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), timeoutMs || 60000);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await r.text();
    if (!r.ok) throw new Error('HTTP ' + r.status + ' — ' + text.slice(0, 300));
    return text ? JSON.parse(text) : {};
  } finally {
    clearTimeout(to);
  }
}

// stream the gradio SSE until `event: complete` (return data) or `event: error` (throw)
async function pollSSE(url, timeoutMs) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), timeoutMs);
  let resp;
  try {
    resp = await fetch(url, { signal: ctrl.signal, headers: { accept: 'text/event-stream' } });
  } catch (e) {
    clearTimeout(to);
    throw new Error(e && e.name === 'AbortError' ? 'generation timed out (cold start?)' : 'poll failed: ' + (e && e.message));
  }
  if (!resp.ok) { clearTimeout(to); throw new Error('poll HTTP ' + resp.status); }
  const reader = resp.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let out = null;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx = buf.indexOf('\n\n');
      while (idx >= 0) {
        const chunk = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        if (/^event:\s*complete/m.test(chunk)) {
          const m = chunk.match(/^data:\s*([\s\S]*)$/m);
          if (m && m[1]) out = JSON.parse(m[1]);
          clearTimeout(to);
          return out;
        }
        if (/^event:\s*error/m.test(chunk)) {
          const m = chunk.match(/^data:\s*([\s\S]*)$/m);
          let msg = chunk;
          try { if (m && m[1]) msg = JSON.parse(m[1]).error || msg; } catch (_) {}
          clearTimeout(to);
          throw new Error('gradio error: ' + String(msg).slice(0, 400));
        }
        idx = buf.indexOf('\n\n');
      }
    }
  } finally {
    clearTimeout(to);
  }
  throw new Error('SSE ended without complete/error');
}

async function download(url, timeoutMs) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), timeoutMs || 60000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error('download HTTP ' + r.status);
    const ab = await r.arrayBuffer();
    return Buffer.from(ab);
  } finally {
    clearTimeout(to);
  }
}

// ─── open-ended schema + backend registry ───────────────────────────────────
// The tool is DECLARED as data (params + backends), not hard-coded into HTML. The
// forge renders its studio panel from GET /api/triposplat/schema, so adding a param
// or a backend here upgrades the UI with zero client-code change (the self-upgrade
// seam). Each backend is a pluggable slot: hf-zerogpu works today; custom-gpu and
// mjolnir-worker are OPEN SLOTS that activate the moment a URL lands in .env.

const TOOL_SCHEMA = {
  id: 'triposplat',
  version: 1,
  label: '🎞 Image → Splat',
  description: 'turn one image into a walkable 3D gaussian splat',
  params: [
    { id: 'steps', label: 'Diffusion steps', type: 'range', min: 1, max: 50, step: 1, default: 20, hint: 'more = sharper, slower' },
    { id: 'guidance_scale', label: 'Guidance', type: 'range', min: 1, max: 10, step: 0.5, default: 3, hint: 'how hard it matches the image' },
    { id: 'num_gaussians', label: 'Gaussians', type: 'select', options: [32768, 65536, 131072, 262144], default: 262144, hint: 'more = finer, heavier (32768–262144)' },
    { id: 'seed', label: 'Seed', type: 'int', min: 0, max: 2147483647, default: 42, hint: 'same seed = same result' },
    { id: 'output_format', label: 'Format', type: 'select', options: ['ply', 'splat'], default: 'ply', hint: '.ply = 3DGS training · .splat = compact' },
    { id: 'shift', label: 'Flow shift', type: 'range', min: 0.5, max: 7, step: 0.5, default: 3, backends: ['custom-gpu', 'mjolnir-worker'], hint: 'flow-matching shift — 1 = uniform, >1 steps early/noise (self-host only)' },
    { id: 'erode_radius', label: 'BG erode', type: 'int', min: 0, max: 32, default: 1, backends: ['custom-gpu', 'mjolnir-worker'], hint: 'alpha-matte erosion px — 0 off, 1 = 3×3 (self-host only)' },
  ],
  backends: [
    { id: 'hf-zerogpu', label: 'A · Remote HF (free)', hint: 'VAST-AI Zero-GPU space — rate-limited, ~1min cold start' },
    { id: 'custom-gpu', label: 'B · Custom GPU box', hint: 'your CUDA box — set TRIPOSPLAT_CUSTOM_URL in .env' },
    { id: 'mjolnir-worker', label: 'C · Mjolnir subagent', hint: 'dispatch to a mjolnir worker — in dev' },
  ],
};

// token vault: server-side env only, never sent to the client or logged
const ENV = {
  customUrl: process.env.TRIPOSPLAT_CUSTOM_URL || '',
  customToken: process.env.TRIPOSPLAT_CUSTOM_TOKEN || '',
  mjolnirUrl: process.env.TRIPOSPLAT_MJOLNIR_URL || '',
};

function backendAvailable(id) {
  if (id === 'hf-zerogpu') return true;               // the shared Zero-GPU space is always reachable
  if (id === 'custom-gpu') return !!ENV.customUrl;
  if (id === 'mjolnir-worker') return !!ENV.mjolnirUrl;
  return false;
}

// HF Zero-GPU backend: the existing gradio SSE round-trip, refactored out of the handler
async function generateHF(opts) {
  const dataUrl = 'data:' + opts.mime + ';base64,' + opts.image;
  const ext = (opts.mime.split('/')[1] || 'jpg').replace(/[^a-z0-9]/gi, '');
  const image = {
    path: null, url: dataUrl, size: null, orig_name: 'input.' + ext,
    mime_type: opts.mime, is_stream: false, meta: { _type: 'gradio.FileData' },
  };
  const enq = await postJSON(SPACE + '/gradio_api/call/generate', { data: [image, opts.seed, opts.steps, opts.guidance, opts.numGaussians, opts.fmt] }, 30000);
  const eventId = enq && enq.event_id;
  if (!eventId) throw new Error('no event_id from space: ' + JSON.stringify(enq).slice(0, 200));
  const result = await pollSSE(SPACE + '/gradio_api/call/generate/' + eventId, GENERATE_TIMEOUT);
  // returns [preprocessed_image, ply, download, info] — pick the .ply/.splat
  const files = ((result && result.data) || []).filter((x) => x && typeof x === 'object' && (x.path || x.url));
  let plyFile = files.find((f) => /\.(ply|splat)$/i.test(String(f.orig_name || f.path || f.url || '')));
  if (!plyFile && files.length) plyFile = files.find((f) => f.orig_name && !/\.(png|jpe?g|webp)$/i.test(f.orig_name)) || files[files.length - 1];
  if (!plyFile) throw new Error('no file in result: ' + JSON.stringify(result).slice(0, 300));
  const srcUrl = plyFile.url || (SPACE + '/gradio_api/file=' + encodeURIComponent(plyFile.path || ''));
  const buf = await download(srcUrl, 120000);
  return { buf, fmt: opts.fmt };
}

// self-host backend contract: POST {imageDataBase64, mime, ...params} → {ok, url} (download)
// or {ok, ply_base64} (decode). The SAME shape a future GPU box or mjolnir worker implements —
// this is the sandbox seam: point TRIPOSPLAT_CUSTOM_URL / TRIPOSPLAT_MJOLNIR_URL at anything
// that speaks this JSON and the forge uses it, no code change.
async function generateEndpoint(base, token, payload) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 120000);
  try {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = 'Bearer ' + token;
    const r = await fetch(base, { method: 'POST', headers, body: JSON.stringify(payload), signal: ctrl.signal });
    const text = await r.text();
    let j; try { j = JSON.parse(text); } catch (_) { throw new Error('backend HTTP ' + r.status + ' (non-JSON)'); }
    if (!r.ok || !j.ok) throw new Error((j && j.error) || ('backend HTTP ' + r.status));
    let buf;
    if (j.ply_base64) buf = Buffer.from(String(j.ply_base64).replace(/^data:[^;,]+,?/, ''), 'base64');
    else if (j.url) buf = await download(j.url, 120000);
    else throw new Error('backend returned neither url nor ply_base64');
    return { buf, fmt: String(j.format || 'ply').toLowerCase().slice(0, 12) };
  } finally {
    clearTimeout(to);
  }
}

module.exports = function (app, WORKSPACE_DIR) {
  const OUT_DIR = path.join(WORKSPACE_DIR, 'uploads', 'triposplat');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const limiter = {};   // ip → [timestamps]

  // schema — the single source of truth the forge studio renders from (self-upgrade seam)
  app.get('/api/triposplat/schema', (req, res) => {
    const s = JSON.parse(JSON.stringify(TOOL_SCHEMA));
    s.backends = s.backends.map((b) => ({ ...b, available: backendAvailable(b.id) }));
    res.json(s);
  });

  app.post('/api/triposplat/generate', async (req, res) => {
    const b = req.body || {};
    const backend = String(b.backend || 'hf-zerogpu').slice(0, 32);
    const backendDef = TOOL_SCHEMA.backends.find((x) => x.id === backend);
    if (!backendDef) return res.status(400).json({ error: 'unknown backend: ' + backend });
    if (!backendAvailable(backend)) return res.status(503).json({ error: 'backend "' + backend + '" not provisioned — ' + backendDef.hint });

    const ip = ((req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.ip || 'anon';
    const now = Date.now();
    const bucket = (limiter[ip] = (limiter[ip] || []).filter((t) => now - t < RATE_WINDOW));
    const rateMax = backend === 'hf-zerogpu' ? RATE_MAX : 30;
    if (bucket.length >= rateMax) return res.status(429).json({ error: 'triposplat rate limit: ' + rateMax + '/hour' });
    bucket.push(now);

    const raw = String(b.imageDataBase64 || b.image || '');
    const b64 = raw.replace(/^data:[^;,]+,?/, '').replace(/^[a-zA-Z0-9+/=]+,/, '');
    const mime = String(b.mime || 'image/jpeg').slice(0, 64);
    const seed = clampInt(b.seed, 42, 0, 2147483647);
    const steps = clampInt(b.steps, 20, 1, 50);
    const guidance = clampNum(b.guidance_scale, 3.0, 1, 10);
    const numGaussians = clampInt(b.num_gaussians, 262144, 32768, 262144);
    const shift = clampNum(b.shift, 3.0, 0.5, 7);          // self-host only — the shared HF space ignores these
    const erodeRadius = clampInt(b.erode_radius, 1, 0, 32);
    const fmt = String(b.output_format || 'ply').toLowerCase().slice(0, 12);

    if (!b64 || b64.length < 64) return res.status(400).json({ error: 'imageDataBase64 required' });
    if (b64.length > IMAGE_B64_CAP) return res.status(413).json({ error: 'image too large (20MB base64 cap)' });
    if (fmt !== 'ply' && fmt !== 'splat') return res.status(400).json({ error: 'output_format must be ply or splat' });

    try {
      let buf, outFmt = fmt;
      if (backend === 'hf-zerogpu') {
        const r = await generateHF({ image: b64, mime, seed, steps, guidance, numGaussians, fmt });
        buf = r.buf; outFmt = r.fmt;
      } else if (backend === 'custom-gpu') {
        const r = await generateEndpoint(ENV.customUrl, ENV.customToken, { imageDataBase64: b64, mime, seed, steps, guidance_scale: guidance, num_gaussians: numGaussians, output_format: fmt, shift, erode_radius: erodeRadius });
        buf = r.buf; outFmt = r.fmt;
      } else if (backend === 'mjolnir-worker') {
        const r = await generateEndpoint(ENV.mjolnirUrl, '', { imageDataBase64: b64, mime, seed, steps, guidance_scale: guidance, num_gaussians: numGaussians, output_format: fmt, shift, erode_radius: erodeRadius, backend: 'mjolnir-worker' });
        buf = r.buf; outFmt = r.fmt;
      }
      if (!buf || buf.length < 100) throw new Error('empty result (' + (buf && buf.length) + ' bytes)');

      const id = Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex');
      const fname = id + '.' + outFmt;
      fs.writeFileSync(path.join(OUT_DIR, fname), buf);

      res.json({ ok: true, url: '/uploads/triposplat/' + fname, name: 'triposplat-' + id, count: countPlyVertices(buf), format: outFmt, bytes: buf.length, backend });
    } catch (e) {
      res.status(502).json({ error: 'triposplat generation failed: ' + (e && e.message || e) });
    }
  });
};

// expose for tests (schema shape + backend availability are the self-upgrade contract)
module.exports._test = { TOOL_SCHEMA, backendAvailable };
