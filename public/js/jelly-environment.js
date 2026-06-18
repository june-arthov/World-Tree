// === JELLY ENVIRONMENT — Spaceship Sci-Fi + Gaussian Splat Galaxy Fields ===
// Replaces grey floor. Procedural starfield, glowing grid, splat nebula volumes
// Attaches to window.JellyEnvironment
(function() {
  "use strict";

  var _scene = null;
  var _envGroup = null;
  var _currentEnv = 'spaceship';
  var _splatClouds = [];

  // ── STARFIELD ────────────────────────────────────────────
  function createStarfield(count, radius, colorVar) {
    var geo = new THREE.BufferGeometry();
    var positions = new Float32Array(count * 3);
    var colors = new Float32Array(count * 3);
    var sizes = new Float32Array(count);

    for (var i = 0; i < count; i++) {
      // Random sphere distribution
      var theta = Math.random() * Math.PI * 2;
      var phi = Math.acos(2 * Math.random() - 1);
      var r = radius * (0.3 + Math.random() * 0.7);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      // Star colors: white/blue/gold variation
      var colorChoice = Math.random();
      if (colorChoice < 0.6) {
        colors[i * 3] = 0.8 + Math.random() * 0.2;
        colors[i * 3 + 1] = 0.85 + Math.random() * 0.15;
        colors[i * 3 + 2] = 0.9 + Math.random() * 0.1;
      } else if (colorChoice < 0.8) {
        colors[i * 3] = 0.4 + Math.random() * 0.2;
        colors[i * 3 + 1] = 0.6 + Math.random() * 0.3;
        colors[i * 3 + 2] = 1.0;
      } else {
        colors[i * 3] = 1.0;
        colors[i * 3 + 1] = 0.7 + Math.random() * 0.3;
        colors[i * 3 + 2] = 0.4 + Math.random() * 0.3;
      }

      sizes[i] = 0.5 + Math.random() * 2.5;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    var mat = new THREE.PointsMaterial({
      size: 0.3,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.9
    });

    return new THREE.Points(geo, mat);
  }

  // ── SCI-FI GRID FLOOR ────────────────────────────────────
  function createGridFloor(size, divisions, color, opacity) {
    var group = new THREE.Group();
    group.name = 'jelly-grid-floor';

    // Main grid
    var gridHelper = new THREE.PolarGridHelper(size / 2, divisions, divisions, 64, color, color);
    gridHelper.position.y = -0.01;
    group.add(gridHelper);

    // Secondary finer grid
    var fineGrid = new THREE.PolarGridHelper(size / 2, divisions * 4, divisions * 4, 128, color, color);
    fineGrid.position.y = -0.005;
    fineGrid.material.opacity = opacity * 0.3;
    fineGrid.material.transparent = true;
    group.add(fineGrid);

    // Glow ring at center
    var ringGeo = new THREE.TorusGeometry(size * 0.3, 0.05, 16, 64);
    var ringMat = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: opacity * 0.4,
      depthWrite: false
    });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    group.add(ring);

    // Outer boundary ring
    var outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(size * 0.48, 0.08, 16, 100),
      new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opacity * 0.25, depthWrite: false })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.01;
    group.add(outerRing);

    return group;
  }

  // ── GAUSSIAN SPLAT GALAXY FIELD ──────────────────────────
  function createSplatGalaxy(count, spread, arms) {
    var group = new THREE.Group();
    group.name = 'jelly-splat-galaxy';

    // Spiral arm distribution
    var geo = new THREE.BufferGeometry();
    var positions = new Float32Array(count * 3);
    var colors = new Float32Array(count * 3);

    for (var i = 0; i < count; i++) {
      var arm = i % arms;
      var armAngle = (arm / arms) * Math.PI * 2;
      var dist = Math.pow(Math.random(), 0.5) * spread;
      var spiralAngle = armAngle + dist * 0.8;
      var scatter = (1 - dist / spread) * spread * 0.15;

      var x = Math.cos(spiralAngle) * dist + (Math.random() - 0.5) * scatter;
      var z = Math.sin(spiralAngle) * dist + (Math.random() - 0.5) * scatter;
      var y = (Math.random() - 0.5) * spread * 0.08 * (1 - dist / spread);

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      // Color gradient: core (gold/white) → arms (blue/purple)
      var t = dist / spread;
      if (t < 0.2) {
        colors[i * 3] = 1.0;
        colors[i * 3 + 1] = 0.85;
        colors[i * 3 + 2] = 0.5;
      } else if (t < 0.5) {
        colors[i * 3] = 0.6 + Math.random() * 0.3;
        colors[i * 3 + 1] = 0.5 + Math.random() * 0.3;
        colors[i * 3 + 2] = 1.0;
      } else {
        colors[i * 3] = 0.3 + Math.random() * 0.3;
        colors[i * 3 + 1] = 0.2 + Math.random() * 0.2;
        colors[i * 3 + 2] = 0.7 + Math.random() * 0.3;
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    var mat = new THREE.PointsMaterial({
      size: 0.15,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.8
    });

    var cloud = new THREE.Points(geo, mat);
    cloud.position.y = -0.2;
    group.add(cloud);
    _splatClouds.push(cloud);

    // Nebula clusters — larger colored splats
    for (var n = 0; n < 3; n++) {
      var nCount = Math.floor(count * 0.15);
      var nGeo = new THREE.BufferGeometry();
      var nPos = new Float32Array(nCount * 3);
      var nCol = new Float32Array(nCount * 3);

      var cx = (Math.random() - 0.5) * spread * 0.6;
      var cz = (Math.random() - 0.5) * spread * 0.6;
      var nebColor = [new THREE.Color().setHSL(Math.random(), 0.8, 0.6)];

      for (var j = 0; j < nCount; j++) {
        nPos[j * 3] = cx + (Math.random() - 0.5) * spread * 0.15;
        nPos[j * 3 + 1] = (Math.random() - 0.5) * spread * 0.04;
        nPos[j * 3 + 2] = cz + (Math.random() - 0.5) * spread * 0.15;
        nCol[j * 3] = nebColor[0].r;
        nCol[j * 3 + 1] = nebColor[0].g;
        nCol[j * 3 + 2] = nebColor[0].b;
      }

      nGeo.setAttribute('position', new THREE.BufferAttribute(nPos, 3));
      nGeo.setAttribute('color', new THREE.BufferAttribute(nCol, 3));

      var nCloud = new THREE.Points(nGeo, new THREE.PointsMaterial({
        size: 0.4,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.5
      }));
      nCloud.position.y = -0.1;
      group.add(nCloud);
      _splatClouds.push(nCloud);
    }

    return group;
  }

  // ── LIGHTING RIG ─────────────────────────────────────────
  function createLightingRig(envName) {
    var group = new THREE.Group();
    group.name = 'jelly-lighting';

    if (envName === 'spaceship') {
      // Cool ambient + accent lights
      var ambient = new THREE.AmbientLight(0x112244, 0.6);
      group.add(ambient);

      var key = new THREE.DirectionalLight(0x8899cc, 0.8);
      key.position.set(5, 10, 5);
      group.add(key);

      var rim = new THREE.DirectionalLight(0x4488ff, 0.4);
      rim.position.set(-5, 2, -5);
      group.add(rim);

      // Floor bounce
      var bounce = new THREE.PointLight(0x2244aa, 0.5, 20);
      bounce.position.set(0, 0.1, 0);
      group.add(bounce);

    } else if (envName === 'cosmic') {
      var amb = new THREE.AmbientLight(0x221133, 0.4);
      group.add(amb);

      var star = new THREE.PointLight(0xffccaa, 0.6, 50);
      star.position.set(0, 8, 0);
      group.add(star);

    } else {
      // Default
      var defAmb = new THREE.AmbientLight(0x333344, 0.7);
      group.add(defAmb);
      var defKey = new THREE.DirectionalLight(0xffffff, 0.6);
      defKey.position.set(5, 10, 5);
      group.add(defKey);
    }

    return group;
  }

  // ── PUBLIC API ──────────────────────────────────────────
  window.JellyEnvironment = {
    apply: function(scene, envName) {
      _scene = scene;
      _currentEnv = envName || 'spaceship';

      // Remove old environment
      if (_envGroup) {
        scene.remove(_envGroup);
        _envGroup.traverse(function(c) {
          if (c.geometry) c.geometry.dispose();
          if (c.material) {
            if (Array.isArray(c.material)) c.material.forEach(function(m) { m.dispose(); });
            else c.material.dispose();
          }
        });
      }

      _envGroup = new THREE.Group();
      _envGroup.name = 'jelly-environment';
      _splatClouds = [];

      // Starfield — always present
      var stars = createStarfield(3000, 80, true);
      stars.name = 'jelly-starfield';
      _envGroup.add(stars);

      if (_currentEnv === 'spaceship') {
        // Sci-fi grid floor
        var grid = createGridFloor(30, 32, 0x3366aa, 0.4);
        _envGroup.add(grid);

        // Small distant stars
        var farStars = createStarfield(2000, 120, true);
        _envGroup.add(farStars);

        // Galaxy splat field
        var galaxy = createSplatGalaxy(5000, 25, 4);
        galaxy.position.y = -0.5;
        _envGroup.add(galaxy);

      } else if (_currentEnv === 'cosmic') {
        // Dark cosmic — just stars + galaxy
        var cosGalaxy = createSplatGalaxy(8000, 35, 6);
        cosGalaxy.position.y = -0.3;
        _envGroup.add(cosGalaxy);

        // Nebula gas clouds
        for (var i = 0; i < 5; i++) {
          var gasCount = 1000;
          var gGeo = new THREE.BufferGeometry();
          var gPos = new Float32Array(gasCount * 3);
          var gCol = new Float32Array(gasCount * 3);
          var hue = Math.random();
          var col = new THREE.Color().setHSL(hue, 0.7, 0.4);

          for (var j = 0; j < gasCount; j++) {
            gPos[j * 3] = (Math.random() - 0.5) * 40;
            gPos[j * 3 + 1] = (Math.random() - 0.5) * 20;
            gPos[j * 3 + 2] = (Math.random() - 0.5) * 40;
            gCol[j * 3] = col.r * (0.5 + Math.random() * 0.5);
            gCol[j * 3 + 1] = col.g * (0.5 + Math.random() * 0.5);
            gCol[j * 3 + 2] = col.b * (0.5 + Math.random() * 0.5);
          }

          gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
          gGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3));
          var gasCloud = new THREE.Points(gGeo, new THREE.PointsMaterial({
            size: 0.5, vertexColors: true, blending: THREE.AdditiveBlending,
            depthWrite: false, transparent: true, opacity: 0.3
          }));
          _envGroup.add(gasCloud);
        }

      } else {
        // Default — simple starfield
      }

      // Lighting
      var lights = createLightingRig(_currentEnv);
      _envGroup.add(lights);

      scene.add(_envGroup);

      // Set scene background
      scene.background = new THREE.Color(_currentEnv === 'cosmic' ? 0x050510 : 0x050812);
      if (scene.fog) scene.fog = null;

      console.log('[JellyEnvironment] Applied ' + _currentEnv + ' environment');
    },

    removeFloor: function(scene) {
      scene.traverse(function(obj) {
        if (obj.name === 'jelly-grid-floor' || (obj.userData && obj.userData.isDefaultFloor)) {
          if (obj.parent) obj.parent.remove(obj);
        }
      });
    },

    getCurrent: function() { return _currentEnv; },

    getSplatClouds: function() { return _splatClouds; },

    // Animate splat clouds (call in render loop)
    update: function(dt) {
      _splatClouds.forEach(function(cloud, i) {
        cloud.rotation.y += dt * 0.02 * (i + 1) * 0.3;
        if (i === 0) cloud.rotation.x += dt * 0.005;
      });
    },

    // Environments list
    environments: ['spaceship', 'cosmic', 'default']
  };

  console.log('[JellyEnvironment] Spaceship grid + starfield + splat galaxy fields ready.');
})();
