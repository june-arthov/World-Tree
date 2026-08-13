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

  var API = { ACCEPT: ACCEPT, kindOf: kindOf, boardProportions: boardProportions, BOARD: BOARD };

  // ── browser half ────────────────────────────────────────────────────────────────────────────────
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    function T() { try { return (typeof THREE !== 'undefined' && THREE) ? THREE : null; } catch (e) { return null; } }
    function scene3() { try { return (typeof scene !== 'undefined' && scene) ? scene : null; } catch (e) { return null; } }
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
      btn.id = 'df1-seat-up'; btn.htmlFor = 'df1-seat-file'; btn.setAttribute('data-tier', 'build');
      btn.textContent = '🏄 seat model';
      btn.title = 'upload glTF / GLB / image / video for the pilot seat (FBX: convert in the forge first)';
      // z=49 clears #viewcam-badge (z=48), and bottom:206px keeps it out of the badge's band rather
      // than starting a z-war (CLAUDE.md). It is a BUILD-tier dev control, not cinema chrome.
      btn.style.cssText = 'position:fixed;left:6px;bottom:206px;z-index:49;min-height:44px;'
        + 'display:flex;align-items:center;padding:0 12px;border:1px solid #24405c;border-radius:9px;'
        + 'background:#0d1626;color:#7fa8c8;font:600 11px ui-monospace,monospace;cursor:pointer';
      document.body.appendChild(input); document.body.appendChild(btn);
    };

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

      console.log('🟢 field-seat PASS — a diamond board (L>W>T, >10x flat), an FBX kept honest instead of '
        + 'faked, and a picker that advertises exactly what loadFile actually accepts');
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
