/* AEPINOIA — the renderer and the outliner UI. Model lives in onion.js; this file only draws it.

   Every dome is an inside-out sphere at an ALLOCATED radius, so two layers can never z-fight. The outliner
   is the authority: reorder a row and the radii are reallocated, which is why the picture always matches
   the list. A layer whose media fails to load is marked FAILED and keeps its row rather than vanishing —
   losing a row silently is how you end up hunting a layer that is not there. */
(function (root) {
  'use strict';
  var O = root.AeOnion;
  if (!O) { console.warn('[aepinoia] onion.js missing'); return; }

  var $ = function (id) { return document.getElementById(id); };
  var reduced = matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var scene, cam, rend, group, layers = [], sel = null, spin = !reduced, orbiting = true;
  var yaw = 0.4, pitch = 0.15, dist = 0.001, raf = 0, t0 = 0, pmrem = null;
  var meshes = {};              // layer id → mesh
  var failed = {};              // layer id → why
  // Solo is a VIEW, not a property of the composition — never saved, never shared, never written back
  // onto the layers. See onion.js composite(): clearing solo must restore exactly what the user had,
  // including the layers they had hidden by hand.
  var soloId = null;

  function msg(t, ms) {
    var e = $('msg'); if (!e) return;
    e.textContent = t; e.style.display = t ? 'block' : 'none';
    if (t) { clearTimeout(msg._t); msg._t = setTimeout(function () { e.style.display = 'none'; }, ms || 4200); }
  }

  // ── loaders. Each resolves to a texture or rejects; a rejection marks ONE layer failed. ───────
  function loadImage(url) {
    return new Promise(function (res, rej) {
      new THREE.TextureLoader().load(url, function (t) {
        t.mapping = THREE.EquirectangularReflectionMapping; res(t);
      }, undefined, function () { rej(new Error('image load failed')); });
    });
  }
  function loadHDR(url) {
    return new Promise(function (res, rej) {
      if (!THREE.RGBELoader) return rej(new Error('RGBELoader absent'));
      new THREE.RGBELoader().load(url, function (t) {
        t.mapping = THREE.EquirectangularReflectionMapping; res(t);
      }, undefined, function () { rej(new Error('HDR load failed')); });
    });
  }
  // The EXR path the forge stubs out with "not yet supported". Loaded as an ES module against the r128
  // shim — exactly the obstacle that stub stands in front of.
  var _exrMod = null;
  function loadEXR(url) {
    return (async function () {
      if (!_exrMod) _exrMod = await import('/dreamfield/vendor/EXRLoader.module.js?v=1');
      var L = _exrMod.EXRLoader;
      if (!L) throw new Error('EXRLoader export missing');
      return await new Promise(function (res, rej) {
        new L().load(url, function (t) {
          t.mapping = THREE.EquirectangularReflectionMapping; res(t);
        }, undefined, function () { rej(new Error('EXR load failed')); });
      });
    })();
  }
  function loadVideo(url) {
    return new Promise(function (res, rej) {
      var v = document.createElement('video');
      v.src = url; v.loop = true; v.muted = true; v.playsInline = true; v.crossOrigin = 'anonymous';
      v.addEventListener('loadeddata', function () {
        v.play().catch(function () { /* autoplay may be refused; the texture still updates once playing */ });
        var t = new THREE.VideoTexture(v);
        t.mapping = THREE.EquirectangularReflectionMapping;
        res(t);
      }, { once: true });
      v.addEventListener('error', function () { rej(new Error('video load failed')); }, { once: true });
    });
  }

  // env-layers.js blends IN-SHADER and can therefore do all five Hydra modes. This page uses
  // MeshBasicMaterial domes, and THREE has no 'difference' blending constant — so 'difference' is
  // accepted, round-trips losslessly, and DRAWS as normal here with the row saying so. Silently
  // rendering it as normal while the label claims difference is the version of this that lies.
  var BLEND = { normal: THREE.NormalBlending, add: THREE.AdditiveBlending,
    multiply: THREE.MultiplyBlending, screen: THREE.AdditiveBlending,
    difference: THREE.NormalBlending };
  var UNRENDERABLE = { difference: 'shader-only — env-layers.js draws this, this page cannot' };

  function domeFor(L, radius) {
    var geo = new THREE.SphereGeometry(radius, 48, 32);
    var mat;
    if (L.kind === 'wire') {
      mat = new THREE.MeshBasicMaterial({ color: L.color, wireframe: true, transparent: true,
        side: THREE.BackSide, depthWrite: false });
    } else if (L.kind === 'sky') {
      // a procedural gradient standing in for the forge's Sky shader, which is an addon this page does
      // not load. Named honestly in the UI as "procedural sky", not as three.js Sky.
      mat = new THREE.ShaderMaterial({
        side: THREE.BackSide, transparent: true, depthWrite: false,
        uniforms: { uT: { value: 0 }, uO: { value: 1 } },
        vertexShader: 'varying vec3 vP; void main(){ vP = position; '
          + 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vP; uniform float uO;'
          + 'void main(){ float h = clamp(normalize(vP).y*0.5+0.5, 0.0, 1.0);'
          + 'vec3 low = vec3(0.93,0.55,0.28), mid = vec3(0.16,0.28,0.52), high = vec3(0.02,0.03,0.09);'
          + 'vec3 c = mix(low, mid, smoothstep(0.0,0.42,h)); c = mix(c, high, smoothstep(0.42,1.0,h));'
          + 'gl_FragColor = vec4(c, uO); }'
      });
    } else {
      mat = new THREE.MeshBasicMaterial({ color: L.kind === 'color' ? L.color : 0xffffff,
        side: THREE.BackSide, transparent: true, depthWrite: false });
    }
    var m = new THREE.Mesh(geo, mat);
    m.name = 'dome:' + L.id;
    return m;
  }

  function applyMedia(L, mesh) {
    if (!O.KINDS[L.kind].needsUrl || !L.url) return;
    var fn = L.kind === 'hdr' ? loadHDR : L.kind === 'exr' ? loadEXR
      : L.kind === 'video' ? loadVideo : loadImage;
    fn(L.url).then(function (tex) {
      if (!mesh || !mesh.material) return;
      mesh.material.map = tex;
      mesh.material.needsUpdate = true;
      delete failed[L.id];
      paint();
    }).catch(function (e) {
      failed[L.id] = e && e.message ? e.message : 'load failed';
      msg('layer "' + L.name + '" — ' + failed[L.id] + '. The row stays so you can fix or remove it.');
      paint();
    });
  }

  function rebuild() {
    if (!scene) return;
    if (group) scene.remove(group);
    group = new THREE.Group();
    meshes = {};
    var comp = O.composite(layers, { solo: soloId });
    for (var i = 0; i < layers.length; i++) {
      var L = layers[i], c = comp[i];
      var m = domeFor(L, c.radius);
      m.material.opacity = c.effective;
      m.material.blending = BLEND[c.blend] || THREE.NormalBlending;
      m.visible = c.effective > 0.001;
      m.scale.setScalar(1 / Math.max(0.2, L.zoom));
      meshes[L.id] = m;
      group.add(m);
      applyMedia(L, m);
    }
    rebuildBoards();
    scene.add(group);
    paint();
    if (root.__aePush) root.__aePush();
  }


  // ── OMNI PLACEMENT rendering: billboards on the shell, turning in the 4D frame ─────────────────
  var frameAngle = 0, boards = {};   // placement id → sprite

  function boardFor(P, L) {
    var mat = new THREE.SpriteMaterial({
      color: P.kind === 'color' ? P.color : 0xffffff,
      transparent: true, depthWrite: false, depthTest: false
    });
    var sp = new THREE.Sprite(mat);
    sp.name = 'board:' + P.id;
    // A Sprite always faces the camera — which IS what a billboard means. Roll is applied through the
    // material rotation rather than the object, because a Sprite's own quaternion is overwritten each
    // frame by the billboarding and any rotation set there is silently discarded.
    mat.rotation = (P.roll || 0) * Math.PI / 180;
    if (O.KINDS[P.kind].needsUrl && P.url) {
      var fn = P.kind === 'hdr' ? loadHDR : P.kind === 'exr' ? loadEXR
        : P.kind === 'video' ? loadVideo : loadImage;
      fn(P.url).then(function (tex) {
        if (!sp.material) return;
        tex.mapping = THREE.UVMapping;      // a billboard is flat, not an environment
        sp.material.map = tex; sp.material.needsUpdate = true;
        delete failed[P.id]; paint();
      }).catch(function (e) {
        failed[P.id] = e && e.message ? e.message : 'load failed';
        msg('placement "' + P.name + '" — ' + failed[P.id]); paint();
      });
    }
    return sp;
  }

  // A VOLUME placement is a gaussian cloud, not a panel: μ at the seat, Σ from the placement's spread.
  // Box-Muller, so it is a real gaussian rather than a uniform blob wearing the name.
  function gaussPair() {
    var u = Math.max(1e-9, Math.random()), v = Math.random();
    var r = Math.sqrt(-2 * Math.log(u));
    return [r * Math.cos(2 * Math.PI * v), r * Math.sin(2 * Math.PI * v)];
  }
  var _gtex = null;
  function gaussSprite() {
    if (_gtex) return _gtex;
    var c = document.createElement('canvas'); c.width = c.height = 48;
    var g = c.getContext('2d'); if (!g) return null;
    var grd = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    for (var i = 0; i <= 8; i++) {
      var x = i / 8;
      grd.addColorStop(x, 'rgba(255,255,255,' + Math.exp(-(x * 2.1) * (x * 2.1) / 2).toFixed(4) + ')');
    }
    g.fillStyle = grd; g.fillRect(0, 0, 48, 48);
    _gtex = new THREE.Texture(c); _gtex.needsUpdate = true; return _gtex;
  }

  function volumeFor(P) {
    var N = 260, sg = O.sigmaOf(P);
    var pos = new Float32Array(N * 3), base = [];
    for (var i = 0; i < N; i++) {
      var a = gaussPair(), b2 = gaussPair();
      base.push({ x: a[0] * sg.x, y: a[1] * sg.y, z: b2[0] * sg.z });
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var pts = new THREE.Points(geo, new THREE.PointsMaterial({
      color: P.color, size: 0.055, map: gaussSprite(), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    pts.name = 'vol:' + P.id;
    pts.userData.base = base;
    return pts;
  }

  // EMPTY declares a hole. It draws a thin open ring so the seat is VISIBLE as deliberate — an
  // invisible nothing and a hole you meant look identical, and only one of them is a decision.
  function emptyFor(P) {
    var seg = 40, arr = [];
    for (var i = 0; i <= seg; i++) {
      var a = (i / seg) * Math.PI * 2;
      arr.push(Math.cos(a), Math.sin(a), 0);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    var ln = new THREE.Line(g, new THREE.LineDashedMaterial({
      color: 0x63708c, transparent: true, opacity: 0.5, dashSize: 0.5, gapSize: 0.35 }));
    ln.computeLineDistances();
    ln.name = 'empty:' + P.id;
    return ln;
  }

  function rebuildBoards() {
    boards = {};
    layers.forEach(function (L, i) {
      var r = O.composite(layers, { solo: soloId })[i].radius;
      (L.placements || []).forEach(function (P) {
        var trit = O.normTrit(P.trit), obj;
        if (trit === 'VOLUME') obj = volumeFor(P);
        else if (trit === 'EMPTY') obj = emptyFor(P);
        else obj = boardFor(P, L);
        boards[P.id] = { sprite: obj, p: P, radius: r, layer: L, trit: trit };
        group.add(obj);
      });
    });
  }

  function tickBoards(dt) {
    frameAngle += (spin ? dt * 0.22 : 0);
    for (var id in boards) {
      if (!Object.prototype.hasOwnProperty.call(boards, id)) continue;
      var b = boards[id], P = b.p, L = b.layer;
      var pos = O.placeAt(P, b.radius, frameAngle);
      b.sprite.position.set(pos.x, pos.y, pos.z);
      var layerEff = O.composite(layers, { solo: soloId }).filter(function (c) { return c.id === L.id; })[0];
      var layerOn = L.visible && layerEff && layerEff.effective > 0.001;

      if (b.trit === 'VOLUME') {
        // μ is the seat; the cloud is rebuilt around it each frame at the current scale, and its
        // MOTION field Δ(t) — which is TIME, distinct from the spatial w — breathes the spread.
        var arr = b.sprite.geometry.attributes.position.array, base = b.sprite.userData.base;
        var beat = P.dur > 0 ? (0.85 + 0.3 * Math.sin(((frameAngle * 2) + (P.t0 || 0)) * (Math.PI * 2 / P.dur))) : 1;
        var k = pos.size * 4.2 * beat;
        for (var j = 0; j < base.length; j++) {
          arr[j * 3] = base[j].x * k; arr[j * 3 + 1] = base[j].y * k; arr[j * 3 + 2] = base[j].z * k;
        }
        b.sprite.geometry.attributes.position.needsUpdate = true;
        b.sprite.visible = !!(layerOn && O.contributes(P));
        b.sprite.material.opacity = b.sprite.visible ? Math.min(1, pos.fade * layerEff.effective) : 0;
      } else if (b.trit === 'EMPTY') {
        var er = pos.size * 0.8;
        b.sprite.scale.set(er, er, er);
        b.sprite.lookAt(0, 0, 0);
        // a declared hole stays visible while its LAYER is on, because the point of it is to be seen
        b.sprite.visible = !!(layerOn && P.visible);
        b.sprite.material.opacity = b.sprite.visible ? 0.5 : 0;
      } else {
        var h = pos.size, w2 = h * (P.aspect || 1.7778);
        b.sprite.scale.set(w2, h, 1);
        var vis = layerOn && O.contributes(P);
        b.sprite.visible = !!vis;
        b.sprite.material.opacity = vis ? Math.min(1, pos.fade * layerEff.effective) : 0;
      }
    }
  }

  function selectedPlacement() {
    if (!sel) return null;
    for (var i = 0; i < layers.length; i++) {
      var ps = layers[i].placements || [];
      for (var j = 0; j < ps.length; j++) if (ps[j].id === sel) return { p: ps[j], L: layers[i] };
    }
    return null;
  }

  // The forge's transform triad, applied to the selected placement. position moves it around the
  // sphere (az/el), rotate rolls it in its own plane, scale resizes it. Drag on the canvas.
  var xform = 'position';
  function applyDrag(dx, dy) {
    var s = selectedPlacement(); if (!s) return false;
    var P = s.p;
    if (xform === 'position') { P.az = O.wrapDeg(P.az + dx * 0.35); P.el = O.clampEl(P.el - dy * 0.3); }
    else if (xform === 'rotate') { P.roll = O.wrapDeg(P.roll + dx * 0.6); if (boards[P.id]) boards[P.id].sprite.material.rotation = P.roll * Math.PI / 180; }
    else { P.scale = Math.max(0.05, Math.min(6, P.scale * (1 - dy * 0.006))); }
    paint();
    return true;
  }

  function addPlacementsTo(L, n, kind) {
    var made = O.ringOf(n, { kind: kind || 'color', color: '#20304a' });
    L.placements = (L.placements || []).concat(made);
    rebuild();
    msg(n + ' screens placed around the horizon on "' + L.name + '" — select one, then use ⊹ ↻ ⤡', 5200);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  // The outliner is rebuilt wholesale, but ONLY the rows — never a container holding a live input, which
  // is the mistake that destroyed a chat field every 500ms in an earlier build.
  function paint() {
    var host = $('rows'); if (!host) return;
    var comp = O.composite(layers, { solo: soloId });
    host.innerHTML = '';
    layers.forEach(function (L, i) {
      var c = comp[i];
      var row = document.createElement('div');
      row.className = 'row' + (sel === L.id ? ' sel' : '') + (c.occludedBy ? ' occl' : '');
      var f = failed[L.id];
      row.innerHTML =
        '<div class="rtop">'
        + '<button class="vis" aria-pressed="' + (L.visible ? 'true' : 'false') + '" data-vis="' + L.id
        + '" title="show / hide">' + (L.visible ? '◉' : '○') + '</button>'
        + '<button class="solo' + (c.soloed ? ' on' : '') + '" aria-pressed="' + (c.soloed ? 'true' : 'false')
        + '" data-solo="' + L.id + '" title="solo — show only this layer, without changing what the '
        + 'others are set to">S</button>'
        + '<button class="rname" data-sel="' + L.id + '">' + O.KINDS[L.kind].glyph + ' ' + esc(L.name)
        + (f ? ' — FAILED' : '') + '</button>'
        + '<span class="rk">' + esc(L.kind) + '</span>'
        + '<button class="rbtn" data-up="' + L.id + '" title="move outward">▲</button>'
        + '<button class="rbtn" data-down="' + L.id + '" title="move inward">▼</button>'
        + '<button class="rbtn" data-del="' + L.id + '" title="remove">✕</button>'
        + '</div>'
        // W3 (rnd/LAYER-STACK-UX-MODUL8.md): sub-properties collapse. Measured before doing it —
        // every row was 225px tall, so four layers made 900px of content inside a 285px outliner and
        // you could see about ONE row at a time. The disclosure adds NO new control: the SELECTED
        // layer is the open one. Selection already means "the layer I am working on", and one-open-
        // at-a-time was the behaviour we wanted anyway, so a chevron would have been a second way to
        // say the same thing.
        + '<div class="rdet' + (sel === L.id ? ' open' : '') + '">'
        + '<div class="rmid">'
        + '<input type="range" min="0" max="100" value="' + Math.round(L.opacity * 100)
        + '" data-op="' + L.id + '" aria-label="opacity">'
        + '<span class="rop">' + Math.round(L.opacity * 100) + '%</span>'
        + '<input type="range" class="rx" min="0" max="100" value="' + Math.round((L.react || 0) * 100)
        + '" data-rx="' + L.id + '" aria-label="audio reactivity" title="react to the bass">'
        + '</div>'
        // W4 (rnd/LAYER-STACK-UX-MODUL8.md): five blends, so five chips rather than a <select>. A
        // dropdown hides which of five modes is active behind a tap, and on a phone it opens a native
        // picker over the whole screen — the same failure as the Compass hiding provenance in a
        // tooltip: the system knows, and the screen does not say. Chips also let a blend this page
        // CANNOT draw say so on its own face instead of being silently chosen and quietly ignored.
        + '<div class="blends" role="group" aria-label="blend mode">'
        + O.BLENDS.map(function (b) {
          var dead = !!UNRENDERABLE[b];
          return '<button class="chip' + (b === L.blend ? ' on' : '') + (dead ? ' dead' : '')
            + '" data-bl="' + L.id + '" data-blv="' + b + '" aria-pressed="' + (b === L.blend ? 'true' : 'false')
            + '"' + (dead ? ' title="' + esc(UNRENDERABLE[b]) + '"' : '') + '>' + b
            + (dead ? ' ⚠' : '') + '</button>';
        }).join('') + '</div>'
        + '<div class="rr">r ' + Math.round(c.radius)
        + (UNRENDERABLE[L.blend] ? ' · ' + L.blend + ': ' + UNRENDERABLE[L.blend] : '')
        + (c.occludedBy ? ' · hidden behind ' + esc(c.occludedBy) : '')
        + (c.mutedBySolo ? ' · muted by solo' : '')
        + (f ? ' · ' + esc(f) : '') + '</div></div>'
        + ((L.placements && L.placements.length) ? '<div class="plist">' + L.placements.map(function (P) {
          return '<div class="pl' + (sel === P.id ? ' sel' : '') + '">'
            + '<button class="pv" data-pvis="' + P.id + '" title="show / hide">'
            + (P.visible ? '◉' : '○') + '</button>'
            + '<button data-psel="' + P.id + '">' + O.KINDS[P.kind].glyph + ' ' + esc(P.name)
            + (failed[P.id] ? ' — FAILED' : '') + '</button>'
            + '<button class="pv" data-ptrit="' + P.id + '" title="cycle trit: EMPTY / SURFACE / VOLUME">'
            + (O.normTrit(P.trit) === 'EMPTY' ? '○' : O.normTrit(P.trit) === 'VOLUME' ? '❋' : '▭') + '</button>'
            + '<span class="pd">' + O.normTrit(P.trit).slice(0, 4).toLowerCase() + ' az ' + Math.round(P.az) + '° el ' + Math.round(P.el)
            + '° w ' + (P.w || 0).toFixed(2) + ' ×' + P.scale.toFixed(2) + '</span>'
            + '<button class="pv" data-pdel="' + P.id + '" title="remove">✕</button></div>';
        }).join('') + '</div>' : '');
      host.appendChild(row);
    });
    var cn = $('cnt'); if (cn) cn.textContent = layers.length;
    var st = $('stat');
    if (st) {
      var vis = comp.filter(function (c) { return c.effective > 0.001; }).length;
      var occ = comp.filter(function (c) { return c.occludedBy; }).length;
      st.innerHTML = '<b>' + layers.length + '</b> layers · <b>' + vis + '</b> contributing'
        + (occ ? ' · <b>' + occ + '</b> occluded' : '')
        + (Object.keys(failed).length ? ' · <b>' + Object.keys(failed).length + '</b> failed' : '')
        + '<br>' + (spin ? 'spinning' : 'still') + ' · drag to orbit';
    }
  }

  function find(id) { for (var i = 0; i < layers.length; i++) if (layers[i].id === id) return i; return -1; }

  function addLayer(kind) {
    var L = O.makeLayer({ kind: kind, opacity: layers.length === 0 ? 1 : 0.6 });
    if (O.KINDS[kind].needsUrl) {
      pickFile(function (file) {
        L.url = URL.createObjectURL(file);
        L.name = file.name.slice(0, 40);
        layers.push(L); sel = L.id; rebuild();
      });
      return;
    }
    layers.push(L); sel = L.id; rebuild();
  }

  var _pickCb = null;
  function pickFile(cb) {
    var p = $('pick'); if (!p) return;
    _pickCb = cb; p.value = ''; p.click();
  }

  function wire() {
    var host = $('rows');
    host.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      // placement rows first — they live inside a layer row, so the layer handler would swallow them
      var pid = t.getAttribute('data-psel') || t.getAttribute('data-pvis') || t.getAttribute('data-pdel')
        || t.getAttribute('data-ptrit');
      if (pid) {
        for (var li = 0; li < layers.length; li++) {
          var ps = layers[li].placements || [];
          for (var pj = 0; pj < ps.length; pj++) {
            if (ps[pj].id !== pid) continue;
            if (t.hasAttribute('data-psel')) { sel = pid; paint(); }
            else if (t.hasAttribute('data-ptrit')) {
              var cur = O.TRITS.indexOf(O.normTrit(ps[pj].trit));
              ps[pj].trit = O.TRITS[(cur + 1) % O.TRITS.length];
              rebuild();
            }
            else if (t.hasAttribute('data-pvis')) { ps[pj].visible = !ps[pj].visible; paint(); }
            else { ps.splice(pj, 1); delete failed[pid]; if (sel === pid) sel = null; rebuild(); }
            return;
          }
        }
        return;
      }
      var id = t.getAttribute('data-vis') || t.getAttribute('data-bl') || t.getAttribute('data-solo') || t.getAttribute('data-sel') || t.getAttribute('data-up')
        || t.getAttribute('data-down') || t.getAttribute('data-del');
      var i = find(id); if (i < 0) return;
      if (t.hasAttribute('data-vis')) { layers[i].visible = !layers[i].visible; rebuild(); }
      // Toggle: soloing the already-soloed layer clears it — no separate unsolo control to hunt for.
      if (t.hasAttribute('data-solo')) { soloId = (soloId === layers[i].id) ? null : layers[i].id; rebuild(); }
      if (t.hasAttribute('data-bl')) { layers[i].blend = t.getAttribute('data-blv'); rebuild(); }
      else if (t.hasAttribute('data-sel')) { sel = id; paint(); }
      else if (t.hasAttribute('data-up')) { layers = O.reorder(layers, i, Math.max(0, i - 1)); rebuild(); }
      else if (t.hasAttribute('data-down')) { layers = O.reorder(layers, i, Math.min(layers.length - 1, i + 1)); rebuild(); }
      else if (t.hasAttribute('data-del')) { layers.splice(i, 1); delete failed[id]; if (sel === id) sel = null; rebuild(); }
    });
    host.addEventListener('input', function (e) {
      var el = e.target;
      var id = el.getAttribute('data-op') || el.getAttribute('data-rx');
      var i = find(id); if (i < 0) return;
      if (el.hasAttribute('data-op')) {
        layers[i].opacity = O.clamp01(+el.value / 100);
        var c = O.composite(layers, { solo: soloId })[i], m = meshes[id];
        if (m) { m.material.opacity = c.effective; m.visible = c.effective > 0.001; }
        var lbl = el.parentNode.querySelector('.rop'); if (lbl) lbl.textContent = el.value + '%';
        var st = $('stat'); if (st) paintStatOnly();
      } else if (el.hasAttribute('data-rx')) {
        layers[i].react = Math.max(0, Math.min(1, (+el.value || 0) / 100));
        if (root.__aePush) root.__aePush();          // reactivity is part of the shared mix
      }
      // The old catch-all `else` set blend from el.value — it existed for the <select> that W4 replaced
      // with chips. Left in place it would be a trap: ANY future input added to a row would silently
      // rewrite that layer's blend mode. Blend is click-driven now, handled with the other buttons.
    });
    function paintStatOnly() {
      var comp = O.composite(layers, { solo: soloId }), st = $('stat');
      var vis = comp.filter(function (c) { return c.effective > 0.001; }).length;
      var occ = comp.filter(function (c) { return c.occludedBy; }).length;
      st.innerHTML = '<b>' + layers.length + '</b> layers · <b>' + vis + '</b> contributing'
        + (occ ? ' · <b>' + occ + '</b> occluded' : '')
        + '<br>' + (spin ? 'spinning' : 'still') + ' · drag to orbit';
    }

    document.querySelectorAll('#add button').forEach(function (b) {
      b.addEventListener('click', function () { addLayer(b.getAttribute('data-add')); });
    });

    $('pick').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f && _pickCb) { var cb = _pickCb; _pickCb = null; cb(f); }
    });

    $('btn-spin').addEventListener('click', function () {
      spin = !spin; this.classList.toggle('active', spin); paint();
    });
    $('btn-orbit').addEventListener('click', function () {
      orbiting = !orbiting; this.classList.toggle('active', orbiting);
    });
    $('btn-wipe').addEventListener('click', function () {
      layers = []; failed = {}; sel = null; rebuild(); msg('stack cleared', 1800);
    });
    $('btn-demo').addEventListener('click', demo);
    $('btn-react').addEventListener('click', function () {
      var R = root.AeReact;
      if (!R) { msg('react.js did not load'); return; }
      if (R.enabled()) { R.disable(); this.classList.remove('active'); msg('reactivity off', 2500); return; }
      if (!R.enable()) {
        msg('no audio to react to — ' + (R.why() || 'nothing is playing') + '. audiobus taps the master '
          + 'output, so add a video layer or start some audio first.', 6000);
        return;
      }
      this.classList.add('active');
      var anyReactive = layers.some(function (L) { return (L.react || 0) > 0; });
      msg('reactivity on — ' + (anyReactive ? 'reactive layers will pulse to the bass'
        : 'now raise a layer\'s ♬ slider; every layer is at 0 so nothing will move yet'), 6000);
    });
    // ── SHARE: publish this mix to the room in env-layers' own format, over Loom ────────────────
    var sharing = false;
    $('btn-share').addEventListener('click', function () {
      var S = root.AeShare;
      if (!S) { msg('share.js did not load'); return; }
      sharing = !sharing;
      this.classList.toggle('active', sharing);
      if (!sharing) { msg('stopped sharing — your mix stays local', 3000); return; }
      S.connect({ onApply: function (mix) {
        // a peer's mix arrives in env-layers shape; convert through the same bridge, never a second path
        var got = O.fromEnvLayers(mix);
        if (!got.length) return;
        layers = got; failed = {}; sel = null; rebuild();
        var un = mix.layers.filter(function (l) { return l.unresolved; }).length;
        msg('received a mix of ' + got.length + ' layer(s)'
          + (un ? ' — ' + un + ' had local-only media that cannot travel' : '')
          + (mix.rejected ? ' · ' + mix.rejected + ' refused' : ''), 5200);
      } });
      msg('sharing to the room — last publish wins, there is no authority', 5000);
      pushShare();
    });
    function pushShare() {
      if (!sharing || !root.AeShare) return;
      var doc = O.toEnvLayers(layers);
      var ok = root.AeShare.publish(doc);
      if (ok && doc._lossy) {
        msg('shared, but env-layers holds four dome layers: ' + doc._dropped + ' layer(s) and '
          + doc._placementsDropped + ' placement(s) could not travel', 6000);
      }
    }
    root.__aePush = pushShare;
    O.TRANSFORMS.forEach(function (m) {
      var b = $('btn-' + m); if (!b) return;
      b.addEventListener('click', function () {
        xform = m;
        O.TRANSFORMS.forEach(function (k) {
          var e2 = $('btn-' + k); if (e2) e2.classList.toggle('active', k === m); });
        msg('transform: ' + m + (selectedPlacement() ? ' — drag the view' : ' — select a screen first'), 3000);
      });
    });
    $('btn-cinema').addEventListener('click', function () {
      var L = null, i = find(sel);
      if (i >= 0) L = layers[i];
      if (!L) { var s2 = selectedPlacement(); if (s2) L = s2.L; }
      if (!L) L = layers[layers.length - 1];
      if (!L) { msg('add a layer first — screens are placed ON a layer\'s shell'); return; }
      addPlacementsTo(L, 6, 'color');
    });
    $('btn-save').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(O.serialise(layers), null, 1)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'aepinoia-stack.json'; a.click();
      msg('saved ' + layers.length + ' layer(s) — note that blob: media URLs do not survive a reload', 5200);
    });
    $('btn-load').addEventListener('click', function () {
      pickFile(function (file) {
        var r = new FileReader();
        r.onload = function () {
          try {
            var doc = JSON.parse(r.result);
            var got = O.deserialise(doc);
            if (!got.length) { msg('that file held no layers'); return; }
            layers = got; failed = {}; sel = null; rebuild();
            var need = layers.filter(function (L) { return O.KINDS[L.kind].needsUrl && !L.url; }).length;
            msg('loaded ' + layers.length + ' layer(s)'
              + (need ? ' — ' + need + ' need their media re-attached' : ''), 5200);
          } catch (err) { msg('that file is not a stack: ' + err.message); }
        };
        r.readAsText(file);
      });
    });

    addEventListener('keydown', function (e) {
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName)) return;
      var k = e.key.toLowerCase();
      if (k === 'a') $('btn-react').click();
      else if (k === 'k') $('btn-share').click();
      else if (k === 'g') $('btn-position').click();
      else if (k === 'r') $('btn-rotate').click();
      else if (k === 'c') $('btn-cinema').click();
      else if (k === 'p') $('btn-spin').click();
      else if (k === 'o') $('btn-orbit').click();
      else if (k === 's') { if (selectedPlacement()) $('btn-scale').click(); else $('btn-save').click(); }
      else if (k === 'l') $('btn-load').click();
      else if (k === 'd') $('btn-demo').click();
      else if (e.key === 'Delete') $('btn-wipe').click();
    });

    // orbit
    var down = false, lx = 0, ly = 0;
    var cv = $('vp');
    cv.addEventListener('pointerdown', function (e) {
      if (!orbiting) return;
      down = true; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - lx, dy = e.clientY - ly;
      // a selected screen takes the drag; otherwise the drag orbits the view
      if (!applyDrag(dx, dy)) {
        yaw -= dx * 0.005; pitch += dy * 0.004;
        pitch = Math.max(-1.45, Math.min(1.45, pitch));
      }
      lx = e.clientX; ly = e.clientY;
    });
    cv.addEventListener('pointerup', function (e) {
      down = false;
      try { cv.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
    });
  }

  function demo() {
    layers = [
      O.makeLayer({ kind: 'sky',   name: 'horizon gradient', opacity: 1 }),
      O.makeLayer({ kind: 'color', name: 'indigo wash', color: '#1b2a6b', opacity: 0.35, blend: 'add' }),
      O.makeLayer({ kind: 'wire',  name: 'shell grid', color: '#84e0d0', opacity: 0.22 }),
      O.makeLayer({ kind: 'color', name: 'amber core', color: '#e8a33d', opacity: 0.18, blend: 'add' })
    ];
    failed = {}; sel = layers[0].id; rebuild();
    msg('demo stack: four composited domes, outermost first. Reorder with ▲▼ and the radii reallocate.', 6000);
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!rend || !scene || !cam) return;
    if (!t0) t0 = ts;
    var t = (ts - t0) / 1000;
    var R = root.AeReact;
    var beat = R ? R.tick() : 0;
    if (spin && group) group.rotation.y = t * 0.02;
    // reactive layers pulse: opacity toward their own maximum, rotation nudged forward
    if (group && R && R.enabled()) {
      var dtR = frame._lastR ? Math.min(0.25, t - frame._lastR) : 0; frame._lastR = t;
      var comp2 = O.composite(layers, { solo: soloId });
      for (var ri = 0; ri < layers.length; ri++) {
        var LR = layers[ri]; if (!(LR.react > 0)) continue;
        var m2 = meshes[LR.id]; if (!m2 || !m2.material) continue;
        var eff = comp2[ri].effective;
        m2.material.opacity = R.opacityFor(eff, LR.react, beat);
        if (m2.material.uniforms && m2.material.uniforms.uO) m2.material.uniforms.uO.value = m2.material.opacity;
        m2.rotation.y = R.spinFor(m2.rotation.y, LR.react, beat, dtR);
      }
    }
    tickBoards(frame._last ? (t - frame._last) : 0); frame._last = t;
    if (group) {
      group.children.forEach(function (m) {
        if (m.material && m.material.uniforms && m.material.uniforms.uT) m.material.uniforms.uT.value = t;
        if (m.material && m.material.uniforms && m.material.uniforms.uO) {
          var L = layers.filter(function (x) { return 'dome:' + x.id === m.name; })[0];
          if (L) {
            var i = find(L.id);
            if (i >= 0) m.material.uniforms.uO.value = O.composite(layers, { solo: soloId })[i].effective;
          }
        }
      });
    }
    cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist,
      Math.cos(yaw) * Math.cos(pitch) * dist);
    cam.lookAt(Math.sin(yaw) * 10, Math.sin(pitch) * 10, Math.cos(yaw) * 10);
    rend.render(scene, cam);
  }

  function onResize() {
    if (!rend || !cam) return;
    cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
    rend.setSize(innerWidth, innerHeight);
  }

  function boot() {
    var cv = $('vp');
    if (!cv || !window.THREE) { msg('three.js did not load'); return; }
    scene = new THREE.Scene();
    cam = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 4000);
    rend = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
    rend.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    rend.setSize(innerWidth, innerHeight);
    addEventListener('resize', onResize, { passive: true });
    wire();
    demo();
    raf = requestAnimationFrame(frame);
  }

  root.__ae = {
    layers: function () { return layers.slice(); },
    composite: function () { return O.composite(layers, { solo: soloId }); },
    add: addLayer, rebuild: rebuild, failed: function () { return Object.assign({}, failed); },
    demo: demo, meshCount: function () { return group ? group.children.length : 0; },
    spin: function () { return spin; },
    beat: function () { return root.AeReact ? root.AeReact.beat() : 0; },
    setReact: function (i, v) { if (layers[i]) { layers[i].react = v; paint(); } },
    boards: function () { return Object.keys(boards).length; },
    cinema: function (n) { var L = layers[layers.length - 1]; if (L) addPlacementsTo(L, n || 6, 'color'); },
    select: function (id) { sel = id; paint(); },
    xform: function (m) { if (m) xform = m; return xform; },
    drag: function (dx, dy) { return applyDrag(dx, dy); },
    setTrit: function (id, tr) { var ps = layers.reduce(function (a, L) { return a.concat(L.placements || []); }, []);
      for (var i = 0; i < ps.length; i++) if (ps[i].id === id) { ps[i].trit = O.normTrit(tr); rebuild(); return true; } return false; },
    placements: function () { return layers.reduce(function (a, L) { return a.concat(L.placements || []); }, []); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
