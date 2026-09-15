'use strict';
/* composer.js — 🧬 STONE 3 of the Four Pillars (bible /poems/bible/, wish-1784468612313):
 * THE ONE OBJECT GRAMMAR, freed from the Forge monolith into the shared lib.
 *
 * The grammar is what the Forge already speaks (its ser()/applyAdd()/ballObjects() are the
 * reference implementation — field names FROZEN here, extensions additive):
 *
 *   forgeobj record: { id, scape, kind:'forgeobj', prim, name,
 *     media:{k:'image'|'video'|'audio'|'model'|'env'|'splat', url, name} | null,
 *     audio:{volume,loop,autoplay,spatial,refDistance,rolloff} | null, video:{...} | null,
 *     portal, keyRelic, maps:{channel:{url,video?}}, vcol:{n,c},
 *     p:[x,y,z], r:[x,y,z], s:[x,y,z],
 *     color:'#hex', rough, metal, opac, emis:'#hex', emisI, flat, wire,
 *     anim:{k:'spin'|'bob'|'pulse',s}, ix:{k:'near',fx,r}, clip:{fps,frames}, tx:{fx}, by }
 *
 *   composition (dreamball/v1): { format, name, layers:{ scene:{objects:[record…]}, world }, by }
 *
 * r128-SAFE by law: THREE is passed in, only stable APIs, color-space set via
 * colorSpace OR encoding (whichever this THREE has). No DOM assumptions in the
 * pure parts — serializeSpawn/describe are node-testable (`node composer.js`).
 *
 * Consumers: ballspawn.js delegates its builder here when Composer is loaded
 * (media/materials/maps light up in every scape); the Forge's inline builders
 * remain the r168/WebGPU reference implementation of the SAME grammar.
 */
(function (root) {

  var GRAMMAR = 'forgeobj/1';

  // ── pure: one sealed ball-object -> one wire record, anchored (node-testable) ──
  // Supersedes ballspawn.serializeSpawn: media objects now TRAVEL (they were dropped).
  function serializeSpawn(ball, scape, anchor) {
    var out = [];
    if (!ball || !ball.layers || !ball.layers.scene) return out;
    var objs = ball.layers.scene.objects || [];
    var ax = (anchor && anchor.x) || 0, az = (anchor && anchor.z) || 0;
    for (var i = 0; i < objs.length && i < 400; i++) {
      var a = objs[i]; if (!a) continue;
      if (!a.prim && !a.media && !a.keyRelic) continue;   // must be SOMETHING buildable
      var od = { id: 'db' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 5),
        scape: scape, kind: 'forgeobj',
        prim: a.prim || (a.media ? 'media' : 'relic'), name: a.name || a.prim || (a.media && a.media.name) || 'obj',
        p: [ax + (a.p ? +a.p[0] || 0 : 0), Math.max(0, (a.p ? +a.p[1] || 0 : 0.6)), az + (a.p ? +a.p[2] || 0 : 0)],
        r: a.r || null, s: a.s || null,
        color: a.color || null, rough: a.rough != null ? a.rough : null,
        metal: a.metal != null ? a.metal : null, opac: a.opac != null ? a.opac : null,
        emis: a.emis || null, emisI: a.emisI != null ? a.emisI : null,
        flat: !!a.flat, wire: !!a.wire,
        media: (a.media && a.media.url) ? { k: String(a.media.k || 'image'), url: String(a.media.url), name: String(a.media.name || 'media') } : null,
        audio: a.audio || null, video: a.video || null,
        portal: a.portal || null, keyRelic: a.keyRelic || null,
        maps: a.maps || null, vcol: a.vcol || null, by: a.by || null,
        anim: (a.anim && a.anim.k) ? { k: a.anim.k, s: +a.anim.s || 1 } : null,
        ix: (a.ix && a.ix.k) ? { k: a.ix.k, fx: a.ix.fx || 'glow', r: +a.ix.r || 3 } : null,
        clip: (a.clip && a.clip.frames && a.clip.frames.length > 1)
          ? { fps: +a.clip.fps || 10, frames: a.clip.frames.slice(0, 150).map(function (fr) {
              return [ax + fr[0], Math.max(0, fr[1]), az + fr[2]].concat(fr.length > 3 ? [fr[3]] : []); }) }
          : null,
        tx: (a.tx && a.tx.fx) ? { fx: a.tx.fx } : null };
      out.push(od);
    }
    return out;
  }

  // ── pure: a human line about a record (UI/debug/agents) ──
  function describe(od) {
    if (!od) return 'nothing';
    if (od.media) return od.media.k + ' "' + (od.media.name || od.name || '?') + '"';
    if (od.keyRelic) return 'key relic';
    return (od.prim || 'obj') + (od.name && od.name !== od.prim ? ' "' + od.name + '"' : '');
  }

  // ── color-space shim: r128 (encoding) and r152+ (colorSpace) both honored ──
  function srgb(THREE, tex) {
    try {
      if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      else if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    } catch (e) {}
    return tex;
  }

  // ── the PRIM map (the Forge's shapes, r128-stable geometry args) ──
  function buildPrim(THREE, prim) {
    function MAT() { return new THREE.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 0.6, metalness: 0.05 }); }
    switch (prim) {
      case 'sphere': return new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 18), MAT());
      case 'cylinder': return new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 24), MAT());
      case 'cone': return new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.2, 24), MAT());
      case 'plane': { var m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshStandardMaterial({ color: 0xcfcfcf, side: THREE.DoubleSide, roughness: 0.7 })); m.rotation.x = -Math.PI / 2; return m; }
      case 'torus': return new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.22, 16, 32), MAT());
      case 'light': { var l = new THREE.PointLight(0xffe9c7, 6, 25); l.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe9c7 }))); return l; }
      default: return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), MAT());
    }
  }

  function applyTransform(o, od) {
    if (od.p) o.position.set(+od.p[0] || 0, +od.p[1] || 0, +od.p[2] || 0);
    if (od.r) o.rotation.set(+od.r[0] || 0, +od.r[1] || 0, +od.r[2] || 0);
    if (od.s) o.scale.set(+od.s[0] || 1, +od.s[1] || 1, +od.s[2] || 1);
  }

  function applyMaterial(o, od) {
    if (!o.traverse) return;
    o.traverse(function (c) {
      if (!c.isMesh || !c.material) return;
      var mats = Array.isArray(c.material) ? c.material : [c.material];
      for (var i = 0; i < mats.length; i++) {
        var m = mats[i];
        if (od.color && m.color) m.color.set(od.color);
        if (od.rough != null && 'roughness' in m) m.roughness = od.rough;
        if (od.metal != null && 'metalness' in m) m.metalness = od.metal;
        if (od.opac != null) { m.opacity = od.opac; m.transparent = od.opac < 1; }
        if (od.emis && m.emissive) m.emissive.set(od.emis);
        if (od.emisI != null && 'emissiveIntensity' in m) m.emissiveIntensity = od.emisI;
        if (typeof od.flat === 'boolean' && 'flatShading' in m) { m.flatShading = od.flat; m.needsUpdate = true; }
        if (typeof od.wire === 'boolean' && 'wireframe' in m) m.wireframe = od.wire;
      }
    });
  }

  // living-layer blueprints ride userData (ballspawn's ticker animates them)
  function applyLiving(o, od) {
    o.userData.anim = (od.anim && od.anim.k) ? { k: String(od.anim.k), s: +od.anim.s || 1 } : null;
    o.userData.ix = (od.ix && od.ix.k) ? { k: String(od.ix.k), fx: String(od.ix.fx || 'glow'), r: +od.ix.r || 3 } : null;
    o.userData.clip = (od.clip && od.clip.frames && od.clip.frames.length > 1) ? { fps: +od.clip.fps || 10, frames: od.clip.frames.slice(0, 150) } : null;
    o.userData.tx = (od.tx && od.tx.fx) ? { fx: String(od.tx.fx) } : null;
    o.userData._txBaseS = o.scale.x || 1;
    o.userData.baseY = o.position.y;
  }

  // texture channels sealed in the ball -> the rebuilt object ({channel:{url}})
  var SRGB_CHANNELS = { map: 1, emissiveMap: 1 };
  function applyMaps(THREE, o, maps) {
    if (!o || !maps || !o.traverse) return;
    try {
      Object.keys(maps).forEach(function (ch) {
        var mm = maps[ch]; if (!mm || !mm.url) return;
        new THREE.TextureLoader().load(mm.url, function (tex) {
          if (SRGB_CHANNELS[ch]) srgb(THREE, tex);
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
          o.traverse(function (c) {
            if (!c.isMesh || !c.material) return;
            var mats = Array.isArray(c.material) ? c.material : [c.material];
            for (var i = 0; i < mats.length; i++) { if (ch in mats[i]) { mats[i][ch] = tex; if (ch === 'alphaMap') mats[i].transparent = true; mats[i].needsUpdate = true; } }
          });
        });
      });
    } catch (e) {}
  }

  // ── media builder: image / video / audio / model — the scapes' r128 mirror of
  // the Forge's __forgeMedia.build. Async: hands the object to onReady(o).
  // opts: { toast?, attachAudio?(o, mediaEl, settings) — scape's spatial-audio hook } ──
  function buildMedia(THREE, od, opts, onReady) {
    opts = opts || {}; var toast = opts.toast || function () {};
    var m = od.media || {}; var done = function (o) { try { onReady(o); } catch (e) {} };
    function tag(o) {
      o.userData.kind = 'media'; o.userData.mediaKind = m.k; o.userData.mediaUrl = m.url; o.userData.mediaName = m.name;
      applyTransform(o, od); applyLiving(o, od);
      if (od.audio) o.userData.audio = od.audio; if (od.video) o.userData.video = od.video;
      if (od.portal) o.userData.portal = od.portal; if (od.by) o.userData.by = od.by;
      if (od.maps) applyMaps(THREE, o, od.maps);
      done(o);
    }
    try {
      if (m.k === 'image' || m.k === 'env') {
        new THREE.TextureLoader().load(m.url, function (tex) {
          srgb(THREE, tex);
          var iw = (tex.image && tex.image.width) || 1, ih = (tex.image && tex.image.height) || 1;
          var asp = iw / ih || 1, h = 1.4, w = h * asp;
          tag(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: true })));
        }, undefined, function () { toast('✗ image failed: ' + (m.name || m.url)); });
      } else if (m.k === 'video') {
        var vid = document.createElement('video');
        vid.crossOrigin = 'anonymous'; vid.src = m.url; vid.loop = true; vid.playsInline = true; vid.muted = true;   // muted-first: autoplay law
        var vtex = srgb(THREE, new THREE.VideoTexture(vid));
        var h2 = 1.6, w2 = h2 * (16 / 9);
        var vo = new THREE.Mesh(new THREE.PlaneGeometry(w2, h2), new THREE.MeshBasicMaterial({ map: vtex, side: THREE.DoubleSide }));
        vo.userData._media = vid; vo.userData._videoTex = vtex;
        if (opts.attachAudio) { try { vid.muted = false; opts.attachAudio(vo, vid, od.audio || { volume: 1, loop: true, autoplay: true, spatial: true, refDistance: 4, rolloff: 1 }); } catch (e) { vid.muted = true; } }
        vid.play().catch(function () { vid.muted = true; vid.play().catch(function () {}); });
        tag(vo);
      } else if (m.k === 'audio') {
        var ao = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), new THREE.MeshStandardMaterial({ color: 0x3fb950, emissive: 0x1a5c2a, emissiveIntensity: 0.6 }));
        var au = document.createElement('audio');
        au.crossOrigin = 'anonymous'; au.src = m.url; au.loop = true; au.preload = 'auto';
        ao.userData._media = au;
        if (opts.attachAudio) { try { opts.attachAudio(ao, au, od.audio || { volume: 1, loop: true, autoplay: true, spatial: true, refDistance: 3, rolloff: 1 }); } catch (e) {} }
        au.play().catch(function () {});   // plays on first gesture in scapes that resume audio then
        tag(ao);
      } else if (m.k === 'model') {
        if (!THREE.GLTFLoader) {   // scape didn't load the vendor loader — stand-in, never a crash
          var st = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshStandardMaterial({ color: 0x8b6cff, wireframe: true }));
          toast('⬡ ' + (m.name || 'model') + ' — GLTFLoader not in this scape (stand-in shown)');
          tag(st); return;
        }
        var _mloader = new THREE.GLTFLoader();
        if (window.MeshoptDecoder) { try { _mloader.setMeshoptDecoder(window.MeshoptDecoder); } catch (e) {} }
        _mloader.load(m.url, function (g) {
          var o = g.scene || (g.scenes && g.scenes[0]); if (!o) { toast('✗ empty model'); return; }
          var box = new THREE.Box3().setFromObject(o), c = box.getCenter(new THREE.Vector3()); o.position.sub(c);
          if (!od.s) { var sz = box.getSize(new THREE.Vector3()); var maxd = Math.max(sz.x, sz.y, sz.z) || 1; if (maxd > 6 || maxd < 0.15) o.scale.setScalar(2 / maxd); }
          var grp = new THREE.Group(); grp.add(o); tag(grp);
        }, undefined, function () { toast('✗ model failed: ' + (m.name || m.url)); });
      } else { toast('composer: unknown media "' + m.k + '"'); }
    } catch (e) { toast('composer media error'); }
  }

  // ── the one entry: any forgeobj record -> a living Object3D, delivered async ──
  function build(THREE, od, opts, onReady) {
    if (!od) return;
    if (od.media && od.media.url && typeof document !== 'undefined') return buildMedia(THREE, od, opts, onReady);
    var o = buildPrim(THREE, od.prim);
    o.name = od.name || od.prim || 'obj'; if (od.by) o.userData.by = od.by;
    applyTransform(o, od); applyMaterial(o, od); applyLiving(o, od);
    if (od.maps) applyMaps(THREE, o, od.maps);
    try { onReady(o); } catch (e) {}
  }

  var API = { GRAMMAR: GRAMMAR, serializeSpawn: serializeSpawn, describe: describe,
    build: build, buildPrim: buildPrim, buildMedia: buildMedia,
    applyTransform: applyTransform, applyMaterial: applyMaterial, applyLiving: applyLiving, applyMaps: applyMaps };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Composer = API;

  // self-test: node composer.js
  if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var ball = { name: 't', layers: { scene: { objects: [
      { prim: 'torus', p: [1, 2, 3], color: '#ff0000', emisI: 3, flat: true },
      { media: { k: 'image', url: '/uploads/x.png', name: 'pic' }, p: [0, 1.4, 0], audio: null },
      { media: { k: 'audio', url: '/uploads/s.mp3', name: 'song' }, p: [2, 1, 2], audio: { volume: 0.5, spatial: true } },
      { name: 'ghost-no-body' },
      { prim: 'cube', maps: { map: { url: '/uploads/t.jpg' } }, by: 'mark' }
    ] } } };
    var ods = serializeSpawn(ball, 'kindness', { x: 10, y: 0, z: -5 });
    assert.strictEqual(ods.length, 4, 'media travels, bodiless dropped');
    assert.deepStrictEqual(ods[0].p, [11, 2, -2], 'anchored');
    assert.strictEqual(ods[0].flat, true, 'flat rides');
    assert.strictEqual(ods[1].media.k, 'image', 'image record intact');
    assert.strictEqual(ods[2].audio.volume, 0.5, 'audio settings ride');
    assert.strictEqual(ods[3].maps.map.url, '/uploads/t.jpg', 'maps ride');
    assert.strictEqual(ods[3].by, 'mark', 'authorship rides');
    assert.ok(ods[0].id !== ods[1].id, 'unique ids');
    assert.strictEqual(serializeSpawn(null, 's', null).length, 0, 'null safe');
    assert.strictEqual(describe(ods[1]), 'image "pic"', 'describe media');
    assert.strictEqual(describe(ods[0]), 'torus', 'describe prim');
    console.log('composer self-test: 11/11 OK — grammar ' + GRAMMAR);
  }
})(typeof window !== 'undefined' ? window : globalThis);
