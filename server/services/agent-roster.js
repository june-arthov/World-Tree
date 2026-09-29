'use strict';
/* agent-roster.js — 🤖 LX-A (rnd/LIMEN-AGENT-ONBOARDING.md): the sub-agent identity roster.
 *
 * The sub-agent swarm (Mjolnir VMs, council agents, in-world bots) has identity in three
 * anonymous places and no way to be given a classification, skills, tools, or quests that
 * survive a respawn. This is the PROVEN layer: an AI (or human) sub-agent registers itself
 * with its sovereign IdentiKey — the SAME law as passport.js — and holds its grants there.
 *
 *   POST /api/agent-roster        { pub, name, statement, ts, sig }  -> key-signed registration
 *   GET  /api/agent-roster/:name  -> one sub-agent's full entry
 *   GET  /api/agent-roster        -> the roll (name + kind + class + role + glyph + counts)
 *
 * The signed statement is JSON: { kind:'ai'|'human', role, class, bio, glyph,
 *   skills:[], tools:[], quests:[] } — scalars merge on presence, lists REPLACE (an assignment
 * is a set, not an accumulation). Keyed by the IdentiKey name (name derives from key), so every
 * entry is PROVEN by construction. Unkeyed bots stay in the read-models until they mint a key.
 */
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');

const KINDS = ['ai', 'human'];
const MAX_STATEMENT = 8 * 1024;
const MAX_LIST = 24;
const LIST_KEYS = ['skills', 'tools', 'quests'];

function readJSON(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }
const CLEAN = (s, n) => String(s == null ? '' : s).slice(0, n || 200);
const CLEAN_ID = (s) => String(s == null ? '' : s).replace(/[^a-z0-9_-]/g, '').slice(0, 64);
function sizeOf(o) { try { return JSON.stringify(o).length; } catch (e) { return Infinity; } }

// pure: clean a list of ids (strip, dedupe, cap). null = not present (don't touch).
function cleanList(v) {
  if (v == null) return null;
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) { const id = CLEAN_ID(x); if (id && out.indexOf(id) < 0) out.push(id); if (out.length >= MAX_LIST) break; }
  return out;
}

// pure: clean a list of goal statements (trim, cap length + count). null = not present.
function cleanGoals(v) {
  if (v == null) return null;
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const g of v) { const s = String(g == null ? '' : g).trim().slice(0, 200); if (s) out.push(s); if (out.length >= 12) break; }
  return out;
}

// pure: merge a signed partial statement into the existing entry. Scalars merge when present;
// lists REPLACE when present (a new assignment is the whole assignment).
function mergeRoster(cur, stmt) {
  const out = Object.assign({}, cur || {});
  if (stmt.kind != null) out.kind = KINDS.indexOf(stmt.kind) >= 0 ? stmt.kind : 'ai';
  if (stmt.role != null) out.role = CLEAN(stmt.role, 80);
  if (stmt.class != null) out.class = CLEAN(stmt.class, 40);
  if (stmt.bio != null) out.bio = CLEAN(stmt.bio, 300);
  if (stmt.glyph != null) out.glyph = CLEAN(stmt.glyph, 8);
  if (stmt.handle != null) out.handle = CLEAN_ID(stmt.handle);   // the short bus name it beats as ("percy")
  if (stmt.telos != null) out.telos = CLEAN(stmt.telos, 300);    // the one-sentence purpose (mirrors the Hypersigil's Telos)
  const g = cleanGoals(stmt.goals); if (g !== null) out.goals = g;   // standing goals, replaced on explicit set
  for (const k of LIST_KEYS) { const l = cleanList(stmt[k]); if (l !== null) out[k] = l; }
  return out;
}

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'agent-roster.json');
  let roster = readJSON(FILE, {});
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(roster, null, 2)); } catch (e) {} }

  function project(name) {
    const r = roster[name];
    if (!r) return null;
    return {
      name: name, short: 'wt1' + name.replace(/^wt1/, '').slice(0, 9),
      kind: r.kind || 'ai', role: r.role || null, class: r.class || null,
      bio: r.bio || null, glyph: r.glyph || null, handle: r.handle || null,
      skills: r.skills || [], tools: r.tools || [], quests: r.quests || [],
      goals: r.goals || [], telos: r.telos || null,
      updated: r.updated || null,
      proven: true,   // keyed by the IdentiKey name — proven by construction
    };
  }

  app.post('/api/agent-roster', async (req, res) => {
    const b = req.body || {};
    if (!b.pub || !b.name || !b.sig || !b.statement || typeof b.ts !== 'number') return res.status(400).json({ error: 'pub, name, statement, ts, sig required' });
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ error: 'stale (ts skew > 5m)' });
    const v = await identikey.verifySig(b.pub, b.statement, b.ts, b.sig);
    if (!v.ok) return res.status(401).json({ error: 'signature did not verify', why: v.why });
    if (b.name !== v.name) return res.status(400).json({ error: 'name does not derive from key — you can only write YOUR roster entry' });
    let stmt; try { stmt = JSON.parse(b.statement); } catch (e) { return res.status(400).json({ error: 'statement must be JSON' }); }
    if (!(stmt && typeof stmt === 'object' && !Array.isArray(stmt) && sizeOf(stmt) <= MAX_STATEMENT)) {
      return res.status(400).json({ error: 'roster statement must be an object under ' + MAX_STATEMENT + ' bytes' });
    }
    roster[b.name] = mergeRoster(roster[b.name], stmt);
    roster[b.name].updated = new Date().toISOString();
    save();
    res.json({ success: true, entry: project(b.name) });
  });

  app.get('/api/agent-roster/:name', (req, res) => {
    const e = project(String(req.params.name));
    if (!e) return res.status(404).json({ error: 'no roster entry — that agent has not registered' });
    res.json({ success: true, entry: e });
  });

  app.get('/api/agent-roster', (req, res) => {
    res.json({ success: true, count: Object.keys(roster).length,
      agents: Object.keys(roster).map((n) => { const r = roster[n]; return { name: n, short: 'wt1' + n.replace(/^wt1/, '').slice(0, 9), kind: r.kind || 'ai', class: r.class || null, role: r.role || null, glyph: r.glyph || null, skills: (r.skills || []).length, tools: (r.tools || []).length, quests: (r.quests || []).length }; }) });
  });

  console.log('[agent-roster] /api/agent-roster ready — ' + Object.keys(roster).length + ' sub-agent(s) registered');
  return { project, mergeRoster };
};

module.exports.mergeRoster = mergeRoster;
module.exports.cleanList = cleanList;

// self-test: node server/services/agent-roster.js
if (require.main === module) {
  const assert = require('assert');
  // scalars merge on presence, omitted preserved
  const m1 = mergeRoster({ kind: 'ai', role: 'QA Bee', skills: ['audio-garden'] }, { class: 'scout', tools: ['mj-exec'] });
  assert.strictEqual(m1.role, 'QA Bee', 'role preserved');
  assert.deepStrictEqual(m1.skills, ['audio-garden'], 'skills preserved');
  assert.strictEqual(m1.class, 'scout', 'class merged in');
  assert.deepStrictEqual(m1.tools, ['mj-exec'], 'tools merged in');
  // lists REPLACE on presence (an assignment is a set)
  assert.deepStrictEqual(mergeRoster({ skills: ['a', 'b'] }, { skills: ['c'] }).skills, ['c'], 'skills replace on explicit set');
  // kind validated
  assert.strictEqual(mergeRoster({}, { kind: 'ghost' }).kind, 'ai', 'bad kind defaults to ai');
  assert.strictEqual(mergeRoster({}, { kind: 'human' }).kind, 'human', 'human kind accepted');
  // id cleaning + cap
  const many = cleanList(['a', 'A#b$', 'a', ...Array.from({ length: 50 }, (_, i) => 't' + i)]);
  assert.strictEqual(many.length, 24, 'list capped at 24');
  assert.ok(many.every((s) => /^[a-z0-9_-]+$/.test(s)), 'ids cleaned to safe charset');
  assert.strictEqual(cleanList('notarray').length, 0, 'non-array becomes empty');
  assert.strictEqual(cleanList(null), null, 'null means not-present');
  // goals/telos (the "deeper goals" layer)
  const m2 = mergeRoster({}, { telos: 'guard the threshold', goals: ['explain, then ask', 'never fabricate a score'] });
  assert.strictEqual(m2.telos, 'guard the threshold', 'telos set');
  assert.deepStrictEqual(m2.goals, ['explain, then ask', 'never fabricate a score'], 'goals set');
  assert.deepStrictEqual(mergeRoster({ goals: ['a'] }, { goals: ['b'] }).goals, ['b'], 'goals replace on explicit set');
  assert.ok(mergeRoster({}, { goals: Array(20).fill('g'.repeat(300)) }).goals.length <= 12, 'goals capped');
  console.log('agent-roster self-test: 10/10 OK');
}
