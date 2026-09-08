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

module.exports = function (app, WORKSPACE_DIR) {
  const OUT_DIR = path.join(WORKSPACE_DIR, 'uploads', 'triposplat');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const limiter = {};   // ip → [timestamps]

  app.post('/api/triposplat/generate', async (req, res) => {
    const ip = ((req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.ip || 'anon';
    const now = Date.now();
    const bucket = (limiter[ip] = (limiter[ip] || []).filter((t) => now - t < RATE_WINDOW));
    if (bucket.length >= RATE_MAX) return res.status(429).json({ error: 'triposplat rate limit: ' + RATE_MAX + '/hour' });
    bucket.push(now);

    const b = req.body || {};
    const raw = String(b.imageDataBase64 || b.image || '');
    const b64 = raw.replace(/^data:[^;,]+,?/, '').replace(/^[a-zA-Z0-9+/=]+,/, '');
    const mime = String(b.mime || 'image/jpeg').slice(0, 64);
    const seed = clampInt(b.seed, 42, 0, 2147483647);
    const steps = clampInt(b.steps, 20, 1, 50);
    const guidance = clampNum(b.guidance_scale, 3.0, 1, 10);
    const numGaussians = clampInt(b.num_gaussians, 262144, 4096, 262144);
    const fmt = String(b.output_format || 'ply').toLowerCase().slice(0, 12);

    if (!b64 || b64.length < 64) return res.status(400).json({ error: 'imageDataBase64 required' });
    if (b64.length > IMAGE_B64_CAP) return res.status(413).json({ error: 'image too large (20MB base64 cap)' });
    if (fmt !== 'ply' && fmt !== 'splat') return res.status(400).json({ error: 'output_format must be ply or splat' });

    const dataUrl = 'data:' + mime + ';base64,' + b64;
    const ext = (mime.split('/')[1] || 'jpg').replace(/[^a-z0-9]/gi, '');
    const image = {
      path: null,
      url: dataUrl,
      size: null,
      orig_name: 'input.' + ext,
      mime_type: mime,
      is_stream: false,
      meta: { _type: 'gradio.FileData' },
    };

    try {
      const enq = await postJSON(SPACE + '/gradio_api/call/generate', { data: [image, seed, steps, guidance, numGaussians, fmt] }, 30000);
      const eventId = enq && enq.event_id;
      if (!eventId) throw new Error('no event_id from space: ' + JSON.stringify(enq).slice(0, 200));

      const result = await pollSSE(SPACE + '/gradio_api/call/generate/' + eventId, GENERATE_TIMEOUT);

      // returns [preprocessed_image(FileData), ply(FileData), download(FileData), info(str)] — pick the .ply/.splat
      const files = ((result && result.data) || []).filter((x) => x && typeof x === 'object' && (x.path || x.url));
      let plyFile = files.find((f) => /\.(ply|splat)$/i.test(String(f.orig_name || f.path || f.url || '')));
      if (!plyFile && files.length) plyFile = files.find((f) => f.orig_name && !/\.(png|jpe?g|webp)$/i.test(f.orig_name)) || files[files.length - 1];
      if (!plyFile) throw new Error('no file in result: ' + JSON.stringify(result).slice(0, 300));

      const srcUrl = plyFile.url || (SPACE + '/gradio_api/file=' + encodeURIComponent(plyFile.path || ''));
      const buf = await download(srcUrl, 120000);
      if (!buf || buf.length < 100) throw new Error('empty .ply download (' + (buf && buf.length) + ' bytes)');

      const id = Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex');
      const fname = id + '.' + fmt;
      fs.writeFileSync(path.join(OUT_DIR, fname), buf);

      res.json({ ok: true, url: '/uploads/triposplat/' + fname, name: 'triposplat-' + id, count: countPlyVertices(buf), format: fmt, bytes: buf.length });
    } catch (e) {
      res.status(502).json({ error: 'triposplat generation failed: ' + (e && e.message || e) });
    }
  });
};
