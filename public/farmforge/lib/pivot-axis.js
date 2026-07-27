/* pivot-axis.js — Forge Pivot & Transformation System, P1 (rnd/FORGE-PIVOT-AXIS.md).
 *
 * In three.js the rotate/scale pivot IS the object's local origin. So "set the pivot to X" = RE-ORIGIN
 * the object: translate its geometry (mesh) / shift its children (group) so X sits at the origin, then
 * move the object to stay visually put. Full pivot control with NO changes to the forge gizmo (Fable's
 * core): alignment snaps (Center-Mass/Bottom/Top/World-Origin) + a MANUAL grab-and-lock pivot handle you
 * drag in the viewport. After a lock the existing G/R/S gizmo rotates/scales around the new pivot.
 *
 * Self-contained: injects a 🎯 toggle into the top toolbar (by the edit modes), a collapsible panel, and
 * a draggable pivot handle; hooks window.__forge only. One <script> tag. P2 = the gold gizmo (needs Fable).
 *
 *   PivotAxis.mount()  ->  { align, worldOrigin, setPivot, togglePivotMode, lockPivot, teardown }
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

  // ── pivot math (verified: world-position-preserving re-origin) ──
  function localBox(obj) {
    var min = V3(Infinity, Infinity, Infinity), max = V3(-Infinity, -Infinity, -Infinity), any = false;
    function eat(p) { any = true; min.x = Math.min(min.x, p.x); min.y = Math.min(min.y, p.y); min.z = Math.min(min.z, p.z); max.x = Math.max(max.x, p.x); max.y = Math.max(max.y, p.y); max.z = Math.max(max.z, p.z); }
    if (obj.isMesh && obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      var bb = obj.geometry.boundingBox; if (bb) { eat(bb.min); eat(bb.max); }
    } else {
      try { obj.updateWorldMatrix(true, true); } catch (e) {}
      var inv = obj.matrixWorld.clone().invert();
      obj.traverse(function (m) {
        if (!m.isMesh || !m.geometry) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        var b = m.geometry.boundingBox; if (!b) return;
        for (var i = 0; i < 8; i++) { var c = V3((i & 1) ? b.max.x : b.min.x, (i & 2) ? b.max.y : b.min.y, (i & 4) ? b.max.z : b.min.z); c.applyMatrix4(m.matrixWorld).applyMatrix4(inv); eat(c); }
      });
    }
    if (!any) { var z = V3(0, 0, 0); return { min: z, max: z.clone(), center: z.clone() }; }
    return { min: min, max: max, center: min.clone().add(max).multiplyScalar(0.5) };
  }
  function centerOfMass(obj) {
    if (obj.isMesh && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position) {
      var pos = obj.geometry.attributes.position, n = pos.count, sx = 0, sy = 0, sz = 0;
      for (var i = 0; i < n; i++) { sx += pos.getX(i); sy += pos.getY(i); sz += pos.getZ(i); }
      if (n) return V3(sx / n, sy / n, sz / n);
    }
    return localBox(obj).center;
  }
  function setPivot(obj, localPivot) {
    if (!obj || !localPivot) return false;
    var q = obj.quaternion, s = obj.scale;
    if (obj.isMesh && obj.geometry) {
      obj.geometry.translate(-localPivot.x, -localPivot.y, -localPivot.z);
      if (obj.geometry.computeBoundingBox) obj.geometry.computeBoundingBox();
      if (obj.geometry.computeBoundingSphere) obj.geometry.computeBoundingSphere();
    } else { (obj.children || []).forEach(function (ch) { if (ch.position && ch.isObject3D) ch.position.sub(localPivot); }); }
    obj.position.add(localPivot.clone().multiply(s).applyQuaternion(q));
    obj.updateMatrixWorld && obj.updateMatrixWorld(true);
    return true;
  }
  function originWorld(obj) { var p = V3(0, 0, 0); obj.getWorldPosition(p); return p; }

  // ── Active-Component pivot: Alt-click the object → snap the pivot to the nearest vertex ──
  // Manual ray→triangle (Möller–Trumbore) so we need no THREE.Raycaster (module-scoped in the forge).
  var RAY_TRI_CAP = 200000;   // skip active-snap on pathologically dense meshes (a click, not a loop)
  function rayTri(o, d, a, b, c) {
    var e1 = b.clone().sub(a), e2 = c.clone().sub(a), pv = d.clone().cross(e2), det = e1.dot(pv);
    if (det > -1e-9 && det < 1e-9) return null;
    var inv = 1 / det, tv = o.clone().sub(a), u = tv.dot(pv) * inv; if (u < 0 || u > 1) return null;
    var qv = tv.cross(e1), v = d.dot(qv) * inv; if (v < 0 || u + v > 1) return null;
    var t = e2.dot(qv) * inv; return t > 1e-6 ? t : null;
  }
  function activeSnap(mesh, cx, cy) {
    var f = F(); if (!f || !mesh.isMesh || !mesh.geometry) return null;
    var cam = f.camera, ndcX = (cx / innerWidth) * 2 - 1, ndcY = -(cy / innerHeight) * 2 + 1;
    var oW = cam.position.clone(), dW = V3(ndcX, ndcY, 0.5).unproject(cam).sub(oW).normalize();
    mesh.updateWorldMatrix(true, false); var invM = mesh.matrixWorld.clone().invert();
    var oL = oW.clone().applyMatrix4(invM), dL = oW.clone().add(dW).applyMatrix4(invM).sub(oL).normalize();
    var pos = mesh.geometry.attributes.position, idx = mesh.geometry.index, count = idx ? idx.count : pos.count;
    if (count > RAY_TRI_CAP) return null;
    var a = V3(), b = V3(), c = V3(), best = Infinity, hit = null, vtx = null;
    for (var i = 0; i + 2 < count; i += 3) {
      var ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
      a.set(pos.getX(ia), pos.getY(ia), pos.getZ(ia)); b.set(pos.getX(ib), pos.getY(ib), pos.getZ(ib)); c.set(pos.getX(ic), pos.getY(ic), pos.getZ(ic));
      var t = rayTri(oL, dL, a, b, c);
      if (t != null && t < best) { best = t; hit = oL.clone().add(dL.clone().multiplyScalar(t)); var da = a.distanceTo(hit), db = b.distanceTo(hit), dc = c.distanceTo(hit); vtx = (da <= db && da <= dc) ? a.clone() : (db <= dc ? b.clone() : c.clone()); }
    }
    if (!vtx) return null;
    return vtx.applyMatrix4(mesh.matrixWorld);   // nearest hit vertex in world space
  }

  // ── state ──
  var pivotMode = false, tempPivot = null, dragging = false;

  function align(mode) {
    var o = sel(); if (!o) { toast('select an object first'); return; }
    var b = localBox(o), c = b.center, p;
    if (mode === 'mass') p = centerOfMass(o);
    else if (mode === 'bottom') p = V3(c.x, b.min.y, c.z);
    else if (mode === 'top') p = V3(c.x, b.max.y, c.z);
    else p = c;
    setPivot(o, p); reattach(o); tempPivot = originWorld(o);
    toast('🎯 pivot → ' + mode);
  }
  function worldOrigin() {
    var o = sel(); if (!o) { toast('select an object first'); return; }
    try { o.position.copy((o.parent && o.parent.worldToLocal) ? o.parent.worldToLocal(V3(0, 0, 0)) : V3(0, 0, 0)); o.updateMatrixWorld && o.updateMatrixWorld(true); } catch (e) {}
    reattach(o); tempPivot = originWorld(o); toast('🎯 moved to world origin');
  }
  function reattach(o) { var f = F(); if (f && f.select) try { f.select(o); } catch (e) {} }

  // ── Center System (bd bleevr) — WORLD-space recenter of the selected object onto the grid.
  // localBox()/align() work in OBJECT-local space and move the PIVOT; this instead moves the object so
  // its GEOMETRY sits at the scene center. Uses per-mesh world centers so one stray far-flung part (e.g.
  // a mesh with an unapplied Blender transform) can't drag the whole model off — the median ignores it.
  function meshWorldData(obj) {
    var centers = [], wmin = V3(Infinity, Infinity, Infinity), wmax = V3(-Infinity, -Infinity, -Infinity), any = false;
    try { obj.updateWorldMatrix(true, true); } catch (e) {}
    obj.traverse(function (m) {
      if (!m.isMesh || !m.geometry) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      var b = m.geometry.boundingBox; if (!b) return;
      var cmin = V3(Infinity, Infinity, Infinity), cmax = V3(-Infinity, -Infinity, -Infinity);
      for (var i = 0; i < 8; i++) {
        var c = V3((i & 1) ? b.max.x : b.min.x, (i & 2) ? b.max.y : b.min.y, (i & 4) ? b.max.z : b.min.z); c.applyMatrix4(m.matrixWorld);
        any = true;
        wmin.x = Math.min(wmin.x, c.x); wmin.y = Math.min(wmin.y, c.y); wmin.z = Math.min(wmin.z, c.z);
        wmax.x = Math.max(wmax.x, c.x); wmax.y = Math.max(wmax.y, c.y); wmax.z = Math.max(wmax.z, c.z);
        cmin.x = Math.min(cmin.x, c.x); cmin.y = Math.min(cmin.y, c.y); cmin.z = Math.min(cmin.z, c.z);
        cmax.x = Math.max(cmax.x, c.x); cmax.y = Math.max(cmax.y, c.y); cmax.z = Math.max(cmax.z, c.z);
      }
      centers.push(V3((cmin.x + cmax.x) / 2, (cmin.y + cmax.y) / 2, (cmin.z + cmax.z) / 2));
    });
    if (!any) { var z = V3(0, 0, 0); return { centers: [], min: z, max: z.clone(), bboxCenter: z.clone(), minY: 0 }; }
    return { centers: centers, min: wmin, max: wmax, bboxCenter: V3((wmin.x + wmax.x) / 2, (wmin.y + wmax.y) / 2, (wmin.z + wmax.z) / 2), minY: wmin.y };
  }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }); var m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function robustCenterXZ(d) { if (d.centers.length >= 3) return { x: median(d.centers.map(function (c) { return c.x; })), z: median(d.centers.map(function (c) { return c.z; })) }; return { x: d.bboxCenter.x, z: d.bboxCenter.z }; }
  function offsetFromOrigin(obj) { var d = meshWorldData(obj); return Math.hypot(d.bboxCenter.x, d.bboxCenter.z); }
  function centerToGrid(robust) {
    var o = sel(); if (!o) { toast('select an object first'); return; }
    var d = meshWorldData(o); if (!d.centers.length) { toast('nothing to center'); return; }
    var cx, cz; if (robust) { var r = robustCenterXZ(d); cx = r.x; cz = r.z; } else { cx = d.bboxCenter.x; cz = d.bboxCenter.z; }
    // editRoot sits at world origin (identity), so a world delta applies directly to o.position:
    // X/Z centered on origin, bottom dropped to the grid (y=0).
    if (isFinite(cx)) { try { o.position.x -= cx; o.position.z -= cz; o.position.y -= d.minY; o.updateMatrixWorld && o.updateMatrixWorld(true); } catch (e) {} }
    reattach(o); refreshOffset();
    toast('⊕ centered on grid' + (robust ? ' (outlier-safe)' : ''));
  }
  function refreshOffset() {
    var el = document.getElementById('pa-offset'); if (!el) return;
    var o = sel(); if (!o) { el.textContent = 'select an object to check its offset'; el.style.color = '#6e7681'; return; }
    var off = offsetFromOrigin(o);
    el.textContent = 'offset from center: ' + off.toFixed(1) + 'u' + (off < 0.5 ? ' ✓ centered' : '');
    el.style.color = off < 0.5 ? '#3fb950' : (off < 10 ? '#d7dde6' : '#f5b301');
  }

  // lock: re-origin the object so its pivot sits at the dragged tempPivot (world) point
  function lockPivot() {
    var o = sel(); if (!o) { toast('select an object first'); return; }
    if (!tempPivot) tempPivot = originWorld(o);
    try { var localP = o.worldToLocal(tempPivot.clone()); setPivot(o, localP); reattach(o); tempPivot = originWorld(o); toast('🔒 pivot locked — G/R/S now turn from here'); }
    catch (e) { toast('lock failed'); }
  }

  function togglePivotMode(on) {
    pivotMode = (on == null) ? !pivotMode : !!on;
    var o = sel();
    if (pivotMode) { ensureViz(); vizEls.wrap.style.display = 'block'; if (!vizTimer) vizTimer = setInterval(vizTick, 33); tempPivot = o ? originWorld(o) : V3(0, 0, 0); openPanel(true); }
    else { dragging = false; restoreControls(); if (vizEls) vizEls.wrap.style.display = 'none'; if (vizTimer) { clearInterval(vizTimer); vizTimer = null; } }
    var tb = document.getElementById('pa-topbtn'); if (tb) tb.classList.toggle('active', pivotMode);
    var hint = document.getElementById('pa-drag-hint'); if (hint) hint.style.display = pivotMode ? 'block' : 'none';
    return pivotMode;
  }

  // ── viewport pivot handle (drag on a camera-facing plane through the pivot) ──
  var vizEls = null, vizTimer = null, _ctlWas = null;
  function disableControls() { var f = F(); if (f && f.controls && _ctlWas == null) { _ctlWas = f.controls.enabled; f.controls.enabled = false; } }
  function restoreControls() { var f = F(); if (f && f.controls && _ctlWas != null) { f.controls.enabled = _ctlWas; _ctlWas = null; } }
  function screenToPlane(cx, cy) {
    var f = F(); if (!f || !tempPivot) return null; var cam = f.camera;
    var ndcX = (cx / innerWidth) * 2 - 1, ndcY = -(cy / innerHeight) * 2 + 1;
    var origin = cam.position.clone(), far = V3(ndcX, ndcY, 0.5).unproject(cam), dir = far.sub(origin).normalize();
    var n = V3(0, 0, 0); cam.getWorldDirection(n);
    var denom = dir.dot(n); if (Math.abs(denom) < 1e-6) return null;
    var t = tempPivot.clone().sub(origin).dot(n) / denom; if (t <= 0) return null;
    return origin.add(dir.multiplyScalar(t));
  }
  function ensureViz() {
    if (vizEls) return;
    var wrap = document.createElement('div'); wrap.id = 'pivot-viz'; wrap.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:59';
    wrap.innerHTML = '<svg id="pv-svg" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible"><line id="pv-line" stroke="#f5b301" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.85"/></svg>'
      + '<div id="pv-pivot" title="drag to move the pivot" style="position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border:2px solid #f5b301;border-radius:50%;box-shadow:0 0 10px #f5b301;pointer-events:auto;cursor:grab;display:none"><div style="position:absolute;inset:7px;background:#f5b301;border-radius:50%"></div></div>'
      + '<div id="pv-center" style="position:absolute;width:8px;height:8px;margin:-4px 0 0 -4px;background:#58e6ff;border-radius:50%;opacity:.8;display:none"></div>';
    document.body.appendChild(wrap);
    vizEls = { wrap: wrap, pivot: wrap.querySelector('#pv-pivot'), center: wrap.querySelector('#pv-center'), line: wrap.querySelector('#pv-line') };
    // drag the pivot handle
    vizEls.pivot.addEventListener('pointerdown', function (e) { if (!pivotMode) return; e.preventDefault(); e.stopPropagation(); dragging = true; disableControls(); vizEls.pivot.style.cursor = 'grabbing'; try { vizEls.pivot.setPointerCapture(e.pointerId); } catch (_) {} });
    window.addEventListener('pointermove', function (e) { if (!dragging) return; var p = screenToPlane(e.clientX, e.clientY); if (p) tempPivot = p; });
    window.addEventListener('pointerup', function () { if (!dragging) return; dragging = false; restoreControls(); if (vizEls) vizEls.pivot.style.cursor = 'grab'; });
    // Alt-click the object → snap the pivot to the nearest vertex (active-component)
    window.addEventListener('pointerdown', function (e) {
      if (!pivotMode || !e.altKey) return;
      var o = sel(); if (!o || !o.isMesh) return;
      var w = activeSnap(o, e.clientX, e.clientY);
      if (w) { e.preventDefault(); e.stopPropagation(); tempPivot = w; toast('🎯 snapped to nearest vertex — Lock to apply'); }
    }, true);
  }
  function project(worldV) { var f = F(); if (!f) return null; var v = worldV.clone().project(f.camera); if (v.z > 1) return null; return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; }
  function vizTick() {
    if (!vizEls) return; var o = sel();
    if (!o) { vizEls.pivot.style.display = vizEls.center.style.display = 'none'; vizEls.line.setAttribute('opacity', '0'); return; }
    if (!dragging && !pivotMode) tempPivot = originWorld(o);   // when not editing, the handle tracks the real pivot
    var pv = pivotMode && tempPivot ? tempPivot : originWorld(o);
    var cb = localBox(o).center.clone().applyMatrix4(o.matrixWorld);
    var ps = project(pv), cs = project(cb);
    if (ps) { vizEls.pivot.style.display = 'block'; vizEls.pivot.style.left = ps.x + 'px'; vizEls.pivot.style.top = ps.y + 'px'; } else vizEls.pivot.style.display = 'none';
    if (cs) { vizEls.center.style.display = 'block'; vizEls.center.style.left = cs.x + 'px'; vizEls.center.style.top = cs.y + 'px'; } else vizEls.center.style.display = 'none';
    if (ps && cs) { vizEls.line.setAttribute('x1', ps.x); vizEls.line.setAttribute('y1', ps.y); vizEls.line.setAttribute('x2', cs.x); vizEls.line.setAttribute('y2', cs.y); vizEls.line.setAttribute('opacity', '0.85'); } else vizEls.line.setAttribute('opacity', '0');
  }

  // ── UI: collapsible panel + top-bar toggle by the edit modes ──
  function openPanel(on) { var b = document.getElementById('pa-body'), h = document.getElementById('pa-head'); if (!b) return; var open = (on == null) ? (b.style.display === 'none') : !!on; b.style.display = open ? '' : 'none'; if (h) h.textContent = (open ? '▾' : '▸') + ' 🎯 Pivot'; if (open) try { refreshOffset(); } catch (e) {} }
  function injectCSS() {
    if (document.getElementById('pa-css')) return; var s = document.createElement('style'); s.id = 'pa-css';
    s.textContent = '#pivot-axis{position:static;width:auto;background:transparent;border:0;border-radius:0;padding:0;font:12px system-ui;color:#d7dde6;box-shadow:none}'
      + '#pa-head{cursor:pointer;font-size:11px;letter-spacing:1px;color:#8b949e;text-transform:uppercase;user-select:none;margin-bottom:6px}'
      + '#pivot-axis .g{display:grid;grid-template-columns:1fr 1fr;gap:5px}'
      + '#pivot-axis button{background:#0b0f18;border:1px solid #2b3444;border-radius:7px;padding:7px 6px;color:#d7dde6;cursor:pointer;font:11px system-ui}'
      + '#pivot-axis button:hover{background:#1f6feb33;border-color:#58a6ff}#pivot-axis .full{grid-column:1/-1}'
      + '#pa-lock{background:#3a2d05;border-color:#f5b301;color:#ffd76a;font-weight:700}'
      + '#pa-topbtn.active{background:#f5b301;color:#1a1206;border-color:#f5b301;box-shadow:0 0 10px #f5b301a0}';
    document.head.appendChild(s);
  }
  function injectTopButton() {
    if (document.getElementById('pa-topbtn')) return;
    var anchor = document.getElementById('btn-scale'); if (!anchor || !anchor.parentNode) return;
    var b = document.createElement('button'); b.id = 'pa-topbtn'; b.textContent = '🎯'; b.title = 'Pivot Mode — grab the pivot to reposition, then Lock (turns G/R/S from there)';
    b.onclick = function () { togglePivotMode(); };
    // sit just after the edit-mode buttons (Move/Rotate/Scale)
    if (anchor.nextSibling) anchor.parentNode.insertBefore(b, anchor.nextSibling); else anchor.parentNode.appendChild(b);
  }

  var _ret = 0;
  function mount() {
    if (root.__pivotAxis) return root.__pivotAxis;
    if (!F()) { if (_ret++ < 60) return setTimeout(mount, 500) && null; return null; }
    injectCSS(); injectTopButton();
    var el = document.createElement('div'); el.id = 'pivot-axis'; el.className = 'forge-tech';
    el.innerHTML = '<div id="pa-head">▾ 🎯 Pivot</div><div id="pa-body">'
      + '<div id="pa-drag-hint" style="display:none;font-size:10px;color:#f5b301;margin-bottom:6px">Drag the gold ring — or Alt-click the object to snap to a vertex — then Lock.</div>'
      + '<button id="pa-lock" class="full" style="margin-bottom:6px">🔒 Lock pivot here</button>'
      + '<div class="g"><button data-a="mass">Center (Mass)</button><button data-a="bottom">Bottom</button>'
      + '<button data-a="top">Top</button><button data-a="center">BBox Center</button>'
      + '<button class="full" data-a="worldorigin">Move to World Origin</button></div>'
      + '<div style="margin-top:8px;border-top:1px solid #232c39;padding-top:6px">'
      + '<div style="font-size:10px;color:#6e7681;text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px">Center on grid</div>'
      + '<div id="pa-offset" style="font-size:10px;color:#6e7681;margin-bottom:5px">select an object to check its offset</div>'
      + '<div class="g"><button data-a="gridrobust" title="Center X/Z on origin + drop to the grid; ignores stray far-flung parts (median of parts)">⊕ Grid (safe)</button>'
      + '<button data-a="gridall" title="Center including every part — outliers count">⊕ Grid (all)</button></div>'
      + '</div>'
      + '<div style="margin-top:6px;font-size:10px;color:#6e7681">🎯 in the top bar toggles grab-mode. Object never slides. Gold-gizmo drag = P2.</div>'
      + '</div>';
    var host = document.getElementById('pivot-host');            // 🎯 Properties > Pivot tab
    if (!host) { if (_ret++ < 60) return setTimeout(mount, 500) && null; console.warn('[pivot-axis] #pivot-host missing - not mounting'); return null; }
    host.appendChild(el);
    document.getElementById('pa-head').addEventListener('click', function () { openPanel(); });
    el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null; if (!b) return;
      if (b.id === 'pa-lock') { lockPivot(); return; }
      var a = b.getAttribute('data-a');
      if (a === 'worldorigin') worldOrigin();
      else if (a === 'gridrobust') centerToGrid(true);
      else if (a === 'gridall') centerToGrid(false);
      else if (a) align(a);
    });
    var api = { align: align, worldOrigin: worldOrigin, setPivot: setPivot, centerOfMass: centerOfMass, localBox: localBox,
      centerToGrid: centerToGrid, offsetFromOrigin: offsetFromOrigin,
      togglePivotMode: togglePivotMode, lockPivot: lockPivot, openPanel: openPanel,
      teardown: function () { try { el.remove(); if (vizEls) vizEls.wrap.remove(); if (vizTimer) clearInterval(vizTimer); var tb = document.getElementById('pa-topbtn'); if (tb) tb.remove(); } catch (e) {} root.__pivotAxis = null; } };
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
