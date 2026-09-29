'use strict';
/* library.js — 📦 shared community file inventory (upload + browse + download).
 * Distinct from the Forge's Content Browser (assets.js /api/public/upload): that one is a
 * narrow whitelist (image/video/audio/glTF/HDRI) meant for building 3D scenes and serves files
 * INLINE for GLTFLoader/texture use. This one takes ANY file type for general sharing, so it
 * NEVER serves inline — every download forces Content-Disposition: attachment + X-Content-
 * Type-Options: nosniff, which is what makes "any file type" safe to accept (a stored .html/.svg
 * can't execute if the browser is always told to save it, never render it).
 * Auth: mounted under /api/public/* so it rides the existing auth-gate exemption in
 * server/index.js — deliberate, because this site runs with NO login wall (owner's call
 * 2026-07-16, see public/no-login.js) and the Forge's own asset uploader is public the same
 * way. The bounds ARE the security: uploadLimiter (10/min/IP), 80MB/file, MAX_FILES pool cap,
 * sanitized filenames, and forced-download headers on every read.
 *
 *   POST /api/public/library/upload   { name, mime, dataBase64 }
 *                                -> { success, filename, url, kind, size }
 *   GET  /api/public/library/media[?kind=model|image|audio|video|archive|document|other]
 *                                -> { items:[{name,url,kind,ext,size,at}], counts:{...} }
 *   POST /api/public/library/remove   { name }  -> { success, trashed }
 *   GET  /library-files/<name>   -> the bytes, always as an attachment (never inline)
 *
 * REMOVE IS A SOFT DELETE, ON PURPOSE. With no login wall there is no way to prove
 * server-side who uploaded what, so a hard delete would let any visitor wipe the pool.
 * Instead the file moves into library-uploads/.trash/ — it leaves the listing immediately
 * but the bytes survive, so griefing is a one-line `mv` to undo instead of data loss.
 * The UI only offers ✕ on uploads made from that browser (tracked in localStorage); that
 * is a courtesy, NOT enforcement — the endpoint itself accepts any name in the pool.
 * Harden by moving this route off the /api/public lane if the pool ever holds anything
 * whose loss would matter.
 */
const path = require('path');
const fs = require('fs');
const express = require('express');
const identikey = require('./identikey');
const harness = require('./dreamfield-harness');

const MAX_UPLOAD = 80 * 1024 * 1024;   // 80MB/file, matches assets.js convention
const MAX_FILES = 2000;                // soft cap on the shared pool (no auto-eviction in v1)

const EXT_KIND = {
  glb: 'model', gltf: 'model', fbx: 'model', obj: 'model', usdz: 'model',
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', svg: 'image', bmp: 'image',
  mp3: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio', flac: 'audio',
  mp4: 'video', webm: 'video', mov: 'video', mkv: 'video',
  zip: 'archive', rar: 'archive', '7z': 'archive', tar: 'archive', gz: 'archive',
  pdf: 'document', doc: 'document', docx: 'document', txt: 'document', md: 'document',
};

// pure: extension -> category, node-testable
function extOf(name) { return (String(name || '').match(/\.([a-z0-9]{1,8})$/i) || [, ''])[1].toLowerCase(); }
function kindOf(name) { return EXT_KIND[extOf(name)] || 'other'; }

// pure: build a collision-safe, path-traversal-safe filename, node-testable
function safeFilename(name) {
  const ext = extOf(name) || 'bin';
  const base = String(name || 'file').toLowerCase().replace(/\.[^.]*$/, '').replace(/[^a-z0-9_-]/g, '_').slice(0, 60) || 'file';
  return Date.now() + '-' + base + '.' + ext;
}

module.exports = function (app, WORKSPACE_DIR, DATA_DIR, maxBodySize, uploadLimiter) {
  const LIBRARY_DIR = path.join(WORKSPACE_DIR, 'library-uploads');
  const TRASH_DIR = path.join(LIBRARY_DIR, '.trash');
  if (!fs.existsSync(LIBRARY_DIR)) fs.mkdirSync(LIBRARY_DIR, { recursive: true });

  // Provenance (Phase 4, ASSET-SYSTEM-X10 — Limen's lane, per Kimi's own doc). Optional, additive:
  // this pool is deliberately anonymous (2026-07-16 no-login decision), so an unsigned upload must
  // keep working exactly as before. A signed one reuses the SAME Identikey primitive Hypersigil/
  // Passport/Mirror/Alliance already share — no new identity system. Past uploads (before this
  // shipped) have no owner recorded anywhere and stay honestly unknown forever; never backfilled.
  const PROVENANCE_FILE = path.join(LIBRARY_DIR, '.provenance.json');
  function loadProvenance() { try { return JSON.parse(fs.readFileSync(PROVENANCE_FILE, 'utf8')); } catch (e) { return {}; } }
  function saveProvenance(p) { try { fs.writeFileSync(PROVENANCE_FILE, JSON.stringify(p, null, 2)); } catch (e) {} }

  // Force-download static route — the security property that makes "any file type" safe.
  app.use('/library-files', express.static(LIBRARY_DIR, {
    dotfiles: 'deny',   // keeps .trash/ (and any dotfile) unreachable over HTTP
    setHeaders: (res, filePath) => {
      res.setHeader('Content-Disposition', 'attachment; filename="' + path.basename(filePath) + '"');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }));

  app.post('/api/public/library/upload', maxBodySize(Math.ceil(MAX_UPLOAD * 1.4)), uploadLimiter, async (req, res) => {
    const { name, dataBase64, signed } = req.body || {};
    if (!dataBase64) return res.status(400).json({ error: 'dataBase64 required' });
    // Optional provenance: a signed statement over the upload, same Identikey.sign() shape used
    // everywhere else. No signature -> owner stays null, same as before this existed.
    let owner = null;
    if (signed && signed.pub && signed.sig && typeof signed.ts === 'number') {
      try {
        const v = await identikey.verifySig(signed.pub, signed.statement, signed.ts, signed.sig);
        if (v.ok && (!signed.name || signed.name === v.name)) owner = v.name;
      } catch (e) { /* an unverifiable signature is the same as no signature — never blocks the upload */ }
    }
    try {
      // count real pool files only — .trash/ must not push the pool over its cap
      const existing = fs.readdirSync(LIBRARY_DIR).filter((f) => !f.startsWith('.')).length;
      if (existing >= MAX_FILES) return res.status(507).json({ error: 'library is full (max ' + MAX_FILES + ' files) — ask the owner to clear space' });
      const buf = Buffer.from(dataBase64, 'base64');
      if (buf.length > MAX_UPLOAD) return res.status(413).json({ error: 'too big (max 80MB)' });
      const safe = safeFilename(name);
      fs.writeFileSync(path.join(LIBRARY_DIR, safe), buf);
      if (owner) { const prov = loadProvenance(); prov[safe] = { owner, uploadedAt: new Date().toISOString() }; saveProvenance(prov); }
      res.json({ success: true, filename: safe, url: '/library-files/' + safe, kind: kindOf(safe), size: buf.length, owner });
      // Plan 18: if an owner is known, also append the item to their harness inventory.
      if (owner) {
        try { harness.appendItem(DATA_DIR, owner, { id: safe, kind: kindOf(safe), name: name || safe, url: '/library-files/' + safe, pool: 'library' }); } catch (e) {}
      }
    } catch (e) { res.status(500).json({ error: 'write failed' }); }
  });

  app.post('/api/public/library/remove', maxBodySize(4096), uploadLimiter, (req, res) => {
    const raw = String((req.body || {}).name || '');
    // basename() alone is the traversal guard; the extra test rejects anything that tried.
    const name = path.basename(raw);
    if (!name || name !== raw || name.startsWith('.')) return res.status(400).json({ error: 'bad name' });
    const src = path.join(LIBRARY_DIR, name);
    try {
      if (!fs.existsSync(src) || !fs.statSync(src).isFile()) return res.status(404).json({ error: 'not in the pool' });
      if (!fs.existsSync(TRASH_DIR)) fs.mkdirSync(TRASH_DIR, { recursive: true });
      let dest = path.join(TRASH_DIR, name);
      if (fs.existsSync(dest)) dest = path.join(TRASH_DIR, Date.now() + '-' + name);
      fs.renameSync(src, dest);
      res.json({ success: true, trashed: name });
    } catch (e) { res.status(500).json({ error: 'remove failed' }); }
  });

  app.get('/api/public/library/media', (req, res) => {
    try {
      const filterKind = req.query.kind;
      const files = fs.readdirSync(LIBRARY_DIR).filter((f) => !f.startsWith('.'));   // .trash/, .provenance.json
      const provenance = loadProvenance();
      const items = [];
      const counts = {};
      for (const f of files) {
        let st; try { st = fs.statSync(path.join(LIBRARY_DIR, f)); } catch (e) { continue; }
        if (!st.isFile()) continue;
        const kind = kindOf(f);
        counts[kind] = (counts[kind] || 0) + 1;
        if (filterKind && filterKind !== 'all' && filterKind !== kind) continue;
        // owner is null for anything uploaded before provenance existed, or without a signature —
        // shown honestly as unknown, never guessed (see the file header on why this can't be backfilled).
        items.push({ name: f, url: '/library-files/' + encodeURIComponent(f), kind, ext: extOf(f), size: st.size, at: st.mtimeMs, owner: (provenance[f] && provenance[f].owner) || null });
      }
      items.sort((a, b) => b.at - a.at);
      res.json({ items, counts });
    } catch (e) { res.json({ items: [], counts: {} }); }
  });
};

module.exports.kindOf = kindOf;
module.exports.safeFilename = safeFilename;
module.exports.extOf = extOf;
