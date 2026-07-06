// devteam-store.js — awareness of WHO is in the scene, keyed by IP (Mark: "be aware who is in scene
// using it, ip related memory of dev team for now"). A soft roster: every room member is recorded by
// client IP → { name, first, last, seen }, persisted to data/devteam.json. Also holds an `allow` list of
// dev-team IPs (owner-managed) for future host-gating of the shared terminal. Pure-ish; no app dependency
// so the WS handler can call record() directly. Node-testable: `node devteam-store.js`.
const fs = require('fs');
const path = require('path');

let DIR = '.', db = { roster: {}, allow: [] }, loaded = false, saveT = null, _mtime = 0;

function _file() { return path.join(DIR, 'devteam.json'); }
function _read() { try { return JSON.parse(fs.readFileSync(_file(), 'utf8')) || {}; } catch (e) { return {}; } }
function load(dir) {
  if (dir) DIR = dir;
  const j = _read(); if (j && typeof j === 'object') { db.roster = j.roster || {}; db.allow = Array.isArray(j.allow) ? j.allow : []; }
  try { _mtime = fs.statSync(_file()).mtimeMs; } catch (e) { _mtime = 0; }
  loaded = true; return db;
}
// pick up out-of-process edits (the CLI / manual allowlist changes) without a restart
function _sync() { if (!loaded) return load(); try { const m = fs.statSync(_file()).mtimeMs; if (m > _mtime) { const j = _read(); db.allow = Array.isArray(j.allow) ? j.allow : db.allow; _mtime = m; } } catch (e) {} }
function _save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try { const disk = _read(); const union = {}; (Array.isArray(disk.allow) ? disk.allow : []).concat(db.allow).forEach((ip) => { union[ip] = 1; }); db.allow = Object.keys(union); // merge allow (survive concurrent CLI edits)
      fs.writeFileSync(_file(), JSON.stringify(db)); _mtime = fs.statSync(_file()).mtimeMs; } catch (e) {}
  }, 1500);
}

function record(ip, name) {
  if (!ip) return; if (!loaded) load();
  const now = Date.now();
  const r = db.roster[ip] || (db.roster[ip] = { first: now, seen: 0 });
  if (name) r.name = String(name).slice(0, 40);
  r.last = now; r.seen = (r.seen || 0) + 1;
  _save(); return r;
}
function isDevTeam(ip) { _sync(); return db.allow.indexOf(ip) >= 0; }
function allow(ip, remove) {
  if (!ip) return db.allow; _sync();
  const i = db.allow.indexOf(ip);
  if (remove) { if (i >= 0) db.allow.splice(i, 1); } else if (i < 0) db.allow.push(ip);
  _save(); return db.allow.slice();
}
// who's been seen recently (default 5 min) — "in scene now"
function present(freshMs) {
  _sync(); const now = Date.now(), fresh = freshMs || 5 * 60 * 1000;
  return Object.keys(db.roster).map((ip) => {
    const r = db.roster[ip];
    return { ip, name: r.name || '?', last: r.last, seen: r.seen, present: (now - (r.last || 0)) <= fresh, dev: db.allow.indexOf(ip) >= 0 };
  }).sort((a, b) => (b.last || 0) - (a.last || 0));
}

module.exports = { load, record, isDevTeam, allow, present, _db: db };

if (require.main === module) {
  const assert = require('assert');
  DIR = require('os').tmpdir();
  try { fs.unlinkSync(_file()); } catch (e) {}
  load();
  record('1.2.3.4', 'mark'); record('1.2.3.4', 'mark'); record('5.6.7.8', 'june');
  const p = present();
  assert.strictEqual(p.length, 2);
  assert.strictEqual(p.find((x) => x.ip === '1.2.3.4').seen, 2);
  assert.strictEqual(p.find((x) => x.ip === '1.2.3.4').present, true);
  assert.strictEqual(isDevTeam('1.2.3.4'), false);
  allow('1.2.3.4');
  assert.strictEqual(isDevTeam('1.2.3.4'), true);
  allow('1.2.3.4', true);
  assert.strictEqual(isDevTeam('1.2.3.4'), false);
  console.log('devteam-store self-test: 6/6 OK');
}
