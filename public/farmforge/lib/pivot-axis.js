/* pivot-axis.js — Forge Pivot & Transformation System, P1 (rnd/FORGE-PIVOT-AXIS.md).
 *
 * In three.js the rotate/scale pivot IS the object's local origin. So "set the pivot to X" = RE-ORIGIN
 * the object: translate its geometry (mesh) or shift its children (group) so X sits at the origin, then
 * move the object to keep it visually put. That gives the full pivot-ALIGNMENT feature — Center(Mass) /
 * Bottom / Top / World-Origin / Reset — with NO changes to the forge's gizmo (which stays Fable's core).
 * After a re-origin the existing G/R/S gizmo already rotates/scales around the new pivot (Hinge Test).
 *
 * Self-contained: hooks window.__forge (selected/scene/camera/editRoot); mounts its own 🎯 panel + a
 * DOM-projected pivot visualizer; one <script> tag in the forge. P2+ (gold Axis-Mode gizmo, persistence,
 * active-component pivot) need the gizmo/sync core → coordinate with Fable.
 *
 *   PivotAxis.mount()  ->  { setPivotMode, worldOrigin, toggleViz, teardown }   (idempotent, self-mounts)
 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    root.PivotAxis = { mount: function () { return null; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.PivotAxis;
    return;
  }
  function F() { return root.__forge || null; }
  function sel() { var f = F(); return f ? f.selected : null; }
  function V3(x, y, z) { var f = F(); if (!f) return null; var v = f.camera.position.clone(); v.set(x || 0, y || 0, z || 0); return v; }
  function toast(m) { try { (root.__forgeToast || function () {})(m); } catch (e) {} }

  // object-LOCAL bounding box → {min,max,center} in the object's own frame (no THREE.Box3 needed).
  function localBox(obj) {
    var min = V3(Infinity, Infinity, Infinity), max = V3(-Infinity, -Infinity, -Infinity), any = false;
    function eat(p) { any = true; min.x = Math.min(min.x, p.x); min.y = Math.min(min.y, p.y); min.z = Math.min(min.z, p.z); max.x = Math.max(max.x, p.x); max.y = Math.max(max.y, p.y); max.z = Math.max(max.z, p.z); }
    if (obj.isMesh && obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      var bb = obj.geometry.boundingBox; if (bb) { eat(bb.min); eat(bb.max); }
    } else {
      // group: transform each descendant mesh's 8 local corners into THIS object's local frame
      try { obj.updateWorldMatrix(true, true); } catch (e) {}
      var inv = obj.matrixWorld.clone().invert();
      obj.traverse(function (m) {
        if (!m.isMesh || !m.geometry) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        var b = m.geometry.boundingBox; if (!b) return;
        for (var i = 0; i < 8; i++) {
          var c = V3((i & 1) ? b.max.x : b.min.x, (i & 2) ? b.max.y : b.min.y, (i & 4) ? b.max.z : b.min.z);
          c.applyMatrix4(m.matrixWorld).applyMatrix4(inv);   // → object-local
          eat(c);
        }
      });
    }
    if (!any) { var z = V3(0, 0, 0); return { min: z, max: z.clone(), center: z.clone() }; }
    return { min: min, max: max, center: min.clone().add(max).multiplyScalar(0.5) };
  }

  // true center of mass (vertex average) for a mesh; falls back to bbox center for groups.
  function centerOfMass(obj) {
    if (obj.isMesh && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position) {
      var pos = obj.geometry.attributes.position, n = pos.count, sx = 0, sy = 0, sz = 0;
      for (var i = 0; i < n; i++) { sx += pos.getX(i); sy += pos.getY(i); sz += pos.getZ(i); }
      if (n) return V3(sx / n, sy / n, sz / n);
    }
    return localBox(obj).center;
  }

  // move the object's ORIGIN (=pivot) to localPivot, keeping the object visually fixed in the world.
  function setPivot(obj, localPivot) {
    if (!obj || !localPivot) return false;
    var q = obj.quaternion, s = obj.scale;
    if (obj.isMesh && obj.geometry) {
      obj.geometry.translate(-localPivot.x, -localPivot.y, -localPivot.z);
      if (obj.geometry.computeBoundingBox) obj.geometry.computeBoundingBox();
      if (obj.geometry.computeBoundingSphere) obj.geometry.computeBoundingSphere();
    } else {
      (obj.children || []).forEach(function (ch) { if (ch.position && ch.isObject3D) ch.position.sub(localPivot); });
    }
    // compensate: shift the object by localPivot mapped through its own rotation+scale
    obj.position.add(localPivot.clone().multiply(s).applyQuaternion(q));
    obj.updateMatrixWorld && obj.updateMatrixWorld(true);
    return true;
  }

  function align(mode) {
    var o = sel(); if (!o) { toast('select an object first'); return; }
    var b = localBox(o), c = b.center, p;
    if (mode === 'mass') p = centerOfMass(o);
    else if (mode === 'center') p = c;
    else if (mode === 'bottom') p = V3(c.x, b.min.y, c.z);
    else if (mode === 'top') p = V3(c.x, b.max.y, c.z);
    else p = c;
    setPivot(o, p);
    var f = F(); if (f && f.select) f.select(o);   // re-attach the gizmo at the new origin
    toast('🎯 pivot → ' + mode + ' (rotate/scale now turns from here)');
  }
  function worldOrigin() {
    var o = sel(); if (!o) { toast('select an object first'); return; }
    try { var target = (o.parent && o.parent.worldToLocal) ? o.parent.worldToLocal(V3(0, 0, 0)) : V3(0, 0, 0); o.position.copy(target); o.updateMatrixWorld && o.updateMatrixWorld(true); } catch (e) {}
    var f = F(); if (f && f.select) f.select(o);
    toast('🎯 moved to world origin (0,0,0)');
  }

  // ── DOM-projected pivot visualizer (no THREE geometry needed) ──
  var vizOn = false, vizEls = null, vizTimer = null;
  function ensureViz() {
    if (vizEls) return;
    var wrap = document.createElement('div'); wrap.id = 'pivot-viz'; wrap.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:59';
    wrap.innerHTML = '<svg id="pv-svg" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible"><line id="pv-line" stroke="#f5b301" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.85"/></svg>'
      + '<div id="pv-pivot" style="position:absolute;width:16px;height:16px;margin:-8px 0 0 -8px;border:2px solid #f5b301;border-radius:50%;box-shadow:0 0 8px #f5b301;display:none"><div style="position:absolute;inset:6px;background:#f5b301;border-radius:50%"></div></div>'
      + '<div id="pv-center" style="position:absolute;width:8px;height:8px;margin:-4px 0 0 -4px;background:#58e6ff;border-radius:50%;opacity:.8;display:none"></div>';
    document.body.appendChild(wrap);
    vizEls = { wrap: wrap, pivot: wrap.querySelector('#pv-pivot'), center: wrap.querySelector('#pv-center'), line: wrap.querySelector('#pv-line') };
  }
  function project(worldV) {
    var f = F(); if (!f) return null; var v = worldV.clone().project(f.camera);
    if (v.z > 1) return null;   // behind camera
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }
  function vizTick() {
    if (!vizOn || !vizEls) return;
    var o = sel();
    if (!o) { vizEls.pivot.style.display = vizEls.center.style.display = 'none'; vizEls.line.setAttribute('opacity', '0'); return; }
    var pv = V3(0, 0, 0); o.getWorldPosition(pv);              // pivot = object origin
    var cb = localBox(o).center.clone().applyMatrix4(o.matrixWorld);   // visual center in world
    var ps = project(pv), cs = project(cb);
    if (ps) { vizEls.pivot.style.display = 'block'; vizEls.pivot.style.left = ps.x + 'px'; vizEls.pivot.style.top = ps.y + 'px'; } else vizEls.pivot.style.display = 'none';
    if (cs) { vizEls.center.style.display = 'block'; vizEls.center.style.left = cs.x + 'px'; vizEls.center.style.top = cs.y + 'px'; } else vizEls.center.style.display = 'none';
    if (ps && cs) { vizEls.line.setAttribute('x1', ps.x); vizEls.line.setAttribute('y1', ps.y); vizEls.line.setAttribute('x2', cs.x); vizEls.line.setAttribute('y2', cs.y); vizEls.line.setAttribute('opacity', '0.85'); }
    else vizEls.line.setAttribute('opacity', '0');
  }
  function toggleViz(on) {
    vizOn = (on == null) ? !vizOn : !!on;
    if (vizOn) { ensureViz(); vizEls.wrap.style.display = 'block'; if (!vizTimer) vizTimer = setInterval(vizTick, 33); }
    else { if (vizEls) vizEls.wrap.style.display = 'none'; if (vizTimer) { clearInterval(vizTimer); vizTimer = null; } }
    var btn = document.getElementById('pa-viz'); if (btn) { btn.style.color = vizOn ? '#f5b301' : '#c9d1d9'; btn.textContent = vizOn ? '👁 pivot: on' : '👁 pivot: off'; }
    return vizOn;
  }

  function injectCSS() {
    if (document.getElementById('pa-css')) return;
    var s = document.createElement('style'); s.id = 'pa-css';
    s.textContent = '#pivot-axis{position:fixed;left:12px;top:120px;z-index:61;width:180px;background:#12171fF2;border:1px solid #2b3444;border-radius:10px;padding:9px;font:12px system-ui;color:#d7dde6;box-shadow:0 8px 26px #0009}'
      + '#pivot-axis h4{margin:0 0 7px;font-size:11px;letter-spacing:1px;color:#8b949e;text-transform:uppercase}'
      + '#pivot-axis .g{display:grid;grid-template-columns:1fr 1fr;gap:5px}'
      + '#pivot-axis button{background:#0b0f18;border:1px solid #2b3444;border-radius:7px;padding:7px 6px;color:#d7dde6;cursor:pointer;font:11px system-ui}'
      + '#pivot-axis button:hover{background:#1f6feb33;border-color:#58a6ff}'
      + '#pivot-axis .full{grid-column:1/-1}';
    document.head.appendChild(s);
  }

  var _ret = 0;
  function mount() {
    if (root.__pivotAxis) return root.__pivotAxis;
    if (!F()) { if (_ret++ < 60) return setTimeout(mount, 500) && null; return null; }   // wait for the forge
    injectCSS();
    var el = document.createElement('div'); el.id = 'pivot-axis'; el.className = 'scape-ui';
    el.innerHTML = '<h4>🎯 Pivot</h4><div class="g">'
      + '<button data-a="mass">Center (Mass)</button><button data-a="bottom">Bottom</button>'
      + '<button data-a="top">Top</button><button data-a="center">BBox Center</button>'
      + '<button class="full" data-a="worldorigin">Move to World Origin</button>'
      + '<button class="full" id="pa-viz">👁 pivot: off</button>'
      + '</div><div style="margin-top:6px;font-size:10px;color:#6e7681">Sets where G/R/S turn from — object stays put. (P1: alignment; gold-gizmo drag = P2)</div>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null; if (!b) return;
      if (b.id === 'pa-viz') { toggleViz(); return; }
      var a = b.getAttribute('data-a'); if (a === 'worldorigin') worldOrigin(); else if (a) align(a);
    });
    var api = { align: align, worldOrigin: worldOrigin, setPivot: setPivot, centerOfMass: centerOfMass, localBox: localBox, toggleViz: toggleViz,
      teardown: function () { try { el.remove(); if (vizEls) vizEls.wrap.remove(); if (vizTimer) clearInterval(vizTimer); } catch (e) {} root.__pivotAxis = null; } };
    root.__pivotAxis = api;
    return api;
  }

  root.PivotAxis = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PivotAxis;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 400); });
  else setTimeout(mount, 400);
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/pivot-axis.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
  assert.strictEqual(module.exports.mount(), null, 'headless (no document) → null, no throw');
  console.log('pivot-axis self-test: 2/2 OK');
}
