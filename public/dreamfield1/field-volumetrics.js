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
    try { sc = (window.__earthRoot || scene); er = earth; RR = R; moonP = (typeof moonPos !== 'undefined') ? moonPos : null; } catch (e) { return; }
    if (!T || !sc || !RR) return;
    try { sunDir = sunLight.position.clone().normalize(); } catch (e) { sunDir = new T.Vector3(1, 0.2, 0.3).normalize(); }
    // ⚙ tier-aware budget (reads the P6 capability profile): low-end devices get a lighter sky —
    // fewer dust splats, a coarser aurora ring, and the faintest organs skipped entirely.
    var LOW = !!window.__lowGfx || (window.__caps && window.__caps.tier === 'low');
    var HIGH = window.__caps && window.__caps.tier === 'high';
    var KORD_N = LOW ? 220 : (HIGH ? 900 : 700);       // Kordylewski splats per L-point
    var AUR_SEG = LOW ? 90 : 220;                       // aurora ribbon segments
    var SKIP_FAINT = LOW;                               // drop the near-invisible organs (zodiacal, noctilucent) on low-end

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
      [{ p: rotY(moonP.clone(), 60), n: 'L4' }, { p: rotY(moonP.clone(), -60), n: 'L5' }].forEach(function (L) {
        var N = KORD_N, spread = RR * 2.6;    // tier-aware splat count (LOW 220 / mid 700 / HIGH 900)
        var pos = new Float32Array(N * 3), col = new Float32Array(N * 3), sz = new Float32Array(N), al = new Float32Array(N);
        // build the local frame at the Lagrange point
        var f = L.p.clone().normalize(), rt = new T.Vector3().crossVectors(f, new T.Vector3(0, 1, 0)).normalize(), upv = new T.Vector3().crossVectors(rt, f).normalize();
        for (var i = 0; i < N; i++) {
          // gaussian-ish blob (sum of uniforms → bell), flattened along the line of centers (tidal shape)
          var gx = ((i * 0.37) % 1 + (i * 0.71) % 1 + (i * 0.13) % 1 - 1.5), gy = ((i * 0.51) % 1 + (i * 0.29) % 1 + (i * 0.83) % 1 - 1.5), gz = ((i * 0.19) % 1 + (i * 0.61) % 1 + (i * 0.97) % 1 - 1.5);
          var w = L.p.clone().add(rt.clone().multiplyScalar(gx * spread)).add(upv.clone().multiplyScalar(gy * spread * 0.7)).add(f.clone().multiplyScalar(gz * spread * 1.3));
          pos[i*3] = w.x; pos[i*3+1] = w.y; pos[i*3+2] = w.z;
          // Kordylewski dust (DeepSeek cross-check): NEUTRAL GRAY slightly reddened by the solar
          // spectrum off silicate dust — not brown; ~6–15× fainter than the gegenschein (30–50 vs
          // ~200 S10). ~6° across as seen from Earth.
          col[i*3] = 0.52; col[i*3+1] = 0.47; col[i*3+2] = 0.43;
          sz[i] = RR * (0.5 + 1.2 * (((i * 0.44) % 1))); al[i] = 0.04 + 0.05 * (((i * 0.66) % 1));   // VERY faint — fainter than the gegenschein
        }
        var cloud = gaussianCloud(pos, col, sz, al, 0xfff0e6); cloud.name = 'kordylewski-' + L.n; group.add(cloud);
        // the clouds LIBRATE in a ~2°×3° tadpole around the exact Lagrange point (period ~89 days,
        // per DeepSeek/Hermes) — a slow drift of the whole patch, not a fixed pin.
        (function (node, base) { tickers.push(function (t) { var a = t * 0.0007; node.position.set(Math.cos(a) * RR * 1.6, Math.sin(a * 1.5) * RR * 1.0, Math.sin(a) * RR * 1.6); }); })(cloud);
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
    function auroraOval(poleSign, colatDeg, bright) {
      // geomagnetic pole ≈ 80.7°N / 72.7°W (north); tilt the oval ~10° off the spin axis toward it.
      var tilt = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), poleSign * 9.7 * Math.PI / 180);
      var colat = (colatDeg || 23) * Math.PI / 180;   // Kp-driven: 23° (Kp0, ~67° maglat) → wider in storms
      var rBot = RR * (1 + 100 / 6371), rTop = RR * (1 + 320 / 6371);   // 100 km → 320 km curtains
      var SEG = AUR_SEG, ringR = Math.sin(colat), ringY = Math.cos(colat) * poleSign;
      var pos = new Float32Array(SEG * 6 * 3), col = new Float32Array(SEG * 6 * 3), idx = 0;
      for (var s = 0; s < SEG; s++) {
        var a0 = (s / SEG) * Math.PI * 2, a1 = ((s + 1) / SEG) * Math.PI * 2;
        // two triangles per segment forming a vertical ribbon quad (bottom ring → top ring)
        var quad = [[a0, 0], [a1, 0], [a1, 1], [a0, 0], [a1, 1], [a0, 1]];
        for (var q = 0; q < 6; q++) {
          var a = quad[q][0], up = quad[q][1], rr = up ? rTop : rBot;
          var v = new T.Vector3(Math.cos(a) * ringR * rr, ringY * rr, Math.sin(a) * ringR * rr).applyQuaternion(tilt);
          pos[idx*3] = v.x; pos[idx*3+1] = v.y; pos[idx*3+2] = v.z;
          // altitude→species colour (DeepSeek/Kimi cross-check): violet N2+ 427.8nm at the very
          // bottom edge (100–150 km) → green O 557.7nm (dominant, ~100–120 km) → red O 630nm (200–320
          // km, top). rr∈[rBot..rTop] via `up`; the bottom third gets the violet fringe.
          if (up) { col[idx*3] = 0.92; col[idx*3+1] = 0.14; col[idx*3+2] = 0.36; }              // red top
          else { col[idx*3] = 0.30; col[idx*3+1] = 0.85; col[idx*3+2] = 0.75; }                 // green base with a cool violet-blue bias (the N2+ fringe)
          idx++;
        }
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
      var mat = new T.ShaderMaterial({
        transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true,
        uniforms: { uTime: { value: 0 }, uBright: { value: (bright == null ? 0.5 : bright) } },
        vertexShader: 'varying vec3 vC; varying vec3 vP; void main(){ vC=color; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vC; varying vec3 vP; uniform float uTime; uniform float uBright;\n'
          + 'void main(){ float ang=atan(vP.z, vP.x);\n'
          + '  float curtain = 0.5 + 0.5*sin(ang*26.0 + uTime*1.2) * sin(ang*11.0 - uTime*0.7);\n'   // field-aligned shimmer
          + '  float a = curtain*curtain * uBright;\n'
          + '  gl_FragColor = vec4(vC, a); }'
      });
      var mesh = new T.Mesh(g, mat); mesh.name = 'aurora-' + (poleSign > 0 ? 'N' : 'S');
      tickers.push(function (t) { mat.uniforms.uTime.value = t; });
      return mesh;
    }
    var auroraN = auroraOval(1, 23, 0.5), auroraS = auroraOval(-1, 23, 0.5);
    group.add(auroraN); group.add(auroraS);

    // ⚡ LIVE SPACE WEATHER — rebuild the ovals from the real NOAA planetary Kp: higher Kp expands the
    // oval equatorward (maglat 67° at Kp0 → ~58° at Kp6) and brightens it. Refreshed every 15 min.
    function applyKp() {
      fetch('/api/forge/field/spaceweather').then(function (r) { return r.json(); }).then(function (sw) {
        var kp = (sw && isFinite(sw.kp)) ? sw.kp : 2;
        var colat = 23 + 1.5 * kp;                 // equatorward with activity
        var bright = 0.4 + 0.11 * kp;              // brighter in storms
        [auroraN, auroraS].forEach(function (m) { try { group.remove(m); m.geometry.dispose(); m.material.dispose(); } catch (e) {} });
        auroraN = auroraOval(1, colat, bright); auroraS = auroraOval(-1, colat, bright);
        group.add(auroraN); group.add(auroraS);
        var el = document.getElementById('stats');
        if (el && !document.getElementById('fd-kp')) {
          var k = document.createElement('div'); k.id = 'fd-kp'; k.className = 'hudl-panel';
          k.style.cssText = 'position:fixed;bottom:16px;right:8px;z-index:5;font-size:10px;pointer-events:auto';
          document.body.appendChild(k);
        }
        var kel = document.getElementById('fd-kp');
        if (kel) { kel.innerHTML = '⚡ live aurora · Kp ' + kp + ' <span style="color:' + (kp >= 5 ? '#ff6a4a' : kp >= 4 ? '#ffd77e' : '#3fb98a') + '">' + (sw.level || '') + '</span> <span style="color:#22333d">(NOAA SWPC)</span>'; }
      }).catch(function () {});
    }
    applyKp(); setInterval(applyKp, 15 * 60000);

    // ── ZODIACAL LIGHT + GEGENSCHEIN — sunlight scattered off interplanetary dust along the ecliptic
    // (DeepSeek: ~60 S10 zodiacal at 30° elongation, gegenschein ~200 S10 & ~10° at the anti-solar
    // point; G2V solar colour slightly reddened). A single faint additive shell — one draw call.
    if (!SKIP_FAINT) (function () {
      var eclN = new T.Vector3(0, Math.cos(23.44 * Math.PI / 180), Math.sin(23.44 * Math.PI / 180)).normalize();  // ecliptic pole ≈ 23.44° off the spin axis
      var zl = new T.Mesh(new T.SphereGeometry(RR * 96, 64, 32), new T.ShaderMaterial({
        transparent: true, side: T.BackSide, depthWrite: false, blending: T.AdditiveBlending, fog: false,
        uniforms: { uSun: { value: sunDir }, uEcl: { value: eclN }, uCol: { value: new T.Color(0.95, 0.86, 0.72) } },
        vertexShader: 'varying vec3 vWN; void main(){ vWN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vWN; uniform vec3 uSun; uniform vec3 uEcl; uniform vec3 uCol;\n'
          + 'void main(){ vec3 N=normalize(vWN);\n'
          + '  float band = exp(-pow(dot(N,uEcl),2.0)*22.0);\n'                    // bright in the ecliptic plane
          + '  float toSun = max(0.0, dot(N,uSun));\n'
          + '  float zl = band * (0.35 + 0.9*pow(toSun,3.0));\n'                   // brightens toward the Sun (the zodiacal cone)
          + '  float geg = smoothstep(0.985, 1.0, dot(N,-uSun)) * band * 1.1;\n'   // the gegenschein at the anti-solar point (~10°)
          + '  float a = (zl + geg) * 0.05;\n'                                      // very faint
          + '  gl_FragColor = vec4(uCol, a); }'
      }));
      zl.renderOrder = -1; group.add(zl);
    })();

    // ── NOCTILUCENT CLOUDS — ~83 km electric-blue mesospheric clouds, on the SUMMER pole (50–65° lat).
    // Season from the real month: N summer May–Aug, S summer Nov–Feb. A thin bright cap ring.
    if (!SKIP_FAINT) (function () {
      var m = (new Date()).getUTCMonth();   // 0=Jan
      var north = (m >= 4 && m <= 7);        // May–Aug → northern summer
      var south = (m >= 10 || m <= 1);       // Nov–Feb → southern summer
      if (!north && !south) return;          // NLC season is the polar summer only
      var sign = north ? 1 : -1;
      var rN = RR * (1 + 83 / 6371);
      // a band between 50° and 65° latitude on the summer pole (colatitude 25°–40°)
      var geo = new T.SphereGeometry(rN, 96, 48, 0, Math.PI * 2, north ? 0 : Math.PI * 0.72, Math.PI * 0.22);
      var mesh = new T.Mesh(geo, new T.ShaderMaterial({
        transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, fog: false,
        uniforms: { uTime: { value: 0 }, uSun: { value: sunDir } },
        vertexShader: 'varying vec3 vWN; varying vec3 vP; void main(){ vWN=normalize(mat3(modelMatrix)*normal); vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vWN; varying vec3 vP; uniform float uTime; uniform vec3 uSun;\n'
          + 'void main(){ float twilight = smoothstep(0.35, -0.15, dot(normalize(vWN), uSun));\n'   // lit by sun from below — brightest at the twilight edge
          + '  float ripple = 0.6 + 0.4*sin(atan(vP.z,vP.x)*40.0 + uTime*0.5) * sin(vP.y*0.6 + uTime*0.3);\n'  // billow structure
          + '  gl_FragColor = vec4(0.55, 0.78, 1.0, twilight*ripple*0.16); }'                       // electric blue-white
      }));
      mesh.name = 'noctilucent'; group.add(mesh);
      tickers.push(function (t) { mesh.material.uniforms.uTime.value = t; });
    })();

    (function tick() { window.requestAnimationFrame(tick); var t = clk.getElapsedTime(); for (var i = 0; i < tickers.length; i++) tickers[i](t); })();

    window.__fieldVolumetrics = { group: group, organs: function () { return group.children.length; } };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 400); });
  else setTimeout(boot, 400);
})();
