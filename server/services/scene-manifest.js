// scene-manifest.js — Scene Ledger Layer 1: the CLASSIFICATION MANIFEST (bd dashboard_v3-e48,
// rnd/SCENE-LEDGER-PLAN.md). Gives every scene a first-class identity in its room meta.json:
//   type:   sandbox | scape | ship | dreamball (what it is; ship = vessel, added 2026-07-23)
//   status: started | doing | done | published (lifecycle, matures left→right)
//   owner:  <wt1 id>   team: [<wt1 id>...]      (who; [] = solo; sandbox ignores team = open)
//   name, gen, checkpoints, createdAt, updatedAt
// Read is public; writes are soft-gated to the owner (first writer claims ownership) and validate the
// enums. Non-destructive: this is metadata only — the anti-clash gen core (scenestate) + rollback are
// the safety nets. Merges into meta.json (never clobbers other fields).
//
//   GET  /api/scene/:room/manifest                          -> the manifest (defaults if unset)
//   POST /api/scene/:room/manifest {by,type?,status?,name?,team?}  -> merged manifest (owner-gated)
const fs = require('fs');
const path = require('path');
const evlog = require('../ws/eventlog');   // append checkpoint markers to the same append-only log rollback reads
const kinded = require('../ws/kinded-store');   // replay events → living map (for the rollback endpoint)

var TYPES = ['sandbox', 'scape', 'ship', 'dreamball'];
var STATUSES = ['started', 'doing', 'done', 'published'];
function normType(t) { return TYPES.indexOf(t) >= 0 ? t : null; }
function normStatus(s) { return STATUSES.indexOf(s) >= 0 ? s : null; }
function cleanSlug(s) { return String(s == null ? '' : s).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80); }
function cleanId(s) { return String(s == null ? '' : s).replace(/[^A-Za-z0-9_@.:-]/g, '').slice(0, 80); }
// default type: the open sandbox for lobby / forge-lobby, else a named scape
function defaultType(slug) { return (slug === 'lobby' || slug === 'forge-lobby') ? 'sandbox' : 'scape'; }
// a write is allowed if there's no owner yet (first writer claims it) or the caller IS the owner
function canWrite(meta, by) { return !meta || !meta.owner || (by && meta.owner === by); }

function manifestFrom(slug, m) {
  m = m || {};
  return {
    slug: slug,
    type: normType(m.type) || defaultType(slug),
    status: normStatus(m.status) || 'started',
    owner: m.owner || null,
    team: Array.isArray(m.team) ? m.team : [],
    name: m.name || slug,
    gen: m.gen || 0,
    checkpoints: Array.isArray(m.checkpoints) ? m.checkpoints : [],
    sceneVersion: +m.sceneVersion || 0,
    versions: Array.isArray(m.versions) ? m.versions : [],
    createdAt: m.createdAt || null,
    updatedAt: m.updatedAt || null
  };
}

module.exports = function (app, ROOMS_DIR) {
  function metaPath(slug) { return path.join(ROOMS_DIR, slug, 'meta.json'); }
  function readMeta(slug) { try { return JSON.parse(fs.readFileSync(metaPath(slug), 'utf8')); } catch (e) { return null; } }
  function writeMeta(slug, m) {
    var dir = path.join(ROOMS_DIR, slug);
    try { if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); } catch (e) { return false; }
    var tmp = metaPath(slug) + '.tmp';
    try { fs.writeFileSync(tmp, JSON.stringify(m, null, 2)); fs.renameSync(tmp, metaPath(slug)); return true; }
    catch (e) { try { fs.unlinkSync(tmp); } catch (_) {} return false; }
  }

  app.get('/api/scene/:room/manifest', function (req, res) {
    var slug = cleanSlug(req.params.room); if (!slug) return res.status(400).json({ error: 'bad room' });
    res.json({ ok: true, manifest: manifestFrom(slug, readMeta(slug)) });
  });

  app.post('/api/scene/:room/manifest', function (req, res) {
    var slug = cleanSlug(req.params.room); if (!slug) return res.status(400).json({ error: 'bad room' });
    var b = req.body || {}, by = cleanId(b.by);
    var meta = readMeta(slug) || {};
    if (!canWrite(meta, by)) return res.status(403).json({ ok: false, error: 'owner-gated — only ' + meta.owner + ' may change this scene\'s classification' });
    // validate any provided enums up-front
    if (b.type != null && !normType(b.type)) return res.status(400).json({ ok: false, error: 'type must be one of ' + TYPES.join('/') });
    if (b.status != null && !normStatus(b.status)) return res.status(400).json({ ok: false, error: 'status must be one of ' + STATUSES.join('/') });
    var now = new Date().toISOString();
    if (!meta.owner && by) meta.owner = by;                 // first writer claims ownership
    if (b.type != null) meta.type = normType(b.type);
    if (b.status != null) meta.status = normStatus(b.status);
    if (typeof b.name === 'string' && b.name.trim()) meta.name = b.name.trim().slice(0, 120);
    if (Array.isArray(b.team)) meta.team = b.team.map(cleanId).filter(Boolean).slice(0, 32);
    if (!meta.type) meta.type = defaultType(slug);
    if (!meta.status) meta.status = 'started';
    if (!meta.slug) meta.slug = slug;
    if (!meta.createdAt) meta.createdAt = now;
    meta.updatedAt = now;
    if (!writeMeta(slug, meta)) return res.status(500).json({ ok: false, error: 'could not persist' });
    res.json({ ok: true, manifest: manifestFrom(slug, meta) });
  });

  // Scene Ledger Layer 4: provenance ledger — who did what, for how long. Folds the append-only
  // events.jsonl by author (cheap; read-only). "who did what" surfaces in a forge contributor readout.
  app.get('/api/scene/:room/contributors', function (req, res) {
    var slug = cleanSlug(req.params.room); if (!slug) return res.status(400).json({ error: 'bad room' });
    var by = {};
    try {
      var lines = fs.readFileSync(path.join(ROOMS_DIR, slug, 'events.jsonl'), 'utf8').trim().split('\n');
      for (var i = 0; i < lines.length; i++) {
        var e; try { e = JSON.parse(lines[i]); } catch (_) { continue; }
        if (!e || !e.from) continue;
        var c = by[e.from] || (by[e.from] = { by: e.from, edits: 0, kinds: {}, firstTs: e.ts, lastTs: e.ts });
        c.edits++; if (e.ts > c.lastTs) c.lastTs = e.ts; if (e.ts < c.firstTs) c.firstTs = e.ts;
        var kind = e.data && e.data.objectData && e.data.objectData.kind; if (kind) c.kinds[kind] = 1;
      }
    } catch (_) {}
    var out = Object.keys(by).map(function (k) {
      var c = by[k];
      return { by: c.by, edits: c.edits, kinds: Object.keys(c.kinds), firstTs: c.firstTs, lastTs: c.lastTs, activeSpanMin: Math.round((c.lastTs - c.firstTs) / 60000) };
    }).sort(function (a, b) { return b.edits - a.edits; });
    res.json({ ok: true, slug: slug, contributors: out, total: out.length });
  });

  // Scene Ledger Layer 3: named CHECKPOINT — a non-destructive freeze marker in the event log that
  // tools/rollback.mjs can restore to by label. Records it in meta.checkpoints[] too (for GET manifest).
  app.post('/api/scene/:room/checkpoint', function (req, res) {
    var slug = cleanSlug(req.params.room); if (!slug) return res.status(400).json({ error: 'bad room' });
    var b = req.body || {}, by = cleanId(b.by), label = String(b.label || '').trim().slice(0, 80);
    if (!label) return res.status(400).json({ ok: false, error: 'label required' });
    var meta = readMeta(slug) || {};
    var gen = meta.gen || 0, status = normStatus(b.status) || meta.status || 'doing';
    var ok = false; try { ok = evlog.append(ROOMS_DIR, slug, 'checkpoint', by || null, { label: label, status: status, gen: gen }); } catch (e) {}
    meta.checkpoints = Array.isArray(meta.checkpoints) ? meta.checkpoints : [];
    meta.checkpoints.push({ label: label, by: by || null, gen: gen, status: status, ts: new Date().toISOString() });
    if (meta.checkpoints.length > 200) meta.checkpoints = meta.checkpoints.slice(-200);
    if (!meta.slug) meta.slug = slug;
    meta.updatedAt = new Date().toISOString();
    writeMeta(slug, meta);
    res.json({ ok: !!ok, checkpoint: { label: label, gen: gen, status: status, by: by || null }, checkpoints: meta.checkpoints.length });
  });

  // Scene Ledger Layer 3: PUBLISH — freeze the current generation as a shipped version. Manifest-side
  // promote (owner-gated, requires status 'done'): status→published, type→dreamball, bump sceneVersion,
  // record {version,gen,by,ts} in meta.versions[], and drop a 'publish' checkpoint marker (rollback-able).
  // On publish it also does the SYSTEM-B FREEZE: snapshots the living scene (kinded-objects.json) into an
  // immutable versioned artifact under rooms/<slug>/published/v<N>/ (N via forge-ingest.getNextVersion).
  app.post('/api/scene/:room/publish', function (req, res) {
    var slug = cleanSlug(req.params.room); if (!slug) return res.status(400).json({ error: 'bad room' });
    var b = req.body || {}, by = cleanId(b.by);
    var meta = readMeta(slug) || {};
    if (!canWrite(meta, by)) return res.status(403).json({ ok: false, error: 'owner-gated — only ' + meta.owner + ' may publish' });
    if ((meta.status || 'started') !== 'done') return res.status(409).json({ ok: false, error: 'set status to "done" before publishing (current: ' + (meta.status || 'started') + ')' });
    var version = (+meta.sceneVersion || 0) + 1, gen = meta.gen || 0, now = new Date().toISOString();
    if (!meta.owner && by) meta.owner = by;
    meta.status = 'published'; meta.type = 'dreamball'; meta.sceneVersion = version;
    meta.versions = Array.isArray(meta.versions) ? meta.versions : [];
    meta.versions.push({ version: version, gen: gen, by: by || null, ts: now, label: String(b.label || ('v' + version)).slice(0, 80) });
    if (meta.versions.length > 200) meta.versions = meta.versions.slice(-200);
    meta.checkpoints = Array.isArray(meta.checkpoints) ? meta.checkpoints : [];
    meta.checkpoints.push({ label: 'published-v' + version, by: by || null, gen: gen, status: 'published', ts: now });
    if (!meta.slug) meta.slug = slug; meta.updatedAt = now;
    try { evlog.append(ROOMS_DIR, slug, 'checkpoint', by || null, { label: 'published-v' + version, status: 'published', gen: gen, publish: true }); } catch (e) {}
    // ── System-B freeze: immutable versioned snapshot of the living scene ──
    var frozenRel = null;
    try {
      var ing = require('./forge-ingest');
      var pubRoot = path.join(ROOMS_DIR, slug, 'published');
      var fv = (ing && typeof ing.getNextVersion === 'function') ? ing.getNextVersion(pubRoot) : version;
      var vDir = path.join(pubRoot, 'v' + fv);
      fs.mkdirSync(vDir, { recursive: true });
      var koPath = path.join(ROOMS_DIR, slug, 'kinded-objects.json');
      fs.writeFileSync(path.join(vDir, 'scene.json'), fs.existsSync(koPath) ? fs.readFileSync(koPath, 'utf8') : '{}');
      fs.writeFileSync(path.join(vDir, 'manifest.json'), JSON.stringify({ systemBVersion: fv, sceneVersion: version, slug: slug, by: by || null, ts: now, gen: gen, status: 'published', frozen: 'scene.json' }, null, 2));
      frozenRel = 'published/v' + fv + '/scene.json';
      meta.versions[meta.versions.length - 1].frozen = frozenRel;
      meta.versions[meta.versions.length - 1].systemBVersion = fv;
    } catch (e) { /* freeze best-effort — the ledger publish still succeeds */ }
    if (!writeMeta(slug, meta)) return res.status(500).json({ ok: false, error: 'could not persist' });
    res.json({ ok: true, version: version, gen: gen, frozen: frozenRel, manifest: manifestFrom(slug, meta) });
  });

  // Scene Ledger Layer 4: ROLLBACK endpoint (the API behind tools/rollback.mjs, for the forge UI).
  // Owner-gated. Replays the log up to a target (checkpoint label | #N | @ts) → rewrites the live
  // kinded-objects.json → appends a NON-destructive 'rollback' marker (forward history preserved).
  app.post('/api/scene/:room/rollback', function (req, res) {
    var slug = cleanSlug(req.params.room); if (!slug) return res.status(400).json({ error: 'bad room' });
    var b = req.body || {}, by = cleanId(b.by), target = String(b.to || '').trim();
    if (!target) return res.status(400).json({ ok: false, error: 'to required (checkpoint label | #N | @ts)' });
    var meta = readMeta(slug) || {};
    if (!canWrite(meta, by)) return res.status(403).json({ ok: false, error: 'owner-gated' });
    if (!meta.owner && by) { meta.owner = by; meta.updatedAt = new Date().toISOString(); if (!meta.slug) meta.slug = slug; writeMeta(slug, meta); }   // first writer claims → gate engages
    var roomDir = path.join(ROOMS_DIR, slug), logP = path.join(roomDir, 'events.jsonl');
    var entries; try { entries = fs.readFileSync(logP, 'utf8').trim().split('\n').filter(Boolean).map(function (l) { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); } catch (e) { return res.status(404).json({ ok: false, error: 'no event log for this scene' }); }
    var cut = -1;
    if (target.charAt(0) === '#') { var n = parseInt(target.slice(1), 10); if (n > 0) cut = Math.min(n, entries.length) - 1; }
    else if (target.charAt(0) === '@') { var ts = parseInt(target.slice(1), 10); for (var i = 0; i < entries.length; i++) if (entries[i].ts <= ts) cut = i; }
    else { for (var j = 0; j < entries.length; j++) if (entries[j].type === 'checkpoint' && entries[j].data && entries[j].data.label === target) cut = j; }
    if (cut < 0) return res.status(404).json({ ok: false, error: 'target not found: ' + target });
    var kept = entries.slice(0, cut + 1);
    var map, before, after;
    try {
      map = evlog.replayKinded(kept, kinded.apply);
      before = evlog.replayKinded(entries, kinded.apply);
      var living = function (m) { return Object.keys(m).filter(function (k) { return m[k] && !m[k]._dead; }).length; };
      after = living(map);
      var tmp = path.join(roomDir, 'kinded-objects.json') + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(map)); fs.renameSync(tmp, path.join(roomDir, 'kinded-objects.json'));
    } catch (e) { return res.status(500).json({ ok: false, error: 'replay/write failed' }); }
    try { evlog.append(ROOMS_DIR, slug, 'rollback', by || null, { to: target, keptEntries: kept.length, totalEntries: entries.length }); } catch (e) {}
    res.json({ ok: true, to: target, keptEntries: kept.length, totalEntries: entries.length, livingBefore: living2(before), livingAfter: after });
    function living2(m) { return Object.keys(m).filter(function (k) { return m[k] && !m[k]._dead; }).length; }
  });

  console.log('[scene-manifest] /api/scene/:room/{manifest,contributors,checkpoint,publish,rollback} ready — Scene Ledger full API');
};

module.exports.normType = normType;
module.exports.normStatus = normStatus;
module.exports.manifestFrom = manifestFrom;
module.exports.canWrite = canWrite;
module.exports.TYPES = TYPES;
module.exports.STATUSES = STATUSES;

// self-test: node server/services/scene-manifest.js
if (require.main === module) {
  var assert = require('assert');
  assert.strictEqual(normType('scape'), 'scape');
  assert.strictEqual(normType('nope'), null);
  assert.strictEqual(normStatus('published'), 'published');
  assert.strictEqual(normStatus('x'), null);
  var d = manifestFrom('lobby', null);
  assert.strictEqual(d.type, 'sandbox');          // lobby defaults to open sandbox
  assert.strictEqual(d.status, 'started');
  assert.strictEqual(manifestFrom('aurora-hall', null).type, 'scape');   // named → scape
  assert.strictEqual(canWrite(null, 'x'), true);                   // no meta → first writer ok
  assert.strictEqual(canWrite({ owner: null }, 'x'), true);        // no owner → claim ok
  assert.strictEqual(canWrite({ owner: 'a' }, 'a'), true);         // owner writes
  assert.strictEqual(canWrite({ owner: 'a' }, 'b'), false);        // non-owner blocked
  assert.strictEqual(manifestFrom('s', { team: 'x' }).team.length, 0);  // bad team → []
  console.log('scene-manifest self-test: 10/10 OK');
}
