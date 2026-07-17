// endpoints.js — SN3 (plan 56): publish the node's "ways in" manifest so a client blocked on the primary
// domain can fail over to a mirror (see public/farmforge/lib/failover.js). PII-free, public READ (a blocked
// client must be able to read it); OWNER-only WRITE (add a mirror/onion). File-extensible like quests.js:
// data/endpoints.json holds the live manifest, merged over safe defaults. The client ALSO bakes in a host
// allowlist, so this manifest can only ever list ways in — it can't redirect a client to an untrusted host.
const fs = require('fs');
const path = require('path');

const DEFAULT = { primary: 'https://dreamballz.com', mirrors: [], raw: '', onion: '', ipfs: '', updated: 0 };
function clean(m) {
  m = (m && typeof m === 'object') ? m : {};
  var httpsOnly = function (u) { return typeof u === 'string' && /^https:\/\//.test(u); };
  return {
    primary: httpsOnly(m.primary) ? m.primary : DEFAULT.primary,
    mirrors: Array.isArray(m.mirrors) ? m.mirrors.filter(httpsOnly).slice(0, 12) : [],
    raw: (typeof m.raw === 'string' && /^https:\/\/[\d.]+$/.test(m.raw)) ? m.raw : '',
    onion: (typeof m.onion === 'string' && /\.onion/.test(m.onion)) ? m.onion : '',
    ipfs: httpsOnly(m.ipfs) ? m.ipfs : '',
    updated: +m.updated || 0
  };
}

module.exports = function (app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'endpoints.json');
  let manifest = DEFAULT;
  try { manifest = clean(JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch (e) {}

  app.get('/api/endpoints', function (req, res) { res.json(manifest); });

  // owner-only: set/extend the ways in (falls through to requireAuth in index.js — POST not allow-listed)
  app.post('/api/endpoints', function (req, res) {
    manifest = clean(req.body);
    manifest.updated = Date.now();
    try { fs.writeFileSync(FILE, JSON.stringify(manifest, null, 2)); } catch (e) { return res.status(500).json({ error: 'write failed' }); }
    res.json({ ok: true, manifest: manifest });
  });

  console.log('[endpoints] /api/endpoints ready — ' + (manifest.mirrors.length) + ' mirror(s), failover manifest');
};
module.exports.clean = clean;
module.exports.DEFAULT = DEFAULT;

if (require.main === module) {
  const assert = require('assert');
  var c = clean({ primary: 'http://x', mirrors: ['https://www.dreamballz.com', 'ftp://bad'], raw: 'https://72.62.121.139', onion: 'http://abc.onion', ipfs: 'javascript:1' });
  assert.strictEqual(c.primary, DEFAULT.primary);        // non-https primary rejected → default
  assert.deepStrictEqual(c.mirrors, ['https://www.dreamballz.com']);  // non-https mirror dropped
  assert.strictEqual(c.raw, 'https://72.62.121.139');    // raw IP kept
  assert.strictEqual(c.onion, 'http://abc.onion');       // onion kept
  assert.strictEqual(c.ipfs, '');                        // javascript: rejected
  assert.deepStrictEqual(clean(null).mirrors, []);       // garbage → safe defaults
  console.log('endpoints self-test: 6/6 OK');
}
