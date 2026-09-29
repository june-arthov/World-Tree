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
    try { sc = (window.__earthRoot || scene); er = earth; RR = R; } catch (e) { return; }    // field core not loaded — stand down (Plan 23 P3: target earthRoot)
    if (!T || !sc || !er || !RR) return;

    // ── sun direction from EARTH CENTER (the terminator axis) ──
    var sunDirC = new T.Vector3(1, 0, 0);
    try { sunDirC = sunLight.position.clone().normalize(); } catch (e) {}

    // ── EARTH: custom day/night/specular physical shader (Tier B) ──
    function makeEarthMaterial(dayTex, nightTex, waterTex, reliefTex, normalTex, heightTex) {
      return new T.ShaderMaterial({
        uniforms: {
          dayMap: { value: dayTex },
          nightMap: { value: nightTex },
          uSunDir: { value: sunDirC },
          uSunColor: { value: new T.Color(0xfff5e8) },
          uAmbient: { value: new T.Color(sun.altitude > 0 ? 0x2a3a4a : 0x202a35) },
          uSpecular: { value: 0.55 },
          uShininess: { value: 96.0 },
          uNightIntensity: { value: 4.5 },
          waterMask: { value: waterTex || null },
          reliefMap: { value: reliefTex || null },
          uHasMask: { value: waterTex ? 1.0 : 0.0 },
          uRelief: { value: 0.0 },
          normalMapT: { value: normalTex || null },
          uNormalStrength: { value: normalTex ? 0.85 : 0.0 },
          uTwilight: { value: 0.08 },
          heightMap: { value: heightTex || null },
          uTerrainHeight: { value: heightTex ? 1.2 : 0.0 },
          uSeaLevel: { value: 0.02 }
        },
        vertexShader:
          'varying vec2 vUv;\n'
          + 'varying vec3 vNormal;\n'
          + 'varying vec3 vWorldPos;\n'
          + 'uniform sampler2D heightMap;\n'
          + 'uniform sampler2D waterMask;\n'
          + 'uniform float uTerrainHeight;\n'
          + 'uniform float uSeaLevel;\n'
          + 'void main(){\n'
          + '  vUv = uv;\n'
          + '  float h = texture2D(heightMap, uv).r;\n'
          + '  float water = step(0.39, texture2D(waterMask, uv).r);\n'
          + '  float displace = (h - uSeaLevel) * (1.0 - water);\n'
          + '  vec3 pos = position + normal * displace * uTerrainHeight;\n'
          + '  vNormal = normalize(mat3(modelMatrix) * normal);\n'
          + '  vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;\n'
          + '  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);\n'
          + '}',
        fragmentShader:
          'uniform sampler2D dayMap;\n'
          + 'uniform sampler2D nightMap;\n'
          + 'uniform vec3 uSunDir;\n'
          + 'uniform vec3 uSunColor;\n'
          + 'uniform vec3 uAmbient;\n'
          + 'uniform float uSpecular;\n'
          + 'uniform float uShininess;\n'
          + 'uniform float uNightIntensity;\n'
          + 'uniform sampler2D waterMask;\n'
          + 'uniform sampler2D reliefMap;\n'
          + 'uniform float uHasMask;\n'
          + 'uniform float uRelief;\n'
          + 'uniform float uTwilight;\n'
          + 'uniform sampler2D normalMapT;\n'
          + 'uniform float uNormalStrength;\n'
          + 'varying vec2 vUv;\n'
          + 'varying vec3 vNormal;\n'
          + 'varying vec3 vWorldPos;\n'
          + 'void main(){\n'
          + '  vec3 N = normalize(vNormal);\n'
          + '  vec3 L = normalize(uSunDir);\n'
          + '  vec3 V = normalize(cameraPosition - vWorldPos);\n'
          + '  float NdotL = dot(N, L);\n'
          + '  vec3 day = pow(texture2D(dayMap, vUv).rgb, vec3(2.2));\n'
          + '  vec3 night = pow(texture2D(nightMap, vUv).rgb, vec3(2.2));\n'
          + '  float diff = smoothstep(-0.12, 0.12, NdotL);\n'
          + '  vec3 H = normalize(L + V);\n'
          + '  float specAngle = max(dot(N, H), 0.0);\n'
          // WATER: the real OSM land/water mask (128/255 water, 75/255 land - verified by
          // sampling known points 2026-07-28). The old colour heuristic below is kept as the
          // fallback for when the mask fails to load: it read dark forest and shadowed terrain
          // as water (false sun glint) and missed turquoise shelf seas entirely.
          + '  float wHeur = step(0.05, day.b - day.r) * step(day.r + day.g + day.b, 0.85) * step(0.02, day.b - day.g);\n'
          + '  float wMask = step(0.39, texture2D(waterMask, vUv).r);\n'
          + '  float water = mix(wHeur, wMask, uHasMask);\n'
          // TRUE SURFACE NORMALS, from real elevation (GEBCO_08 via NASA Visible Earth,
          // verified as elevation not shaded relief: Everest 219, Tibet 207, ocean flat 4).
          // Unlike the relief.jpg albedo trick this carries orientation, so ranges shade from
          // OUR sun and their shadows swing as the terminator crosses them.
          // Tangent frame is built here because this is a custom ShaderMaterial - three does
          // not wire normalMap for us. cross(ref, N) degenerates at the poles where N is
          // parallel to +Y, so the reference axis flips there.
          // MASKED TO LAND: the DEM clamps every ocean pixel to one value, so each coastline is
          // a hard step. Unmasked, every shore on Earth would wear a cliff-shaped ridge.
          + '  vec3 nref = abs(N.y) > 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);\n'
          + '  vec3 nEast = normalize(cross(nref, N));\n'
          + '  vec3 nNorth = normalize(cross(N, nEast));\n'
          + '  vec3 nTex = texture2D(normalMapT, vUv).xyz * 2.0 - 1.0;\n'
          + '  vec3 Np = normalize(N + (nEast * nTex.x + nNorth * nTex.y) * (uNormalStrength * (1.0 - water)));\n'
          // NdotL, diff and specAngle were all derived from the smooth normal above - redo them
          + '  NdotL = dot(Np, L);\n'
          + '  diff = smoothstep(-0.12, 0.12, NdotL);\n'
          + '  specAngle = max(dot(Np, H), 0.0);\n'
          + '  float spec = pow(specAngle, uShininess) * water * uSpecular * max(NdotL, 0.0);\n'
          // RELIEF: shaded-relief greyscale modulates the LAND albedo, centred on its own mean
          // (0.19) so it lightens highlands and darkens lowlands without shifting overall
          // exposure. NOT a normal map - it is pre-shaded imagery, so its baked light direction
          // cannot follow our sun. GIBS elevation layers (GMTED2010, ASTER_GDEM_*) return XML
          // errors on both endpoints and there is no heightmap on disk, so true normals are out
          // of reach for now. Kept gentle for that reason.
          + '  float relief = texture2D(reliefMap, vUv).r;\n'
          + '  float reliefMul = 1.0 + (relief - 0.19) * 1.4;\n'
          + '  vec3 dayS = day * mix(1.0, reliefMul, uRelief * (1.0 - water));\n'
          // ATMOSPHERIC REDDENING: near the terminator the sun's path through air is long, so
          // blue scatters out and the surviving light goes orange - the sunrise/sunset limb.
          // Previously the day side was lit by one flat uSunColor all the way to the edge.
          + '  float grazing = 1.0 - smoothstep(0.0, 0.20, NdotL);\n'
          + '  vec3 sunTint = mix(uSunColor, vec3(1.0, 0.42, 0.16), grazing * 0.55);\n'
          + '  vec3 litDay = dayS * (uAmbient + sunTint * max(NdotL, 0.0)) + vec3(spec);\n'
          + '  float nl = dot(night, vec3(0.299, 0.587, 0.114));\n'
          + '  nl = max(0.0, nl - 0.0035);\n'                                    // drop the blue land wash
          + '  vec3 litNight = vec3(1.0, 0.76, 0.46) * nl * uNightIntensity;\n'  // sodium-amber, like real city light
          + '  vec3 col = mix(litNight, litDay, diff);\n'
          // a narrow warm band right on the day/night boundary - lit air seen edge-on
          + '  float twilight = exp(-NdotL * NdotL * 42.0);\n'
          + '  col += vec3(1.0, 0.40, 0.15) * twilight * uTwilight;\n'
          + '  gl_FragColor = vec4(col, 1.0);\n'
          + '}',
        toneMapped: true
      });
    }

    var dayLoader = new Promise(function (resolve) {
      new T.TextureLoader().load('/api/forge/field/earth-bm.jpg', function (t) {
        resolve(t);
      }, undefined, function () { resolve(null); });
    });
    var nightLoader = new Promise(function (resolve) {
      new T.TextureLoader().load('/api/forge/field/earth-night.jpg', function (t) {
        resolve(t);
      }, undefined, function () { resolve(null); });
    });
    // optional: resolve(null) on failure so the globe still renders with the fallbacks
    function optionalTex(url) {
      return new Promise(function (resolve) {
        new T.TextureLoader().load(url, function (t) { resolve(t); }, undefined, function () { resolve(null); });
      });
    }
    var waterLoader = optionalTex('/api/forge/field/landwater.png');
    var reliefLoader = optionalTex('/api/forge/field/relief.jpg');
    var normalLoader = optionalTex('/api/forge/field/earth-normal.png');
    var heightLoader = optionalTex('/api/forge/field/height.png');
    Promise.all([dayLoader, nightLoader, waterLoader, reliefLoader, normalLoader, heightLoader]).then(function (texs) {
      var dayTex = texs[0], nightTex = texs[1];
      if (!dayTex || !nightTex) return;
      try { er.material.dispose(); } catch (e) {}
      er.material = makeEarthMaterial(dayTex, nightTex, texs[2], texs[3], texs[4], texs[5]);
    });

    // ── ATMOSPHERE: Rayleigh + Mie single-scattering shell (Tier B) ──
    try {
      var oldShell = null;
      sc.traverse(function (o) { if (o.isMesh && o.material && o.material.isShaderMaterial && o.geometry && o.geometry.parameters && Math.abs((o.geometry.parameters.radius || 0) - RR * 1.025) < 0.01) oldShell = o; });
      if (oldShell) sc.remove(oldShell);

      var PLANET_R_KM = 6371.0;
      var ATMOS_R_KM = 6471.0;                 // ~100 km atmosphere shell
      var SCALE_KM_PER_UNIT = PLANET_R_KM / RR;

      var atmo = new T.Mesh(new T.SphereGeometry(ATMOS_R_KM / SCALE_KM_PER_UNIT, 128, 64), new T.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: true, blending: T.AdditiveBlending, side: T.DoubleSide,
        uniforms: {
          uSunDir: { value: sunDirC },
          uPlanetRadius: { value: PLANET_R_KM },
          uAtmosphereRadius: { value: ATMOS_R_KM },
          uScale: { value: SCALE_KM_PER_UNIT },
          uBetaRayleigh: { value: new T.Vector3(5.8e-6, 1.35e-5, 3.31e-5) },
          uBetaMie: { value: new T.Vector3(4.0e-6, 4.0e-6, 4.0e-6) },
          uHRayleigh: { value: 8.0 },
          uHMie: { value: 1.2 },
          uG: { value: 0.76 },
          uSunIntensity: { value: 45.0 },
          uSamples: { value: 8.0 },
          uLightSamples: { value: 4.0 }
        },
        vertexShader:
          'varying vec3 vWorldPos;\n'
          + 'void main(){\n'
          + '  vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;\n'
          + '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n'
          + '}',
        fragmentShader:
          'uniform vec3 uSunDir;\n'
          + 'uniform float uPlanetRadius;\n'
          + 'uniform float uAtmosphereRadius;\n'
          + 'uniform float uScale;\n'
          + 'uniform vec3 uBetaRayleigh;\n'
          + 'uniform vec3 uBetaMie;\n'
          + 'uniform float uHRayleigh;\n'
          + 'uniform float uHMie;\n'
          + 'uniform float uG;\n'
          + 'uniform float uSunIntensity;\n'
          + 'uniform float uSamples;\n'
          + 'uniform float uLightSamples;\n'
          + 'varying vec3 vWorldPos;\n'
          + 'const float PI = 3.14159265359;\n'
          + 'vec2 raySphere(vec3 r0, vec3 rd, float r){\n'
          + '  float b = dot(r0, rd);\n'
          + '  float c = dot(r0, r0) - r * r;\n'
          + '  float det = b * b - c;\n'
          + '  if (det < 0.0) return vec2(-1.0, -1.0);\n'
          + '  float sd = sqrt(det);\n'
          + '  return vec2(-b - sd, -b + sd);\n'
          + '}\n'
          + 'float opticalDepth(vec3 p, vec3 dir, float len, float H){\n'
          + '  float ds = len / uLightSamples;\n'
          + '  float d = 0.0;\n'
          + '  for (float i = 0.0; i < 8.0; i += 1.0){\n'
          + '    if (i >= uLightSamples) break;\n'
          + '    vec3 s = p + dir * (i + 0.5) * ds;\n'
          + '    float h = length(s) - uPlanetRadius;\n'
          + '    d += exp(-h / H) * ds;\n'
          + '  }\n'
          + '  return d;\n'
          + '}\n'
          + 'void main(){\n'
          + '  vec3 r0 = cameraPosition * uScale;\n'
          + '  vec3 rd = normalize(vWorldPos * uScale - r0);\n'
          + '  vec2 atmosHit = raySphere(r0, rd, uAtmosphereRadius);\n'
          + '  if (atmosHit.y < 0.0) discard;\n'
          + '  float tStart = max(atmosHit.x, 0.0);\n'
          + '  float tEnd = atmosHit.y;\n'
          + '  vec2 planetHit = raySphere(r0, rd, uPlanetRadius);\n'
          + '  if (planetHit.x > 0.0) tEnd = min(tEnd, planetHit.x);\n'
          + '  float len = tEnd - tStart;\n'
          + '  if (len <= 0.0) discard;\n'
          + '  float ds = len / uSamples;\n'
          + '  vec3 sunDir = normalize(uSunDir);\n'
          + '  float mu = dot(rd, sunDir);\n'
          + '  float rayleighPhase = (3.0 / (16.0 * PI)) * (1.0 + mu * mu);\n'
          + '  float g2 = uG * uG;\n'
          + '  float miePhase = (3.0 / (8.0 * PI)) * ((1.0 - g2) * (1.0 + mu * mu)) / ((2.0 + g2) * pow(1.0 + g2 - 2.0 * uG * mu, 1.5));\n'
          + '  vec3 totalR = vec3(0.0);\n'
          + '  vec3 totalM = vec3(0.0);\n'
          + '  float opticalDepthR = 0.0;\n'
          + '  float opticalDepthM = 0.0;\n'
          + '  for (float i = 0.0; i < 32.0; i += 1.0){\n'
          + '    if (i >= uSamples) break;\n'
          + '    float t = tStart + (i + 0.5) * ds;\n'
          + '    vec3 P = r0 + rd * t;\n'
          + '    float h = length(P) - uPlanetRadius;\n'
          + '    float hr = exp(-h / uHRayleigh) * ds;\n'
          + '    float hm = exp(-h / uHMie) * ds;\n'
          + '    opticalDepthR += hr;\n'
          + '    opticalDepthM += hm;\n'
          + '    vec2 sunAtmos = raySphere(P, sunDir, uAtmosphereRadius);\n'
          + '    float sunLen = sunAtmos.y;\n'
          + '    vec2 sunPlanet = raySphere(P, sunDir, uPlanetRadius);\n'
          + '    bool shadow = sunPlanet.x > 0.0 && sunPlanet.x < sunLen;\n'
          + '    vec3 transmittance = vec3(0.0);\n'
          + '    if (!shadow){\n'
          + '      float odR = opticalDepth(P, sunDir, sunLen, uHRayleigh);\n'
          + '      float odM = opticalDepth(P, sunDir, sunLen, uHMie);\n'
          + '      transmittance = exp(-(uBetaRayleigh * (opticalDepthR + odR) + uBetaMie * (opticalDepthM + odM)));\n'
          + '    }\n'
          + '    totalR += hr * transmittance;\n'
          + '    totalM += hm * transmittance;\n'
          + '  }\n'
          + '  vec3 color = (uBetaRayleigh * totalR * rayleighPhase + uBetaMie * totalM * miePhase) * uSunIntensity;\n'
          + '  gl_FragColor = vec4(color, 1.0);\n'
          + '}'
      }));
      sc.add(atmo);
    } catch (e) {}

    // ── ☁️ THE LIVING CLOUD VEIL (bd 3jd) — NASA Blue Marble cloud fraction as an alphaMap on a
    // shell just above the surface, drifting slowly. Lambert: lit by the same sun, dark at night.
    try {
      var clouds = new T.Mesh(new T.SphereGeometry(RR * 1.012, 96, 96),
        new T.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, opacity: 0.5 }));
      clouds.visible = false; clouds.position.copy(er.position); sc.add(clouds);
      window.__clouds = clouds;   // expose for the layer outliner (dreamfield1/lib/earth-layers.js)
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
        cb.className = 'scape-ui hudl-panel'; cb.onclick = toggleConstellations; document.body.appendChild(cb);
      } catch (e) {}
      // credit (Gaia DR2 terms)
      var at = document.getElementById('stats');
      if (at && at.parentNode && !document.getElementById('fd-skycredit')) {
        var cr = document.createElement('div'); cr.id = 'fd-skycredit'; cr.className = 'hudl-panel';
        cr.style.cssText = 'position:fixed;bottom:2px;right:8px;z-index:5;color:#22333d;font-size:8.5px;pointer-events:auto';
        cr.textContent = 'star map: NASA/GSFC SVS · Gaia DR2: ESA/Gaia/DPAC · stars: Yale BSC5P';
        document.body.appendChild(cr);
      }
    } catch (e) {}

    // ── THE 108-MILE GATE — golden ring above the North Pole ──
    var gateR = RR * (1 + GATE_ALT_KM / 6371);
    // Master read this as "a white ellipse at the pole" — a fair reading, because ADDITIVE blending at
    // 0.9 opacity over the bright polar ice saturates all three channels and a gold ring comes out hard
    // white, with a 10-segment tube giving it a faceted, wireframe-ish edge. It is not an artifact, it
    // is the Gate, so it is made to LOOK like one: a warmer gold that survives being added to a bright
    // background, half the opacity, a round 24-segment tube, and a second wider ring as a soft halo.
    // Named, so the next audit can identify it in one line instead of raycasting for it.
    var gateMat = new T.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.45,
      blending: T.AdditiveBlending, depthWrite: false });
    var gate = new T.Mesh(new T.TorusGeometry(RR * 0.16, RR * 0.0055, 24, 128), gateMat);
    gate.name = 'the-108-mile-gate';
    gate.position.set(0, gateR, 0); gate.rotation.x = Math.PI / 2; sc.add(gate);
    var gateHalo = new T.Mesh(new T.TorusGeometry(RR * 0.16, RR * 0.022, 16, 96),
      new T.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.10,
        blending: T.AdditiveBlending, depthWrite: false }));
    gateHalo.name = 'the-108-mile-gate-halo';
    gateHalo.position.copy(gate.position); gateHalo.rotation.x = Math.PI / 2; sc.add(gateHalo);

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
