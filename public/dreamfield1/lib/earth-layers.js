/* earth-layers.js — Photoshop-style LAYER OUTLINER for the Earth's onion layers.
   The globe is stacked onion layers: surface (ocean+land), atmosphere (blue glow),
   clouds (white veil), night lights (cities), graticule (lat/lon). Each is a real
   THREE material. This panel gives each one an eye (visibility), a blend mode, and
   an opacity/intensity slider — so you can dial the "extra blue" down per layer,
   exactly like Photoshop.

   Wires to the live refs: window.__earth / __atmo / __clouds / __graticule.
   These appear at DIFFERENT times (inline script, field-dreams, graticule mount),
   so we poll and bind each layer the moment its ref exists.
*/
(function () {
  'use strict';
  var T = window.THREE || null;

  // ---- blend modes (Photoshop names → THREE blending) ---------------------
  var BLENDS = [
    ['normal',   'Normal'],
    ['screen',   'Screen (add)'],
    ['multiply', 'Multiply'],
    ['subtract', 'Subtract']
  ];
  function blendConst(name) {
    if (!T) return null;
    if (name === 'screen') return T.AdditiveBlending;
    if (name === 'multiply') return T.MultiplyBlending;
    if (name === 'subtract') return T.SubtractiveBlending;
    return T.NormalBlending;
  }

  // ---- layer registry ------------------------------------------------------
  var LAYERS = [
    { id: 'surface', name: 'Surface · ocean + land', ref: function () { return window.__earth; },    kind: 'surface' },
    { id: 'atmo',    name: 'Atmosphere · blue glow', ref: function () { return window.__atmo; },     kind: 'atmo' },
    { id: 'clouds',  name: 'Clouds · white veil',    ref: function () { return window.__clouds; },   kind: 'clouds' },
    { id: 'night',   name: 'Night lights · cities',  ref: function () { return window.__earth; },    kind: 'night' },
    { id: 'grat',    name: 'Graticule · lat/lon',    ref: function () { return window.__graticule; }, kind: 'grat' }
  ];

  // ---- living-Earth shader appearance knobs (field-dreams.js uniforms) -------
  // These live on the custom ShaderMaterial, not the old standard material.
  var MATERIAL = [
    { id: 'specular', uni: 'uSpecular',       name: 'Ocean specular',   min: 0, max: 100, def: 55, scale: 1 / 100 },
    { id: 'shininess', uni: 'uShininess',     name: 'Specular shine',   min: 0, max: 200, def: 96, scale: 1 },
    { id: 'twilight', uni: 'uTwilight',       name: 'Twilight glow',    min: 0, max: 100, def: 8,  scale: 1 / 100 },
    { id: 'relief',   uni: 'uRelief',         name: 'Terrain relief',   min: 0, max: 100, def: 0,  scale: 1 / 100 },
    { id: 'height',   uni: 'uTerrainHeight',  name: 'Terrain height',   min: 0, max: 300, def: 120, scale: 1 / 100 },
    { id: 'normal',   uni: 'uNormalStrength', name: 'Normal strength',  min: 0, max: 100, def: 85, scale: 1 / 100 }
  ];

  // ---- DOM -----------------------------------------------------------------
  function el(tag, css, text) {
    var e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text != null) e.textContent = text;
    return e;
  }

  function build() {
    if (document.getElementById('earth-layers')) return;

    var root = el('div', 'position:fixed;right:12px;top:64px;z-index:90;width:252px;background:rgba(5,9,17,.94);border:1px solid #24405c;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.5);color:#9fb8d0;font:11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;pointer-events:auto;user-select:none');
    root.id = 'earth-layers';

    var head = el('div', 'display:flex;align-items:center;gap:6px;padding:8px 10px;cursor:pointer;font-weight:700;letter-spacing:.5px;color:#e8c77e');
    head.innerHTML = '<span>🜨 EARTH LAYERS</span><span style="margin-left:auto;color:#5a8a9a;font-weight:400">—</span>';
    root.appendChild(head);

    var body = el('div', '');
    body.id = 'el-body';
    root.appendChild(body);

    LAYERS.forEach(function (L) {
      var row = el('div', 'display:flex;align-items:center;gap:6px;padding:6px 10px;border-top:1px solid #15223042');
      row.id = 'el-row-' + L.id;

      // eye
      var eye = el('span', 'cursor:pointer;color:#8fd7a0;flex:0 0 auto');
      eye.textContent = '◉';
      eye.title = 'toggle visibility';
      eye.dataset.on = '1';
      row.appendChild(eye);

      // name
      row.appendChild(el('span', 'flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#bcd4e8', L.name));

      // blend mode (transparent layers only)
      if (L.kind === 'atmo' || L.kind === 'clouds') {
        var sel = el('select', 'flex:0 0 64px;background:#0c1622;color:#9fd0e8;border:1px solid #24405c;border-radius:6px;font:10px ui-monospace,monospace;padding:2px');
        BLENDS.forEach(function (b) {
          var o = document.createElement('option');
          o.value = b[0]; o.textContent = b[1];
          sel.appendChild(o);
        });
        sel.id = 'el-blend-' + L.id;
        row.appendChild(sel);
      }

      // color picker (atmosphere tint — the "extra blue" lives here)
      if (L.kind === 'atmo') {
        var col = el('input', 'flex:0 0 26px;width:26px;height:20px;background:#0c1622;border:1px solid #24405c;border-radius:5px;cursor:pointer;padding:0');
        col.type = 'color';
        col.value = '#59a6ff';   // ≈ (0.35, 0.65, 1.0) — the baked atmosphere blue
        col.id = 'el-color-' + L.id;
        col.title = 'atmosphere color';
        row.appendChild(col);
      }

      // opacity / intensity slider
      var range = el('input', 'flex:1;min-width:40px;accent-color:#58e6ff;cursor:pointer');
      range.type = 'range';
      range.min = '0'; range.max = '100'; range.value = '100';
      range.id = 'el-op-' + L.id;
      range.title = L.kind === 'night' ? 'intensity (0–200%)' : 'opacity (0–100%)';
      if (L.kind === 'night') range.max = '200';
      row.appendChild(range);

      body.appendChild(row);
    });

    // ---- material section (living-Earth shader knobs) ----
    var matHead = el('div', 'display:flex;align-items:center;gap:6px;padding:7px 10px;border-top:1px solid #24405c;cursor:pointer;color:#9fd0e8;font-weight:700;letter-spacing:.4px;margin-top:2px');
    matHead.innerHTML = '<span>⚙ EARTH MATERIAL</span><span style="margin-left:auto;color:#5a8a9a;font-weight:400">—</span>';
    root.appendChild(matHead);

    var matBody = el('div', '');
    matBody.id = 'el-mat-body';
    root.appendChild(matBody);

    MATERIAL.forEach(function (M) {
      var mrow = el('div', 'display:flex;align-items:center;gap:6px;padding:4px 10px');
      mrow.appendChild(el('span', 'flex:0 0 96px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#8ab4d8', M.name));
      var mrange = el('input', 'flex:1;min-width:40px;accent-color:#58e6ff;cursor:pointer');
      mrange.type = 'range';
      mrange.min = String(M.min); mrange.max = String(M.max); mrange.value = String(M.def);
      mrange.id = 'el-mat-' + M.id;
      mrange.title = M.name;
      mrow.appendChild(mrange);
      matBody.appendChild(mrow);
    });

    matHead.addEventListener('click', function () {
      var open = matBody.style.display !== 'none';
      matBody.style.display = open ? 'none' : '';
      matHead.querySelector('span:last-child').textContent = open ? '+' : '—';
    });

    // collapse toggle
    head.addEventListener('click', function () {
      var open = body.style.display !== 'none';
      body.style.display = open ? 'none' : '';
      head.querySelector('span:last-child').textContent = open ? '+' : '—';
    });

    document.body.appendChild(root);
  }

  // ---- wiring --------------------------------------------------------------
  var bound = {};

  function wireLayer(L) {
    if (bound[L.id]) return;
    var m = L.ref();
    if (!m) return;

    var row = document.getElementById('el-row-' + L.id);
    if (!row) return;
    var eye = row.querySelector('span');
    var range = document.getElementById('el-op-' + L.id);
    var sel = document.getElementById('el-blend-' + L.id);
    var colEl = document.getElementById('el-color-' + L.id);

    var apply = { eye: function () {}, opacity: function () {}, blend: function () {} };

    if (L.kind === 'surface') {
      apply.eye = function (on) { m.visible = on; };
      apply.opacity = function (v) {
        m.material.transparent = v < 100;
        m.material.opacity = v / 100;
        m.material.needsUpdate = true;
      };
    } else if (L.kind === 'atmo') {
      apply.eye = function (on) { m.visible = on; };
      apply.opacity = function (v) { if (m.material.uniforms && m.material.uniforms.uOpacity) m.material.uniforms.uOpacity.value = v / 100; };
      apply.blend = function (b) { var c = blendConst(b); if (c != null) m.material.blending = c; m.material.needsUpdate = true; };
      apply.color = function (hex) { if (m.material.uniforms && m.material.uniforms.uColor) m.material.uniforms.uColor.value.set(hex); };
    } else if (L.kind === 'clouds') {
      apply.eye = function (on) { m.visible = on; };
      apply.opacity = function (v) { m.material.opacity = v / 100; };
      apply.blend = function (b) { var c = blendConst(b); if (c != null) m.material.blending = c; m.material.needsUpdate = true; };
    } else if (L.kind === 'night') {
      var nightSaved = null;
      apply.eye = function (on) {
        var u = m.material && m.material.uniforms;
        if (u && u.nightMap) {
          if (nightSaved === null) nightSaved = u.nightMap.value;
          u.nightMap.value = on ? nightSaved : null;
        }
      };
      apply.opacity = function (v) {
        if (m.material && m.material.uniforms && m.material.uniforms.uNightIntensity) m.material.uniforms.uNightIntensity.value = (v / 100) * 10;
      };
    } else if (L.kind === 'grat') {
      apply.eye = function (on) {
        if (m && typeof m === 'object') {
          if ('visible' in m) m.visible = on;
          else if (m.group && 'visible' in m.group) m.group.visible = on;
          else if (m.mesh && 'visible' in m.mesh) m.mesh.visible = on;
        }
      };
    }

    // eye
    eye.addEventListener('click', function () {
      var on = eye.dataset.on !== '1';
      eye.dataset.on = on ? '1' : '0';
      eye.style.color = on ? '#8fd7a0' : '#41566a';
      eye.textContent = on ? '◉' : '○';
      try { apply.eye(on); } catch (e) {}
    });

    // opacity / intensity
    if (range) range.addEventListener('input', function () {
      try { apply.opacity(parseFloat(range.value)); } catch (e) {}
    });

    // blend
    if (sel) sel.addEventListener('change', function () {
      try { apply.blend(sel.value); } catch (e) {}
    });

    // color
    if (colEl) colEl.addEventListener('input', function () {
      try { apply.color(colEl.value); } catch (e) {}
    });

    bound[L.id] = true;
  }

  function wireMaterial() {
    if (bound.mat) return;
    var e = window.__earth;
    if (!e || !e.material || !e.material.uniforms) return;
    var u = e.material.uniforms;
    MATERIAL.forEach(function (M) {
      var range = document.getElementById('el-mat-' + M.id);
      if (!range || !u[M.uni]) return;
      range.addEventListener('input', function () {
        try { u[M.uni].value = parseFloat(range.value) * M.scale; } catch (err) {}
      });
    });
    bound.mat = true;
  }

  function poll() {
    LAYERS.forEach(wireLayer);
    wireMaterial();
  }

  // ---- boot ----------------------------------------------------------------
  function boot() {
    if (document.getElementById('earth-layers')) return;
    build();
    poll();
    setInterval(poll, 1200);   // bind refs as they arrive (async module loads)
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
