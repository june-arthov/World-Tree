'use strict';
/* asset-shelf.js — folders and instances for any asset, keyed by CONTENT HASH.
 *
 * ─── WHAT THIS MERGES, AND FROM WHERE ────────────────────────────────────────────
 * From /blenderz/gallery/ (forge-gallery.js, July): FOLDERS — create/rename/delete/
 * assign, stored as folders:[{id,name,color}] with the item carrying a folder id.
 * That model works and is already proven in use ("My Worlds", "ships"), so it is
 * adopted rather than reinvented. Their folders are FLAT (one level), and flat is
 * kept here too: a tree was assumed in BALL-AS-PERCEIVED, but the surface that
 * actually shipped chose flat and has lived with it for a month.
 *
 * From the same gallery: DUPLICATE (dupScene) — which turns out to be the gumball
 * machine handle from BALL-AS-PERCEIVED: copy a DEFINITION to obtain an INSTANCE.
 *
 * ─── THE ONE THING DONE DIFFERENTLY, AND WHY ─────────────────────────────────────
 * Duplicating does NOT copy bytes. Under content-addressing an identical copy has an
 * identical hash, so byte-duplication would burn 17MB to produce the same identity —
 * storage spent to learn nothing. An INSTANCE is therefore a RECORD that someone
 * holds a copy, which is exactly /inventoryv0's rule made literal:
 *     DEFINITION = what a thing IS   (the hash; never changes)
 *     INSTANCE   = who holds a COPY  (a row here; state, transfers)
 * The machine is not diminished by dispensing, because dispensing costs nothing.
 *
 * ─── WHY KEYED BY HASH ───────────────────────────────────────────────────────────
 * The inventory spans four pools, three of which this service does not own. Keying
 * shelf data by content hash means folders and instances work across every pool
 * WITHOUT writing into any of them: no pool is modified, and an asset keeps its
 * shelf even if it is re-uploaded to a different pool under a different filename.
 *
 *   GET  /api/public/assets/shelf   -> { folders, instances, assign }
 *   POST /api/public/assets/shelf   {action:'folder-create'|'folder-rename'|'folder-delete'
 *                                          |'assign'|'take'|'drop', ...}
 *
 * ─── WHY THE PUBLIC LANE, AND WHAT THAT COSTS ────────────────────────────────────
 * This site runs with no login wall (owner's call 2026-07-16), and upload/remove are
 * already public on /api/public/*. A shelf gated behind auth nobody can obtain would
 * simply be a feature that never works. So it rides the same lane, with the same
 * bounds doing the actual work: rate limit, 16KB bodies, folder and instance caps.
 * THE COST, STATED: anyone can rename or delete a folder. That is a real griefing
 * surface, so folder-delete is a SOFT delete — the folder moves to `deleted[]` and
 * its assignments are preserved, exactly the reasoning behind the library's trash.
 * Griefing stays a one-line restore rather than data loss. Harden by moving this off
 * the public lane the day the shelf holds anything whose loss would matter.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_FOLDERS = 60;
const MAX_INSTANCES = 4000;
const isHash = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/i.test(s);
const clean = (s, n) => String(s == null ? '' : s).replace(/[<>&"'\r\n]/g, '').trim().slice(0, n || 40);

module.exports = function (app, WORKSPACE_DIR, maxBodySize, uploadLimiter) {
  const FILE = path.join(WORKSPACE_DIR, 'asset-shelf.json');

  function load() {
    try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return { folders: [], assign: {}, instances: [] }; }
  }
  function save(d) {
    try { fs.writeFileSync(FILE, JSON.stringify(d, null, 1)); return true; } catch (e) { return false; }
  }

  app.get('/api/public/assets/shelf', (req, res) => {
    const d = load();
    res.json({
      folders: d.folders || [],
      assign: d.assign || {},          // hash -> folderId
      instances: d.instances || [],
      note: 'Keyed by content hash, so a shelf survives re-upload and crosses pools. '
          + 'An instance records that someone holds a copy — it never duplicates bytes, '
          + 'because an identical copy has an identical hash.',
    });
  });

  app.post('/api/public/assets/shelf', maxBodySize(16 * 1024), uploadLimiter, (req, res) => {
    const b = req.body || {};
    const d = load();
    d.folders = d.folders || []; d.assign = d.assign || {}; d.instances = d.instances || [];

    switch (b.action) {
      case 'folder-create': {
        if (d.folders.length >= MAX_FOLDERS) return res.status(507).json({ error: 'too many folders' });
        const name = clean(b.name, 40) || 'Folder';
        const id = 'f-' + crypto.randomBytes(5).toString('hex');
        // colour is the gallery's idea, kept: a folder you can find by eye beats one you must read
        d.folders.push({ id, name, color: /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : '#5ee6d8', created: new Date().toISOString() });
        break;
      }
      case 'folder-rename': {
        const f = d.folders.find((x) => x.id === b.id);
        if (!f) return res.status(404).json({ error: 'no such folder' });
        if (b.name != null) f.name = clean(b.name, 40) || f.name;
        if (/^#[0-9a-f]{6}$/i.test(b.color || '')) f.color = b.color;
        break;
      }
      case 'folder-delete': {
        const gone = d.folders.find((x) => x.id === b.id);
        if (!gone) return res.status(404).json({ error: 'no such folder' });
        d.folders = d.folders.filter((x) => x.id !== b.id);
        // SOFT: the folder and its assignments are kept so a delete on a public lane is
        // recoverable, same reasoning as the library's trash. Assignments are NOT purged —
        // restoring a folder with its contents intact must remain a one-liner.
        d.deleted = d.deleted || [];
        d.deleted.push(Object.assign({}, gone, { deletedAt: new Date().toISOString() }));
        break;
      }
      case 'folder-restore': {
        d.deleted = d.deleted || [];
        const back = d.deleted.find((x) => x.id === b.id);
        if (!back) return res.status(404).json({ error: 'not in deleted' });
        d.deleted = d.deleted.filter((x) => x.id !== b.id);
        delete back.deletedAt;
        d.folders.push(back);
        break;
      }
      case 'assign': {
        if (!isHash(b.hash)) return res.status(400).json({ error: 'hash required (sha256)' });
        if (b.folder === null || b.folder === '') delete d.assign[b.hash];
        else {
          if (!d.folders.find((x) => x.id === b.folder)) return res.status(404).json({ error: 'no such folder' });
          d.assign[b.hash] = b.folder;
        }
        break;
      }
      case 'take': {
        // the gumball handle: obtain an INSTANCE of a definition. No bytes are copied.
        if (!isHash(b.hash)) return res.status(400).json({ error: 'hash required (sha256)' });
        if (d.instances.length >= MAX_INSTANCES) return res.status(507).json({ error: 'shelf full' });
        d.instances.push({
          id: 'i-' + crypto.randomBytes(6).toString('hex'),
          hash: b.hash.toLowerCase(),
          name: clean(b.name, 80) || null,
          at: new Date().toISOString(),
          // holder is NOT invented. Provenance is Limen's lane and optional by design, so
          // an unsigned take is anonymous and honestly says so rather than guessing.
          holder: null,
        });
        break;
      }
      case 'drop': {
        const n = d.instances.length;
        d.instances = d.instances.filter((x) => x.id !== b.id);
        if (d.instances.length === n) return res.status(404).json({ error: 'no such instance' });
        break;
      }
      default:
        return res.status(400).json({ error: 'unknown action' });
    }

    if (!save(d)) return res.status(500).json({ error: 'write failed' });
    res.json({ success: true, folders: d.folders, assign: d.assign, instances: d.instances });
  });
};
