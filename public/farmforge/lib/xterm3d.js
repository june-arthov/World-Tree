/* xterm3d.js — TL2 of plan 28, built to the plan 29 security review (Approach A, GO'd).
 * A LIVE, typing terminal as a 3D surface INSIDE immersive VR — without weakening the root shell.
 *
 * Why this shape (the security spine, do not "simplify" it away):
 *   /devterm is ttyd = a writable ROOT shell behind its OWN http basic-auth. In VR, CSS3D (TL1)
 *   can't render and the iframe can't enter the headset. So we MIRROR the SAME-ORIGIN, already-
 *   authenticated /devterm iframe into our own canvas and forward keystrokes into it:
 *     • The iframe authenticates via ttyd basic-auth EXACTLY as today — the browser shows the
 *       native auth prompt (do it on flatscreen before entering VR); we NEVER see/handle the cred.
 *     • We read only our own same-origin DOM/JS: window.term (the xterm Terminal ttyd exposes) and
 *       its text buffer. We never open a shell ws, never proxy it, never touch the credential.
 *     • Input goes through the iframe's OWN authed ws via window.term.input() — we forward keys, we
 *       do not connect a shell ourselves.
 *     • LOCAL-ONLY: the terminal texture renders on THIS client. Shell pixels/keystrokes NEVER
 *       travel the multiplayer WS — only the console ANCHOR position syncs (termconsole, already).
 *   Robustness: we read the BUFFER (text) rather than drawImage the canvas, so it works whatever
 *   renderer ttyd uses (a webgl canvas can read back blank). If window.term isn't reachable
 *   (cross-origin / not yet authed / not loaded) we SAFE-DEGRADE: a "open it on your HUD" face, no
 *   shell exposure — VR keeps the existing dom-overlay /devterm that already works.
 *
 *   var t3 = Xterm3D.mount(THREE, { scene, camera(), renderer, iframe:function(){...}, position, toast });
 *   t3.open()/close()/toggle() · t3.key(seq) · t3.update() · t3.isOpen() · t3.object · t3.dispose()
 *
 * Pure helpers cellChar / fitCols are node-testable: `node xterm3d.js`.
 */
(function (root) {
  'use strict';

  // sanitise one cell's chars for drawing (control chars / empty -> space)
  function cellChar(ch){ if (ch == null || ch === '') return ' '; var c = String(ch).charCodeAt(0); if (c < 32 || c === 127) return ' '; return String(ch); }
  // how many monospace columns of width charPx fit in canvasW
  function fitCols(canvasW, charPx){ canvasW = canvasW || 1; charPx = charPx || 1; return Math.max(1, Math.floor(canvasW / charPx)); }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene;
    var camGet = opts.camera || function(){ return null; };
    var renderer = opts.renderer || null;          // for renderer.xr.isPresenting
    var iframeGet = opts.iframe || function(){ return null; };
    var doBillboard = opts.billboard !== false;    // DreamSkroll hosts the object in its own frame -> pass false
    var toast = opts.toast || function(m){ try { console.log('[xterm3d]', m); } catch(e){} };
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var open = false, _t = 0, _last = 0, degraded = false;
    var COLS_MAX = 100, ROWS_MAX = 30, CHAR = 12, LINEH = 18, PADX = 10, PADY = 8;
    var CW = PADX*2 + COLS_MAX*CHAR, CH = PADY*2 + ROWS_MAX*LINEH;

    var cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
    var x = cv.getContext('2d');
    var tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter;

    // the 3D screen (own mesh; sits at the anchor, billboards to the viewer for legibility)
    var object = new THREE.Group(); object.name = 'xterm3d';
    var pos = opts.position || [0, 1.5, -1.6];
    object.position.set(pos[0], pos[1], pos[2]);
    var aspect = CH / CW, W = 1.4, H = W * aspect;
    var frame = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.06, H + 0.06), new THREE.MeshBasicMaterial({ color: 0x05140d }));
    var screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex })); screen.position.z = 0.01;
    object.add(frame); object.add(screen);
    object.visible = false; scene.add(object);

    // reach the SAME-ORIGIN xterm Terminal the iframe exposes as window.term.
    // cross-origin access throws -> caught -> null -> safe degrade. We never touch creds here.
    function term(){ try { var f = iframeGet(); var w = f && f.contentWindow; return (w && w.term && w.term.buffer) ? w.term : null; } catch (e){ return null; } }
    // deep-dive diagnostic: WHY is the mirror blank? (turned into an in-headset message)
    function termState(){ try { var f = iframeGet(); if (!f) return 'no iframe element yet'; if (!f.contentWindow) return 'iframe not loaded'; var w = f.contentWindow; if (!w.term) return 'ttyd not ready — open /devterm on desktop + log in, then re-enter VR'; if (!w.term.buffer) return 'terminal has no buffer yet — give it a moment'; return 'ok'; } catch (e){ return 'cross-origin blocked: ' + String(e.message || e).slice(0, 48); } }

    function drawDegraded(msg){
      x.fillStyle = '#04100a'; x.fillRect(0,0,CW,CH);
      x.strokeStyle = 'rgba(54,255,160,.3)'; x.lineWidth = 3; x.strokeRect(3,3,CW-6,CH-6);
      x.fillStyle = '#36ffa0'; x.font = 'bold 22px ui-monospace,Menlo,monospace';
      x.fillText('🖥 XIBUDOJO · DEVTERM (VR)', PADX+6, 40);
      x.fillStyle = '#9fe6ff'; x.font = '16px ui-monospace,Menlo,monospace';
      var lines = (msg || [
        'terminal not reachable in VR yet.',
        '',
        '1. open /devterm on the flatscreen first',
        '   (🖥 tool) and pass the login prompt,',
        '2. then enter VR — it mirrors here, live.',
        '',
        'your shell stays behind its own auth;',
        'nothing is sent to other dreamers.'
      ]);
      for (var i=0;i<lines.length;i++){ x.fillText(lines[i], PADX+6, 78 + i*LINEH*1.3); }
      tex.needsUpdate = true;
    }

    function drawBuffer(t){
      var buf = t.buffer.active;
      var rows = Math.min(ROWS_MAX, t.rows || ROWS_MAX);
      var cols = Math.min(COLS_MAX, t.cols || COLS_MAX);
      x.fillStyle = '#04100a'; x.fillRect(0,0,CW,CH);
      x.strokeStyle = 'rgba(54,255,160,.25)'; x.lineWidth = 2; x.strokeRect(2,2,CW-4,CH-4);
      x.font = CHAR + 'px ui-monospace,Menlo,Consolas,monospace'; x.textBaseline = 'top';
      var top = buf.viewportY || 0;
      for (var r = 0; r < rows; r++){
        var line = buf.getLine(top + r); if (!line) continue;
        var y = PADY + r*LINEH;
        for (var c = 0; c < cols; c++){
          var cell = line.getCell(c); if (!cell) continue;
          var ch = cellChar(cell.getChars && cell.getChars());
          if (ch === ' ') continue;
          // monochrome green-on-black (honest, renderer-independent); brighten non-default fg
          var dim = (cell.isFgDefault && cell.isFgDefault());
          x.fillStyle = dim ? '#36ffa0' : '#aaffd0';
          x.fillText(ch, PADX + c*CHAR, y);
        }
      }
      // cursor block
      if (!t.options || t.options.cursorBlink !== false){
        var cxp = PADX + (buf.cursorX||0)*CHAR, cyp = PADY + (buf.cursorY||0)*LINEH;
        x.fillStyle = 'rgba(54,255,160,.7)'; x.fillRect(cxp, cyp, CHAR, LINEH-2);
      }
      tex.needsUpdate = true;
    }

    function render(){
      var t = term();
      if (!t){ drawDegraded([ '🖥 DEVTERM (VR) — not live yet', '', 'reason: ' + termState(), '', 'fix: open /devterm on the flatscreen,', 'pass the login, then re-enter VR —', 'it mirrors here, live + private.' ]); degraded = true; return; }
      degraded = false;
      try { drawBuffer(t); } catch (e){ drawDegraded(['terminal read error — using HUD fallback', String(e.message||e).slice(0,60)]); }
    }

    function billboard(){
      var cam = camGet(); if (!cam) return;
      var p = cam.getWorldPosition(new THREE.Vector3());
      p.y = object.position.y; object.lookAt(p);
    }

    function ensureLoaded(){
      // NEVER load the shell iframe while in immersive VR — ttyd's HTTP basic-auth prompt can't render in
      // a headset session and FREEZES/crashes it. Only load on flatscreen (auth prompt shows normally);
      // in VR we mirror an iframe that was already authed on flatscreen, else safe-degrade to the notice.
      if (renderer && renderer.xr && renderer.xr.isPresenting) return;
      try { var f = iframeGet(); if (f && !f.src){ f.src = '/devterm/'; } } catch (e){}
    }

    function open_(){ ensureLoaded(); open = true; object.visible = true; degraded = false; render(); if (root.Chime) root.Chime.ping(); toast('🖥 live terminal in VR'); }
    function close_(){ open = false; object.visible = false; }
    function toggle(){ if (open) close_(); else open_(); }

    // forward one key sequence to the SAME shell the iframe is authed to (its own ws carries it).
    function key(seq){
      var t = term(); if (!t || !t.input){ toast('terminal not open — load it on the HUD first'); return false; }
      if (seq === 'space') seq = ' ';
      try { t.input(seq, true); return true; } catch (e){ return false; }
    }

    function update(){
      if (!open) return;
      // only a live, render-worthy surface while actually in the headset; flatscreen uses TL1 (CSS3D)
      if (!(renderer && renderer.xr && renderer.xr.isPresenting)){ object.visible = false; return; }
      object.visible = true;
      if (doBillboard) billboard();   // when hosted in DreamSkroll, the scroll billboards instead
      _t += 1; if (_t - _last >= 7){ _last = _t; render(); }   // ~8 fps redraw (loop ~60fps)
    }

    function dispose(){ open = false; object.visible = false; try { scene.remove(object); tex.dispose(); screen.material.dispose(); frame.material.dispose(); screen.geometry.dispose(); frame.geometry.dispose(); } catch(e){} }

    return { open: open_, close: close_, toggle: toggle, key: key, update: update, dispose: dispose,
      isOpen: function(){ return open; }, object: object };
  }

  var API = { mount: mount, cellChar: cellChar, fitCols: fitCols };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Xterm3D = API;

  // ── self-test (node): `node xterm3d.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(cellChar('a'), 'a');
    assert.strictEqual(cellChar(''), ' ');
    assert.strictEqual(cellChar(null), ' ');
    assert.strictEqual(cellChar('\x07'), ' ');       // control char -> space
    assert.strictEqual(cellChar('\x7f'), ' ');       // DEL -> space
    assert.strictEqual(fitCols(1210, 12), 100);
    assert.strictEqual(fitCols(0, 12), 1);            // never zero cols
    assert.strictEqual(typeof mount({}), 'object');   // headless (no document) -> null (typeof null === 'object')
    console.log('xterm3d self-test: 8/8 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
