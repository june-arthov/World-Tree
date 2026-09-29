'use strict';
/* persona.js — 🎭 LX1 (rnd/LIMEN-X10-IDENTITY-SURFACES.md #1): the persona profile on the key.
 *
 * The persona (how a traveler looks and how their camera feels) lived in anonymous localStorage
 * (public/js/persona-card.js) — one person per browser, lost on every device. This service stores
 * the SAME shape as a signed, server-side profile keyed to the sovereign IdentiKey, exactly like
 * passport.js: owner-only writes (name derives from key), public reads, `hidden` withholds the
 * outward fields the same way passport's does. The key becomes the spine; localStorage remains a
 * fast local cache only.
 *
 *   POST /api/persona        { pub, name, statement, ts, sig }  -> signed JSON partial, MERGED
 *   GET  /api/persona/:name  -> that traveler's persona (hidden -> displayName/glyph only)
 *   GET  /api/persona        -> the roll (name + short + displayName + glyph + hidden)
 *
 * The profile shape mirrors persona-card.js so a client helper can round-trip without remapping:
 *   { displayName, glyph, color, bio, hidden,
 *     appearance{ headModel, bodyColor, size, nameTag, nameTagColor, glowColor, glowIntensity, trailEnabled, trailColor },
 *     cameraFX{ ... }, controls{ ... }, cameraRig{ ... } }
 */
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');

const MAX_STATEMENT = 8 * 1024;                 // a signed persona JSON over 8KB is rejected
const NESTED_KEYS = ['appearance', 'cameraFX', 'controls', 'cameraRig'];

function readJSON(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }
const CLEAN = (s, n) => String(s == null ? '' : s).slice(0, n || 200);
function sizeOf(o) { try { return JSON.stringify(o).length; } catch (e) { return Infinity; } }

// pure: merge a partial signed statement into the existing profile WITHOUT clobbering omitted
// fields (the same bug class passport AV6 fixed — Object.assign wrote undefined over untouched
// keys). Nested objects merge field-by-field; scalars are written only when present.
function mergePersona(cur, stmt) {
  const out = Object.assign({}, cur || {});
  if (stmt.displayName != null) out.displayName = CLEAN(stmt.displayName, 40);
  if (stmt.glyph != null) out.glyph = CLEAN(stmt.glyph, 8);
  if (stmt.color != null) out.color = CLEAN(stmt.color, 16);
  if (stmt.bio != null) out.bio = CLEAN(stmt.bio, 300);
  if (typeof stmt.hidden === 'boolean') out.hidden = stmt.hidden;
  for (const k of NESTED_KEYS) {
    if (stmt[k] && typeof stmt[k] === 'object' && !Array.isArray(stmt[k])) {
      const curN = (out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) ? out[k] : {};
      out[k] = Object.assign({}, curN, stmt[k]);
    }
  }
  return out;
}

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'personas.json');
  let personas = readJSON(FILE, {});
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(personas, null, 2)); } catch (e) {} }

  function project(name) {
    const p = personas[name];
    if (!p) return null;
    const hid = !!p.hidden;
    return {
      name: name, short: 'wt1' + name.replace(/^wt1/, '').slice(0, 9), hidden: hid, updated: p.updated || null,
      displayName: p.displayName || null, glyph: p.glyph || null,
      color: hid ? null : (p.color || null), bio: hid ? null : (p.bio || null),
      appearance: hid ? null : (p.appearance || null),
      cameraFX: hid ? null : (p.cameraFX || null),
      controls: hid ? null : (p.controls || null),
      cameraRig: hid ? null : (p.cameraRig || null),
    };
  }

  app.post('/api/persona', async (req, res) => {
    const b = req.body || {};
    if (!b.pub || !b.name || !b.sig || !b.statement || typeof b.ts !== 'number') return res.status(400).json({ error: 'pub, name, statement, ts, sig required' });
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ error: 'stale (ts skew > 5m)' });
    const v = await identikey.verifySig(b.pub, b.statement, b.ts, b.sig);
    if (!v.ok) return res.status(401).json({ error: 'signature did not verify', why: v.why });
    if (b.name !== v.name) return res.status(400).json({ error: 'name does not derive from key — you can only write YOUR persona' });
    let stmt; try { stmt = JSON.parse(b.statement); } catch (e) { return res.status(400).json({ error: 'statement must be JSON' }); }
    if (!(stmt && typeof stmt === 'object' && !Array.isArray(stmt) && sizeOf(stmt) <= MAX_STATEMENT)) {
      return res.status(400).json({ error: 'persona statement must be an object under ' + MAX_STATEMENT + ' bytes' });
    }
    personas[b.name] = mergePersona(personas[b.name], stmt);
    personas[b.name].updated = new Date().toISOString();
    save();
    res.json({ success: true, persona: project(b.name) });
  });

  app.get('/api/persona/:name', (req, res) => {
    const p = project(String(req.params.name));
    if (!p) return res.status(404).json({ error: 'no persona — that key has not written one' });
    res.json({ success: true, persona: p });
  });

  app.get('/api/persona', (req, res) => {
    res.json({ success: true, count: Object.keys(personas).length,
      personas: Object.keys(personas).map((n) => { const p = personas[n]; return { name: n, short: 'wt1' + n.replace(/^wt1/, '').slice(0, 9), displayName: p.displayName || null, glyph: p.glyph || null, hidden: !!p.hidden }; }) });
  });

  console.log('[persona] /api/persona ready — ' + Object.keys(personas).length + ' persona(s) on the key');
  return { project, mergePersona };
};

module.exports.mergePersona = mergePersona;

// self-test: node server/services/persona.js
if (require.main === module) {
  const assert = require('assert');
  // merge preserves omitted fields (the AV6 class of bug)
  const m1 = mergePersona({ displayName: 'Kimi', appearance: { size: 1.0, bodyColor: '#ff0000' } }, { cameraRig: { mode: 'orbit' } });
  assert.strictEqual(m1.displayName, 'Kimi', 'scalar preserved');
  assert.deepStrictEqual(m1.appearance, { size: 1.0, bodyColor: '#ff0000' }, 'nested appearance preserved');
  assert.deepStrictEqual(m1.cameraRig, { mode: 'orbit' }, 'new nested field merged in');
  assert.strictEqual(mergePersona({ hidden: false }, { hidden: true }).hidden, true, 'hidden can be set true');
  assert.strictEqual(mergePersona({ hidden: true }, {}).hidden, true, 'hidden preserved when omitted');
  assert.ok(mergePersona({}, { glyph: '🚪🐻🔥🔥🔥🔥🔥' }).glyph.length <= 8, 'glyph capped');
  console.log('persona self-test: 5/5 OK');
}
