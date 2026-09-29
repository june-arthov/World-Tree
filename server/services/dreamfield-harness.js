/* dreamfield-harness.js — Plan 18: personal-only account, inventory, and onboarding layer.
 *
 *   GET  /api/dreamfield/harness/:wt1        -> read the user's private harness
 *   POST /api/dreamfield/harness/:wt1        -> update profile / inventory / prefs
 *   POST /api/dreamfield/harness/:wt1/invite -> mint a friend-invite token
 *   POST /api/dreamfield/harness/:wt1/friend   -> accept an invite
 *
 * Every mutating request must be signed with the owner's IdentiKey. The server verifies
 * the signature via identikey.js and trusts NOTHING in the body for identity.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');

const MAX_INVITES = 100;
const MAX_FRIENDS = 200;

const DEFAULT_DATA_DIR = '/root/dashboard_v3/data';
const HARNESS_FILE = (d) => path.join(d || DEFAULT_DATA_DIR, 'dreamfield-harness.json');

function loadHarnessAt(file) {
  try { if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch (e) {}
  return {};
}
function saveHarnessAt(file, h) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(h, null, 2));
  } catch (e) {}
}
function touchHarnessAt(h, name) {
  if (!h[name]) {
    h[name] = {
      createdAt: new Date().toISOString(),
      spawn: null,
      profile: { displayName: '', avatar: '', bio: '', deviceTier: '' },
      inventory: { version: 1, items: [] },
      ledger: [],
      social: { friends: [], blocked: [], invites: [] },
      prefs: { spawnOnLogin: 'last', hud: 'default', forge: {} },
    };
  }
  return h[name];
}

function appendItem(DATA_DIR, name, item) {
  const file = HARNESS_FILE(DATA_DIR);
  const h = loadHarnessAt(file);
  const rec = touchHarnessAt(h, name);
  const clean = {
    id: item.id || ('item-' + Date.now()),
    kind: String(item.kind || 'other').slice(0, 24),
    name: String(item.name || '').slice(0, 80),
    url: String(item.url || '').slice(0, 500),
    pool: String(item.pool || '').slice(0, 24),
    at: new Date().toISOString(),
  };
  rec.inventory.items.push(clean);
  rec.inventory.version++;
  rec.ledger.push({ at: clean.at, event: 'item-acquired', itemId: clean.id, kind: clean.kind });
  saveHarnessAt(file, h);
  return clean;
}

module.exports.appendItem = appendItem;
module.exports.loadHarnessAt = loadHarnessAt;
module.exports.saveHarnessAt = saveHarnessAt;

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'dreamfield-harness.json');
  function load() {
    try { if (fs.existsSync(FILE)) return JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch (e) {}
    return {};
  }
  function save(h) {
    try {
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(h, null, 2));
    } catch (e) {}
  }
  function touch(h, name) {
    if (!h[name]) {
      h[name] = {};
    }
    const defaults = {
      createdAt: new Date().toISOString(),
      spawn: null,
      profile: { displayName: '', avatar: '', bio: '', deviceTier: '' },
      inventory: { version: 1, items: [] },
      ledger: [],
      social: { friends: [], blocked: [], invites: [], federated: [] },
      prefs: { spawnOnLogin: 'last', hud: 'default', forge: {} },
    };
    for (const key of Object.keys(defaults)) {
      if (h[name][key] === undefined) h[name][key] = defaults[key];
    }
    // Deep-merge missing sub-fields for forward compatibility.
    if (!h[name].profile) h[name].profile = defaults.profile;
    else for (const k of Object.keys(defaults.profile)) if (h[name].profile[k] === undefined) h[name].profile[k] = defaults.profile[k];
    if (!h[name].social) h[name].social = defaults.social;
    else for (const k of Object.keys(defaults.social)) if (!Array.isArray(h[name].social[k])) h[name].social[k] = defaults.social[k];
    if (!h[name].inventory) h[name].inventory = defaults.inventory;
    if (!h[name].prefs) h[name].prefs = defaults.prefs;
    else for (const k of Object.keys(defaults.prefs)) if (h[name].prefs[k] === undefined) h[name].prefs[k] = defaults.prefs[k];
    return h[name];
  }

  async function requireOwnerHeaders(req, res) {
    const wt1 = String(req.params.wt1 || '').trim();
    const pub = String(req.query.pub || req.headers['x-identikey-pub'] || '').trim();
    const sig = String(req.query.sig || req.headers['x-identikey-sig'] || '').trim();
    const ts = parseInt(req.query.ts || req.headers['x-identikey-ts'] || '0', 10);
    if (!wt1 || !pub || !sig || !ts) { res.status(401).json({ error: 'harness read requires pub/sig/ts (query or header)' }); return null; }
    if (Math.abs(Date.now() - ts) > 5 * 60000) { res.status(400).json({ error: 'stale (ts skew > 5m)' }); return null; }
    const scope = req.path.includes('/cross') ? 'harness' : 'harness';
    const v = await identikey.verifySig(pub, scope + '|' + wt1 + '|' + ts, ts, sig);
    if (!v.ok) { res.status(401).json({ error: v.why || 'signature did not verify' }); return null; }
    if (v.name !== wt1) { res.status(403).json({ error: 'key does not own ' + wt1 }); return null; }
    return { wt1, pub };
  }

  async function requireOwner(req, res) {
    const wt1 = String(req.params.wt1 || '').trim();
    const b = req.body || {};
    if (!wt1 || !b.pub || !b.sig || typeof b.ts !== 'number') {
      res.status(400).json({ error: 'wt1, pub, sig, ts required' }); return null;
    }
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) {
      res.status(400).json({ error: 'stale (ts skew > 5m)' }); return null;
    }
    const scope = req.path.includes('/invite') ? 'harness-invite'
      : req.path.includes('/friend') ? 'harness-friend'
      : 'harness';
    const stmt = scope + '|' + wt1 + '|' + b.ts;
    const v = await identikey.verifySig(b.pub, stmt, b.ts, b.sig);
    if (!v.ok) { res.status(401).json({ error: v.why || 'signature did not verify' }); return null; }
    if (v.name !== wt1) { res.status(403).json({ error: 'key does not own ' + wt1 }); return null; }
    return { wt1, pub: b.pub };
  }

  // ── Read harness (signed) ─────────────────────────────────────────────────
  app.get('/api/dreamfield/harness/:wt1', async (req, res) => {
    // GET cannot carry a body reliably; require signature in query/header instead
    const wt1 = String(req.params.wt1 || '').trim();
    const pub = String(req.query.pub || req.headers['x-identikey-pub'] || '').trim();
    const sig = String(req.query.sig || req.headers['x-identikey-sig'] || '').trim();
    const ts = parseInt(req.query.ts || req.headers['x-identikey-ts'] || '0', 10);
    if (!pub || !sig || !ts) return res.status(401).json({ error: 'harness read requires pub/sig/ts (query or header)' });
    if (Math.abs(Date.now() - ts) > 5 * 60000) return res.status(400).json({ error: 'stale (ts skew > 5m)' });
    const v = await identikey.verifySig(pub, 'harness|' + wt1 + '|' + ts, ts, sig);
    if (!v.ok) return res.status(401).json({ error: v.why || 'signature did not verify' });
    if (v.name !== wt1) return res.status(403).json({ error: 'key does not own ' + wt1 });
    const h = load();
    const rec = touch(h, wt1);
    // never return the full internal ledger raw; redact if needed later
    res.json({ ok: true, wt1, profile: rec.profile, inventory: rec.inventory, social: rec.social, prefs: rec.prefs, spawn: rec.spawn });
  });

  // ── Update harness (signed POST) ───────────────────────────────────────────
  app.post('/api/dreamfield/harness/:wt1', require('express').json({ limit: '64kb' }), async (req, res) => {
    const owner = await requireOwner(req, res); if (!owner) return;
    const b = req.body || {};
    const h = load();
    const rec = touch(h, owner.wt1);
    if (b.profile && typeof b.profile === 'object') {
      if (typeof b.profile.displayName === 'string') rec.profile.displayName = b.profile.displayName.slice(0, 60);
      if (typeof b.profile.avatar === 'string') rec.profile.avatar = b.profile.avatar.slice(0, 200);
      if (typeof b.profile.bio === 'string') rec.profile.bio = b.profile.bio.slice(0, 400);
      if (['low', 'mid', 'high'].includes(b.profile.deviceTier)) rec.profile.deviceTier = b.profile.deviceTier;
    }
    if (b.prefs && typeof b.prefs === 'object') {
      if (['last', 'gate'].includes(b.prefs.spawnOnLogin)) rec.prefs.spawnOnLogin = b.prefs.spawnOnLogin;
      if (typeof b.prefs.hud === 'string') rec.prefs.hud = b.prefs.hud.slice(0, 40);
      if (b.prefs.forge && typeof b.prefs.forge === 'object') {
        rec.prefs.forge = Object.assign({}, rec.prefs.forge || {}, b.prefs.forge);
      }
    }
    rec.updatedAt = new Date().toISOString();
    rec.ledger.push({ at: rec.updatedAt, event: 'profile-update' });
    save(h);
    res.json({ ok: true, wt1: owner.wt1, profile: rec.profile, prefs: rec.prefs });
  });

  // ── Mint an invite token ──────────────────────────────────────────────────
  app.post('/api/dreamfield/harness/:wt1/invite', require('express').json({ limit: '16kb' }), async (req, res) => {
    const owner = await requireOwner(req, res); if (!owner) return;
    const h = load();
    const rec = touch(h, owner.wt1);
    if (rec.social.invites.length >= MAX_INVITES) return res.status(507).json({ error: 'invite cap reached' });
    const token = {
      from: owner.wt1,
      id: require('crypto').randomUUID ? require('crypto').randomUUID() : ('inv-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)),
      at: new Date().toISOString(),
      uses: 0,
      maxUses: 1,
    };
    rec.social.invites.push(token);
    save(h);
    res.json({ ok: true, token });
  });

  // ── Accept an invite ───────────────────────────────────────────────────────
  app.post('/api/dreamfield/harness/:wt1/friend', require('express').json({ limit: '16kb' }), async (req, res) => {
    const owner = await requireOwner(req, res); if (!owner) return;
    const b = req.body || {};
    if (!b.inviteId) return res.status(400).json({ error: 'inviteId required' });
    const h = load();
    const rec = touch(h, owner.wt1);
    if (rec.social.friends.length >= MAX_FRIENDS) return res.status(507).json({ error: 'friend cap reached' });
    // Find the invite in ANY harness (public invite id lookup across all records)
    let fromName = null, invite = null;
    for (const [name, r] of Object.entries(h)) {
      const inv = (r.social && r.social.invites || []).find(i => i.id === b.inviteId && i.from === name);
      if (inv) { fromName = name; invite = inv; break; }
    }
    if (!invite) return res.status(404).json({ error: 'invite not found' });
    if (invite.uses >= invite.maxUses) return res.status(409).json({ error: 'invite already used' });
    invite.uses++;
    if (!rec.social.friends.includes(fromName)) rec.social.friends.push(fromName);
    const fromRec = touch(h, fromName);
    if (!fromRec.social.friends.includes(owner.wt1)) fromRec.social.friends.push(owner.wt1);
    rec.ledger.push({ at: new Date().toISOString(), event: 'friend-accept', with: fromName });
    fromRec.ledger.push({ at: new Date().toISOString(), event: 'friend-added', with: owner.wt1 });
    save(h);
    res.json({ ok: true, friend: fromName });
  });

  // ── Append an owned item to the harness inventory (called by other services after a save) ─────
  app.post('/api/dreamfield/harness/:wt1/item', require('express').json({ limit: '16kb' }), async (req, res) => {
    const owner = await requireOwner(req, res); if (!owner) return;
    const b = req.body || {};
    if (!b.item || typeof b.item !== 'object') return res.status(400).json({ error: 'item object required' });
    const h = load();
    const rec = touch(h, owner.wt1);
    const item = {
      id: b.item.id || ('item-' + Date.now()),
      kind: String(b.item.kind || 'other').slice(0, 24),
      name: String(b.item.name || '').slice(0, 80),
      url: String(b.item.url || '').slice(0, 500),
      pool: String(b.item.pool || '').slice(0, 24),
      at: new Date().toISOString(),
    };
    rec.inventory.items.push(item);
    rec.inventory.version++;
    rec.ledger.push({ at: item.at, event: 'item-acquired', itemId: item.id, kind: item.kind });
    save(h);
    res.json({ ok: true, item, count: rec.inventory.items.length });
  });

  // ── Cross-inventory: merge harness items, asset-index owned rows, and dreamballs ──────────────
  app.get('/api/dreamfield/harness/:wt1/cross', async (req, res) => {
    const owner = await requireOwnerHeaders(req, res); if (!owner) return;
    const h = load();
    const rec = h[owner.wt1] || {};
    const items = [];

    // 1. Harness inventory (already includes library + dreamball saves from Phase 5)
    (rec.inventory && rec.inventory.items || []).forEach((it) => {
      items.push(Object.assign({}, it, { source: 'harness' }));
    });

    // 2. Asset-index rows owned by this wt1
    try {
      const assetIndex = require('./asset-index');
      const http = require('http');
      const rows = await new Promise((resolve) => {
        const r = http.request({ hostname: '127.0.0.1', port: 3000, path: '/api/assets/index', method: 'GET' }, (resp) => {
          let d = ''; resp.on('data', c => d += c); resp.on('end', () => { try { resolve(JSON.parse(d).items || []); } catch (e) { resolve([]); } });
        });
        r.on('error', () => resolve([])); r.end();
      });
      rows.filter((it) => it.owner === owner.wt1).forEach((it) => {
        items.push({ id: it.name, kind: it.kind, name: it.name, url: it.url, pool: it.pool, at: new Date(it.at).toISOString(), source: 'asset-index' });
      });
    } catch (e) {}

    // 3. Dreamballs from inventory service
    try {
      const invFile = path.join(DATA_DIR, 'inventory.json');
      let inv = {};
      try { inv = JSON.parse(fs.readFileSync(invFile, 'utf8')); } catch (e) {}
      const shelf = inv[owner.wt1];
      if (shelf && Array.isArray(shelf.balls)) {
        shelf.balls.forEach((b) => {
          items.push({ id: b.id, kind: 'dreamball', name: b.name, url: '/api/inventory/' + encodeURIComponent(owner.wt1), pool: 'inventory', at: b.created, source: 'dreamball' });
        });
      }
    } catch (e) {}

    res.json({ ok: true, wt1: owner.wt1, count: items.length, items });
  });

  // ── Give an item to a friend ─────────────────────────────────────────────────
  app.post('/api/dreamfield/harness/:wt1/give', require('express').json({ limit: '16kb' }), async (req, res) => {
    const owner = await requireOwner(req, res); if (!owner) return;
    const b = req.body || {};
    if (!b.to || !b.itemId) return res.status(400).json({ error: 'to (friend wt1) and itemId required' });
    const h = load();
    const rec = h[owner.wt1];
    if (!rec || !rec.social || !rec.social.friends.includes(b.to)) return res.status(403).json({ error: 'not friends with ' + b.to });
    const itemIdx = (rec.inventory && rec.inventory.items || []).findIndex((it) => it.id === b.itemId);
    if (itemIdx < 0) return res.status(404).json({ error: 'item not found in your harness' });
    const item = rec.inventory.items[itemIdx];
    rec.inventory.items.splice(itemIdx, 1);
    rec.inventory.version++;
    rec.ledger.push({ at: new Date().toISOString(), event: 'item-given', itemId: item.id, to: b.to });
    const toRec = touch(h, b.to);
    toRec.inventory.items.push(Object.assign({}, item, { id: item.id + '-gift', from: owner.wt1, at: new Date().toISOString() }));
    toRec.inventory.version++;
    toRec.ledger.push({ at: new Date().toISOString(), event: 'item-received', itemId: item.id, from: owner.wt1 });
    save(h);
    res.json({ ok: true, given: item.id, to: b.to });
  });

  // ── Cross-VPS federation: return birth record for the user to sign locally ───
  app.get('/api/dreamfield/harness/:wt1/cert', async (req, res) => {
    const owner = await requireOwnerHeaders(req, res); if (!owner) return;
    const h = load();
    const rec = h[owner.wt1];
    if (!rec || !rec.spawn || !rec.spawn.address) return res.status(404).json({ error: 'no spawn record' });
    const cert = {
      v: 1,
      wt1: owner.wt1,
      pub: owner.pub,
      address: rec.spawn.address,
      born: rec.createdAt,
      at: Date.now(),
      host: req.headers.host || 'self'
    };
    res.json({ ok: true, cert, statement: 'df1-cert|' + owner.wt1 + '|' + cert.at });
  });

  // ── Accept a foreign birth certificate as a federated friend pointer ────────
  app.post('/api/dreamfield/harness/:wt1/federate', require('express').json({ limit: '16kb' }), async (req, res) => {
    const owner = await requireOwner(req, res); if (!owner) return;
    const b = req.body || {};
    if (!b.cert || !b.certSig || !b.cert.wt1 || !b.cert.pub || !b.cert.address || typeof b.cert.at !== 'number') return res.status(400).json({ error: 'cert + certSig required with wt1/pub/address/at(number)' });
    const ts = b.cert.at;
    const stmt = 'df1-cert|' + b.cert.wt1 + '|' + b.cert.at;
    const v = await identikey.verifySig(b.cert.pub, stmt, ts, b.certSig);
    if (!v.ok || v.name !== b.cert.wt1) return res.status(401).json({ error: 'certificate signature did not verify' });
    const h = load();
    const rec = touch(h, owner.wt1);
    if (!(rec.social.federated || []).find((f) => f.wt1 === b.cert.wt1)) {
      rec.social.federated.push({ wt1: b.cert.wt1, address: b.cert.address, host: b.cert.host || 'unknown', at: b.cert.at, since: new Date().toISOString() });
      rec.ledger.push({ at: new Date().toISOString(), event: 'federate', with: b.cert.wt1, host: b.cert.host });
      save(h);
    }
    res.json({ ok: true, federated: b.cert.wt1 });
  });

  console.log('[dreamfield-harness] /api/dreamfield/harness ready — personal layer');
};

// Re-expose helpers after the mount assignment so other services can append items directly.
module.exports.appendItem = appendItem;
module.exports.loadHarnessAt = loadHarnessAt;
module.exports.saveHarnessAt = saveHarnessAt;
