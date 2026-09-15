/* audionode.js — placeable world sound (plan 63 E3) + nested reverb zones (E4) + scape acoustics (E5).
 * Unity/Unreal-grade environment audio on OUR stack:
 *   - an AUDIONODE is a kinded object {id,kind:'audionode',url,position,vol,ref,max,loop} dropped INTO
 *     the scene: it plays FROM there (HRTF panner -> Audiobus 'ambient' bus), MP-synced via the scape's
 *     existing room-object-sync + kinded-store (so it survives reload, like portals/seeds).
 *   - an AUDIOZONE is a kinded object {id,kind:'audiozone',position,radius,preset,priority}: a sphere the
 *     listener walks into; innermost/highest-priority zone wins; the master reverb crossfades to its
 *     preset (ConvolverNode with a procedurally-generated impulse — no IR files to host).
 *   - a scape ROOT PRESET (opts.roomPreset) is the zone you're in when in no zone: the scape's acoustic.
 *
 * Mount (after Audiobus):
 *   var anodes = Audionode.mount(THREE, { bus:'ambient', toast, send(obj),                 // send = ws send
 *     listener(){ return {pos:{x,y,z}, dir:{x,y,z}}; }, roomPreset:'hall', scape:'roundtable' });
 *   anodes.onObject(n)   // feed kind==='object' room-object-sync msgs (add/update/remove)
 *   anodes.place(url)    // drop a sound at the listener's feet (broadcasts + persists)
 *   anodes.placeZone(preset, radius)  // drop a reverb zone
 *   anodes.update(dt)    // each frame (throttled inside): listener pose + zone test
 *   anodes.list() / anodes.zone()     // live nodes / active zone name
 *
 * Pure helpers (node-testable `node audionode.js`): zoneFor, clampNode, PRESETS.
 */
(function (root) {
  'use strict';

  // reverb presets: seconds of decay + density character for the generated impulse
  var PRESETS = { dry: { dur: 0, wet: 0 }, hall: { dur: 1.2, wet: 0.22 }, cathedral: { dur: 3.2, wet: 0.34 }, cave: { dur: 1.8, wet: 0.42 }, underwater: { dur: 2.4, wet: 0.5, lp: 700 }, shimmer: { dur: 2.0, wet: 0.28 } };

  function clampNode(o) {
    o = o || {};
    var p = o.position || {};
    return {
      id: String(o.id || 'an-' + Math.random().toString(36).slice(2, 9)).slice(0, 48),
      url: String(o.url || '').slice(0, 500),
      position: { x: +p.x || 0, y: +p.y || 0, z: +p.z || 0 },
      vol: Math.max(0, Math.min(1, o.vol == null ? 0.8 : +o.vol)),
      ref: Math.max(0.5, Math.min(30, +o.ref || 2)),
      max: Math.max(5, Math.min(200, +o.max || 45)),
      loop: o.loop !== false,
      // SL8 (gap 7): audio joins ownership — carry who placed it, like portals/seeds/loomfeed.
      by: String(o.by || '').slice(0, 48) || undefined,
      owner: String(o.owner || '').slice(0, 48) || undefined,
    };
  }
  // innermost wins = smallest radius among containing zones; priority breaks ties
  function zoneFor(zones, pos) {
    var best = null;
    for (var i = 0; i < zones.length; i++) {
      var z = zones[i]; if (!z || !z.position) continue;
      var dx = pos.x - z.position.x, dy = pos.y - z.position.y, dz = pos.z - z.position.z;
      if (dx * dx + dy * dy + dz * dz > z.radius * z.radius) continue;
      if (!best || z.radius < best.radius || (z.radius === best.radius && (z.priority || 0) > (best.priority || 0))) best = z;
    }
    return best;
  }

  // CA12 audio-consistency: a deterministic hash of the audio WORLD (nodes+zones), so every client
  // can prove it hears the same scene. Positions quantized to 0.1m (fast-lane lerp jitter is not a
  // divergence). Pure — node-testable.
  function stateHash(nodeList, zoneList) {
    function q(v) { return Math.round((+v || 0) * 10) / 10; }
    var ns = (nodeList || []).map(function (n) { return n.id + '@' + q(n.pos && n.pos.x) + ',' + q(n.pos && n.pos.y) + ',' + q(n.pos && n.pos.z) + ':' + (n.url || '').split('/').pop(); }).sort();
    var zs = (zoneList || []).map(function (z) { return z.id + '@' + q(z.position && z.position.x) + ',' + q(z.position && z.position.z) + ':' + z.preset + ':' + q(z.radius); }).sort();
    var str = 'N|' + ns.join('|') + '||Z|' + zs.join('|');
    var h = 0; for (var i = 0; i < str.length; i++) { h = ((h << 5) - h + str.charCodeAt(i)) | 0; }
    return h.toString(36) + '/' + ns.length + '.' + zs.length;
  }

  var API = { PRESETS: PRESETS, clampNode: clampNode, zoneFor: zoneFor, stateHash: stateHash };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var n = clampNode({ id: 'x', url: 'a.mp3', position: { x: 1, y: 2, z: 3 }, vol: 7, ref: 0.1, max: 9999 });
      assert.strictEqual(n.vol, 1); assert.strictEqual(n.ref, 0.5); assert.strictEqual(n.max, 200); assert.strictEqual(n.loop, true);
      assert.strictEqual(clampNode({}).position.x, 0);
      assert.strictEqual(clampNode({ by: 'June' }).by, 'June', 'SL8: by preserved through clamp');
      assert.strictEqual(clampNode({ owner: 'wt1:abc' }).owner, 'wt1:abc', 'SL8: owner preserved');
      assert.strictEqual(clampNode({}).by, undefined, 'SL8: no by → undefined (no junk field)');
      var zs = [{ id: 'big', position: { x: 0, y: 0, z: 0 }, radius: 20 }, { id: 'small', position: { x: 0, y: 0, z: 0 }, radius: 5 }];
      assert.strictEqual(zoneFor(zs, { x: 1, y: 0, z: 0 }).id, 'small');          // innermost wins
      assert.strictEqual(zoneFor(zs, { x: 10, y: 0, z: 0 }).id, 'big');           // only the outer contains
      assert.strictEqual(zoneFor(zs, { x: 99, y: 0, z: 0 }), null);               // outside all
      var tie = [{ id: 'a', position: { x: 0, y: 0, z: 0 }, radius: 5, priority: 1 }, { id: 'b', position: { x: 0, y: 0, z: 0 }, radius: 5, priority: 2 }];
      assert.strictEqual(zoneFor(tie, { x: 0, y: 0, z: 0 }).id, 'b');             // priority breaks ties
      assert.ok(PRESETS.cathedral.dur > PRESETS.hall.dur);
      assert.strictEqual(PRESETS.dry.wet, 0);
      // stateHash: order-independent, quantized, structural
      var h1 = stateHash([{id:'a',pos:{x:1,y:0,z:2},url:'/x/t.wav'},{id:'b',pos:{x:5,y:0,z:0},url:'/y/u.wav'}], [{id:'z1',position:{x:0,z:0},preset:'hall',radius:9}]);
      var h2 = stateHash([{id:'b',pos:{x:5,y:0,z:0},url:'/z/u.wav'},{id:'a',pos:{x:1.03,y:0,z:2},url:'q/t.wav'}], [{id:'z1',position:{x:0,z:0},preset:'hall',radius:9}]);
      assert.strictEqual(h1, h2, 'stateHash: order + <0.1m jitter + path-prefix agnostic');
      assert.notStrictEqual(h1, stateHash([{id:'a',pos:{x:1,y:0,z:2},url:'t.wav'}], []), 'different worlds differ');
      assert.strictEqual(stateHash([], []), stateHash(null, null), 'empty stable');
      console.log('audionode self-test: 15/15 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    if (!root.Audiobus) return null;
    var AB = root.Audiobus;
    var toast = opts.toast || function () {};
    var send = opts.send || function () {};
    var listener = opts.listener || function () { return null; };
    var busName = opts.bus || 'ambient';
    var SCAPE = opts.scape || 'scape';
    var nodes = {}, zones = {}, pendingPlay = [], zoneNow = null, lastZoneCheck = 0;

    // SL8: the placer's handle — audionodes/audiozones carry it so the audio world joins ownership.
    function myName() { try { return (root.Identity && root.Identity.me) ? (root.Identity.me().name || '') : ''; } catch (e) { return ''; } }

    // ── zone acoustics ride the MASTER reverb rail in audiobus (voice+music+sfx all feel the room) ──
    var curPreset = 'dry', irCache = {};
    function impulse(preset) {
      var P = PRESETS[preset]; if (!P || !P.dur) return null;
      if (irCache[preset]) return irCache[preset];
      var ctx = AB.ctx(), rate = ctx.sampleRate, len = Math.max(1, Math.floor(P.dur * rate));
      var buf = ctx.createBuffer(2, len, rate);
      for (var ch = 0; ch < 2; ch++) { var d = buf.getChannelData(ch);
        for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2); }
      irCache[preset] = buf; return buf;
    }
    function setPreset(preset) {
      preset = PRESETS[preset] ? preset : 'dry';
      if (preset === curPreset || !AB.setReverb) return;
      curPreset = preset;
      var P = PRESETS[preset];
      AB.setReverb(P.dur ? impulse(preset) : null, P.wet || 0);
      toast('👂 ' + preset);
    }

    // ── audionode lifecycle ──
    // isReplay = this add is the kinded-store REPLAY to a fresh joiner (server stamps playerId
    // 'persist' → n.id === 'persist'), NOT a live placement. A one-shot (loop:false) already fired
    // for whoever was present; a joiner must NOT hear it re-fire (audit gap #2). The stone still
    // spawns (object-graph stays consistent + the CA12 hash still converges) — it just doesn't
    // auto-play. Looping/ambient nodes DO start on join, as they should.
    function spawn(o, isReplay) {
      o = clampNode(o);
      if (nodes[o.id] || !o.url) return;
      var ctx = AB.ctx(); if (!ctx) return;
      var el = document.createElement('audio');
      el.crossOrigin = 'anonymous'; el.loop = o.loop; el.src = o.url; el.volume = 1;
      var pan = ctx.createPanner();
      pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse';
      pan.refDistance = o.ref; pan.maxDistance = o.max; pan.rolloffFactor = 1.3;
      pan.setPosition(o.position.x, o.position.y, o.position.z);
      var g = ctx.createGain(); g.gain.value = o.vol;
      var srcNode = null; try { srcNode = ctx.createMediaElementSource(el); srcNode.connect(g); g.connect(pan); pan.connect(AB.bus(busName)); } catch (e) { return; }
      // the SOUND-STONE (plan 65 CA): a visible, grabbable orb — pick it up and the sound follows.
      // Only when a scene is present (backward-compatible: no scene = invisible panner as before).
      var mesh = null; var sc = (typeof opts.scene === 'function') ? opts.scene() : opts.scene;
      if (sc && THREE) {
        mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16),
          new THREE.MeshBasicMaterial({ color: 0x6fdc8c, transparent: true, opacity: 0.7 }));
        mesh.position.set(o.position.x, o.position.y, o.position.z);
        var halo = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0x6fdc8c, transparent: true, opacity: 0.15 }));
        mesh.add(halo); sc.add(mesh);
      }
      nodes[o.id] = { o: o, el: el, pan: pan, g: g, src: srcNode, mesh: mesh };
      if (mesh && opts.onSpawn) try { opts.onSpawn(o.id, mesh); } catch (e) {}
      if (!(isReplay && o.loop === false)) el.play().catch(function () { pendingPlay.push(el); });   // autoplay law: retry on next gesture (but a replayed one-shot stays silent)
      return nodes[o.id];
    }
    function remove(id) { var n = nodes[id]; if (!n) return; try { n.el.pause(); n.el.src = ''; } catch (e) {}
      try { if (n.src) n.src.disconnect(); n.g.disconnect(); n.pan.disconnect(); } catch (e) {}   // BUG#5: free the WebAudio graph, not just the element
      if (n.mesh) { var sc2 = (typeof opts.scene === 'function') ? opts.scene() : opts.scene; if (sc2) { try { sc2.remove(n.mesh); } catch (e) {} } }
      delete nodes[id]; }
    document.addEventListener('pointerdown', function () { pendingPlay.splice(0).forEach(function (el) { el.play().catch(function () {}); }); }, { passive: true });

    // ── network: feed room-object-sync (Net.parse kind 'object'); we tag objects with scape ──
    function onObject(n) {
      var od = n && n.objectData; if (!od) return false;
      if (od.kind === 'audionode') {
        if (od.scape && od.scape !== SCAPE) return true;
        if (n.action === 'remove' || n.action === 'delete') remove(od.id);
        else if (n.action === 'update' && nodes[od.id] && nodes[od.id].mesh && od.position) { nodes[od.id].mesh.position.set(+od.position.x || 0, +od.position.y || 0, +od.position.z || 0); }
        else spawn(od, n && n.id === 'persist');   // replayed one-shot spawns silent (audit gap #2)
        return true;
      }
      if (od.kind === 'audiozone') {
        if (od.scape && od.scape !== SCAPE) return true;
        if (n.action === 'remove' || n.action === 'delete') delete zones[od.id];
        else zones[od.id] = { id: od.id, position: od.position || { x: 0, y: 0, z: 0 }, radius: Math.max(1, Math.min(120, +od.radius || 8)), preset: PRESETS[od.preset] ? od.preset : 'hall', priority: +od.priority || 0 };
        return true;
      }
      return false;
    }
    function broadcast(od) { try { send(root.Net ? Net.buildObjectSync('add', od) : { type: 'room-object-sync', action: 'add', objectData: od }); } catch (e) {} }
    // bt0: a USER delete must tombstone server-side, else the kinded-store replays it on share/rejoin.
    // remove() stays local (remote-apply path in onObject + the panic silence) — only this broadcasts.
    function removeAndBroadcast(id) {
      if (!nodes[id]) return;
      remove(id);
      try { send(root.Net ? Net.buildObjectSync('remove', { id: id, scape: SCAPE, kind: 'audionode' })
        : { type: 'room-object-sync', action: 'remove', objectData: { id: id, scape: SCAPE, kind: 'audionode' } }); } catch (e) {}
    }

    function place(url, extra) {
      var me = listener(); if (!me || !me.pos) { toast('no position yet'); return null; }
      var od = clampNode(Object.assign({ url: url, position: { x: me.pos.x, y: me.pos.y - 0.4, z: me.pos.z } }, extra || {}, { by: myName() }));
      var full = Object.assign({ kind: 'audionode', scape: SCAPE }, od);
      spawn(od); broadcast(full); toast('🎵 sound placed');
      return od.id;
    }
    function placeZone(preset, radius) {
      var me = listener(); if (!me || !me.pos) { toast('no position yet'); return null; }
      var od = { kind: 'audiozone', scape: SCAPE, id: 'az-' + Math.random().toString(36).slice(2, 9),
        position: { x: me.pos.x, y: me.pos.y, z: me.pos.z }, radius: Math.max(1, Math.min(120, +radius || 8)),
        preset: PRESETS[preset] ? preset : 'hall', priority: 0, by: myName() };
      onObject({ action: 'add', objectData: od }); broadcast(od); toast('🌀 ' + od.preset + ' zone (' + od.radius + 'm)');
      return od.id;
    }

    // ── per-frame: listener pose (shared ctx AudioListener) + throttled zone test ──
    var _l = null;
    function update() {
      var ctx = AB.ctx(); if (!ctx) return;
      var me = listener(); if (!me || !me.pos) return;
      _l = ctx.listener;
      var d = me.dir || { x: 0, y: 0, z: -1 };
      if (_l.positionX) { _l.positionX.value = me.pos.x; _l.positionY.value = me.pos.y; _l.positionZ.value = me.pos.z; _l.forwardX.value = d.x; _l.forwardY.value = d.y; _l.forwardZ.value = d.z; _l.upX.value = 0; _l.upY.value = 1; _l.upZ.value = 0; }
      else if (_l.setPosition) { _l.setPosition(me.pos.x, me.pos.y, me.pos.z); _l.setOrientation(d.x, d.y, d.z, 0, 1, 0); }
      // the panner follows its sound-stone mesh — carry the stone, the sound travels with it
      for (var nid in nodes) { var nn = nodes[nid]; if (!nn.mesh) continue; var mp = nn.mesh.position;
        if (nn.pan.positionX) { nn.pan.positionX.value = mp.x; nn.pan.positionY.value = mp.y; nn.pan.positionZ.value = mp.z; } else nn.pan.setPosition(mp.x, mp.y, mp.z);
        nn.mesh.rotation.y += 0.01; }
      var now = Date.now(); if (now - lastZoneCheck < 250) return;   // zone test is throttled, not per-frame
      lastZoneCheck = now;
      var zlist = Object.keys(zones).map(function (k) { return zones[k]; });
      var z = zoneFor(zlist, me.pos);
      var name = z ? z.preset : (opts.roomPreset || 'dry');
      if ((z && z.id) !== (zoneNow && zoneNow.id) || name !== curPreset) { zoneNow = z; setPreset(name); }
    }

    // scape root acoustic (E5): apply on mount
    if (opts.roomPreset && PRESETS[opts.roomPreset]) setPreset(opts.roomPreset);

    function audioHash() {
      var nl = Object.keys(nodes).map(function (id) { var n = nodes[id]; return { id: id, url: n.o.url, pos: n.mesh ? n.mesh.position : n.o.position }; });
      var zl = Object.keys(zones).map(function (id) { return zones[id]; });
      return stateHash(nl, zl);
    }
    function groupOf(id) { return nodes[id] ? nodes[id].mesh : null; }
    function hit(raycaster) { for (var id in nodes) { if (!nodes[id].mesh) continue; var h = raycaster.intersectObject(nodes[id].mesh, true); if (h && h.length) return id; } return null; }
    return { onObject: onObject, place: place, placeZone: placeZone, update: update, remove: remove, removeAndBroadcast: removeAndBroadcast,
      list: function () { return Object.keys(nodes); }, zones: function () { return Object.keys(zones); },
      zone: function () { return curPreset; }, groupOf: groupOf, hit: hit, audioHash: audioHash,
      info: function (id) { var n = nodes[id]; return n ? { url: n.o.url, playing: !n.el.paused, t: n.el.currentTime, pos: n.mesh ? { x: n.mesh.position.x, y: n.mesh.position.y, z: n.mesh.position.z } : n.o.position } : null; } };
  }

  API.mount = mount;
  root.Audionode = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
