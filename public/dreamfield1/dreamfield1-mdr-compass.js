/* dreamfield1-mdr-compass.js — 🧭 the in-world dream beacon.
 *
 * Places a glowing ✦ sprite in the field, floating above the Earth in the direction of the mutual
 * dream (the crew's gathering heading, computed server-side in /api/mdr → dream.heading). A visible
 * guiding light: wherever the fear blows, the beacon holds the heading. Rides the same poll cadence
 * as the MDR panel. Browser-only; boot waits for THREE + the earth root.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.MDRCompass = { boot: function () {} };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.MDRCompass;
    return;
  }

  var T = null, scene = null, beacon = null;
  var BEACON_R = 150, ALT = 10;   // field units (earth surface ≈ 100u)

  function makeTexture() {
    var c = document.createElement('canvas'); c.width = 128; c.height = 128;
    var g = c.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ffb347'; g.shadowBlur = 22;
    g.fillStyle = '#ffb347'; g.font = 'bold 74px serif';
    g.fillText('✦', 64, 72);
    g.shadowBlur = 0;
    return new T.CanvasTexture(c);
  }

  function ensureBeacon() {
    if (beacon) return beacon;
    var mat = new T.SpriteMaterial({ map: makeTexture(), transparent: true, depthWrite: false, depthTest: false });
    beacon = new T.Sprite(mat);
    beacon.scale.set(14, 14, 1);
    scene.add(beacon);
    return beacon;
  }

  function place(dream) {
    if (!dream || dream.heading == null) return;
    ensureBeacon();
    var h = dream.heading;
    beacon.position.set(Math.cos(h) * BEACON_R, ALT, Math.sin(h) * BEACON_R);
  }

  function poll() {
    fetch('/api/mdr').then(function (r) { return r.json(); }).then(function (j) { place(j && j.dream); }).catch(function () {});
  }

  function boot() {
    T = window.THREE; scene = window.__earthRoot || window.__dfScene;
    if (!T || !scene) { setTimeout(boot, 600); return; }
    poll(); setInterval(poll, 12000);
  }

  root.MDRCompass = { boot: boot };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 1500); });
  else setTimeout(boot, 1500);
})(typeof window !== 'undefined' ? window : globalThis);
