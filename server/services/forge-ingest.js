// forge-ingest.js — the /api/forge contract (Merlin's forge-workshop.md F1.3, reconciled):
// a THIN wrapper over the lanes that already exist — /var/www/scenes + scenes.json (the ONE
// gallery index the /worlds viewer reads), the ingest provenance ledger, and thumbnail-gen
// (which sweeps for GLBs without thumbs on its own). NOT a second store.
//
//   GET  /api/forge/health              -> { ok, scenes, store }
//   GET  /api/forge/scenes              -> scenes.json verbatim
//   POST /api/forge/upload?name=<slug>&by=<who>   body = RAW GLB (model/gltf-binary, <=80MB)
//        validates 'glTF' magic; id = slug + 8-char content hash (idempotent); writes
//        /var/www/scenes/<id>.glb; indexes into scenes.json; appends provenance; returns
//        { ok, id, url, bytes, viewer } — viewer = the ALREADY-walkable /worlds link.
//   POST /api/forge/manifest/:id        body = scene_manifest JSON (docs/scene_manifest_v1.schema.json,
//        v2 fields audio[]/spawns[]/portals[]/budget welcome) -> stored <id>.manifest.json + indexed.
//
// Public like the /api/deploy drop lane, but BOUNDED: size cap, magic-byte gate, per-IP hourly
// rate cap, store ceiling. Promotion/deletion stays human.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const SCENES_DIR = '/var/www/scenes';
const INDEX = path.join(SCENES_DIR, 'scenes.json');
const ILOG = path.join(__dirname, '..', '..', 'game-workspace', 'ingest-log.json');
const MAX_BYTES = 80 * 1024 * 1024;
const MAX_SCENES = 300;
const RATE_PER_HOUR = 20;

module.exports = function (app) {
  const rate = {};   // ip -> [timestamps]

  function readIndex() { try { return JSON.parse(fs.readFileSync(INDEX, 'utf8')); } catch (e) { return { scenes: [] }; } }
  function writeIndex(ix) { fs.writeFileSync(INDEX, JSON.stringify(ix, null, 2)); }
  function ledger(entry) {
    try {
      let a = []; try { a = JSON.parse(fs.readFileSync(ILOG, 'utf8')) || []; } catch (e) {}
      a.push(entry); if (a.length > 500) a = a.slice(-500);
      fs.writeFileSync(ILOG, JSON.stringify(a, null, 2));
    } catch (e) { /* non-fatal */ }
  }
  function slugify(s) { return String(s || 'scene').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'scene'; }
  function allow(ip) {
    const now = Date.now(); const b = rate[ip] = (rate[ip] || []).filter(t => now - t < 3600e3);
    if (b.length >= RATE_PER_HOUR) return false; b.push(now); return true;
  }

  app.get('/api/forge/health', (req, res) => {
    const ix = readIndex();
    res.json({ ok: true, scenes: ix.scenes.length, store: SCENES_DIR, contract: 'forge-v1' });
  });

  app.get('/api/forge/scenes', (req, res) => res.json(readIndex()));

  app.post('/api/forge/upload', express.raw({ type: () => true, limit: MAX_BYTES }), (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    if (!allow(ip)) return res.status(429).json({ error: 'rate limit: ' + RATE_PER_HOUR + '/hour' });
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length < 20) return res.status(400).json({ error: 'raw GLB body required' });
    if (buf.toString('ascii', 0, 4) !== 'glTF') return res.status(400).json({ error: 'not a GLB (magic bytes)' });
    const ix = readIndex();
    if (ix.scenes.length >= MAX_SCENES) return res.status(507).json({ error: 'scene store full (' + MAX_SCENES + ') — ask the King to prune' });
    const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8);
    const id = slugify(req.query.name) + '-' + hash;
    const file = path.join(SCENES_DIR, id + '.glb');
    const existed = fs.existsSync(file);
    if (!existed) fs.writeFileSync(file, buf);
    if (!ix.scenes.find(s => s.id === id)) {
      ix.scenes.push({
        id, name: String(req.query.name || id).slice(0, 60), author: String(req.query.by || 'forge').slice(0, 40),
        url: '/scenes/' + id + '.glb', thumbnail: '/scenes/thumbnails/' + id + '.png',
        createdAt: new Date().toISOString(), players: 0, playerCount: 0,
        stats: { size: (buf.length / 1048576).toFixed(1) + ' MB' }, tags: ['forge'],
      });
      writeIndex(ix);
    }
    ledger({ name: id + '.glb', kind: 'model', size: buf.length, by: String(req.query.by || 'forge').slice(0, 40), where: 'forge', at: Date.now(), dest: 'scenes', context: { origin: 'forge' } });
    res.json({ ok: true, id, url: '/scenes/' + id + '.glb', bytes: buf.length, deduped: existed, viewer: '/worlds/?scene=' + id });
  });

  app.post('/api/forge/manifest/:id', express.json({ limit: '2mb' }), (req, res) => {
    const id = slugify(req.params.id) + (req.params.id.match(/-[0-9a-f]{8}$/) ? '' : '');
    const safe = String(req.params.id).replace(/[^a-z0-9-]/gi, '');
    if (!safe || !fs.existsSync(path.join(SCENES_DIR, safe + '.glb'))) return res.status(404).json({ error: 'no such scene glb: ' + safe });
    const m = req.body;
    if (!m || typeof m !== 'object') return res.status(400).json({ error: 'manifest JSON required' });
    fs.writeFileSync(path.join(SCENES_DIR, safe + '.manifest.json'), JSON.stringify(m, null, 2));
    const ix = readIndex(); const entry = ix.scenes.find(s => s.id === safe);
    if (entry) { entry.manifest = '/scenes/' + safe + '.manifest.json'; if (m.name) entry.name = String(m.name).slice(0, 60); writeIndex(ix); }
    res.json({ ok: true, id: safe, manifest: '/scenes/' + safe + '.manifest.json', indexed: !!entry });
  });

  console.log('[forge] /api/forge contract ready — store ' + SCENES_DIR + ' (thin wrapper over scenes.json + ledger)');
};
