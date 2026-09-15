/* lens.js — the camera-FX system (per-user lens into the shared field; plan 05/19).
 * Owns an EffectComposer with bloom + fisheye(barrel) distortion + chromatic aberration, and a
 * 👁 View panel to tune them live + exposure. Per-user (local only — your camera, not synced).
 * Bypasses FX in VR (composer + WebXR don't mix). Requires bloom-r128.js (EffectComposer/
 * UnrealBloomPass/ShaderPass) loaded first. This is how we develop camera systems: one lib,
 * mountable in any scape.
 *   Lens.mount(THREE, { renderer, scene, camera, toast }) ->
 *     { render(dt), resize(), setBloomBoost(n), composer }
 */
(function (root) {
  'use strict';
  var VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  var FISHEYE = {
    uniforms: { tDiffuse:{value:null}, strength:{value:0.0} },
    vertexShader: VERT,
    fragmentShader:
      'uniform sampler2D tDiffuse; uniform float strength; varying vec2 vUv;' +
      'void main(){ vec2 d=vUv-0.5; float r=dot(d,d); vec2 uv=0.5+d*(1.0+strength*r);' +
      ' if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0) gl_FragColor=vec4(0.0,0.0,0.0,1.0);' +
      ' else gl_FragColor=texture2D(tDiffuse,uv); }'
  };
  var CHROMA = {
    uniforms: { tDiffuse:{value:null}, amount:{value:0.0} },
    vertexShader: VERT,
    fragmentShader:
      'uniform sampler2D tDiffuse; uniform float amount; varying vec2 vUv;' +
      'void main(){ vec2 d=vUv-0.5; float r2=dot(d,d); vec2 o=d*amount*(r2*4.0+0.2);' +
      ' float cr=texture2D(tDiffuse,vUv+o).r; vec4 cg=texture2D(tDiffuse,vUv); float cb=texture2D(tDiffuse,vUv-o).b;' +
      ' gl_FragColor=vec4(cr,cg.g,cb,cg.a); }'
  };

  function mount(THREE, opts){
    opts = opts || {};
    if (!THREE || !THREE.EffectComposer) return null;
    var renderer = opts.renderer, scene = opts.scene, camera = opts.camera;
    if (!renderer || !scene || !camera) return null;
    var toast = opts.toast || function(){};
    var base = { bloom: 1.0, fisheye: 0.0, chroma: 0.0, exposure: renderer.toneMappingExposure || 1.15 };

    var composer = new THREE.EffectComposer(renderer);
    composer.addPass(new THREE.RenderPass(scene, camera));
    var bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), base.bloom, 0.6, 0.5);
    composer.addPass(bloomPass);
    var fishPass = new THREE.ShaderPass(FISHEYE); composer.addPass(fishPass);
    var chromaPass = new THREE.ShaderPass(CHROMA); composer.addPass(chromaPass);
    composer.setSize(innerWidth, innerHeight);
    var boost = 0;
    function apply(){ bloomPass.strength = base.bloom + boost; fishPass.uniforms.strength.value = base.fisheye; chromaPass.uniforms.amount.value = base.chroma; renderer.toneMappingExposure = base.exposure; }
    apply();

    // 👁 View panel (per-user)
    var css = document.createElement('style');
    css.textContent = [
      '#wt-lens-b{position:fixed;right:14px;bottom:112px;z-index:36;cursor:pointer;background:linear-gradient(#222838,#171c28);color:#cba6f7;border:2px solid #cba6f7;border-radius:12px;font-size:16px;padding:8px 11px;box-shadow:0 3px 0 #0c1018;}',
      '#wt-lens-b:active{transform:translateY(3px);box-shadow:0 0 0 #0c1018;}',
      '#wt-lens{position:fixed;right:14px;bottom:158px;z-index:37;display:none;width:min(82vw,250px);background:rgba(16,10,24,.95);border:1px solid rgba(203,166,247,.45);border-radius:13px;padding:12px;font-family:system-ui,sans-serif;color:#e9ddff;box-shadow:0 12px 40px rgba(0,0,0,.6);}',
      '#wt-lens.show{display:block;} #wt-lens h4{margin:0 0 6px;font-size:12px;color:#cba6f7;}',
      '#wt-lens label{display:block;font-size:11px;color:#9b8bc4;margin:8px 0 2px;}',
      '#wt-lens input[type=range]{width:100%;}',
      '#wt-lens .row{display:flex;gap:6px;margin-top:9px;} #wt-lens button{flex:1;border-radius:8px;padding:8px;font-size:12px;cursor:pointer;border:1px solid #3a2a5e;background:#241040;color:#e9ddff;}'
    ].join('');
    document.head.appendChild(css);
    var btn = document.createElement('div'); btn.id = 'wt-lens-b'; btn.textContent = '👁'; btn.title = 'view — camera + post effects';
    var pop = document.createElement('div'); pop.id = 'wt-lens';
    pop.innerHTML = '<h4>👁 View — your lens</h4>' +
      '<label>bloom <span id="lz-b"></span></label><input type="range" id="ls-b" min="0" max="2.4" step="0.05">' +
      '<label>fisheye <span id="lz-f"></span></label><input type="range" id="ls-f" min="-0.4" max="0.9" step="0.02">' +
      '<label>chromatic <span id="lz-c"></span></label><input type="range" id="ls-c" min="0" max="0.08" step="0.004">' +
      '<label>exposure <span id="lz-e"></span></label><input type="range" id="ls-e" min="0.3" max="2.2" step="0.05">' +
      '<div class="row"><button id="ls-reset">reset</button><button id="ls-x">close</button></div>';
    document.body.appendChild(btn); document.body.appendChild(pop);
    function syncUI(){ pop.querySelector('#ls-b').value=base.bloom; pop.querySelector('#ls-f').value=base.fisheye; pop.querySelector('#ls-c').value=base.chroma; pop.querySelector('#ls-e').value=base.exposure;
      pop.querySelector('#lz-b').textContent=base.bloom.toFixed(2); pop.querySelector('#lz-f').textContent=base.fisheye.toFixed(2); pop.querySelector('#lz-c').textContent=base.chroma.toFixed(3); pop.querySelector('#lz-e').textContent=base.exposure.toFixed(2); }
    btn.addEventListener('click', function(){ pop.classList.toggle('show'); syncUI(); });
    pop.querySelector('#ls-x').onclick=function(){ pop.classList.remove('show'); };
    pop.querySelector('#ls-b').oninput=function(e){ base.bloom=+e.target.value; apply(); syncUI(); };
    pop.querySelector('#ls-f').oninput=function(e){ base.fisheye=+e.target.value; apply(); syncUI(); };
    pop.querySelector('#ls-c').oninput=function(e){ base.chroma=+e.target.value; apply(); syncUI(); };
    pop.querySelector('#ls-e').oninput=function(e){ base.exposure=+e.target.value; apply(); syncUI(); };
    pop.querySelector('#ls-reset').onclick=function(){ base={bloom:1.0,fisheye:0,chroma:0,exposure:1.15}; apply(); syncUI(); toast('👁 lens reset'); };

    function render(dt){ if (renderer.xr && renderer.xr.isPresenting) renderer.render(scene, camera); else composer.render(dt); }
    function resize(){ composer.setSize(innerWidth, innerHeight); }
    function setBloomBoost(n){ boost = n || 0; bloomPass.strength = base.bloom + boost; }
    return { render: render, resize: resize, setBloomBoost: setBloomBoost, composer: composer, base: base };
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Lens = API;
})(typeof window !== 'undefined' ? window : globalThis);
