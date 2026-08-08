/* share.js — the 360-cinema, shared.

   env-layers.js has been MP-shared since plan 59; aepinoia saved to a local file. This closes that gap,
   which was the alignment rnd/AEPINOIA-ENV-X10.md said was still owed.

   IT ADDS NO PROTOCOL. Loom (public/farmforge/lib/loom.js) already routes named live channels over the
   existing WS object-sync — publish(resource, action, data) / subscribe(resource, cb) / route(msg) — so a
   dome mix travels on wiring that already carries whiteboards and objects. Adding a WS message type for
   this would have been the ninth-copy mistake again, one layer down.

   THE PAYLOAD IS env-layers' OWN SHAPE ({layers:[{url,op,blend,rot,react,on}], fade}), produced by
   toEnvLayers(). That is deliberate: a stack shared from here can be read by anything that already speaks
   env-layers, and the conversion reports what it could not carry rather than dropping it quietly.

   WHAT THIS DOES NOT DO, said plainly:
     · blob: URLs from a local file picker are meaningless to a peer — they resolve only in the browser
       that made them. Those layers are shared as a NAME with a null url and the receiving side shows them
       as unresolved rather than blank. Sharing real media needs an upload, which is a different build.
     · there is no authority and no conflict resolution. Last publish wins, exactly as env-layers' own
       applyRemote does. Two people editing at once will fight, and the UI says who published last.
     · the room is a shared surface. Publishing puts your mix on everyone's dome in that room.

   Node self-test: `node public/aepinoia/share.js` */
(function (root) {
  'use strict';

  // The Loom channel name doubles as the object KIND on the wire, and the server's guest allowlist
  // (GUEST_OBJECT_KINDS in server/ws/handler.js) already contains `env`. Using 'dome' meant every
  // publish was silently dropped by the guest gate — the two-browser test showed both peers joined,
  // ready, and nothing arriving. 'env' needs no server change: the allowlist anticipated this.
  var RESOURCE = 'env';
  var ROOM = 'world-tree-field';  // the same room /field/ uses — not a new one

  // A received mix is not trusted. It arrives from another browser and is shaped before use: unknown
  // blends normalised, opacities clamped, layer count capped, and anything non-conforming dropped with
  // a count returned so the UI can say "3 of 5 layers accepted" instead of silently showing three.
  function sanitise(doc, opts) {
    var MAX = (opts && opts.max) || 24;
    if (!doc || !Array.isArray(doc.layers)) return { layers: [], fade: 0, rejected: 0, reason: 'not a mix' };
    var out = [], rejected = 0;
    for (var i = 0; i < doc.layers.length; i++) {
      if (out.length >= MAX) { rejected++; continue; }
      var l = doc.layers[i];
      if (!l || typeof l !== 'object') { rejected++; continue; }
      var url = typeof l.url === 'string' ? l.url : null;
      // a blob: url from someone else's browser can never resolve here — keep the row, drop the url
      var unresolved = !!(url && /^blob:/i.test(url));
      if (unresolved) url = null;
      out.push({
        url: url,
        op: typeof l.op === 'number' && isFinite(l.op) ? Math.max(0, Math.min(1, l.op)) : 1,
        blend: typeof l.blend === 'string' ? l.blend : 'normal',
        rot: typeof l.rot === 'number' && isFinite(l.rot) ? ((l.rot % 360) + 360) % 360 : 0,
        react: typeof l.react === 'number' && isFinite(l.react) ? Math.max(0, Math.min(1, l.react)) : 0,
        on: l.on ? 1 : 0,
        // kind/name are aepinoia's extra fields — env-layers ignores them, but the SANITISER must
        // pass them through or it strips them on the way in and every shared sky arrives as a flat
        // colour. Found by a two-browser test after the unit test already passed: the model was
        // lossless and the transport was not. Validated, not trusted: a non-string kind is dropped.
        kind: typeof l.kind === 'string' && /^[a-z]{3,10}$/.test(l.kind) ? l.kind : undefined,
        name: typeof l.name === 'string' ? l.name.slice(0, 48) : undefined,
        unresolved: unresolved
      });
    }
    return { layers: out, fade: typeof doc.fade === 'number' && isFinite(doc.fade)
      ? Math.max(0, Math.min(1, doc.fade)) : 0, rejected: rejected, reason: rejected ? 'over cap or malformed' : null };
  }

  // Two mixes are the same if the layers that MATTER are the same. Used to suppress echo: applying a
  // remote mix must not immediately re-publish it and start a loop between two browsers.
  function sameMix(a, b) {
    if (!a || !b || !a.layers || !b.layers) return false;
    if (a.layers.length !== b.layers.length) return false;
    for (var i = 0; i < a.layers.length; i++) {
      var x = a.layers[i], y = b.layers[i];
      if (x.url !== y.url || x.blend !== y.blend || x.on !== y.on) return false;
      if (Math.abs((x.op || 0) - (y.op || 0)) > 0.001) return false;
      if (Math.abs((x.rot || 0) - (y.rot || 0)) > 0.01) return false;
    }
    return true;
  }

  var API = { RESOURCE: RESOURCE, ROOM: ROOM, sanitise: sanitise, sameMix: sameMix };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // a non-mix is refused, not coerced
      assert.strictEqual(sanitise(null).layers.length, 0);
      assert.strictEqual(sanitise({}).reason, 'not a mix');
      assert.strictEqual(sanitise({ layers: 'no' }).layers.length, 0);

      // hostile values are clamped, never passed through
      var s = sanitise({ layers: [
        { url: 'a.hdr', op: 99, blend: 'evil', rot: 725, react: -3, on: 1 },
        { url: 12345, op: NaN, on: 0 },
        null,
        'nonsense'
      ], fade: 42 });
      assert.strictEqual(s.layers[0].op, 1, 'opacity clamps high');
      assert.strictEqual(s.layers[0].rot, 5, 'rotation wraps');
      assert.strictEqual(s.layers[0].react, 0, 'negative react clamps');
      assert.strictEqual(s.layers[0].blend, 'evil', 'blend passes through for the model to normalise');
      assert.strictEqual(s.layers[1].url, null, 'a non-string url becomes null, not "12345"');
      assert.strictEqual(s.layers[1].op, 1, 'NaN opacity is not NaN');
      assert.strictEqual(s.layers.length, 2, 'null and a string are not layers');
      assert.strictEqual(s.rejected, 2, 'and the count of what was refused is REPORTED');
      assert.strictEqual(s.fade, 1, 'fade clamps');

      // blob: urls cannot resolve in another browser — the row survives, the url does not
      var blob = sanitise({ layers: [{ url: 'blob:http://x/abc', op: 1, on: 1 }] });
      assert.strictEqual(blob.layers[0].url, null, 'a foreign blob url is dropped');
      assert.strictEqual(blob.layers[0].unresolved, true, 'and the layer says so rather than looking empty');
      assert.strictEqual(sanitise({ layers: [{ url: 'https://x/a.hdr', on: 1 }] }).layers[0].unresolved,
        false, 'a real url is not marked unresolved');

      // aepinoia's extra fields must SURVIVE sanitisation, or the transport silently degrades kinds
      var kept = sanitise({ layers: [{ url: null, kind: 'sky', name: 'horizon', op: 1, on: 1 }] });
      assert.strictEqual(kept.layers[0].kind, 'sky', 'kind survives the sanitiser');
      assert.strictEqual(kept.layers[0].name, 'horizon', 'name survives');
      assert.strictEqual(sanitise({ layers: [{ kind: 999, name: 12, on: 1 }] }).layers[0].kind, undefined,
        'a non-string kind is dropped, not coerced');
      assert.strictEqual(sanitise({ layers: [{ kind: 'DROP TABLE', on: 1 }] }).layers[0].kind, undefined,
        'a kind that is not a plain lowercase word is refused');

      // the cap holds and reports
      var many = { layers: [] };
      for (var i = 0; i < 40; i++) many.layers.push({ url: 'u' + i, op: 1, on: 1 });
      var capped = sanitise(many);
      assert.strictEqual(capped.layers.length, 24, 'capped');
      assert.strictEqual(capped.rejected, 16, 'and says how many it refused');

      // echo suppression: applying a remote mix must not re-publish it
      var m1 = { layers: [{ url: 'a', op: 0.5, blend: 'add', rot: 90, on: 1 }] };
      var m2 = { layers: [{ url: 'a', op: 0.5, blend: 'add', rot: 90, on: 1 }] };
      assert.strictEqual(sameMix(m1, m2), true, 'identical mixes compare equal — no echo loop');
      assert.strictEqual(sameMix(m1, { layers: [{ url: 'a', op: 0.9, blend: 'add', rot: 90, on: 1 }] }),
        false, 'a real opacity change is NOT suppressed');
      assert.strictEqual(sameMix(m1, { layers: [] }), false, 'different lengths differ');
      assert.strictEqual(sameMix(null, m1), false, 'nothing is never the same as something');
      // float noise must not defeat suppression
      assert.strictEqual(sameMix(m1, { layers: [{ url: 'a', op: 0.5000001, blend: 'add', rot: 90, on: 1 }] }),
        true, 'sub-threshold float noise does not count as a change');

      console.log('🟢 aepinoia share PASS — hostile mixes sanitised and counted, foreign blob urls '
        + 'refused but their rows kept, echo suppressed without swallowing real changes');
      return;
    }
  }

  if (typeof window === 'undefined') return;
  root.AeShare = API;

  // ── browser ───────────────────────────────────────────────────────────────────────────────────
  var ws = null, loom = null, ready = false, lastApplied = null, lastPublished = null;
  var peers = 0, lastFrom = null, onApply = null, status = 'offline';

  function setStatus(s2) {
    status = s2;
    var el = document.getElementById('ae-share-status');
    if (el) {
      el.textContent = s2 + (peers ? ' · ' + peers + ' peer' + (peers === 1 ? '' : 's') : '')
        + (lastFrom ? ' · from ' + String(lastFrom).slice(0, 8) : '');
      el.className = 'ss ' + (s2 === 'shared' ? 'ok' : s2 === 'offline' ? 'off' : 'wait');
    }
  }
  API.status = function () { return { status: status, peers: peers, ready: ready }; };

  API.connect = function (opts) {
    if (ws) return API;
    opts = opts || {};
    onApply = opts.onApply || null;
    setStatus('connecting');
    try {
      ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    } catch (e) { setStatus('offline'); return API; }

    ws.onopen = function () {
      // the same guest handshake /field/ uses — not a new auth path
      try { ws.send(JSON.stringify({ type: 'auth', guest: true, password: 'worldtree' })); } catch (e) {}
    };
    ws.onerror = function () { setStatus('offline'); };
    ws.onclose = function () { ready = false; ws = null; setStatus('offline'); };
    ws.onmessage = function (ev) {
      var m = null;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.type === 'init') {
        try {
          ws.send(JSON.stringify({ type: 'join-room', slug: ROOM,
            playerName: 'aepinoia-' + Math.floor(performance.now() % 9999), avatarConfig: {} }));
        } catch (e) {}
        return;
      }
      if (m.type === 'room-joined' || m.type === 'room-rejoined') {
        ready = true;
        peers = Array.isArray(m.players) ? Math.max(0, m.players.length - 1) : 0;
        // Loom rides the WS we just opened — no second connection, no new message type
        if (root.Loom && root.Loom.mount) {
          loom = root.Loom.mount({
            // Loom calls send(ACTION, OBJECTDATA) — two arguments. A one-argument sender stringifies
            // only the action, putting the literal "update" on the wire. It fails silently because a
            // malformed message is simply ignored by the server, so nothing errors and nothing arrives.
            send: function (action, objectData) {
              try {
                ws.send(JSON.stringify({ type: 'room-object-sync', action: action,
                  objectData: objectData, uuid: 'aepinoia-env' }));
              } catch (e) { /* socket closing — the status line already reports offline */ }
            },
            resources: [{ name: RESOURCE, live: RESOURCE }]
          });
          if (loom.live && loom.live.subscribe) {
            loom.live.subscribe(RESOURCE, function (msg) {
              var doc = msg && (msg.objectData || msg.data || msg);
              var clean = sanitise(doc);
              if (!clean.layers.length && clean.reason) return;
              if (sameMix(clean, lastPublished)) return;      // our own mix coming back
              lastApplied = clean;
              lastFrom = msg && (msg.playerId || msg.id) || null;
              setStatus('shared');
              if (onApply) onApply(clean);
            });
          }
        }
        setStatus(loom ? 'joined' : 'joined (no Loom)');
        return;
      }
      if (m.type === 'player-join') { peers++; setStatus(status); return; }
      if (m.type === 'player-leave') { peers = Math.max(0, peers - 1); setStatus(status); return; }
      if (m.type === 'room-error' || m.type === 'auth-failed') { setStatus('refused'); return; }
      if (loom && loom.live && loom.live.route) loom.live.route(m);
    };
    return API;
  };

  API.publish = function (doc) {
    if (!ready || !loom || !loom.live || !loom.live.publish) return false;
    var clean = sanitise(doc);
    if (sameMix(clean, lastApplied)) return false;            // do not echo what we just received
    lastPublished = clean;
    try { loom.live.publish(RESOURCE, 'update', clean); } catch (e) { return false; }
    setStatus('shared');
    return true;
  };
  API.lastApplied = function () { return lastApplied; };
  API.disconnect = function () { if (ws) { try { ws.close(); } catch (e) {} } ws = null; ready = false; };
})(typeof window !== 'undefined' ? window : globalThis);
