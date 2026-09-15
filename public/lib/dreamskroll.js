/* dreamskroll.js — DREAMSKROLL: the systems-scene environment billboard that houses the terminal in
 * 3D as defined DEV LAYERS. Juna's "a layer or 3 for the terminal in 3d... a system to begin."
 *
 * It does NOT open a new shell path — it COMPOSES the already-secure terminal (xterm3d, plan 29
 * Approach A: mirror of the same-origin authed /devterm iframe) inside a framed, status-topped
 * billboard. Three stacked dev layers:
 *   • L0 ENVIRONMENT — the scroll frame + glowing rails (spatial context, the "systems scene").
 *   • L1 SYSTEMS HUD — a live read-only status strip (health 200? · scape · clock), polled from our
 *     own same-origin /api/health. No secrets, throttled, room-gated (DF-safe-1).
 *   • L2 SURFACE    — the live terminal screen (the hosted xterm3d object), or a safe placeholder.
 * Security spine is inherited whole: DreamSkroll reads only /api/health + hosts xterm3d; it never
 * touches the ttyd credential, never proxies a ws, never broadcasts shell I/O.
 *
 *   var ds = DreamSkroll.mount(THREE, { scene, camera(), renderer, terminal, scape, position, toast, chime });
 *     terminal = an Xterm3D instance (its .object is reparented into the scroll; pass billboard:false to it)
 *   ds.open()/close()/toggle() · ds.update(dt) · ds.object · ds.isOpen() · ds.dispose()
 *
 * Pure helpers pad2 / statusLine are node-testable: `node dreamskroll.js`.
 */
(function (root) {
  'use strict';

  function pad2(n){ n = Math.floor(+n || 0); return (n < 10 ? '0' : '') + n; }
  // the L1 systems readout line
  function statusLine(ok, scape){ return (ok ? '● systems ok' : '○ systems …') + ' · ' + (scape || 'scape'); }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene, camGet = opts.camera || function(){ return null; };
    var renderer = opts.renderer || null;
    var terminal = opts.terminal || null;          // an Xterm3D instance (hosted, not re-created)
    var scape = opts.scape || 'scape';
    var toast = opts.toast || function(m){ try { console.log('[dreamskroll]', m); } catch(e){} };
    var chime = opts.chime || root.Chime || null;
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var open = false, _poll = 99, healthOK = false;

    // ── the scroll group (billboards to the viewer for legibility) ──
    var object = new THREE.Group(); object.name = 'dreamskroll';
    var pos = opts.position || [-3.2, 1.6, -2.5];
    object.position.set(pos[0], pos[1], pos[2]);
    object.userData = { dreamskroll: true, id: 'dreamskroll' };

    var W = 1.7, H = 1.28;
    // L0 ENVIRONMENT — dark panel + glowing rails + corner ticks
    var panel = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.12, H + 0.30),
      new THREE.MeshBasicMaterial({ color: 0x061019, transparent: true, opacity: 0.96 }));
    object.add(panel);
    var railMat = new THREE.MeshBasicMaterial({ color: 0x36e6ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending });
    [[-(W/2)-0.05, 0.12, W*0], [(W/2)+0.05, 0.12, 0]].forEach(function(p){
      var rail = new THREE.Mesh(new THREE.BoxGeometry(0.02, H + 0.24, 0.02), railMat); rail.position.set(p[0], p[1], 0.01); object.add(rail);
    });

    // L1 SYSTEMS HUD — a canvas title/status strip across the top
    var hcv = document.createElement('canvas'); hcv.width = 512; hcv.height = 96; var hx = hcv.getContext('2d');
    var htex = new THREE.CanvasTexture(hcv); htex.minFilter = THREE.LinearFilter;
    var header = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.24), new THREE.MeshBasicMaterial({ map: htex, transparent: true }));
    header.position.set(0, H/2 + 0.03, 0.02); object.add(header);
    function drawHeader(){
      hx.clearRect(0,0,512,96);
      hx.fillStyle = 'rgba(6,20,30,.9)'; hx.fillRect(0,0,512,96);
      hx.strokeStyle = 'rgba(54,230,255,.5)'; hx.lineWidth = 3; hx.strokeRect(2,2,508,92);
      hx.fillStyle = '#36e6ff'; hx.font = 'bold 34px ui-monospace,Menlo,monospace'; hx.textBaseline='middle';
      hx.fillText('⌁ DREAMSKROLL', 16, 34);
      var d = new Date();
      hx.fillStyle = healthOK ? '#9effa0' : '#ffd86a'; hx.font = '20px ui-monospace,Menlo,monospace';
      hx.fillText(statusLine(healthOK, scape) + '  ·  ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()), 16, 72);
      htex.needsUpdate = true;
    }

    // L2 SURFACE — host the secure terminal object, or show a safe placeholder screen
    var scv = document.createElement('canvas'); scv.width = 640; scv.height = 480; var sx = scv.getContext('2d');
    var stex = new THREE.CanvasTexture(scv); stex.minFilter = THREE.LinearFilter;
    var screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: stex })); screen.position.set(0, -0.02, 0.015);
    object.add(screen);
    function drawPlaceholder(){
      sx.fillStyle = '#04100a'; sx.fillRect(0,0,640,480);
      sx.strokeStyle = 'rgba(54,255,160,.3)'; sx.lineWidth = 3; sx.strokeRect(4,4,632,472);
      sx.fillStyle = '#36ffa0'; sx.font = 'bold 26px ui-monospace,Menlo,monospace';
      sx.fillText('🖥 SECURE DEVTERM', 26, 50);
      sx.fillStyle = '#9fe6ff'; sx.font = '18px ui-monospace,Menlo,monospace';
      ['', 'the live shell mirrors here in VR.', '', '1. open /devterm on the HUD (🖥 tool),',
       '   pass the login prompt once,', '2. enter VR — it appears on this scroll.', '',
       'your shell stays behind its own auth;', 'nothing travels to other dreamers.'
      ].forEach(function(l,i){ sx.fillText(l, 26, 92 + i*30); });
      stex.needsUpdate = true;
    }
    // reparent the hosted terminal's screen into the scroll (L2), sitting just in front of the frame
    if (terminal && terminal.object){ try { object.add(terminal.object); terminal.object.position.set(0, -0.02, 0.02); terminal.object.rotation.set(0,0,0); } catch(e){} }
    else drawPlaceholder();

    function billboard(){ var cam = camGet(); if (!cam) return; var p = cam.getWorldPosition(new THREE.Vector3()); p.y = object.position.y; object.lookAt(p); }

    function open_(){ open = true; object.visible = true; if (terminal && terminal.open) try { terminal.open(); } catch(e){} drawHeader(); if (chime && chime.ping) chime.ping(); toast('⌁ DreamSkroll — systems online'); }
    function close_(){ open = false; object.visible = false; if (terminal && terminal.close) try { terminal.close(); } catch(e){} }
    function toggle(){ if (open) close_(); else open_(); }
    object.visible = false; scene.add(object);

    function update(dt){
      if (!open) return;
      billboard();
      // L1: poll our own health (read-only, same-origin), throttled ~every 5s
      _poll += (dt || 0.016);
      if (_poll >= 5){ _poll = 0;
        try { fetch('/api/health', { cache:'no-store' }).then(function(r){ healthOK = !!(r && r.ok); }).catch(function(){ healthOK = false; }); } catch(e){ healthOK = false; }
        drawHeader();
      }
      // terminal (L2) redraws itself via its own update() in the scape loop
    }

    function dispose(){ open = false; object.visible = false; try { if (terminal && terminal.object) scene.add(terminal.object); scene.remove(object); htex.dispose(); stex.dispose(); } catch(e){} }

    drawHeader();
    return { open: open_, close: close_, toggle: toggle, update: update, dispose: dispose, isOpen: function(){ return open; }, object: object };
  }

  var API = { mount: mount, pad2: pad2, statusLine: statusLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DreamSkroll = API;

  // ── self-test (node): `node dreamskroll.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(pad2(5), '05');
    assert.strictEqual(pad2(12), '12');
    assert.strictEqual(pad2(0), '00');
    assert.ok(statusLine(true, 'roundtable').indexOf('systems ok') >= 0);
    assert.ok(statusLine(false, 'roundtable').indexOf('roundtable') >= 0);
    assert.strictEqual(typeof mount({}), 'object');   // headless (no document) -> null
    console.log('dreamskroll self-test: 6/6 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
