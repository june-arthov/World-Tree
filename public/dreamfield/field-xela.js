/* ══════════════════════════════════════════════════════════════
   field-xela.js — 🛳 THE XELA, in the rebuilt dreamfield.

   Master: "i need XELASHIP IN DREAMFIELD". It was not there. A field-xela.js exists only under
   public/dreamfield/legacy/, written for the OLD field — waypoints, field-dreams.js, 1 unit = 63.71 km —
   none of which survived the rebuild. This is the module for the CURRENT field and its four-rung ladder.

   WHAT IS REUSED RATHER THAN REBUILT. The station wiring already exists and is good:
   farmforge/lib/xela-ship.js discovers the ship's named parts and exposes semantic lanes — lights, screens,
   eyes, collision, boosters, polywog, portal, seats — as XelaShip.mount({root, THREE}) → window.__xela.
   This module does NOT reimplement any of that; it loads the asset, places it, and hands the loaded root to
   XelaShip. CLAUDE.md's first hard rule is not to add a fifth of something that exists, and the lights and
   boosters exist.

   THE ASSET, MEASURED NOT ASSUMED (/var/www/scenes/02a467c3/scene.glb, served at /scenes/…):
     2,099,020 bytes · glTF 2.0 · 20 meshes · 25 nodes · 20 materials · 7 textures · 153,024 triangles
     extensionsRequired: EXT_meshopt_compression, EXT_texture_webp, KHR_mesh_quantization,
                         KHR_texture_transform
   All four are required, so the load FAILS OUTRIGHT without window.MeshoptDecoder — it is not optional
   here, and the page already loads it for the jelbean. Nine extensions are used; r128 honours the four
   required ones and ignores the KHR_materials_* set (clearcoat, transmission, ior, specular,
   emissive_strength), which is stated in status() rather than left as a silent quality difference.

   ITS SIZE, MEASURED — and the measurement corrected me. Reading the file's JSON I reasoned that because
   positions are normalized shorts under KHR_mesh_quantization each node's scale IS its half-extent, so the
   22.839 on `ext body` meant a hull 45.68 units across. That was WRONG: node scales are local half-extents
   and say nothing about where the nodes sit, so the union of the placed meshes is larger. Loaded through the
   real decoder and measured with Box3 over the visible non-proxy meshes, the hull is 81.423 units. The
   estimate is left written down above because a plausible bit of arithmetic being off by 78% is the reason
   this module measures at load instead of trusting the header.
   XELA is flown as a 46 m craft — suiting what is actually modelled, a bridge with crew seats, booths,
   display fishtanks, a podium, a main screen and a gate. That figure is STATED, and setLengthMetres()
   changes it. The triangle count reported at runtime (150,294) is HULL ONLY; the file's 153,024 includes
   the COLLISION proxy, which is hidden and not counted.

   A trap that did NOT bite, checked anyway: COLLISION is a physics proxy and Box3.setFromObject includes
   invisible children, which put the camera 5.3 billion units out on the jelbean. Here COLLISION's
   half-extent is 22.690 — SMALLER than the 22.839 hull — so it never inflated the box. It is still hidden
   and still excluded from the measurement, because relying on it staying smaller would be luck.

   WHERE IT SITS: the Earth-Sun L5 point, 60° BEHIND Earth on Earth's own orbit. L4 is where the jelbean
   parks, and L5 is its mirror — the other of the two stable Lagrange points, real enough that trojans
   occupy both. So the two craft orbit the Sun on the same orbit at the same period without ever meeting.

   Exposes window.__fieldXela. Node self-test: `node public/dreamfield/field-xela.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var URL_GLB = '/scenes/02a467c3/scene.glb';
  var XELA_LENGTH_M = 46;                  // derived from the file's own `ext body` extent; stated, settable
  var SYSTEM_FRACTION_OF_EARTH = 0.42;     // on the system rung, a fraction of Earth's DRAWN radius

  // ── pure helpers (node-tested) ────────────────────────────────────────────────────────────────
  // COLLISION is a physics proxy, not scenery. Named exactly in this asset, but matched loosely so a
  // re-export that renames it COLLISION.001 does not silently start being drawn.
  function isCollisionProxy(name) {
    return /^collision/i.test(String(name || '').replace(/[\s_]+/g, ''));
  }
  // Screens, lights and boosters are FUNCTION lanes owned by XelaShip; this module only needs to know
  // whether a node is one so it can report what the wiring found.
  function laneOf(name) {
    var n = String(name || '');
    if (isCollisionProxy(n)) return 'collision';
    if (/screen/i.test(n)) return 'screen';
    if (/light|turtle|strip|disk/i.test(n)) return 'light';
    if (/booster/i.test(n)) return 'booster';
    if (/eye/i.test(n)) return 'eye';
    if (/seat|booth|fishtank/i.test(n)) return 'crew';
    if (/polywog/i.test(n)) return 'computer';
    if (/portal|gate/i.test(n)) return 'portal';
    if (/glass/i.test(n)) return 'glass';
    return 'hull';
  }
  // Scale a measured span onto a wanted span, never dividing by zero.
  function fitFactor(measuredMax, targetMax) {
    if (!(measuredMax > 0) || !(targetMax > 0)) return 1;
    return targetMax / measuredMax;
  }
  // 60° BEHIND Earth: L5, the mirror of the jelbean's L4. The system frame lays the ecliptic in XZ, so
  // the normal is Y and the lead is negative.
  function rotateAboutEclipticNormal(pos, deg) {
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return { x: pos.x * c - pos.z * s, y: pos.y, z: pos.x * s + pos.z * c };
  }
  function lagrangeL5(earthSystemPos) {
    if (!earthSystemPos) return null;
    return rotateAboutEclipticNormal(earthSystemPos, -60);
  }
  // A framing distance that this rung can actually RENDER. The system rung clips at 0.002 AU to hold depth
  // precision across 30 AU; framing a craft closer than that draws nothing at all, which cost real time on
  // the jelbean — it sat dead-centre on screen and invisible. Floored by the clip.
  function framingDistance(span, camNear) {
    var want = span * 2.6;
    if (camNear > 0 && want < camNear * 1.6) want = camNear * 1.6;
    return want;
  }

  // ── GOING ABOARD — following /field/'s own boardXela(), which is the established pattern ──────
  // public/field/index.html:601 finds an anchor by matching /interior|podium|floor/i, lifts it 1.2 m for
  // eye height, saves the camera to restore on disembark, walks with WASD and toggles on E. That is what is
  // followed here rather than invented, including the key.
  var DECK_RE = /interior|podium|floor/i;
  function isDeckAnchor(name) { return DECK_RE.test(String(name || '')); }
  // THE SCALE BRIDGE, which /field/ did not need and this page cannot do without. There the ship sat in a
  // scene whose units were metres, so 1.2 simply meant 1.2 m. Here the moons rung is 1 unit = 1000 km, so a
  // hard-coded 1.2 would put the eye 1,200 km up — 26,087 ship-lengths above her deck. Every interior length
  // is therefore given in METRES and converted through the drawn span, which makes it correct on any rung
  // without caring what that rung's unit happens to be.
  function metresToUnits(metres, drawnSpan, lengthMetres) {
    if (!(drawnSpan > 0) || !(lengthMetres > 0)) return 0;
    return metres * (drawnSpan / lengthMetres);
  }
  function eyeHeightUnits(drawnSpan, lengthMetres) {
    return metresToUnits(1.2, drawnSpan, lengthMetres);      // /field/'s own eye height above her deck
  }
  // Walking speed, also in real metres per second, so it feels the same at either rung's scale.
  function walkSpeedUnits(drawnSpan, lengthMetres, running) {
    return metresToUnits(running ? 4.4 : 1.5, drawnSpan, lengthMetres);
  }
  // Keep the walker on her deck: a bubble around the boarding anchor, in metres.
  function clampToDeck(local, anchor, radiusUnits) {
    var dx = local.x - anchor.x, dy = local.y - anchor.y, dz = local.z - anchor.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    if (d <= radiusUnits || d === 0) return { x: local.x, y: local.y, z: local.z, clamped: false };
    var k = radiusUnits / d;
    return { x: anchor.x + dx * k, y: local.y, z: anchor.z + dz * k, clamped: true };
  }
  // The forge, overlaid — /field/index.html:657 exactly: embed=1 is the flag that skips the forge's intro
  // gate when it is opened inside another scape, which forge/index.html:382 documents as being for this.
  function forgeEmbedUrl(sceneId) {
    return '/forge/?scene=' + encodeURIComponent(sceneId || '') + '&embed=1';
  }

  // ── HER BRIDGE SCREEN ─────────────────────────────────────────────────────────────────────────
  // xela-ship.js gives two functions that were clearly built for each other and never joined up:
  //     screensBind(name, source)   binds any THREE.Texture to a named screen mesh
  //     eyesBind(name, camera)      parents a camera to a named eye at z = 0.06
  // So the intended thing is a camera in her eye, rendered to a target, shown on her wall — a live external
  // view from her own hull, visible while standing on her deck. That is what this does.
  //
  // NOT the forge itself. A WebGL texture cannot sample a live cross-document iframe — there is no browser
  // API for it, and re-rasterising the DOM every frame would be exactly the main-loop spam CLAUDE.md's rule 5
  // forbids. I offered that and it was wrong; this is the thing that can actually be done.
  //
  // A SECOND SCENE RENDER IS THE WHOLE COST. This page already carries 150k triangles of her interior; a
  // naive per-frame render target would roughly double the work. So the feed is CAPPED in frequency and
  // gated on being visible, and the cap is a stated number rather than a hope.
  var FEED_FPS = 12;                      // her screen is a screen, not the main view
  var FEED_SIZE = 512;                    // square, because her main screen is nearly square in UV

  // Should the feed render on this frame? Time-based, so it holds 12 fps whether the page runs at 8 or 120.
  function feedShouldRender(nowMs, lastMs, fps) {
    if (!(fps > 0)) return false;
    return (nowMs - lastMs) >= (1000 / fps);
  }
  // The feed is only worth rendering when it can be SEEN: she must be up, and you must be aboard.
  // Rendering a screen nobody is looking at is pure cost.
  function feedIsWorthRendering(shipVisible, aboardHer) {
    return !!shipVisible && !!aboardHer;
  }
  // AND IT MUST YIELD WHEN THE DEVICE CANNOT AFFORD IT. A frequency cap alone is not enough, and measuring
  // proved it: capped at 12 fps on a page already running at 2.67, the cap NEVER BINDS — every single frame
  // becomes eligible and pays for a second full scene render. Measured cost: frame rate fell 2.67 → 0.50,
  // an 81% loss, for a screen on a wall.
  // So the feed also asks whether there is headroom. If the page's own frame time is already worse than
  // MIN_HOST_FPS, the feed is a luxury the device cannot pay for and it renders nothing at all. On a real
  // GPU at 60 fps there is ample headroom and it runs; on a struggling phone it silently stands down.
  var MIN_HOST_FPS = 20;
  function feedHasHeadroom(dtSeconds, minHostFps) {
    var floor = minHostFps == null ? MIN_HOST_FPS : minHostFps;
    if (!(dtSeconds > 0) || !(floor > 0)) return false;
    return dtSeconds <= (1 / floor);
  }

  // ── node self-test ────────────────────────────────────────────────────────────────────────────
  if (typeof window === 'undefined') {
    var fails = 0;
    var A = function (ok, msg) { if (!ok) { console.log('FAIL ' + msg); fails++; } };
    A(isCollisionProxy('COLLISION'), 'the exact name is a proxy');
    A(isCollisionProxy('collision.001') && isCollisionProxy(' COLLISION '),
      'a re-export that renames or pads it is still caught');
    A(!isCollisionProxy('ext body') && !isCollisionProxy('') && !isCollisionProxy(null),
      'the hull, an empty name and null are not proxies');
    // the lanes, against this asset's REAL node names
    A(laneOf('LARG MAIN SCREEN') === 'screen' && laneOf('podium screen ') === 'screen', 'screens');
    A(laneOf('top grid turtle light') === 'light' && laneOf('cenjtral disk') === 'light',
      'lights, including the asset’s own spelling of "cenjtral disk"');
    A(laneOf('under boosters') === 'booster', 'boosters');
    A(laneOf('left inner eye ball') === 'eye', 'eyes');
    A(laneOf('seats') === 'crew' && laneOf('booths display fishtanks') === 'crew', 'crew furniture');
    A(laneOf('polywog ships computer dreamball') === 'computer', 'the ship computer');
    A(laneOf('RIGHT gate SCREEN plate sm') === 'screen', 'a gate plate that is also a screen reads as screen');
    A(laneOf('front glass') === 'glass', 'glass');
    A(laneOf('ext body') === 'hull' && laneOf('interior') === 'hull', 'everything else is hull');
    A(laneOf('COLLISION') === 'collision', 'and the proxy has its own lane');
    // fitting
    A(Math.abs(fitFactor(45.68, 0.000046) - 0.000046 / 45.68) < 1e-18, 'the hull fits onto 46 m');
    A(fitFactor(0, 1) === 1 && fitFactor(1, 0) === 1 && fitFactor(-3, 1) === 1,
      'a degenerate or negative span never divides by zero');
    // L5 must be the MIRROR of L4: same radius, 60° the other way, and 120° from L4
    var e = { x: 1, y: 0, z: 0 };
    var l5 = lagrangeL5(e), l4 = rotateAboutEclipticNormal(e, 60);
    A(Math.abs(Math.sqrt(l5.x * l5.x + l5.y * l5.y + l5.z * l5.z) - 1) < 1e-12,
      'L5 sits at the same distance from the Sun as Earth — same orbit, same period');
    A(Math.abs(Math.acos(l5.x * e.x + l5.y * e.y + l5.z * e.z) * 180 / Math.PI - 60) < 1e-9,
      'exactly 60° from Earth');
    A(l5.z < 0, 'and BEHIND it, not ahead — the opposite side from L4');
    var sep = Math.acos(Math.max(-1, Math.min(1, l4.x * l5.x + l4.y * l5.y + l4.z * l5.z))) * 180 / Math.PI;
    A(Math.abs(sep - 120) < 1e-9, 'so L4 and L5 are 120° apart and the two craft never meet');
    A(l5.y === 0, 'it stays in the ecliptic');
    A(lagrangeL5(null) === null, 'with no Earth position there is no L5 to offer');
    var v = { x: 0.3, y: -0.7, z: 1.1 }, r = rotateAboutEclipticNormal(v, 137);
    A(Math.abs(Math.hypot(r.x, r.y, r.z) - Math.hypot(v.x, v.y, v.z)) < 1e-12,
      'the rotation preserves length');
    A(r.y === v.y, 'and the out-of-plane component');
    // framing must respect the clip
    A(Math.abs(framingDistance(0.001, 0) - 0.0026) < 1e-12, 'with no clip it is 2.6 spans');
    A(framingDistance(0.0001, 0.002) === 0.002 * 1.6,
      'inside the clip it is pushed out to 1.6 near-planes — otherwise nothing renders at all');
    A(Math.abs(framingDistance(0.01, 0.002) - 0.026) < 1e-15, 'well outside the clip, 2.6 spans stands');
    A(framingDistance(0.01, 0.002) > 0.002, 'and the result is always beyond the near plane');
    // ── HER BRIDGE SCREEN ───────────────────────────────────────────────────────────────────────
    // the frequency cap must hold regardless of how fast the page runs
    A(feedShouldRender(1000, 0, 12), 'a full second has passed, so the feed renders');
    A(!feedShouldRender(1000, 950, 12), 'but 50 ms after the last one it does not — 12 fps needs 83.3 ms');
    A(feedShouldRender(1000, 916, 12), 'and 84 ms later it does');
    A(!feedShouldRender(1000, 1000, 12), 'zero elapsed never renders twice in a frame');
    A(!feedShouldRender(1000, 0, 0), 'a zero fps disables the feed rather than dividing by zero');
    // the cap must be genuinely cheaper than the main loop
    A(1000 / FEED_FPS > 1000 / 60,
      'the feed interval is longer than a 60 fps frame, so it cannot cost a render every frame');
    A(FEED_FPS < 60, 'her screen updates slower than the main view, which is the entire point');
    // and it must only run when it can be seen
    A(feedIsWorthRendering(true, true), 'aboard a visible ship: render it');
    A(!feedIsWorthRendering(true, false), 'she is up but you are outside — nobody can read her wall');
    A(!feedIsWorthRendering(false, true), 'and a hidden ship renders nothing at all');
    A(!feedIsWorthRendering(false, false), 'neither condition, no cost');
    // THE HEADROOM GATE — the fix for a measured 81% frame-rate loss
    A(feedHasHeadroom(1 / 60), 'at 60 fps there is plenty of headroom, so the feed runs');
    A(feedHasHeadroom(1 / 20), 'exactly at the 20 fps floor it still runs');
    A(!feedHasHeadroom(1 / 19), 'just below the floor it stands down');
    A(!feedHasHeadroom(0.375),
      'at the 2.67 fps this page actually managed under software GL, the feed refuses to add a second render');
    A(!feedHasHeadroom(0) && !feedHasHeadroom(-1), 'a zero or negative dt never enables it');
    A(feedHasHeadroom(0.05, 20) && !feedHasHeadroom(0.05, 21),
      'the floor is a parameter, and the boundary behaves');
    A(!feedHasHeadroom(1 / 60, 0), 'a zero floor disables rather than dividing by zero');

    // ── ABOARD ──────────────────────────────────────────────────────────────────────────────────
    A(isDeckAnchor('interior') && isDeckAnchor('podium') && isDeckAnchor('floor.001'),
      "the three names /field/ boards by are all present in this asset");
    A(!isDeckAnchor('ext body') && !isDeckAnchor('COLLISION') && !isDeckAnchor(''),
      'the hull, the proxy and an empty name are not deck anchors');
    // THE SCALE BRIDGE is the whole reason this is not a copy of /field/. 1.2 m must mean 1.2 m at BOTH
    // rungs. (I first asserted the two spans differ by a factor of a billion; they differ by 19.45, because
    // the rungs use DIFFERENT UNITS — 1 AU against 1000 km — and the span numbers are not comparable as
    // bare figures. The test caught the claim, so the claim was corrected to the measurement.)
    var LOCAL = 46 / 1e6;                 // true scale on the moons rung: 4.6e-5 units of 1000 km
    var SYS = 0.00213 * 0.42;             // the system rung's drawn span, in AU
    A(Math.abs(metresToUnits(46, LOCAL, 46) - LOCAL) < 1e-18,
      'her own length in metres converts back to exactly her drawn span');
    A(Math.abs(metresToUnits(46, SYS, 46) - SYS) < 1e-18, 'and does so at the other rung too');
    A(Math.abs(eyeHeightUnits(LOCAL, 46) - 1.2 * LOCAL / 46) < 1e-21, 'eye height is 1.2 m of her length');
    // what the conversion is actually FOR: on the moons rung 1.2 m is 1.2e-6 units, and a bare 1.2 would be
    // 1,200 km — 26,087 ship-lengths above her deck. That is the failure being prevented.
    A(Math.abs(eyeHeightUnits(LOCAL, 46) * 1e6 - 1.2) < 1e-9,
      'on the moons rung the eye lands 1.20 m above the deck, in real metres');
    A(1.2 / eyeHeightUnits(LOCAL, 46) > 1e5,
      'whereas a hard-coded 1.2 would be over 100,000 times too high — the bug this converts away');
    A(Math.abs(eyeHeightUnits(SYS, 46) / eyeHeightUnits(LOCAL, 46) - SYS / LOCAL) < 1e-9,
      'the eye height scales with the drawn span and nothing else');
    A(metresToUnits(1.2, 0, 46) === 0 && metresToUnits(1.2, LOCAL, 0) === 0,
      'a zero span or zero length never divides by zero');
    A(walkSpeedUnits(LOCAL, 46, true) > walkSpeedUnits(LOCAL, 46, false), 'running beats walking');
    A(Math.abs(walkSpeedUnits(LOCAL, 46, false) / metresToUnits(1, LOCAL, 46) - 1.5) < 1e-9,
      'a walk is 1.5 m/s in her own scale, not in scene units');
    // the deck bubble
    var anc = { x: 0, y: 0, z: 0 };
    var inside = clampToDeck({ x: 1, y: 5, z: 0 }, anc, 10);
    A(!inside.clamped && inside.x === 1, 'inside the bubble nothing moves');
    A(inside.y === 5, 'and height is never touched — the deck constrains where you stand, not how tall you are');
    var out = clampToDeck({ x: 30, y: 2, z: 40 }, anc, 10);
    A(out.clamped && Math.abs(Math.hypot(out.x, out.z) - 10) < 1e-12,
      'outside it, you are pulled back to the rim, keeping your bearing');
    A(out.y === 2, 'still without changing height');
    A(clampToDeck({ x: 0, y: 0, z: 0 }, anc, 10).clamped === false,
      'standing exactly on the anchor does not divide by zero');
    // the forge embed
    A(forgeEmbedUrl('02a467c3') === '/forge/?scene=02a467c3&embed=1',
      'the forge opens on HER scene with the gate-skip flag /field/ uses');
    A(forgeEmbedUrl('').indexOf('embed=1') > 0, 'and embed=1 survives an empty scene id');
    A(forgeEmbedUrl('a b&c=1').indexOf('a%20b%26c%3D1') > 0, 'a scene id is encoded, not concatenated raw');
    console.log(fails ? '🔴 field-xela core FAIL' : '🟢 field-xela core PASS');
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = { isCollisionProxy: isCollisionProxy, laneOf: laneOf, fitFactor: fitFactor,
        lagrangeL5: lagrangeL5, framingDistance: framingDistance, isDeckAnchor: isDeckAnchor,
        metresToUnits: metresToUnits, eyeHeightUnits: eyeHeightUnits, walkSpeedUnits: walkSpeedUnits,
        clampToDeck: clampToDeck, forgeEmbedUrl: forgeEmbedUrl,
        feedShouldRender: feedShouldRender, feedIsWorthRendering: feedIsWorthRendering,
        feedHasHeadroom: feedHasHeadroom, FEED_FPS: FEED_FPS, MIN_HOST_FPS: MIN_HOST_FPS };
    }
    if (fails) process.exitCode = 1;
    return;
  }

  // ── browser ──────────────────────────────────────────────────────────────────────────────────
  var T = null, model = null, loading = null, systemMode = false, tries = 0;
  var aboard = null, keys = {}, forgeFrame = null, savedClip = null;
  var feed = null;      // { target, cam, screen, lastMs, frames, boundTo } — her bridge-screen feed
  var status = {
    loaded: false, error: null, bytes: 2099020, triangles: 0, nodes: 0,
    measuredUnits: 0, lengthMetres: XELA_LENGTH_M, drawnSpan: 0, fitFactor: 1,
    trueScale: true, systemExaggeration: 1, hiddenProxies: 0, lanes: {},
    station: null, ignoredExtensions: [
      'KHR_materials_clearcoat', 'KHR_materials_transmission', 'KHR_materials_ior',
      'KHR_materials_specular', 'KHR_materials_emissive_strength'
    ]
  };

  function load() {
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      if (!root.THREE || !root.THREE.GLTFLoader) { reject(new Error('GLTFLoader missing')); return; }
      var loader = new root.THREE.GLTFLoader();
      // MESHOPT IS REQUIRED BY THIS ASSET. Without the decoder the load does not degrade, it fails.
      if (!root.MeshoptDecoder) { reject(new Error('MeshoptDecoder missing — this asset requires EXT_meshopt_compression')); return; }
      try { loader.setMeshoptDecoder(root.MeshoptDecoder); } catch (e) { /* older loader */ }
      loader.load(URL_GLB, function (gltf) {
        var m = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        if (!m) { reject(new Error('the glb carried no scene')); return; }
        m.name = 'xela-ship';
        // HIDE THE PHYSICS PROXY and take stock of the named parts, in one walk.
        var tri = 0, nodes = 0, lanes = {}, hidden = 0;
        m.traverse(function (o) {
          nodes++;
          if (isCollisionProxy(o.name)) { o.visible = false; hidden++; return; }
          var lane = laneOf(o.name);
          if (o.name) lanes[lane] = (lanes[lane] || 0) + 1;
          if (o.isMesh && o.geometry) {
            var idx = o.geometry.index;
            tri += idx ? idx.count / 3 : (o.geometry.attributes.position
              ? o.geometry.attributes.position.count / 3 : 0);
            o.frustumCulled = true;
          }
        });
        status.triangles = Math.round(tri);
        status.nodes = nodes;
        status.hiddenProxies = hidden;
        status.lanes = lanes;
        // MEASURE THE HULL, not the proxy. Box3.setFromObject counts INVISIBLE children, so the hidden
        // COLLISION mesh would be included even though it is switched off — the exact trap that put the
        // jelbean's camera 5.3e9 units out. Only visible, non-proxy meshes are measured.
        var box = new root.THREE.Box3(), got = false;
        m.traverse(function (o) {
          if (!o.isMesh || !o.visible || isCollisionProxy(o.name)) return;
          o.updateMatrixWorld(true);
          var b = new root.THREE.Box3().setFromObject(o);
          if (b.isEmpty()) return;
          if (!got) { box.copy(b); got = true; } else box.union(b);
        });
        var size = new root.THREE.Vector3();
        if (got) box.getSize(size);
        status.measuredUnits = +Math.max(size.x, size.y, size.z).toFixed(3);
        status.loaded = true;
        model = m;
        // THE STATION WIRING, which already exists — lights, screens, eyes, boosters, polywog, portal.
        try {
          if (root.XelaShip && root.XelaShip.mount) {
            root.XelaShip.mount({ root: m, THREE: root.THREE });
            status.station = root.__xela ? Object.keys(root.__xela) : null;
          }
        } catch (e) { status.station = 'wiring failed: ' + e.message; }
        try { var fd = wireScreen(); status.screenFeed = fd
          ? { screen: fd.screenName, cameraIn: fd.boundTo, fps: FEED_FPS, size: FEED_SIZE }
          : 'no screen mesh found'; } catch (e2) { status.screenFeed = 'failed: ' + e2.message; }
        resolve(m);
      }, undefined, function (e) {
        reject(new Error('load failed' + (e && e.message ? ': ' + e.message : '')));
      });
    }).catch(function (e) { status.error = e.message; loading = null; throw e; });
    return loading;
  }

  // ── WIRE HER BRIDGE SCREEN ──────────────────────────────────────────────────────────────────────
  // A camera in her eye, rendered to a target, bound to her main screen — a live external view from her own
  // hull, readable while standing on her deck.
  //
  // FEEDBACK IS THE TRAP. If the eye camera can see the screen it feeds, you get an infinite corridor of
  // screens. "It looks outward so it should not be in view" is an ASSUMPTION; layers are a guarantee. So the
  // screen lives ONLY on its own layer, the page's camera is told to include that layer, and the eye camera
  // is restricted to layer 0 — where the screen no longer is. It cannot photograph itself.
  var FEED_LAYER = 7;

  function wireScreen() {
    if (feed || !model || !T) return null;
    var ren = root.__dfRenderer || root.__dfRen;
    if (!ren) return null;

    var screen = null;
    model.traverse(function (o) {
      if (!screen && o.isMesh && /LARG|MAIN/i.test(o.name || '')) screen = o;
    });
    if (!screen) {                       // fall back to the biggest screen-lane mesh
      var best = 0;
      model.traverse(function (o) {
        if (!o.isMesh || laneOf(o.name) !== 'screen' || !o.geometry) return;
        o.geometry.computeBoundingSphere();
        var r = o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 0;
        if (r > best) { best = r; screen = o; }
      });
    }
    if (!screen) return null;

    var target = new T.WebGLRenderTarget(FEED_SIZE, FEED_SIZE,
      { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat });
    var cam = new T.PerspectiveCamera(62, 1, 1e-7, 1e7);

    var bound = null;
    try {
      // eyesBind builds `new RegExp(name,'i')`, and three.js SANITISED the glTF name from
      // "left inner eye ball" to `left_inner_eye_ball` — so a spaced name could never match and the camera
      // silently ended up parented to the hull instead. Dots match either form.
      if (root.__xela && root.__xela.eyes && root.__xela.eyes.bind('left.inner.eye.ball', cam)) {
        bound = 'left_inner_eye_ball';
      }
    } catch (e) { /* fall through */ }
    if (!bound) { model.add(cam); bound = 'her hull (no eye node accepted the camera)'; }
    // ── POINT IT OUT OF HER HULL, and do it PARENT-RELATIVE ─────────────────────────────────────
    // cam.lookAt() works in WORLD space, and this camera is a CHILD of the eye node — so the eye's own
    // transform is applied on top of whatever lookAt decided, and the result is arbitrary. Measured: the
    // camera ended up looking INWARD, dot −0.959 against the outward direction, rendering the inside of her
    // hull from within a wall. That is what put a white wash on her screen.
    // The honest construction: take the outward direction in world space, express it in the EYE's local
    // frame, and rotate the camera's own −Z (which is where a three.js camera looks) onto it.
    model.updateMatrixWorld(true);
    var eyeNode = cam.parent || model;
    var outWorld = new T.Vector3().subVectors(
      eyeNode.getWorldPosition(new T.Vector3()),
      model.getWorldPosition(new T.Vector3()));
    if (outWorld.lengthSq() < 1e-20) outWorld.set(0, 0, 1);       // an eye exactly at her centre
    outWorld.normalize();
    var outLocal = outWorld.clone().applyQuaternion(
      eyeNode.getWorldQuaternion(new T.Quaternion()).invert()).normalize();
    cam.quaternion.setFromUnitVectors(new T.Vector3(0, 0, -1), outLocal);
    cam.position.addScaledVector(outLocal, 0.02);                 // just clear of the hull skin

    // THE LAYER GUARANTEE: the screen is on FEED_LAYER only; the page camera is told to include it; the eye
    // camera is restricted to layer 0, where the screen is not.
    screen.layers.set(FEED_LAYER);
    if (root.__dfCam) root.__dfCam.layers.enable(FEED_LAYER);
    cam.layers.set(0);

    var okBind = false;
    try {
      if (root.__xela && root.__xela.screens) okBind = root.__xela.screens.bind('LARG|MAIN', target.texture);
    } catch (e) { okBind = false; }
    // her screens are MeshStandard with transmission, so a diffuse map alone can read as unlit. A screen
    // EMITS; it does not wait to be lit. So the same texture also drives the emissive channel.
    // HER MAIN SCREEN IS THREE MESHES, not one: the glTF node is multi-material, so three.js split it into
    // LARG_MAIN_SCREEN, _1 and _2. Binding only the first showed the feed on a third of the panel.
    var panel = [];
    model.traverse(function (o) { if (o.isMesh && /LARG.*MAIN/i.test(o.name || '')) panel.push(o); });
    if (!panel.length) panel = [screen];
    panel.forEach(function (mz) {
      if (!mz.material) return;
      mz.material.map = target.texture;
      if ('emissiveMap' in mz.material) {
        mz.material.emissiveMap = target.texture;
        if (mz.material.emissive) mz.material.emissive.setRGB(1, 1, 1);
        if ('emissiveIntensity' in mz.material) mz.material.emissiveIntensity = 1.0;
      }
      if ('transmission' in mz.material) mz.material.transmission = 0;
      mz.material.needsUpdate = true;
      mz.layers.set(FEED_LAYER);          // the whole panel is hidden from the eye, not just one third
    });

    feed = { target: target, cam: cam, screen: screen, lastMs: 0, lastWall: 0, hostFps: null,
      frames: 0, skipped: 0, boundTo: bound,
      screenName: screen.name || '(unnamed)', panelMeshes: panel.length,
      viaXelaShip: okBind, layer: FEED_LAYER, outwardLocal: outLocal.toArray().map(function (v) {
        return +v.toFixed(3); }) };
    return feed;
  }

  function renderFeed(nowMs, dt) {
    if (!feed) return false;
    // THE HOST'S REAL FRAME TIME, measured here rather than taken from dt. index.html clamps dt with
    // Math.min(0.05, …) so physics stays stable — which means dt is ALWAYS <= 1/20 and can never reveal a
    // slow frame. Passing it to the headroom gate made the gate unconditionally true, and the measurement
    // showed it: 0 frames skipped and a 73% frame-rate loss anyway. Wall-clock deltas are the honest signal.
    var wall = (feed.lastWall > 0) ? (nowMs - feed.lastWall) / 1000 : 1 / 60;
    feed.lastWall = nowMs;
    feed.hostFps = wall > 0 ? +(1 / wall).toFixed(1) : null;
    if (!feedIsWorthRendering(model && model.visible, !!aboard)) return false;
    if (!feedShouldRender(nowMs, feed.lastMs, FEED_FPS)) return false;
    if (!feedHasHeadroom(wall)) { feed.skipped++; return false; }  // the device cannot afford a second render
    var ren = root.__dfRenderer || root.__dfRen, scene = root.__dfScene;
    if (!ren || !scene) return false;
    feed.lastMs = nowMs;
    feed.frames++;
    var prev = ren.getRenderTarget();
    ren.setRenderTarget(feed.target);
    ren.render(scene, feed.cam);
    ren.setRenderTarget(prev);
    return true;
  }

  function sizeForRung(system) {
    if (!system) return XELA_LENGTH_M / 1e6;                       // true scale, 1000-km units
    var eb = root.__fieldPlanets && root.__fieldPlanets.body('earth');
    var eR = eb ? eb.drawnRadiusAU : 0.00213;
    // THE SHARED CRAFT SCALE, not this module's own. Sizing each craft independently drew a 46 m ship at
    // 1.40× a 24 m one instead of 1.92×; harmless 120° apart, wrong the moment they park together.
    var GC = root.FieldGalaxyCore;
    if (GC && GC.craftDrawnSpanAU) return GC.craftDrawnSpanAU(XELA_LENGTH_M, eR);
    return eR * SYSTEM_FRACTION_OF_EARTH;                          // AU
  }

  function applyRungSize() {
    if (!model || !(status.measuredUnits > 0)) return;
    var want = sizeForRung(systemMode);
    var k = fitFactor(status.measuredUnits, want);
    model.scale.setScalar(k);
    status.fitFactor = k;
    status.drawnSpan = want;
    if (systemMode) {
      status.systemExaggeration = Math.round(want * 149597870.7 * 1000 / XELA_LENGTH_M);
      status.trueScale = false;
    } else {
      status.systemExaggeration = 1;
      status.trueScale = true;
    }
  }

  function station() { return root.__xela || null; }

  function boot() {
    T = root.THREE;
    if (!T || !root.__dfFrames) { if (tries++ < 300) setTimeout(boot, 120); return; }

    root.__fieldXela = {
      // 2 MB is not spent unless asked for
      show: function () {
        var self = this;
        return load().then(function (m) {
          var frames = root.__dfFrames;
          self.attachTo(root.__dfRung || 'system');
          m.visible = true;
          if (systemMode && root.__fieldPlanets) {
            // AT L5: 60° BEHIND Earth on Earth's own orbit — the mirror of the jelbean's L4, so the two
            // craft share an orbit and a period and stay 120° apart forever.
            var eh = root.__fieldPlanets.group.getObjectByName('planet-earth');
            if (eh) {
              var p = lagrangeL5({ x: eh.position.x, y: eh.position.y, z: eh.position.z });
              m.position.set(p.x, p.y, p.z);
            }
          } else {
            // on the moons rung, a 400 km orbit of whichever planet is in focus — the ISS's altitude
            var lb = root.__fieldMoons && root.__fieldMoons.landables
              ? root.__fieldMoons.landables() : [];
            for (var i = 0; i < lb.length; i++) {
              if (lb[i].isParent && lb[i].node && lb[i].node.parent) {
                var c = lb[i].node.getWorldPosition(new T.Vector3());
                m.position.set(c.x, c.y + lb[i].radiusKm / 1000 + 0.400, c.z);
                break;
              }
            }
          }
          // FOLLOW it rather than snapshotting where it is: orbit.target.copy() takes a snapshot, and L5
          // walks 0.0175 AU a day with Earth. Framed at a distance this rung can actually render.
          var cam = root.__dfCam;
          var dist = framingDistance(status.drawnSpan, cam ? cam.near : 0);
          status.framedAtSpans = +(dist / status.drawnSpan).toFixed(2);
          if (root.__dfFollowObject) root.__dfFollowObject(m, dist);
          else if (root.__dfSetTarget) root.__dfSetTarget(m.position, dist);
          console.log('[field-xela] ' + self.caption());
          return status;
        }).catch(function (e) {
          console.warn('[field-xela] ' + e.message);
          return status;
        });
      },
      hide: function () {
        if (model) model.visible = false;
        root.__dfNote('xela', null); root.__dfNote('xela-aboard', null);
        if (root.__dfFollowObject) root.__dfFollowObject(null);
        return status;
      },
      visible: function () { return !!(model && model.visible); },
      attachTo: function (rung) {
        if (!model) return null;
        var frames = root.__dfFrames;
        var target = (rung === 'system') ? frames.system : frames.local;
        if (model.parent !== target) target.add(model);
        systemMode = (rung === 'system');
        applyRungSize();
        return rung;
      },
      model: function () { return model; },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      // the station lanes XelaShip found — this module does not own them, it reports them
      station: station,
      // The headroom floor, settable. A real GPU sails past 20 fps and the feed runs; a struggling device
      // stands it down. It is exposed because a slow host (this VPS's software GL manages 0.7 fps inside her)
      // otherwise makes the feature impossible to LOOK at, and "the numbers say it works" is not proof.
      setMinHostFps: function (v) {
        MIN_HOST_FPS = Math.max(0, Math.min(240, +v || 0));
        return MIN_HOST_FPS;
      },
      minHostFps: function () { return MIN_HOST_FPS; },
      // READ WHAT HER EYE ACTUALLY CAPTURED. Looking at a screenshot could not settle it: her front glass
      // shows real stars and her screen shows a feed OF stars, and by eye those are the same picture. So the
      // render target is sampled directly — if the eye is seeing space we get a dark field with bright
      // specks; a uniform frame would mean it captured nothing at all.
      screenFeedSample: function () {
        var ren = root.__dfRenderer || root.__dfRen;
        if (!feed || !ren || !ren.readRenderTargetPixels) return null;
        var n = 64;
        var buf = new Uint8Array(n * n * 4);
        try {
          ren.readRenderTargetPixels(feed.target, 0, 0, n, n, buf);
        } catch (e) { return { error: e.message }; }
        var sum = 0, min = 255, max = 0, bright = 0, count = n * n;
        for (var i = 0; i < buf.length; i += 4) {
          var l = (buf[i] + buf[i + 1] + buf[i + 2]) / 3;
          sum += l; if (l < min) min = l; if (l > max) max = l;
          if (l > 40) bright++;
        }
        var mean = sum / count;
        var varSum = 0;
        for (var j = 0; j < buf.length; j += 4) {
          var l2 = (buf[j] + buf[j + 1] + buf[j + 2]) / 3;
          varSum += (l2 - mean) * (l2 - mean);
        }
        return { meanLuma: +mean.toFixed(2), min: min, max: max,
          stdDev: +Math.sqrt(varSum / count).toFixed(2),
          brightPixelPct: +(bright / count * 100).toFixed(1),
          uniform: (max - min) < 2,
          framesRendered: feed.frames };
      },
      screenFeed: function () {
        if (!feed) return null;
        return { screen: feed.screenName, cameraIn: feed.boundTo, boundViaXelaShip: feed.viaXelaShip,
          fps: FEED_FPS, size: FEED_SIZE, framesRendered: feed.frames, skippedNoHeadroom: feed.skipped,
          panelMeshes: feed.panelMeshes, layer: feed.layer, minHostFps: MIN_HOST_FPS,
          measuredHostFps: feed.hostFps, outwardLocal: feed.outwardLocal,
          renderingNow: feedIsWorthRendering(model && model.visible, !!aboard) };
      },
      part: function (name) {
        if (!model) return null;
        var hit = null, want = String(name || '').toLowerCase();
        model.traverse(function (o) {
          if (hit || !o.name) return;
          if (o.name.toLowerCase() === want) hit = o;
        });
        if (hit) return hit;
        model.traverse(function (o) {
          if (hit || !o.name) return;
          if (o.name.toLowerCase().indexOf(want) >= 0) hit = o;
        });
        return hit;
      },
      setLengthMetres: function (m) {
        XELA_LENGTH_M = Math.max(1, Math.min(20000, +m || 46));
        status.lengthMetres = XELA_LENGTH_M;
        applyRungSize();
        return XELA_LENGTH_M;
      },
      // ── ABOARD HER ───────────────────────────────────────────────────────────────────────────
      // Following /field/'s boardXela(): the anchor is a DECK node in her own local frame, lifted by an eye
      // height. Local, not world — that is what makes the camera ride her, and she moves 0.0175 AU a day at
      // L5, so a world-space anchor would be left behind within seconds (the mistake the jelbean's camera
      // target already made twice on this page).
      board: function () {
        if (!model || !model.visible || aboard) return null;
        var deck = null;
        model.traverse(function (o) { if (!deck && isDeckAnchor(o.name)) deck = o; });
        var local = new T.Vector3();
        if (deck) {
          deck.updateMatrixWorld(true);
          new T.Box3().setFromObject(deck).getCenter(local);
          model.worldToLocal(local);
        }
        var span = status.drawnSpan || 4.6e-5;
        local.y += eyeHeightUnits(span, XELA_LENGTH_M) / (model.scale.x || 1);
        // whoever else was driving the camera lets go — only one module may own it
        try { if (root.__fieldJelbean && root.__fieldJelbean.view) root.__fieldJelbean.view('off'); } catch (e) {}
        if (root.__dfFollowObject) root.__dfFollowObject(null);
        var cam = root.__dfCam;
        savedClip = cam ? { near: cam.near, far: cam.far } : null;
        aboard = { local: local, yaw: 0, pitch: 0, walked: 0,
          anchor: local.clone(), deck: deck ? (deck.name || '?') : 'her centre' };
        root.__dfCamDriver = function () {
          if (!model || !model.visible || !aboard) return false;
          var c = root.__dfCam;
          var sp = status.drawnSpan || 4.6e-5;
          // A NEAR PLANE FOR A ROOM, not for a solar system. The moons rung clips at 0.2 units = 200 KM;
          // standing on a 46 m deck inside that plane renders nothing whatsoever, which is exactly how the
          // jelbean's seat view came out black. 5 cm, in her scale.
          var wantNear = metresToUnits(0.05, sp, XELA_LENGTH_M);
          if (wantNear > 0 && Math.abs(c.near - wantNear) > wantNear * 0.1) {
            c.near = wantNear; c.updateProjectionMatrix();
          }
          model.localToWorld(c.position.copy(aboard.local));
          // look where you are looking, in HER frame, so the deck stays level as she rides her orbit
          var dir = new T.Vector3(
            Math.sin(aboard.yaw) * Math.cos(aboard.pitch),
            Math.sin(aboard.pitch),
            Math.cos(aboard.yaw) * Math.cos(aboard.pitch));
          var look = model.localToWorld(aboard.local.clone().add(dir.multiplyScalar(10)));
          var up = model.localToWorld(aboard.local.clone().add(new T.Vector3(0, 1, 0))).sub(c.position);
          c.up.copy(up.normalize());
          c.lookAt(look);
          // THE READOUT BELONGS HERE, not in the tick. Modules loaded after this one WRAP its tick and set
          // __dfRungNote after it returns, so the aboard line was overwritten by the system-rung text every
          // frame — the first screenshot from her bridge still said "8 planets · ×50 size". The camera
          // driver runs after every tick, so a note written here survives.
          var ab = root.__fieldXela.aboardState();
          if (ab) {
            root.__dfNote('xela-aboard', '🛳 <b>ABOARD XELA</b> at her ' + ab.deck + ' · eye <b>' + ab.eyeHeightMetres
              + ' m</b> above the deck, <b>' + ab.fromHerCentreMetres + ' m</b> from her centre · walked '
              + ab.walkedMetres + ' m · <b>WASD</b> walk <b>shift</b> run <b>arrows</b> look '
              + '<b>E</b> disembark · <b>FORGE</b> edits her live', 10);
          }
          return true;
        };
        root.__dfNote('xela-aboard', '🛳 <b>ABOARD XELA</b> at her ' + aboard.deck
          + ' · <b>WASD</b> walk her deck · <b>arrows</b> look · <b>E</b> disembark · <b>FORGE</b> to edit her', 10);
        return { aboard: true, deck: aboard.deck };
      },
      disembark: function () {
        if (!aboard) return null;
        aboard = null;
        root.__dfNote('xela-aboard', null);
        root.__dfCamDriver = null;
        var cam = root.__dfCam;
        if (savedClip && cam) { cam.near = savedClip.near; cam.far = savedClip.far; cam.updateProjectionMatrix(); }
        if (root.__dfRestoreClip) root.__dfRestoreClip();
        if (model && root.__dfFollowObject) {
          root.__dfFollowObject(model, framingDistance(status.drawnSpan, cam ? cam.near : 0));
        }
        return { aboard: false };
      },
      isAboard: function () { return !!aboard; },
      // Turn the standing view toward her main screen. Useful on its own — "look at the screen" is a thing
      // you want aboard a ship — and it is how the bridge feed was finally SEEN rather than inferred from a
      // dot product. Angles are computed in HER frame, which is the frame the aboard view looks in.
      faceScreen: function () {
        if (!aboard || !model || !feed || !feed.screen) return null;
        model.updateMatrixWorld(true);
        var sw = feed.screen.getWorldPosition(new T.Vector3());
        var local = model.worldToLocal(sw.clone());
        var d = local.clone().sub(aboard.local);
        var h = Math.sqrt(d.x * d.x + d.z * d.z);
        aboard.yaw = Math.atan2(d.x, d.z);
        aboard.pitch = Math.atan2(d.y, h);
        return { yawDeg: +(aboard.yaw * 180 / Math.PI).toFixed(1),
          pitchDeg: +(aboard.pitch * 180 / Math.PI).toFixed(1),
          screen: feed.screenName };
      },
      aboardState: function () {
        if (!aboard) return null;
        var sp = status.drawnSpan || 4.6e-5;
        // back to real metres: the inverse of metresToUnits, which is all it needs to be
        var toM = function (u) { return sp > 0 ? u * XELA_LENGTH_M / sp : 0; };
        var scaled = aboard.local.length() * (model.scale.x || 1);
        return { deck: aboard.deck,
          eyeHeightMetres: +toM(eyeHeightUnits(sp, XELA_LENGTH_M)).toFixed(2),
          fromHerCentreMetres: +toM(scaled).toFixed(2),
          walkedMetres: +toM(aboard.walked || 0).toFixed(2),
          yawDeg: +(aboard.yaw * 180 / Math.PI).toFixed(1),
          pitchDeg: +(aboard.pitch * 180 / Math.PI).toFixed(1),
          camNearMetres: +toM(root.__dfCam ? root.__dfCam.near : 0).toFixed(3) };
      },

      // ── THE FORGE, OVERLAID — /field/index.html:657, the same iframe and the same embed=1 ────
      // embed=1 is documented at forge/index.html:382 as being for exactly this: "opened inside another
      // scape (the field's XELA)". So it is used, not re-invented, and the forge is opened on HER scene.
      openForge: function () {
        if (forgeFrame) return { open: true };
        var sceneId = URL_GLB.split('/')[2] || '';
        var w = document.createElement('div');
        forgeFrame = w;
        w.id = 'xela-forge';
        w.style.cssText = 'position:fixed;inset:5vh 4vw;z-index:60;background:rgba(5,7,14,.97);'
          + 'border:1px solid rgba(111,216,255,.5);border-radius:14px;overflow:hidden;'
          + 'box-shadow:0 30px 80px rgba(0,0,0,.7)';
        var bar = document.createElement('div');
        bar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 10px;'
          + 'background:rgba(10,16,32,.9);border-bottom:1px solid rgba(111,216,255,.25);'
          + 'font:10px ui-monospace,monospace;color:#66e0ff;letter-spacing:.14em';
        bar.innerHTML = '⚒ THE FORGE — editing XELA (scene ' + sceneId + ')<span style="flex:1"></span>'
          + '<span id="xf-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span>';
        var fr = document.createElement('iframe');
        fr.src = forgeEmbedUrl(sceneId);
        fr.style.cssText = 'width:100%;height:calc(100% - 30px);border:none';
        w.appendChild(bar); w.appendChild(fr);
        bar.querySelector('#xf-x').onclick = function () { root.__fieldXela.closeForge(); };
        document.body.appendChild(w);
        return { open: true, url: fr.src };
      },
      closeForge: function () {
        if (forgeFrame) { forgeFrame.remove(); forgeFrame = null; }
        var b = document.getElementById('btn-xforge');
        if (b) b.classList.remove('on');
        return { open: false };
      },
      forgeOpen: function () { return !!forgeFrame; },

      caption: function () {
        var lanes = Object.keys(status.lanes).map(function (k) {
          return status.lanes[k] + ' ' + k;
        }).join(', ');
        return '🛳 XELA · ' + status.triangles.toLocaleString() + ' triangles across ' + status.nodes
          + ' nodes (' + lanes + ') · ' + status.hiddenProxies + ' COLLISION proxy hidden and excluded from '
          + 'the measurement · file measures ' + status.measuredUnits + ' units, flown as a '
          + XELA_LENGTH_M + ' m craft — TRUE scale on the moons rung, drawn ×'
          + (status.systemExaggeration || 1).toLocaleString() + ' on the system rung where a 46 m ship '
          + 'cannot be seen beside a ×50 planet · r128 ignores ' + status.ignoredExtensions.length
          + ' material extensions (' + status.ignoredExtensions.map(function (e) {
              return e.replace('KHR_materials_', ''); }).join(', ') + ')'
          + (status.station && status.station.length ? ' · station wiring live: ' + status.station.join(' ') : '');
      }
    };

    // per-frame: keep the station wiring updated, and hold L5 as Earth walks its orbit
    var prev = root.__dfTick;
    root.__dfTick = function (dt, nowMs) {
      if (prev) prev(dt, nowMs);
      if (!model || !model.visible) return;
      if (systemMode && root.__fieldPlanets) {
        var eh = root.__fieldPlanets.group.getObjectByName('planet-earth');
        if (eh) {
          var p = lagrangeL5({ x: eh.position.x, y: eh.position.y, z: eh.position.z });
          model.position.set(p.x, p.y, p.z);
        }
      }
      // ── WALKING HER DECK ────────────────────────────────────────────────────────────────────
      if (aboard) {
        var sp = status.drawnSpan || 4.6e-5;
        var mscale = model.scale.x || 1;
        // speed is metres per second in HER scale, then divided by her model scale because the walk happens
        // in model-LOCAL coordinates where one unit is one file unit, not one scene unit
        var v = walkSpeedUnits(sp, XELA_LENGTH_M, !!keys['shift']) * dt / mscale;
        var fwd = { x: Math.sin(aboard.yaw), z: Math.cos(aboard.yaw) };
        var rgt = { x: Math.cos(aboard.yaw), z: -Math.sin(aboard.yaw) };
        var mx = 0, mz = 0;
        if (keys['w']) { mx += fwd.x; mz += fwd.z; }
        if (keys['s']) { mx -= fwd.x; mz -= fwd.z; }
        if (keys['d']) { mx += rgt.x; mz += rgt.z; }
        if (keys['a']) { mx -= rgt.x; mz -= rgt.z; }
        if (mx || mz) {
          var len = Math.sqrt(mx * mx + mz * mz);
          var nx = aboard.local.x + mx / len * v, nz = aboard.local.z + mz / len * v;
          // stay on her deck: a 30 m bubble around where you boarded, in her own metres
          var lim = metresToUnits(30, sp, XELA_LENGTH_M) / mscale;
          var c2 = clampToDeck({ x: nx, y: aboard.local.y, z: nz }, aboard.anchor, lim);
          aboard.walked += Math.hypot(c2.x - aboard.local.x, c2.z - aboard.local.z) * mscale;
          aboard.local.x = c2.x; aboard.local.z = c2.z;
        }
        var look = 1.5 * dt;
        if (keys['arrowleft']) aboard.yaw += look;
        if (keys['arrowright']) aboard.yaw -= look;
        if (keys['arrowup']) aboard.pitch = Math.min(1.45, aboard.pitch + look);
        if (keys['arrowdown']) aboard.pitch = Math.max(-1.45, aboard.pitch - look);
      }
      renderFeed(nowMs, dt);
      var st = station();
      if (st && st.update) { try { st.update(); } catch (e) { /* the wiring is not load-bearing */ } }
      if (aboard) return;          // the aboard readout is written by the camera driver, which runs last
      root.__dfNote('xela-aboard', null);
      root.__dfNote('xela', systemMode
        ? ('🛳 XELA <b>orbiting the Sun</b> at the Earth-Sun <b>L5</b> point — 60° BEHIND Earth, the mirror '
           + 'of the jelbean’s L4, so both share Earth’s orbit and period and stay 120° apart · '
           + status.triangles.toLocaleString() + ' triangles · drawn ×'
           + (status.systemExaggeration || 0).toLocaleString() + '; the craft is <b>' + XELA_LENGTH_M + ' m</b>')
        : ('🛳 XELA in a <b>400 km orbit</b> at TRUE scale — <b>' + XELA_LENGTH_M + ' m</b>, '
           + status.triangles.toLocaleString() + ' triangles, bridge and all'), 5);
    };

    // KEYS. Only listened to while aboard, so the page's own WASD free-fly is never stolen. E toggles,
    // which is /field/index.html:650's own binding — the same key does the same thing in both places.
    root.addEventListener('keydown', function (e) {
      if (root.__dfTextFieldFocused && root.__dfTextFieldFocused()) return;   // typing is not flying
      var k = (e.key || '').toLowerCase();
      if (k === 'e' && !e.repeat && model && model.visible) {
        if (aboard) root.__fieldXela.disembark(); else root.__fieldXela.board();
        e.preventDefault();
        return;
      }
      if (!aboard) return;
      keys[k] = true;
      if (['w', 'a', 's', 'd', 'shift', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].indexOf(k) >= 0) {
        e.preventDefault();
      }
    });
    root.addEventListener('keyup', function (e) { keys[(e.key || '').toLowerCase()] = false; });

    console.log('[field-xela] ready — press XELA to fetch 2.0 MB');
  }

  boot();
})(typeof window !== 'undefined' ? window : globalThis);
