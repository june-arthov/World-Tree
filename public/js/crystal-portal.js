// crystal-portal.js — in-scene Crystal Diode portal (POEM step B: "upgrade both").
// A real crystal object lives IN the room scene (the merge flavor, downscaled so it
// is perf-safe in multiplayer) AND acts as a portal: click the crystal in 3D, or the
// dock button, to open the full 4096-diode crystal-diode.html in a sandboxed
// full-screen iframe. The standalone app keeps its OWN renderer/loop/keyboard inside
// the iframe — zero conflict with the room renderer.
//
// Safety (per CLAUDE.md):
//   - engine globals accessed via guarded helpers (never null.traverse()).
//   - UI gated to body.room-open (CSS gate in index.html for #crystal-portal-btn/-overlay).
//   - ONE well-gated rAF doing trivial work; returns instantly when not in-room.
//   - crystal parts are named "jelly-*" so app.js saveRoomScene() skips them -> no
//     duplication if the user hits Save.
//   - fully reversible: window._crystalPortal.off().
(function () {
  'use strict';

  var SCAPES = ['devroom'];                              // rooms that get the crystal (extend freely)
  var SRC = '/scape/tetrahexel/crystal-diode.html?v=live';
  var GROUP_NAME = 'jelly-crystal-portal';
  var group = null, raf = 0, overlay = null, ray = null, ndc = null;

  // ---- guarded global accessors (bindings are top-level `let` in app.js, not on window) ----
  function scene() { try { return (typeof builderScene !== 'undefined' && builderScene) ? builderScene : (window.builderScene || null); } catch (e) { return window.builderScene || null; } }
  function cam()   { try { return (typeof builderCamera !== 'undefined' && builderCamera) ? builderCamera : (window.builderCamera || null); } catch (e) { return window.builderCamera || null; } }
  function slug()  { try { return (typeof currentRoomSlug !== 'undefined') ? currentRoomSlug : (window.currentRoomSlug || null); } catch (e) { return window.currentRoomSlug || null; } }
  function inRoom() { return document.body.classList.contains('room-open'); }

  // ---- full-screen iframe overlay ----
  function buildOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'crystal-portal-overlay';
    overlay.style.cssText = 'display:none;position:fixed;inset:0;z-index:100200;background:#08090a;';

    var bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;top:0;left:0;right:0;height:34px;display:flex;align-items:center;justify-content:space-between;padding:0 12px;background:rgba(8,9,10,0.92);border-bottom:1px solid rgba(113,112,255,0.18);font:11px monospace;color:#7170ff;z-index:2;';
    bar.innerHTML = '<span>◆ CRYSTAL DIODE MATRIX</span>';
    var close = document.createElement('button');
    close.textContent = '✕ Close';
    close.style.cssText = 'background:rgba(113,112,255,0.1);border:1px solid rgba(113,112,255,0.25);color:#7170ff;border-radius:6px;padding:4px 12px;cursor:pointer;font:10px monospace;';
    close.onclick = closeOverlay;
    bar.appendChild(close);

    var frame = document.createElement('iframe');
    frame.id = 'crystal-portal-frame';
    frame.setAttribute('allow', 'fullscreen; autoplay');
    frame.style.cssText = 'position:absolute;top:34px;left:0;right:0;bottom:0;width:100%;height:calc(100% - 34px);border:0;';

    overlay.appendChild(bar);
    overlay.appendChild(frame);
    document.body.appendChild(overlay);
    return overlay;
  }

  function openOverlay() {
    buildOverlay();
    var frame = document.getElementById('crystal-portal-frame');
    if (frame && (frame.src || '').indexOf('crystal-diode') < 0) frame.src = SRC;  // lazy-load once
    overlay.style.display = 'block';
  }

  function closeOverlay() {
    if (!overlay) return;
    overlay.style.display = 'none';
    var frame = document.getElementById('crystal-portal-frame');
    if (frame) frame.src = 'about:blank';   // kill its render loop / free the GPU
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && overlay && overlay.style.display === 'block') closeOverlay();
  });

  // ---- launcher button (room-dock adopts it into SCENE group; CSS-gated to room) ----
  function buildButton() {
    if (document.getElementById('crystal-portal-btn')) return;
    var b = document.createElement('button');
    b.id = 'crystal-portal-btn';
    b.title = 'Crystal Diode Matrix';
    b.textContent = '◆ Crystal';
    b.style.cssText = 'position:fixed;top:128px;right:10px;z-index:99960;background:rgba(8,9,11,0.9);border:1px solid rgba(113,112,255,0.3);color:#7170ff;border-radius:8px;padding:6px 10px;font:10px monospace;cursor:pointer;';
    b.onclick = openOverlay;
    document.body.appendChild(b);
  }

  // ---- the in-scene crystal object ----
  function buildCrystal() {
    if (typeof THREE === 'undefined') return null;
    var g = new THREE.Group();
    g.name = GROUP_NAME;
    g.userData = { isCrystalPortal: true, createdBy: 'crystal-portal', targetScape: 'tetrahexel/crystal-diode' };

    var core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: '#7170ff', emissive: '#7170ff', emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.08, flatShading: true })
    );
    core.name = 'jelly-crystal-core';
    g.add(core);

    for (var i = 0; i < 4; i++) {
      var col = new THREE.Color().setHSL(0.6 + (i / 4) * 0.12, 0.85, 0.6);
      var s = new THREE.Mesh(
        new THREE.TetrahedronGeometry(0.16, 0),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.5, metalness: 0.4, roughness: 0.1 })
      );
      s.name = 'jelly-crystal-shard-' + i;
      var a = (i / 4) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.95, Math.sin(a * 1.3) * 0.3, Math.sin(a) * 0.95);
      s.userData.angle = a;
      g.add(s);
    }

    var pl = new THREE.PointLight('#7170ff', 1.2, 6);
    pl.name = 'jelly-crystal-light';
    g.add(pl);

    // label sprite
    var c = document.createElement('canvas'); c.width = 256; c.height = 64;
    var ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(8,9,10,0.85)'; ctx.strokeStyle = '#7170ff'; ctx.lineWidth = 2;
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(4, 4, 248, 56, 8); ctx.fill(); ctx.stroke(); }
    else { ctx.fillRect(4, 4, 248, 56); ctx.strokeRect(4, 4, 248, 56); }
    ctx.fillStyle = '#7170ff'; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'center';
    ctx.fillText('◆ CRYSTAL DIODE', 128, 27);
    ctx.fillStyle = '#d4d4d8'; ctx.font = '12px monospace';
    ctx.fillText('click to enter', 128, 47);
    var tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter;
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.name = 'jelly-crystal-label';
    sprite.scale.set(1.6, 0.4, 1); sprite.position.y = 1.05;
    g.add(sprite);

    g.position.set(-3, 2.2, 0);   // floats above devroom's existing pedestal at [-3,0.5,0]
    return g;
  }

  function spawn() {
    var sc = scene();
    if (!sc) return;
    var existing = sc.getObjectByName(GROUP_NAME);
    if (existing) { group = existing; return; }     // already present -> no dup
    group = buildCrystal();
    if (!group) return;
    sc.add(group);
    if (typeof rebuildOutliner === 'function') { try { rebuildOutliner(); } catch (e) {} }
    console.log('[crystal-portal] crystal added to scene (' + slug() + ')');
  }

  // ---- 3D click on the crystal -> open (best-effort, fully guarded) ----
  document.addEventListener('click', function (e) {
    if (!inRoom() || !group || !group.parent) return;
    if (overlay && overlay.style.display === 'block') return;
    var camera = cam();
    if (!camera || typeof THREE === 'undefined') return;
    if (!ray) { ray = new THREE.Raycaster(); ndc = new THREE.Vector2(); }
    ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    var hits = ray.intersectObject(group, true);
    if (hits && hits.length) openOverlay();
  });

  // ---- single gated rAF: trivial spin/orbit, instant return when not in-room ----
  function tick() {
    raf = requestAnimationFrame(tick);
    if (!inRoom() || !group || !group.parent) return;
    var t = (typeof performance !== 'undefined' ? performance.now() : 0) * 0.001;
    group.rotation.y = t * 0.4;
    for (var i = 0; i < group.children.length; i++) {
      var ch = group.children[i];
      if (ch.userData && ch.userData.angle !== undefined) {
        var a = ch.userData.angle + t * 0.6;
        ch.position.set(Math.cos(a) * 0.95, Math.sin(a * 1.3) * 0.3, Math.sin(a) * 0.95);
        ch.rotation.x = t; ch.rotation.y = t * 0.7;
      }
    }
  }

  // ---- room poll: spawn on entry to a target scape (cheap, 1.5s) ----
  function poll() {
    if (inRoom() && SCAPES.indexOf(slug()) >= 0) spawn();
  }

  function start() {
    buildButton();
    [1500, 4000, 8000].forEach(function (t) { setTimeout(poll, t); });
    setInterval(poll, 1500);
    tick();
    window._crystalPortal = {
      open: openOverlay,
      close: closeOverlay,
      scapes: SCAPES,
      off: function () {
        if (group && group.parent) group.parent.remove(group);
        group = null;
        if (overlay) { overlay.remove(); overlay = null; }
        var b = document.getElementById('crystal-portal-btn'); if (b) b.remove();
        if (raf) cancelAnimationFrame(raf);
      }
    };
    console.log('[crystal-portal] ready (scapes: ' + SCAPES.join(',') + ')');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
