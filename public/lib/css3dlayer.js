/* css3dlayer.js — TL1 of plan 28: a LIVE web surface (the real /devterm iframe) positioned in 3D.
 * The L-SURFACE layer. Mounts a second CSS3DRenderer OVER the scape's WebGL canvas, camera-synced, and
 * places a real <iframe> as a CSS3DObject in the scene — so it actually TYPES/SCROLLS/clicks while
 * hanging in 3D. No security change (it's the same iframe + same basic-auth, just 3D-positioned).
 *
 * Honest scope (researched): CSS3DRenderer does NOT survive an immersive WebXR session (three.js
 * #22786) — so this auto-hides while presenting; in VR the scape keeps its L-WORLD anchor + dom-overlay.
 * The CSS layer composites ON TOP of the WebGL canvas (DOM can't be depth-occluded by meshes), so the
 * panel floats at its 3D pose but always over the scene — the standard, honest CSS3D-over-WebGL result.
 *
 *   var live = CSS3DLayer.mount({ THREE, camera(), renderer, url:'/devterm/', position:[x,y,z], toast });
 *   live.toggle()/show()/hide() · live.update()  (call each frame) · live.isOpen() · live.object · live.dom
 *
 * Pure helper fitScale(pxW, worldW) is node-testable: `node css3dlayer.js`.
 */
(function (root) {
  'use strict';

  // pure: CSS px -> world scale so a pxW-wide iframe spans worldW metres
  function fitScale(pxW, worldW){ pxW = pxW || 1024; worldW = worldW || 2.2; return worldW / pxW; }

  function mount(opts){
    opts = opts || {};
    var THREE = opts.THREE || root.THREE;
    var camGet = opts.camera || function(){ return null; };
    var renderer = opts.renderer || null;   // the WebGL renderer (for the xr.isPresenting check)
    var toast = opts.toast || function(m){ try { console.log('[css3d]', m); } catch(e){} };
    if (typeof document === 'undefined' || !THREE || !THREE.CSS3DRenderer){ return null; }

    var PXW = opts.pxW || 1024, PXH = opts.pxH || 720, worldW = opts.worldW || 2.2;
    var open = false, loaded = false;

    // the live iframe (the real /devterm), sci-fi framed
    var wrap = document.createElement('div');
    wrap.style.cssText = 'width:'+PXW+'px;height:'+PXH+'px;background:#04100a;border:3px solid #36ffa0;border-radius:14px;overflow:hidden;box-shadow:0 0 40px rgba(54,255,160,.35);';
    var bar = document.createElement('div');
    bar.style.cssText = 'height:34px;display:flex;align-items:center;justify-content:space-between;padding:0 12px;background:rgba(54,255,160,.1);color:#9effa0;font:13px ui-monospace,Menlo,monospace;';
    bar.innerHTML = '<span>🖥 /devterm · live</span><span id="wt-c3d-x" style="cursor:pointer;color:#cfe9ff">✕ close</span>';
    var iframe = document.createElement('iframe');
    iframe.title = 'devterm'; iframe.style.cssText = 'width:100%;height:'+(PXH-34)+'px;border:0;background:#000;pointer-events:auto;';
    wrap.appendChild(bar); wrap.appendChild(iframe);
    bar.querySelector('#wt-c3d-x').addEventListener('click', function(){ hide(); });

    var cssScene = new THREE.Scene();
    var obj = new THREE.CSS3DObject(wrap);
    var s = fitScale(PXW, worldW); obj.scale.set(s, s, s);
    var pos = opts.position || [0, 1.7, -2.0]; obj.position.set(pos[0], pos[1], pos[2]);
    cssScene.add(obj);

    // the CSS3D renderer container: over the canvas, click-through EXCEPT the iframe itself
    var cssRenderer = new THREE.CSS3DRenderer();
    cssRenderer.setSize(innerWidth, innerHeight);
    var dom = cssRenderer.domElement;
    dom.style.cssText = 'position:fixed;inset:0;z-index:6;pointer-events:none;display:none;';   // below HUD(z8), above canvas
    document.body.appendChild(dom);
    addEventListener('resize', function(){ cssRenderer.setSize(innerWidth, innerHeight); });

    function show(){ if (!loaded){ iframe.src = opts.url || '/devterm/'; loaded = true; } open = true; dom.style.display = 'block'; if (root.Chime) root.Chime.ping(); toast('🖥 live terminal in 3D'); }
    function hide(){ open = false; dom.style.display = 'none'; }
    function toggle(){ if (open) hide(); else show(); }

    var _v = new THREE.Vector3();
    function update(){
      if (!open) return;
      // CSS3D can't render inside an immersive session — auto-hide the container while presenting
      if (renderer && renderer.xr && renderer.xr.isPresenting){ if (dom.style.display !== 'none') dom.style.display = 'none'; return; }
      if (dom.style.display === 'none') dom.style.display = 'block';
      var cam = camGet(); if (!cam) return;
      obj.lookAt(cam.getWorldPosition(_v));   // billboard — keeps it facing (CSS3D has blind angles edge-on)
      cssRenderer.render(cssScene, cam);
    }
    function dispose(){ try { if (dom.parentNode) dom.parentNode.removeChild(dom); } catch(e){} }

    return { show: show, hide: hide, toggle: toggle, update: update, dispose: dispose, isOpen: function(){ return open; }, object: obj, dom: dom, iframe: iframe };
  }

  var API = { mount: mount, fitScale: fitScale };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CSS3DLayer = API;

  // ── self-test (node): `node css3dlayer.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.ok(Math.abs(fitScale(1024, 2.2) - 2.2/1024) < 1e-9);
    assert.ok(Math.abs(fitScale(512, 1.0) - 1/512) < 1e-9);
    assert.strictEqual(fitScale(0,0) > 0, true);     // defaults, no divide-by-zero
    assert.strictEqual(typeof mount({}), 'object');  // headless: no CSS3DRenderer -> returns null (object===null is 'object')
    assert.strictEqual(mount({}), null);             // headless -> null
    console.log('css3dlayer self-test: 5/5 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
