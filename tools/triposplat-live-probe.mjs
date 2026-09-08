// tools/triposplat-live-probe.mjs — one-shot LIVE check of the TripoSplat HF Space.
// Proves the gradio protocol end-to-end: enqueue → SSE poll → download → vertex count.
// NOT part of `npm test` (slow Zero-GPU cold start + shared resource). Run by hand:
//   node tools/triposplat-live-probe.mjs <image.jpg> [steps] [numGaussians]
import fs from 'node:fs';

const SPACE = 'https://vast-ai-triposplat.hf.space';
const img = process.argv[2];
if (!img || !fs.existsSync(img)) { console.error('usage: node tools/triposplat-live-probe.mjs <image> [steps] [numGaussians]'); process.exit(1); }
const steps = Number(process.argv[3]) || 10;
const numGaussians = Number(process.argv[4]) || 16384;
const b64 = fs.readFileSync(img).toString('base64');
const mime = /\.png$/i.test(img) ? 'image/png' : 'image/jpeg';
const image = { path: null, url: 'data:' + mime + ';base64,' + b64, size: null, orig_name: 'probe' + (/\.png$/i.test(img) ? '.png' : '.jpg'), mime_type: mime, is_stream: false, meta: { _type: 'gradio.FileData' } };

const t0 = Date.now();
console.log('🎞 enqueue generate (steps=%d, gaussians=%d)…', steps, numGaussians);
const enq = await fetch(SPACE + '/gradio_api/call/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: [image, 42, steps, 3.0, numGaussians, 'ply'] }) }).then(r => r.json());
if (!enq.event_id) { console.error('no event_id:', JSON.stringify(enq)); process.exit(1); }
console.log('   event_id', enq.event_id, '→ polling SSE…');

const resp = await fetch(SPACE + '/gradio_api/call/generate/' + enq.event_id, { headers: { accept: 'text/event-stream' } });
const reader = resp.body.getReader(); const dec = new TextDecoder();
let buf = '', result = null;
while (true) {
  const { done, value } = await reader.read(); if (done) break;
  buf += dec.decode(value, { stream: true });
  let idx;
  while ((idx = buf.indexOf('\n\n')) >= 0) {
    const chunk = buf.slice(0, idx); buf = buf.slice(idx + 2);
    if (/^event:\s*error/m.test(chunk)) { const m = chunk.match(/^data:\s*([\s\S]*)$/m); console.error('❌ gradio error:', (m && m[1] || chunk).slice(0, 400)); process.exit(1); }
    if (/^event:\s*complete/m.test(chunk)) { const m = chunk.match(/^data:\s*([\s\S]*)$/m); result = JSON.parse(m[1]); }
  }
  if (result) break;
}
console.log('   ✅ complete in %.1fs', (Date.now() - t0) / 1000);

const files = (result.data || []).filter(x => x && typeof x === 'object' && (x.path || x.url));
const ply = files.find(f => /\.(ply|splat)$/i.test(String(f.orig_name || f.path || f.url || ''))) || files[files.length - 1];
const srcUrl = ply && (ply.url || (SPACE + '/gradio_api/file=' + encodeURIComponent(ply.path || '')));
console.log('   file:', srcUrl);
if (!srcUrl) { console.error('no file in result:', JSON.stringify(result).slice(0, 300)); process.exit(1); }

const plyBuf = Buffer.from(await (await fetch(srcUrl)).arrayBuffer());
const head = plyBuf.slice(0, 2048).toString('latin1');
const count = (head.match(/element\s+vertex\s+(\d+)/i) || [])[1];
console.log('   downloaded %d bytes · %s vertices · %s', plyBuf.length, count || '?', head.slice(0, 60).replace(/\n/g, ' '));
