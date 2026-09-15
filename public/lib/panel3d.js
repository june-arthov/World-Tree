/* panel3d.js — MB5 of plan 27: one reusable world-space panel widget, so new 3D UIs stop hand-rolling
 * meshes. A framed plane with a canvas-rendered title + text lines, optional billboard (faces the
 * viewer), set into the scene at a pose. The CanvasUI/UIKitML idea, our-stack-sized (r128 global, no
 * build). Use it for plaques, readouts, labels, info cards — anywhere you'd otherwise draw a mesh+text
 * by hand. (Live web/iframes stay on dom-overlay/CSS3D per plan 28; this is for content WE render.)
 *
 *   var p = Panel3D.mount(THREE, { scene, position:[x,y,z], title, lines:[], width, billboard, camera, accent });
 *   p.setTitle(t) · p.setLines([...]) · p.update() (call each frame if billboard) · p.object · p.dispose()
 *
 * Pure helper wrapText(text, maxChars) is node-testable: `node panel3d.js`.
 */
(function (root) {
  'use strict';

  // pure: greedy word-wrap into lines of <= maxChars (long words hard-split)
  function wrapText(text, maxChars){
    maxChars = maxChars || 28; var out = [], words = String(text==null?'':text).split(/\s+/), line = '';
    for (var i=0;i<words.length;i++){ var w = words[i]; if (!w) continue;
      while (w.length > maxChars){ if (line){ out.push(line); line=''; } out.push(w.slice(0,maxChars)); w = w.slice(maxChars); }
      if (!line) line = w; else if ((line+' '+w).length <= maxChars) line += ' '+w; else { out.push(line); line = w; }
    }
    if (line) out.push(line); return out;
  }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene;
    var camGet = opts.camera || function(){ return null; };
    var billboard = !!opts.billboard;
    var accent = opts.accent || '#6fd8ff';
    var worldW = opts.width || 1.4;
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var title = opts.title || '', lines = opts.lines || [];
    var PXW = 512, PXH = 320;
    var cv = document.createElement('canvas'); cv.width = PXW; cv.height = PXH; var x = cv.getContext('2d');
    var tex = new THREE.CanvasTexture(cv);
    var h = worldW * (PXH/PXW);
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldW, h), new THREE.MeshBasicMaterial({ map:tex, transparent:true, side:THREE.DoubleSide }));
    var object = new THREE.Group(); object.name = 'panel3d';
    var border = new THREE.Mesh(new THREE.PlaneGeometry(worldW+0.04, h+0.04), new THREE.MeshBasicMaterial({ color:new THREE.Color(accent), transparent:true, opacity:0.4, side:THREE.DoubleSide })); border.position.z = -0.005;
    object.add(border); object.add(mesh);
    var p = opts.position || [0,1.6,0]; object.position.set(p[0],p[1],p[2]);
    scene.add(object);

    function draw(){
      x.clearRect(0,0,PXW,PXH);
      x.fillStyle = 'rgba(8,16,26,.94)'; x.fillRect(0,0,PXW,PXH);
      x.strokeStyle = accent; x.lineWidth = 4; x.strokeRect(3,3,PXW-6,PXH-6);
      if (title){ x.fillStyle = accent; x.font = 'bold 30px system-ui,sans-serif'; x.textBaseline = 'top'; x.fillText(String(title).slice(0,28), 22, 22); }
      x.fillStyle = '#cfe9ff'; x.font = '22px system-ui,sans-serif';
      var y = title ? 78 : 30, all = [];
      for (var i=0;i<lines.length;i++){ var ws = wrapText(lines[i], 30); for (var j=0;j<ws.length;j++){ all.push(ws[j]); } }
      for (var k=0;k<all.length && y<PXH-24; k++){ x.fillText(all[k], 22, y); y += 30; }
      tex.needsUpdate = true;
    }
    function setTitle(t){ title = t==null?'':t; draw(); }
    function setLines(arr){ lines = arr || []; draw(); }
    var _v = new THREE.Vector3();
    function update(){ if (!billboard) return; var c = camGet(); if (c) object.lookAt(c.getWorldPosition(_v)); }
    function dispose(){ try { mesh.geometry.dispose(); mesh.material.map.dispose(); mesh.material.dispose(); border.geometry.dispose(); border.material.dispose(); if (object.parent) object.parent.remove(object); } catch(e){} }

    draw();
    return { setTitle: setTitle, setLines: setLines, update: update, dispose: dispose, object: object };
  }

  var API = { mount: mount, wrapText: wrapText };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Panel3D = API;

  // ── self-test (node): `node panel3d.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.deepStrictEqual(wrapText('hello world', 20), ['hello world']);
    assert.deepStrictEqual(wrapText('one two three four', 8), ['one two','three','four']);
    assert.deepStrictEqual(wrapText('', 10), []);
    var hard = wrapText('supercalifragilistic', 8); assert.ok(hard.length >= 2 && hard.every(function(l){ return l.length<=8; }));   // long word hard-split
    assert.deepStrictEqual(wrapText('a b c', 1), ['a','b','c']);
    assert.strictEqual(mount({}), null);   // headless -> null
    console.log('panel3d self-test: 6/6 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
