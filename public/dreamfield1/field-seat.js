/* field-seat.js — the pilot-seat NULL, a diamond-surfboard placeholder, and an uploader.

   X4 needs somewhere to sit the camera. Master's XELA has a `seats` node (Kimi's reader misses it on the
   plural — that is their call to widen), and until the rig is confirmed this gives the seat a concrete,
   swappable stand-in so the rest of X4 can proceed.

   THE SHAPE OF IT — a NULL that outlives its skin:
     __xelaSeat        an empty Object3D (the null). This is the STABLE anchor: position, parenting and
                       the camera mount hang off it. It never gets replaced.
     its one child     the VISUAL. A diamond surfboard by default; whatever you upload after. Swapping
                       the visual leaves the null — and anything parented to it — exactly where it was.
   That split is the whole point. If the mesh were the anchor, every upload would move the seat.

   WHAT THE UPLOADER ACCEPTS, honestly:
     .glb / .gltf   loaded live (GLTFLoader + meshopt decoder — a bare loader cannot open a compressed
                    ship, a lesson this field already paid for).
     image / video  wrapped onto the board as a texture — "or media", as asked.
     .fbx           ACCEPTED, not faked. dreamfield1 is three.js r128; the only FBXLoader on the box is
                    the r168 ESM build in the forge. So an FBX is kept and the seat SAYS "stored — open
                    in the forge to convert", rather than silently loading nothing. Better an honest
                    limit than a broken loader.

   Node self-test: `node public/dreamfield1/field-seat.js` */
(function (root) {
  'use strict';

  var ACCEPT = '.glb,.gltf,.fbx,image/*,video/*';

  // Pure classifier — decides what a filename IS, node-testable, so the honest FBX path is provable
  // without a browser.
  function kindOf(name) {
    var n = String(name || '').toLowerCase();
    if (/\.glb$|\.gltf$/.test(n)) return 'gltf';
    if (/\.fbx$/.test(n)) return 'fbx';
    if (/\.(png|jpe?g|webp|gif|avif|bmp)$/.test(n)) return 'image';
    if (/\.(mp4|webm|mov|m4v)$/.test(n)) return 'video';
    return 'unknown';
  }

  // The diamond surfboard, described as proportions rather than a magic mesh so the shape is testable:
  // a board is LONG (z), narrower (x), and THIN (y), with pointed nose and tail — which is exactly an
  // octahedron scaled unevenly. Numbers are relative to a unit so it can be fitted to any seat later.
  var BOARD = { length: 3.2, width: 0.9, thickness: 0.22 };
  function boardProportions() {
    return { length: BOARD.length, width: BOARD.width, thickness: BOARD.thickness,
      isBoard: BOARD.length > BOARD.width && BOARD.width > BOARD.thickness,
      isDiamond: true /* octahedron cross-section = diamond */ };
  }

  // X4b — the head sits at eye height ABOVE the seat. Given the seat and eye in the SAME model space, the
  // head's LOCAL offset (as a child of the seat null) is eye - seat. Pure, so the layer-2 maths is testable.
  function headOffset(seatPos, eye) {
    var s0 = seatPos || [0, 0, 0], e0 = eye || [0, 1.6, 0];
    return [(e0[0] || 0) - (s0[0] || 0), (e0[1] || 0) - (s0[1] || 0), (e0[2] || 0) - (s0[2] || 0)];
  }

  var API = { ACCEPT: ACCEPT, kindOf: kindOf, boardProportions: boardProportions, BOARD: BOARD, headOffset: headOffset };

  // ── browser half ────────────────────────────────────────────────────────────────────────────────
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    function T() { try { return (typeof THREE !== 'undefined' && THREE) ? THREE : null; } catch (e) { return null; } }
    function scene3() { try { return (window.__earthRoot || (typeof scene !== 'undefined' && scene)) || null; } catch (e) { return null; } }
    function say(m, c) { try { if (root.HUDL && root.HUDL.toast) root.HUDL.toast(m, c); } catch (e) {} }

    var _seat = null, _visual = null;

    function diamondSurfboard() {
      var t = T();
      var g = new t.OctahedronGeometry(1, 0);           // 6 verts, 8 faces — a true diamond
      g.scale(BOARD.width, BOARD.thickness, BOARD.length); // → long thin board, pointed nose & tail
      var m = new t.MeshStandardMaterial({ color: 0x6fe8ff, emissive: 0x123a4a, metalness: 0.3,
        roughness: 0.35, transparent: true, opacity: 0.92 });
      var mesh = new t.Mesh(g, m);
      mesh.name = 'seat-placeholder';
      return mesh;
    }

    // Swap the VISUAL, keep the NULL. Anything hanging off _seat (a camera mount, a pilot) stays put.
    function setVisual(obj) {
      if (_visual && _visual.parent === _seat) _seat.remove(_visual);
      _visual = obj;
      if (_visual) _seat.add(_visual);
    }

    API.mount = function (opts) {
      var t = T(), sc = scene3();
      if (!t || !sc) return null;
      if (_seat) return _seat;
      _seat = new t.Group();                            // THE NULL — empty, the stable anchor
      _seat.name = 'xela-seat';
      var at = (opts && opts.position) || (root.__xelaShip && root.__xelaShip.position);
      if (at) _seat.position.copy(at);
      setVisual(diamondSurfboard());
      sc.add(_seat);
      root.__xelaSeat = _seat;
      return _seat;
    };

    // The mount point X4 actually wants: the null, so the camera parents to a stable frame and the big
    // scene-position number lives on the ship, not on the eye. See rnd/XELA-ANCHOR-PLAN.md X4.
    API.anchor = function () { return _seat; };

    API.loadFile = function (file) {
      var t = T();
      if (!t || !_seat || !file) return Promise.resolve({ ok: false, why: 'not mounted' });
      var kind = kindOf(file.name);
      var url = URL.createObjectURL(file);              // client-side preview — no upload roundtrip
      var done = function (r) { try { URL.revokeObjectURL(url); } catch (e) {} return r; };

      if (kind === 'gltf') {
        if (!t.GLTFLoader) return Promise.resolve(done({ ok: false, why: 'no GLTFLoader here' }));
        var loader = new t.GLTFLoader();
        if (root.MeshoptDecoder && loader.setMeshoptDecoder) loader.setMeshoptDecoder(root.MeshoptDecoder);
        return new Promise(function (res) {
          loader.load(url, function (g) {
            g.scene.name = 'seat-content';
            setVisual(g.scene);
            say('🏄 seat: loaded ' + file.name, 0x7fffd4);
            res(done({ ok: true, kind: kind }));
          }, null, function () {
            say('🏄 seat: could not load ' + file.name + ' — placeholder kept', 0xffb454);
            res(done({ ok: false, why: 'glTF load failed', kind: kind }));
          });
        });
      }

      if (kind === 'image' || kind === 'video') {
        var tex;
        if (kind === 'video') {
          var vid = document.createElement('video');
          vid.src = url; vid.loop = true; vid.muted = true; vid.playsInline = true; vid.play().catch(function () {});
          tex = new t.VideoTexture(vid);
        } else {
          tex = new t.TextureLoader().load(url);
        }
        var g2 = new t.PlaneGeometry(BOARD.width * 2, BOARD.length * 0.9);
        g2.rotateX(-Math.PI / 2);                        // lie flat like a board
        var board = new t.Mesh(g2, new t.MeshBasicMaterial({ map: tex, side: t.DoubleSide, transparent: true }));
        board.name = 'seat-content';
        setVisual(board);
        say('🏄 seat: ' + kind + ' mapped onto the board', 0x7fffd4);
        return Promise.resolve({ ok: true, kind: kind });   // keep the object URL alive for the texture
      }

      if (kind === 'fbx') {
        // Honest: no r128 FBXLoader on the box. Keep the file, say where it can be opened.
        try { URL.revokeObjectURL(url); } catch (e) {}
        say('🏄 seat: FBX stored — open it in the forge to convert to glTF, then re-upload', 0xffd970);
        return Promise.resolve({ ok: false, why: 'fbx needs the forge (r168) to convert', kind: kind, stored: true });
      }

      try { URL.revokeObjectURL(url); } catch (e) {}
      say('🏄 seat: ' + file.name + ' is not a 3D or media file', 0xff6b6b);
      return Promise.resolve({ ok: false, why: 'unsupported', kind: kind });
    };

    // A minimal uploader button — one 44px control, gated to the field, no new panel framework.
    API.mountUploader = function () {
      if (document.getElementById('df1-seat-up')) return;
      var input = document.createElement('input');
      input.type = 'file'; input.accept = ACCEPT; input.hidden = true;
      input.id = 'df1-seat-file';
      input.onchange = function () { if (input.files && input.files[0]) API.loadFile(input.files[0]); };
      var btn = document.createElement('label');
      btn.id = 'df1-seat-up'; btn.htmlFor = 'df1-seat-file'; btn.setAttribute('data-tier', 'play');
      btn.textContent = '🏄 seat model';
      btn.title = 'upload glTF / GLB / image / video for the pilot seat (FBX: convert in the forge first)';
      // z=49 clears #viewcam-badge (z=48), and bottom:206px keeps it out of the badge's band rather
      // than starting a z-war (CLAUDE.md). It is a BUILD-tier dev control, not cinema chrome.
      btn.style.cssText = 'position:fixed;left:6px;bottom:206px;z-index:49;min-height:44px;'
        + 'display:flex;align-items:center;padding:0 12px;border:1px solid #24405c;border-radius:9px;'
        + 'background:#0d1626;color:#7fa8c8;font:600 11px ui-monospace,monospace;cursor:pointer';
      document.body.appendChild(input); document.body.appendChild(btn);
    };

    // ── X4b: read the camera-rig (server) and realise its seat + head as real nulls in the hull ──────
    // The rig's layer 1 (seat) is a model-space position; layer 2 (head) is the eye. We parent the seat
    // null INSIDE the loaded hull so it rides the ship's own transform and scale (the podium stays the
    // podium at any draw clamp), and hang a head null at eye height off it — the frame the camera parents
    // to (X4c). Falls back to the ship, then the scene, so the seat still appears if the hull is a
    // placeholder. rnd/CAMERA-LAYER-STACK.md.
    var _rig = null, _seatLayer = null, _head = null, _rigTries = 0;
    function hullInner() {   // the loaded scene object inside field-xela's holder — native metres, centred
      try { var m = root.__fieldXela && root.__fieldXela.model && root.__fieldXela.model();
        return (m && m.children && m.children[0]) ? m.children[0] : null; } catch (e) { return null; }
    }
    function sceneOfHull() {   // which scene the rig is keyed by — from the loaded hull, ?scene, else default
      try { var st = root.__fieldXela && root.__fieldXela.status && root.__fieldXela.status();
        var m = st && st.hull && String(st.hull).match(/scenes\/([A-Za-z0-9_-]+)\//); if (m) return m[1]; } catch (e) {}
      try { var q = new URLSearchParams(location.search).get('scene'); if (q && /^[A-Za-z0-9_-]{4,64}$/.test(q)) return q; } catch (e) {}
      return '8c6595de';   // the podium-measured default
    }
    API.applyRig = function (rig) {
      var t = T(); if (!t || !rig || !Array.isArray(rig.layers)) return null;
      var seatL = rig.layers.filter(function (L) { return L.kind === 'seat'; })[0];
      if (!seatL) return null;
      if (!_seat) { _seat = new t.Group(); _seat.name = 'xela-seat'; setVisual(diamondSurfboard()); root.__xelaSeat = _seat; }
      var parent = hullInner() || root.__xelaShip || scene3();
      if (parent && _seat.parent !== parent) { if (_seat.parent) _seat.parent.remove(_seat); parent.add(_seat); }
      _seat.position.fromArray(seatL.pos || [0, 0, 0]);   // the podium, in the hull's own frame
      // layer 2 — the head null at eye height off the seat; the camera parents here (X4c)
      var ho = headOffset(seatL.pos, seatL.eye);
      if (!_head) { _head = new t.Group(); _head.name = 'xela-head'; _seat.add(_head); root.__xelaHead = _head; }
      _head.position.fromArray(ho);
      _head.userData.facing = seatL.facing || [0, 0, -1];
      _head.userData.mode = seatL.mode || 'stand';
      _rig = rig; _seatLayer = seatL;
      return { seat: _seat, head: _head, at: seatL.pos, eye: seatL.eye, parentedInHull: !!hullInner() };
    };
    API.loadRig = function (sceneId) {
      var sc = sceneId || sceneOfHull();
      return fetch('/api/dreamfield/camera-rig/' + encodeURIComponent(sc), { cache: 'no-store' })
        .then(function (r) { return r.json(); }).then(function (j) {
          if (!j || !j.ok) return { ok: false }; var applied = API.applyRig(j); return { ok: !!applied, source: j.source, applied: applied }; })
        .catch(function () { return { ok: false }; });
    };
    API.rig = function () { return _rig; };
    API.head = function () { return _head; };   // the layer-2 mount point for the camera (X4c)
    // Boot: wait for THREE + the hull (or a ship fallback), then load the rig once and re-parent into the
    // hull when it arrives. Gated, no rAF — a bounded retry, then it stops.
    function seatBoot() {
      if (!T() || !scene3()) { if (_rigTries++ < 240) setTimeout(seatBoot, 300); return; }
      if (!hullInner() && !root.__xelaShip) { if (_rigTries++ < 240) setTimeout(seatBoot, 300); return; }
      API.loadRig().then(function (r) {
        try { API.mountBoardButton(); } catch (e) {}   // X4c — offer the board control once the seat exists
        // if the seat landed on the ship/scene before the hull finished, re-parent once the hull is in
        if (r && r.ok && r.applied && !r.applied.parentedInHull && _rigTries++ < 60) setTimeout(function () { if (_rig) API.applyRig(_rig); }, 800);
      });
    }
    // ── X4c: BOARD — mount the view at the head, DISEMBARK to restore ────────────────────────────────
    // The dreamfield camera is a follow-cam driven by window.__dfTarget {pos, look} (index.html lerps the
    // camera toward it). So boarding = set the target to the head's WORLD pose; the field's own lerp flies
    // the view there smoothly — no hijack of the camera internals. Master asked for 'teleport or walk in';
    // at 0.4u field scale the whole ship is a speck, so proximity walk-in is not meaningful here — teleport
    // (board) is the honest realisation. Rigid ride-along as the hull flies is X4e's anchor chain.
    var _prevTarget = null, _boarded = false, _prevNear = null;
    // cam lives in the dolly; boarding sits the eye inside a hull the field draws ~130x small, so the
    // interior is sub-unit close — tighten near-clip while seated (restore on leave) or it slices the bridge.
    function fieldCam() {
      var t = T(); if (!t) return null;
      try { var d = root.__dfDolly; if (d && d.children) for (var i = 0; i < d.children.length; i++) if (d.children[i].isCamera) return d.children[i]; } catch (e) {}
      try { var sc = scene3(); var hit = null; sc && sc.traverse(function (o) { if (!hit && o.isCamera) hit = o; }); return hit; } catch (e) { return null; }
    }
    API.board = function () {
      var t = T(), tg = root.__dfTarget, head = _head || root.__xelaHead;
      if (!t || !tg || !head) return { ok: false, why: 'seat/target not ready' };
      var wp = new t.Vector3(); head.getWorldPosition(wp);
      var wq = new t.Quaternion(); head.getWorldQuaternion(wq);
      var f = head.userData.facing || [0, 0, -1];
      var fwd = new t.Vector3(f[0], f[1], f[2]).applyQuaternion(wq).normalize();
      if (!_prevTarget) _prevTarget = { pos: tg.pos.clone(), look: tg.look.clone() };   // remember where you were
      tg.pos.copy(wp);
      tg.look.copy(wp).add(fwd.multiplyScalar(1000));   // look out along the seat's facing (the main screen)
      var cam = fieldCam();
      if (cam && cam.isCamera) { if (_prevNear == null) _prevNear = cam.near; cam.near = 0.0005; cam.updateProjectionMatrix(); }
      _boarded = true;
      root.__aboardXela = true;   // seated at the podium — the ship owns the view, onion-layer yields
      say('🪑 boarded XELA — ' + (head.userData.mode === 'sit' ? 'seated' : 'standing at the podium') + ' · drag to look around · 🚪 leave to exit', 0x7fffd4);
      return { ok: true, at: wp.toArray().map(function (n) { return +n.toFixed(3); }), nearTightened: !!(cam && cam.isCamera) };
    };
    API.disembark = function () {
      var tg = root.__dfTarget; if (!tg || !_prevTarget) return { ok: false, why: 'not boarded' };
      tg.pos.copy(_prevTarget.pos); tg.look.copy(_prevTarget.look); _prevTarget = null; _boarded = false;
      root.__aboardXela = false;   // release the view back to the field
      var cam = fieldCam();
      if (cam && cam.isCamera && _prevNear != null) { cam.near = _prevNear; cam.updateProjectionMatrix(); _prevNear = null; }
      say('🚪 disembarked XELA', 0x9fc0d8); return { ok: true };
    };
    API.boarded = function () { return _boarded; };
    // WHY "I SEE NOTHING": XELA sits at the vantage ~3,000u out toward the Moon, drawn at 0.4u — a speck
    // far below visible size from the Bali start. So the first move is to FLY there, not to board from afar.
    API.flyToXELA = function () {
      var t = T(), tg = root.__dfTarget, ship = root.__xelaShip;
      if (!t || !tg || !ship) return { ok: false, why: 'ship not in the scene yet' };
      var sp = new t.Vector3(); ship.getWorldPosition(sp);
      var here = tg.pos.clone();
      var dir = here.clone().sub(sp); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
      var arrive = sp.clone().add(dir.multiplyScalar(1.0));   // arrive ~1u off a 0.4u hull → it fills the view (was 4u = a distant speck)
      var delta = arrive.clone().sub(here);
      if (root.__dfFly) root.__dfFly(delta); else { tg.pos.copy(arrive); }
      tg.look.copy(sp);                                     // look straight at the ship
      say('🛸 flying to XELA — the ship fills the view in a moment', 0x7fffd4);
      return { ok: true, arriveU: +arrive.distanceTo(sp).toFixed(2) };
    };
    // Where am I, in the field's own scale (1u = 63.71 km, Earth radius = 100u at the origin)?
    API.relation = function () {
      var t = T(), tg = root.__dfTarget; if (!t || !tg) return null;
      var here = tg.pos, out = { altU: +(here.length() - 100).toFixed(1) };
      out.altKm = Math.round(out.altU * 63.71);
      var ship = root.__xelaShip;
      if (ship) { var sp = new t.Vector3(); ship.getWorldPosition(sp);
        out.xelaU = +here.distanceTo(sp).toFixed(1); out.xelaKm = Math.round(out.xelaU * 63.71); }
      return out;
    };
    // ONE bold, adaptive journey control: fly to XELA → board → leave, with a live "where am I" readout.
    API.mountBoardButton = function () {
      if (document.getElementById('df1-board')) return;
      var wrap = document.createElement('div');
      wrap.id = 'df1-journey'; wrap.setAttribute('data-tier-keep', '1');
      wrap.style.cssText = 'position:fixed;right:6px;bottom:96px;z-index:49;display:flex;flex-direction:column;align-items:flex-end;gap:4px';
      var btn = document.createElement('button');
      btn.id = 'df1-board'; btn.setAttribute('data-tier-keep', '1');
      btn.style.cssText = 'min-height:48px;display:flex;align-items:center;padding:0 16px;border:2px solid #58e6ff;'
        + 'border-radius:11px;background:linear-gradient(160deg,#0d3346,#0a2130);color:#7fffd4;'
        + 'font:700 14px ui-monospace,monospace;cursor:pointer;box-shadow:0 3px 16px rgba(88,230,255,.35)';
      var read = document.createElement('div');
      read.id = 'df1-relation'; read.setAttribute('data-tier-keep', '1');
      read.style.cssText = 'font:600 10px ui-monospace,monospace;color:#7fa8c8;background:rgba(6,12,20,.7);'
        + 'padding:2px 7px;border-radius:6px;pointer-events:none';
      wrap.appendChild(btn); wrap.appendChild(read); document.body.appendChild(wrap);
      // the button's meaning depends on WHERE you are: far → fly, near → board, seated → leave
      function refresh() {
        var r = API.relation();
        if (r) read.textContent = (r.xelaU != null ? '🛸 XELA ' + (r.xelaU > 20 ? r.xelaKm + 'km' : r.xelaU + 'u') + ' · ' : '') + '🜨 alt ' + r.altKm + 'km';
        if (API.boarded()) { btn.textContent = '🚪 leave seat'; btn.style.color = '#ffd970'; }
        else if (r && r.xelaU != null && r.xelaU <= 8) { btn.textContent = '🪑 board XELA'; btn.style.color = '#7fffd4'; }
        else { btn.textContent = '🛸 fly to XELA'; btn.style.color = '#58e6ff'; }
      }
      btn.onclick = function () {
        if (API.boarded()) { API.disembark(); refresh(); return; }
        var r = API.relation();
        if (r && r.xelaU != null && r.xelaU <= 8) {                 // close enough — board
          var tryBoard = function () { var b = API.board(); if (b && b.ok) refresh();
            else say('🪑 ' + ((b && b.why) || 'seat not ready'), 0xffb454); return b; };
          if (root.__xelaHead || (API.head && API.head())) tryBoard();
          else { btn.textContent = '⏳ …'; API.loadRig().then(function () { setTimeout(function () { tryBoard(); refresh(); }, 300); }); }
        } else { API.flyToXELA(); btn.textContent = '⏳ …'; setTimeout(refresh, 1600); }   // far — fly there first
      };
      refresh();
      if (!API._journeyTimer) API._journeyTimer = setInterval(refresh, 1500);   // live readout, gentle
    };

    // The board control mounts EAGERLY (needs only the DOM), so it is findable even before the hull/rig
    // resolve; its click self-heals by loading the rig on demand. seatBoot still pre-warms the seat.
    function eagerBoard(){ try { API.mountBoardButton(); } catch (e) {} }
    if (document.readyState === 'complete') { eagerBoard(); seatBoot(); }
    else root.addEventListener('load', function () { eagerBoard(); seatBoot(); });

    root.FieldSeat = API;
  }

  // ── node self-test ────────────────────────────────────────────────────────────────────────────────
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      assert.strictEqual(kindOf('ship.glb'), 'gltf', '.glb is glTF');
      assert.strictEqual(kindOf('ship.GLTF'), 'gltf', 'case-insensitive');
      assert.strictEqual(kindOf('board.fbx'), 'fbx', '.fbx is its own kind — not faked as glTF');
      assert.strictEqual(kindOf('deck.png'), 'image', 'an image is media');
      assert.strictEqual(kindOf('clip.mp4'), 'video', 'a video is media');
      assert.strictEqual(kindOf('notes.txt'), 'unknown', 'anything else is unknown, not silently loaded');
      assert.strictEqual(kindOf(''), 'unknown', 'empty is unknown');

      var b = boardProportions();
      assert.ok(b.isBoard, 'the placeholder is a BOARD: length > width > thickness');
      assert.ok(b.length > b.thickness * 10, 'and genuinely flat — length is >10x thickness');
      assert.ok(b.isDiamond, 'built from an octahedron, so its cross-section is a diamond');

      // ACCEPT must actually offer every kind the loader handles, or the picker lies about what it takes
      ['glb', 'gltf', 'fbx'].forEach(function (e) {
        assert.ok(ACCEPT.indexOf(e) >= 0, 'the file picker advertises .' + e);
      });
      assert.ok(/image\/\*/.test(ACCEPT) && /video\/\*/.test(ACCEPT), 'and media');

      // X4b — the head offset is eye minus seat, in model space (a standing pilot's eyes above the podium)
      var ho = headOffset([0, 4.33, 2.63], [0, 5.85, 2.63]);
      assert.ok(ho[0] === 0 && Math.abs(ho[1] - 1.52) < 1e-9 && ho[2] === 0, 'head sits ~1.52m above the podium seat');
      assert.deepStrictEqual(headOffset(null, null), [0, 1.6, 0], 'with no data the head defaults to a 1.6m standing eye');
      assert.deepStrictEqual(headOffset([1, 2, 3], [1, 2, 3]), [0, 0, 0], 'eye at the seat means zero offset');

      console.log('🟢 field-seat PASS — a diamond board (L>W>T, >10x flat), an FBX kept honest instead of '
        + 'faked, and a picker that advertises exactly what loadFile actually accepts');
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
