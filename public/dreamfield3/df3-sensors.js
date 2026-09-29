/* df3-sensors.js — Plan 20 C12: Sensor palette for dreamfield3
 *
 * Toggle between three sensor modes via post-processing shader passes:
 *   • Visible — standard color render
 *   • NVG — green monochrome + noise grain (night-vision goggle look)
 *   • FLIR — ironbow thermal false-colour (infrared simulation)
 *
 *   DF3Sensors.init(scene, composer, bloomPass, sunDir) — inject shader passes
 *   DF3Sensors.set(mode) — 'visible' | 'nvg' | 'flir'
 *
 * Hooks into the existing EffectComposer stack. Non-destructive — removes sensor
 * pass when returning to visible mode.
 */
;(function(root) {
  'use strict';
  var T = root.THREE; if (!T) return;

  var composer, sensorPass, basePass;
  var currentMode = 'visible';

  function setMode(mode) {
    if (mode === currentMode) return;
    // Remove previous sensor pass
    if (sensorPass) {
      composer.removePass(sensorPass);
      sensorPass = null;
    }
    currentMode = mode;
    if (mode === 'visible') {
      document.getElementById('sen-visible').classList.add('active');
      document.getElementById('sen-nvg').classList.remove('active');
      document.getElementById('sen-flir').classList.remove('active');
      return;
    }
    // Build sensor shader
    var uniforms, vertexShader, fragmentShader;
    if (mode === 'nvg') {
      uniforms = {
        tDiffuse: { value: null },
        time: { value: 0 },
      };
      vertexShader = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
      fragmentShader = 'uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv; ' +
        'float rand(vec2 co){ return fract(sin(dot(co,vec2(12.9898,78.233)))*43758.5453); } ' +
        'void main(){ vec4 c=texture2D(tDiffuse,vUv); float lum=dot(c.rgb,vec3(0.299,0.587,0.114)); ' +
        'float n=rand(vUv+time)*0.12; ' +
        'gl_FragColor=vec4(vec3(lum*0.8+n)*vec3(0.3,1.0,0.35),1.0); }';
      document.getElementById('sen-nvg').classList.add('active');
      document.getElementById('sen-visible').classList.remove('active');
      document.getElementById('sen-flir').classList.remove('active');
    } else if (mode === 'flir') {
      uniforms = { tDiffuse: { value: null } };
      vertexShader = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
      fragmentShader = 'uniform sampler2D tDiffuse; varying vec2 vUv; ' +
        'void main(){ vec4 c=texture2D(tDiffuse,vUv); float lum=dot(c.rgb,vec3(0.3,0.59,0.11)); ' +
        'vec3 ironbow=mix(mix(mix(vec3(0,0,0),vec3(0,0,1),smoothstep(0.0,0.15,lum)),' +
        'vec3(1,0,0),smoothstep(0.15,0.4,lum)),mix(vec3(1,1,0),vec3(1,1,1),smoothstep(0.4,0.7,lum)),smoothstep(0.7,1.0,lum)); ' +
        'gl_FragColor=vec4(ironbow,1.0); }';
      document.getElementById('sen-flir').classList.add('active');
      document.getElementById('sen-visible').classList.remove('active');
      document.getElementById('sen-nvg').classList.remove('active');
    }

    var ShaderPass = window.__ShaderPass || root.ShaderPass || function(){};
    try {
      sensorPass = new ShaderPass({
        uniforms: uniforms,
        vertexShader: vertexShader,
        fragmentShader: fragmentShader
      });
      if (sensorPass.renderToScreen !== undefined) {
        sensorPass.renderToScreen = true;
      }
      if (composer) composer.addPass(sensorPass);
    } catch(e) {
      console.warn('[df3-sensors] ShaderPass unavailable:', e);
    }
  }

  // ── Public API ──
  var API = root.DF3Sensors = {
    init: function(scene, comp, bloomPass, sunDir) {
      composer = comp;
      currentMode = 'visible';
      // Wire button handlers
      var bVis = document.getElementById('sen-visible');
      var bNvg = document.getElementById('sen-nvg');
      var bFlir = document.getElementById('sen-flir');
      if (bVis) { bVis.classList.add('active'); bVis.onclick = function() { API.set('visible'); }; }
      if (bNvg) bNvg.onclick = function() { API.set('nvg'); };
      if (bFlir) bFlir.onclick = function() { API.set('flir'); };
      document.getElementById('stats').textContent = '🌐 dreamfield3 ready · sensor: visible · press F to fly';
    },

    set: function(mode) {
      setMode(mode);
    },

    tick: function(dt) {
      if (sensorPass && sensorPass.uniforms && sensorPass.uniforms.time) {
        sensorPass.uniforms.time.value += dt;
      }
    },

    getMode: function() { return currentMode; }
  };

  // Expose ShaderPass constructor for use by the HTML module
  root.DF3Sensors._ShaderPass = null; // populated by module loader

})(window);
