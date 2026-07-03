/* projectbridge.js — FUSION FU1 (rnd/FUSION-DASHBOARD-SKYGRAPH.md): the resource bridge.
 * June's dashboard and SkyGraph are two surfaces of one resource spine. This maps her live PROJECT
 * (rooms = the folder/project unit, from /api/rooms) into SkyGraph-shaped nodes — READ-ONLY, so
 * nothing of her dashboard is touched. It proves the room⇄node keystone before any write-back (FU4).
 * Owner comes straight from the room's ownerId (PILLAR I): every project node carries who owns it.
 *
 *   Projectbridge.roomsToGraph(rooms) -> { nodes, edges, meta }   // pure
 *   Projectbridge.load(cb)            -> fetch /api/rooms, then cb(graph)
 *
 * Pure roomsToGraph / ringXY are node-testable: `node projectbridge.js`.
 */
(function (root) {
  'use strict';

  function ringXY(i, n, r) { r = r || 0.34; var a = (i / Math.max(1, n)) * 6.28318; return [ +(0.5 + Math.cos(a) * r).toFixed(4), +(0.5 + Math.sin(a) * r).toFixed(4) ]; }

  // pure: live rooms -> a SkyGraph graph (a project hub + a node per room, owner-stamped)
  function roomsToGraph(rooms) {
    rooms = rooms || [];
    var nodes = [{ id: 'project-root', label: '🏛 The Project', cat: 'lane', realm: 'foundation', type: 'hub',
      cx: 0.5, cy: 0.5, r: 24, note: 'June\'s live project — ' + rooms.length + ' room' + (rooms.length === 1 ? '' : 's') + ' (the folder/project system)', files: ['game-workspace/rooms/'], owner: '', creator: '' }];
    var edges = [];
    rooms.forEach(function (rm, i) {
      var xy = ringXY(i, rooms.length), id = 'room-' + (rm.slug || i);
      var created = ''; try { created = rm.createdAt ? new Date(rm.createdAt).toISOString().slice(0, 10) : ''; } catch (e) {}
      nodes.push({ id: id, label: rm.name || rm.slug || 'room', cat: 'scape', realm: 'cartograph', type: 'room',
        cx: xy[0], cy: xy[1], r: 14, slug: rm.slug || '', status: ((rm.playerCount || 0) > 0) ? 'live' : 'idle',
        note: (rm.description || 'a room') + ' · env: ' + (rm.environment || 'default'),
        creator: rm.ownerId || '', owner: rm.ownerId ? ('user:' + rm.ownerId) : '',
        space: (rm.playerCount || 0) + ' here / ' + (rm.maxPlayers || 0) + ' max' + (rm.password ? ' · 🔒' : ''),
        files: ['game-workspace/rooms/' + (rm.slug || '')],
        // FU3 — the structured detail panel (dashboard-style), the twin of opening this room in June's dashboard
        detail: [
          { label: 'slug', value: rm.slug || '' },
          { label: 'environment', value: rm.environment || 'default' },
          { label: 'players', value: (rm.playerCount || 0) + ' / ' + (rm.maxPlayers || 0) },
          { label: 'owner', value: rm.ownerId || '—' },
          { label: 'locked', value: rm.password ? 'yes 🔒' : 'no' },
          { label: 'created', value: created || '—' }
        ],
        open: '/#dashboard' });
      edges.push(['project-root', id, 'f', 'owns']);
    });
    return { nodes: nodes, edges: edges, meta: { title: 'The Project (live)', savedBy: 'bridge' } };
  }

  function load(cb) {
    if (typeof fetch === 'undefined') { cb && cb(roomsToGraph([])); return; }
    fetch('/api/rooms').then(function (r) { return r.json(); })
      .then(function (j) { cb && cb(roomsToGraph((j && j.rooms) || [])); })
      .catch(function () { cb && cb(null); });
  }

  var API = { roomsToGraph: roomsToGraph, ringXY: ringXY, load: load };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Projectbridge = API;

  // ── self-test (node): `node projectbridge.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var g = roomsToGraph([{ slug: 'dojo', name: 'Dojo', ownerId: 'juna', environment: 'cosmic', playerCount: 2, maxPlayers: 8 }]);
    assert.strictEqual(g.nodes.length, 2);                        // hub + 1 room
    assert.strictEqual(g.nodes[0].id, 'project-root');
    assert.strictEqual(g.nodes[1].id, 'room-dojo');
    assert.strictEqual(g.nodes[1].owner, 'user:juna');           // PILLAR I: owner from ownerId
    assert.strictEqual(g.nodes[1].type, 'room');
    assert.deepStrictEqual(g.edges[0], ['project-root', 'room-dojo', 'f', 'owns']);
    assert.ok(g.nodes[1].space.indexOf('2 here / 8 max') >= 0);
    // FU3 — the structured detail rows (the dashboard twin)
    assert.ok(Array.isArray(g.nodes[1].detail) && g.nodes[1].detail.length >= 5);
    assert.strictEqual(g.nodes[1].detail[0].label, 'slug'); assert.strictEqual(g.nodes[1].detail[0].value, 'dojo');
    assert.strictEqual(g.nodes[1].open, '/#dashboard');
    assert.strictEqual(g.nodes[1].slug, 'dojo');   // FU4: slug carried for write-back
    assert.strictEqual(g.nodes[1].status, 'live');  // SG5: occupied room is live (playerCount 2)
    assert.strictEqual(roomsToGraph([{slug:'q'}]).nodes[1].status, 'idle');  // empty -> idle
    var empty = roomsToGraph([]);
    assert.strictEqual(empty.nodes.length, 1);                    // just the hub
    assert.strictEqual(empty.edges.length, 0);
    assert.deepStrictEqual(roomsToGraph(null).edges, []);        // null-safe
    var xy = ringXY(0, 4); assert.ok(xy[0] > 0.5 && Math.abs(xy[1] - 0.5) < 0.001);   // i=0 -> +x
    assert.strictEqual(roomsToGraph([{ slug: 'x' }]).nodes[1].owner, '');             // no ownerId -> no owner
    console.log('projectbridge self-test: 17/17 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
