/* scene-picker.js — MOUSE INTERACTIONS with the dreamfield's 3D scene.
   Left-click (off any UI) raycasts into the live scene:
     • the Earth  → drop a "probe" spatial marker at the exact clicked point (a highlight you placed)
     • a ship/object → briefly glow it (emissive boost) + show its name
   Right-click anywhere → clear the last probe.

   Reuses the spatial-marker overlay for the probe, so it inherits projection, clamping, the
   layer toggle ('places'), and click-to-highlight. Polls for the refs (async scene build).
*/
(function () {
  'use strict';
  var T = null, raycaster = null, mouse = null, booted = false;
  var probeCount = 0;
  var highlight = null, hlEmissive = null, hlIntensity = 1;

  function label() {
    var l = document.getElementById('scene-picker-label');
    if (l) return l;
    l = document.createElement('div');
    l.id = 'scene-picker-label';
    l.style.cssText = 'position:fixed;z-index:2147483600;background:rgba(5,9,17,.92);border:1px solid #24405c;border-radius:8px;padding:6px 10px;color:#bfe9f5;font:11px ui-monospace,monospace;pointer-events:none;display:none;transform:translate(-50%,-140%);white-space:nowrap;';
    document.body.appendChild(l);
    return l;
  }
  function showLabel(text, x, y) {
    var l = label();
    l.textContent = text;
    l.style.display = 'block';
    l.style.left = x + 'px'; l.style.top = y + 'px';
    clearTimeout(l._t);
    l._t = setTimeout(function () { l.style.display = 'none'; }, 4000);
  }

  function unhighlight() {
    if (highlight && highlight.material && hlEmissive !== null) {
      highlight.material.emissive.copy(hlEmissive);
      highlight.material.emissiveIntensity = hlIntensity;
    }
    highlight = null; hlEmissive = null;
  }
  function glow(obj) {
    unhighlight();
    if (!obj || !obj.material || !obj.material.emissive) return;
    hlEmissive = obj.material.emissive.clone();
    hlIntensity = obj.material.emissiveIntensity != null ? obj.material.emissiveIntensity : 1;
    obj.material.emissive.set(0x58e6ff);
    obj.material.emissiveIntensity = 1.4;
    highlight = obj;
  }

  // is this the planet (or its thin atmosphere/cloud shell)?
  function isPlanet(obj) {
    var o = obj;
    while (o) {
      if (o === window.__earth || o === window.__atmo || o === window.__clouds) return true;
      o = o.parent;
    }
    return false;
  }

  function nameOf(obj) {
    var o = obj;
    while (o) {
      if (o.name && o.name.length && !/^earth$|atmosphere|clouds|iss-camera-view/i.test(o.name)) return o.name;
      if (o.userData && o.userData.name) return o.userData.name;
      o = o.parent;
    }
    return obj && obj.type ? obj.type : 'object';
  }

  function onClick(e) {
    if (!T || !raycaster) return;
    if (e.button === 2) { unhighlight(); return; }   // right-click clears
    if (e.target && e.target.closest && e.target.closest('.hudl-panel,.scape-ui,button,input,select,textarea,#earth-layers,#layer-stack,a,.sm-dot')) return;
    var cam = window.__dfCam || (window.__ren && window.__ren.camera);
    if (!cam) return;

    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, cam);
    var scene = window.__dfScene || window.__earthRoot;
    var hits = raycaster.intersectObjects(scene.children, true);
    if (!hits.length) { unhighlight(); return; }

    var hit = hits[0];
    if (isPlanet(hit.object)) {
      // Earth click → drop a probe at the exact clicked point (in the Earth's frame)
      var root = window.__earthRoot;
      var p = hit.point.clone();
      if (root) p = root.worldToLocal(p);
      var name = 'probe:' + (++probeCount);
      if (window.__spatialMarkers) window.__spatialMarkers.register(name, { x: p.x, y: p.y, z: p.z }, '#e8c77e', 'you marked this point on the Earth', 2.5, 'places');
      if (window.InfoCard) window.InfoCard.show('🜨 Earth · marked', ['a gold probe marks the point', 'click the dot to highlight · right-click clears'], e.clientX, e.clientY);
      else showLabel('🜨 marked — click the dot to highlight', e.clientX, e.clientY);
    } else {
      glow(hit.object);
      var nm = nameOf(hit.object);
      if (window.InfoCard) window.InfoCard.show('◆ ' + nm, ['object in the field', 'right-click to clear'], e.clientX, e.clientY);
      else showLabel('◆ ' + nm, e.clientX, e.clientY);
    }
  }

  function poll() {
    if (booted) return;
    if (window.THREE && (window.__dfCam || window.__ren) && (window.__dfScene || window.__earthRoot)) {
      T = window.THREE;
      raycaster = new T.Raycaster();
      mouse = new T.Vector2();
      window.addEventListener('click', onClick);
      window.addEventListener('contextmenu', function (e) { e.preventDefault(); unhighlight(); });
      booted = true;
    }
  }
  setInterval(poll, 1500);
})();
