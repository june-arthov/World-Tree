'use strict';
/* world-api.js — K1 + K4 (rnd/FUTURE-ARCHITECTURE-UTOPIA.md): the WORLD API + the PERCEPTION
 * ENDPOINT. The reframe of scape user/dev: every world mutation is a NAMED, BOUNDED, PERMISSIONED,
 * LEDGERED VERB, and the world is a QUERYABLE SCENE GRAPH — humans, the council, and future
 * visiting agents all build and see through the SAME lane (the shape UE5.8/Unity/Roblox all just
 * shipped; ours rides organs we already trust).
 *
 *   GET  /api/world/verbs         — the self-describing contract (MCP-shaped manifest)
 *   POST /api/world/act           — { verb, params } -> executes one bounded verb
 *   GET  /api/world/scene/:slug   — K4: the scene-graph projection (how AI sees):
 *                                   room -> living objects (kind/pos/owner) -> players (name,
 *                                   consent) -> wish-context. Pixels stay eyecheck's channel.
 *
 * LAW OF THE LANE:
 * - Verbs act through broadcastToRoom + kinded.record — so every act reaches LIVE clients,
 *   PERSISTS conflict-safely (CA5 tombstone law), and lands in the K3 EVENT LOG automatically.
 *   No side doors: the API cannot do anything the WS lane couldn't.
 * - Permission: local callers (the council's lane) or authed users; guests use the scapes.
 *   Kind allowlist + the kinded-store size caps bound WHAT can be written.
 * - Ledgered: each act also logs a 'world-act' event naming WHO (by) and WHY (why) — the wish
 *   circuitry's provenance, on every mutation.
 */
const path = require('path');

const KIND_OK = { wish: 1, node: 1, media: 1, light: 1, audionode: 1, audiozone: 1, vizwave: 1, feedevt: 1, skynode: 1, env: 1, behavior: 1 };   // behavior = K11 creator graphs (validated client-side by the closed vocabulary)

// pure: validate + shape one act request -> {ok, verb, params} | {ok:false, error}
function shapeAct(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'body required' };
  const verb = String(body.verb || '').slice(0, 40);
  const p = (body.params && typeof body.params === 'object') ? body.params : {};
  if (!verb) return { ok: false, error: 'verb required' };
  if (verb === 'scene.spawn' || verb === 'scene.update') {
    if (!p.room || !p.object || typeof p.object !== 'object') return { ok: false, error: 'params.room + params.object required' };
    if (verb === 'scene.spawn' && !KIND_OK[p.object.kind]) return { ok: false, error: 'kind not allowed: ' + p.object.kind };
    if (!p.object.id) return { ok: false, error: 'object.id required' };
    return { ok: true, verb, params: p };
  }
  if (verb === 'scene.remove') {
    if (!p.room || !p.id) return { ok: false, error: 'params.room + params.id required' };
    return { ok: true, verb, params: p };
  }
  if (verb === 'say') {
    if (!p.room || !p.text) return { ok: false, error: 'params.room + params.text required' };
    return { ok: true, verb, params: { room: p.room, text: String(p.text).slice(0, 400), as: String(p.as || 'World API').slice(0, 40) } };
  }
  if (verb === 'wish.raise') {
    if (!p.text) return { ok: false, error: 'params.text required' };
    return { ok: true, verb, params: p };
  }
  if (verb === 'skill.save') {
    const name = String(p.name || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
    if (!name) return { ok: false, error: 'params.name required (a-z0-9_-)' };
    if (!Array.isArray(p.steps) || !p.steps.length || p.steps.length > 20) return { ok: false, error: '1-20 steps required' };
    for (const st of p.steps) {
      const inner = shapeAct(st);
      if (!inner.ok) return { ok: false, error: 'step invalid: ' + inner.error };
      if (inner.verb.indexOf('skill.') === 0) return { ok: false, error: 'skills cannot nest skills' };
    }
    return { ok: true, verb, params: { name, description: String(p.description || '').slice(0, 200), steps: p.steps } };
  }
  if (verb === 'skill.cast') {
    const name = String(p.name || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
    if (!name || !p.room) return { ok: false, error: 'params.name + params.room required' };
    return { ok: true, verb, params: { name, room: p.room, vars: (p.vars && typeof p.vars === 'object') ? p.vars : {} } };
  }
  return { ok: false, error: 'unknown verb: ' + verb };
}

// pure (K7): substitute $room / $n tokens through a recipe's params (deep, strings only)
function substVars(value, vars) {
  if (typeof value === 'string') { let v = value; for (const k in vars) v = v.split('$' + k).join(String(vars[k])); return v; }
  if (Array.isArray(value)) return value.map((x) => substVars(x, vars));
  if (value && typeof value === 'object') { const o = {}; for (const k in value) o[k] = substVars(value[k], vars); return o; }
  return value;
}

const VERBS = [
  { verb: 'scene.spawn', params: 'room, object{id,kind,position,…}', scope: 'kinds: ' + Object.keys(KIND_OK).join('/'), does: 'add a kinded object — live clients see it, it persists (CA5), it lands in the event log' },
  { verb: 'scene.update', params: 'room, object{id,…patch}', scope: 'existing objects only (tombstone law: never resurrects)', does: 'patch a kinded object (move, retune, relabel)' },
  { verb: 'scene.remove', params: 'room, id', scope: 'tombstones, never hard-deletes', does: 'remove an object (kinded tombstone — late joiners never see it again)' },
  { verb: 'say', params: 'room, text, as', scope: '≤400 chars, named speaker', does: 'speak one line into room chat (the council voice lane)' },
  { verb: 'wish.raise', params: 'text, context{origin,by,why,…}', scope: 'wish circuitry', does: 'plant a wish on the tree with full origin circuitry' },
  { verb: 'skill.save', params: 'name, description, steps[{verb,params}]', scope: 'steps must be governed verbs; ≤20 steps; ≤100 skills', does: 'K7: keep a VERIFIED build recipe as a named, castable skill — builds compound instead of evaporating' },
  { verb: 'skill.cast', params: 'name, room, vars{}', scope: 'replays through the same act lane ($room/$n substituted)', does: 'K7: cast a library skill into a room — every step ledgered like any act' },
];

module.exports = function mount(app, ctx) {
  const { ROOMS_DIR, rooms, roomPlayers, broadcastToRoom, requireAuth, saveJsonAtomic } = ctx;
  const _kinded = require('../ws/kinded-store');
  const _evlog = require('../ws/eventlog');

  // local = the council's lane: loopback SOCKET and no X-Forwarded-For. (nginx proxies every real
  // visitor from loopback WITH an XFF header — socket alone would make the whole internet 'local'.)
  // ── K7: the skill library — verified recipes persisted, castable, capped ──
  const fs = require('fs');
  const SKILLS_FILE = path.join(ROOMS_DIR, '..', 'skills-library.json');
  let skills = {};
  try { skills = JSON.parse(fs.readFileSync(SKILLS_FILE, 'utf8')); } catch (e) { skills = {}; }
  function saveSkills() { try { saveJsonAtomic(SKILLS_FILE, skills); } catch (e) {} }

  const isLocal = (req) => {
    if (req.headers['x-forwarded-for']) return false;
    const ip = (req.socket && req.socket.remoteAddress) || '';
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  };
  const gate = (req, res, next) => { if (isLocal(req)) return next(); return requireAuth(req, res, next); };

  // ── the contract, self-describing (K1) ──
  app.get('/api/world/verbs', (req, res) => res.json({ success: true, verbs: VERBS, law: 'named, bounded, permissioned, ledgered — no side doors; acts flow through the same lane as the scapes' }));

  // ── act (K1) ──
  app.post('/api/world/act', gate, (req, res) => {
    const shaped = shapeAct(req.body);
    if (!shaped.ok) return res.status(400).json({ error: shaped.error });
    const { verb, params } = shaped;
    const by = String((req.body && req.body.by) || (req._user && req._user.email) || 'local-agent').slice(0, 60);
    const why = String((req.body && req.body.why) || '').slice(0, 200);
    const slug = params.room;
    if (['wish.raise', 'skill.save', 'skill.cast'].indexOf(verb) < 0 && !rooms[slug]) return res.status(404).json({ error: 'room not found: ' + slug });   // skill.cast checks its own room

    try {
      if (verb === 'scene.spawn' || verb === 'scene.update') {
        const action = verb === 'scene.spawn' ? 'add' : 'update';
        const od = params.object;
        const applied = _kinded.record(ROOMS_DIR, saveJsonAtomic, slug, action, od).changed;
        if (!applied && action === 'update') return res.status(409).json({ error: 'update refused (untracked or tombstoned id — the never-resurrect law)' });
        broadcastToRoom(slug, { type: 'room-object-sync', action, objectData: od, seq: Date.now(), playerId: 'world-api:' + by });
      } else if (verb === 'scene.remove') {
        const od = { id: params.id };
        _kinded.record(ROOMS_DIR, saveJsonAtomic, slug, 'remove', od);
        broadcastToRoom(slug, { type: 'room-object-sync', action: 'remove', objectData: od, seq: Date.now(), playerId: 'world-api:' + by });
      } else if (verb === 'say') {
        broadcastToRoom(slug, { type: 'room-chat', playerId: 'world-api', playerName: params.as, text: params.text, timestamp: Date.now() });
      } else if (verb === 'skill.save') {
        if (Object.keys(skills).length >= 100 && !skills[params.name]) return res.status(429).json({ error: 'library full (100 skills)' });
        skills[params.name] = { name: params.name, description: params.description, steps: params.steps, by, savedAt: new Date().toISOString(), casts: (skills[params.name] && skills[params.name].casts) || 0, v: 1 };
        saveSkills();
      } else if (verb === 'skill.cast') {
        const sk = skills[params.name];
        if (!sk) return res.status(404).json({ error: 'no such skill: ' + params.name });
        if (!rooms[params.room]) return res.status(404).json({ error: 'room not found: ' + params.room });
        sk.casts = (sk.casts || 0) + 1; saveSkills();
        const vars = Object.assign({}, params.vars, { room: params.room, n: sk.casts });
        const results = [];
        for (const st of sk.steps) {
          const step = shapeAct(substVars(st, vars));
          if (!step.ok) { results.push({ ok: false, error: step.error }); continue; }
          const sp = step.params;
          if (step.verb === 'scene.spawn' || step.verb === 'scene.update') {
            const action = step.verb === 'scene.spawn' ? 'add' : 'update';
            const ap = _kinded.record(ROOMS_DIR, saveJsonAtomic, sp.room, action, sp.object).changed;
            if (ap) broadcastToRoom(sp.room, { type: 'room-object-sync', action, objectData: sp.object, seq: Date.now(), playerId: 'skill:' + params.name });
            results.push({ ok: !!ap, verb: step.verb, id: sp.object.id });
          } else if (step.verb === 'scene.remove') {
            _kinded.record(ROOMS_DIR, saveJsonAtomic, sp.room, 'remove', { id: sp.id });
            broadcastToRoom(sp.room, { type: 'room-object-sync', action: 'remove', objectData: { id: sp.id }, seq: Date.now(), playerId: 'skill:' + params.name });
            results.push({ ok: true, verb: step.verb, id: sp.id });
          } else if (step.verb === 'say') {
            broadcastToRoom(sp.room, { type: 'room-chat', playerId: 'world-api', playerName: sp.as, text: sp.text, timestamp: Date.now() });
            results.push({ ok: true, verb: 'say' });
          }
        }
        try { _evlog.append(ROOMS_DIR, params.room, 'skill-cast', by, { skill: params.name, cast: sk.casts, steps: results.length, ok: results.filter(r => r.ok).length }); } catch (e) {}
        return res.json({ success: true, verb, skill: params.name, cast: sk.casts, results });
      } else if (verb === 'wish.raise') {
        // proxy through the wishlist's own lane (dedup/enrich/cap live there)
        const payload = JSON.stringify({ text: params.text, context: Object.assign({ origin: 'world-api', by }, params.context || {}) });
        const rq = require('http').request({ host: '127.0.0.1', port: 3000, path: '/api/wishlist', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } }, () => {});
        rq.on('error', () => {}); rq.write(payload); rq.end();
      }
      // K1 ledger line: who did what, why (the broadcast itself also landed in the K3 log)
      try { _evlog.append(ROOMS_DIR, slug || 'world', 'world-act', by, { verb, why, id: (params.object && params.object.id) || params.id || null }); } catch (e) {}
      res.json({ success: true, verb, by });
    } catch (e) {
      res.status(500).json({ error: 'act failed: ' + e.message });
    }
  });

  // ── K7: browse the library ──
  app.get('/api/world/skills', (req, res) => {
    res.json({ success: true, skills: Object.values(skills).map(sk => ({ name: sk.name, description: sk.description, steps: sk.steps.length, by: sk.by, casts: sk.casts || 0, savedAt: sk.savedAt })) });
  });

  // ── K9 (LAW 2): EXPORT YOUR STUFF — everything planted can be carried away, as a RIGHT.
  // Public read: each export exposes only what a visitor already receives (room replay is sent to
  // every guest; wishes and skills are public reads). Formats are versioned JSON — openly
  // documented, importable elsewhere, honest about what they are. Nobody is liberated inside a
  // container they can't leave.
  app.get('/api/world/export/room/:slug', (req, res) => {
    const slug = req.params.slug;
    if (!rooms[slug]) return res.status(404).json({ error: 'room not found' });
    let objects = [];
    try { objects = _kinded.snapshot(ROOMS_DIR, slug); } catch (e) {}
    res.setHeader('Content-Disposition', 'attachment; filename="' + slug + '-world-tree-export.json"');
    res.json({
      format: 'world-tree-room/1', exportedAt: new Date().toISOString(), room: slug,
      meta: { name: (rooms[slug] && rooms[slug].name) || slug },
      objects,
      note: 'living kinded objects (the shared world layer every visitor receives); scene GLBs are fetchable at /api/rooms/' + slug + '/scene',
    });
  });
  app.get('/api/world/export/wishes', (req, res) => {
    const by = String(req.query.by || '').slice(0, 60);
    try {
      const all = JSON.parse(require('fs').readFileSync(path.join(ROOMS_DIR, '..', '..', 'data', 'wishlist.json'), 'utf8'));
      const mine = by ? all.filter(w => (w.context && w.context.by === by) || w.agent === by) : all;
      res.setHeader('Content-Disposition', 'attachment; filename="wishes-export.json"');
      res.json({ format: 'world-tree-wishes/1', exportedAt: new Date().toISOString(), by: by || 'all', wishes: mine });
    } catch (e) { res.status(500).json({ error: 'export failed' }); }
  });
  app.get('/api/world/export/skills', (req, res) => {
    res.setHeader('Content-Disposition', 'attachment; filename="skills-export.json"');
    res.json({ format: 'world-tree-skills/1', exportedAt: new Date().toISOString(), skills });
  });

  // ── K12 (LAW 3): THE INTENTION METRIC — what we measure is what we become. Never minutes.
  app.get('/api/world/intention', (req, res) => {
    try {
      const all = JSON.parse(require('fs').readFileSync(path.join(ROOMS_DIR, '..', '..', 'data', 'wishlist.json'), 'utf8'));
      const week = Date.now() - 7 * 864e5;
      const rings = all.filter(w => w.status === 'done' || w.status === 'granted');
      const ringsThisWeek = rings.filter(w => new Date(w.helpedAt || w.time).getTime() > week).length;
      const hands = {};
      rings.forEach(w => { if (w.helper) hands[w.helper] = (hands[w.helper] || 0) + 1; });
      const casts = Object.values(skills).reduce((n, sk) => n + (sk.casts || 0), 0);
      res.json({
        success: true, law: 'measure intention served, not attention captured — no minutes, no streaks, ever',
        intention: {
          ringsForever: rings.length, ringsThisWeek,
          wisdom: rings.filter(w => w.memory).length,
          livingWishes: all.length - rings.length,
          kindHands: Object.keys(hands).length,
          skillsKept: Object.keys(skills).length, skillsCast: casts,
        },
      });
    } catch (e) { res.status(500).json({ error: 'the well is silent' }); }
  });

  // ── the perception endpoint (K4): how AI sees the world ──
  app.get('/api/world/scene/:slug', gate, (req, res) => {
    const slug = req.params.slug;
    if (!rooms[slug]) return res.status(404).json({ error: 'room not found' });
    let objects = [];
    try {
      objects = _kinded.snapshot(ROOMS_DIR, slug).map(o => ({
        id: o.id, kind: o.kind, scape: o.scape || null, position: o.position || null,
        label: o.label || o.text || o.url || null, v: o._v || 1,
      }));
    } catch (e) { /* fresh room */ }
    const players = (roomPlayers[slug] || []).map(p => ({
      id: p.id, name: p.name, position: p.position, scene: p.animState || null,
      consent: p.consent || null,
    }));
    const byScape = {};
    objects.forEach(o => { const k = o.scape || '_'; byScape[k] = (byScape[k] || 0) + 1; });
    res.json({
      success: true, room: slug,
      graph: { players, objects, counts: { players: players.length, objects: objects.length, byScape } },
      note: 'positions are live for players, persisted for objects; pixels via tools/eyecheck.mjs',
    });
  });

  return { shapeAct, VERBS };
};

module.exports.shapeAct = shapeAct;

// self-test: node server/services/world-api.js
if (require.main === module) {
  const assert = require('assert');
  assert.strictEqual(shapeAct(null).ok, false);
  assert.strictEqual(shapeAct({ verb: 'nope' }).ok, false);
  assert.strictEqual(shapeAct({ verb: 'scene.spawn', params: { room: 'r', object: { id: 'x', kind: 'wish' } } }).ok, true);
  assert.strictEqual(shapeAct({ verb: 'scene.spawn', params: { room: 'r', object: { id: 'x', kind: 'portal' } } }).ok, false, 'kind allowlist holds');
  assert.strictEqual(shapeAct({ verb: 'scene.spawn', params: { room: 'r', object: { kind: 'wish' } } }).ok, false, 'id required');
  assert.strictEqual(shapeAct({ verb: 'scene.remove', params: { room: 'r', id: 'x' } }).ok, true);
  const say = shapeAct({ verb: 'say', params: { room: 'r', text: 'y'.repeat(900), as: 'Percy' } });
  assert.strictEqual(say.params.text.length, 400, 'say bounded');
  assert.strictEqual(shapeAct({ verb: 'wish.raise', params: { text: 'a wish' } }).ok, true);
  // K7
  assert.strictEqual(shapeAct({ verb: 'skill.save', params: { name: 'My Skill!', steps: [{ verb: 'say', params: { room: 'r', text: 'hi' } }] } }).params.name, 'myskill', 'name sanitized');
  assert.strictEqual(shapeAct({ verb: 'skill.save', params: { name: 'x', steps: [{ verb: 'skill.cast', params: { name: 'y', room: 'r' } }] } }).ok, false, 'no nested skills');
  assert.strictEqual(shapeAct({ verb: 'skill.save', params: { name: 'x', steps: [] } }).ok, false, 'steps required');
  const sub = substVars({ a: 'stone-$n', b: { c: '$room' }, d: 5 }, { n: 3, room: 'dojo' });
  assert.strictEqual(sub.a, 'stone-3'); assert.strictEqual(sub.b.c, 'dojo'); assert.strictEqual(sub.d, 5);
  console.log('world-api self-test: 13/13 OK');
}
