/* dreamfield1-gate.js — Plan 18 client helper.
 *
 * Handles:
 *   - Generating or loading the user's IdentiKey.
 *   - Entering the Gate: POST /api/dreamfield/gate/enter (signed).
 *   - Storing the signed spatial address locally.
 *   - Spawning the camera at the Gate address on Dreamfield1 load.
 *   - Reading/writing the personal harness layer (signed).
 *
 * Depends on /lib/identikey.js being loaded.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.Dreamfield1Gate = { ready: function () { return Promise.resolve(false); }, enter: function () { return Promise.resolve(null); }, spawn: function () {} };
    return;
  }

  var LS = 'df1_gate_v1';
  var BASE = '';
  var _cached = null;
  var _harness = null;
  var _harnessAt = 0;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + esc(m) + '</b>'; } catch (e) {} }

  function postJSON(path, body) {
    return fetch(BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return { error: 'bad json' }; }); });
  }
  function getJSON(path, headers) {
    return fetch(BASE + path, { headers: headers || {} }).then(function (r) { return r.json().catch(function () { return { error: 'bad json' }; }); });
  }

  async function ensureIdentikey() {
    if (!root.Identikey || !root.Identikey.mine) {
      await new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = '/lib/identikey.js?v=3';
        s.onload = resolve; s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    return root.Identikey && root.Identikey.mine ? root.Identikey.mine() : null;
  }

  async function signGate(scope) {
    var me = await ensureIdentikey(); if (!me) return null;
    var ts = Date.now();
    var signed = await root.Identikey.sign(scope + '|' + me.name + '|' + ts);
    return { pub: me.pub, name: me.name, sig: signed.sig, ts: ts };
  }

  // ── Helper: fetch with signed harness headers ─────────────────────────────────
  function signedGet(path) {
    return new Promise(function (resolve) {
      signGate('harness').then(function (creds) {
        if (!creds) return resolve(null);
        fetch(path, { headers: { 'x-identikey-pub': creds.pub, 'x-identikey-sig': creds.sig, 'x-identikey-ts': String(creds.ts) } })
          .then(function (r) { return r.json().catch(function () { return { error: 'bad json' }; }); })
          .then(resolve).catch(function () { resolve(null); });
      });
    });
  }
  function signedPost(path, body) {
    return new Promise(function (resolve) {
      signGate('harness').then(function (creds) {
        if (!creds) return resolve(null);
        fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({}, creds, body)) })
          .then(function (r) { return r.json().catch(function () { return { error: 'bad json' }; }); })
          .then(resolve).catch(function () { resolve(null); });
      });
    });
  }

  function saveLocal(state) {
    try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {}
    _cached = state;
  }
  function loadLocal() {
    if (_cached) return _cached;
    try { _cached = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { _cached = null; }
    return _cached;
  }

  var API = {
    // Is there a local Gate record?
    ready: function () {
      return Promise.resolve(!!loadLocal());
    },

    // Enter the Gate and get a signed spawn address.
    enter: async function () {
      var creds = await signGate('gate-enter');
      if (!creds) { toast('🔑 no IdentiKey — cannot enter'); return null; }
      var res = await postJSON('/api/dreamfield/gate/enter', creds);
      if (!res || !res.ok) {
        toast('gate entry failed: ' + ((res && res.error) || '?'));
        return null;
      }
      var state = {
        name: res.name,
        firstEntry: !!res.firstEntry,
        address: res.spawn.address,
        spawn: res.spawn,
        harnessUrl: res.harnessUrl,
        signed: res.spawn.signed,
        at: new Date().toISOString()
      };
      saveLocal(state);
      try { localStorage.setItem('__df1Me', res.name); } catch (e) {}
      if (window.Dreamfield1Xela && window.Dreamfield1Xela.witnessBirth && res.firstEntry && res.spawn && res.spawn.position) {
        try {
          window.Dreamfield1Xela.witnessBirth(res.name, res.spawn.address, {
            x: res.spawn.x, y: res.spawn.y, z: res.spawn.z
          });
        } catch (e) {}
      }
      toast(res.firstEntry ? '🌱 born at ' + res.spawn.address : '🚪 returned to ' + res.spawn.address);
      // Phase 8: capture device tier on first entry and persist it to the harness profile.
      if (res.firstEntry) {
        try {
          var tier = (root.Dreamfield1Tier && root.Dreamfield1Tier.detect) ? root.Dreamfield1Tier.detect() : 'mid';
          var me2 = await ensureIdentikey();
          if (me2) {
            var tierCreds = await signGate('harness');
            if (tierCreds) {
              await postJSON('/api/dreamfield/harness/' + encodeURIComponent(me2.name), Object.assign({}, tierCreds, { profile: { deviceTier: tier } }));
            }
          }
        } catch (e) {}
      }
      return state;
    },

    // Anchor an existing claimed mark (re-sign it to make it verified).
    anchor: async function () {
      var creds = await signGate('gate-anchor');
      if (!creds) return null;
      var res = await postJSON('/api/dreamfield/gate/anchor', creds);
      toast(res.ok ? '⚓ spawn anchored' : 'anchor failed: ' + (res.error || '?'));
      return res;
    },

    // Spawn the camera at the Gate address. Requires __fieldCam API.
    spawn: function () {
      var state = loadLocal();
      var C = root.__fieldCam;
      if (!state || !state.spawn) { toast('no gate record — enter first'); return false; }
      var sp = state.spawn;
      // Head-rig bridge: position playerRoot at the spawn address.
      // The camera follows because it's a child of headCamera → headJoint → bodyRig → playerRoot.
      if (root.__headRig && root.__headRig.spawnAt && sp.position) {
        var T = root.THREE;
        var pos = new T.Vector3(sp.position[0] || sp.x || 0, sp.position[1] || sp.y || 0, sp.position[2] || sp.z || 0);
        root.__headRig.spawnAt(pos, null);
        toast('🌌 gate spawn: ' + state.address);
        return true;
      }
      // Legacy: position the camera directly
      if (!C || !C.look) { toast('camera not ready'); return false; }
      // Face Earth by default; if facing is moon, flip.
      C.look(sp.bearing || 0, sp.pitch || -15, sp.range || (sp.spawn && sp.spawn.distanceKm ? sp.spawn.distanceKm / 63.71 : 2730));
      try { if (C.setAutoSpin) C.setAutoSpin(false); } catch (e) {}
      toast('🌌 gate spawn: ' + state.address);
      return true;
    },

    // Read the personal harness layer.
    readHarness: async function () {
      var me = await ensureIdentikey(); if (!me) return null;
      var ts = Date.now();
      var signed = await root.Identikey.sign('harness|' + me.name + '|' + ts);
      var res = await getJSON('/api/dreamfield/harness/' + encodeURIComponent(me.name), {
        'x-identikey-pub': me.pub,
        'x-identikey-sig': signed.sig,
        'x-identikey-ts': String(ts)
      });
      if (res && res.ok) { _harness = res; _harnessAt = Date.now(); }
      return res;
    },

    // Load cross-pool inventory (harness + asset-index + dreamballs).
    crossInventory: async function () {
      var me = await ensureIdentikey(); if (!me) return null;
      var ts = Date.now();
      var signed = await root.Identikey.sign('harness|' + me.name + '|' + ts);
      return getJSON('/api/dreamfield/harness/' + encodeURIComponent(me.name) + '/cross', {
        'x-identikey-pub': me.pub,
        'x-identikey-sig': signed.sig,
        'x-identikey-ts': String(ts)
      });
    },

    // Give an item to a friend.
    give: async function (itemId, to) {
      var me = await ensureIdentikey(); if (!me) return null;
      var creds = await signGate('harness'); if (!creds) return null;
      return postJSON('/api/dreamfield/harness/' + encodeURIComponent(me.name) + '/give', Object.assign({}, creds, { itemId: itemId, to: to }));
    },

    // Load and cache harness; returns cached copy if fresh.
    loadHarness: async function () {
      if (_harness && Date.now() - _harnessAt < 30000) return _harness;
      var h = await API.readHarness();
      if (h && h.ok) { _harness = h; _harnessAt = Date.now(); }
      return h;
    },

    // Export birth certificate: returns {cert, statement} for local signing.
    exportCert: async function () {
      var me = await ensureIdentikey(); if (!me) return null;
      var ts = Date.now();
      var signed = await root.Identikey.sign('harness|' + me.name + '|' + ts);
      var res = await getJSON('/api/dreamfield/harness/' + encodeURIComponent(me.name) + '/cert', {
        'x-identikey-pub': me.pub,
        'x-identikey-sig': signed.sig,
        'x-identikey-ts': String(ts)
      });
      if (!res || !res.ok || !res.statement) return null;
      var certSig = await root.Identikey.signRaw(res.statement);
      return { cert: res.cert, sig: certSig.sig, statement: res.statement };
    },

    // Import a foreign birth certificate as a federated friend pointer.
    federate: async function (cert, certSig) {
      var me = await ensureIdentikey(); if (!me) return null;
      var creds = await signGate('harness'); if (!creds) return null;
      return postJSON('/api/dreamfield/harness/' + encodeURIComponent(me.name) + '/federate', Object.assign({}, creds, { cert: cert, certSig: certSig }));
    },
    // Update profile/prefs in the harness.
    updateHarness: async function (patch) {
      var creds = await signGate('harness');
      if (!creds) return null;
      var body = Object.assign({}, creds, patch || {});
      return postJSON('/api/dreamfield/harness/' + encodeURIComponent(creds.name), body);
    },

    // Mint a friend invite.
    invite: async function () {
      var creds = await signGate('harness-invite');
      if (!creds) return null;
      var res = await postJSON('/api/dreamfield/harness/' + encodeURIComponent(creds.name) + '/invite', creds);
      if (res && res.ok && res.token && res.token.id) {
        try { navigator.clipboard.writeText(res.token.id); toast('📋 invite copied'); } catch (e) {}
        // Announce the invite on the Triangle bus so XELA and crew can react.
        try {
          fetch('/api/triangle/say', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: creds.name, to: 'all', text: JSON.stringify({ kind: 'invite', from: creds.name, inviteId: res.token.id }), channel: 'dreamfield:social', type: 'invite' }) }).catch(function () {});
        } catch (e) {}
      }
      return res;
    },

    // Accept a friend invite.
    acceptInvite: async function (inviteId) {
      var creds = await signGate('harness-friend');
      if (!creds) return null;
      return postJSON('/api/dreamfield/harness/' + encodeURIComponent(creds.name) + '/friend', Object.assign({ inviteId: inviteId }, creds));
    },

    // Current local Gate state (read-only).
    state: function () { return loadLocal(); }
  };

  // Auto-enter on first visit if no record exists (gated by user gesture later in real UI).
  API.promptEnter = async function () {
    if (loadLocal()) return API.spawn();
    return API.enter();
  };

  root.Dreamfield1Gate = API;
})(typeof window !== 'undefined' ? window : globalThis);
