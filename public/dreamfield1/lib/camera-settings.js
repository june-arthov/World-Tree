// camera-settings.js — the cog: the visor you can tune.
//
// A small ⚙ in the bottom-right (edit mode) opens the camera settings — LENS (zoom / near / far
// clip / focus), EFFECTS (bloom / exposure / vignette / visor presets), POSITION (the cinematic
// auto-orbit), and MODE (player / cinematic / interior). The doctrine is Metroid Prime's: the
// camera is not something you look through, it is something you inhabit — so every control is a
// way of being in the body, not a slider in a menu.
//
// The LENS settings apply DIRECTLY to the live camera (plain three.js camera props). The post
// pipeline (bloom/DOF/vignette) is the field renderer's lane — this module ships the settings +
// a `postState()` hook the field's EffectComposer consumes.
//
// rnd/CAMERA-SYSTEMS-METROID-PRIME.md is the doctrine.
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // pure — the default parameter surface (node-testable)
  function defaults() {
    return {
      lens: { fov: 75, near: 0.1, far: 11000, focus: 50 },
      effects: { bloom: false, bloomIntensity: 0.6, bloomThreshold: 0.85, exposure: 1.0, vignette: 0.55, visor: 'none' },
      position: { orbitDistance: 1.0, orbitHeight: 30, orbitPitch: 30, orbitSpeed: 0.0, damping: 0.9 },
      mode: 'player'
    };
  }

  // pure — per-mode overrides (player = snappy combat, cinematic = floaty auto-orbit, interior = tight + dark)
  function modeOverrides(mode) {
    switch (mode) {
      case 'cinematic':
        return { lens: { fov: 70 }, effects: { bloom: true, vignette: 0.35 }, position: { orbitSpeed: 0.02, damping: 0.06 } };
      case 'interior':
        return { lens: { fov: 60, near: 0.05, far: 12 }, effects: { bloom: false, vignette: 0.8 }, position: { orbitSpeed: 0 } };
      default: // player
        return { lens: { fov: 75, near: 0.1, far: 11000 }, effects: { bloom: false, vignette: 0.6 }, position: { orbitSpeed: 0, damping: 0.9 } };
    }
  }

  // pure — merge defaults + mode overrides (shallow per section)
  function settingsFor(mode) {
    var d = defaults();
    var o = modeOverrides(mode);
    return {
      lens: Object.assign({}, d.lens, o.lens),
      effects: Object.assign({}, d.effects, o.effects),
      position: Object.assign({}, d.position, o.position),
      mode: mode
    };
  }

  // pure-ish — apply lens to a live three.js camera (returns true if it changed something)
  function applyLens(camera, lens) {
    if (!camera) return false;
    if (lens.fov !== undefined) camera.fov = lens.fov;
    if (lens.near !== undefined) camera.near = lens.near;
    if (lens.far !== undefined) camera.far = lens.far;
    if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
    return true;
  }

  var CSS =
    '.cog{position:fixed;right:16px;bottom:286px;z-index:2147483500;width:40px;height:40px;border-radius:50%;border:1px solid rgba(255,255,255,.14);background:rgba(8,10,16,.82);color:#c8ccd0;font-size:17px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform .3s;}' +
    '.cog.open{transform:rotate(60deg);}' +
    '.cogmenu{position:fixed;right:12px;bottom:330px;z-index:2147483500;width:280px;max-height:56vh;overflow-y:auto;background:rgba(6,8,13,.96);border:1px solid rgba(255,255,255,.1);border-radius:12px;color:#c8ccd0;font-family:ui-monospace,monospace;display:none;}' +
    '.cogmenu.open{display:block;}' +
    '.cogmenu .cm-h{font-size:9px;text-transform:uppercase;letter-spacing:1px;color:#666;padding:10px 12px 4px;border-bottom:1px solid rgba(255,255,255,.05);}' +
    '.cogmenu .cm-b{padding:10px 12px;font-size:11px;}' +
    '.cm-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;}' +
    '.cm-row label{color:#9aa0ab;font-size:10px;white-space:nowrap;}' +
    '.cm-row input[type=range]{flex:1;accent-color:#d4af37;}' +
    '.cm-row input[type=checkbox]{accent-color:#d4af37;}' +
    '.cm-row select{background:#0c0f16;border:1px solid rgba(255,255,255,.1);color:#c8ccd0;border-radius:6px;padding:3px 6px;font-size:10px;font-family:monospace;}' +
    '.cm-row .val{color:#d4af37;font-size:10px;min-width:30px;text-align:right;}' +
    '.cm-sec-h{font-size:10px;color:#d4af37;text-transform:uppercase;letter-spacing:1px;margin:6px 0 4px;}';

  function ensureCss() {
    if (document.getElementById('cog-style')) return;
    var s = document.createElement('style');
    s.id = 'cog-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function mount(opts) {
    opts = opts || {};
    ensureCss();
    if (document.getElementById('cog')) return root.__camSettings;

    var state = settingsFor('player');

    var cog = document.createElement('button');
    cog.className = 'cog';
    cog.id = 'cog';
    cog.textContent = '⚙';
    cog.title = 'camera settings';
    document.body.appendChild(cog);

    var menu = document.createElement('div');
    menu.className = 'cogmenu';
    menu.id = 'cogmenu';
    document.body.appendChild(menu);

    function rangeRow(sec, key, label, min, max, step, fmt) {
      var r = document.createElement('div');
      r.className = 'cm-row';
      var lab = document.createElement('label'); lab.textContent = label;
      var inp = document.createElement('input'); inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step;
      inp.value = state[sec][key];
      var val = document.createElement('span'); val.className = 'val';
      function paint() { val.textContent = fmt ? fmt(parseFloat(inp.value)) : inp.value; }
      inp.addEventListener('input', function () {
        state[sec][key] = parseFloat(inp.value); paint(); applyAll();
      });
      paint();
      r.appendChild(lab); r.appendChild(inp); r.appendChild(val);
      return r;
    }
    function toggleRow(sec, key, label) {
      var r = document.createElement('div');
      r.className = 'cm-row';
      var lab = document.createElement('label'); lab.textContent = label;
      var inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = !!state[sec][key];
      inp.addEventListener('change', function () { state[sec][key] = inp.checked; applyAll(); });
      r.appendChild(lab); r.appendChild(inp);
      return r;
    }
    function selectRow(sec, key, label, options) {
      var r = document.createElement('div');
      r.className = 'cm-row';
      var lab = document.createElement('label'); lab.textContent = label;
      var sel = document.createElement('select');
      options.forEach(function (o) { var op = document.createElement('option'); op.value = o.v; op.textContent = o.l; sel.appendChild(op); });
      sel.value = state[sec][key];
      sel.addEventListener('change', function () { state[sec][key] = sel.value; applyAll(); });
      r.appendChild(lab); r.appendChild(sel);
      return r;
    }

    function applyAll() {
      var cam = root.__dfCam || root.camera;
      if (cam) applyLens(cam, state.lens);
      if (root.__headRig && root.__headRig.setMode) { try { root.__headRig.setMode(state.mode); } catch (e) {} }
      // the visor lens — apply the effect layer + vignette (live CSS, no renderer)
      if (root.__visorOverlay && root.__visorOverlay.setVisor) root.__visorOverlay.setVisor(state.effects.visor, state.effects.vignette);
      // mode-adjacent: interior opens the core, others close it (mirror three-cameras)
      if (state.mode === 'interior' && root.__sovereignCore) root.__sovereignCore.open(root.__me || null);
      else if (root.__sovereignCore && root.__sovereignCore.isOpen && root.__sovereignCore.isOpen()) root.__sovereignCore.close();
    }

    function render() {
      menu.innerHTML = '';
      var h = document.createElement('div'); h.className = 'cm-h'; h.textContent = 'camera · the visor'; menu.appendChild(h);
      var b = document.createElement('div'); b.className = 'cm-b';

      var mh = document.createElement('div'); mh.className = 'cm-sec-h'; mh.textContent = 'mode'; b.appendChild(mh);
      b.appendChild(modeRow());

      var lh = document.createElement('div'); lh.className = 'cm-sec-h'; lh.textContent = 'lens'; b.appendChild(lh);
      b.appendChild(rangeRow('lens', 'fov', 'fov', 35, 110, 1, function (v) { return v + '°'; }));
      b.appendChild(rangeRow('lens', 'near', 'near clip', 0.01, 5, 0.01, function (v) { return v.toFixed(2); }));
      b.appendChild(rangeRow('lens', 'far', 'far clip', 10, 11000, 10, function (v) { return v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v; }));
      b.appendChild(rangeRow('lens', 'focus', 'focus', 1, 500, 1));

      var eh = document.createElement('div'); eh.className = 'cm-sec-h'; eh.textContent = 'effects'; b.appendChild(eh);
      b.appendChild(toggleRow('effects', 'bloom', 'bloom'));
      b.appendChild(rangeRow('effects', 'bloomIntensity', 'bloom', 0, 2, 0.05, function (v) { return v.toFixed(2); }));
      b.appendChild(rangeRow('effects', 'bloomThreshold', 'threshold', 0, 1, 0.05, function (v) { return v.toFixed(2); }));
      b.appendChild(rangeRow('effects', 'exposure', 'exposure', 0.2, 3, 0.05, function (v) { return v.toFixed(2); }));
      b.appendChild(rangeRow('effects', 'vignette', 'vignette', 0, 1, 0.05, function (v) { return v.toFixed(2); }));
      b.appendChild(selectRow('effects', 'visor', 'visor', [
        { v: 'none', l: 'clear' }, { v: 'scan', l: '🔎 scan' }, { v: 'thermal', l: '🔥 thermal' }, { v: 'xray', l: '☠ x-ray' }
      ]));

      var ph = document.createElement('div'); ph.className = 'cm-sec-h'; ph.textContent = 'position · cinematic'; b.appendChild(ph);
      b.appendChild(rangeRow('position', 'orbitDistance', 'distance ×', 0.5, 4, 0.1, function (v) { return v.toFixed(1); }));
      b.appendChild(rangeRow('position', 'orbitHeight', 'height', 5, 90, 1, function (v) { return v + '°'; }));
      b.appendChild(rangeRow('position', 'orbitPitch', 'pitch', 5, 90, 1, function (v) { return v + '°'; }));
      b.appendChild(rangeRow('position', 'orbitSpeed', 'auto-orbit', 0, 0.1, 0.005, function (v) { return v.toFixed(3); }));
      b.appendChild(rangeRow('position', 'damping', 'damping', 0.02, 1, 0.02, function (v) { return v.toFixed(2); }));

      menu.appendChild(b);
    }

    function modeRow() {
      var r = document.createElement('div'); r.className = 'cm-row';
      var lab = document.createElement('label'); lab.textContent = 'way of being';
      var sel = document.createElement('select');
      [{ v: 'player', l: '👁 player' }, { v: 'cinematic', l: '🛰 cinematic' }, { v: 'interior', l: '🧠 interior' }].forEach(function (o) {
        var op = document.createElement('option'); op.value = o.v; op.textContent = o.l; sel.appendChild(op);
      });
      sel.value = state.mode;
      sel.addEventListener('change', function () { setMode(sel.value); });
      r.appendChild(lab); r.appendChild(sel);
      return r;
    }

    function setMode(mode) {
      var d = defaults();
      var o = modeOverrides(mode);
      state.mode = mode;
      state.lens = Object.assign({}, d.lens, o.lens);
      state.effects = Object.assign({}, d.effects, o.effects);
      state.position = Object.assign({}, d.position, o.position);
      applyAll();
      render();
    }

    render();
    cog.addEventListener('click', function () {
      var open = menu.classList.toggle('open');
      cog.classList.toggle('open', open);
    });

    root.__camSettings = { state: state, defaults: defaults, settingsFor: settingsFor, applyLens: applyLens, postState: function () { return state.effects; }, open: function () { menu.classList.add('open'); }, close: function () { menu.classList.remove('open'); } };
    return root.__camSettings;
  }

  root.CameraSettings = { mount: mount, defaults: defaults, settingsFor: settingsFor, applyLens: applyLens };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount, defaults: defaults, settingsFor: settingsFor, applyLens: applyLens };

  // self-boot (the field loads the head-rig late)
  var _tries = 0;
  (function boot() {
    if (root.__headRig || root.__dfCam) {
      if (!root.__camSettings) mount({});
    } else if (++_tries < 300) setTimeout(boot, 500);
  })();

  // node self-test (pure parts)
  if (typeof require !== 'undefined' && require.main === module) {
    var p = settingsFor('player');
    var c = settingsFor('cinematic');
    var i = settingsFor('interior');
    var ok =
      p.lens.fov === 75 && p.lens.near === 0.1 && p.lens.far === 11000 &&
      c.effects.bloom === true && c.position.damping === 0.06 && c.position.orbitSpeed === 0.02 &&
      i.lens.near === 0.05 && i.lens.far === 12 && i.effects.bloom === false;
    console.log(ok ? '🟢 camera-settings PASS — player fov ' + p.lens.fov + ' / cinematic bloom ' + c.effects.bloom + ' / interior near ' + i.lens.near : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
