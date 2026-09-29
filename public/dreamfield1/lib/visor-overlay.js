// visor-overlay.js — the visor as a LENS, made real.
//
// Metroid Prime's lesson: the visor is not a menu — it is a physical lens over the world, and each
// mode changes how you SEE. This module is the diegetic UI layer: a fullscreen, pointer-transparent
// overlay that tints and textures whatever is beneath it (the 3D field), driven by the camera
// settings' visor + vignette:
//   clear    — no effect
//   scan     — cyan scanlines + a warm scan tint + a targeting reticle (the Prime scan visor)
//   thermal  — a heat palette (hot = bright, cold = dark)
//   x-ray    — an inverting blue see-through wash
// plus the vignette (the dark edge of the helmet) always on, at the settings' intensity.
//
// Pure CSS/DOM — no renderer, no post pipeline. The bloom/DOF stay the field renderer's lane; this
// is the lens layer that works today.
(function (root) {
  'use strict';

  var CSS =
    '.visor{position:fixed;inset:0;z-index:4;pointer-events:none;overflow:hidden;}' +
    '.visor .vig{position:absolute;inset:0;background:radial-gradient(ellipse at center, transparent 52%, rgba(0,0,0,.9) 100%);opacity:.55;transition:opacity .4s;}' +
    '.visor .frame{position:absolute;inset:0;background:radial-gradient(ellipse 72% 62% at 50% 50%, transparent 55%, rgba(0,0,0,.5) 73%, rgba(2,4,9,.96) 100%);}' +
    '.visor .frame::after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 90px 46px rgba(0,0,0,.45), 0 0 0 2px rgba(150,200,255,.05);}' +
    '.visor .fx{position:absolute;inset:0;opacity:0;transition:opacity .4s;}' +
    '.visor .reticle{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:130px;height:130px;border:1.5px solid rgba(255,150,40,.8);border-radius:50%;opacity:0;transition:opacity .4s;}' +
    '.visor .reticle::before{content:"";position:absolute;top:50%;left:-12px;width:154px;height:1px;background:rgba(255,150,40,.5);}' +
    '.visor .reticle::after{content:"";position:absolute;left:50%;top:-12px;width:1px;height:154px;background:rgba(255,150,40,.5);}' +
    '.visor.scan .fx{opacity:1;background:' +
    'repeating-linear-gradient(0deg, rgba(0,255,220,.05) 0 1px, transparent 1px 3px),' +
    'radial-gradient(ellipse at center, rgba(0,120,160,.22), rgba(0,20,30,.55));mix-blend-mode:screen;}' +
    '.visor.scan .reticle{opacity:1;}' +
    '.visor.thermal .fx{opacity:1;background:radial-gradient(ellipse at center, rgba(255,120,40,.12) 0%, rgba(60,0,50,.55) 100%);mix-blend-mode:overlay;}' +
    '.visor.xray .fx{opacity:1;background:linear-gradient(rgba(0,210,255,.16), rgba(0,60,120,.20));mix-blend-mode:difference;}' +
    '.visor.xray .fx::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg, rgba(0,255,255,.04) 0 1px, transparent 1px 4px);}';

  function ensureCss() {
    if (document.getElementById('visor-style')) return;
    var s = document.createElement('style');
    s.id = 'visor-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function mount() {
    ensureCss();
    if (document.getElementById('visor')) return root.__visorOverlay;
    var el = document.createElement('div');
    el.id = 'visor';
    el.className = 'visor';
    el.innerHTML = '<div class="vig"></div><div class="fx"></div><div class="frame"></div><div class="reticle"></div>';
    document.body.appendChild(el);

    function setVisor(mode, vignette) {
      el.classList.remove('scan', 'thermal', 'xray');
      if (mode && mode !== 'none' && mode !== 'clear') el.classList.add(mode);
      var vig = el.querySelector('.vig');
      if (vig && vignette !== undefined) vig.style.opacity = String(vignette);
    }

    root.__visorOverlay = { setVisor: setVisor, el: el };
    return root.__visorOverlay;
  }

  root.VisorOverlay = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount };

  // self-boot (runs anywhere the field can; it is a passive lens layer)
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mount(); });
    else mount();
  }
})(typeof window !== 'undefined' ? window : globalThis);
