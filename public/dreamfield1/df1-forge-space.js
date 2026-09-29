/* df1-forge-space.js — Plan 22 (dreamfield1 port): THE DREAMFORGE IN SPACE.
 *
 * The same forge-in-space as dreamfield3, ported to dreamfield1's scale (R=100) and its
 * free-roam camera (target.pos/target.look, not OrbitControls). dreamfield1 already has the
 * anchor (halfwayPos = baliPos + moonDir*HALFWAY) and the XELA ship sitting there — this
 * module adds the RAY OF LIGHT, the PINK ANCHOR PIN, the PINKY (plant ceremony), the
 * localized forge UI, and the game objective, all at R=100.
 *
 *   DF1ForgeSpace.init()  -> { tick, plant, isPlanted, getAnchor }
 *
 * Reads window.__dfScene / window.__dfCam / window.__dfTarget (the free-roam camera target).
 * The anchor is co-located with XELA's vantage: normalize(baliPos) * (R + HALFWAY).
 */
;(function(root) {
  'use strict';
  var T = root.THREE;   // may be undefined at parse time (THREE is set by a deferred module script)

  var BALI = { lat: -8.525464, lon: 115.256483 };
  var R = 100;                       // dreamfield1's Earth radius in scene units
  var MOON_DIST = R * (384400 / 6371);   // ~6034 units
  var HALFWAY = MOON_DIST * 0.5;         // ~3017 units — XELA's vantage
  var NEAR = HALFWAY * 0.15;             // plant radius (a fraction of the halfway distance)

  function ll(lat, lon, r) {
    var la = lat * Math.PI / 180, lo = -lon * Math.PI / 180;
    return new T.Vector3(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), r * Math.cos(la) * Math.sin(lo));
  }

  function init() {
    T = root.THREE;   // re-read — THREE is set by the deferred module script, after this file parses
    if (!T) return null;
    var scene = root.__earthRoot || root.__dfScene, cam = root.__dfCam;
    if (!scene || !cam) return null;

    var baliPos = ll(BALI.lat, BALI.lon, R);
    var dir = baliPos.clone().normalize();
    var anchor = dir.clone().multiplyScalar(R + HALFWAY);

    var group = new T.Group(); group.name = 'dreamforge-space';
    scene.add(group);

    // ── the ray of light: Earth surface → anchor ──
    var surface = dir.clone().multiplyScalar(R * 1.001);
    var ray = new T.Line(new T.BufferGeometry().setFromPoints([surface, anchor]),
      new T.LineBasicMaterial({ color: 0xff8fb0, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false }));
    ray.renderOrder = -1; group.add(ray);
    var halo = new T.Line(new T.BufferGeometry().setFromPoints([surface, anchor]),
      new T.LineBasicMaterial({ color: 0xff8fb0, transparent: true, opacity: 0.16, blending: T.AdditiveBlending, depthWrite: false }));
    halo.renderOrder = -1; group.add(halo);

    // ── the anchor pin ──
    var pin = new T.Mesh(new T.IcosahedronGeometry(R * 0.6, 1), new T.MeshBasicMaterial({ color: 0xff8fb0, transparent: true, opacity: 0.9, blending: T.AdditiveBlending }));
    pin.position.copy(anchor); group.add(pin);
    var pinHalo = new T.Mesh(new T.SphereGeometry(R * 1.6, 24, 16), new T.MeshBasicMaterial({ color: 0xff8fb0, transparent: true, opacity: 0.14, blending: T.AdditiveBlending, depthWrite: false }));
    pinHalo.position.copy(anchor); group.add(pinHalo);

    // label
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    var x = cv.getContext('2d');
    x.fillStyle = 'rgba(8,12,20,.6)'; x.fillRect(0, 0, 256, 64);
    x.fillStyle = '#ffb3c8'; x.font = 'bold 22px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('⚒️ the forge', 128, 32);
    var label = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthTest: false }));
    label.scale.set(R * 4, R * 1, 1);
    label.position.copy(anchor).add(dir.clone().multiplyScalar(R * 2.5));
    group.add(label);

    // ── the planted forge marker (appears on plant) ──
    var planted = false, forgeMarker = null;
    function buildForgeMarker() {
      var g = new T.Group();
      g.add(new T.Mesh(new T.TorusGeometry(R * 3, R * 0.4, 12, 48), new T.MeshBasicMaterial({ color: 0xff8fb0, transparent: true, opacity: 0.85, blending: T.AdditiveBlending })));
      g.add(new T.Mesh(new T.IcosahedronGeometry(R * 1.2, 1), new T.MeshBasicMaterial({ color: 0xffb3c8, transparent: true, opacity: 0.95, blending: T.AdditiveBlending })));
      var r2 = new T.Mesh(new T.TorusGeometry(R * 3.6, R * 0.25, 12, 48), new T.MeshBasicMaterial({ color: 0xff8fb0, transparent: true, opacity: 0.5, blending: T.AdditiveBlending }));
      r2.rotation.x = Math.PI / 2.4; g.add(r2);
      g.position.copy(anchor);
      return g;
    }

    function plant() {
      if (planted) return false;
      forgeMarker = buildForgeMarker(); group.add(forgeMarker); planted = true;
      try { note('⚒️ the forge is planted — it lives here now'); } catch(e) {}
      return true;
    }

    function canPlant() {
      if (planted || !cam) return false;
      return cam.getWorldPosition(new T.Vector3()).distanceTo(anchor) <= NEAR;
    }

    function note(m) { try { var el = document.getElementById('stats'); if (el) el.innerHTML = '<b>' + m + '</b>'; } catch(e) {} }

    // ── the objective HUD ──
    var hud = document.createElement('div');
    hud.id = 'df1-forge-game';
    hud.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:9;' +
      'background:rgba(6,10,18,.85);border:1px solid #ff8fb088;border-radius:999px;padding:8px 16px;' +
      'font:12px system-ui;color:#bfe9f5;backdrop-filter:blur(8px);pointer-events:none;user-select:none;white-space:nowrap';
    document.body.appendChild(hud);

    function fmt(u) { var km = u / R * 6371; return km >= 1e6 ? (km/1e6).toFixed(2)+'M km' : km >= 1000 ? (km/1000).toFixed(0)+'k km' : km.toFixed(0)+' km'; }

    var t = 0;
    function tick(dt) {
      t += dt || 0.016;
      var pulse = 1 + 0.15 * Math.sin(t * 2);
      pin.scale.setScalar(pulse);
      pinHalo.scale.setScalar(1 + 0.1 * Math.sin(t * 1.3));
      ray.material.opacity = 0.45 + 0.15 * Math.sin(t * 1.1);
      if (forgeMarker) { forgeMarker.rotation.y += 0.004; forgeMarker.rotation.x += 0.0015; forgeMarker.scale.setScalar(1 + 0.06 * Math.sin(t * 1.5)); }

      // objective HUD
      if (planted) {
        hud.innerHTML = '<span style="color:#ff8fb0">⚒️</span> the forge lives here — fly in to build';
      } else if (cam) {
        var d = cam.getWorldPosition(new T.Vector3()).distanceTo(anchor);
        if (d <= NEAR) hud.innerHTML = '<span style="color:#ff8fb0">⚒️</span> you\'re at the anchor — press <b style="color:#ffb3c8">P</b> to plant the pinkey';
        else hud.innerHTML = '<span style="color:#ff8fb0">⚒️</span> find the pink ray over Bali — the forge is <b style="color:#ffb3c8">' + fmt(d) + '</b> away';
      }
    }

    // ── P key: plant the pinkey ──
    function onKey(e) {
      var tag = (e.target && e.target.tagName) || '';
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
      if (e.key === 'p' && !e.repeat) {
        if (planted) note('⚒️ the forge is already planted');
        else if (canPlant()) plant();
        else note('⚒️ fly closer to the anchor to plant the forge');
      }
    }
    root.addEventListener('keydown', onKey);

    var api = {
      group: group, anchor: anchor, ray: ray, pin: pin,
      plant: plant, canPlant: canPlant, isPlanted: function() { return planted; },
      getAnchor: function() { return anchor; },
      tick: tick,
      dispose: function() { try { root.removeEventListener('keydown', onKey); hud.remove(); } catch(e) {} }
    };
    root.__df1ForgeSpace = api;
    return api;
  }

  root.DF1ForgeSpace = { init: init, BALI: BALI, HALFWAY: HALFWAY };

  // self-boot: poll for the scene, then init + self-drive the tick (dreamfield1's loop is
  // inside the inline module script, so this module runs its own rAF rather than hooking it).
  (function boot() {
    if (root.__df1ForgeSpace) return;
    if (!root.THREE || !root.__dfScene || !root.__dfCam) { setTimeout(boot, 200); return; }
    var api = init();
    if (!api) return;
    var last = (root.performance && performance.now) ? performance.now() : 0;
    (function loop() {
      requestAnimationFrame(loop);
      var now = (root.performance && performance.now) ? performance.now() : last + 16;
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      try { api.tick(dt); } catch(e) {}
    })();
  })();
})(window);
