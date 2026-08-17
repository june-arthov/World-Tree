/* ══════════════════════════════════════════════════════════════
   field-xela.js — 🛳 THE REAL XELA, not a sphere.
   Loads the sealed DreamBall /scenes/02a467c3/scene.glb and swaps it in for
   the primitive placeholder that stands at the waypoint.

   WHY (master, 2026-07-29): "fix the Xela spacecraft because it doesn't look
   realistic". It was never a modelling or material defect — the real ship
   simply never loaded. index.html:253-268 builds a PLACEHOLDER out of
   primitives: a squashed SphereGeometry hull (R*1.4 = 140 units), a
   translucent dome, a cylinder engine and a torus halo. That is what was on
   screen. rnd/DRYDOCK-CONCEPT.md:104 records the correction and the fix for
   the Drydock lens: the real XELA is scene 02a467c3 (BLEEVR-sealed), and it
   needed GLTFLoader + the meshopt decoder. The dreamfield's own loader module
   was among the eleven lost uncommitted files, so the placed lens never got
   it. This is that module, rebuilt.

   THE ASSET (inspected, not assumed): 2,099,020 bytes, HTTP 200, glTF 2.0,
   20 meshes / 25 nodes / 20 materials. extensionsRequired =
   EXT_meshopt_compression, EXT_texture_webp, KHR_mesh_quantization,
   KHR_texture_transform — all four supported by the vendored r128
   GLTFLoader (checked in the file), and meshopt needs window.MeshoptDecoder
   wired exactly as farmforge/lib/glb.js does it. The named parts are the
   BRIDGE INTERIOR: front glass, cieling under, cenjtral disk, LARG MAIN
   SCREEN, podium, ship control ball, seats, booths display fishtanks,
   under boosters, ext body, COLLISION…

   SCALE — the page's own law, not the placeholder's. 1 field unit = 63.71 km
   (rnd/WORLDSCALE.md); field-dreams.js:25 sets MIN_APPARENT_U = 0.4, "≈25 km
   apparent — the view clamp (data stays true)", and every dreamball is drawn
   at max(trueU, 0.4). XELA obeys the same clamp.
   The first cut of this module instead fitted the ship to the PLACEHOLDER's
   footprint, and the measurement condemned it: 519 units across = 33,000 km,
   five times Earth's radius. A ship larger than the planet is precisely what
   "doesn't look realistic" means, so matching the placeholder was matching the
   bug. The GLB's native size is 52.2 m (glTF is metres), i.e. 0.00082 u true —
   invisible from anywhere — so it is drawn at the documented 0.4 u floor and
   status() states the clamp factor rather than implying true scale.

   FALLBACK: if the GLB fails, the placeholder STAYS. We never blank the sky.

   Exposes window.__fieldXela. No panel → no LAYOUT CHARTER slot.
   Node self-test: `node public/dreamfield1/field-xela.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // The BLEEVR-sealed ship stays the default. X2 minted a dreamball for the newer forge scene
  // e806cf45 ("XELA SMOOTH ✓ (float normals)"), and master called that the latest hull — but which ship
  // the field shows is a content decision, not a refactor, so nothing changes unless somebody asks.
  //
  // THE BRIDGE, made real without moving anybody's ship: ?ball=<fingerprint> reads the composition and
  // takes its `look`, so ANY minted dreamball can drive this loader. ?scene=<id> is the blunt version.
  // A look id is validated before it reaches a URL — it is interpolated into a path, and an unchecked
  // one would be a traversal.
  // X3 (rnd/XELA-ANCHOR-PLAN.md), master's ask 2026-08-17 "start xela ship in dreamfield1": the field now
  // starts from the ship's DREAMBALL (the X2 mint), not a raw scene id — exercising the dreamball→field
  // chain rather than bypassing it. The ball resolves to look e806cf45, "XELA SMOOTH ✓ (float normals)",
  // the latest hull master named. The sealed 02a467c3 is kept as the FALLBACK hull: dreamball → sealed →
  // placeholder, so the sky is never blank and the caption always says which hull is on screen.
  var DEFAULT_SCENE = '02a467c3';                 // the BLEEVR-sealed hull — now the fallback, not the default
  var SEALED_GLB = '/scenes/' + DEFAULT_SCENE + '/scene.glb';
  var DEFAULT_BALL = 'DrvQHTerhBuk5jc1K23TououFuzgkiPSvewJPguQtPXY';   // X2 mint, scene_id e806cf45, maker-verified
  var GLB = SEALED_GLB;                            // starting point; the ball repoints it before apply() runs
  var hullSource = 'sealed';                       // 'dreamball' | 'scene' | 'sealed' — what the caption reports
  function cleanId(x) { return (typeof x === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(x)) ? x : null; }
  (function () {
    try {
      var q = new URLSearchParams(location.search);
      var sc = cleanId(q.get('scene'));
      if (sc) { GLB = '/scenes/' + sc + '/scene.glb'; hullSource = 'scene'; return; }
      var ball = cleanId(q.get('ball'));
      var explicit = !!ball;
      if (!ball) ball = DEFAULT_BALL;              // no override → start from the minted XELA dreamball (X3)
      // Async: the loader below starts on the sealed default, and a ball simply repoints it before the
      // fetch resolves. If the ball is unreachable the default still loads — no empty sky.
      fetch('/api/forge/dreamball/' + ball + '/composition')
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var objs = j && j.composition && j.composition.layers && j.composition.layers.scene
            && j.composition.layers.scene.objects;
          var look = null;
          for (var i = 0; objs && i < objs.length; i++) if (objs[i] && objs[i].look) { look = cleanId(objs[i].look); break; }
          if (look) { GLB = '/scenes/' + look + '/scene.glb'; hullSource = 'dreamball';
            if (root.HUDL && root.HUDL.toast) root.HUDL.toast('🛳 hull from dreamball ' + ball.slice(0, 8) + '… → ' + look, 0x7fffd4); }
        })
        .catch(function () { /* the sealed hull is the fallback — apply() falls back to it if the ball or its GLB fails */ });
    } catch (e) { /* no URLSearchParams on an exotic browser — keep the default */ }
  })();
  var MIN_APPARENT_U = 0.4;               // field-dreams.js:25 — the view clamp every dreamball obeys
  var SEALED = 'FjuB4N…';                 // the sealed DreamBall address (DRYDOCK-CONCEPT.md)

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // Fit factor so a model of size `src` occupies `target` along its longest axis.
  function fitScale(srcMax, targetMax) {
    if (!(srcMax > 0) || !(targetMax > 0)) return 1;
    return targetMax / srcMax;
  }
  // Metres → field units, and back (1u = 63.71 km).
  var KM_PER_UNIT = 63.71;
  function unitsFromMetres(m) { return (m / 1000) / KM_PER_UNIT; }
  // How much bigger than true scale we are drawing it — the number that keeps us honest.
  function clampFactor(drawnUnits, trueMetres) {
    var t = unitsFromMetres(trueMetres);
    return t > 0 ? drawnUnits / t : 0;
  }
  // A part list is worth showing only if the load really produced named geometry.
  function namedParts(names) {
    return (names || []).map(function (n) { return String(n || '').trim(); })
      .filter(function (n) { return n && n !== 'COLLISION'; });
  }

  if (typeof window === 'undefined') {                        // ── node self-test ──
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    A(fitScale(10, 280) === 28, 'fit factor scales the longest axis to the target');
    A(fitScale(0, 280) === 1, 'a degenerate model never divides by zero');
    A(fitScale(10, 0) === 1, 'a degenerate target is ignored');
    A(Math.abs(unitsFromMetres(63710) - 1) < 1e-9, '63.71 km = exactly 1 field unit');
    A(Math.abs(unitsFromMetres(120) - 0.00188) < 1e-5, 'a 120 m ship is ~0.002 units — invisible');
    A(clampFactor(280, 120) > 1000, 'drawing it at 280 units is a >1000x view clamp — say so');
    A(clampFactor(1, 0) === 0, 'unknown true size reports 0, never a fake ratio');
    A(namedParts(['ext body', 'COLLISION', '', null, ' seats ']).join('|') === 'ext body|seats', 'named parts trim, drop blanks and the collision proxy');
    // X3 — the default dreamball id must survive cleanId (or the field silently falls back to sealed),
    // and a path-traversal must not (the id is interpolated into a scene URL).
    A(cleanId(DEFAULT_BALL) === DEFAULT_BALL, 'the minted XELA dreamball id is a valid, loadable id');
    A(cleanId('../../etc/passwd') === null, 'a traversal id is rejected before it reaches a scene path');
    A(cleanId('e806cf45') === 'e806cf45', 'a plain scene id is accepted');
    console.log(ok ? '🟢 field-xela core PASS' : '🔴 field-xela core FAIL');
    if (typeof module !== 'undefined') module.exports = { fitScale: fitScale, unitsFromMetres: unitsFromMetres, clampFactor: clampFactor, namedParts: namedParts };
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var built = false, tries = 0, T = null, ship = null, model = null;
  var placeholder = [], status = { loading: false, applied: false, error: null, parts: [], meshes: 0, trueMetres: 0, drawnUnits: 0, clamp: 0, hull: '', source: '' };

  function loadGLB(url) {
    return new Promise(function (resolve, reject) {
      if (!T.GLTFLoader) return reject(new Error('GLTFLoader missing'));
      var loader = new T.GLTFLoader();
      // meshopt is REQUIRED by this asset — without the decoder the load fails outright.
      try { if (root.MeshoptDecoder) loader.setMeshoptDecoder(root.MeshoptDecoder); } catch (e) {}
      loader.load(url, function (gltf) { resolve(gltf.scene || (gltf.scenes && gltf.scenes[0])); },
        undefined, function (err) { reject(err || new Error('GLB load failed')); });
    });
  }

  function apply(url) {
    url = url || GLB;
    status.loading = true; status.error = null;
    return loadGLB(url).then(function (obj) {
      if (!obj) throw new Error('empty scene');

      // Measure the VISIBLE hull only. Box3.setFromObject includes invisible children, and this asset
      // carries a COLLISION proxy larger than the ship — fitting to that shrinks the visible ship.
      var box = new T.Box3(), size = new T.Vector3(), ctr = new T.Vector3();
      obj.traverse(function (o) { if (o.isMesh && !/^COLLISION$/i.test(o.name || '')) box.expandByObject(o); });
      if (box.isEmpty()) box.setFromObject(obj);
      box.getSize(size); box.getCenter(ctr);
      var srcMax = Math.max(size.x, size.y, size.z);           // native metres — glTF's unit
      var k = fitScale(srcMax, MIN_APPARENT_U);

      // Re-centre on its own bounds before scaling, or the model hangs off the waypoint by whatever
      // offset the artist happened to model at.
      var holder = new T.Group();
      holder.name = 'xela-real';
      obj.position.sub(ctr);
      holder.add(obj);
      holder.scale.setScalar(k);

      var names = [];
      var meshes = 0;
      obj.traverse(function (o) {
        if (o.isMesh) {
          meshes++;
          o.frustumCulled = false;         // it is one object at a waypoint; culling it by part flickers
          if (o.material) {
            var ms = Array.isArray(o.material) ? o.material : [o.material];
            ms.forEach(function (m) { if (m && m.side !== undefined) m.side = T.FrontSide; });
          }
        }
        if (o.name) names.push(o.name);
        // The COLLISION proxy is a physics hull, not something to look at.
        if (/^COLLISION$/i.test(o.name || '')) o.visible = false;
      });

      // Swap: the real ship in, the primitives out — but KEEP the golden waypoint halo and the engine
      // light, which other modules own (window.__xelaRing) and which read as the ship's berth.
      ship.add(holder);
      placeholder.forEach(function (o) { o.visible = false; });
      model = holder;

      status.loading = false; status.applied = true;
      status.hull = url; status.source = hullSource;                // which hull, and how it was chosen
      status.meshes = meshes; status.parts = namedParts(names);
      status.trueMetres = +srcMax.toFixed(1);                   // the asset's own size, in glTF metres
      status.drawnUnits = +(srcMax * k).toFixed(4);
      status.clamp = Math.round(clampFactor(status.drawnUnits, srcMax));
      console.log('[field-xela] the REAL XELA is in — ' + meshes + ' meshes, ' + status.parts.length
        + ' named parts, fitted to the placeholder footprint (x' + k.toFixed(4) + ')');
      return { meshes: meshes, parts: status.parts.length, scale: k };
    }).catch(function (err) {
      status.loading = false; status.error = (err && err.message) || 'load failed';
      // The placeholder stays visible. A missing ship is worse than a rough one.
      console.warn('[field-xela] real ship unavailable (' + status.error + ') — keeping the placeholder');
      throw err;
    });
  }

  function restore() {                       // back to the primitives (for comparison / debugging)
    if (model) { ship.remove(model); model = null; }
    placeholder.forEach(function (o) { o.visible = true; });
    status.applied = false;
    return true;
  }

  function boot() {
    if (built) return;
    T = root.THREE;
    ship = root.__xelaShip || null;
    if (!T || !T.GLTFLoader || !ship) { if (tries++ < 240) setTimeout(boot, 250); return; }
    built = true;

    // The primitives to retire: the hull, dome and engine built in index.html. The torus halo and the
    // point light stay — the halo is the waypoint marker other modules hold as window.__xelaRing.
    ship.children.forEach(function (o) {
      if (o === root.__xelaRing || o.isLight || o.name === 'xela-real') return;
      if (o.isMesh) placeholder.push(o);
    });

    root.__fieldXela = {
      apply: apply, restore: restore,
      model: function () { return model; },
      part: function (needle) {                // reach a named part: "screen", "podium", "seats"…
        if (!model) return null;
        var n = String(needle || '').toLowerCase(), hit = null;
        model.traverse(function (o) { if (!hit && o.name && o.name.toLowerCase().indexOf(n) >= 0) hit = o; });
        return hit;
      },
      parts: function () { return status.parts.slice(); },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      caption: function () {
        if (status.error) return 'XELA: real ship unavailable (' + status.error + ') — placeholder shown';
        if (!status.applied) return 'XELA: placeholder (real ship not loaded)';
        var src = status.source === 'dreamball' ? 'via dreamball → hull ' + (status.hull.match(/scenes\/([^/]+)\//) || [])[1]
          : status.source === 'sealed' ? 'sealed hull (dreamball fallback)'
          : status.source === 'scene' ? 'scene override ' + (status.hull.match(/scenes\/([^/]+)\//) || [])[1]
          : 'hull';
        return 'XELA · ' + src + ' · ' + status.meshes + ' meshes, ' + status.parts.length
          + ' named parts · ' + status.trueMetres + ' m true, drawn at ' + status.drawnUnits
          + 'u (25 km apparent — the same view clamp every dreamball gets, ~' + status.clamp + '×)';
      }
    };

    // X3 two-stage fallback: start from the chosen hull (the dreamball's e806cf45); if that GLB fails and
    // it was NOT already the sealed hull, fall back to the proven sealed 02a467c3; only then the placeholder.
    apply(GLB).catch(function (e) {
      if (GLB !== SEALED_GLB) {
        console.warn('[field-xela] latest hull failed (' + (e && e.message) + ') — falling back to the sealed hull');
        hullSource = 'sealed'; GLB = SEALED_GLB;
        return apply(SEALED_GLB);
      }
      throw e;
    }).then(function () {
      // Wake the interior systems layer if it is present: lights mood, booster thrust, screens, eyes.
      try {
        if (root.XelaShip && root.XelaShip.mount && model) {
          root.XelaShip.mount({ root: model, THREE: T });
          console.log('[field-xela] XelaShip systems mounted on the real hull');
        }
      } catch (e) { console.warn('[field-xela] XelaShip.mount skipped:', e && e.message); }
    }).catch(function () {});
  }

  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
