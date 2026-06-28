/* edit.js — edit-mode gizmo (roadmap #7): select an object, then move/rotate/scale/delete.
 * Cross-device by design — nudge BUTTONS (not drag-handles), so no conflict with fly/look on
 * mobile/VR. Every edit broadcasts room-object-sync 'update' via the scape's sender, so peers
 * see it (extends block MP-sync — reshape the field TOGETHER). A BoxHelper outlines the
 * selection. The scape provides idOf/selectable/netSend + applies remote 'update' in its sync.
 *   Edit.mount(THREE, { scene, camera, domElement, scape, toast, idOf(obj), selectable(obj), netSend(action,od) })
 */
(function (root) {
  'use strict';
  // pure: apply a transform patch {pos,rot,scale} to a plain target {position,rotation,scale}-ish
  function applyPatch(obj, p){
    if (!obj || !p) return;
    if (p.pos && obj.position) obj.position.set(p.pos[0], p.pos[1], p.pos[2]);
    if (p.rot && obj.rotation) obj.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    if (typeof p.scale === 'number' && obj.scale) obj.scale.setScalar(p.scale);
  }
  function snap(obj){
    return { pos:[+obj.position.x.toFixed(3), +obj.position.y.toFixed(3), +obj.position.z.toFixed(3)],
             rot:[+obj.rotation.x.toFixed(3), +obj.rotation.y.toFixed(3), +obj.rotation.z.toFixed(3)],
             scale:+(obj.scale.x.toFixed(3)) };
  }

  function mount(THREE, opts){
    opts = opts || {};
    if (typeof document === 'undefined' || !THREE) return null;
    var scene = opts.scene, camera = opts.camera, dom = opts.domElement;
    var scape = opts.scape || 'scape', toast = opts.toast || function(){};
    var idOf = opts.idOf || function(){ return null; };
    var selectable = opts.selectable || function(){ return true; };
    var netSend = opts.netSend || function(){};
    if (!scene || !camera) return null;
    var STEP = 0.25, ROT = Math.PI/12;

    var css = document.createElement('style');
    css.textContent = [
      '#wt-edit-p{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:38;display:none;',
        'background:rgba(10,14,24,.95);border:1px solid rgba(111,216,255,.45);border-radius:14px;padding:10px;',
        'font-family:system-ui,sans-serif;color:#eaf3ff;box-shadow:0 12px 40px rgba(0,0,0,.6);}',
      '#wt-edit-p.show{display:block;}',
      '#wt-edit-p .t{font-size:11px;color:#9fe6ff;text-align:center;margin-bottom:7px;letter-spacing:.5px;}',
      '#wt-edit-p .g{display:grid;grid-template-columns:repeat(4,44px);gap:5px;}',
      '#wt-edit-p button{height:40px;border-radius:9px;border:1px solid #2f3a4a;background:#1b2230;color:#cfe9ff;font-size:15px;font-weight:800;cursor:pointer;}',
      '#wt-edit-p button:active{transform:translateY(2px);}',
      '#wt-edit-p button.del{background:#3a1420;border-color:#a0324f;color:#ff9db5;}',
      '#wt-edit-p button.done{background:linear-gradient(#6fd8ff,#2b9fd0);color:#042634;border:none;}'
    ].join('');
    document.head.appendChild(css);

    var panel = document.createElement('div'); panel.id = 'wt-edit-p';
    panel.innerHTML = '<div class="t" id="wt-edit-t">edit</div><div class="g">' +
      '<button data-e="xm">⬅</button><button data-e="xp">➡</button><button data-e="ym">⬇</button><button data-e="yp">⬆</button>' +
      '<button data-e="zm">⟸</button><button data-e="zp">⟹</button><button data-e="ryl">⟲</button><button data-e="ryr">⟳</button>' +
      '<button data-e="sp">+</button><button data-e="sm">−</button><button class="del" data-e="del">🗑</button><button class="done" data-e="done">✓</button>' +
      '</div>';
    document.body.appendChild(panel);

    var sel = null, box = null, armed = false, ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
    function deselect(){ if (box){ scene.remove(box); box = null; } sel = null; panel.classList.remove('show'); }
    function select(obj){
      deselect(); sel = obj; box = new THREE.BoxHelper(obj, 0x6fd8ff); scene.add(box);
      panel.querySelector('#wt-edit-t').textContent = '✎ ' + (idOf(obj) || 'object');
      panel.classList.add('show');
    }
    function arm(on){ armed = on; if (on) toast('✎ tap an object to edit'); }
    function toggle(){ if (sel) deselect(); else arm(!armed); }

    dom && dom.addEventListener('pointerdown', function(e){
      if (!armed) return; armed = false;
      var r = dom.getBoundingClientRect();
      v2.x = ((e.clientX - r.left)/r.width)*2 - 1; v2.y = -((e.clientY - r.top)/r.height)*2 + 1;
      ray.setFromCamera(v2, camera);
      var hits = ray.intersectObjects(scene.children, true), found = null;
      for (var i=0;i<hits.length;i++){ var o = hits[i].object; while (o && o.parent && !selectable(o)) o = o.parent; if (o && selectable(o)){ found = o; break; } }
      if (found) select(found); else toast('✎ nothing there');
    });

    function sync(){ if (!sel) return; if (box) box.update(); var s = snap(sel); netSend('update', { scape: scape, id: idOf(sel), pos: s.pos, rot: s.rot, scale: s.scale }); }
    panel.addEventListener('click', function(e){
      var b = e.target.closest('button'); if (!b || !sel) return; var k = b.dataset.e;
      if (k==='xm') sel.position.x -= STEP; else if (k==='xp') sel.position.x += STEP;
      else if (k==='ym') sel.position.y -= STEP; else if (k==='yp') sel.position.y += STEP;
      else if (k==='zm') sel.position.z -= STEP; else if (k==='zp') sel.position.z += STEP;
      else if (k==='ryl') sel.rotation.y -= ROT; else if (k==='ryr') sel.rotation.y += ROT;
      else if (k==='sp') sel.scale.multiplyScalar(1.12); else if (k==='sm') sel.scale.multiplyScalar(1/1.12);
      else if (k==='del'){ var id=idOf(sel); netSend('remove', { scape: scape, id: id }); if (sel.parent) sel.parent.remove(sel); deselect(); toast('🗑 removed'); return; }
      else if (k==='done'){ deselect(); return; }
      sync();
    });

    return { toggle: toggle, arm: arm, deselect: deselect, applyPatch: applyPatch,
             isBusy: function(){ return armed || !!sel; } };   // host can yield taps while editing
  }

  var API = { mount: mount, applyPatch: applyPatch };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Edit = API;

  // self-test (node): `node edit.js`
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var fake = { position:{set:function(x,y,z){this.x=x;this.y=y;this.z=z;}}, rotation:{set:function(x,y,z){this.x=x;this.y=y;this.z=z;}}, scale:{setScalar:function(s){this.s=s;}} };
    applyPatch(fake, { pos:[1,2,3], rot:[0,1,0], scale:2 });
    assert.strictEqual(fake.position.x, 1); assert.strictEqual(fake.position.z, 3);
    assert.strictEqual(fake.rotation.y, 1); assert.strictEqual(fake.scale.s, 2);
    console.log('edit self-test: OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
