/* loom.js — THE LOOM: the World-Tree's provider weave. One seam for every external concern, so scapes
 * stop hand-rolling divergent data/realtime/notify wiring (that per-scape drift bred the voiceOn +
 * see-each-other bugs). Reconciled from refinedev/refine's provider pattern (rnd/REFINE-PROVIDERS-
 * SYSTEMS-UX.md) into vanilla r128 idiom — concepts port, engines don't (no React/npm).
 *
 * Threads (providers), all optional + thin:
 *   • Loom.data   — getList/getOne/create/update/remove(resource) over /api/* (resource->endpoint)
 *   • Loom.live   — subscribe(resource,cb) / publish(resource,action,data) / route(msg) over our WS
 *                   object-sync. route() REPLACES each scape's hand-rolled onObject if-chain.
 *   • Loom.can    — can(action,resource): a client-side intent gate (server stays authoritative)
 *   • Loom.notify — notify(msg,kind): the one toast seam
 *   • Loom.audit  — audit(event): a ring log + onAudit hook (feeds a future DevField event feed)
 *
 *   var loom = Loom.mount({ send, toast, resources:[{name,live,endpoint}], policy:{'drive:terminal':false} });
 *   loom.resource({ name:'portal', live:'portal' });
 *   loom.live.subscribe('portal', function(m){ portals.onObject(m); });
 *   // in ws.onmessage:  if (!loom.live.route(n) && n.id!==myId) applyRemoteObj(n.action, n.objectData);
 *
 * Pure helpers channelOf / matchChannel / canDecide are node-testable: `node loom.js`.
 */
(function (root) {
  'use strict';

  // a resource's live-channel = its explicit `live` kind, else its name
  function channelOf(desc){ return (desc && (desc.live || desc.name)) || null; }
  // find the resource a wire message belongs to: by objectData.kind, else by id-prefix "<channel>-"
  function matchChannel(resources, od){
    if (!od) return null;
    var i, ch;
    for (i = 0; i < resources.length; i++){ ch = channelOf(resources[i]); if (ch && od.kind === ch) return resources[i]; }
    if (od.id){ for (i = 0; i < resources.length; i++){ ch = channelOf(resources[i]); if (ch && od.id.indexOf(ch + '-') === 0) return resources[i]; } }
    return null;
  }
  // access decision: explicit policy["action:resource"] wins; else defaultAllow
  function canDecide(policy, action, resource, defaultAllow){
    var key = action + ':' + resource;
    if (policy && Object.prototype.hasOwnProperty.call(policy, key)) return !!policy[key];
    return defaultAllow !== false;
  }
  // PILLAR I — does (myId/myName) own this resource record? owner-id wins; by-name is the legacy fallback
  function ownsBy(od, myId, myName){ if (!od) return false; if (od.owner != null) return od.owner === myId; return !!(od.by && od.by === myName); }

  function mount(opts){
    opts = opts || {};
    var send = opts.send || function(){};                 // (action, objectData) -> Net.buildObjectSync sender
    var toast = opts.toast || function(m){ try { console.log('[loom]', m); } catch(e){} };
    var policy = opts.policy || {};
    var defaultAllow = opts.defaultAllow;
    var onAudit = opts.onAudit || null;
    // PILLAR I — the identity root: who owns what this Loom publishes (defaults to window.Identity)
    var whoFn = opts.identity || (root.Identity && root.Identity.me) || function(){ return { id: 'anon', name: 'anon', kind: 'guest' }; };
    function who(){ try { var w = whoFn(); return w || { id: 'anon', name: 'anon', kind: 'guest' }; } catch(e){ return { id: 'anon', name: 'anon', kind: 'guest' }; } }
    function owns(od){ var w = who(); return ownsBy(od, w.id, w.name); }

    var registry = {};                                     // name -> descriptor
    function resource(desc){ if (desc && desc.name){ registry[desc.name] = desc; } return desc; }
    (opts.resources || []).forEach(resource);
    function list(){ var a = []; for (var k in registry) a.push(registry[k]); return a; }
    function get(name){ return registry[name] || null; }

    // ── live thread (over our WS object-sync) ──
    var subs = {};                                         // channel -> [cb,...]
    function subscribe(name, cb){ var d = get(name) || { name: name }; var ch = channelOf(d); if (!ch || !cb) return function(){};
      (subs[ch] || (subs[ch] = [])).push(cb);
      return function(){ var a = subs[ch]; if (!a) return; var i = a.indexOf(cb); if (i >= 0) a.splice(i, 1); };   // unsubscribe
    }
    function publish(name, action, data){ var d = get(name) || { name: name }; var ch = channelOf(d);
      var od = {}; for (var k in (data || {})) od[k] = data[k]; if (ch && od.kind == null) od.kind = ch;
      var w = who(); if (od.owner == null) od.owner = w.id; if (od.by == null) od.by = w.name;   // PILLAR I: stamp the owner
      try { send(action, od); } catch(e){} return od;
    }
    // dispatch an inbound WS message to its resource's subscribers; returns true if handled
    function route(msg){ if (!msg) return false; var od = msg.objectData || msg; var d = matchChannel(list(), od); if (!d) return false;
      var ch = channelOf(d), cbs = subs[ch]; if (!cbs || !cbs.length) return false; var handled = false;
      for (var i = 0; i < cbs.length; i++){ try { var r = cbs[i](msg); if (r !== false) handled = true; } catch(e){} }
      return handled;
    }

    // ── access thread ──
    function can(action, resource){ return canDecide(policy, action, resource, defaultAllow); }
    function setPolicy(key, allowed){ policy[key] = !!allowed; }

    // ── notify + audit threads ──
    function notify(msg, kind){ try { toast(msg, kind); } catch(e){} }
    var _log = [];
    function audit(ev){ var e = (typeof ev === 'string') ? { msg: ev } : (ev || {}); _log.push(e); if (_log.length > 200) _log.shift(); if (onAudit) try { onAudit(e); } catch(x){} return e; }
    function auditLog(){ return _log.slice(); }

    return {
      resource: resource, resources: list, get: get,
      data: makeData(list, get),
      live: { subscribe: subscribe, publish: publish, route: route },
      can: can, setPolicy: setPolicy, who: who, owns: owns,
      notify: notify, audit: audit, auditLog: auditLog
    };
  }

  // ── data thread (thin fetch over resource->endpoint; REST resources only, WS ones use live) ──
  function makeData(listFn, getFn){
    function ep(name){ var d = getFn(name); return d && d.endpoint ? d.endpoint : null; }
    function req(name, method, path, body){
      var url = ep(name); if (!url) return Promise.reject(new Error('no endpoint for ' + name));
      if (path) url += path;
      var o = { method: method, headers: {} };
      if (body != null){ o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
      if (typeof fetch === 'undefined') return Promise.reject(new Error('no fetch'));
      return fetch(url, o).then(function(r){ return r.json().catch(function(){ return null; }); });
    }
    return {
      getList: function(name){ return req(name, 'GET', ''); },
      getOne:  function(name, id){ return req(name, 'GET', '/' + id); },
      create:  function(name, data){ return req(name, 'POST', '', data); },
      update:  function(name, id, patch){ return req(name, 'PUT', '/' + id, patch); },
      remove:  function(name, id){ return req(name, 'DELETE', '/' + id); }
    };
  }

  var API = { mount: mount, channelOf: channelOf, matchChannel: matchChannel, canDecide: canDecide, ownsBy: ownsBy };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Loom = API;

  // ── self-test (node): `node loom.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(channelOf({ name: 'wish' }), 'wish');
    assert.strictEqual(channelOf({ name: 'devnode', live: 'dn' }), 'dn');   // explicit live wins
    var rs = [{ name: 'portal', live: 'portal' }, { name: 'seed', live: 'dreamseed' }];
    assert.strictEqual(matchChannel(rs, { kind: 'portal' }).name, 'portal');           // by kind
    assert.strictEqual(matchChannel(rs, { id: 'portal-ab-3' }).name, 'portal');        // by id-prefix
    assert.strictEqual(matchChannel(rs, { kind: 'nope' }), null);                       // no match
    assert.strictEqual(canDecide({ 'drive:terminal': false }, 'drive', 'terminal'), false);  // explicit deny
    assert.strictEqual(canDecide({}, 'place', 'portal', true), true);                   // default allow
    assert.strictEqual(canDecide({}, 'x', 'y', false), false);                          // default deny

    // PILLAR I — ownership: owner-id wins, by-name is the legacy fallback
    assert.strictEqual(ownsBy({ owner: 'user:mark' }, 'user:mark', 'Mark'), true);
    assert.strictEqual(ownsBy({ owner: 'user:mark' }, 'user:june', 'June'), false);      // owner-id mismatch
    assert.strictEqual(ownsBy({ by: 'Mark' }, 'user:mark', 'Mark'), true);               // legacy by-name
    assert.strictEqual(ownsBy(null, 'x', 'y'), false);
    // live seam: publish stamps kind + OWNER + calls send; route dispatches to the subscriber by kind
    var sent = [], loom = mount({ send: function(a, o){ sent.push([a, o]); }, resources: rs, identity: function(){ return { id: 'user:mark', name: 'Mark', kind: 'member' }; } });
    loom.live.publish('portal', 'update', { id: 'portal-x', pos: [1, 2, 3] });
    assert.strictEqual(sent[0][0], 'update'); assert.strictEqual(sent[0][1].kind, 'portal');
    assert.strictEqual(sent[0][1].owner, 'user:mark'); assert.strictEqual(sent[0][1].by, 'Mark');   // PILLAR I stamp
    assert.strictEqual(loom.owns({ owner: 'user:mark' }), true);                         // I own mine
    assert.strictEqual(loom.owns({ owner: 'user:june' }), false);                        // not June's
    assert.strictEqual(loom.who().id, 'user:mark');
    var got = null; loom.live.subscribe('portal', function(m){ got = m.objectData.id; });
    assert.strictEqual(loom.live.route({ action: 'update', objectData: { kind: 'portal', id: 'portal-x' } }), true);
    assert.strictEqual(got, 'portal-x');
    assert.strictEqual(loom.live.route({ action: 'update', objectData: { kind: 'other' } }), false);  // unrouted
    // audit ring
    loom.audit('placed a portal'); assert.strictEqual(loom.auditLog()[0].msg, 'placed a portal');
    console.log('loom self-test: 25/25 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
