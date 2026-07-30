/* ══════════════════════════════════════════════════════════════════════════
   field-realism.js — make the dreamfield read as a PHOTOGRAPH by default.

   The globe itself was already carrying real data (GEBCO elevation normals,
   VIIRS city lights, OSM land/water, MODIS clouds, Gaia star map). What stopped
   it looking real was everything layered ON TOP of it. Measured live 2026-07-28:

     * The Gaia star dome renders with toneMapped:false at opacity 0.96, i.e. at
       raw full brightness with ACES bypassed. Its diffuse Milky Way light became
       a grey-violet floor across the whole frame. Real space photographs are
       black - over 90% of pixels near zero, stars as isolated peaks. Once the
       background has a grey floor the eye reads "render" instantly, and that
       signal is stronger than any amount of surface detail.

     * Six additive shells enclose the camera (r 414 to 6134), adding about
       rgb(23,25,43) of violet to every background pixel. Real space adds 0.

     * The eleven onion shells sit at r 101-116 with additive blending in a
       red-orange-yellow-green-cyan spectrum. Seen edge-on at the limb they stack
       into a bright ring around the planet.

     * Trade routes, satellite links, wireframes and marker sprites draw a cage
       over the disc.

   None of that is deleted. The onion shells, routes and markers are the point of
   the dreamfield as an instrument - they are just no longer the first thing a
   visitor sees. window.__realism.set(false) restores the instrument view, and
   the ONION LAYERS panel keeps working either way.

   Left ON deliberately, because they are real phenomena and they help:
   the cloud veil, the atmosphere shells, aurora, and the noctilucent polar caps.
   ══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var STAR_DIM = 0x3a3a3a;          // tuned live; 0xffffff is the raw map
  var applied = false;
  var saved = { dome: null, hidden: [], shells: [] };

  // index.html declares `scene`, `earth` and `cam` with const at the top level of a
  // CLASSIC script. Those bindings land in the global LEXICAL environment, not on
  // window, so root.scene is undefined - which is exactly why the first version of
  // this file never fired. Bare identifiers resolve because we share that scope.
  // The accessor must not be named `scene`, or it shadows the binding it wants.
  function getScene() { try { return scene; } catch (e) { return null; } }
  function getCam() { try { return cam; } catch (e) { return null; } }
  function getEarth() { try { return earth; } catch (e) { return null; } }

  function findDome(sc) {
    var found = null;
    sc.traverse(function (o) {
      if (!o.isMesh || !o.material || !o.material.map || !o.material.map.image) return;
      var src = o.material.map.image.src || '';
      if (src.indexOf('starsky') >= 0) found = o;
    });
    return found;
  }

  function apply(sc) {
    // ── 1. the background must be black, or nothing else reads as real ──
    var dome = findDome(sc);
    if (dome && dome.material.color) {
      saved.dome = { obj: dome, hex: dome.material.color.getHex() };
      dome.material.color.setHex(STAR_DIM);
      dome.material.needsUpdate = true;
    }

    // ── 2. onion shells. group.visible is not enough: the fills and wires are
    //      not children of that group, so setShell() is the API that works. ──
    var S = root.__fieldShells;
    if (S && S.setShell && S.list) {
      var n = (typeof S.list === 'function' ? S.list() : S.list).length || 11;
      for (var i = 0; i < n; i++) {
        try { S.setShell(i, false); saved.shells.push(i); } catch (e) {}
      }
    }

    // ── 3. the cage: routes, links, wireframes, marker sprites ──
    sc.traverse(function (o) {
      if (!o.visible) return;
      var isLine = o.isLine || o.isLineSegments || o.isLineLoop;
      var isWire = o.isMesh && o.material && o.material.wireframe;
      var isMark = o.isSprite || o.isPoints;
      // OPT-OUT: userData.realismKeep marks an object the USER (or an API on their behalf) turned on
      // deliberately. The sweep still owns the default look, but it must never silently undo an
      // explicit choice — that read as a bug when satellites vanished ~7s after being enabled.
      if (o.userData && o.userData.realismKeep) return;
      if (isLine || isWire || isMark) { o.visible = false; saved.hidden.push(o); }
    });

    // ── 4. additive shells that ENCLOSE the camera. Only BackSide/DoubleSide
    //      rasterise from inside - FrontSide ones are culled and cost nothing,
    //      which is why an earlier estimate of this floor was 10x too high. ──
    var camR = 288;
    var c = getCam(); if (c && c.position) camR = c.position.length();
    sc.traverse(function (o) {
      if (!o.isMesh || !o.visible || !o.material || !o.material.color) return;
      var p = o.geometry && o.geometry.parameters;
      var r = p && (p.radius || 0);
      if (!r || r < camR) return;
      if (o === (saved.dome && saved.dome.obj)) return;
      if (o.material.blending === 2 && (o.material.side === 1 || o.material.side === 2)) {
        o.visible = false; saved.hidden.push(o);
      }
    });

    applied = true;
  }

  function restore() {
    if (saved.dome && saved.dome.obj && saved.dome.obj.material.color) {
      saved.dome.obj.material.color.setHex(saved.dome.hex);
      saved.dome.obj.material.needsUpdate = true;
    }
    saved.hidden.forEach(function (o) { o.visible = true; });
    var S = root.__fieldShells;
    if (S && S.setShell) saved.shells.forEach(function (i) { try { S.setShell(i, true); } catch (e) {} });
    saved = { dome: null, hidden: [], shells: [] };
    applied = false;
  }

  root.__realism = {
    set: function (on) {
      var sc = getScene(); if (!sc) return false;
      if (on && !applied) apply(sc);
      else if (!on && applied) restore();
      return applied;
    },
    isOn: function () { return applied; },
    starDim: function (hex) {
      if (saved.dome && saved.dome.obj) {
        saved.dome.obj.material.color.setHex(hex);
        saved.dome.obj.material.needsUpdate = true;
      }
    }
  };

  // The cage arrives LATE and it is only a handful of objects carrying a lot of
  // geometry: one LineSegments holding the whole trade-route / satellite-link
  // network, plus three Points clouds of markers. A single pass at boot misses
  // them, which is what happened on the first deploy - the background went black
  // but the cage came back. So the sweep repeats: often at first while modules are
  // still mounting, then slowly as a catch-all. The scene is ~44 objects, so a
  // traverse costs nothing.
  function sweepLate() {
    if (!applied) return;
    var sc = getScene(); if (!sc) return;
    sc.traverse(function (o) {
      if (!o.visible) return;
      var isLine = o.isLine || o.isLineSegments || o.isLineLoop;
      var isWire = o.isMesh && o.material && o.material.wireframe;
      var isMark = o.isSprite || o.isPoints;
      // OPT-OUT: userData.realismKeep marks an object the USER (or an API on their behalf) turned on
      // deliberately. The sweep still owns the default look, but it must never silently undo an
      // explicit choice — that read as a bug when satellites vanished ~7s after being enabled.
      if (o.userData && o.userData.realismKeep) return;
      if (isLine || isWire || isMark) { o.visible = false; saved.hidden.push(o); }
    });
  }

  var tries = 0;
  (function boot() {
    var sc = getScene();
    var ready = sc && root.__fieldShells && getEarth();
    if (!ready) { if (tries++ < 80) return setTimeout(boot, 400); return; }
    setTimeout(function () {
      try { root.__realism.set(true); } catch (e) { console.warn('[realism]', e); }
      var n = 0;
      var fast = setInterval(function () {
        sweepLate();
        if (++n > 20) { clearInterval(fast); setInterval(sweepLate, 8000); }
      }, 1500);
    }, 1200);
  })();
})(typeof window !== 'undefined' ? window : this);
