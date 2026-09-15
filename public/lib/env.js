/* env.js v2 — the HDRI environment / sky + the Environment UI (RT1.5 of the Round Table, plan 24).
 * Gives a scene an image-based sky + soft IBL, AND a control surface for it (a panel you open from
 * flatscreen or VR via dom-overlay). Two sky sources:
 *   1. an .hdr (RGBELoader) or equirect image (.jpg/.png/.webp via TextureLoader) — uploaded or by URL.
 *   2. a zero-asset procedural equirect GRADIENT (field/dusk/void) — the default, never-CORS fallback.
 * The visible sky is a ROTATABLE skydome (r128 has no native scene.background rotation), and the same
 * texture is PMREM'd into scene.environment for lighting. Controls: rotation, exposure/emission,
 * IBL strength, background on/off, presets, upload. Reusable across every scape (like lens.js).
 *
 *   var env = Env.mount(THREE, { renderer, scene, theme, hdrUrl?, toast });
 *   env.mountUI({ toast });   // builds the 🌐 Environment panel; returns { el, open, close, toggle }
 *   env.setTheme / loadURL / loadFile / setRotation(deg) / setExposure(v) / setEnvIntensity(v) /
 *   env.setBackgroundVisible(b) / env.openUI() / env.dispose()
 *
 * Pure helpers skyStops(name) + clamp(v,lo,hi) are node-testable: `node env.js`.
 */
(function (root) {
  'use strict';

  var THEMES = {
    field: { top: '#2a6cd0', horizon: '#bfe3ff', bottom: '#3f6b3a' },   // blue sky over a green field
    dusk:  { top: '#241046', horizon: '#ff8f6a', bottom: '#1a0e22' },   // violet dusk, amber horizon
    void:  { top: '#05060e', horizon: '#1b2740', bottom: '#05060e' }    // deep space, faint band
  };
  function skyStops(name){ return THEMES[name] || THEMES.field; }
  function clamp(v, lo, hi){ v = +v; if (v !== v) return lo; return v < lo ? lo : (v > hi ? hi : v); }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var renderer = opts.renderer, scene = opts.scene;
    var toast = opts.toast || function(m){ try { console.log('[env]', m); } catch(e){} };
    var uploadFn = opts.upload || null;    // (file)->Promise<url> : upload the sky so peers can load it
    var onSave = opts.onSave || null;      // (state)->void      : broadcast/persist the env for everyone
    var lastHdriUrl = opts.hdrUrl || null; // the last real (non-blob) sky URL — what we share
    if (typeof document === 'undefined' || !THREE || !renderer || !scene) return null;

    var pmrem = null, sky = null, curTex = null, curEnv = null;
    var state = { theme: opts.theme || 'field', rotation: 0, exposure: renderer.toneMappingExposure || 1, intensity: 1, bgVisible: true, emission: 1 };

    function getPmrem(){ if (!pmrem){ pmrem = new THREE.PMREMGenerator(renderer); pmrem.compileEquirectangularShader(); } return pmrem; }

    // the rotatable skydome (created once)
    function ensureSky(){
      if (sky) return sky;
      sky = new THREE.Mesh(
        new THREE.SphereGeometry(400, 48, 32),
        new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false }));
      sky.material.fog = false; sky.name = 'env-skydome';
      scene.add(sky);
      try { scene.background = null; } catch(e){}   // skydome replaces the flat background
      return sky;
    }

    function gradientTexture(name){
      var s = skyStops(name);
      var c = document.createElement('canvas'); c.width = 1024; c.height = 512;
      var g = c.getContext('2d');
      var grd = g.createLinearGradient(0, 0, 0, 512);
      grd.addColorStop(0.0, s.top); grd.addColorStop(0.5, s.horizon); grd.addColorStop(0.52, s.horizon); grd.addColorStop(1.0, s.bottom);
      g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
      var sun = g.createRadialGradient(512, 250, 4, 512, 250, 150);
      sun.addColorStop(0, 'rgba(255,250,235,0.9)'); sun.addColorStop(1, 'rgba(255,250,235,0)');
      g.fillStyle = sun; g.fillRect(362, 110, 300, 280);
      var t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; return t;
    }

    // apply an equirect texture as both the visible skydome map and the PMREM environment
    function apply(tex){
      try {
        ensureSky();
        sky.material.map = tex; sky.material.needsUpdate = true;
        var env = getPmrem().fromEquirectangular(tex).texture;
        scene.environment = env;
        if (curTex && curTex !== tex && curTex.dispose) curTex.dispose();
        if (curEnv && curEnv !== env && curEnv.dispose) curEnv.dispose();
        curTex = tex; curEnv = env;
        applyIntensity();
      } catch (e){
        try { ensureSky(); sky.material.map = tex; sky.material.needsUpdate = true; } catch(_){}
        toast('sky IBL unavailable — flat sky only');
      }
    }

    function applyIntensity(){
      scene.traverse(function(o){ var m = o && o.material; if (!m) return;
        var arr = Array.isArray(m) ? m : [m];
        for (var i=0;i<arr.length;i++){ if (arr[i] && 'envMapIntensity' in arr[i]){ arr[i].envMapIntensity = state.intensity; arr[i].needsUpdate = true; } }
      });
    }

    function setTheme(name){ state.theme = name; apply(gradientTexture(name)); }
    function setRotation(deg){ state.rotation = clamp(deg, -360, 360); ensureSky(); sky.rotation.y = state.rotation * Math.PI / 180; }
    function setExposure(v){ state.exposure = clamp(v, 0.2, 3); renderer.toneMappingExposure = state.exposure; }
    function setEnvIntensity(v){ state.intensity = clamp(v, 0, 3); applyIntensity(); }
    // VR-safe "post-FX": boost emissive materials so they read as glow WITHOUT an EffectComposer
    // (which WebXR can't run). The cheap emission-layers win of plan 50 V4; true VR bloom is R&D.
    function setEmission(v){ state.emission = clamp(v, 0, 4);
      scene.traverse(function(o){ var m = o && o.material; if (!m) return; var arr = Array.isArray(m) ? m : [m];
        for (var i=0;i<arr.length;i++){ var mat = arr[i]; if (!mat || !mat.emissive) continue;
          if (mat._baseEmis == null) mat._baseEmis = ('emissiveIntensity' in mat) ? mat.emissiveIntensity : 1;
          mat.emissiveIntensity = mat._baseEmis * state.emission; mat.needsUpdate = true;
        } });
    }
    function setBackgroundVisible(b){ state.bgVisible = !!b; ensureSky(); sky.visible = state.bgVisible; }

    function done(url){ if (url && url.indexOf('blob:') === 0){ try { URL.revokeObjectURL(url); } catch(e){} } }
    function loadURL(url, ext){
      if (url && url.indexOf('blob:') !== 0) lastHdriUrl = url;   // remember shareable URLs (not local blobs)
      ext = (ext || (url.split('?')[0].split('.').pop() || '')).toLowerCase();
      if (ext === 'hdr'){
        if (!THREE.RGBELoader){ toast('RGBELoader missing — using gradient'); return setTheme(state.theme); }
        var rl = new THREE.RGBELoader();
        if (rl.setDataType) rl.setDataType(THREE.HalfFloatType);   // correct HDR IBL (matches legacy path)
        rl.load(url, function(t){ t.mapping = THREE.EquirectangularReflectionMapping; apply(t); done(url); toast('🌐 HDRI sky loaded'); },
          undefined, function(){ done(url); toast('HDR load failed'); });
      } else if (ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp'){
        new THREE.TextureLoader().load(url, function(t){ t.mapping = THREE.EquirectangularReflectionMapping; apply(t); done(url); toast('🌐 sky image loaded'); },
          undefined, function(){ done(url); toast('image load failed'); });
      } else if (ext === 'exr'){
        // EXR used to be refused here ("EXR needs EXRLoader"). The loader exists on this box — an
        // ES-module EXRLoader shimmed against the page's r128 globals, already proven in
        // public/dreamfield/field-hdri.js and in /aepinoia/. rnd/ENVIRONMENT-SYSTEM-X10.md counts this
        // file as one of ~8 divergent copies of the same chain, and refusing a format the repo can
        // already read is exactly the divergence it names. Same shape as the branches above:
        // load -> mapping -> apply -> done -> toast, with a real failure path.
        // The import is dynamic and awaited, so if the module cannot be fetched the ORIGINAL message
        // is shown rather than the sky silently staying unchanged.
        import('/dreamfield/vendor/EXRLoader.module.js?v=1').then(function (m) {
          var L = m && m.EXRLoader;
          if (!L) { done(url); toast('EXR loader unavailable — use .hdr or an equirect .jpg/.png'); return; }
          var el = new L();
          if (el.setDataType) el.setDataType(THREE.HalfFloatType);   // match the HDR path's IBL handling
          el.load(url, function (t) {
            t.mapping = THREE.EquirectangularReflectionMapping; apply(t); done(url); toast('🌐 EXR sky loaded');
          }, undefined, function () { done(url); toast('EXR load failed'); });
        }).catch(function () {
          done(url); toast('EXR loader unavailable — use .hdr or an equirect .jpg/.png');
        });
      } else { done(url); toast('unsupported sky format: .' + ext); }
    }
    function loadFile(file){
      if (!file) return;
      var ext = (file.name.split('.').pop() || '').toLowerCase();
      var u = URL.createObjectURL(file);
      loadURL(u, ext);   // note: object-URL is local to this client (not shared with peers)
    }

    // initial sky
    if (opts.hdrUrl){ loadURL(opts.hdrUrl); } else { setTheme(state.theme); }
    setExposure(state.exposure);

    // ── the Environment UI panel (flatscreen + VR via dom-overlay) ──
    var ui = null;
    function mountUI(uo){
      uo = uo || {};
      if (ui) return ui;
      var css = document.createElement('style');
      css.textContent = [
        '#wt-env-p{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:47;display:none;width:min(90vw,320px);',
          'background:rgba(10,18,26,.97);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(111,216,255,.45);',
          'border-radius:14px;padding:14px;font-family:system-ui,sans-serif;color:#eaf3ff;box-shadow:0 18px 50px rgba(0,0,0,.65);}',
        '#wt-env-p.show{display:block;}',
        '#wt-env-p h4{margin:0 0 10px;font-size:13px;color:#9fe6ff;letter-spacing:1px;display:flex;justify-content:space-between;align-items:center;}',
        '#wt-env-p .row{margin:9px 0;font-size:12px;color:#bcd6ee;}',
        '#wt-env-p .presets{display:flex;gap:6px;}',
        '#wt-env-p .presets button,#wt-env-p .up{flex:1;cursor:pointer;border:1px solid #2f3a4a;border-radius:9px;padding:9px 6px;font-weight:700;background:#16202c;color:#cfe9ff;font-size:12px;}',
        '#wt-env-p .presets button.on{background:linear-gradient(#6fd8ff,#2b9fd0);color:#042634;border-color:#bfefff;}',
        '#wt-env-p .up{width:100%;margin-top:4px;background:#10202c;color:#9effa0;}',
        '#wt-env-p input[type=range]{width:100%;}',
        '#wt-env-p .val{float:right;color:#9fe6ff;}',
        '#wt-env-p .x{cursor:pointer;border:1px solid #2f3a4a;border-radius:8px;background:#16202c;color:#9fb0c8;padding:3px 9px;font-size:12px;}'
      ].join('');
      document.head.appendChild(css);
      var p = document.createElement('div'); p.id = 'wt-env-p';
      p.innerHTML =
        '<h4>🌐 ENVIRONMENT <span class="x" id="wt-env-x">✕</span></h4>' +
        '<div class="row presets">' +
          '<button data-th="field">🌅 Field</button><button data-th="dusk">🌆 Dusk</button><button data-th="void">🌌 Void</button>' +
        '</div>' +
        '<div class="row"><button class="up" id="wt-env-up">⬆ Upload HDRI / image (.hdr .jpg .png)</button></div>' +
        (onSave ? '<div class="row"><button class="up" id="wt-env-save" style="background:#10240f;color:#ffe14d;border-color:#4a6a2c">💾 Save sky for everyone (now + future)</button></div>' : '') +
        '<div class="row">Rotation <span class="val" id="wt-env-rv">0°</span><input type="range" id="wt-env-rot" min="0" max="360" value="0"></div>' +
        '<div class="row">Exposure / emission <span class="val" id="wt-env-ev">1.0</span><input type="range" id="wt-env-exp" min="0.2" max="3" step="0.05" value="1"></div>' +
        '<div class="row">IBL strength <span class="val" id="wt-env-iv">1.0</span><input type="range" id="wt-env-int" min="0" max="3" step="0.05" value="1"></div>' +
        '<div class="row">✨ Emission glow (VR post-FX) <span class="val" id="wt-env-emv">1.0</span><input type="range" id="wt-env-em" min="0" max="4" step="0.1" value="1"></div>' +
        '<div class="row"><label style="cursor:pointer"><input type="checkbox" id="wt-env-bg" checked> show sky background</label></div>' +
        '<div class="row" style="font-size:10px;color:#6a8299">post-FX (bloom/fisheye/chroma) live in the 👁 View panel · IBL rotation is fixed to the dome</div>';
      document.body.appendChild(p);
      function syncPresets(){ Array.prototype.forEach.call(p.querySelectorAll('.presets button'), function(b){ b.classList.toggle('on', b.dataset.th === state.theme); }); }
      syncPresets();
      p.querySelector('#wt-env-x').addEventListener('click', function(){ p.classList.remove('show'); });
      Array.prototype.forEach.call(p.querySelectorAll('.presets button'), function(b){ b.addEventListener('click', function(){ setTheme(b.dataset.th); syncPresets(); }); });
      p.querySelector('#wt-env-up').addEventListener('click', function(){
        var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.hdr,.jpg,.jpeg,.png,.webp';
        inp.onchange = function(e){ var f = e.target.files && e.target.files[0]; if (!f) return;
          if (uploadFn){ toast('⬆ uploading sky…'); Promise.resolve(uploadFn(f)).then(function(url){ if (url){ loadURL(url); if (onSave) onSave(serialize()); } else { toast('upload failed — showing locally'); loadFile(f); } }).catch(function(){ toast('upload failed — showing locally'); loadFile(f); }); }
          else { loadFile(f); }
        }; inp.click();
      });
      var sv = p.querySelector('#wt-env-save'); if (sv && onSave) sv.addEventListener('click', function(){ onSave(serialize()); toast('💾 sky saved for the room'); });
      var rot = p.querySelector('#wt-env-rot'); rot.addEventListener('input', function(){ setRotation(+rot.value); p.querySelector('#wt-env-rv').textContent = rot.value + '°'; });
      var exp = p.querySelector('#wt-env-exp'); exp.addEventListener('input', function(){ setExposure(+exp.value); p.querySelector('#wt-env-ev').textContent = (+exp.value).toFixed(2); });
      var inten = p.querySelector('#wt-env-int'); inten.addEventListener('input', function(){ setEnvIntensity(+inten.value); p.querySelector('#wt-env-iv').textContent = (+inten.value).toFixed(2); });
      var emi = p.querySelector('#wt-env-em'); if (emi) emi.addEventListener('input', function(){ setEmission(+emi.value); p.querySelector('#wt-env-emv').textContent = (+emi.value).toFixed(1); });
      var bg = p.querySelector('#wt-env-bg'); bg.addEventListener('change', function(){ setBackgroundVisible(bg.checked); });
      ui = { el: p, open: function(){ p.classList.add('show'); }, close: function(){ p.classList.remove('show'); }, toggle: function(){ p.classList.toggle('show'); } };
      return ui;
    }
    function openUI(){ (ui || mountUI({})).open(); }

    // serialize the shareable env state; apply a peer's state (no re-broadcast); sync the panel sliders
    function serialize(){ return { theme: state.theme, hdri: lastHdriUrl, rotation: state.rotation, exposure: state.exposure, intensity: state.intensity, bg: state.bgVisible, emission: state.emission }; }
    function refreshUI(){ if (!ui || !ui.el) return; var q = function(s){ return ui.el.querySelector(s); }; try {
      var r = q('#wt-env-rot'); if (r){ r.value = state.rotation; q('#wt-env-rv').textContent = Math.round(state.rotation) + '°'; }
      var e = q('#wt-env-exp'); if (e){ e.value = state.exposure; q('#wt-env-ev').textContent = state.exposure.toFixed(2); }
      var it = q('#wt-env-int'); if (it){ it.value = state.intensity; q('#wt-env-iv').textContent = state.intensity.toFixed(2); }
      var bg = q('#wt-env-bg'); if (bg) bg.checked = state.bgVisible;
      var em = q('#wt-env-em'); if (em){ em.value = state.emission; q('#wt-env-emv').textContent = state.emission.toFixed(1); }
      Array.prototype.forEach.call(ui.el.querySelectorAll('.presets button'), function(b){ b.classList.toggle('on', b.dataset.th === state.theme); });
    } catch(_){} }
    function applyRemote(s){ if (!s) return;
      if (s.hdri){ lastHdriUrl = s.hdri; loadURL(s.hdri); } else if (s.theme){ setTheme(s.theme); }
      if (s.rotation != null) setRotation(+s.rotation);
      if (s.exposure != null) setExposure(+s.exposure);
      if (s.intensity != null) setEnvIntensity(+s.intensity);
      if (s.bg != null) setBackgroundVisible(!!s.bg);
      if (s.emission != null) setEmission(+s.emission);
      refreshUI();
    }

    return {
      setTheme: setTheme, loadURL: loadURL, loadFile: loadFile, serialize: serialize, applyRemote: applyRemote,
      setRotation: setRotation, setExposure: setExposure, setEnvIntensity: setEnvIntensity, setBackgroundVisible: setBackgroundVisible, setEmission: setEmission,
      mountUI: mountUI, openUI: openUI, state: state,
      get texture(){ return curTex; }, get sky(){ return sky; },
      dispose: function(){ try { if (pmrem) pmrem.dispose(); if (curTex&&curTex.dispose) curTex.dispose(); if (curEnv&&curEnv.dispose) curEnv.dispose(); if (sky){ scene.remove(sky); } } catch(e){} }
    };
  }

  var API = { mount: mount, skyStops: skyStops, clamp: clamp, THEMES: THEMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Env = API;

  // ── self-test (node): `node env.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var f = skyStops('field'); assert.ok(f.top && f.horizon && f.bottom);
    assert.match(f.top, /^#[0-9a-f]{6}$/i); assert.match(f.bottom, /^#[0-9a-f]{6}$/i);
    assert.strictEqual(skyStops('dusk').horizon, '#ff8f6a');
    assert.strictEqual(skyStops('nope'), skyStops('field'));
    assert.ok(Object.keys(THEMES).length >= 3);
    assert.strictEqual(clamp(5, 0, 3), 3);          // above -> hi
    assert.strictEqual(clamp(-1, 0, 3), 0);         // below -> lo
    assert.strictEqual(clamp(1.5, 0, 3), 1.5);      // inside -> self
    assert.strictEqual(clamp('x', 0.2, 3), 0.2);    // NaN -> lo
    assert.strictEqual(clamp(370, -360, 360), 360); // rotation clamp
    console.log('env self-test: 10/10 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
