// ==========================================================================
// Theater — standalone client engine.  Own Three.js scene, own login, own WS.
// NO dependency on dashboard app.js or the room system. Talks only to the
// clean presence server at wss://<host>/theater/ws.
// ==========================================================================
(function () {
  'use strict';

  // ---- config ----
  var SUPABASE_URL = '';   // Supabase decommissioned 2026-07-17 — bundle removed; sb stays null (guarded below)
  var SUPABASE_KEY = '';
  var EYE = 1.6, HALL = 24, half = HALL / 2;

  var sb = (window.supabase && window.supabase.createClient)
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

  var $ = function (id) { return document.getElementById(id); };
  var errEl = $('err');

  // ====================================================================
  // AUTH
  // ====================================================================
  function showErr(m) { if (errEl) errEl.textContent = m || ''; }

  function startIfSession() {
    if (!sb) { showErr('Auth SDK failed to load. Disable blockers + reload.'); return; }
    sb.auth.getSession().then(function (r) {
      var s = r && r.data && r.data.session;
      if (s && s.access_token) { enter(s.access_token, s.user); }
    });
  }

  function bindLogin() {
    $('loginBtn').addEventListener('click', function () {
      if (!sb) return showErr('Auth unavailable.');
      var email = $('em').value.trim(), pw = $('pw').value;
      if (!email || !pw) return showErr('Email and password required.');
      showErr('');
      sb.auth.signInWithPassword({ email: email, password: pw }).then(function (r) {
        if (r.error) return showErr(r.error.message);
        enter(r.data.session.access_token, r.data.user);
      });
    });
    $('googleBtn').addEventListener('click', function () {
      if (!sb) return showErr('Auth unavailable.');
      sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + '/theater/' }
      }).then(function (r) { if (r.error) showErr(r.error.message); });
    });
    $('pw').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('loginBtn').click(); });
  }

  // ====================================================================
  // ENGINE
  // ====================================================================
  var renderer, scene, camera, clock;
  var keys = {};
  var yaw = Math.PI, pitch = 0;          // face -Z toward podium
  var pos = new THREE.Vector3(0, EYE, 8);
  var fly = false, locked = false;
  var avatars = {};                       // id -> { group, tPos, tYaw }
  var ws = null, myId = null, myUser = null;
  var lastSent = 0, lastPos = new THREE.Vector3(), lastYaw = 0;

  // voice
  var voiceOn = false, localStream = null, iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
  var pcs = {};                           // peerId -> RTCPeerConnection
  var panners = {};                       // peerId -> { panner, audioEl }
  var audioCtx = null;

  // gallery
  var packages = [], stagedGroup = null, gltf = null, currentStage = null;
  // ceiling project portals (ring of round screenshot discs overhead)
  var portalOrbs = [], texLoaderP = null;
  // WebXR / VR
  var player = null, vrControllers = [], vrRaycaster = null, vrCursor = null, vrTmpM = null, snapReady = true;
  // touch (phone/tablet) — coarse-pointer devices get a virtual joystick + drag-look
  var TOUCH = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  var joyX = 0, joyY = 0;                 // -1..1 from the virtual joystick

  // panels (Loft)
  var wallMeshes = [], panelMeshes = {}, texLoader = null, raycaster = null;
  // phase-2 atmosphere: drifting dust + pulsing ceiling pools
  var dust = null, poolLights = [];
  // dream mode: floating abstract forms animated in the loop
  var dreamForms = null;

  // project portals (wall frames -> enter team projects)
  var portals = [], portalFrames = [], currentPortal = null;

  function colorFor(id) {
    var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    var hue = (h % 360) / 360;
    return new THREE.Color().setHSL(hue, 0.6, 0.6);
  }

  // soft round sprite for particles (PointsMaterial without a map renders as squares)
  function dotTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 32;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  }

  // procedural equirect gradient -> PMREM -> scene.environment: soft IBL reflections + fill,
  // no HDRI asset and no farmforge (PMREMGenerator is THREE core).
  function setupEnvironment() {
    var c = document.createElement('canvas'); c.width = 16; c.height = 64;
    var g = c.getContext('2d');
    var grad = g.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0.0, '#1a1230');   // indigo sky
    grad.addColorStop(0.5, '#0a0814');   // mid
    grad.addColorStop(1.0, '#2a1838');   // magenta floor bounce
    g.fillStyle = grad; g.fillRect(0, 0, 16, 64);
    var tex = new THREE.CanvasTexture(c); tex.mapping = THREE.EquirectangularReflectionMapping;
    var pmrem = new THREE.PMREMGenerator(renderer); pmrem.compileEquirectangularShader();
    scene.environment = pmrem.fromEquirectangular(tex).texture;
    tex.dispose(); pmrem.dispose();
  }

  function buildLounge() {
    var G = new THREE.Group(); G.name = 'lounge';
    scene.background = new THREE.Color(0x0d0d10);
    scene.fog = new THREE.FogExp2(0x0d0d10, 0.018);

    var floor = new THREE.Mesh(
      new THREE.PlaneGeometry(HALL, HALL),
      new THREE.MeshStandardMaterial({ color: 0x16161a, roughness: 0.2, metalness: 0.4 }));  // env-map reflections — polished gallery floor (safe: scene.environment is set)
    floor.geometry.rotateX(-Math.PI / 2); floor.position.y = 0; floor.receiveShadow = true; G.add(floor);

    var ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(HALL, HALL),
      new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.9 }));
    ceil.geometry.rotateX(Math.PI / 2); ceil.position.y = 6; G.add(ceil);

    // ---- ceiling light fixtures (glowing panels + real point lights) ----
    var fixMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 1.1, roughness: 1 });
    var gx = [-6, 0, 6], gz = [-6, 0, 6];
    gx.forEach(function (fx, ix) {
      gz.forEach(function (fz, iz) {
        var fixture = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.4), fixMat);
        fixture.geometry.rotateX(Math.PI / 2);
        fixture.position.set(fx, 5.96, fz);
        G.add(fixture);
        // real light only on the center column (3 lights) to cap shader cost
        if (ix === 1) {
          var pl = new THREE.PointLight(0xfff0d8, 1.0, 26, 2);
          pl.position.set(fx, 5.4, fz);
          G.add(pl); poolLights.push(pl);
        }
      });
    });

    // ---- walls + built-in gallery frames (look like a gallery even when empty) ----
    var wm = new THREE.MeshStandardMaterial({ color: 0x1c1c22, roughness: 0.8, metalness: 0.05 });
    var frameMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.6, metalness: 0.3 });
    var matMat = new THREE.MeshStandardMaterial({ color: 0xece6da, roughness: 0.95 });   // off-white mat board
    var canvasMat = new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.9 }); // empty canvas
    var picLightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe9c2, emissiveIntensity: 1.2, roughness: 1 });

    function portalTexture(name, color) {
      var cv = document.createElement('canvas'); cv.width = 512; cv.height = 320;
      var ctx = cv.getContext('2d');
      ctx.fillStyle = '#15151a'; ctx.fillRect(0, 0, 512, 320);
      // colored glow band
      var grd = ctx.createRadialGradient(256, 160, 20, 256, 160, 260);
      grd.addColorStop(0, color); grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.28; ctx.fillStyle = grd; ctx.fillRect(0, 0, 512, 320); ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.shadowColor = '#000'; ctx.shadowBlur = 10;
      ctx.font = 'bold 44px Inter,Arial,sans-serif'; ctx.fillText(name, 256, 168);
      ctx.font = '20px Inter,Arial,sans-serif'; ctx.fillStyle = color; ctx.shadowBlur = 6;
      ctx.fillText('▶  ENTER', 256, 230);
      return new THREE.CanvasTexture(cv);
    }

    function addFrame(parent, lx, ly, project) {
      var f = new THREE.Group();
      var FW = 2.4, FH = 1.5;
      var col = project ? new THREE.Color(project.color || '#5fb89a') : new THREE.Color('#3a3a42');
      var frame = new THREE.Mesh(new THREE.PlaneGeometry(FW + 0.18, FH + 0.18),
        project ? new THREE.MeshStandardMaterial({ color: 0x0b0b0d, emissive: col, emissiveIntensity: 0.25, roughness: 0.6, metalness: 0.3 }) : frameMat);
      var matb = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), matMat); matb.position.z = 0.01;
      var face = project
        ? new THREE.Mesh(new THREE.PlaneGeometry(FW - 0.4, FH - 0.4), new THREE.MeshBasicMaterial({ map: portalTexture(project.name, project.color || '#5fb89a') }))
        : new THREE.Mesh(new THREE.PlaneGeometry(FW - 0.4, FH - 0.4), canvasMat);
      face.position.z = 0.02;
      var lamp = new THREE.Mesh(new THREE.BoxGeometry(FW * 0.7, 0.08, 0.16), picLightMat);
      lamp.position.set(0, FH / 2 + 0.28, 0.18);
      f.add(frame); f.add(matb); f.add(face); f.add(lamp);
      f.position.set(lx, ly, 0.06);
      parent.add(f);
      if (project) {
        face.userData.portalUrl = project.url;
        face.userData.portalName = project.name;
        portalFrames.push(face);
      }
    }

    var queue = portals.slice();
    [[0, -half, 0], [0, half, Math.PI], [-half, 0, Math.PI / 2], [half, 0, -Math.PI / 2]]
      .forEach(function (w) {
        var wall = new THREE.Mesh(new THREE.PlaneGeometry(HALL, 6), wm);
        wall.position.set(w[0], 3, w[1]); wall.rotation.y = w[2]; wall.name = 'twall';
        wall.receiveShadow = true; G.add(wall); wallMeshes.push(wall);
        // break the hard box edges: baseboard at the foot + warm cove glow strip at the top
        var base = new THREE.Mesh(new THREE.BoxGeometry(HALL, 0.32, 0.14),
          new THREE.MeshStandardMaterial({ color: 0x0a0a0d, roughness: 0.5, metalness: 0.3 }));
        base.position.set(0, -2.85, 0.08); base.castShadow = true; base.receiveShadow = true; wall.add(base);
        var cove = new THREE.Mesh(new THREE.PlaneGeometry(HALL - 0.6, 0.16),
          new THREE.MeshBasicMaterial({ color: 0x4a3a20 }));   // unlit warm strip — reads as indirect cove light
        cove.position.set(0, 2.82, 0.07); wall.add(cove);
        // 4 portal frames per wall, local X along wall, eye height
        [-8.4, -2.8, 2.8, 8.4].forEach(function (lx) { addFrame(wall, lx, -0.7, queue.shift()); });
      });

    var podium = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3.3, 0.4, 48),
      new THREE.MeshStandardMaterial({ color: 0x23232a, roughness: 0.5, metalness: 0.25 }));
    podium.position.y = 0.2; podium.castShadow = true; podium.receiveShadow = true; G.add(podium);

    var ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.15, 0.06, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0x5fb89a }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.41; G.add(ring);

    // rug — grounds the centre + a soft level change under the podium (less bare-box floor)
    var rug = new THREE.Mesh(new THREE.CircleGeometry(5.2, 64),
      new THREE.MeshStandardMaterial({ color: 0x241a22, roughness: 0.95, metalness: 0 }));
    rug.rotation.x = -Math.PI / 2; rug.position.y = 0.012; rug.receiveShadow = true; G.add(rug);
    var rugRim = new THREE.Mesh(new THREE.RingGeometry(5.0, 5.2, 64),
      new THREE.MeshBasicMaterial({ color: 0x5fb89a, transparent: true, opacity: 0.28, side: THREE.DoubleSide }));
    rugRim.rotation.x = -Math.PI / 2; rugRim.position.y = 0.02; G.add(rugRim);

    G.add(new THREE.AmbientLight(0x8088a0, 0.22));   // dim cool fill — warm ceiling pools carry the mood
    var key = new THREE.DirectionalLight(0xffffff, 0.55); key.position.set(8, 14, 6);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    var sc = key.shadow.camera; sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 0.5; sc.far = 45;
    key.shadow.bias = -0.0005; G.add(key);
    [[-half + 2, -half + 2], [half - 2, -half + 2], [-half + 2, half - 2], [half - 2, half - 2]]
      .forEach(function (c) {
        var sp = new THREE.SpotLight(0x9fd8c4, 0.6, 40, Math.PI / 6, 0.4, 1.2);
        sp.position.set(c[0], 5.5, c[1]); sp.target.position.set(0, 0.4, 0);
        G.add(sp); G.add(sp.target);
      });

    // drifting dust motes — subtle life in the air
    var dn = 240, dp = new Float32Array(dn * 3);
    for (var i = 0; i < dn; i++) { dp[i * 3] = (Math.random() - 0.5) * HALL; dp[i * 3 + 1] = Math.random() * 5.2 + 0.3; dp[i * 3 + 2] = (Math.random() - 0.5) * HALL; }
    var dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ color: 0xfff0d8, size: 0.07, map: dotTexture(), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    G.add(dust);

    scene.add(G);
  }

  // ABSTRACT / DREAMY variant — void space, gradient sky, floating glowing forms, starfield,
  // reflective floor, portal frames floating in a ring. Reuses addFrame + portalFrames so nav still works.
  function buildDream() {
    var G = new THREE.Group(); G.name = 'lounge';
    scene.background = new THREE.Color(0x06060f);
    scene.fog = new THREE.FogExp2(0x0a0814, 0.012);

    // gradient sky dome (indigo -> violet -> dark) — backside sphere, ignores fog
    var sc2 = document.createElement('canvas'); sc2.width = 8; sc2.height = 256;
    var sg = sc2.getContext('2d'); var grd = sg.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#1a1038'); grd.addColorStop(0.45, '#2a1850'); grd.addColorStop(0.72, '#3a2a5e'); grd.addColorStop(1, '#06060f');
    sg.fillStyle = grd; sg.fillRect(0, 0, 8, 256);
    var sky = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 24),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc2), side: THREE.BackSide, fog: false }));
    G.add(sky);

    // glassy reflective floor disc (catches the IBL env + the colored lights)
    var floor = new THREE.Mesh(new THREE.CircleGeometry(44, 96),
      new THREE.MeshStandardMaterial({ color: 0x0c0c18, roughness: 0.14, metalness: 0.6 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; G.add(floor);

    // central floating dais (podium — keeps the gallery focus at y=0.4)
    var podium = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.2, 0.4, 64),
      new THREE.MeshStandardMaterial({ color: 0x1a1830, roughness: 0.3, metalness: 0.5, emissive: 0x2a2050, emissiveIntensity: 0.35 }));
    podium.position.y = 0.2; podium.castShadow = true; podium.receiveShadow = true; G.add(podium);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(3.16, 0.05, 12, 80), new THREE.MeshBasicMaterial({ color: 0x8a6fff }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.42; G.add(ring);

    // floating abstract forms (slow drift + spin), animated in ambientLife
    dreamForms = [];
    var pal = [0x8a6fff, 0x5fd8c4, 0xff7ad0, 0xffd86a];
    for (var i = 0; i < 8; i++) {
      var col = pal[i % pal.length], gc = i % 3;
      var geo = gc === 0 ? new THREE.IcosahedronGeometry(1.6 + Math.random() * 1.3, 0)
        : gc === 1 ? new THREE.TorusGeometry(1.4, 0.16, 12, 40)
          : new THREE.OctahedronGeometry(1.8, 0);
      var m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.5, transparent: true, opacity: 0.5, roughness: 0.3, metalness: 0.2, flatShading: true }));
      var a = (i / 8) * Math.PI * 2, r = 14 + Math.random() * 10;
      m.position.set(Math.cos(a) * r, 3 + Math.random() * 7, Math.sin(a) * r);
      m.userData.spin = (0.05 + Math.random() * 0.12) * (i % 2 ? 1 : -1);
      m.userData.bob = Math.random() * 6.28;
      G.add(m); dreamForms.push(m);
    }

    // starfield (far) + dream motes (near) — both round
    var stex = dotTexture();
    var sn = 600, spz = new Float32Array(sn * 3);
    for (var s = 0; s < sn; s++) { var rr = 45 + Math.random() * 65, aa = Math.random() * 6.28, bb = Math.acos(2 * Math.random() - 1); spz[s * 3] = Math.sin(bb) * Math.cos(aa) * rr; spz[s * 3 + 1] = Math.abs(Math.cos(bb) * rr * 0.6) + 2; spz[s * 3 + 2] = Math.sin(bb) * Math.sin(aa) * rr; }
    var sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.BufferAttribute(spz, 3));
    G.add(new THREE.Points(sgeo, new THREE.PointsMaterial({ color: 0xcfc4ff, size: 0.5, map: stex, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })));

    var dn = 260, dp = new Float32Array(dn * 3);
    for (var k = 0; k < dn; k++) { dp[k * 3] = (Math.random() - 0.5) * 50; dp[k * 3 + 1] = Math.random() * 14 + 0.5; dp[k * 3 + 2] = (Math.random() - 0.5) * 50; }
    var dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ color: 0xb8a8ff, size: 0.09, map: stex, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); G.add(dust);

    // project portals as ROUND screenshot discs on the CEILING — a dome of live
    // project previews overhead. Each disc textured with the project's own page
    // screenshot (its "tampilan utama"); look up + press E to enter. Animated in
    // animatePortals() (bob + colored rim shimmer + hover pulse).
    portalOrbs = [];
    if (!texLoaderP) { texLoaderP = new THREE.TextureLoader(); texLoaderP.setCrossOrigin && texLoaderP.setCrossOrigin('anonymous'); }
    var queue = portals.slice();
    // two concentric ceiling rings → shallow dome, less crowding for ~16 items
    queue.forEach(function (proj, idx) {
      if (!proj) return;
      var n = queue.length;
      var inner = idx % 2 === 0;                       // alternate rings
      var ringN = Math.ceil(n / 2), ringI = Math.floor(idx / 2);
      var ang = (ringI / Math.max(ringN, 1)) * Math.PI * 2 + (inner ? 0 : Math.PI / ringN);
      var rad = inner ? 6.0 : 10.5, cy = inner ? 8.6 : 7.4;
      var col = proj.color || '#8a6fff';
      var holder = new THREE.Group();
      holder.position.set(Math.cos(ang) * rad, cy, Math.sin(ang) * rad);
      holder.lookAt(0, EYE, 0);                        // face the viewer standing near centre
      // soft backing glow (colored disc behind)
      var glow = new THREE.Mesh(new THREE.CircleGeometry(1.35, 40),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(col), transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
      glow.position.z = -0.04; holder.add(glow);
      // round screenshot face
      var disc = new THREE.Mesh(new THREE.CircleGeometry(1.12, 48),
        new THREE.MeshBasicMaterial({ color: 0x1a1a20, side: THREE.DoubleSide }));
      disc.userData.portalUrl = proj.url; disc.userData.portalName = proj.name;
      portalFrames.push(disc); holder.add(disc);
      if (proj.thumb) {
        texLoaderP.load(proj.thumb, function (tex) {
          if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace; else tex.encoding = THREE.sRGBEncoding;
          tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
          var im = tex.image;                                 // crop to a CENTERED square so the round disc isn't distorted
          if (im && im.width && im.height) {
            if (im.width > im.height) { var r = im.height / im.width; tex.repeat.set(r, 1); tex.offset.set((1 - r) / 2, 0); }
            else if (im.height > im.width) { var r2 = im.width / im.height; tex.repeat.set(1, r2); tex.offset.set(0, (1 - r2) / 2); }
          }
          disc.material.map = tex; disc.material.color.set(0xffffff); disc.material.needsUpdate = true;
        });
      }
      // colored rim ring
      var rim = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.05, 12, 64),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(col) }));
      rim.position.z = 0.01; holder.add(rim);
      var pl = new THREE.PointLight(new THREE.Color(col), 0.35, 7, 2); holder.add(pl);
      // name label under the disc — FLAT plane (not a Sprite), fixed orientation so it
      // does NOT billboard/spin when the user moves. Faces the centre, same as the disc.
      var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
      var x = cv.getContext('2d'); x.font = 'bold 28px Inter,Arial,sans-serif';
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.shadowColor = '#000'; x.shadowBlur = 6;
      x.fillText(proj.name, 128, 44);
      var label = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      label.position.set(0, -1.4, 0.02); holder.add(label);
      G.add(holder);
      portalOrbs.push({ holder: holder, disc: disc, glow: glow, rim: rim, light: pl, baseY: cy, phase: idx * 0.9, name: proj.name });
    });

    // dreamy colored lighting
    G.add(new THREE.AmbientLight(0x4a4a70, 0.4));
    poolLights = [];
    var lc = [0x8a6fff, 0x5fd8c4, 0xff7ad0];
    for (var L = 0; L < 3; L++) {
      var la = (L / 3) * Math.PI * 2;
      var pl = new THREE.PointLight(lc[L], 1.2, 60, 2); pl.position.set(Math.cos(la) * 8, 8, Math.sin(la) * 8);
      pl.userData.base = 1.2; G.add(pl); poolLights.push(pl);
    }
    var key = new THREE.DirectionalLight(0xffffff, 0.4); key.position.set(6, 16, 8);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    var scam = key.shadow.camera; scam.left = -22; scam.right = 22; scam.top = 22; scam.bottom = -22; scam.near = 0.5; scam.far = 55; key.shadow.bias = -0.0005;
    G.add(key);

    scene.add(G);
    wallMeshes = [];   // no walls in the dream → panel-hang (📌) is inert here
  }

  function makeAvatar(id, name) {
    var col = colorFor(id);
    var g = new THREE.Group();
    var core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 24),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.8, roughness: 0.4 }));
    core.position.y = EYE; core.castShadow = true; g.add(core);
    var halo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 20),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16 }));
    halo.position.y = EYE; g.add(halo);
    var light = new THREE.PointLight(col, 0.8, 8); light.position.y = EYE; g.add(light);
    // name label
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    var ctx = cv.getContext('2d'); ctx.font = 'bold 30px Inter,sans-serif';
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
    ctx.fillText(name || 'Guest', 128, 42);
    var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true }));
    spr.scale.set(2, 0.5, 1); spr.position.y = EYE + 0.7; g.add(spr);
    scene.add(g);
    return g;
  }

  function initEngine() {
    var cv = $('c');
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;          // soft contact shadows (kills the flat "floating" look)
    renderer.toneMapping = THREE.ACESFilmicToneMapping;        // filmic contrast — moody, not washed-flat
    renderer.toneMappingExposure = 1.1;
    renderer.xr.enabled = true;                                // WebXR
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 500);
    // camera rig: XR head pose is local to `player`; we locomote by moving the rig.
    player = new THREE.Group(); scene.add(player); player.add(camera);
    clock = new THREE.Clock();
    buildDream();         // ABSTRACT/DREAMY variant (swap to buildLounge() for the box gallery)
    setupEnvironment();   // IBL: soft reflections on the floor + fill light
    setupVRControllers();
    addVRButton();

    window.addEventListener('resize', function () {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // pointer lock (desktop only — touch devices use drag-look instead)
    cv.addEventListener('click', function () { if (!chatFocused && !TOUCH) cv.requestPointerLock(); });
    document.addEventListener('pointerlockchange', function () {
      locked = (document.pointerLockElement === cv);
      var b = $('banner'); if (locked && b) { b.style.opacity = '0'; }
    });
    document.addEventListener('mousemove', function (e) {
      if (!locked) return;
      yaw -= e.movementX * 0.0022;
      pitch -= e.movementY * 0.0022;
      pitch = Math.max(-1.4, Math.min(1.4, pitch));
    });
    document.addEventListener('keydown', function (e) {
      if (chatFocused || isTypingField()) return;   // don't drive movement while typing in a field (e.g. music URL)
      keys[e.code] = true;
      if (e.code === 'KeyF') fly = !fly;
      if (e.code === 'KeyX') removeFacedPanel();
      if (e.code === 'KeyE' && currentPortal) { window.location.href = currentPortal.url; }
      if (e.code === 'Enter') openChat();
    });
    document.addEventListener('keyup', function (e) { keys[e.code] = false; });

    if (TOUCH) setupTouchControls(cv);

    renderer.setAnimationLoop(animate);   // XR-compatible loop (drives both desktop + VR)
  }

  // ====================================================================
  // TOUCH CONTROLS (phone/tablet) — virtual joystick + drag-look + tap-to-enter.
  // Same scape, third body: desktop=pointer-lock, VR=sticks, touch=this.
  // ====================================================================
  function setupTouchControls(cv) {
    cv.style.touchAction = 'none';

    // ---- left virtual joystick (move) ----
    var JR = 56;                                   // knob travel radius (px)
    var joy = document.createElement('div');
    joy.id = 'joy';
    joy.style.cssText = 'position:fixed;left:22px;bottom:88px;z-index:12;width:132px;height:132px;' +
      'border-radius:50%;border:1.5px solid rgba(95,184,154,.45);background:rgba(18,18,20,.35);touch-action:none';
    var knob = document.createElement('div');
    knob.style.cssText = 'position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;' +
      'border-radius:50%;background:rgba(95,184,154,.55);box-shadow:0 2px 10px rgba(0,0,0,.5)';
    joy.appendChild(knob);
    document.body.appendChild(joy);

    var joyTouch = null;
    function joyMove(t) {
      var r = joy.getBoundingClientRect();
      var dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
      var m = Math.sqrt(dx * dx + dy * dy);
      if (m > JR) { dx = dx / m * JR; dy = dy / m * JR; }
      joyX = dx / JR; joyY = dy / JR;
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    }
    function joyEnd() { joyTouch = null; joyX = 0; joyY = 0; knob.style.transform = ''; }
    joy.addEventListener('touchstart', function (e) {
      e.preventDefault();
      if (joyTouch === null) { joyTouch = e.changedTouches[0].identifier; joyMove(e.changedTouches[0]); }
    }, { passive: false });
    joy.addEventListener('touchmove', function (e) {
      e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++)
        if (e.changedTouches[i].identifier === joyTouch) joyMove(e.changedTouches[i]);
    }, { passive: false });
    joy.addEventListener('touchend', joyEnd);
    joy.addEventListener('touchcancel', joyEnd);

    // ---- drag-look on the canvas (first non-joystick touch) ----
    var lookTouch = null, lastX = 0, lastY = 0;
    cv.addEventListener('touchstart', function (e) {
      if (lookTouch === null) {
        var t = e.changedTouches[0];
        lookTouch = t.identifier; lastX = t.clientX; lastY = t.clientY;
      }
    }, { passive: true });
    cv.addEventListener('touchmove', function (e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.identifier !== lookTouch) continue;
        yaw -= (t.clientX - lastX) * 0.0052;
        pitch -= (t.clientY - lastY) * 0.0052;
        pitch = Math.max(-1.4, Math.min(1.4, pitch));
        lastX = t.clientX; lastY = t.clientY;
      }
      e.preventDefault();
    }, { passive: false });
    function lookEnd(e) {
      for (var i = 0; i < e.changedTouches.length; i++)
        if (e.changedTouches[i].identifier === lookTouch) lookTouch = null;
    }
    cv.addEventListener('touchend', lookEnd);
    cv.addEventListener('touchcancel', lookEnd);

    // ---- tap the banner to enter the aimed portal ----
    var b = $('banner');
    if (b) {
      b.style.pointerEvents = 'auto';
      b.style.cursor = 'pointer';
      b.addEventListener('click', function () { if (currentPortal) window.location.href = currentPortal.url; });
      b.textContent = 'Drag to look · joystick to move · aim at a disc, tap here to enter';
    }

    // ---- extra HUD buttons only touch needs (keyboard covers these on desktop) ----
    var tools = $('tools');
    function tbtn(label, title, fn) {
      var x = document.createElement('button');
      x.textContent = label; x.title = title;
      x.style.cssText = 'pointer-events:auto;width:46px;height:46px;border-radius:50%;border:1px solid #2a2a2d;background:rgba(18,18,20,.85);color:#cfcfd3;font-size:19px;cursor:pointer';
      x.addEventListener('click', fn);
      tools.appendChild(x);
      return x;
    }
    tbtn('💬', 'Chat', openChat);
    var flyBtn = tbtn('🕊️', 'Toggle fly', function () {
      fly = !fly;
      flyBtn.style.background = fly ? 'rgba(95,184,154,.3)' : 'rgba(18,18,20,.85)';
    });
    tbtn('✕', 'Remove faced panel', removeFacedPanel);
  }

  function animate() {
    var dt = Math.min(clock.getDelta(), 0.1);

    if (renderer.xr.isPresenting) {
      vrLocomotion(dt);
      // sync pos/yaw from the headset's world pose so spatial audio + presence broadcast keep working
      camera.getWorldPosition(pos);
      var cd = new THREE.Vector3(); camera.getWorldDirection(cd);
      yaw = Math.atan2(cd.x, cd.z);
      updateVRHover();
    } else {
      var speed = (keys['ShiftLeft'] && !fly ? 2.2 : 5.5) * dt;
      var fwd = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), fly ? Math.sin(pitch) : 0, Math.cos(yaw) * Math.cos(pitch));
      if (!fly) { fwd.y = 0; }
      fwd.normalize();
      var right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      if (!fly) right.y = 0;

      var move = new THREE.Vector3();
      if (keys['KeyW']) move.add(fwd);
      if (keys['KeyS']) move.sub(fwd);
      if (keys['KeyD']) move.add(right);
      if (keys['KeyA']) move.sub(right);
      // virtual joystick (touch): analog stick onto the same fwd/right basis
      if (TOUCH && (Math.abs(joyX) > 0.14 || Math.abs(joyY) > 0.14)) {
        move.addScaledVector(right, joyX);
        move.addScaledVector(fwd, -joyY);
      }
      if (fly) {
        if (keys['Space']) move.y += 1;
        if (keys['ShiftLeft']) move.y -= 1;
      }
      if (move.lengthSq() > 0) { move.normalize().multiplyScalar(speed); pos.add(move); }

      if (!fly) pos.y = EYE;
      // soft bounds inside hall
      pos.x = Math.max(-half + 0.5, Math.min(half - 0.5, pos.x));
      pos.z = Math.max(-half + 0.5, Math.min(half - 0.5, pos.z));
      if (fly) pos.y = Math.max(0.3, Math.min(5.7, pos.y));

      camera.position.copy(pos);
      var dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      camera.lookAt(pos.clone().add(dir));
      updatePortalHover();
    }

    // lerp remote avatars
    for (var id in avatars) {
      var a = avatars[id];
      a.group.position.lerp(a.tPos, Math.min(1, dt * 10));
    }
    updateSpatialAudio();
    spinStage(dt);
    ambientLife(dt);
    animatePortals(dt);

    // broadcast my position ~12Hz
    var now = performance.now();
    if (ws && ws.readyState === 1 && now - lastSent > 80) {
      if (pos.distanceToSquared(lastPos) > 0.0004 || Math.abs(yaw - lastYaw) > 0.02) {
        ws.send(JSON.stringify({ type: 'move', pos: { x: pos.x, y: pos.y, z: pos.z }, yaw: yaw }));
        lastPos.copy(pos); lastYaw = yaw; lastSent = now;
      }
    }
    renderer.render(scene, camera);
  }

  // ====================================================================
  // WEBSOCKET (clean presence channel)
  // ====================================================================
  function connectWS(token) {
    var proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(proto + '://' + location.host + '/theater/ws');
    ws.onopen = function () { ws.send(JSON.stringify({ type: 'auth', token: token })); };
    ws.onmessage = function (ev) {
      var d; try { d = JSON.parse(ev.data); } catch (e) { return; }
      if (d.type === 'welcome') {
        myId = d.yourId; myUser = d.you;
        (d.peers || []).forEach(addPeer);
        updateCount();
        if (d.stage) loadPackage(d.stage);
        (d.panels || []).forEach(renderPanel);
      } else if (d.type === 'stage') {
        if (d.packageId) loadPackage(d.packageId); else clearStage();
      } else if (d.type === 'panel-added') {
        renderPanel(d.panel);
      } else if (d.type === 'panel-removed') {
        removePanelMesh(d.id);
      } else if (d.type === 'panel-error') {
        chatLine('', d.message, true);
      } else if (d.type === 'peer-join') {
        addPeer(d); updateCount(); chatLine('', d.name + ' joined', true);
      } else if (d.type === 'peer-move') {
        var a = avatars[d.id]; if (a) { a.tPos.set(d.pos.x, 0, d.pos.z); a.tYaw = d.yaw; }
      } else if (d.type === 'peer-leave') {
        if (avatars[d.id]) { scene.remove(avatars[d.id].group); delete avatars[d.id]; updateCount(); }
        closePC(d.id);
      } else if (d.type === 'chat') {
        chatLine(d.name, d.text);
      } else if (d.type === 'voice-peers') {
        iceServers = d.ice || iceServers;
        (d.peers || []).forEach(function (pid) { createPC(pid, true); });
      } else if (d.type === 'voice-peer-joined') {
        // new peer will send us an offer; nothing to do until voice-offer
      } else if (d.type === 'voice-offer') {
        var pc = createPC(d.from, false);
        pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: d.sdp }))
          .then(function () { return pc.createAnswer(); })
          .then(function (ans) { return pc.setLocalDescription(ans).then(function () { return ans; }); })
          .then(function (ans) { wsSend({ type: 'voice-answer', to: d.from, sdp: ans.sdp }); })
          .catch(function (e) { console.warn('voice-offer', e); });
      } else if (d.type === 'voice-answer') {
        var pcA = pcs[d.from];
        if (pcA) pcA.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: d.sdp })).catch(function () {});
      } else if (d.type === 'voice-ice') {
        var pcI = pcs[d.from];
        if (pcI && d.candidate) pcI.addIceCandidate(new RTCIceCandidate(d.candidate)).catch(function () {});
      } else if (d.type === 'voice-peer-left') {
        closePC(d.from);
      }
    };
    ws.onclose = function (e) {
      if (e.code === 4401) { chatLine('', 'Session rejected — reload to sign in again', true); return; }
      chatLine('', 'Disconnected — reconnecting…', true);
      setTimeout(function () { connectWS(token); }, 2000);
    };
    ws.onerror = function () {};
  }

  function addPeer(p) {
    if (!p || !p.id || avatars[p.id]) return;
    var g = makeAvatar(p.id, p.name);
    g.position.set(p.pos.x, 0, p.pos.z);
    avatars[p.id] = { group: g, tPos: new THREE.Vector3(p.pos.x, 0, p.pos.z), tYaw: p.yaw || 0 };
  }
  function updateCount() {
    $('count').textContent = (Object.keys(avatars).length + 1);
  }
  function wsSend(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }

  // ====================================================================
  // GALLERY (theater-owned manifest + GLTFLoader onto the podium)
  // ====================================================================
  function loadGallery() {
    fetch('/theater/gallery.json').then(function (r) { return r.json(); }).then(function (j) {
      packages = (j && j.packages) || [];
      var list = $('galList'); list.innerHTML = '';
      packages.forEach(function (p) {
        var b = document.createElement('button');
        b.textContent = p.name; b.dataset.id = p.id;
        b.style.cssText = 'pointer-events:auto;text-align:left;padding:8px 10px;border-radius:7px;border:1px solid #2a2a2d;background:#1a1a1d;color:#e5e5e7;font-size:12.5px;cursor:pointer';
        b.addEventListener('click', function () { wsSend({ type: 'stage-set', packageId: p.id }); });
        list.appendChild(b);
      });
    }).catch(function () { $('galStatus').textContent = 'Gallery manifest failed to load'; });
  }
  function clearStage() {
    currentStage = null;
    if (stagedGroup) { scene.remove(stagedGroup); stagedGroup.traverse(function (o) { if (o.geometry) o.geometry.dispose && o.geometry.dispose(); }); stagedGroup = null; }
    $('galStatus').textContent = '';
    highlightActive();
  }
  function loadPackage(id) {
    if (id === currentStage) return;
    var pkg = packages.filter(function (p) { return p.id === id; })[0];
    if (!pkg) { // manifest not loaded yet? retry shortly
      setTimeout(function () { if (packages.length) loadPackage(id); }, 600); return;
    }
    if (!gltf) { if (THREE.GLTFLoader) gltf = new THREE.GLTFLoader(); else { $('galStatus').textContent = 'GLTFLoader missing'; return; } }
    currentStage = id;
    $('galStatus').textContent = 'Loading ' + pkg.name + '…';
    gltf.load(pkg.url, function (g) {
      if (currentStage !== id) return; // superseded
      if (stagedGroup) { scene.remove(stagedGroup); stagedGroup = null; }
      var model = g.scene || g.scenes[0];
      // fit onto podium: center + scale bounding box to ~3.4 units, rest on top
      var box = new THREE.Box3().setFromObject(model);
      var size = box.getSize(new THREE.Vector3());
      var center = box.getCenter(new THREE.Vector3());
      var maxDim = Math.max(size.x, size.y, size.z) || 1;
      var s = 3.4 / maxDim;
      var grp = new THREE.Group();
      model.position.sub(center);                 // center at origin
      model.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      grp.add(model);
      grp.scale.setScalar(s);
      grp.position.set(0, 0.4 + (size.y * s) / 2, 0); // sit on podium top (y=0.4)
      grp.name = 'staged';
      scene.add(grp);
      stagedGroup = grp;
      $('galStatus').textContent = pkg.name;
      highlightActive();
    }, undefined, function (err) {
      console.warn('GLB load', err); $('galStatus').textContent = 'Failed: ' + pkg.name;
    });
  }
  function highlightActive() {
    var list = $('galList'); if (!list) return;
    [].forEach.call(list.children, function (b) {
      b.style.borderColor = (b.dataset.id === currentStage) ? '#5fb89a' : '#2a2a2d';
      b.style.background = (b.dataset.id === currentStage) ? 'rgba(95,184,154,.18)' : '#1a1a1d';
    });
  }
  function bindGallery() {
    $('galBtn').addEventListener('click', function () {
      var g = $('gallery'); g.style.display = (g.style.display === 'none' || !g.style.display) ? 'block' : 'none';
    });
    $('galX').addEventListener('click', function () { $('gallery').style.display = 'none'; });
    $('galBack').addEventListener('click', function () { wsSend({ type: 'stage-set', packageId: null }); });
  }

  // rotate the staged package slowly (gallery turntable)
  function spinStage(dt) { if (stagedGroup) stagedGroup.rotation.y += dt * 0.2; }
  function ambientLife(dt) {
    var t = clock.elapsedTime;
    if (dust) { dust.rotation.y += dt * 0.015; dust.position.y = Math.sin(t * 0.3) * 0.12; }   // slow air drift
    for (var i = 0; i < poolLights.length; i++) { var b = poolLights[i].userData.base || 1.0; poolLights[i].intensity = b + Math.sin(t * 1.3 + i * 2.1) * 0.08 * b; }  // gentle flicker (relative to each light's base)
    if (dreamForms) for (var j = 0; j < dreamForms.length; j++) { var f = dreamForms[j]; f.rotation.y += dt * f.userData.spin; f.rotation.x += dt * f.userData.spin * 0.5; f.position.y += Math.sin(t * 0.4 + f.userData.bob) * dt * 0.35; }
  }

  // ---- ceiling project-portal discs: bob + rim shimmer + hover pulse ----
  function animatePortals(dt) {
    if (!portalOrbs.length) return;
    var t = clock.elapsedTime;
    for (var i = 0; i < portalOrbs.length; i++) {
      var o = portalOrbs[i];
      o.holder.position.y = o.baseY + Math.sin(t * 0.5 + o.phase) * 0.14;
      var hovered = (currentPortal && currentPortal.name === o.name);
      var pulse = 0.5 + Math.sin(t * 2.2 + o.phase) * 0.5;   // 0..1
      var boost = hovered ? 1.0 : 0.0;
      o.glow.material.opacity = 0.18 + pulse * 0.08 + boost * 0.25;
      o.light.intensity = 0.35 + pulse * 0.15 + boost * 1.4;
      o.holder.scale.setScalar(1 + boost * 0.14 + Math.sin(t * 1.4 + o.phase) * 0.015);
    }
  }

  // ====================================================================
  // WEBXR / VR — headset + controller ray to pick + enter project portals
  // ====================================================================
  function setupVRControllers() {
    vrRaycaster = new THREE.Raycaster();
    vrTmpM = new THREE.Matrix4();
    var lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
    for (var i = 0; i < 2; i++) {
      var c = renderer.xr.getController(i);
      c.userData.idx = i;
      c.addEventListener('selectstart', onVRSelect);
      var line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x8a6fff, transparent: true, opacity: 0.75 }));
      line.name = 'ray'; line.scale.z = 8; c.add(line);
      player.add(c);
      vrControllers.push(c);
    }
    vrCursor = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
    vrCursor.visible = false; scene.add(vrCursor);
    // enter VR where the desktop user was; restore on exit
    renderer.xr.addEventListener('sessionstart', function () {
      player.position.set(pos.x, 0, pos.z); player.rotation.set(0, 0, 0);
    });
    renderer.xr.addEventListener('sessionend', function () {
      var cw = new THREE.Vector3(); camera.getWorldPosition(cw);
      pos.set(cw.x, EYE, cw.z); player.position.set(0, 0, 0); player.rotation.set(0, 0, 0);
    });
  }

  function controllerRay(c) {
    vrTmpM.identity().extractRotation(c.matrixWorld);
    vrRaycaster.ray.origin.setFromMatrixPosition(c.matrixWorld);
    vrRaycaster.ray.direction.set(0, 0, -1).applyMatrix4(vrTmpM).normalize();
    var hits = vrRaycaster.intersectObjects(portalFrames, false);
    return hits.length ? hits[0] : null;
  }

  function onVRSelect(e) {
    var h = controllerRay(e.target);
    if (h && h.object.userData.portalUrl) { window.location.href = h.object.userData.portalUrl; }
  }

  function updateVRHover() {
    if (!vrControllers.length) return;
    var hit = null;
    for (var i = 0; i < vrControllers.length; i++) {
      var h = controllerRay(vrControllers[i]);
      var ray = vrControllers[i].getObjectByName('ray');
      if (h) {
        if (ray) ray.scale.z = h.distance;
        if (!hit || h.distance < hit.distance) hit = h;
      } else if (ray) { ray.scale.z = 8; }
    }
    if (hit && hit.object.userData.portalUrl) {
      currentPortal = { url: hit.object.userData.portalUrl, name: hit.object.userData.portalName };
      if (vrCursor) { vrCursor.visible = true; vrCursor.position.copy(hit.point); }
    } else {
      currentPortal = null;
      if (vrCursor) vrCursor.visible = false;
    }
  }

  function snapTurn(a) {
    var cw = new THREE.Vector3(); camera.getWorldPosition(cw);
    player.rotation.y += a; player.updateMatrixWorld();
    var cw2 = new THREE.Vector3(); camera.getWorldPosition(cw2);
    player.position.add(cw.sub(cw2));   // keep head anchored while turning
  }

  function vrLocomotion(dt) {
    var session = renderer.xr.getSession(); if (!session) return;
    var speed = 3.0 * dt, DZ = 0.16;
    var fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) return; fwd.normalize();
    var right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    var srcs = session.inputSources;
    for (var i = 0; i < srcs.length; i++) {
      var s = srcs[i]; if (!s.gamepad || !s.gamepad.axes) continue;
      var ax = s.gamepad.axes; var lx = ax[2] !== undefined ? ax[2] : ax[0], ly = ax[3] !== undefined ? ax[3] : ax[1];
      if (s.handedness === 'right') {
        if (snapReady) {
          if (lx > 0.7) { snapTurn(-Math.PI / 6); snapReady = false; }
          else if (lx < -0.7) { snapTurn(Math.PI / 6); snapReady = false; }
        } else if (Math.abs(lx) < 0.3) snapReady = true;
      } else {
        if (Math.abs(lx) > DZ) player.position.addScaledVector(right, lx * speed);
        if (Math.abs(ly) > DZ) player.position.addScaledVector(fwd, -ly * speed);
      }
    }
    player.position.x = Math.max(-half + 0.5, Math.min(half - 0.5, player.position.x));
    player.position.z = Math.max(-half + 0.5, Math.min(half - 0.5, player.position.z));
  }

  function addVRButton() {
    if (!navigator.xr || !navigator.xr.isSessionSupported) return;
    var btn = document.createElement('button');
    btn.id = 'vrBtn'; btn.textContent = 'VR'; btn.disabled = true;
    btn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:40;padding:10px 16px;border-radius:9px;border:1px solid #5fb89a;background:rgba(18,18,20,.85);color:#e5e5e7;font:600 14px Inter,sans-serif;cursor:pointer';
    document.body.appendChild(btn);
    navigator.xr.isSessionSupported('immersive-vr').then(function (ok) {
      if (!ok) { btn.textContent = 'VR N/A'; btn.title = 'No VR headset detected'; return; }
      btn.disabled = false;
      var session = null;
      btn.addEventListener('click', function () {
        if (session) { session.end(); return; }
        navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] })
          .then(function (s) {
            session = s; btn.textContent = 'Exit VR';
            s.addEventListener('end', function () { session = null; btn.textContent = 'VR'; });
            renderer.xr.setReferenceSpaceType('local-floor');
            return renderer.xr.setSession(s);
          }).catch(function (err) { btn.textContent = 'VR failed'; console.warn('XR', err); });
      });
    });
  }

  // ---- portal hover (look at a wall project frame -> "Press E to enter") ----
  function updatePortalHover() {
    if (!portalFrames.length) return;
    if (!raycaster) raycaster = new THREE.Raycaster();
    var dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).normalize();
    raycaster.set(pos, dir);
    var hits = raycaster.intersectObjects(portalFrames, false);
    var hit = (hits.length && hits[0].distance < 20) ? hits[0].object : null;
    var b = $('banner');
    if (hit && hit.userData.portalUrl) {
      currentPortal = { url: hit.userData.portalUrl, name: hit.userData.portalName };
      b.textContent = TOUCH ? ('▶  Tap here to enter ' + currentPortal.name) : ('▶  Press E to enter ' + currentPortal.name);
      b.style.opacity = '1';
    } else {
      if (currentPortal) {
        currentPortal = null; var bb = $('banner'); bb.style.opacity = locked ? '0' : '1';
        if (!locked) bb.textContent = TOUCH ? 'Drag to look · joystick to move · aim at a disc, tap here to enter'
                                            : 'Click to look around · WASD move · F fly · Enter chat';
      }
    }
  }

  // ====================================================================
  // ANCHORED PANELS (Loft) — image on the wall you face, MP-synced + persisted
  // ====================================================================
  function addPanelPrompt() {
    var url = prompt('Image URL to hang (https://… .png/.jpg, or /workspace/…):');
    if (!url) return;
    url = url.trim();
    // raycast camera-forward to the walls; place panel at the hit point
    if (!raycaster) raycaster = new THREE.Raycaster();
    var dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).normalize();
    raycaster.set(pos, dir);
    var hits = raycaster.intersectObjects(wallMeshes, false);
    var p, normal;
    if (hits.length) {
      p = hits[0].point;
      normal = new THREE.Vector3(-p.x, 0, -p.z).normalize();   // inward (toward center)
      p = p.clone().add(normal.clone().multiplyScalar(0.06));
      p.y = Math.max(1.2, Math.min(4.6, p.y));
    } else {
      // not facing a wall — drop one on the front wall
      p = new THREE.Vector3(0, 2.2, -half + 0.06); normal = new THREE.Vector3(0, 0, 1);
    }
    var look = new THREE.Object3D(); look.position.copy(p); look.lookAt(p.clone().add(normal)); look.updateMatrixWorld();
    var q = look.quaternion;
    wsSend({ type: 'panel-add', src: url, pos: [p.x, p.y, p.z], quat: [q.x, q.y, q.z, q.w] });
  }

  function renderPanel(panel) {
    if (!panel || !panel.id || panelMeshes[panel.id]) return;
    if (!texLoader) texLoader = new THREE.TextureLoader();
    texLoader.setCrossOrigin && texLoader.setCrossOrigin('anonymous');
    var w = panel.w || 2.4, h = panel.h || 1.35;
    var mat = new THREE.MeshBasicMaterial({ color: 0x888888, side: THREE.DoubleSide });
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(panel.pos[0], panel.pos[1], panel.pos[2]);
    mesh.quaternion.set(panel.quat[0], panel.quat[1], panel.quat[2], panel.quat[3]);
    mesh.userData.panelId = panel.id;
    // thin frame
    var frame = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.12, h + 0.12),
      new THREE.MeshBasicMaterial({ color: 0x0a0a0c, side: THREE.DoubleSide }));
    frame.position.z = -0.01; mesh.add(frame); frame.position.z = -0.02;
    scene.add(mesh);
    panelMeshes[panel.id] = mesh;
    texLoader.load(panel.src, function (tex) {
      mat.map = tex; mat.color.set(0xffffff); mat.needsUpdate = true;
      // adjust height to image aspect, keep width
      var img = tex.image;
      if (img && img.width && img.height) {
        var aspect = img.height / img.width;
        mesh.geometry.dispose();
        mesh.geometry = new THREE.PlaneGeometry(w, w * aspect);
        frame.geometry.dispose();
        frame.geometry = new THREE.PlaneGeometry(w + 0.12, w * aspect + 0.12);
      }
    }, undefined, function () { chatLine('', 'Image failed to load', true); });
  }

  function removePanelMesh(id) {
    var m = panelMeshes[id];
    if (m) { scene.remove(m); if (m.geometry) m.geometry.dispose(); delete panelMeshes[id]; }
  }

  function removeFacedPanel() {
    if (!raycaster) raycaster = new THREE.Raycaster();
    var dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).normalize();
    raycaster.set(pos, dir);
    var hits = raycaster.intersectObjects(Object.keys(panelMeshes).map(function (k) { return panelMeshes[k]; }), true);
    if (hits.length) {
      var o = hits[0].object; while (o && !o.userData.panelId) o = o.parent;
      if (o && o.userData.panelId) wsSend({ type: 'panel-remove', id: o.userData.panelId });
    }
  }

  // ====================================================================
  // VOICE (WebRTC P2P mesh + HRTF spatial audio)
  // ====================================================================
  function toggleVoice() {
    if (voiceOn) { leaveVoice(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { chatLine('', 'No mic access in this browser', true); return; }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false })
      .then(function (stream) {
        localStream = stream;
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        voiceOn = true;
        var b = $('micBtn'); b.textContent = '🔴'; b.style.background = 'rgba(95,184,154,.3)'; b.title = 'Leave voice';
        wsSend({ type: 'voice-join' });
        chatLine('', 'Voice on', true);
      })
      .catch(function () { chatLine('', 'Mic permission denied', true); });
  }
  function leaveVoice() {
    voiceOn = false;
    wsSend({ type: 'voice-leave' });
    Object.keys(pcs).forEach(closePC);
    if (localStream) { localStream.getTracks().forEach(function (t) { t.stop(); }); localStream = null; }
    var b = $('micBtn'); b.textContent = '🎤'; b.style.background = 'rgba(18,18,20,.85)'; b.title = 'Voice chat';
    chatLine('', 'Voice off', true);
  }
  function createPC(peerId, initiator) {
    if (pcs[peerId]) return pcs[peerId];
    var pc = new RTCPeerConnection({ iceServers: iceServers });
    pcs[peerId] = pc;
    if (localStream) localStream.getTracks().forEach(function (t) { pc.addTrack(t, localStream); });
    pc.onicecandidate = function (e) { if (e.candidate) wsSend({ type: 'voice-ice', to: peerId, candidate: e.candidate }); };
    pc.ontrack = function (e) { attachRemoteAudio(peerId, e.streams[0]); };
    pc.onconnectionstatechange = function () {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') closePC(peerId);
    };
    if (initiator) {
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o).then(function () { return o; }); })
        .then(function (o) { wsSend({ type: 'voice-offer', to: peerId, sdp: o.sdp }); })
        .catch(function (e) { console.warn('offer', e); });
    }
    return pc;
  }
  function closePC(peerId) {
    if (pcs[peerId]) { try { pcs[peerId].close(); } catch (e) {} delete pcs[peerId]; }
    if (panners[peerId]) {
      try { panners[peerId].audioEl.pause(); panners[peerId].audioEl.srcObject = null; } catch (e) {}
      delete panners[peerId];
    }
  }
  function attachRemoteAudio(peerId, stream) {
    if (!stream) return;
    // Pump the stream via a muted <audio> element (browser quirk) and route the
    // actual output through a WebAudio HRTF panner positioned at the avatar.
    var el = new Audio(); el.srcObject = stream; el.muted = true; el.autoplay = true;
    el.play().catch(function () {});
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    var src = audioCtx.createMediaStreamSource(stream);
    var panner = audioCtx.createPanner();
    panner.panningModel = 'HRTF'; panner.distanceModel = 'inverse';
    panner.refDistance = 1.5; panner.maxDistance = 30; panner.rolloffFactor = 1.2;
    src.connect(panner); panner.connect(audioCtx.destination);
    panners[peerId] = { panner: panner, audioEl: el };
  }
  function updateSpatialAudio() {
    if (!audioCtx) return;
    var L = audioCtx.listener;
    var dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    if (L.positionX) {
      L.positionX.value = pos.x; L.positionY.value = pos.y; L.positionZ.value = pos.z;
      L.forwardX.value = dir.x; L.forwardY.value = 0; L.forwardZ.value = dir.z;
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else if (L.setPosition) {
      L.setPosition(pos.x, pos.y, pos.z); L.setOrientation(dir.x, 0, dir.z, 0, 1, 0);
    }
    for (var pid in panners) {
      var a = avatars[pid]; if (!a) continue;
      var pn = panners[pid].panner; var ap = a.group.position;
      if (pn.positionX) { pn.positionX.value = ap.x; pn.positionY.value = EYE; pn.positionZ.value = ap.z; }
      else if (pn.setPosition) pn.setPosition(ap.x, EYE, ap.z);
    }
  }

  // ====================================================================
  // CHAT
  // ====================================================================
  var chatFocused = false;
  function openChat() {
    var inp = $('chatin'); inp.style.display = 'block'; inp.focus(); chatFocused = true;
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function closeChat() { var inp = $('chatin'); inp.style.display = 'none'; inp.value = ''; chatFocused = false; }
  function chatLine(name, text, sys) {
    var log = $('chatlog'); var d = document.createElement('div'); d.className = 'm';
    if (sys) { d.style.opacity = '0.7'; d.textContent = text; }
    else { d.innerHTML = '<b>' + esc(name) + ':</b> ' + esc(text); }
    log.appendChild(d);
    while (log.children.length > 8) log.removeChild(log.firstChild);
    setTimeout(function () { if (d.parentNode) d.style.transition = 'opacity 1s'; }, 8000);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function bindChat() {
    $('chatin').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var t = this.value.trim();
        if (t && ws && ws.readyState === 1) { ws.send(JSON.stringify({ type: 'chat', text: t })); chatLine(myUser ? myUser.name : 'You', t); }
        closeChat();
      } else if (e.key === 'Escape') { closeChat(); }
    });
  }

  // ====================================================================
  // ENTER (after auth)
  // ====================================================================
  var entered = false;
  function enter(token, user) {
    if (entered) return; entered = true;
    $('login').style.display = 'none';
    try { history.replaceState({}, document.title, '/theater/'); } catch (e) {}
    // fetch project portals first (buildLounge needs them), then start
    fetch('/theater/projects.json').then(function (r) { return r.json(); })
      .then(function (j) { portals = (j && j.projects) || []; })
      .catch(function () { portals = []; })
      .then(function () {
        initEngine();
        bindChat();
        bindGallery();
        bindMusic();
        loadGallery();
        $('micBtn').addEventListener('click', toggleVoice);
        $('panelBtn').addEventListener('click', addPanelPrompt);
        $('logoutBtn').addEventListener('click', function () {
          if (voiceOn) leaveVoice();
          try { if (ws) ws.close(); } catch (e) {}
          var done = function () { window.location.replace('/theater/'); };
          if (sb) { sb.auth.signOut().then(done, done); } else { done(); }
        });
        connectWS(token);
      });
  }

  // ---- music / youtube (theater-owned, personal — no farmforge, no WS sync) ----
  function mNote(m){ var b = $('banner'); if (b) { b.textContent = m; b.style.opacity = '1'; } }
  function isTypingField(){ var a = document.activeElement; return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')); }
  function ytId(u){ var m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : null; }
  function stopMusic(){ var e = $('musicEmbed'); if (e) e.innerHTML = ''; }
  function playMusic(){
    var url = ($('musicUrl').value || '').trim();
    if (!url) { mNote('paste a YouTube link or audio URL'); return; }
    stopMusic();
    var e = $('musicEmbed'), id = ytId(url);
    if (id) {
      var f = document.createElement('iframe');
      f.width = '100%'; f.height = '240'; f.style.cssText = 'border:0;border-radius:8px';
      f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.allowFullscreen = true;
      f.src = 'https://www.youtube.com/embed/' + id + '?autoplay=1&rel=0';
      e.appendChild(f); mNote('▶ YouTube');
    } else {
      var a = document.createElement('audio');
      a.src = url; a.controls = true; a.autoplay = true; a.style.width = '100%';
      a.onerror = function () { mNote('audio failed — check the URL'); };
      e.appendChild(a); mNote('♪ playing');
    }
  }
  function bindMusic(){
    if (!$('musicBtn')) return;
    $('musicBtn').addEventListener('click', function () {
      var p = $('musicPanel'), open = (p.style.display !== 'block');
      p.style.display = open ? 'block' : 'none';
      if (open) { if (document.exitPointerLock) document.exitPointerLock(); $('musicUrl').focus(); }
    });
    $('musicPlay').addEventListener('click', playMusic);
    $('musicStop').addEventListener('click', function () { stopMusic(); mNote('■ stopped'); });
    $('musicX').addEventListener('click', function () { $('musicPanel').style.display = 'none'; });
    $('musicUrl').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); playMusic(); } });
  }

  // ---- boot ----
  bindLogin();
  startIfSession();
})();
