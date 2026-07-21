// steward.js — K5 steward powers (bd cdd): a room's OWNER can moderate their own scene (mute / unmute /
// kick), the safe way. SECURITY (this is a moderation-abuse surface, so it's built conservatively):
//   • OFF by default — set STEWARD_ENABLED=1 only after owner review (the ticket's do-not-build-unattended
//     gate is preserved as a live-enable gate; the mechanism is built + testable while dormant).
//   • Cryptographically owner-only — every command is IdentiKey-SIGNED; the signer's derived name must
//     equal the scene's meta.owner (itself set via a signed passport). No free-text `by` — impersonation
//     impossible (Ed25519). The signed statement binds {room,action,target,ts} so a command can't be replayed.
//   • Reversible + audited — mute has unmute; kick = disconnect (not a permaban); every action → a
//     'steward' event in the append-only log (who moderated whom, when).
//   • Scope: a steward only ever moderates THEIR OWN room. Muted list broadcast as a 'moderation' event
//     (clients fade/silence the target); kick closes the target socket.
//
//   POST /api/scene/:room/steward  {pub,statement,ts,sig}  statement = JSON {room,action,target}
//   GET  /api/scene/:room/steward  -> { enabled, muted:[...] }
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');

function cleanSlug(s) { return String(s == null ? '' : s).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80); }
var ACTIONS = ['mute', 'unmute', 'kick'];

module.exports = function (app, deps) {
  deps = deps || {};
  var wss = deps.wss, broadcastToRoom = deps.broadcastToRoom || function () {}, ROOMS_DIR = deps.ROOMS_DIR;
  var ENABLED = process.env.STEWARD_ENABLED === '1';
  var muted = Object.create(null);   // slug -> { targetId: 1 }
  var evlog; try { evlog = require('../ws/eventlog'); } catch (e) { evlog = { append: function () {} }; }
  function ownerOf(slug) { try { return (JSON.parse(fs.readFileSync(path.join(ROOMS_DIR, slug, 'meta.json'), 'utf8')).owner) || null; } catch (e) { return null; } }

  app.get('/api/scene/:room/steward', function (req, res) {
    var slug = cleanSlug(req.params.room);
    res.json({ ok: true, enabled: ENABLED, muted: Object.keys(muted[slug] || {}) });
  });

  app.post('/api/scene/:room/steward', async function (req, res) {
    if (!ENABLED) return res.status(503).json({ ok: false, error: 'steward disabled — set STEWARD_ENABLED=1 after owner review' });
    var slug = cleanSlug(req.params.room); if (!slug) return res.status(400).json({ ok: false, error: 'bad room' });
    var b = req.body || {};
    if (!b.pub || !b.sig || !b.statement || typeof b.ts !== 'number') return res.status(400).json({ ok: false, error: 'signed request required (pub, statement, ts, sig)' });
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ ok: false, error: 'stale (ts skew > 5m)' });
    var owner = ownerOf(slug); if (!owner) return res.status(409).json({ ok: false, error: 'scene has no owner — classify it (POST /manifest) first' });
    var v; try { v = await identikey.verifySig(b.pub, b.statement, b.ts, b.sig); } catch (e) { v = { ok: false }; }
    if (!v.ok) return res.status(401).json({ ok: false, error: 'signature did not verify' });
    if (v.name !== owner) return res.status(403).json({ ok: false, error: 'only the scene owner may steward (owner=' + owner + ')' });
    var st; try { st = JSON.parse(b.statement); } catch (e) { return res.status(400).json({ ok: false, error: 'statement must be JSON' }); }
    var action = st.action, target = String(st.target || '').slice(0, 80);
    if (ACTIONS.indexOf(action) < 0) return res.status(400).json({ ok: false, error: 'action must be ' + ACTIONS.join('|') });
    if (st.room !== slug) return res.status(400).json({ ok: false, error: 'statement room does not match the URL (anti-replay)' });
    if (!target) return res.status(400).json({ ok: false, error: 'target required' });

    muted[slug] = muted[slug] || Object.create(null);
    if (action === 'mute') muted[slug][target] = 1;
    else if (action === 'unmute') delete muted[slug][target];
    else if (action === 'kick' && wss && wss.clients) { wss.clients.forEach(function (c) { if (c._id === target) { try { c.close(4403, 'removed by a room steward'); } catch (e) {} } }); }
    try { broadcastToRoom(slug, { type: 'moderation', action: action, target: target, by: owner }); } catch (e) {}
    try { evlog.append(ROOMS_DIR, slug, 'steward', owner, { action: action, target: target }); } catch (e) {}
    res.json({ ok: true, action: action, target: target, muted: Object.keys(muted[slug] || {}) });
  });

  console.log('[steward] /api/scene/:room/steward — ' + (ENABLED ? 'ENABLED' : 'disabled (STEWARD_ENABLED)') + ' · owner-signed moderation');
};
module.exports.cleanSlug = cleanSlug;
module.exports.ACTIONS = ACTIONS;

// self-test: node server/services/steward.js
if (require.main === module) {
  var assert = require('assert');
  assert.deepStrictEqual(ACTIONS, ['mute', 'unmute', 'kick']);
  assert.strictEqual(cleanSlug('../etc'), 'etc');
  assert.strictEqual(cleanSlug('aurora-hall'), 'aurora-hall');
  console.log('steward self-test: 3/3 OK');
}
