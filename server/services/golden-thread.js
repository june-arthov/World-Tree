// Golden Thread — media sync (receive side) for dreamballz (the forge).
// A peer node (e.g. myscape-fun) pushes a signed media asset across the wire.
// The trust root is the myscape registry (GET /api/registry on myscape.fun) — the
// sender's ed25519 pubkey is looked up there and its signature verified before landing.
//
// Mirrors myscape's app/api/golden-thread/media/sync: x-encoding: br (brotli, decompressed
// on store) and x-recipient (X25519-hybrid E2E ciphertext stored as-is + .meta.json sidecar).
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const MYSACPE_REGISTRY_URL = process.env.MYSACPE_REGISTRY_URL || 'https://myscape.fun/api/registry';
const MEDIA_DIR = path.join(__dirname, '..', '..', 'game-workspace', 'golden-thread', 'media');
const REGISTRY_TTL_MS = 60 * 1000;

let _cache = { nodes: [], at: 0 };

async function getRegistry() {
  if (Date.now() - _cache.at < REGISTRY_TTL_MS && _cache.nodes.length) return _cache.nodes;
  try {
    const r = await fetch(MYSACPE_REGISTRY_URL, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error('registry ' + r.status);
    const j = await r.json();
    _cache = { nodes: Array.isArray(j.nodes) ? j.nodes : [], at: Date.now() };
    return _cache.nodes;
  } catch (e) {
    // Stale cache on failure — a node is observable, never assumed.
    return _cache.nodes;
  }
}

function verifyNodeSig(pubkeyB64, data, sigB64) {
  try {
    const key = crypto.createPublicKey({ key: Buffer.from(pubkeyB64, 'base64'), format: 'der', type: 'spki' });
    const hash = crypto.createHash('sha256').update(data).digest();
    return crypto.verify(null, hash, key, Buffer.from(sigB64, 'base64'));
  } catch {
    return false;
  }
}

module.exports = function (app) {
  const multer = require('multer');
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 200 * 1024 * 1024 } });

  // The commons: list the received pool (public read).
  app.get('/api/golden-thread/media', (req, res) => {
    let files = [];
    try {
      files = fs.readdirSync(MEDIA_DIR)
        .filter(f => !f.endsWith('.meta.json'))
        .map(f => ({ url: '/api/golden-thread/media/' + f, name: f }));
    } catch {}
    res.json({ assets: files });
  });

  // Serve a stored asset (or its .meta.json sidecar) back for pull/decrypt.
  app.get('/api/golden-thread/media/:name', (req, res) => {
    const name = path.basename(String(req.params.name || '')); // no traversal
    if (!name) return res.status(400).json({ error: 'bad name' });
    const full = path.join(MEDIA_DIR, name);
    if (!fs.existsSync(full)) return res.status(404).json({ error: 'not found' });
    res.setHeader('Content-Type', 'application/octet-stream');
    fs.createReadStream(full).pipe(res);
  });

  // Receive a node-signed media push. Strand 1 of the golden thread.
  app.post('/api/golden-thread/media/sync', upload.single('file'), async (req, res) => {
    try {
      const nodeId = String(req.get('x-node-id') || '').trim();
      const sigB64 = req.get('x-signature');
      if (!nodeId || !sigB64) return res.status(401).json({ error: 'x-node-id + x-signature required' });
      if (!req.file || !req.file.buffer) return res.status(400).json({ error: 'no file' });
      const wire = req.file.buffer;

      const nodes = await getRegistry();
      const node = nodes.find(n => n.node_id === nodeId);
      if (!node) return res.status(401).json({ error: 'unknown node' });
      if (!verifyNodeSig(node.pubkey, wire, sigB64)) return res.status(401).json({ error: 'bad signature' });

      const encoding = String(req.get('x-encoding') || '').trim();
      const recipient = String(req.get('x-recipient') || '').trim();
      let bytes = wire;
      if (!recipient && encoding === 'br') bytes = zlib.brotliDecompressSync(wire);

      const ext = path.extname(req.file.originalname || '').toLowerCase();
      const filename = `${crypto.randomUUID()}${ext}`;
      fs.mkdirSync(MEDIA_DIR, { recursive: true });
      const fullPath = path.join(MEDIA_DIR, filename);
      fs.writeFileSync(fullPath, bytes);

      if (recipient) {
        const meta = {
          recipient,
          sender: nodeId,
          ephemeral: String(req.get('x-ephemeral') || '').trim(),
          iv: String(req.get('x-iv') || '').trim(),
          tag: String(req.get('x-tag') || '').trim(),
          encoding: encoding || 'none',
          signature: sigB64,
        };
        fs.writeFileSync(fullPath + '.meta.json', JSON.stringify(meta));
      }

      res.json({
        success: true,
        url: '/api/golden-thread/media/' + filename,
        node: nodeId,
        encrypted: !!recipient,
        receivedAt: new Date().toISOString(),
      });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── Strand 2 — text messages (the comms thread between the two trees) ──
  // A spoken line is appended to the family log (async), relayed onto the triangle bus
  // (realtime, so the council hears it), and forwarded across the bridge to myscape when
  // addressed there. Fire-and-forget on the relays — a message is never lost for want of a wire.
  const MSG_FILE = path.join(__dirname, '..', '..', 'game-workspace', 'golden-thread', 'messages.jsonl');

  app.get('/api/golden-thread/messages', (req, res) => {
    let lines = [];
    try {
      lines = fs.readFileSync(MSG_FILE, 'utf8').split('\n').filter(Boolean)
        .map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
    } catch (e) {}
    const limit = Math.min(200, parseInt(req.query.limit, 10) || 50);
    res.json({ messages: lines.slice(-limit) });
  });

  app.post('/api/golden-thread/say', (req, res) => {
    const b = req.body || {};
    const from = String(b.from || 'unknown').slice(0, 40);
    const to = String(b.to || 'family').slice(0, 40);
    const kind = String(b.kind || 'say').slice(0, 24);
    const text = String(b.text || '').slice(0, 2000);
    if (!text) return res.status(400).json({ error: 'text required' });

    const msg = { ts: new Date().toISOString(), from, to, kind, text };
    try {
      fs.mkdirSync(path.dirname(MSG_FILE), { recursive: true });
      fs.appendFileSync(MSG_FILE, JSON.stringify(msg) + '\n');
    } catch (e) {}

    // realtime: relay onto the triangle bus so the council/AIs hear it (best-effort, 3s cap)
    try {
      const body = JSON.stringify({ from, to, text: (kind === 'say' ? text : kind + ': ' + text), kind: 'proxy' });
      const rq = require('http').request({ host: '127.0.0.1', port: 3000, path: '/api/triangle/say', method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }, timeout: 3000 }, () => {});
      rq.on('error', () => {}); rq.on('timeout', () => rq.destroy()); rq.end(body);
    } catch (e) {}

    // async: forward across the bridge to myscape when addressed there
    if (/myscape|academy/i.test(to)) {
      try {
        fetch('https://myscape.fun/api/golden-thread/receive', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(msg), signal: AbortSignal.timeout(8000)
        }).catch(() => {});
      } catch (e) {}
    }

    res.json({ ok: true, msg });
  });
};
