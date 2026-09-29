/* forge-harness-prefs.js — Plan 18 Phase 6: per-user Forge UI prefs backed by the Dreamfield1 harness.
 * Loads the user's prefs from /api/dreamfield/harness/:wt1 and applies them to the Forge UI.
 * Saves prefs back when they change.
 *
 * Depends on /lib/identikey.js being loaded.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var _prefs = {};
  var _me = null;
  var _loaded = false;

  function getJSON(path, headers) {
    return fetch(path, { headers: headers || {} }).then(function (r) { return r.json().catch(function () { return { error: 'bad json' }; }); });
  }
  function postJSON(path, body) {
    return fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return { error: 'bad json' }; }); });
  }

  async function ensureMe() {
    if (_me) return _me;
    if (!root.Identikey || !root.Identikey.mine) return null;
    try { _me = await root.Identikey.mine(); } catch (e) { _me = null; }
    return _me;
  }

  async function signScope(scope) {
    var me = await ensureMe(); if (!me) return null;
    var ts = Date.now();
    var signed = await root.Identikey.sign(scope + '|' + me.name + '|' + ts);
    return { pub: me.pub, name: me.name, sig: signed.sig, ts: ts };
  }

  var API = {
    // Load prefs from harness. Returns {ok, prefs} or null on failure.
    load: async function () {
      var me = await ensureMe(); if (!me) return null;
      var ts = Date.now();
      var signed = await root.Identikey.sign('harness|' + me.name + '|' + ts);
      var res = await getJSON('/api/dreamfield/harness/' + encodeURIComponent(me.name), {
        'x-identikey-pub': me.pub,
        'x-identikey-sig': signed.sig,
        'x-identikey-ts': String(ts)
      });
      if (res && res.ok && res.prefs) {
        _prefs = res.prefs.forge || {};
        _loaded = true;
        return { ok: true, prefs: _prefs };
      }
      return res;
    },

    // Save a merged prefs patch back to the harness.
    save: async function (patch) {
      var me = await ensureMe(); if (!me) return null;
      Object.assign(_prefs, patch || {});
      var creds = await signScope('harness'); if (!creds) return null;
      return postJSON('/api/dreamfield/harness/' + encodeURIComponent(me.name), {
        pub: creds.pub, name: creds.name, sig: creds.sig, ts: creds.ts,
        prefs: { forge: _prefs }
      });
    },

    // Get/set individual keys.
    get: function (k, d) { return _prefs[k] !== undefined ? _prefs[k] : d; },
    set: async function (k, v) { _prefs[k] = v; return API.save(); },
    all: function () { return Object.assign({}, _prefs); },
    loaded: function () { return _loaded; }
  };

  root.ForgeHarnessPrefs = API;
})(typeof window !== 'undefined' ? window : globalThis);
