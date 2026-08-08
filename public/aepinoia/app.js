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

  var BLEND = { normal: THREE.NormalBlending, add: THREE.AdditiveBlending,
    multiply: THREE.MultiplyBlending, screen: THREE.AdditiveBlending };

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
    var comp = O.composite(layers);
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
    scene.add(group);
    paint();
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  // The outliner is rebuilt wholesale, but ONLY the rows — never a container holding a live input, which
  // is the mistake that destroyed a chat field every 500ms in an earlier build.
  function paint() {
    var host = $('rows'); if (!host) return;
    var comp = O.composite(layers);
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
        + '<button class="rname" data-sel="' + L.id + '">' + O.KINDS[L.kind].glyph + ' ' + esc(L.name)
        + (f ? ' — FAILED' : '') + '</button>'
        + '<span class="rk">' + esc(L.kind) + '</span>'
        + '<button class="rbtn" data-up="' + L.id + '" title="move outward">▲</button>'
        + '<button class="rbtn" data-down="' + L.id + '" title="move inward">▼</button>'
        + '<button class="rbtn" data-del="' + L.id + '" title="remove">✕</button>'
        + '</div>'
        + '<div class="rmid">'
        + '<input type="range" min="0" max="100" value="' + Math.round(L.opacity * 100)
        + '" data-op="' + L.id + '" aria-label="opacity">'
        + '<span class="rop">' + Math.round(L.opacity * 100) + '%</span>'
        + '<select data-bl="' + L.id + '" aria-label="blend">'
        + O.BLENDS.map(function (b) {
          return '<option value="' + b + '"' + (b === L.blend ? ' selected' : '') + '>' + b + '</option>';
        }).join('') + '</select></div>'
        + '<div class="rr">r ' + Math.round(c.radius)
        + (c.occludedBy ? ' · hidden behind ' + esc(c.occludedBy) : '')
        + (f ? ' · ' + esc(f) : '') + '</div>';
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
      var id = t.getAttribute('data-vis') || t.getAttribute('data-sel') || t.getAttribute('data-up')
        || t.getAttribute('data-down') || t.getAttribute('data-del');
      var i = find(id); if (i < 0) return;
      if (t.hasAttribute('data-vis')) { layers[i].visible = !layers[i].visible; rebuild(); }
      else if (t.hasAttribute('data-sel')) { sel = id; paint(); }
      else if (t.hasAttribute('data-up')) { layers = O.reorder(layers, i, Math.max(0, i - 1)); rebuild(); }
      else if (t.hasAttribute('data-down')) { layers = O.reorder(layers, i, Math.min(layers.length - 1, i + 1)); rebuild(); }
      else if (t.hasAttribute('data-del')) { layers.splice(i, 1); delete failed[id]; if (sel === id) sel = null; rebuild(); }
    });
    host.addEventListener('input', function (e) {
      var el = e.target;
      var id = el.getAttribute('data-op') || el.getAttribute('data-bl');
      var i = find(id); if (i < 0) return;
      if (el.hasAttribute('data-op')) {
        layers[i].opacity = O.clamp01(+el.value / 100);
        var c = O.composite(layers)[i], m = meshes[id];
        if (m) { m.material.opacity = c.effective; m.visible = c.effective > 0.001; }
        var lbl = el.parentNode.querySelector('.rop'); if (lbl) lbl.textContent = el.value + '%';
        var st = $('stat'); if (st) paintStatOnly();
      } else {
        layers[i].blend = O.normBlend(el.value); rebuild();
      }
    });
    function paintStatOnly() {
      var comp = O.composite(layers), st = $('stat');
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
      if (k === 'p') $('btn-spin').click();
      else if (k === 'o') $('btn-orbit').click();
      else if (k === 's') $('btn-save').click();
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
      yaw -= (e.clientX - lx) * 0.005; pitch += (e.clientY - ly) * 0.004;
      pitch = Math.max(-1.45, Math.min(1.45, pitch));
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
    if (spin && group) group.rotation.y = t * 0.02;
    if (group) {
      group.children.forEach(function (m) {
        if (m.material && m.material.uniforms && m.material.uniforms.uT) m.material.uniforms.uT.value = t;
        if (m.material && m.material.uniforms && m.material.uniforms.uO) {
          var L = layers.filter(function (x) { return 'dome:' + x.id === m.name; })[0];
          if (L) {
            var i = find(L.id);
            if (i >= 0) m.material.uniforms.uO.value = O.composite(layers)[i].effective;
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
    composite: function () { return O.composite(layers); },
    add: addLayer, rebuild: rebuild, failed: function () { return Object.assign({}, failed); },
    demo: demo, meshCount: function () { return group ? group.children.length : 0; },
    spin: function () { return spin; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
