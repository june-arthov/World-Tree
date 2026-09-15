/* wristmenu.js — a 3D wrist menu for VR (wishlist 🔥46: "vr sub menus in hand ctrl").
 * A small panel rides one controller/wrist; the OTHER controller's grip-ray selects an item.
 * Native WebXR 3D UI — no DOM, so it works inside immersive headset view. Items are
 * {e,label,id}; onSelect(item) fires the action. Visible only while presenting.
 *   WristMenu.mount(THREE, { host, selector, items, onSelect, toast }) -> { setItems(), group }
 *     host = controller the panel attaches to (e.g. left); selector = the ray controller (right)
 */
(function (root) {
  'use strict';
  function mount(THREE, opts){
    opts = opts || {};
    if (!THREE) return null;
    var host = opts.host, selector = opts.selector;
    if (!host || !selector) return null;
    var items = opts.items || [], onSelect = opts.onSelect || function(){}, toast = opts.toast || function(){};
    var COLS = 1, W = 0.14, ROW = 0.05;

    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64 * Math.max(1, items.length);
    var ctx = cv.getContext('2d');
    var tex = new THREE.CanvasTexture(cv);
    var h = ROW * Math.max(1, items.length);
    var panel = new THREE.Mesh(new THREE.PlaneGeometry(W, h),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthTest: false }));
    panel.position.set(0.02, 0.04, -0.08);     // float above the wrist
    panel.rotation.x = -Math.PI / 3;            // tilt toward the face
    var group = new THREE.Group(); group.add(panel); host.add(group);

    function draw(hi){
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = 'rgba(10,14,24,.82)'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.strokeStyle = '#6fd8ff'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, cv.width - 4, cv.height - 4);
      items.forEach(function(it, i){
        var y = i * 64;
        if (i === hi){ ctx.fillStyle = 'rgba(111,216,255,.25)'; ctx.fillRect(4, y + 4, cv.width - 8, 56); }
        ctx.fillStyle = '#eaf3ff'; ctx.font = '34px system-ui'; ctx.textBaseline = 'middle';
        ctx.fillText((it.e || '') + '  ' + (it.label || ''), 16, y + 34);
      });
      tex.needsUpdate = true;
    }
    draw(-1);

    var ray = new THREE.Raycaster(), tmp = new THREE.Matrix4();
    function pick(){
      tmp.identity().extractRotation(selector.matrixWorld);
      ray.ray.origin.setFromMatrixPosition(selector.matrixWorld);
      ray.ray.direction.set(0, 0, -1).applyMatrix4(tmp);
      var hits = ray.intersectObject(panel, false);
      if (!hits.length || !hits[0].uv) return -1;
      return Math.min(items.length - 1, Math.floor((1 - hits[0].uv.y) * items.length));
    }
    // grip on the ray hand = select (trigger stays free for the scape's own action)
    selector.addEventListener('squeezestart', function(){
      var i = pick(); if (i < 0) return; draw(i); var it = items[i];
      try { onSelect(it); } catch(e){} toast('🤿 ' + (it.e || '') + ' ' + (it.label || ''));
      setTimeout(function(){ draw(-1); }, 250);
    });

    function setItems(list){ items = list || []; draw(-1); }
    return { setItems: setItems, group: group, panel: panel };
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.WristMenu = API;
})(typeof window !== 'undefined' ? window : globalThis);
