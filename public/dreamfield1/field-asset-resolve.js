/* field-asset-resolve.js — the dreamfield bridge, generalised (P4 of DREAMFORGE-LAYERS-X10).
 *
 * The bridge that loads an asset into the field used to be ONE hardcoded string per ship
 * (field-jelbean.js / field-xela.js each wrote their GLB path by hand). This generalises it: a
 * ship is addressed by POOL:NAME (the identity /api/assets/index actually carries) or by an
 * absolute path, resolved through the four filesystem pools, with the hardcoded URL demoted to a
 * DEFAULT that an override wins over.
 *
 * The honest limit: a 64-hex content HASH cannot be resolved synchronously — the index carries
 * pool+name, not hashes — so a hash resolves to null and the caller falls back to its default.
 * (A hash→URL lookup would need an async index scan, which is a later step, not faked here.)
 *
 *   resolveOverride('library:some_ship.glb')  -> '/library-files/some_ship.glb'
 *   resolveOverride('/scenes/02a467c3/scene.glb') -> the path, unchanged
 *   pickShip('/library-files/default.glb')    -> the ?ship= override if it resolves, else the default
 *
 * Pure + node-testable: `node public/dreamfield1/field-asset-resolve.js`
 */
(function (root) {
  'use strict';

  // the four filesystem pools /api/assets/index sees, mapped to their URL bases
  var POOL_BASE = {
    'library-files': '/library-files/',
    'library': '/library-files/',
    'assets': '/assets/',
    'uploads': '/uploads/'
  };

  // pure: pool + name -> a loadable URL, or null when the pool is unknown
  function urlForPoolName(pool, name) {
    if (!pool || !name) return null;
    var base = POOL_BASE[String(pool).toLowerCase()];
    if (base) return base + name;
    if (/^scenes?$/i.test(String(pool))) return '/scenes/' + name + '/scene.glb';
    return null;
  }

  // pure: an override string -> a URL, or null. Accepts pool:name, an absolute path, or a 64-hex hash
  // (the hash is null here — it needs an async index scan; the caller falls back to its default).
  function resolveOverride(override) {
    if (!override) return null;
    override = String(override).trim();
    if (!override) return null;
    if (/^[a-f0-9]{64}$/i.test(override)) return null;
    if (override.charAt(0) === '/') return override;
    var m = override.split(':');
    if (m.length === 2) return urlForPoolName(m[0], m[1]);
    return null;
  }

  // read ?ship= from the URL (the "open any indexed asset" override) — browser only
  function shipParam() {
    try {
      var m = (root.location && root.location.search || '').match(/[?&]ship=([^&]*)/);
      return m ? decodeURIComponent(m[1]) : null;
    } catch (e) { return null; }
  }

  // the bridge: the ?ship= override wins over the default when it resolves; otherwise the default.
  function pickShip(defaultUrl) {
    return resolveOverride(shipParam()) || defaultUrl;
  }

  var API = { urlForPoolName: urlForPoolName, resolveOverride: resolveOverride, shipParam: shipParam, pickShip: pickShip, POOL_BASE: POOL_BASE };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') root.FieldAssetResolve = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    // pool -> base mapping
    assert.strictEqual(urlForPoolName('library', 'foo.glb'), '/library-files/foo.glb', 'library pool');
    assert.strictEqual(urlForPoolName('library-files', 'foo.glb'), '/library-files/foo.glb', 'library-files alias');
    assert.strictEqual(urlForPoolName('assets', 'x.glb'), '/assets/x.glb', 'assets pool');
    assert.strictEqual(urlForPoolName('uploads', 'y.glb'), '/uploads/y.glb', 'uploads pool');
    assert.strictEqual(urlForPoolName('scene', '02a467c3'), '/scenes/02a467c3/scene.glb', 'scene id -> scene.glb');
    assert.strictEqual(urlForPoolName('unknown', 'x.glb'), null, 'unknown pool -> null');

    // override resolution
    assert.strictEqual(resolveOverride('library:foo.glb'), '/library-files/foo.glb', 'pool:name resolves');
    assert.strictEqual(resolveOverride('/scenes/x/scene.glb'), '/scenes/x/scene.glb', 'a path passes through');
    assert.strictEqual(resolveOverride('a'.repeat(64)), null, 'a hash is null (async index scan, not faked)');
    assert.strictEqual(resolveOverride(null), null, 'null override -> null');
    assert.strictEqual(resolveOverride('garbage'), null, 'unparseable override -> null');

    // the bridge: override wins, default preserved
    // (node has no location, so pickShip's shipParam() reads null and pickShip returns the default)
    assert.strictEqual(pickShip('/library-files/default.glb'), '/library-files/default.glb', 'pickShip returns the default with no ?ship=');
    var defaultUrl = '/library-files/default.glb';
    assert.strictEqual(resolveOverride('library:other.glb') || defaultUrl, '/library-files/other.glb', 'override beats default');
    assert.strictEqual(resolveOverride(null) || defaultUrl, defaultUrl, 'default preserved when no override');

    console.log('🟢 field-asset-resolve PASS — the generalised bridge: pool:name -> URL, ?ship= override, honest hash limit');
  }
})(typeof window !== 'undefined' ? window : globalThis);
