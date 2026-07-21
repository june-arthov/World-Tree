// identity-link.js — SL2b (bd 981): the WRITE half of the identity keystone, built the impersonation-
// proof way. The read-only resolver (identity-map.js) reports what's ALREADY proven; this lets a
// key-holder record a SIGNED SELF-ATTESTATION — attributes they assert about THEIR OWN identity
// (handle / supabase id / display / note). SECURITY (the ticket reserved the auth model for owner
// review — this is the conservative model, shipped OFF until IDENTITY_LINK=1):
//   • The wt1 is DERIVED from the signing key (Ed25519) — you can ONLY ever write your own link;
//     you cannot forge a link for a key you don't hold. Zero impersonation surface.
//   • Self-ASSERTED only: it records "wt1 X claims handle=Y" (signed, attributable) — it never
//     silently PROVES the other side. Proving a supabase/ws side (bidirectional) stays owner-designed.
//   • OFF by default; the freshness window + signature bound the request; capped fields.
//
//   POST /api/identity/link  {pub,statement,ts,sig}   statement = JSON { claims:{handle?,supabase?,display?,note?} }
//   GET  /api/identity/link/:wt1  -> the signed self-attestation (or null)
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');
function isWt1(s) { return typeof s === 'string' && /^wt1[a-z0-9]{20,80}$/i.test(s); }

module.exports = function (app, DATA_DIR) {
  var ENABLED = process.env.IDENTITY_LINK === '1';
  var FILE = path.join(DATA_DIR, 'identity-links.json');
  var links = {}; try { links = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { links = {}; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(links, null, 2)); } catch (e) {} }

  app.get('/api/identity/link/:wt1', function (req, res) {
    var w = String(req.params.wt1 || '');
    res.json({ ok: true, enabled: ENABLED, link: links[w] || null });
  });

  app.post('/api/identity/link', async function (req, res) {
    if (!ENABLED) return res.status(503).json({ ok: false, error: 'identity-link disabled — set IDENTITY_LINK=1 after owner review of the auth model' });
    var b = req.body || {};
    if (!b.pub || !b.sig || !b.statement || typeof b.ts !== 'number') return res.status(400).json({ ok: false, error: 'signed request required (pub, statement, ts, sig)' });
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ ok: false, error: 'stale (ts skew > 5m)' });
    var v; try { v = await identikey.verifySig(b.pub, b.statement, b.ts, b.sig); } catch (e) { v = { ok: false }; }
    if (!v.ok) return res.status(401).json({ ok: false, error: 'signature did not verify' });
    var wt1 = v.name; if (!isWt1(wt1)) return res.status(400).json({ ok: false, error: 'key does not derive a wt1 name' });
    var st; try { st = JSON.parse(b.statement); } catch (e) { return res.status(400).json({ ok: false, error: 'statement must be JSON' }); }
    var claims = {}; if (st.claims && typeof st.claims === 'object' && !Array.isArray(st.claims)) {
      ['handle', 'supabase', 'display', 'note'].forEach(function (k) { if (typeof st.claims[k] === 'string' && st.claims[k]) claims[k] = st.claims[k].slice(0, 120); });
    }
    links[wt1] = { wt1: wt1, claims: claims, kind: 'self-asserted', proven: { wt1: true }, updated: new Date().toISOString() };
    save();
    res.json({ ok: true, wt1: wt1, link: links[wt1] });
  });

  console.log('[identity-link] /api/identity/link — ' + (ENABLED ? 'ENABLED' : 'disabled (IDENTITY_LINK)') + ' · self-signed attestation (SL2b write half)');
};
module.exports.isWt1 = isWt1;

// self-test: node server/services/identity-link.js
if (require.main === module) {
  var assert = require('assert');
  assert.ok(isWt1('wt1' + 'a'.repeat(45)), 'valid wt1');
  assert.ok(!isWt1('nope'), 'reject non-wt1');
  assert.ok(!isWt1(''), 'reject empty');
  console.log('identity-link self-test: 3/3 OK');
}
