/* dreamseeds.js — Dream Balls Keystone-3 client (rnd/DREAMBALLS-MASTER.md): the Dream Seed /
 * "High Potential" mechanic on our REAL contract, riding the server-authoritative transfer.
 *
 * DROP a seed -> a glowing collectible materializes in the world (room-object-sync kind:'seed' so
 * peers see it + SF3 persists it). POINT a seed to pick it up -> we ASK THE SERVER (dream-transfer
 * pickup); the server arbitrates a SINGLE owner, so exactly one player wins it (no duplication) —
 * we never optimistically remove, we wait for the 'taken' broadcast. The winner's item lands in a
 * player-owned inventory (localStorage) that persists across scapes/portals.
 *
 *   var ds = Dreamseeds.mount(THREE, { scene, scape, selfId(), name, send, pickup, toast, camera() });
 *   ds.drop(item) · ds.give() · ds.onObject(m) · ds.onTransfer(m) · ds.tapRay(rc) · ds.tapNDC(x,y,cam)
 *   ds.update() · ds.inventory() · ds.showBag() · ds.group
 *
 * Pure helpers makeItem / seedColor are node-testable: `node dreamseeds.js`.
 */
(function (root) {
  'use strict';

  var INV_KEY = 'wt_dreamseeds';
  var TYPES = ['3D_MODEL', 'TEXT_NOTE', 'MEDIA_LINK', 'AUDIO_CLIP', 'URL_BOOKMARK', 'IMAGE'];
  // DE1 (plan 40) — what a seed CARRIES: the kid-facing kinds of the dream economy. Each has a glyph,
  // a hue, and a default MP (magic power — a small honest number; scarcity comes from the transfer).
  var SEED_KINDS = {
    idea:    { g: '💡', hue: 0xfff2a0, mp: 3 },
    dream:   { g: '🌙', hue: 0xc08bff, mp: 5 },
    project: { g: '🛠', hue: 0x6fd8ff, mp: 8 },
    skill:   { g: '✦',  hue: 0x9effa0, mp: 6 },
    persona: { g: '🎭', hue: 0xff8fb0, mp: 7 },
    vehicle: { g: '🚀', hue: 0xffb36a, mp: 9 },
    item:    { g: '🎁', hue: 0xffd700, mp: 4 },
    forge:   { g: '⚒️', hue: 0xff8fb0, mp: 10 }   // Plan 22 P2 — the pinkey: a seed that plants the Dreamforge
  };
  function kindOf(k) { return SEED_KINDS[k] ? k : 'item'; }
  function kindGlyph(k) { return SEED_KINDS[kindOf(k)].g; }
  function clampMP(mp, kind) { var v = Math.round(+mp); if (!(v > 0)) v = SEED_KINDS[kindOf(kind)].mp; return Math.min(99, Math.max(1, v)); }

  function makeItem(type, name, data, seedKind, mp) {
    if (TYPES.indexOf(type) < 0) type = '3D_MODEL';
    var kind = kindOf(seedKind);
    return { itemId: '', type: type, name: (name == null ? 'a Dream Seed' : String(name)).slice(0, 60),
      data: data || {}, seedKind: kind, mp: clampMP(mp, kind), acquiredAt: '', source: '' };
  }
  function seedColor(type, seedKind) {
    if (seedKind && SEED_KINDS[seedKind]) return SEED_KINDS[seedKind].hue;   // the kind's hue wins
    switch (type) {
      case 'TEXT_NOTE': return 0x6fd8ff;
      case 'MEDIA_LINK': case 'IMAGE': return 0xc08bff;
      case 'AUDIO_CLIP': return 0xffd86a;
      default: return 0xffd700;   // 3D_MODEL / gift — golden (the Dream Ball hue)
    }
  }
  function hexCss(nColor) { var n = (nColor >>> 0) & 0xffffff; return '#' + ('000000' + n.toString(16)).slice(-6); }
  // DE4 (plan 40) — THE EASTER-EGG HUNT: every day, each scape hides a couple of eggs at spots every
  // client computes identically (deterministic from scape+day+k), so no server change is needed —
  // finding one rides the SAME authoritative transfer (one winner, no dupes; taken eggs leave SF3).
  var EGGS_PER_DAY = 2;
  function hashFrac(s) { s = String(s || ''); var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return (h % 1000) / 1000; }
  function dayKey(ts) { var d = new Date(ts || 0); var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()); }
  function eggId(scape, day, k) { return 'egg-' + scape + '-' + day + '-' + k; }
  // a spot on a ring 5..9m out — same answer on every client
  function eggSpot(scape, day, k) { var a = hashFrac(scape + day + k) * 6.283, r = 5 + hashFrac(k + day + scape + 'r') * 4;
    return [ +(Math.cos(a) * r).toFixed(2), 0.45, +(Math.sin(a) * r).toFixed(2) ]; }
  function eggKindOf(scape, day, k) { var keys = Object.keys(SEED_KINDS); return keys[Math.floor(hashFrac('kind' + scape + day + k) * keys.length) % keys.length]; }
  // pure: the k-th deposit slot on a ring around a chest centre (B4 realm chest)
  function ringPos(center, k, r) { center = center || [0, 0, 0]; var a = (k || 0) * 0.8; r = r || 0.5;
    return [ +(center[0] + Math.cos(a) * r).toFixed(2), +(center[1] + 0.4).toFixed(2), +(center[2] + Math.sin(a) * r).toFixed(2) ]; }

  function mount(THREE, opts) {
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene, scape = opts.scape || '';
    var camGet = opts.camera || function () { return null; };
    var selfId = opts.selfId || function () { return null; };
    var myName = opts.name || 'a dreamer';
    var send = opts.send || function () {};       // (action, objectData) -> room-object-sync
    var pickup = opts.pickup || function () {};    // (id) -> dream-transfer pickup (authoritative)
    var toast = opts.toast || function (m) { try { console.log('[dreamseeds]', m); } catch (e) {} };
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var byId = {}, n = 0, seed = Math.random().toString(36).slice(2, 6), _ray = new THREE.Raycaster();
    var group = new THREE.Group(); group.name = 'dreamseeds'; scene.add(group);
    function mine() { return selfId() || seed; }

    function inv() { try { return JSON.parse(localStorage.getItem(INV_KEY) || '[]') || []; } catch (e) { return []; } }
    function setInv(a) { try { localStorage.setItem(INV_KEY, JSON.stringify(a.slice(-200))); } catch (e) {} }

    function build(d) {
      if (!d || !d.id || byId[d.id]) return byId[d.id];
      var item = d.item || makeItem('3D_MODEL', 'a Dream Seed');
      var col = seedColor(item.type, item.seedKind);
      var g = new THREE.Group(); var p = d.pos || [0, 1.4, 0]; g.position.set(p[0], p[1], p[2]);
      var core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending }));
      var halo = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending }));
      g.add(core); g.add(halo);
      var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; var x = cv.getContext('2d');
      x.fillStyle = 'rgba(8,12,20,.6)'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#fff6d8'; x.font = '20px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText((item.seedKind ? kindGlyph(item.seedKind) : '🌰') + ' ' + String(item.name).slice(0, 14) + (item.mp ? ' ·' + item.mp + 'mp' : ''), 128, 32);
      var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false })); spr.scale.set(1.1, 0.28, 1); spr.position.y = 0.42;
      g.add(spr);
      g.userData = { seed: true, id: d.id, core: core, item: item };
      group.add(g); byId[d.id] = { g: g, item: item };
      // plan 30 A: if the seed carries a creation by reference (assetUrl), render its real geometry.
      // Never inlined — just a URL; loads client-side. Degrades to the golden placeholder if GLB/loader absent.
      if (item.data && item.data.assetUrl && root.GLB && root.GLB.loadURL) {
        root.GLB.loadURL(THREE, item.data.assetUrl, function (obj) {
          if (!obj || !byId[d.id]) return;                 // seed removed before the load finished
          try {
            var box = new THREE.Box3().setFromObject(obj), sz = box.getSize(new THREE.Vector3());
            var mx = Math.max(sz.x, sz.y, sz.z) || 1, s = 0.5 / mx; obj.scale.setScalar(s);
            var ctr = box.getCenter(new THREE.Vector3()); obj.position.sub(ctr.multiplyScalar(s));
            g.add(obj); core.material.opacity = 0.22;       // dim the placeholder behind the real model
          } catch (e) {}
        }, function () { /* load failed -> keep the golden placeholder */ });
      }
      return byId[d.id];
    }
    function remove(id) { var e = byId[id]; if (!e) return; group.remove(e.g); delete byId[id]; }

    function frontPos() { var c = camGet(); if (!c) return [0, 1.4, -1.4]; var p = c.getWorldPosition(new THREE.Vector3()), dr = c.getWorldDirection(new THREE.Vector3()); p.add(dr.multiplyScalar(1.4)); return [+p.x.toFixed(2), +Math.max(0.6, p.y).toFixed(2), +p.z.toFixed(2)]; }

    // ── B4 (plan 30): a per-scape shared Dream Chest — deposit gifts into it, others take them ──
    var chest = null, chestLbl = null, chestTex = null;
    function chestCount() { if (!chest) return 0; var c = 0, cp = chest.position; for (var id in byId) { var p = byId[id].g.position, dx = p.x - cp.x, dy = p.y - cp.y, dz = p.z - cp.z; if (dx * dx + dy * dy + dz * dz < 2.25) c++; } return c; }
    function chestLabelDraw() { if (!chestTex) return; var x = chestTex.image.getContext('2d'); x.clearRect(0, 0, 256, 64); x.fillStyle = 'rgba(8,12,20,.6)'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#ffd700'; x.font = '20px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🎁 Dream Chest · ' + chestCount(), 128, 32); chestTex.needsUpdate = true; }
    function makeChest(pos) {
      if (chest) return chest; pos = pos || [0, 0.4, 0];
      var g = new THREE.Group(); g.position.set(pos[0], pos[1], pos[2]);
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.5), new THREE.MeshStandardMaterial({ color: 0x6a4a20, metalness: 0.5, roughness: 0.5, emissive: 0x2a1a06, emissiveIntensity: 0.5 })));
      var lid = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.54), new THREE.MeshStandardMaterial({ color: 0x8a6a30, metalness: 0.6, roughness: 0.4 })); lid.position.y = 0.28; g.add(lid);
      var glow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending })); glow.position.y = 0.1; g.add(glow);
      var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; chestTex = new THREE.CanvasTexture(cv);
      chestLbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: chestTex, transparent: true, depthTest: false })); chestLbl.scale.set(1.3, 0.32, 1); chestLbl.position.y = 0.7; g.add(chestLbl);
      g.userData = { chest: true };
      chest = g; group.add(g); chestLabelDraw(); return g;
    }
    function depositNewest() {
      if (!chest) { toast('no Dream Chest here'); return; }
      var a = inv(); if (!a.length) { toast('🎒 bag empty — nothing to deposit'); return; }
      var it = a.splice(a.length - 1, 1)[0]; setInv(a);
      var cp = chest.position;
      drop(it, ringPos([cp.x, cp.y, cp.z], chestCount(), 0.5));   // materialise it at the chest for anyone to take
      if (root.Chime) root.Chime.ping();
      toast('🎁 deposited ' + it.name + ' into the Dream Chest');
      if (bagEl && bagEl.classList.contains('show')) bagRender(); chestLabelDraw();
    }

    // materialise an item from your inventory (or a fresh gift) into the shared world as a seed
    function drop(item, pos) {
      item = item || makeItem('3D_MODEL', 'a Dream Seed');
      var d = { id: 'ds-' + mine() + '-' + (++n), kind: 'seed', scape: scape, pos: pos || frontPos(), item: item, by: myName };
      build(d); try { send('add', d); } catch (e) {}
      if (root.Chime) root.Chime.ping();
      toast('🌰 seed dropped — a High Potential for any dreamer to take');
      try { if (root.Loomfeed) root.Loomfeed.note('🌰', myName + ' dropped a Dream Seed — "' + String((item && item.name) || 'a gift').slice(0, 30) + '"'); } catch (e) {}
    }
    // DE1 — the kid-simple seed picker: big glyphs, tap what your seed carries, name it, done.
    var pickEl = null;
    function pickBuild() {
      if (pickEl) return pickEl;
      var css = document.createElement('style');
      css.textContent = '#wt-seedpick{position:fixed;left:50%;bottom:100px;transform:translateX(-50%);z-index:2147483641;display:none;background:rgba(12,10,4,.97);border:2px solid #ffd700;border-radius:18px;padding:13px;box-shadow:0 16px 50px rgba(0,0,0,.7),0 0 24px rgba(255,215,0,.15) inset;font-family:system-ui,sans-serif;}#wt-seedpick.show{display:block;}#wt-seedpick h5{margin:0 0 9px;font-size:12px;letter-spacing:1.5px;color:#ffd700;text-align:center;}#wt-seedpick .grid{display:grid;grid-template-columns:repeat(4,64px);gap:8px;}#wt-seedpick .k{cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 2px;border-radius:13px;border:1px solid #3a3020;background:#171204;color:#ffedc2;font-size:10.5px;transition:.1s;}#wt-seedpick .k:hover{border-color:#ffd700;transform:translateY(-2px);}#wt-seedpick .k .g{font-size:24px;}#wt-seedpick .k .mp{font-size:9px;color:#a8853f;}';
      document.head.appendChild(css);
      pickEl = document.createElement('div'); pickEl.id = 'wt-seedpick';
      var h = '<h5>🌰 WHAT DOES YOUR SEED CARRY?</h5><div class="grid">';
      for (var k in SEED_KINDS) { var K = SEED_KINDS[k]; h += '<div class="k" data-k="' + k + '"><span class="g">' + K.g + '</span>' + k + '<span class="mp">' + K.mp + ' mp</span></div>'; }
      h += '<div class="k" data-k=""><span class="g">✕</span>never mind<span class="mp">&nbsp;</span></div></div>';
      pickEl.innerHTML = h; document.body.appendChild(pickEl);
      pickEl.addEventListener('click', function (e) {
        var b = e.target.closest('[data-k]'); if (!b) return;
        pickEl.classList.remove('show');
        var kind = b.dataset.k; if (!kind) return;
        var nm = prompt(kindGlyph(kind) + ' name your ' + kind + ':', 'Gift of ' + myName); if (nm == null) return;
        drop(makeItem('3D_MODEL', (nm.trim() || ('Gift of ' + myName)), { note: 'a shared ' + kind }, kind));
      });
      return pickEl;
    }
    function give() { var el = pickBuild(); el.classList.toggle('show'); }

    function pick(raycaster) { var cores = []; for (var k in byId) cores.push(byId[k].g.userData.core);
      var hit = raycaster.intersectObjects(cores, false);
      for (var i = 0; i < hit.length; i++) { var o = hit[i].object; while (o) { if (o.userData && o.userData.seed) return o.userData.id; o = o.parent; } } return null; }
    // ask the SERVER for it (authoritative) — do NOT remove locally; wait for 'taken'
    function tapRay(raycaster) {
      if (chest) { var ch = raycaster.intersectObject(chest, true); if (ch && ch.length) { depositNewest(); return true; } }   // tap chest = deposit your newest
      var id = pick(raycaster); if (id) { try { pickup(id); } catch (e) {} toast('🤲 reaching for the seed…'); return true; } return false; }
    function tapNDC(xv, yv, cam) { cam = cam || camGet(); if (!cam) return false; _ray.setFromCamera({ x: xv, y: yv }, cam); return tapRay(_ray); }

    function onObject(m) {
      if (!m || !m.objectData) return false;
      var od = m.objectData;
      if (od.kind === 'eggdone') {   // DE4 tombstone: this egg was found — never re-hide it, drop any ghost
        if (od.scape && od.scape !== scape) return true;
        _tomb[od.id] = 1; var eid = String(od.id).replace(/^eggdone-/, ''); if (byId[eid]) remove(eid);
        return true;
      }
      if (od.kind !== 'seed') return false;
      if (od.scape && od.scape !== scape) return true;
      if (m.action === 'add') build(od);
      else if (m.action === 'remove' || m.action === 'delete') remove(od.id);
      return true;   // consumed (it's a seed) so it won't fall through to other object handlers
    }

    // DE4 — hide today's eggs (idempotent: deterministic ids; skip built/found; clean yesterday's)
    var _tomb = {};
    function hideEggs() {
      if (!scape) return;
      var day = dayKey(Date.now()), yday = dayKey(Date.now() - 864e5), k;
      for (k = 0; k < EGGS_PER_DAY; k++) {   // yesterday's leftovers + tombstones leave the store
        try { send('remove', { kind: 'seed', id: eggId(scape, yday, k), scape: scape }); } catch (e) {}
        try { send('remove', { kind: 'eggdone', id: 'eggdone-' + eggId(scape, yday, k), scape: scape }); } catch (e) {}
      }
      for (k = 0; k < EGGS_PER_DAY; k++) {
        var id = eggId(scape, day, k);
        if (byId[id] || _tomb['eggdone-' + id]) continue;             // already hidden, or already found
        var kind = eggKindOf(scape, day, k);
        var item = makeItem('3D_MODEL', 'a hidden egg', { note: 'found wandering the ' + scape }, kind);
        var d = { id: id, kind: 'seed', scape: scape, pos: eggSpot(scape, day, k), item: item, by: 'the World-Tree' };
        build(d); try { send('add', d); } catch (e) {}
      }
    }
    if (opts.eggs !== false && scape) { try { setTimeout(hideEggs, 8000); } catch (e) {} }   // after SF3 replay settles

    // the server's authoritative verdict
    function onTransfer(m) {
      if (!m || !m.id) return;
      if (m.action === 'taken') {
        var e = byId[m.id], item = e && e.item;
        remove(m.id);
        if (m.owner && m.owner === selfId()) {                 // I won it
          if (item) { item = JSON.parse(JSON.stringify(item)); item.itemId = m.id; item.acquiredAt = new Date().toISOString(); item.source = 'high_potential'; var a = inv(); a.push(item); setInv(a); }
          if (root.Chime) root.Chime.summon();
          if (bagEl && bagEl.classList.contains('show')) bagRender();
          toast('🤝 High Potential — you received ' + ((item && item.name) || 'a Dream Seed') + ' (🎒 ' + inv().length + ')');
          if (m.id.indexOf('egg-') === 0) {   // DE4: I found a hidden egg — tombstone it + tell the Thread
            try { send('add', { kind: 'eggdone', id: 'eggdone-' + m.id, scape: scape }); } catch (e) {}
            try { if (root.Loomfeed) root.Loomfeed.note('🥚', myName + ' found a hidden egg in the ' + scape + '!'); } catch (e) {}
          }
          try { if (root.Loomfeed) root.Loomfeed.note('🤝', myName + ' received "' + String((item && item.name) || 'a Dream Seed').slice(0, 30) + '"'); } catch (e) {}
        }
      } else if (m.action === 'denied') {
        toast('✋ another dreamer took it first');
      }
    }

    // ── the dream-bag: a real player-owned inventory panel you can re-drop FROM (cross-world carry) ──
    var bagEl = null;
    function bagBuild() {
      if (bagEl) return bagEl;
      var css = document.createElement('style');
      css.textContent = '#wt-bag{position:fixed;right:14px;top:64px;z-index:2147483640;display:none;width:min(92vw,300px);max-height:70vh;overflow:auto;background:rgba(10,14,22,.97);border:1px solid rgba(255,215,0,.4);border-radius:12px;padding:12px;color:#eaf3ff;font:13px ui-monospace,monospace;box-shadow:0 14px 44px rgba(0,0,0,.6);}#wt-bag.show{display:block;}#wt-bag h4{margin:0 0 8px;font-size:13px;color:#ffd700;display:flex;justify-content:space-between;}#wt-bag .x{cursor:pointer;color:#9fb0c8;}#wt-bag .row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 4px;border-top:1px solid #1d2740;}#wt-bag .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}#wt-bag .ty{color:#6a8299;font-size:10px;}#wt-bag button.dr{cursor:pointer;border:1px solid #3a3d2a;border-radius:7px;background:linear-gradient(#ffd700,#caa000);color:#241a00;font-weight:800;padding:5px 9px;}#wt-bag .empty{color:#6a8299;padding:8px 2px;}';
      document.head.appendChild(css);
      bagEl = document.createElement('div'); bagEl.id = 'wt-bag'; document.body.appendChild(bagEl);
      bagEl.addEventListener('click', function (e) {
        var b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'close') { bagEl.classList.remove('show'); return; }
        if (b.dataset.act === 'drop') { dropFromBag(parseInt(b.dataset.i, 10)); }
      });
      return bagEl;
    }
    function bagRender() {
      var el = bagBuild(), a = inv();
      var rows = a.length ? a.map(function (it, i) {
        var dot = '<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + hexCss(seedColor(it.type, it.seedKind)) + ';margin-right:5px;vertical-align:middle"></span>';
        var tag = it.seedKind ? (kindGlyph(it.seedKind) + ' ' + esc(it.seedKind) + (it.mp ? ' · ' + it.mp + 'mp' : '')) : esc(it.type);
        return '<div class="row"><span class="nm">' + dot + esc(it.name) + ' <span class="ty">' + tag + '</span></span><button class="dr" data-act="drop" data-i="' + i + '">🌱 drop here</button></div>';
      }).join('') : '<div class="empty">empty — point a 🌰 seed to take one</div>';
      el.innerHTML = '<h4>🎒 Dream-Bag (' + a.length + ') <span class="x" data-act="close">✕</span></h4>' + rows;
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]; }); }
    function dropFromBag(i) {
      var a = inv(); if (i < 0 || i >= a.length) return;
      var it = a.splice(i, 1)[0]; setInv(a);          // take it out of the bag…
      drop(it);                                         // …and re-materialise it in THIS world (carry across portals)
      bagRender();
    }
    function showBag() { bagRender(); var el = bagBuild(); el.classList.toggle('show'); }

    var t = 0, _clbl = 0;
    function update() { t += 0.03; for (var id in byId) { var u = byId[id].g.userData; if (u.core) { u.core.rotation.y += 0.03; u.core.scale.setScalar(1 + 0.12 * Math.sin(t * 2)); } byId[id].g.position.y += Math.sin(t * 1.5 + id.length) * 0.0008; }
      if (chest) { chest.rotation.y += 0.004; _clbl++; if (_clbl >= 20) { _clbl = 0; chestLabelDraw(); } } }

    // B2 (plan 30) — gift-on-arrival: one tap re-drops your NEWEST carried seed into this world
    function giftNewest() { var a = inv(); if (!a.length) { toast('🎒 your dream-bag is empty'); return; } dropFromBag(a.length - 1); }
    var giftBtn = null;
    function giftBuild() {
      if (giftBtn) return giftBtn;
      var css = document.createElement('style');
      css.textContent = '#wt-gift{position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:2147483639;display:none;cursor:pointer;border:2px solid #ffd700;border-radius:14px;background:linear-gradient(#ffd700,#caa000);color:#241a00;font:800 14px system-ui;padding:10px 16px;box-shadow:0 8px 28px rgba(0,0,0,.5);}#wt-gift.show{display:block;}#wt-gift .c{margin-left:9px;opacity:.55;}';
      document.head.appendChild(css);
      giftBtn = document.createElement('div'); giftBtn.id = 'wt-gift'; document.body.appendChild(giftBtn);
      giftBtn.addEventListener('click', function (e) { if (e.target && e.target.classList.contains('c')) { giftHide(); return; } giftNewest(); giftHide(); });
      return giftBtn;
    }
    function giftShow() { var el = giftBuild(); el.innerHTML = '🎁 gift a Dream Seed here <span class="c">✕</span>'; el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(giftHide, 12000); }
    function giftHide() { if (giftBtn) giftBtn.classList.remove('show'); }

    // B1 — cross-realm handoff: greet the carry so re-dropping a gift here is discoverable
    var _greeted = false;
    function greet() { if (_greeted) return; _greeted = true; var a = inv(); if (a.length) { toast('🎒 you carry ' + a.length + ' Dream Seed' + (a.length > 1 ? 's' : '') + ' — gift one here'); giftShow(); } }
    try { setTimeout(greet, 3500); } catch (e) {}

    return { drop: drop, give: give, giftNewest: giftNewest, chest: makeChest, depositNewest: depositNewest, onObject: onObject, onTransfer: onTransfer, tapRay: tapRay, tapNDC: tapNDC,
      update: update, inventory: inv, setInventory: setInv, showBag: showBag, greet: greet, count: function () { var c = 0; for (var i in byId) c++; return c; }, group: group };
  }

  var API = { mount: mount, makeItem: makeItem, seedColor: seedColor, SEED_KINDS: SEED_KINDS, kindGlyph: kindGlyph, clampMP: clampMP, dayKey: dayKey, eggId: eggId, eggSpot: eggSpot, eggKindOf: eggKindOf, hexCss: hexCss, ringPos: ringPos, TYPES: TYPES };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Dreamseeds = API;

  // ── self-test (node): `node dreamseeds.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var it = makeItem('TEXT_NOTE', 'Ancient Scroll', { text: 'hi' });
    assert.strictEqual(it.type, 'TEXT_NOTE'); assert.strictEqual(it.name, 'Ancient Scroll');
    assert.strictEqual(makeItem('BOGUS', 'x').type, '3D_MODEL');     // unknown -> default
    assert.strictEqual(makeItem(null, null).name, 'a Dream Seed');
    assert.strictEqual(makeItem('x', 'y'.repeat(200)).name.length, 60);
    assert.strictEqual(seedColor('3D_MODEL'), 0xffd700);
    assert.strictEqual(seedColor('TEXT_NOTE'), 0x6fd8ff);
    assert.strictEqual(seedColor('MEDIA_LINK'), 0xc08bff);
    // DE1 — typed seeds + MP (the dream economy's kid-facing kinds)
    var sk = makeItem('3D_MODEL', 'Rocket to the Moon', {}, 'vehicle');
    assert.strictEqual(sk.seedKind, 'vehicle'); assert.strictEqual(sk.mp, 9);           // kind default MP
    assert.strictEqual(makeItem('3D_MODEL', 'x', {}, 'bogus').seedKind, 'item');        // unknown kind -> item
    assert.strictEqual(makeItem('3D_MODEL', 'x', {}, 'idea', 250).mp, 99);              // MP clamped 1..99
    assert.strictEqual(makeItem('3D_MODEL', 'x', {}, 'idea', -3).mp, 3);                // bad MP -> kind default
    assert.strictEqual(seedColor('3D_MODEL', 'dream'), 0xc08bff);                       // kind hue wins
    assert.strictEqual(kindGlyph('skill'), '✦'); assert.strictEqual(kindGlyph('nope'), '🎁');
    // Plan 22 P2 — the pinkey: a forge seed carries the Dreamforge
    assert.strictEqual(kindGlyph('forge'), '⚒️');
    assert.strictEqual(SEED_KINDS.forge.hue, 0xff8fb0, 'the pinkey is pink');
    assert.strictEqual(makeItem('3D_MODEL', 'x', {}, 'forge').seedKind, 'forge');
    // DE4 — the easter-egg hunt (deterministic: every client computes the same hunt)
    assert.strictEqual(dayKey(0), '1970-01-01');
    assert.strictEqual(eggId('ballroom', '2026-07-02', 1), 'egg-ballroom-2026-07-02-1');
    assert.deepStrictEqual(eggSpot('ballroom', '2026-07-02', 0), eggSpot('ballroom', '2026-07-02', 0));  // stable
    var sp = eggSpot('dojo', '2026-07-02', 1), rr = Math.hypot(sp[0], sp[2]);
    assert.ok(rr >= 5 && rr <= 9 && sp[1] === 0.45);                                     // on the 5..9m ring
    assert.notDeepStrictEqual(eggSpot('a', 'd', 0), eggSpot('b', 'd', 0));               // scapes differ
    assert.ok(SEED_KINDS[eggKindOf('ballroom', '2026-07-02', 0)]);                       // a real kind, stable
    assert.strictEqual(hexCss(0xffd700), '#ffd700');
    assert.strictEqual(hexCss(0x6fd8ff), '#6fd8ff');
    assert.strictEqual(hexCss(0x000000), '#000000');
    assert.deepStrictEqual(ringPos([0, 0, 0], 0, 0.5), [0.5, 0.4, 0]);   // k=0 -> +x at r
    assert.deepStrictEqual(ringPos([2, 0, 0], 0, 1), [3, 0.4, 0]);       // centre offset + r on +x
    assert.strictEqual(ringPos([0, 0, 0], 5, 0.5).length, 3);            // any k -> a 3-vector
    assert.strictEqual(typeof mount({}), 'object');                  // headless -> null
    console.log("dreamseeds self-test: 32/32 OK");
  }
})(typeof window !== 'undefined' ? window : globalThis);
