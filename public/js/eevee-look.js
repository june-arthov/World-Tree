/* eevee-look.js — POEM render STEP 3: "Eevee look"
 * EffectComposer bloom + ACES filmic tone mapping over the live builder renderer.
 * Roadmap: rendering-upgrade-roadmap.md step 3 (biggest visual jump, least code).
 *
 * SAFETY (this is production, Three r128):
 *  - TDZ-safe: builderScene/Camera/Renderer are top-level `let`s in app.js, shared
 *    across classic scripts by bare name. We only touch them inside intervals/handlers
 *    (after app.js has initialized) and wrap every access in try/catch.
 *  - Per-INSTANCE render override: we wrap builderRenderer.render so the existing
 *    animateBuilder loop (and every other .render callsite) routes through the composer
 *    ONLY when rendering the exact scene+camera the composer was built for. Any other
 *    scene/cam (overlays, other renderers) hits the original render untouched.
 *  - WebXR bypass: composer.render() can't drive the XR framebuffer, so we fall back to
 *    raw render whenever renderer.xr.isPresenting.
 *  - Auto-fallback: any error in composer.render() disables bloom and reverts to raw.
 *  - Fully reversible: window._eevee.off() restores toneMapping/encoding and raw render.
 *  - Default ON, persisted in localStorage('eevee-look') — toggle via the dock TOOLS rail.
 */
(function () {
  'use strict';
  if (window._eevee) return; // idempotent

  var LS_KEY = 'eevee-look';
  var EEVEE = {
    on: localStorage.getItem(LS_KEY) !== '0', // default on
    ao: localStorage.getItem('eevee-ao') === '1', // SSAO opt-in, default off
    composer: null, bloom: null, fxaa: null, ssao: null,
    renderer: null, scene: null, camera: null,
    prevTone: null, prevExposure: null, prevEncoding: null
  };

  // ---- TDZ-safe global accessors (typeof on an uninitialized let throws → catch) ----
  function gR() { try { return (typeof builderRenderer !== 'undefined' && builderRenderer) || null; } catch (e) { return null; } }
  function gS() { try { return (typeof builderScene !== 'undefined' && builderScene) || null; } catch (e) { return null; } }
  function gC() { try { return (typeof builderCamera !== 'undefined' && builderCamera) || null; } catch (e) { return null; } }

  function postOK() {
    return typeof THREE !== 'undefined' &&
      THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass;
  }

  function applyFilmic(R) {
    if (R._eeveeFilmic) return;
    EEVEE.prevTone = R.toneMapping;
    EEVEE.prevExposure = R.toneMappingExposure;
    EEVEE.prevEncoding = R.outputEncoding;
    R.toneMapping = THREE.ACESFilmicToneMapping;
    R.toneMappingExposure = 1.0;
    if (THREE.sRGBEncoding) R.outputEncoding = THREE.sRGBEncoding;
    R._eeveeFilmic = true;
  }
  function restoreFilmic(R) {
    if (!R || !R._eeveeFilmic) return;
    R.toneMapping = EEVEE.prevTone;
    R.toneMappingExposure = EEVEE.prevExposure != null ? EEVEE.prevExposure : 1.0;
    if (EEVEE.prevEncoding != null) R.outputEncoding = EEVEE.prevEncoding;
    R._eeveeFilmic = false;
  }

  // ---- XR carry: keep the camera "look" alive in VR ----------------------------
  // The composer post-pass (bloom/FXAA/gamma) CANNOT drive the WebXR framebuffer in
  // r128, so installOverride() bypasses it while presenting. But the FILMIC tone map +
  // sRGB live on the renderer and DO apply in the XR render path, so on session start we
  // re-assert them (belt-and-suspenders) — the VR image then matches the flat-screen
  // colour/contrast. For the bloom we can't run in XR we add an HONEST approximation:
  // temporarily raise emissiveIntensity on already-emissive materials so glowing things
  // read as glowing in the headset. Everything is stashed and restored exactly on exit.
  var XR_BLOOM_MULT = 1.8;   // fallback emissive-glow multiplier while presenting
  var xrTouched = [];        // [{m, prev}] materials boosted this session, to restore on end

  function applyXRLook() {
    var R = EEVEE.renderer || gR(); if (!R) return;
    applyFilmic(R);                              // re-assert ACES + exposure + sRGB (XR-safe)
    restoreXRLook();                             // clear any stale boost first (idempotent)
    if (!EEVEE.on) return;
    var S = EEVEE.scene || gS(); if (!S || !S.traverse) return;
    var mult = EEVEE.bloom ? Math.max(1.2, 1 + EEVEE.bloom.strength) : XR_BLOOM_MULT;
    try {
      S.traverse(function (o) {
        if (!o.material) return;
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) {
          if (!m || m._eeveeXr) return;          // dedupe shared materials
          var e = m.emissive;
          var glowy = (e && (e.r || e.g || e.b)) || m.emissiveMap; // only already-emissive
          if (!glowy) return;
          var prev = (m.emissiveIntensity == null ? 1 : m.emissiveIntensity);
          m._eeveeXr = true;
          xrTouched.push({ m: m, prev: prev });
          m.emissiveIntensity = prev * mult;
        });
      });
    } catch (e) { console.warn('[eevee] XR bloom-approx failed:', e); }
  }
  function restoreXRLook() {
    try { xrTouched.forEach(function (t) { t.m.emissiveIntensity = t.prev; t.m._eeveeXr = false; }); }
    catch (e) {}
    xrTouched = [];
  }
  // wire the session hooks once per renderer (renderer.xr is stable for the room's life)
  function hookXR(R) {
    if (!R || !R.xr || R._eeveeXrHooked) return;
    try {
      R.xr.addEventListener('sessionstart', applyXRLook);
      R.xr.addEventListener('sessionend', restoreXRLook);
      R._eeveeXrHooked = true;
    } catch (e) {}
  }

  function sizeOf(R) {
    var v = new THREE.Vector2();
    try { R.getSize(v); } catch (e) { v.set(window.innerWidth, window.innerHeight); }
    if (!v.x || !v.y) v.set(window.innerWidth, window.innerHeight);
    return v;
  }

  // Free the previous composer's GPU resources before building a new one
  // (room changes / AO toggles rebuild repeatedly → would otherwise leak render targets).
  function disposeComposer() {
    try {
      if (EEVEE.bloom && EEVEE.bloom.dispose) EEVEE.bloom.dispose();
      if (EEVEE.ssao && EEVEE.ssao.dispose) EEVEE.ssao.dispose();
      if (EEVEE.composer && EEVEE.composer.dispose) EEVEE.composer.dispose();
    } catch (e) {}
    EEVEE.composer = EEVEE.bloom = EEVEE.ssao = EEVEE.fxaa = null;
  }

  function buildComposer(R, S, C) {
    disposeComposer();
    var size = sizeOf(R);
    var pr = R.getPixelRatio ? R.getPixelRatio() : 1;
    var composer = new THREE.EffectComposer(R);
    EEVEE.ssao = null;

    // Beauty pass: SSAOPass (opt-in) renders the scene WITH ambient occlusion and
    // replaces RenderPass. Isolated in its own try/catch so an AO failure degrades
    // to a plain RenderPass instead of killing the whole composer.
    var beautyAdded = false;
    if (EEVEE.ao && THREE.SSAOPass) {
      try {
        var ssao = new THREE.SSAOPass(S, C, size.x, size.y);
        ssao.kernelRadius = 8;
        ssao.minDistance = 0.005;
        ssao.maxDistance = 0.10;
        if (THREE.SSAOPass.OUTPUT) ssao.output = THREE.SSAOPass.OUTPUT.Default; // beauty * AO
        composer.addPass(ssao);
        EEVEE.ssao = ssao;
        beautyAdded = true;
      } catch (e) { console.warn('[eevee] SSAO build failed, falling back to plain render:', e); }
    }
    if (!beautyAdded) composer.addPass(new THREE.RenderPass(S, C));

    // Conservative, tasteful bloom: only bright/emissive pixels bloom (threshold 0.85),
    // so normal-lit scenes are NOT washed out.
    var bloom = new THREE.UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.6, 0.4, 0.85);
    composer.addPass(bloom);
    // r128 EffectComposer renders linear and the copy-to-screen does NOT apply
    // renderer.outputEncoding — so add a final gamma (sRGB) pass, else scene is too dark.
    if (R.outputEncoding === THREE.sRGBEncoding && THREE.ShaderPass && THREE.GammaCorrectionShader) {
      composer.addPass(new THREE.ShaderPass(THREE.GammaCorrectionShader));
    }
    // FXAA last: EffectComposer's render targets have NO MSAA, so compositing drops the
    // renderer's built-in antialiasing → edges get jaggy. FXAA restores smooth edges.
    // resolution is in DEVICE pixels (CSS size × pixelRatio).
    if (THREE.ShaderPass && THREE.FXAAShader) {
      var fxaa = new THREE.ShaderPass(THREE.FXAAShader);
      var rU = fxaa.material && fxaa.material.uniforms && fxaa.material.uniforms['resolution'];
      if (rU && rU.value) rU.value.set(1 / (size.x * pr), 1 / (size.y * pr));
      composer.addPass(fxaa);
      EEVEE.fxaa = fxaa;
    }
    composer.setSize(size.x, size.y);
    if (R.getPixelRatio) composer.setPixelRatio(R.getPixelRatio());
    EEVEE.composer = composer;
    EEVEE.bloom = bloom;
    EEVEE.scene = S;
    EEVEE.camera = C;
  }

  function installOverride(R) {
    if (R._eeveeWrapped) return;
    var orig = R.render.bind(R);
    R._eeveeOrigRender = orig;
    R.render = function (scene, cam) {
      // bypass for: disabled, XR, or any scene/cam that isn't the one we composed
      if (EEVEE.on && EEVEE.composer &&
          scene === EEVEE.scene && cam === EEVEE.camera &&
          !(R.xr && R.xr.isPresenting)) {
        try { EEVEE.composer.render(); return; }
        catch (e) { console.warn('[eevee] composer.render failed, reverting:', e); EEVEE.on = false; }
      }
      return orig(scene, cam);
    };
    R._eeveeWrapped = true;
  }

  // Detect renderer/scene/camera; (re)build composer when any of them changes (new room).
  function sync() {
    if (!document.body.classList.contains('room-open')) return;
    if (!postOK()) return;
    var R = gR(), S = gS(), C = gC();
    if (!R || !S || !C) return;

    installOverride(R);
    hookXR(R);   // carry the look into VR (sessionstart/end)

    if (EEVEE.renderer !== R || EEVEE.scene !== S || EEVEE.camera !== C || !EEVEE.composer) {
      try {
        // moving renderer? restore filmic on the old one
        if (EEVEE.renderer && EEVEE.renderer !== R) restoreFilmic(EEVEE.renderer);
        EEVEE.renderer = R;
        applyFilmic(R);
        buildComposer(R, S, C);
        updateBtn();
      } catch (e) {
        console.warn('[eevee] build failed:', e);
        EEVEE.composer = null;
      }
    }
  }

  function onResize() {
    if (!EEVEE.composer || !EEVEE.renderer) return;
    var R = EEVEE.renderer;
    var size = sizeOf(R);
    var pr = R.getPixelRatio ? R.getPixelRatio() : 1;
    try {
      EEVEE.composer.setSize(size.x, size.y);
      if (EEVEE.ssao && EEVEE.ssao.setSize) EEVEE.ssao.setSize(size.x, size.y);
      if (EEVEE.fxaa) EEVEE.fxaa.material.uniforms['resolution'].value.set(1 / (size.x * pr), 1 / (size.y * pr));
    } catch (e) {}
  }

  // ---- toggle UI (adopted into room-dock SCENE group by id 'eevee-btn') ----
  function updateBtn() {
    var b = document.getElementById('eevee-btn');
    if (b) b.style.opacity = EEVEE.on ? '1' : '0.45';
  }
  function toggle() {
    EEVEE.on = !EEVEE.on;
    localStorage.setItem(LS_KEY, EEVEE.on ? '1' : '0');
    updateBtn();
  }
  function mountBtn() {
    if (document.getElementById('eevee-btn')) return;
    var b = document.createElement('button');
    b.id = 'eevee-btn';
    b.title = 'Cinematic look (bloom + filmic tone) — toggle';
    b.textContent = '✨ Bloom';
    b.style.cssText = 'padding:6px 10px;font-size:12px;cursor:pointer;';
    b.onclick = toggle;
    document.body.appendChild(b); // room-dock adopts it; gated in index.html until then
    updateBtn();
  }

  window._eevee = {
    on: function () { EEVEE.on = true; localStorage.setItem(LS_KEY, '1'); updateBtn(); },
    off: function () {
      EEVEE.on = false; localStorage.setItem(LS_KEY, '0');
      restoreXRLook(); restoreFilmic(EEVEE.renderer); updateBtn();
    },
    // tune the VR emissive-glow multiplier (the XR bloom approximation)
    xrBloom: function (m) { if (m != null) XR_BLOOM_MULT = m; return XR_BLOOM_MULT; },
    toggle: toggle,
    setBloom: function (strength, radius, threshold) {
      if (!EEVEE.bloom) return;
      if (strength != null) EEVEE.bloom.strength = strength;
      if (radius != null) EEVEE.bloom.radius = radius;
      if (threshold != null) EEVEE.bloom.threshold = threshold;
    },
    // Toggle ambient occlusion (default off). Forces a composer rebuild so the
    // SSAO/RenderPass swap takes effect on the next sync tick.
    ao: function (enable) {
      EEVEE.ao = (enable === undefined) ? !EEVEE.ao : !!enable;
      localStorage.setItem('eevee-ao', EEVEE.ao ? '1' : '0');
      EEVEE.composer = null; // trigger rebuild in sync()
      return EEVEE.ao;
    },
    setAO: function (kernelRadius, minDistance, maxDistance) {
      if (!EEVEE.ssao) return;
      if (kernelRadius != null) EEVEE.ssao.kernelRadius = kernelRadius;
      if (minDistance != null) EEVEE.ssao.minDistance = minDistance;
      if (maxDistance != null) EEVEE.ssao.maxDistance = maxDistance;
    },
    _state: EEVEE
  };

  window.addEventListener('resize', onResize);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountBtn);
  } else { mountBtn(); }
  setInterval(sync, 1200);
})();
