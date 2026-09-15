/* mediawall.js — a shared, world-owned media wall (consistent reality + shareable media).
 * A fixed gallery surface in a scape that ANY dreamer can post an image to. Each post is a
 * room-object-sync kind:'wallitem' {id,wall,url,by} → peers see it + SF3 persists & replays it,
 * so the wall reconstitutes for late joiners. Layout is DETERMINISTIC: every client sorts the
 * items by id and drops them into the same grid slots, so the wall looks identical for everyone
 * regardless of who arrived when. Tap your own tile to remove it.
 *
 *   var wall = Mediawall.mount(THREE, { scene, scape, position, rotationY, selfId(), name, send, toast, camera() });
 *   wall.post(url) · wall.onObject(m) · wall.tapRay(rc) · wall.tapNDC(x,y,cam) · wall.group
 *
 * Pure helper gridCell is node-testable: `node mediawall.js`.
 */
(function (root) {
  'use strict';

  var COLS = 4, CW = 0.92, CH = 0.92, TILE = 0.84;   // grid: 4 wide, 0.92m cells, 0.84m tiles

  // pure: local (x,y) on the wall plane for the i-th tile (grid grows downward, centred horizontally)
  function gridCell(i, cols, cw, ch) {
    cols = cols || COLS; cw = cw || CW; ch = ch || CH;
    var col = i % cols, row = Math.floor(i / cols);
    return [ +((col - (cols - 1) / 2) * cw).toFixed(3), +(-row * ch).toFixed(3) ];
  }

  function mount(THREE, opts) {
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene, scape = opts.scape || '';
    var camGet = opts.camera || function () { return null; };
    var selfId = opts.selfId || function () { return null; };
    var myName = opts.name || 'a dreamer';
    var send = opts.send || function () {};
    var toast = opts.toast || function (m) { try { console.log('[mediawall]', m); } catch (e) {} };
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var items = {}, n = 0, seed = Math.random().toString(36).slice(2, 6);
    function mine() { return selfId() || seed; }

    var group = new THREE.Group(); group.name = 'mediawall';
    var pos = opts.position || [0, 2, -6]; group.position.set(pos[0], pos[1], pos[2]);
    group.rotation.y = opts.rotationY || 0; scene.add(group);
    // backing board + frame + title
    var board = new THREE.Mesh(new THREE.PlaneGeometry(COLS * CW + 0.3, 3.0), new THREE.MeshStandardMaterial({ color: 0x10151f, roughness: 0.9, metalness: 0.1 }));
    board.position.y = -0.6; group.add(board);
    var tilesGroup = new THREE.Group(); tilesGroup.position.set(0, 0.6, 0.03); group.add(tilesGroup);
    (function title() {
      var cv = document.createElement('canvas'); cv.width = 512; cv.height = 64; var x = cv.getContext('2d');
      x.fillStyle = '#9fe6ff'; x.font = 'bold 34px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🖼  SHARED MEDIA WALL', 256, 34);
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false })); s.scale.set(2.6, 0.33, 1); s.position.set(0, 1.15, 0.05); group.add(s);
    })();

    function relayout() {
      var ids = Object.keys(items).sort();               // deterministic order for EVERYONE
      for (var i = 0; i < ids.length; i++) {
        var it = items[ids[i]], c = gridCell(i, COLS, CW, CH);
        it.mesh.position.set(c[0], c[1], 0);
      }
    }
    function tileMat(url) {
      var mat = new THREE.MeshBasicMaterial({ color: 0x223044, side: THREE.DoubleSide });
      try {
        var ldr = new THREE.TextureLoader(); ldr.setCrossOrigin('anonymous');
        ldr.load(url, function (tex) { mat.map = tex; mat.color.setHex(0xffffff); mat.needsUpdate = true; },
          undefined, function () { /* CORS/404 -> keep the slate tile */ });
      } catch (e) {}
      return mat;
    }
    function build(od) {
      if (!od || !od.id || items[od.id]) return;
      var mesh = new THREE.Mesh(new THREE.PlaneGeometry(TILE, TILE), tileMat(od.url));
      mesh.userData = { wallitem: true, id: od.id, by: od.by || '' };
      tilesGroup.add(mesh); items[od.id] = { mesh: mesh, data: od }; relayout();
    }
    function remove(id) { var it = items[id]; if (!it) return; tilesGroup.remove(it.mesh); delete items[id]; relayout(); }

    function post(url) {
      url = (url == null ? '' : String(url)).trim(); if (!url) return;
      if (url.length > 900) { toast('that URL is too long'); return; }
      var od = { id: 'wall-' + mine() + '-' + (++n), kind: 'wallitem', wall: scape, url: url, by: myName };
      build(od); try { send('add', od); } catch (e) {}
      if (root.Chime) root.Chime.ping(); toast('🖼 posted to the shared wall');
    }
    // upload an image straight from the device -> /uploads/<file> (same-origin, no CORS taint) -> post it
    function postFile() {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        if (f.size > 20 * 1024 * 1024) { toast('image too big (max 20MB)'); return; }
        toast('🖼 uploading ' + f.name + '…');
        var rd = new FileReader();
        rd.onload = function () {
          var b64 = String(rd.result).split(',')[1] || '';
          fetch('/api/public/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, mime: f.type || 'image/png', dataBase64: b64 }) })
            .then(function (r) { return r.json(); })
            .then(function (j) { if (j && j.url) post(j.url); else toast('upload failed: ' + ((j && j.error) || '?')); })
            .catch(function () { toast('upload failed'); });
        };
        rd.onerror = function () { toast('read failed'); };
        rd.readAsDataURL(f);
      };
      inp.click();
    }
    // one affordance: paste a URL, or leave blank to upload from your device
    function postPrompt() {
      var u = prompt('🖼 image URL to post on the shared wall — or leave blank to upload from your device:');
      if (u === null) return;                 // cancelled
      u = u.trim(); if (u) { post(u); return; }
      postFile();
    }

    function pick(raycaster) {
      var meshes = []; for (var k in items) meshes.push(items[k].mesh);
      var hit = raycaster.intersectObjects(meshes, false);
      for (var i = 0; i < hit.length; i++) { var o = hit[i].object; if (o.userData && o.userData.wallitem) return o.userData; }
      return null;
    }
    function tapRay(raycaster) {
      var u = pick(raycaster); if (!u) return false;
      if (u.by && u.by !== myName) { toast('🖼 ' + u.by + '’s post — only they can remove it'); return true; }
      remove(u.id); try { send('remove', { wall: scape, kind: 'wallitem', id: u.id }); } catch (e) {}
      toast('🗑 removed your post'); return true;
    }
    function tapNDC(xv, yv, cam) { cam = cam || camGet(); if (!cam) return false; var r = new THREE.Raycaster(); r.setFromCamera({ x: xv, y: yv }, cam); return tapRay(r); }

    function onObject(m) {
      if (!m || !m.objectData || m.objectData.kind !== 'wallitem') return false;
      var od = m.objectData; if (od.wall && od.wall !== scape) return true;
      if (m.action === 'add') build(od);
      else if (m.action === 'remove' || m.action === 'delete') remove(od.id);
      return true;
    }

    return { post: post, postFile: postFile, postPrompt: postPrompt, onObject: onObject, tapRay: tapRay, tapNDC: tapNDC,
      count: function () { var c = 0; for (var i in items) c++; return c; }, group: group };
  }

  var API = { mount: mount, gridCell: gridCell, COLS: COLS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Mediawall = API;

  // ── self-test (node): `node mediawall.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.deepStrictEqual(gridCell(0, 4, 1, 1), [-1.5, 0]);   // first cell, top-left of a 4-wide row
    assert.deepStrictEqual(gridCell(3, 4, 1, 1), [1.5, 0]);    // last of row 0, top-right
    assert.deepStrictEqual(gridCell(4, 4, 1, 1), [-1.5, -1]);  // wraps to row 1
    assert.strictEqual(gridCell(7, 4, 1, 1)[1], -1);           // still row 1
    assert.strictEqual(typeof mount({}), 'object');            // headless -> null
    console.log('mediawall self-test: 5/5 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
