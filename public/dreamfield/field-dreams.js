/* field-dreams.js — the Dreamfield's visual ascension + the balls made visible (master's goal,
 * 2026-07-21): planet quality x10 and the launched dreams FINALLY rendered on the field, at
 * REAL-WORLD SCALE (rnd/WORLDSCALE.md — 1 field unit = 63.71 km; sizeM carries true metres).
 *
 * Additive classic script: the field's top-level const bindings (scene, earth, cam, R, ll,
 * sunLight...) live in the global lexical environment, so this file extends the scene with ZERO
 * edits to the field core. Loaded after the main script; everything wrapped so a missing binding
 * degrades to "no upgrade", never a throw.
 *
 *   PLANET  — VIIRS night-lights emissive gated to the DARK side (true terminator via onBeforeCompile),
 *             ocean-friendly roughness, and a real atmosphere: world-space fresnel + sun-tinted rim
 *             (replaces the old view-z rim shell).
 *   GATE    — the 108-mile gate ring above the North Pole (r = R·(1+173.8/6371)), slowly turning.
 *   DREAMS  — /api/forge/field/balls rendered: painted splat-dreams as additive point clouds
 *             (their saved soul from /live/<id>.json), plain balls as glowing orbs; TRUE size from
 *             sizeM × FIELD_UNITS_PER_METER, clamped only in the VIEW to stay visible; name + real
 *             size on a label sprite. Gate balls orbit the pole; homed balls sit at lat/lon.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  var FIELD_UNITS_PER_METER = 100 / 6371000;     // rnd/WORLDSCALE.md bridge
  var GATE_ALT_KM = 173.8;                        // 108 miles
  var MIN_APPARENT_U = 0.4;                       // ≈25 km apparent — the view clamp (data stays true)
  var MAX_SPLATS_PER_DREAM = 20000, MAX_DREAM_CLOUDS = 8;

  function boot() {
    var T = window.THREE;
    var sc, er, RR;
    try { sc = scene; er = earth; RR = R; } catch (e) { return; }    // field core not loaded — stand down
    if (!T || !sc || !er || !RR) return;

    // ── sun direction from EARTH CENTER (the terminator axis) ──
    var sunDirC = new T.Vector3(1, 0, 0);
    try { sunDirC = sunLight.position.clone().normalize(); } catch (e) {}

    // ── PLANET: night lights on the dark side (true terminator) ──
    new T.TextureLoader().load('/api/forge/field/earth-night.jpg', function (nt) {
      try {
        nt.colorSpace = T.SRGBColorSpace;
        var m = er.material;
        m.emissiveMap = nt; m.emissive = new T.Color(0xffffff); m.emissiveIntensity = 2.2;   // cities from space are STRIKING (percy night audit)
        m.roughness = 0.82;
        m.onBeforeCompile = function (shader) {
          shader.uniforms.uSunDir = { value: sunDirC };
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vWN;')
            .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvWN = normalize(mat3(modelMatrix) * normal);');
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vWN;\nuniform vec3 uSunDir;')
            .replace('#include <emissivemap_fragment>',
              '#include <emissivemap_fragment>\n'
              + 'float _night = smoothstep(0.08, -0.12, dot(normalize(vWN), uSunDir));\n'   // 1 on the dark side, 0 in daylight
              + 'totalEmissiveRadiance *= _night;');
        };
        m.needsUpdate = true;
      } catch (e) {}
    }, undefined, function () {});

    // ── ATMOSPHERE: replace the crude view-z rim with a world-space fresnel + sun-tinted limb ──
    try {
      var oldShell = null;
      sc.traverse(function (o) { if (o.isMesh && o.material && o.material.isShaderMaterial && o.geometry && o.geometry.parameters && Math.abs((o.geometry.parameters.radius || 0) - RR * 1.025) < 0.01) oldShell = o; });
      if (oldShell) sc.remove(oldShell);
      var atmo = new T.Mesh(new T.SphereGeometry(RR * 1.028, 96, 96), new T.ShaderMaterial({
        transparent: true, side: T.BackSide, depthWrite: false, blending: T.AdditiveBlending,
        uniforms: { uSunDir: { value: sunDirC } },
        vertexShader: 'varying vec3 vWPos; varying vec3 vWN;\n'
          + 'void main(){ vWPos=(modelMatrix*vec4(position,1.0)).xyz; vWN=normalize(mat3(modelMatrix)*normal);\n'
          + '  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vWPos; varying vec3 vWN; uniform vec3 uSunDir;\n'
          + 'void main(){ vec3 V=normalize(cameraPosition-vWPos);\n'
          + '  float fres=pow(1.0-abs(dot(V,normalize(vWN))),2.6);\n'
          + '  float day=clamp(dot(normalize(vWN),uSunDir)*0.5+0.5,0.0,1.0);\n'
          + '  float term=pow(1.0-abs(dot(normalize(vWN),uSunDir)),6.0);\n'                       // the terminator band
          + '  vec3 col=mix(vec3(0.05,0.10,0.30), vec3(0.30,0.62,1.00), day) + vec3(0.9,0.45,0.15)*term*0.35;\n'
          + '  gl_FragColor=vec4(col, fres*(0.30+0.45*day)); }'
      }));
      sc.add(atmo);
    } catch (e) {}

    // ── ☁️ THE LIVING CLOUD VEIL (bd 3jd) — NASA Blue Marble cloud fraction as an alphaMap on a
    // shell just above the surface, drifting slowly. Lambert: lit by the same sun, dark at night.
    try {
      var clouds = new T.Mesh(new T.SphereGeometry(RR * 1.012, 96, 96),
        new T.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, opacity: 0.5 }));
      clouds.visible = false; clouds.position.copy(er.position); sc.add(clouds);
      new T.TextureLoader().load('/api/forge/field/clouds.jpg', function (t) {
        clouds.material.alphaMap = t; clouds.material.needsUpdate = true; clouds.visible = true;
      }, undefined, function () {});
      clouds.onBeforeRender = function () { clouds.rotation.y = performance.now() * 2.2e-6; };   // gentle drift, no loop wiring
    } catch (e) {}

    // ── 🌌 THE REAL SKY — NASA Deep Star Maps 2020 (Gaia DR2) + the 9,096 naked-eye stars ──
    // (rnd/STARSKY.md) J2000 equatorial dome + Yale BSC5P catalog points, both rotated −GMST so the
    // sky stands TRUE against the Earth-fixed globe: Polaris over the pole, Orion where Orion is NOW.
    var skyGroup = new T.Group(); skyGroup.name = 'real-sky'; sc.add(skyGroup);
    try {
      var JD = Date.now() / 86400000 + 2440587.5;
      var gmst = (((280.46061837 + 360.98564736629 * (JD - 2451545.0)) % 360) + 360) % 360;
      skyGroup.rotation.y = -gmst * Math.PI / 180;
      // the dome: equirect star map on a z-mirrored sphere (SVS maps are drawn for the inside view)
      new T.TextureLoader().load('/api/forge/field/starsky.jpg', function (st) {
        try {
          var domeGeo = new T.SphereGeometry(RR * 110, 64, 32); domeGeo.scale(1, 1, -1);
          var dome = new T.Mesh(domeGeo, new T.MeshBasicMaterial({ map: st, side: T.FrontSide, depthWrite: false, fog: false }));
          dome.renderOrder = -2; skyGroup.add(dome);
          (window.__skyDomes = window.__skyDomes || []).push(dome);   // → field-sky-env: camera-lock + self-lit
        } catch (e) {}
      }, undefined, function () {});
      // the bright stars: real directions + blackbody colors + flux-scaled gaussian points
      fetch('/vendor/stars/bsc5p.slim.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (cat) {
        if (!cat || !cat.length) return;
        var n = cat.length, RS = RR * 100;
        var pos = new Float32Array(n * 3), col = new Float32Array(n * 3), szs = new Float32Array(n), als = new Float32Array(n);
        for (var i = 0; i < n; i++) { var s = cat[i];
          pos[i*3] = s[0] * RS; pos[i*3+1] = s[1] * RS; pos[i*3+2] = s[2] * RS;
          col[i*3] = s[4]; col[i*3+1] = s[5]; col[i*3+2] = s[6];
          szs[i] = Math.min(9, 1.6 + 1.5 * Math.log10(1 + s[3] * 90)); als[i] = Math.min(1, 0.35 + 0.5 * Math.log10(1 + s[3] * 200)); }
        var g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aCol', new T.BufferAttribute(col, 3));
        g.setAttribute('aSize', new T.BufferAttribute(szs, 1)); g.setAttribute('aAlpha', new T.BufferAttribute(als, 1));
        skyGroup.add(new T.Points(g, new T.ShaderMaterial({
          transparent: true, blending: T.AdditiveBlending, depthWrite: false,
          vertexShader: 'attribute vec3 aCol; attribute float aSize; attribute float aAlpha; varying vec3 vC; varying float vA;\n'
            + 'void main(){ vC=aCol; vA=aAlpha; gl_PointSize=aSize; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
          fragmentShader: 'varying vec3 vC; varying float vA;\n'
            + 'void main(){ vec2 d=gl_PointCoord-0.5; float g=exp(-dot(d,d)*14.0); if(g<0.02) discard; gl_FragColor=vec4(vC, vA*g); }'
        })));
      }).catch(function () {});
      // ✧ constellation figures — additive overlay on the dome (white IAU lines on black), same frame,
      // toggled by a ✧ button. Default off. Loads the texture only on first toggle-on (lazy).
      var conMesh = null, conLoaded = false;
      function toggleConstellations() {
        if (!conMesh) {
          conMesh = new T.Mesh(new T.SphereGeometry(RR * 109.5, 64, 32), new T.MeshBasicMaterial({ transparent: true, side: T.FrontSide, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.5, fog: false }));
          conMesh.geometry.scale(1, 1, -1); conMesh.renderOrder = -8; conMesh.frustumCulled = false; conMesh.visible = false; skyGroup.add(conMesh);
          (window.__skyDomes = window.__skyDomes || []).push(conMesh);   // → field-sky-env lock too
        }
        if (!conLoaded) { conLoaded = true; new T.TextureLoader().load('/api/forge/field/constellations.jpg', function (ct) { try { if (ct.colorSpace !== undefined) ct.colorSpace = T.SRGBColorSpace; conMesh.material.map = ct; conMesh.material.needsUpdate = true; } catch (e) {} }, undefined, function () {}); }
        conMesh.visible = !conMesh.visible;
        var b = document.getElementById('fd-const'); if (b) { b.style.borderColor = conMesh.visible ? '#ffd77e' : '#2b3444'; b.dataset.on = conMesh.visible ? '1' : '0'; }
      }
      try {
        var cb = document.createElement('button'); cb.id = 'fd-const'; cb.textContent = '✧'; cb.title = 'Constellation figures (IAU)';
        cb.style.cssText = 'position:fixed;right:56px;bottom:12px;z-index:40;width:34px;height:34px;border-radius:9px;border:1px solid #2b3444;background:rgba(13,17,23,.85);color:#d7dde6;cursor:pointer;font-size:15px';
        cb.className = 'scape-ui'; cb.onclick = toggleConstellations; document.body.appendChild(cb);
      } catch (e) {}
      // credit (Gaia DR2 terms)
      var at = document.getElementById('stats');
      if (at && at.parentNode && !document.getElementById('fd-skycredit')) {
        var cr = document.createElement('div'); cr.id = 'fd-skycredit';
        cr.style.cssText = 'position:fixed;bottom:2px;right:8px;z-index:5;color:#22333d;font-size:8.5px;pointer-events:none';
        cr.textContent = 'star map: NASA/GSFC SVS · Gaia DR2: ESA/Gaia/DPAC · stars: Yale BSC5P';
        document.body.appendChild(cr);
      }
    } catch (e) {}

    // ── THE 108-MILE GATE — golden ring above the North Pole ──
    var gateR = RR * (1 + GATE_ALT_KM / 6371);
    var gate = new T.Mesh(new T.TorusGeometry(RR * 0.16, RR * 0.008, 10, 64),
      new T.MeshBasicMaterial({ color: 0xffd77e, transparent: true, opacity: 0.9, blending: T.AdditiveBlending }));
    gate.position.set(0, gateR, 0); gate.rotation.x = Math.PI / 2; sc.add(gate);

    // ── DREAMBALLS — the launched dreams, visible at last ──
    var group = new T.Group(); group.name = 'field-dreams'; sc.add(group);
    var gateBalls = [];   // balls orbiting the gate (no lat/lon home)
    function labelSprite(text) {
      var cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; var x = cv.getContext('2d');
      x.fillStyle = 'rgba(4,8,14,0.62)'; x.beginPath(); x.roundRect ? x.roundRect(6, 8, 500, 80, 18) : x.rect(6, 8, 500, 80); x.fill();
      x.fillStyle = '#ffd77e'; x.font = 'bold 40px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text.slice(0, 26), 256, 48);
      var sp = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthTest: false }));
      sp.scale.set(RR * 0.22, RR * 0.041, 1); return sp;
    }
    function ballNode(ball) {
      var node = new T.Group(); node.userData.ball = ball;
      var trueU = (ball.sizeM || 30) * FIELD_UNITS_PER_METER;          // TRUE size in field units
      var visU = Math.max(trueU, MIN_APPARENT_U);                      // the view clamp (a telescope, not a lie)
      node.userData.visU = visU;
      if (ball.dreamId && node.userData.cloudTried !== true) {          // a painted dream — render its actual splat soul
        node.userData.cloudTried = true;
        fetch('/live/' + encodeURIComponent(ball.dreamId) + '.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
          if (!d || !Array.isArray(d.splats) || !d.splats.length) return;
          var rows = d.splats, step = Math.max(1, Math.ceil(rows.length / MAX_SPLATS_PER_DREAM));
          var mn = [1/0, 1/0, 1/0], mx = [-1/0, -1/0, -1/0], i, a;
          for (i = 0; i < rows.length; i += step) for (a = 0; a < 3; a++) { var v = +rows[i][a] || 0; if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v; }
          var span = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) || 1;
          var cx = (mn[0] + mx[0]) / 2, cy = (mn[1] + mx[1]) / 2, cz = (mn[2] + mx[2]) / 2, s = (visU * 2) / span;
          // REAL gaussian point-splats: each splat keeps its painted size (row[6]) and alpha (row[7]),
          // drawn with a gaussian falloff — not the uniform square dots of PointsMaterial.
          var n = Math.ceil(rows.length / step), pos = new Float32Array(n * 3), col = new Float32Array(n * 3),
              szs = new Float32Array(n), als = new Float32Array(n), k = 0;
          for (i = 0; i < rows.length; i += step) { var r0 = rows[i];
            pos[k*3] = ((+r0[0]||0) - cx) * s; pos[k*3+1] = ((+r0[1]||0) - cy) * s; pos[k*3+2] = ((+r0[2]||0) - cz) * s;
            col[k*3] = +r0[3]||0.8; col[k*3+1] = +r0[4]||0.8; col[k*3+2] = +r0[5]||0.9;
            szs[k] = Math.max((+r0[6]||0.3) * s, visU * 0.02); als[k] = Math.min(1, (+r0[7]||0.6)); k++; }
          var g = new T.BufferGeometry();
          g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aCol', new T.BufferAttribute(col, 3));
          g.setAttribute('aSize', new T.BufferAttribute(szs, 1)); g.setAttribute('aAlpha', new T.BufferAttribute(als, 1));
          node.add(new T.Points(g, new T.ShaderMaterial({
            transparent: true, blending: T.AdditiveBlending, depthWrite: false,
            uniforms: { uScale: { value: (window.innerHeight || 800) * 0.9 } },
            vertexShader: 'attribute vec3 aCol; attribute float aSize; attribute float aAlpha;\n'
              + 'varying vec3 vC; varying float vA; uniform float uScale;\n'
              + 'void main(){ vC=aCol; vA=aAlpha; vec4 mv=modelViewMatrix*vec4(position,1.0);\n'
              + '  gl_PointSize = clamp(aSize * uScale / -mv.z, 1.0, 64.0); gl_Position=projectionMatrix*mv; }',
            fragmentShader: 'varying vec3 vC; varying float vA;\n'
              + 'void main(){ vec2 d=gl_PointCoord-0.5; float g=exp(-dot(d,d)*12.0); if(g<0.01) discard;\n'
              + '  gl_FragColor=vec4(vC, vA*g); }'
          })));
        }).catch(function () {});
      }
      // the orb heart (also the whole body for non-dream balls)
      var orb = new T.Mesh(new T.SphereGeometry(Math.max(visU * (ball.dreamId ? 0.22 : 0.9), 0.05), 18, 14),
        new T.MeshBasicMaterial({ color: ball.dreamId ? 0xbc8cff : 0xffd77e, transparent: true, opacity: 0.9, blending: T.AdditiveBlending }));
      node.add(orb);
      var lb = labelSprite((ball.name || 'dream') + (ball.sizeM ? ' · ' + (ball.sizeM >= 1000 ? (ball.sizeM/1000).toFixed(1) + ' km' : ball.sizeM.toFixed(ball.sizeM < 10 ? 1 : 0) + ' m') : ''));
      lb.position.y = visU * 1.6 + RR * 0.02; node.add(lb);
      return node;
    }
    var loaded = {};
    function refresh() {
      fetch('/api/forge/field/balls').then(function (r) { return r.json(); }).then(function (j) {
        var balls = (j && j.balls) || [], clouds = 0;
        balls.forEach(function (b, idx) {
          if (loaded[b.id]) return;
          if (b.dreamId && clouds++ >= MAX_DREAM_CLOUDS) b = Object.assign({}, b, { dreamId: null });
          var node = ballNode(b); loaded[b.id] = node; group.add(node);
          if (typeof b.lat === 'number' && typeof b.lon === 'number' && typeof ll === 'function') {
            node.position.copy(ll(b.lat, b.lon, RR * (1 + (b.altKm || GATE_ALT_KM) / 6371)));   // homed: true lat/lon/alt
          } else { gateBalls.push(node); }                                                        // unhomed: orbit the gate
        });
        try { var el = document.getElementById('sky'); if (el && !document.getElementById('fd-scale')) el.insertAdjacentHTML('beforeend',
          '<div id="fd-scale" style="color:#7ea88a">⚖ ' + balls.length + ' dreamball' + (balls.length === 1 ? '' : 's') + ' · true scale (1u = 63.71 km), view-clamped ≥25 km</div>'); } catch (e) {}
      }).catch(function () {});
    }
    refresh(); setInterval(refresh, 60000);

    // ── tick: gate balls circle the gate; the gate breathes ──
    var t0 = Date.now();
    (function tick() {
      requestAnimationFrame(tick);
      var t = (Date.now() - t0) / 1000;
      gate.rotation.z = t * 0.15;
      for (var i = 0; i < gateBalls.length; i++) {
        var ang = (i / Math.max(1, gateBalls.length)) * Math.PI * 2 + t * 0.05;
        var orbR = RR * 0.16;
        gateBalls[i].position.set(Math.cos(ang) * orbR, gateR, Math.sin(ang) * orbR);
      }
    })();

    window.__fieldDreams = { count: function () { return Object.keys(loaded).length; }, refresh: refresh, gate: gate, group: group };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 300); });
  else setTimeout(boot, 300);
})();
