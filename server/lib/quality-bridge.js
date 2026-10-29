// quality-bridge.js — bridge test/gate findings into the Wishing Tree, Quest board,
// R&D log, and tree-trunk deed stream. Works whether the dev server is running or not:
// calls the live API when possible, falls back to direct file writes when offline.

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const classify = require('./classify');

// Paths relative to repo root (tools run from cwd = repo root; services mount from repo root).
const CWD = process.cwd();
const DATA_DIR = path.join(CWD, 'data');
const WORKSPACE_DIR = path.join(CWD, 'game-workspace');
const PORT = process.env.PORT || 3000;
const WISH_FILE = path.join(DATA_DIR, 'wishlist.json');
const QUESTS_EXTRA = path.join(DATA_DIR, 'quests-extra.json');
const RND_LOG = path.join(WORKSPACE_DIR, 'rnd-log.jsonl');
const TREE_LEAVES = path.join(DATA_DIR, 'tree-leaves.jsonl');

function api(method, path, body) {
  return new Promise((resolve) => {
    const payload = body ? JSON.stringify(body) : '';
    const req = http.request({ host: '127.0.0.1', port: PORT, path, method, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 5000 }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => { try { resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, body: JSON.parse(data) }); } catch (e) { resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, body: data }); }
      });
    });
    req.on('error', () => resolve({ ok: false }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false }); });
    if (payload) req.write(payload);
    req.end();
  });
}

async function serverUp() {
  const r = await api('GET', '/api/wishlist');
  return r.ok;
}

function loadJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; } }
function saveJson(file, val) { fs.writeFileSync(file, JSON.stringify(val, null, 2)); }
function ensureDir(f) { const d = path.dirname(f); if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); }

// ── WISHING TREE ───────────────────────────────────────────────────────────
function fileWishOffline(raw) {
  ensureDir(WISH_FILE);
  const list = Array.isArray(loadJson(WISH_FILE, [])) ? loadJson(WISH_FILE, []) : [];
  const body = raw.text || raw.description || raw.title || '';
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const dupe = list.find(w => norm(w.text || w.description || w.title) === norm(body));
  if (dupe) { dupe.votes = (Number(dupe.votes) || 0) + 1; saveJson(WISH_FILE, list); return { wish: dupe, deduped: true }; }
  let wish = {
    id: 'wish-' + Date.now(), v: 1,
    agent: raw.agent || raw.source || 'quality-bridge',
    title: raw.title || '',
    text: body,
    source: raw.source || raw.agent || 'quality-bridge',
    context: raw.context || { origin: raw.source || 'quality-bridge' },
    tags: Array.isArray(raw.tags) ? raw.tags.slice(0, 12) : [],
    priority: Number(raw.priority) || 3,
    votes: 0,
    status: 'pending',
    time: new Date().toISOString()
  };
  wish = classify.enrich(wish, Date.now());
  list.push(wish);
  if (list.length > 300) {
    const i = list.findIndex(w => w.status !== 'done' && w.status !== 'granted');
    if (i >= 0) list.splice(i, 1); else list.shift();
  }
  saveJson(WISH_FILE, list);
  return { wish, offline: true };
}

async function fileWish(raw) {
  if (await serverUp()) {
    const r = await api('POST', '/api/wishlist', raw);
    if (r.ok) return { ...r.body, online: true };
  }
  return fileWishOffline(raw);
}

// ── QUEST BOARD ────────────────────────────────────────────────────────────
function addQuestOffline(raw) {
  ensureDir(QUESTS_EXTRA);
  const list = Array.isArray(loadJson(QUESTS_EXTRA, [])) ? loadJson(QUESTS_EXTRA, []) : [];
  const id = String(raw.id || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  const title = String(raw.title || '').trim().slice(0, 100);
  if (!id || !title) return { error: 'id + title required' };
  if (list.find(q => q.id === id)) return { id, existed: true };
  const q = {
    id, realm: String(raw.realm || 'foundation').slice(0, 24),
    title, where: String(raw.where || '').slice(0, 120),
    do: String(raw.do || '').slice(0, 300),
    reward: String(raw.reward || '✅ Verified').slice(0, 40),
    test: true
  };
  if (raw.target) q.target = String(raw.target).slice(0, 40);
  if (raw.minRank) q.minRank = String(raw.minRank).slice(0, 24);
  if (raw.wishId) q.wishId = String(raw.wishId).slice(0, 40);
  list.push(q);
  saveJson(QUESTS_EXTRA, list);
  return { id, offline: true };
}

async function addQuest(raw) {
  if (await serverUp()) {
    const r = await api('POST', '/api/quests/add', raw);
    if (r.ok) return { ...r.body, online: true };
  }
  return addQuestOffline(raw);
}

// ── R&D LOG ────────────────────────────────────────────────────────────────
function recordRndLogOffline(raw) {
  ensureDir(RND_LOG);
  const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
  const kinds = ['log', 'claim', 'release', 'freeze', 'unfreeze'];
  const entry = {
    t: new Date().toISOString(),
    agent: clip(raw.agent, 40) || 'quality-bridge',
    area: clip(raw.area, 60) || 'quality-gate',
    kind: kinds.includes(raw.kind) ? raw.kind : 'log',
    what: clip(raw.what, 800)
  };
  if (raw.next) entry.next = clip(raw.next, 400);
  fs.appendFileSync(RND_LOG, JSON.stringify(entry) + '\n');
  return { entry, offline: true };
}

async function recordRndLog(raw) {
  if (await serverUp()) {
    const r = await api('POST', '/api/rnd/log', raw);
    if (r.ok) return { ...r.body, online: true };
  }
  return recordRndLogOffline(raw);
}

// ── TREE-TRUNK LEAF ────────────────────────────────────────────────────────
function recordLeafOffline(raw) {
  ensureDir(TREE_LEAVES);
  const clip = (s, n) => typeof s === 'string' ? s.slice(0, n) : null;
  const kindRe = /^[a-z0-9][a-z0-9-]{1,39}$/;
  const w = raw.what || {};
  if (!w.kind || !kindRe.test(w.kind)) return { error: 'what.kind kebab-case required' };
  const leaf = { leaf: 1, when: new Date().toISOString(), who: clip(raw.who, 80) || null, witness: 'quality-bridge', what: { kind: w.kind } };
  if (w.ref != null) leaf.what.ref = clip(String(w.ref), 120);
  if (w.note != null) leaf.what.note = clip(String(w.note), 200);
  if (raw.where && typeof raw.where === 'object') leaf.where = raw.where;
  fs.appendFileSync(TREE_LEAVES, JSON.stringify(leaf) + '\n');
  return { leaf, offline: true };
}

async function recordLeaf(raw) {
  if (await serverUp()) {
    const r = await api('POST', '/api/tree/leaf', raw);
    if (r.ok) return { ...r.body, online: true };
  }
  return recordLeafOffline(raw);
}

// ── TEST RUNNER ────────────────────────────────────────────────────────────
function runTests() {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--test', '--test-concurrency=1', '--test-reporter=tap', 'test/*.test.js', 'test/*.test.mjs'], { cwd: process.cwd(), env: process.env });
    let out = '', err = '';
    child.stdout.on('data', c => out += c);
    child.stderr.on('data', c => err += c);
    child.on('close', code => {
      const failures = [];
      const lines = out.split('\n');
      let current = null;
      let buffer = [];
      for (const line of lines) {
        const m = line.match(/^not ok \d+ - (.*)/);
        if (m) {
          if (current) failures.push({ name: current.name, detail: buffer.join('\n').trim() });
          current = { name: m[1] };
          buffer = [line];
        } else if (current) {
          buffer.push(line);
          if (/^ok \d+ |^# |^1\.\./.test(line)) {
            failures.push({ name: current.name, detail: buffer.slice(0, -1).join('\n').trim() });
            current = null; buffer = [];
          }
        }
      }
      if (current) failures.push({ name: current.name, detail: buffer.join('\n').trim() });
      resolve({ ok: code === 0, code, stdout: out, stderr: err, failures });
    });
  });
}

module.exports = {
  serverUp,
  api,
  fileWish,
  addQuest,
  recordRndLog,
  recordLeaf,
  runTests
};
