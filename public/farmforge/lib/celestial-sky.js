/* celestial-sky.js — the Dreamfield's real-sky rendering SYSTEM, packaged as a reusable, version-
 * agnostic module and BRIDGED INTO THE FORGE (master: "upgrade the rendering systems and bridge to
 * the forge"). One system, mountable anywhere THREE is available (r128 dreamfield/field, r168 forge).
 *
 * It assembles the same truth the dreamfield renders:
 *   • the NASA SVS Deep Star Maps 2020 dome (Gaia DR2, /api/forge/field/starsky.jpg), z-mirrored for
 *     the inside view, rotated −GMST so the sky stands astronomically true;
 *   • the 9,096 Yale BSC5P naked-eye stars (/vendor/stars/bsc5p.slim.json) as flux-sized gaussian
 *     points with blackbody colours;
 *   • a limb-darkened true-colour Sun disc + corona along the scene's sun direction;
 *   • HDR bloom turned up on the host's bloom pass so the Sun/stars glow (rendering upgrade).
 *
 *   CelestialSky.mount(THREE, { scene, renderer, camera, bloomPass, sun, toast, radius, on })
 *     -> { group, show, hide, toggle, setGMST, dispose }
 *
 * In the forge it self-adds a 🌌 toggle; everything is guarded so a missing dep degrades to no-op.
 */
(function (root) {
  'use strict';
  function noop() {}

  function mount(THREE, opts) {
    opts = opts || {};
    var scene = opts.scene, cam = opts.camera, bloomPass = opts.bloomPass, toast = opts.toast || noop;
    if (!THREE || !scene) return null;
    var R = opts.radius || 50000;                       // dome radius (forge far plane = 1e6)
    var group = new THREE.Group(); group.name = 'celestial-sky'; group.renderOrder = -10;
    scene.add(group);

    // true sidereal rotation so the map stands correct against the world
    var JD = Date.now() / 86400000 + 2440587.5;
    var gmst = (((280.46061837 + 360.98564736629 * (JD - 2451545.0)) % 360) + 360) % 360;
    group.rotation.y = -gmst * Math.PI / 180;

    // ── the star dome ──
    new THREE.TextureLoader().load('/api/forge/field/starsky.jpg', function (st) {
      try {
        if (st.colorSpace !== undefined) st.colorSpace = THREE.SRGBColorSpace;
        var dg = new THREE.SphereGeometry(R, 64, 32); dg.scale(1, 1, -1);   // inside-view mirror
        var dome = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ map: st, side: THREE.FrontSide, depthWrite: false, fog: false }));
        dome.renderOrder = -10; dome.frustumCulled = false; group.add(dome);
      } catch (e) {}
    }, undefined, noop);

    // ── the real bright stars ──
    fetch('/vendor/stars/bsc5p.slim.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (cat) {
      if (!cat || !cat.length) return;
      var n = cat.length, RS = R * 0.94;
      var pos = new Float32Array(n * 3), col = new Float32Array(n * 3), szs = new Float32Array(n), als = new Float32Array(n);
      for (var i = 0; i < n; i++) { var s = cat[i];
        pos[i*3] = s[0] * RS; pos[i*3+1] = s[1] * RS; pos[i*3+2] = s[2] * RS;
        col[i*3] = s[4]; col[i*3+1] = s[5]; col[i*3+2] = s[6];
        szs[i] = Math.min(9, 1.6 + 1.5 * Math.log10(1 + s[3] * 90)); als[i] = Math.min(1, 0.35 + 0.5 * Math.log10(1 + s[3] * 200)); }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
      g.setAttribute('aSize', new THREE.BufferAttribute(szs, 1)); g.setAttribute('aAlpha', new THREE.BufferAttribute(als, 1));
      var pts = new THREE.Points(g, new THREE.ShaderMaterial({
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        vertexShader: 'attribute vec3 aCol; attribute float aSize; attribute float aAlpha; varying vec3 vC; varying float vA;\n'
          + 'void main(){ vC=aCol; vA=aAlpha; gl_PointSize=aSize; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vC; varying float vA;\n'
          + 'void main(){ vec2 d=gl_PointCoord-0.5; float g=exp(-dot(d,d)*14.0); if(g<0.02) discard; gl_FragColor=vec4(vC, vA*g); }'
      }));
      pts.frustumCulled = false; group.add(pts);
    }).catch(noop);

    // ── the Sun — limb-darkened disc + corona, sized to a true 0.53° and placed along the sun dir ──
    var sunDir = new THREE.Vector3(0.5, 0.6, 0.4).normalize();
    try { if (opts.sun && opts.sun.position) sunDir = opts.sun.position.clone().normalize(); } catch (e) {}
    var SUN_DIST = R * 0.9, SUN_R = SUN_DIST * Math.tan(0.2665 * Math.PI / 180);
    var sunPos = sunDir.clone().multiplyScalar(SUN_DIST);
    // sun rides OUTSIDE the sky group (fixed in world), not spun by GMST
    var disc = new THREE.Mesh(new THREE.SphereGeometry(SUN_R, 48, 48), new THREE.ShaderMaterial({
      depthWrite: false,
      vertexShader: 'varying vec3 vN; void main(){ vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vN; void main(){ float limb=pow(max(0.0,vN.z),0.5); vec3 c=mix(vec3(1.0,0.62,0.28), vec3(1.0,0.97,0.92), limb); gl_FragColor=vec4(c*1.4,1.0); }'
    }));
    disc.position.copy(sunPos); disc.frustumCulled = false; disc.name = 'celestial-sun';
    var coronaTex = (function () { var cv = document.createElement('canvas'); cv.width = cv.height = 256; var x = cv.getContext('2d'); var gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,252,240,0.85)'); gr.addColorStop(0.1, 'rgba(255,244,210,0.45)'); gr.addColorStop(0.35, 'rgba(255,215,150,0.12)'); gr.addColorStop(1, 'rgba(255,190,110,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(cv); })();
    var corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: coronaTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    corona.scale.setScalar(SUN_R * 16); corona.position.copy(sunPos); corona.frustumCulled = false;
    var sunGroup = new THREE.Group(); sunGroup.name = 'celestial-sun-group'; sunGroup.add(disc); sunGroup.add(corona); scene.add(sunGroup);

    // ── bloom (rendering upgrade): turn it up while the cosmos is shown, restore on hide ──
    var prevBloom = bloomPass ? bloomPass.strength : 0, prevBG = scene.background;

    var api = {
      group: group, sunGroup: sunGroup,
      setGMST: function () { var jd = Date.now() / 86400000 + 2440587.5; var g = (((280.46061837 + 360.98564736629 * (jd - 2451545.0)) % 360) + 360) % 360; group.rotation.y = -g * Math.PI / 180; },
      show: function () { group.visible = true; sunGroup.visible = true; try { if (bloomPass) bloomPass.strength = Math.max(prevBloom, 0.6); } catch (e) {} try { scene.background = null; } catch (e) {} toast('🌌 real sky — NASA/Gaia + true Sun'); },
      hide: function () { group.visible = false; sunGroup.visible = false; try { if (bloomPass) bloomPass.strength = prevBloom; } catch (e) {} try { scene.background = prevBG; } catch (e) {} toast('sky off'); },
      toggle: function () { if (group.visible) api.hide(); else api.show(); return group.visible; },
      dispose: function () { try { scene.remove(group); scene.remove(sunGroup); } catch (e) {} }
    };

    // start hidden (opt-in), unless caller says on:true
    if (opts.on) api.show(); else { group.visible = false; sunGroup.visible = false; }

    // self-add a 🌌 toggle button (forge/host UI) if none exists
    try {
      if (!document.getElementById('cs-toggle')) {
        var b = document.createElement('button'); b.id = 'cs-toggle'; b.textContent = '🌌';
        b.title = 'Real sky — NASA/Gaia star dome + the true Sun (bloom on)';
        b.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:40;width:40px;height:40px;border-radius:10px;border:1px solid #2b3444;background:rgba(13,17,23,.9);color:#d7dde6;cursor:pointer;font-size:18px;box-shadow:0 6px 18px #0008';
        b.className = 'scape-ui';
        b.onclick = function () { var on = api.toggle(); b.style.borderColor = on ? '#58a6ff' : '#2b3444'; };
        document.body.appendChild(b);
      }
    } catch (e) {}

    return api;
  }

  root.CelestialSky = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CelestialSky;
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/celestial-sky.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
  assert.strictEqual(module.exports.mount(null, {}), null, 'no THREE → null, no throw');
  console.log('celestial-sky self-test: 2/2 OK');
}
