/* sharedterm.js — the SHARED real-time terminal in the 3D room (plan 52 S1). ONE host reads its authed
 * /devterm xterm buffer and BROADCASTS the text over the room WS; every peer renders the SAME screen on a
 * 3D panel with NO local iframe (so viewers need no auth and can't hit the freeze). "we all see it together."
 *
 * KING-AUTHORIZED root share, bounded: host must be an AUTHED owner (server gates kind:'sharedterm' to
 * non-guests + stamps the sender IP/name for dev-team awareness); viewers are READ-ONLY; room-scoped;
 * only rendered TEXT crosses the wire — never credentials. Host types on flatscreen /devterm as today.
 *
 *   var st = SharedTerm.mount(THREE, { scene, pointer, camera, renderer, send, sourceTerm, name });
 *   st.setHost(b) · st.onObject(objectData) · st.update() · st.object · st.isHosting()
 *
 * Pure helpers readBuffer / packRows are node-testable: `node sharedterm.js`.
 */
(function (root) {
  'use strict';

  var ROWS = 24, COLS = 80;
  // read an xterm.js Terminal buffer into plain rows + cursor (renderer-independent). term may be null.
  function readBuffer(term, rows, cols) {
    rows = rows || ROWS; cols = cols || COLS;
    var out = { rows: [], cursor: { x: 0, y: 0 } };
    if (!term || !term.buffer || !term.buffer.active) return out;
    var buf = term.buffer.active, top = buf.viewportY || 0;
    var R = Math.min(rows, term.rows || rows), C = Math.min(cols, term.cols || cols);
    for (var r = 0; r < R; r++) {
      var line = buf.getLine(top + r), s = '';
      if (line) { for (var c = 0; c < C; c++) { var cell = line.getCell(c); var ch = cell && cell.getChars && cell.getChars(); s += (ch && ch.length) ? ch : ' '; } }
      out.rows.push(s.replace(/\s+$/, ''));   // trim trailing space to shrink the payload
    }
    out.cursor = { x: buf.cursorX || 0, y: buf.cursorY || 0 };
    return out;
  }
  // clamp/cap a rows array for the wire (bounded payload)
  function packRows(rows, maxRows, maxLen) {
    maxRows = maxRows || ROWS; maxLen = maxLen || COLS;
    return (rows || []).slice(-maxRows).map(function (s) { return String(s == null ? '' : s).slice(0, maxLen); });
  }

  if (typeof document === 'undefined') {
    var API0 = { readBuffer: readBuffer, packRows: packRows };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.deepStrictEqual(readBuffer(null).rows, []);
      var fakeCell = function (ch) { return { getChars: function () { return ch; } }; };
      var fakeLine = function (str) { return { getCell: function (c) { return fakeCell(str[c] || ' '); } }; };
      var term = { rows: 2, cols: 5, buffer: { active: { viewportY: 0, cursorX: 2, cursorY: 1, getLine: function (i) { return fakeLine(i === 0 ? 'hi   ' : 'yo   '); } } } };
      var rb = readBuffer(term, 2, 5);
      assert.deepStrictEqual(rb.rows, ['hi', 'yo']);           // trailing spaces trimmed
      assert.deepStrictEqual(rb.cursor, { x: 2, y: 1 });
      assert.deepStrictEqual(packRows(['a', 'bb', 'ccc'], 2, 2), ['bb', 'cc']);   // last 2 rows, clamped to 2 chars
      console.log('sharedterm self-test: 4/4 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {}; THREE = THREE || root.THREE;
    var scene = opts.scene, pointer = opts.pointer, camGet = opts.camera || function () { return null; };
    var send = opts.send || function () {}, sourceTerm = opts.sourceTerm || function () { return null; };
    var toast = opts.toast || function () {};
    if (!THREE || !scene) return null;

    var CW = 900, CH = 460, PADX = 12, PADY = 10, CHAR = 10.6, LINEH = 18;
    var cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
    var x = cv.getContext('2d');
    var tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter;
    var group = new THREE.Group(); group.name = 'sharedterm'; group.visible = false;
    var aspect = CH / CW, W = 1.6, H = W * aspect;
    var frame = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.05, H + 0.09), new THREE.MeshBasicMaterial({ color: 0x04120b }));
    var screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex })); screen.position.z = 0.01;
    var barCv = document.createElement('canvas'); barCv.width = 512; barCv.height = 48; var bx = barCv.getContext('2d');
    var barTex = new THREE.CanvasTexture(barCv);
    var bar = new THREE.Mesh(new THREE.PlaneGeometry(W, H * 0.09), new THREE.MeshBasicMaterial({ map: barTex, transparent: true })); bar.position.set(0, H / 2 + H * 0.05, 0.01);
    group.add(frame); group.add(screen); group.add(bar); scene.add(group);

    var state = { rows: [], cursor: { x: 0, y: 0 } }, hosting = false, driver = '', _t = 0, _last = 0;

    function drawBar() {
      bx.clearRect(0, 0, 512, 48); bx.fillStyle = 'rgba(6,20,12,.95)'; bx.fillRect(0, 0, 512, 48);
      bx.fillStyle = '#36ffa0'; bx.font = 'bold 22px ui-monospace,monospace'; bx.textBaseline = 'middle';
      bx.fillText('🖥 SHARED DEVTERM' + (driver ? '  ·  driven by ' + driver : '') + (hosting ? '  · YOU (host)' : '  · watching'), 14, 26);
      barTex.needsUpdate = true;
    }
    function draw() {
      x.fillStyle = '#04120b'; x.fillRect(0, 0, CW, CH);
      x.strokeStyle = 'rgba(54,255,160,.25)'; x.lineWidth = 2; x.strokeRect(2, 2, CW - 4, CH - 4);
      x.font = CHAR + 'px ui-monospace,Menlo,Consolas,monospace'; x.textBaseline = 'top'; x.fillStyle = '#8effc6';
      for (var r = 0; r < state.rows.length; r++) x.fillText(state.rows[r] || '', PADX, PADY + r * LINEH);
      var cx = PADX + (state.cursor.x || 0) * CHAR, cy = PADY + (state.cursor.y || 0) * LINEH;
      x.fillStyle = 'rgba(54,255,160,.6)'; x.fillRect(cx, cy, CHAR, LINEH - 2);
      tex.needsUpdate = true;
    }

    function placeInFront() { var cam = camGet(); if (!cam) return; var cp = cam.getWorldPosition(new THREE.Vector3()); var d = cam.getWorldDirection(new THREE.Vector3()); d.y = 0; if (d.lengthSq() < 1e-4) d.set(0, 0, -1); d.normalize(); group.position.set(cp.x + d.x * 1.5, cp.y + 0.05, cp.z + d.z * 1.5); group.lookAt(cp.x, cp.y + 0.05, cp.z); }

    function show() { group.visible = true; placeInFront(); drawBar(); draw(); if (pointer && pointer.register) pointer.register(screen, { onSelect: function () {}, onHover: function (on) { screen.material.opacity = on ? 1 : 1; } }); }
    function hide() { group.visible = false; if (pointer && pointer.unregister) pointer.unregister(screen); }

    function setHost(b) {
      hosting = !!b;
      if (hosting) { var t = sourceTerm(); if (!t) { toast('open /devterm on desktop first, then share'); hosting = false; return false; } driver = opts.name || 'host'; show(); toast('📡 sharing the terminal to the room'); }
      else { send({ kind: 'sharedterm', stop: true }); }
      drawBar(); return hosting;
    }
    // a peer's broadcast arrives here (from the room-object-sync 'env'-style channel)
    function onObject(od) {
      if (!od || od.kind !== 'sharedterm') return false;
      if (od.stop) { hide(); return true; }
      state.rows = od.rows || []; state.cursor = od.cursor || { x: 0, y: 0 }; driver = od.from || 'host';
      if (!group.visible) show();
      drawBar(); draw(); return true;
    }
    function update() {
      if (hosting) {
        _t++; if (_t - _last >= 10) {   // ~6fps broadcast
          _last = _t; var t = sourceTerm(); if (!t) return;
          var rb = readBuffer(t, ROWS, COLS); state.rows = rb.rows; state.cursor = rb.cursor; draw();
          send({ kind: 'sharedterm', id: 'sharedterm-room', rows: packRows(rb.rows, ROWS, COLS), cursor: rb.cursor, from: (opts.name || 'host') });
        }
        var cam = camGet(); if (cam && group.visible) group.lookAt(cam.getWorldPosition(new THREE.Vector3()).setY(group.position.y));
      }
    }

    return { setHost: setHost, onObject: onObject, update: update, show: show, hide: hide, object: group, isHosting: function () { return hosting; }, readBuffer: readBuffer };
  }

  var API = { mount: mount, readBuffer: readBuffer, packRows: packRows };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SharedTerm = API;
})(typeof window !== 'undefined' ? window : globalThis);
