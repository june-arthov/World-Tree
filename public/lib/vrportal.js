/* vrportal.js — a placeable "launcher panel" object for the scene: a framed 3D sign that a builder
 * taps (laser/poke/click via the shared XRPointer) to activate — used here to open the shared devterm
 * as a floating VRScreen window. Because it lives in the shared scene, everyone sees the same panel in
 * the same spot; because the devterm is one ttyd/tmux session behind basic-auth, everyone who opens it
 * lands in the SAME live root shell — collaborative by construction, gated by the devterm's own auth.
 *
 *   var portal = VRPortal.mount(THREE, { scene, pointer, pos:[x,y,z], label:'🖥 Devterm',
 *                                        sub:'shared shell — tap', onActivate:fn, color:0x1f6feb });
 *   portal.setPos(x,y,z) · portal.setLabel(t,s) · portal.group · portal.mesh · portal.dispose()
 *
 * Pure helper wrapLabel(s,n) is node-testable: `node vrportal.js`.
 */
(function (root) {
  'use strict';
  function wrapLabel(s, n) { s = String(s == null ? '' : s); n = n || 22; return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  if (typeof document === 'undefined') {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    A(wrapLabel('short', 22) === 'short', 'short unchanged');
    A(wrapLabel('x'.repeat(40), 10).length === 10 && /…$/.test(wrapLabel('x'.repeat(40), 10)), 'long truncates + ellipsis');
    console.log(ok ? '🟢 VRPortal core PASS' : '🔴 VRPortal core FAIL');
    module.exports = { wrapLabel: wrapLabel };
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {}; THREE = THREE || root.THREE;
    var scene = opts.scene, pointer = opts.pointer || null, onActivate = opts.onActivate || function () {};
    if (!THREE || !scene) return null;
    var color = (opts.color != null) ? opts.color : 0x1f6feb;
    var W = opts.width || 1.1, H = opts.height || 0.66;

    var group = new THREE.Group(); group.name = 'vr-portal';
    var pos = opts.pos || [0, 1.4, -1.6]; group.position.set(pos[0], pos[1], pos[2]);

    // glowing back-frame + the screen plane with a canvas label
    var frame = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.06, H + 0.06), new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    frame.position.z = -0.005; group.add(frame);
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 308; var ctx = cv.getContext('2d');
    var tex = new THREE.CanvasTexture(cv);
    var screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
    screen.name = 'vr-portal-screen'; group.add(screen);
    group.userData.portal = true;

    function paint(label, sub) {
      ctx.clearRect(0, 0, 512, 308);
      ctx.fillStyle = 'rgba(13,17,23,.94)'; roundRect(ctx, 6, 6, 500, 296, 22); ctx.fill();
      ctx.strokeStyle = '#' + new THREE.Color(color).getHexString(); ctx.lineWidth = 4; roundRect(ctx, 6, 6, 500, 296, 22); ctx.stroke();
      ctx.fillStyle = '#eaf4ff'; ctx.textAlign = 'center'; ctx.font = 'bold 54px system-ui'; ctx.fillText(wrapLabel(label || '🖥 Panel', 16), 256, 130);
      ctx.fillStyle = '#8b949e'; ctx.font = '26px system-ui'; ctx.fillText(wrapLabel(sub || 'tap to open', 30), 256, 200);
      ctx.fillStyle = '#f0883e'; ctx.font = '20px system-ui'; ctx.fillText('point + trigger / tap', 256, 250);
      tex.needsUpdate = true;
    }
    function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    paint(opts.label, opts.sub);

    scene.add(group);
    if (pointer && pointer.register) pointer.register(screen, { onSelect: function () { try { onActivate(); } catch (e) {} }, onHover: function (on) { frame.material.opacity = on ? 0.85 : 0.5; group.scale.setScalar(on ? 1.05 : 1); } });

    return {
      group: group, mesh: screen,
      setPos: function (x, y, z) { group.position.set(x, y, z); },
      getPos: function () { return group.position; },
      setLabel: function (l, s) { paint(l, s); },
      dispose: function () { try { if (pointer && pointer.unregister) pointer.unregister(screen); scene.remove(group); } catch (e) {} }
    };
  }

  var API = { mount: mount, wrapLabel: wrapLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.VRPortal = API;
})(typeof window !== 'undefined' ? window : globalThis);
