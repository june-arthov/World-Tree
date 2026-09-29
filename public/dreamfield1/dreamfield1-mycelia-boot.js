/* dreamfield1-mycelia-boot.js — 🍄 mounts the mycelia view + adds the toggle as a HUDL panel.
 *
 * The toggle is a proper HUDL panel (the "hudl tricks": glass, drag, minimise, per-panel wishlist,
 * master ◉ toggle, ⊞ field-arrange) — so it lives with the rest of the field UI, is draggable, and
 * its position persists. Positioned central-ish to start. The 3D mycelia mounts once a scene
 * (__earthRoot || __dfScene) is ready; the panel itself is pure DOM and mounts regardless of WebGL.
 */
(function (root) {
  'use strict';
  var m = null, panel = null, label = null, on = false;

  function scene3() { return root.__earthRoot || root.__dfScene || null; }

  function setLabel(t) { if (label) label.textContent = t; }

  function init() {
    if (!root.THREE) return setTimeout(init, 300);
    if (panel) return;

    panel = document.createElement('div');
    panel.id = 'mycelia-panel';
    panel.className = 'hudl-panel';
    panel.dataset.hudlTitle = 'Mycelia';
    panel.style.cssText =
      'position:fixed;left:50%;top:44%;transform:translate(-50%,-50%);z-index:48;' +
      'background:rgba(6,10,18,.92);border:1px solid #23405588;border-radius:14px;' +
      'padding:10px 16px;color:#9fe6dc;backdrop-filter:blur(10px);' +
      'pointer-events:auto;cursor:pointer;font:12px system-ui;letter-spacing:.05em;user-select:none;' +
      'min-width:120px;min-height:20px;white-space:nowrap;display:flex;align-items:center;gap:8px';
    label = document.createElement('span');
    label.textContent = '🍄 Mycelia';
    panel.appendChild(label);
    panel.title = 'Show the relationship strands — click to toggle';
    panel.addEventListener('click', loadAndToggle);
    document.body.appendChild(panel);

    if (root.HUDL && root.HUDL.mount) {
      try { root.HUDL.mount({ panels: [panel] }); console.log('[mycelia] registered as a HUDL panel'); }
      catch (e) { console.warn('[mycelia] hudl mount failed', e); }
    } else {
      console.warn('[mycelia] HUDL not present — panel is plain (no drag/tidy)');
    }
    console.log('[mycelia] panel added');
    tryMount();
  }

  function tryMount() {
    var MC = root.Dreamfield1Mycelia;
    var s = scene3();
    if (!MC || !s) return setTimeout(tryMount, 400);
    if (m) return;
    m = MC.mount(root.THREE, s);
    console.log('[mycelia] 3D mounted:', !!m, 'scene:', s === root.__earthRoot ? 'earthRoot' : 'dfScene');
  }

  function loadAndToggle() {
    if (!m) { setLabel('🍄 no 3D scene yet'); setTimeout(function () { setLabel('🍄 Mycelia'); }, 2000); return; }
    if (on) { m.toggle(); on = false; setLabel('🍄 Mycelia'); return; }
    if (m.render.group && m.render.group.visible === false) m.toggle();
    setLabel('🍄 loading…');
    fetch('/api/places/near?lat=0&lon=0&radiusKm=20000')
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var survey = m.load({ lat: 0, lon: 0, altKm: 0 }, (j && j.places) ? j.places : []);
        on = true;
        setLabel('🍄 Mycelia · ' + ((survey && survey.reach) ? survey.reach.length : 0) + ' strands');
        if (survey && survey.line) console.log('[mycelia]', survey.line);
      })
      .catch(function (e) { console.warn('[mycelia] load failed', e); setLabel('🍄 Mycelia'); });
  }

  root.__myceliaBoot = { init: init };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
