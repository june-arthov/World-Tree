/* field-volumetrics.js — astronomically-placed volumetric space effects for the Dreamfield
 * (master's goal, 2026-07-21; science distilled in rnd/VOLUMETRICS.md). Additive classic script:
 * reaches the field's global bindings (scene, earth, R, moonPos, sunLight), no field-core edit.
 * All organs null-guarded, additive-blended, faint-by-design, and gated so a missing binding
 * degrades to "no effect", never a throw.
 *
 *   KORDYLEWSKI CLOUDS — the real dust at Earth–Moon L4 & L5 (60° ahead/behind the Moon, at Moon
 *     distance; confirmed 2018 Slíz-Balogh/Barta/Horváth via polarimetry, MNRAS). Rendered with OUR
 *     gaussian-splat 4D skill: sparse reddish splats that BREATHE via a tau phase (drift + twinkle),
 *     fainter than the gegenschein — a ghost of dust, transient like the real thing.
 *   AIRGLOW — the thin 557.7 nm atomic-oxygen green limb line (~90 km) + a fainter 630 nm red shell,
 *     the razor line the ISS sees on Earth's edge; brightest on the night limb.
 *   AURORA — green→red curtain ovals at both geomagnetic poles (~67° magnetic latitude, 100–300 km),
 *     animated field-aligned shimmer; the plasma glow of solar-wind electrons hitting the atmosphere.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  function boot() {
    var T = window.THREE, sc, er, RR, moonP, sunDir;
    try { sc = scene; er = earth; RR = R; moonP = (typeof moonPos !== 'undefined') ? moonPos : null; } catch (e) { return; }
    if (!T || !sc || !RR) return;
    try { sunDir = sunLight.position.clone().normalize(); } catch (e) { sunDir = new T.Vector3(1, 0.2, 0.3).normalize(); }

    var group = new T.Group(); group.name = 'field-volumetrics'; sc.add(group);
    var clk = new T.Clock();
    var tickers = [];

    // ── the shared gaussian point-splat material (our splat skill) — time-driven tau twinkle ──
    function gaussianCloud(pts, cols, sizes, alphas, tint) {
      var n = pts.length / 3;
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pts, 3));
      g.setAttribute('aCol', new T.BufferAttribute(cols, 3));
      g.setAttribute('aSize', new T.BufferAttribute(sizes, 1));
      g.setAttribute('aAlpha', new T.BufferAttribute(alphas, 1));
      var tau = new Float32Array(n); for (var i = 0; i < n; i++) tau[i] = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);   // deterministic per-splat phase (no Math.random)
      g.setAttribute('aTau', new T.BufferAttribute(tau, 1));
      var mat = new T.ShaderMaterial({
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
        uniforms: { uTime: { value: 0 }, uScale: { value: (window.innerHeight || 800) * 0.9 }, uTint: { value: new T.Color(tint || 0xffffff) } },
        vertexShader: 'attribute vec3 aCol; attribute float aSize; attribute float aAlpha; attribute float aTau;\n'
          + 'varying vec3 vC; varying float vA; uniform float uTime; uniform float uScale;\n'
          + 'void main(){ float ph = 6.2831*aTau + uTime*0.25;\n'
          + '  vec3 drift = vec3(sin(ph), cos(ph*0.7), sin(ph*1.3)) * (aSize*0.15);\n'          // tau drift: the cloud breathes
          + '  vC = aCol; vA = aAlpha * (0.55 + 0.45*sin(ph));\n'                               // tau twinkle: dust fades in/out (transient)
          + '  vec4 mv = modelViewMatrix * vec4(position + drift, 1.0);\n'
          + '  gl_PointSize = clamp(aSize * uScale / -mv.z, 1.0, 40.0); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'varying vec3 vC; varying float vA; uniform vec3 uTint;\n'
          + 'void main(){ vec2 d = gl_PointCoord-0.5; float g = exp(-dot(d,d)*10.0); if(g<0.004) discard;\n'
          + '  gl_FragColor = vec4(vC*uTint, vA*g); }'
      });
      var p = new T.Points(g, mat);
      tickers.push(function (t) { mat.uniforms.uTime.value = t; });
      return p;
    }

    // ── KORDYLEWSKI CLOUDS at the true L4 / L5 ──
    if (moonP) {
      // Earth is at the scene origin, so the Earth→Moon vector ≈ moonPos. L4 leads, L5 trails by 60°
      // in the orbital sense; the Moon's orbit is ~prograde near the equatorial plane, so a rotation
      // about the polar (Y) axis is the faithful proxy for "60° ahead / behind along the orbit"
      // (keeps |L4|=|L5|=Moon distance — the equilateral-triangle law). See rnd/VOLUMETRICS.md.
      function rotY(v, deg) { var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return new T.Vector3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
      var earthC = new T.Vector3(0, 0, 0);
      [{ p: rotY(moonP.clone(), 60), n: 'L4' }, { p: rotY(moonP.clone(), -60), n: 'L5' }].forEach(function (L) {
        var N = 700, spread = RR * 2.6;    // a few degrees at Moon distance — a diffuse patch
        var pos = new Float32Array(N * 3), col = new Float32Array(N * 3), sz = new Float32Array(N), al = new Float32Array(N);
        // build the local frame at the Lagrange point
        var f = L.p.clone().normalize(), rt = new T.Vector3().crossVectors(f, new T.Vector3(0, 1, 0)).normalize(), upv = new T.Vector3().crossVectors(rt, f).normalize();
        for (var i = 0; i < N; i++) {
          // gaussian-ish blob (sum of uniforms → bell), flattened along the line of centers (tidal shape)
          var gx = ((i * 0.37) % 1 + (i * 0.71) % 1 + (i * 0.13) % 1 - 1.5), gy = ((i * 0.51) % 1 + (i * 0.29) % 1 + (i * 0.83) % 1 - 1.5), gz = ((i * 0.19) % 1 + (i * 0.61) % 1 + (i * 0.97) % 1 - 1.5);
          var w = L.p.clone().add(rt.clone().multiplyScalar(gx * spread)).add(upv.clone().multiplyScalar(gy * spread * 0.7)).add(f.clone().multiplyScalar(gz * spread * 1.3));
          pos[i*3] = w.x; pos[i*3+1] = w.y; pos[i*3+2] = w.z;
          // Kordylewski dust: faint, reddish-brown (scattered sunlight off silicate dust)
          col[i*3] = 0.55; col[i*3+1] = 0.30; col[i*3+2] = 0.20;
          sz[i] = RR * (0.5 + 1.2 * (((i * 0.44) % 1))); al[i] = 0.05 + 0.06 * (((i * 0.66) % 1));   // VERY faint — fainter than the gegenschein
        }
        var cloud = gaussianCloud(pos, col, sz, al, 0xffb48a); cloud.name = 'kordylewski-' + L.n; group.add(cloud);
      });
    }

    // ── AIRGLOW — the thin green O(557.7nm) limb line at ~90 km + a fainter red 630nm shell ──
    function airglowShell(altKm, color, strength, power) {
      var r = RR * (1 + altKm / 6371);
      var m = new T.Mesh(new T.SphereGeometry(r, 96, 48), new T.ShaderMaterial({
        transparent: true, side: T.BackSide, depthWrite: false, blending: T.AdditiveBlending,
        uniforms: { uColor: { value: new T.Color(color) }, uSun: { value: sunDir }, uK: { value: strength }, uP: { value: power } },
        vertexShader: 'varying vec3 vWPos; varying vec3 vWN; void main(){ vWPos=(modelMatrix*vec4(position,1.0)).xyz; vWN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vWPos; varying vec3 vWN; uniform vec3 uColor; uniform vec3 uSun; uniform float uK; uniform float uP;\n'
          + 'void main(){ vec3 V=normalize(cameraPosition-vWPos);\n'
          + '  float limb=pow(1.0-abs(dot(V,normalize(vWN))), uP);\n'                        // razor-thin only at the limb
          + '  float night=clamp(-dot(normalize(vWN),uSun)*0.5+0.6, 0.35, 1.0);\n'          // brightest on the night limb
          + '  gl_FragColor=vec4(uColor, limb*uK*night); }'
      }));
      return m;
    }
    group.add(airglowShell(90, 0x2fff9c, 0.6, 8.0));    // 557.7nm atomic-oxygen green — the famous ISS line
    group.add(airglowShell(150, 0xff5a4a, 0.22, 6.0));  // 630nm red oxygen, higher + fainter

    // ── AURORA — green→red curtain ovals at both geomagnetic poles (plasma glow) ──
    function auroraOval(poleSign) {
      // geomagnetic pole ≈ 80.7°N / 72.7°W (north); tilt the oval ~10° off the spin axis toward it.
      var tilt = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), poleSign * 9.7 * Math.PI / 180);
      var colat = 23 * Math.PI / 180;         // oval at ~67° magnetic latitude → 23° from the pole
      var rBot = RR * (1 + 100 / 6371), rTop = RR * (1 + 320 / 6371);   // 100 km → 320 km curtains
      var SEG = 220, ringR = Math.sin(colat), ringY = Math.cos(colat) * poleSign;
      var pos = new Float32Array(SEG * 6 * 3), col = new Float32Array(SEG * 6 * 3), idx = 0;
      for (var s = 0; s < SEG; s++) {
        var a0 = (s / SEG) * Math.PI * 2, a1 = ((s + 1) / SEG) * Math.PI * 2;
        // two triangles per segment forming a vertical ribbon quad (bottom ring → top ring)
        var quad = [[a0, 0], [a1, 0], [a1, 1], [a0, 0], [a1, 1], [a0, 1]];
        for (var q = 0; q < 6; q++) {
          var a = quad[q][0], up = quad[q][1], rr = up ? rTop : rBot;
          var v = new T.Vector3(Math.cos(a) * ringR * rr, ringY * rr, Math.sin(a) * ringR * rr).applyQuaternion(tilt);
          pos[idx*3] = v.x; pos[idx*3+1] = v.y; pos[idx*3+2] = v.z;
          // green (557.7, low) → red (630, high) by altitude — the real species gradient
          if (up) { col[idx*3] = 0.9; col[idx*3+1] = 0.15; col[idx*3+2] = 0.35; }
          else { col[idx*3] = 0.15; col[idx*3+1] = 1.0; col[idx*3+2] = 0.45; }
          idx++;
        }
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
      var mat = new T.ShaderMaterial({
        transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true,
        uniforms: { uTime: { value: 0 } },
        vertexShader: 'varying vec3 vC; varying vec3 vP; void main(){ vC=color; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vC; varying vec3 vP; uniform float uTime;\n'
          + 'float h(float x){ return fract(sin(x*127.1)*43758.5); }\n'
          + 'void main(){ float ang=atan(vP.z, vP.x);\n'
          + '  float curtain = 0.5 + 0.5*sin(ang*26.0 + uTime*1.2) * sin(ang*11.0 - uTime*0.7);\n'   // field-aligned shimmer
          + '  float a = curtain*curtain * 0.5;\n'
          + '  gl_FragColor = vec4(vC, a); }'
      });
      var mesh = new T.Mesh(g, mat); mesh.name = 'aurora-' + (poleSign > 0 ? 'N' : 'S');
      tickers.push(function (t) { mat.uniforms.uTime.value = t; });
      return mesh;
    }
    group.add(auroraOval(1)); group.add(auroraOval(-1));

    (function tick() { window.requestAnimationFrame(tick); var t = clk.getElapsedTime(); for (var i = 0; i < tickers.length; i++) tickers[i](t); })();

    window.__fieldVolumetrics = { group: group, organs: function () { return group.children.length; } };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 400); });
  else setTimeout(boot, 400);
})();
