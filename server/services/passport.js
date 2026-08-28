'use strict';
/* passport.js — 🪪 PP1 (rnd/IDENTIKEY-PASSPORT.md): the profile card, keyed to the sovereign
 * IdentiKey. The card is a PROJECTION of data we already keep — identity (identikey), rank +
 * medallions (ranks.js), and stats derived from the live ledgers (wishlist, quest presses, skill
 * library). The ONLY stored-and-editable bits are portrait/bio/role/displayName/handle, and those
 * can be set ONLY by the key-holder (a signed request, verified the same way as /api/identikey).
 *
 *   GET  /api/passport/:name     -> the projected card (public read; 404 if the key never announced)
 *   POST /api/passport           -> { pub, name, statement, ts, sig } where statement = JSON of the
 *        editable profile; verified by the key, name must derive from the key. Owner-only edit.
 *   GET  /api/passport            -> the roll (names + rank + role), for a room roster
 */
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');
const ranks = require('../../public/farmforge/lib/ranks.js');
const questsCatalog = require('./quests.js');   // .QUESTS only — never re-mount, quests.js is already mounted once in index.js

function readJSON(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'passports.json');
  const IDFILE = path.join(DATA_DIR, 'identikeys.json');
  const WISH = path.join(DATA_DIR, 'wishlist.json');
  const QUESTS = path.join(DATA_DIR, 'quests.json');
  const PRESSES = path.join(DATA_DIR, 'quest-presses.jsonl');
  const SKILLS = path.join(DATA_DIR, '..', 'game-workspace', 'skills-library.json');
  const TOKENS = path.join(DATA_DIR, 'skroll-tokens.json');   // 📜 the upgrade token (miniship Phase 5)

  let cards = readJSON(FILE, {});
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(cards, null, 2)); } catch (e) {} }
  const CLEAN = (s, n) => String(s == null ? '' : s).slice(0, n || 200);

  // done-count for a quest-board handle → the rank ladder position
  function questsWalked(handle) {
    if (!handle) return 0;
    const st = readJSON(QUESTS, { statuses: {} }).statuses || {};
    let n = 0;
    for (const qid in st) { const v = st[qid][handle]; const s = (v && typeof v === 'object') ? v.state : v; if (s === 'done') n++; }
    return n;
  }
  // same shape as questsWalked() above, but the ids themselves — ranks.medallionsFor() needs
  // "which quests", not just "how many", to know which realms are fully complete.
  function doneQuestIds(handle) {
    if (!handle) return [];
    const st = readJSON(QUESTS, { statuses: {} }).statuses || {};
    const ids = [];
    for (const qid in st) { const v = st[qid][handle]; const s = (v && typeof v === 'object') ? v.state : v; if (s === 'done') ids.push(qid); }
    return ids;
  }
  // stats projected from the ledgers, keyed by the person's display handle / `by`
  function stats(handle) {
    const wl = readJSON(WISH, []);
    const byMe = (w) => (w.context && w.context.by === handle) || w.agent === handle;
    const skills = readJSON(SKILLS, {});
    let deeds = [];
    try { deeds = fs.readFileSync(PRESSES, 'utf8').trim().split('\n').map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter((e) => e && e.user === handle).slice(-6).reverse(); } catch (e) {}
    return {
      wishesPlanted: wl.filter(byMe).length,
      ringsGranted: wl.filter((w) => w.helper === handle && (w.status === 'done' || w.status === 'granted')).length,
      skillsKept: Object.values(skills).filter((s) => s.by === handle).length,
      skillsCast: Object.values(skills).filter((s) => s.by === handle).reduce((a, s) => a + (s.casts || 0), 0),
      questsWalked: questsWalked(handle),
      deeds: deeds.map((d) => ({ what: d.state, quest: d.id, when: d.ts })),
    };
  }

  function projectCard(name) {
    const idk = readJSON(IDFILE, {})[name];
    if (!idk) return null;
    const c = cards[name] || {};
    const handle = c.handle || c.displayName || null;
    const st = stats(handle);
    const rank = ranks.rankFor(st.questsWalked);
    // closes the previously-empty medallions gap (bd dashboard_v3-y0vo.5) — same public
    // quest-completion data rank is already derived from, not gated by `hidden` (achievement
    // data, not personal text, same treatment as rank/stats below). Deliberately NOT derived
    // from Mirror content — reflections stay unconditionally private, no exception, ever.
    const medallions = ranks.medallionsFor(questsCatalog.QUESTS, doneQuestIds(handle));
    // 📜 the upgrade token (miniship Phase 5): a claimed master-scroll grant shows as a deed on the
    // card. Read from the same store skroll-token.js writes — one grant, one source of truth.
    const token = readJSON(TOKENS, {})[name] || null;
    // AV6: `hidden` = the key-holder chose privacy — the public projection keeps only the
    // display name + rank; bio/portrait/handle/avatar-composition are withheld.
    const hid = !!c.hidden;
    return {
      name: name, short: 'wt1' + name.replace(/^wt1/, '').slice(0, 9), pub: idk.pub,
      firstSeen: idk.firstSeen, lastSeen: idk.lastSeen, presences: idk.count || 0,
      hidden: hid, medallions: medallions,
      token: token ? { token: token.token, at: token.at } : null,   // the upgrade token, if claimed
      profile: hid ? { displayName: c.displayName || null, role: null, bio: null, portrait: null, handle: null }
                   : { displayName: c.displayName || null, role: c.role || null, bio: c.bio || null, portrait: c.portrait || null, handle: handle },
      avatar: hid ? null : (c.avatar || null),   // AV6: the saved avatar/property composition (face, aura, model, layers…)
      rank: { name: rank.rank, belt: rank.belt, color: rank.color, toNext: rank.toNext, next: rank.next },
      stats: st,
    };
  }

  app.get('/api/passport/:name', (req, res) => {
    const card = projectCard(String(req.params.name));
    if (!card) return res.status(404).json({ error: 'no passport — that key has not announced (see /api/identikey/announce)' });
    res.json({ success: true, card });
  });

  app.get('/api/passport', (req, res) => {
    const names = Object.keys(readJSON(IDFILE, {}));
    res.json({ success: true, count: names.length, cards: names.slice(-50).map((n) => { const c = projectCard(n); return c && { name: n, short: c.short, rank: c.rank.name, belt: c.rank.belt, role: c.profile.role, displayName: c.profile.displayName, portrait: c.profile.portrait }; }).filter(Boolean) });
  });

  app.post('/api/passport', async (req, res) => {
    const b = req.body || {};
    if (!b.pub || !b.name || !b.sig || !b.statement || typeof b.ts !== 'number') return res.status(400).json({ error: 'pub, name, statement, ts, sig required' });
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ error: 'stale (ts skew > 5m)' });
    const v = await identikey.verifySig(b.pub, b.statement, b.ts, b.sig);
    if (!v.ok) return res.status(401).json({ error: 'signature did not verify', why: v.why });
    if (b.name !== v.name) return res.status(400).json({ error: 'name does not derive from key — you can only edit your OWN passport' });
    // the signed statement IS the profile (so the fields can't be tampered in flight)
    let prof; try { prof = JSON.parse(b.statement); } catch (e) { return res.status(400).json({ error: 'statement must be JSON profile' }); }
    // AV6 fix: PARTIAL saves must PRESERVE — the old Object.assign wrote `undefined` over any
    // field the statement omitted, so an avatar-only save silently wiped displayName/bio/etc.
    // Now: only fields present in the signed statement are written.
    cards[b.name] = cards[b.name] || {};
    const _put = (k, v) => { if (v) cards[b.name][k] = v; };
    _put('displayName', CLEAN(prof.displayName, 40));
    _put('role', CLEAN(prof.role, 80));
    _put('bio', CLEAN(prof.bio, 300));
    _put('portrait', CLEAN(prof.portrait, 400));
    _put('handle', CLEAN(prof.handle, 40));
    cards[b.name].updated = new Date().toISOString();
    // AV6: hidden flag — an explicit boolean in the signed statement flips it either way.
    if (typeof prof.hidden === 'boolean') cards[b.name].hidden = prof.hidden;
    // AV6: avatar/property composition — MERGED field-by-field (the forge saves face/aura,
    // the room Studio saves model/layers/head; neither may clobber the other's fields).
    // Signed by the key like everything else; capped so a composition can't balloon the store.
    if (prof.avatar && typeof prof.avatar === 'object' && !Array.isArray(prof.avatar)) {
      let sz = 0; try { sz = JSON.stringify(prof.avatar).length; } catch (e) { sz = Infinity; }
      if (sz <= 4096) {
        const cur = (cards[b.name].avatar && typeof cards[b.name].avatar === 'object') ? cards[b.name].avatar : {};
        cards[b.name].avatar = Object.assign({}, cur, prof.avatar);
      }
    }
    save();
    res.json({ success: true, card: projectCard(b.name) });
  });

  // 📷 PP2b: owner-signed portrait upload. Client resizes to a small square, sends base64; we
  // sniff the type, cap the size, write to data/portraits/<name>.<ext>, and set the card's
  // portrait to the served URL. Signed by the key (name-derives-from-key) — only you set yours.
  const PDIR = path.join(DATA_DIR, 'portraits');
  try { fs.mkdirSync(PDIR, { recursive: true }); } catch (e) {}
  const SNIFF = [
    { ext: 'png', hex: '89504e47' }, { ext: 'jpg', hex: 'ffd8ff' },
    { ext: 'gif', hex: '47494638' }, { ext: 'webp', hex: '52494646' },
  ];
  function sniff(buf) { const h = buf.slice(0, 4).toString('hex'); for (const s of SNIFF) if (h.indexOf(s.hex) === 0) return s.ext; return null; }
  const MIME = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

  app.post('/api/passport/portrait', async (req, res) => {
    const b = req.body || {};
    if (!b.pub || !b.name || !b.sig || typeof b.ts !== 'number' || !b.image) return res.status(400).json({ error: 'pub, name, ts, sig, image required' });
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ error: 'stale (ts skew > 5m)' });
    const v = await identikey.verifySig(b.pub, 'portrait-upload', b.ts, b.sig);   // proves ownership (TLS covers the image bytes)
    if (!v.ok) return res.status(401).json({ error: 'signature did not verify', why: v.why });
    if (b.name !== v.name) return res.status(400).json({ error: 'name does not derive from key' });
    let raw; try { raw = Buffer.from(String(b.image).replace(/^data:[^,]*,/, ''), 'base64'); } catch (e) { return res.status(400).json({ error: 'bad base64' }); }
    if (raw.length > 500 * 1024) return res.status(413).json({ error: 'portrait too large (500KB cap — resize smaller)' });
    const ext = sniff(raw); if (!ext) return res.status(400).json({ error: 'not a png/jpg/gif/webp image' });
    // one file per key (overwrite); clean any prior ext for this name
    for (const e of Object.keys(MIME)) { try { fs.unlinkSync(path.join(PDIR, b.name + '.' + e)); } catch (_) {} }
    try { fs.writeFileSync(path.join(PDIR, b.name + '.' + ext), raw); } catch (e) { return res.status(500).json({ error: 'write failed' }); }
    const url = '/api/passport/portrait/' + b.name;
    cards[b.name] = Object.assign(cards[b.name] || {}, { portrait: url, updated: new Date().toISOString() });
    save();
    res.json({ success: true, url, card: projectCard(b.name) });
  });

  app.get('/api/passport/portrait/:name', (req, res) => {
    const name = String(req.params.name).replace(/[^a-z0-9]/gi, '');   // wt1<base32> only — no path escape
    for (const e of Object.keys(MIME)) { const f = path.join(PDIR, name + '.' + e); if (fs.existsSync(f)) { res.type(MIME[e]); return fs.createReadStream(f).pipe(res); } }
    res.status(404).end();
  });

  console.log('[passport] /api/passport ready — ' + Object.keys(cards).length + ' card(s), keyed to IdentiKey');
  return { projectCard };
};

// self-test: node server/services/passport.js
if (require.main === module) {
  const assert = require('assert');
  assert.strictEqual(typeof identikey.verifySig, 'function', 'reuses identikey verify');
  assert.strictEqual(ranks.rankFor(5).rank, 'Captain', 'rank ladder wired');
  assert.strictEqual(ranks.rankFor(0).rank, 'Cadet', 'unranked = Cadet');
  console.log('passport self-test: 3/3 OK');
}
