/* outliner-x.js — Blender/Unreal/C4D-class upgrades for the Forge outliner (roadmap D).
 *
 * The Forge outliner (#outliner-rows, built by rebuildOutliner) already lists the scene with type
 * icons, expand carets, 👁 visibility and dbl-click rename. This lib ADDS, without touching that
 * code (it hooks the DOM), the pro-tool layer master asked for:
 *   • RIGHT-CLICK CONTEXT MENU per row — Focus, Show/Hide, Isolate, Rename, Duplicate, Group into
 *     collection, Unparent to root, Select children, Delete (+ Show-all when something is isolated).
 *   • COMPONENT BADGES — small icons after each name showing what the object IS and CONTAINS:
 *     mesh(+count) · material · animation · children/parenting · audio · video · portal · light ·
 *     camera · bot · avatar · ui · station · id — so you read the scene at a glance like Blender.
 *
 * HOW IT STAYS SAFE (CLAUDE.md): it never edits rebuildOutliner. It (1) delegates one contextmenu
 * listener on the rows container (survives every rebuild), and (2) runs a MutationObserver that
 * re-stamps badges after each rebuild. Operations reuse the Forge's OWN handlers where possible
 * (a row's 👁 click, its name dbl-click) and window.__forge / window.deleteSel|duplicateSel|
 * frameSelected otherwise — so undo, hand-law and MP all keep working. Collections/unparent/isolate
 * use window.__forge.refreshOutliner() when the Forge exposes it (graceful no-op if absent).
 *
 *   OutlinerX.mount()  ->  { rescan, enrich, teardown }   (idempotent; self-mounts on load)
 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    root.OutlinerX = { mount: function () { return null; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.OutlinerX;
    return;
  }

  function F() { return root.__forge || null; }
  function scene() { var f = F(); return f ? f.scene : null; }
  function editRoot() { var f = F(); return f ? f.editRoot : null; }
  function findObj(uid) { var s = scene(); try { return (s && s.getObjectByProperty) ? s.getObjectByProperty('uuid', uid) : null; } catch (e) { return null; } }
  function isUnder(o, anc) { for (var p = o; p; p = p.parent) if (p === anc) return true; return false; }
  function refresh() { try { var f = F(); if (f && typeof f.refreshOutliner === 'function') f.refreshOutliner(); } catch (e) {} }
  function push(cmd) { try { var p = root.__forgePushCmd; if (p) p(cmd); } catch (e) {} }

  // ── P2 multi-select + drag state (Blender/Unreal: grab many, drag to parent/collections) ──
  var sel = new Set();     // uids in the multi-selection (on top of the Forge's own single-select)
  var lastUid = null;      // anchor for shift-range
  var dragging = null;     // {uids} while a drag is in flight
  function rowUids() { var box = document.getElementById('outliner-rows'); if (!box) return []; return [].map.call(box.querySelectorAll('.row[data-uid]'), function (r) { return r.dataset.uid; }); }
  function markSel() { var box = document.getElementById('outliner-rows'); if (!box) return; [].forEach.call(box.querySelectorAll('.row[data-uid]'), function (r) { r.classList.toggle('ox-msel', sel.has(r.dataset.uid)); }); }
  function targetsFor(uid) {   // ops act on the whole multi-selection if this row is part of it, else just this row
    if (sel.size && sel.has(uid)) { var out = []; sel.forEach(function (u) { var o = findObj(u); if (o) out.push(o); }); return out; }
    var o = findObj(uid); return o ? [o] : [];
  }

  // ── what an object CONTAINS → badge icons (title = plain words for kids + adults) ──
  function badgesFor(o) {
    var b = [], u = o.userData || {};
    var meshes = 0, hasMat = false, mats = {}, anims = (o.animations && o.animations.length) || 0;
    // shallow-ish walk (cap) to summarise a model's contents
    var n = 0;
    o.traverse && o.traverse(function (c) {
      if (n++ > 4000) return;
      if (c.isMesh) { meshes++; var m = Array.isArray(c.material) ? c.material[0] : c.material; if (m) { hasMat = true; mats[m.type || 'mat'] = 1; } }
      if (c.animations && c.animations.length) anims += c.animations.length;
    });
    if (o.isMesh && meshes === 0) meshes = 1;
    if (meshes) b.push({ i: '🧩', t: meshes + ' mesh' + (meshes > 1 ? 'es' : '') });
    if (hasMat) b.push({ i: '🎨', t: 'material: ' + Object.keys(mats).join(', ') });
    if (anims) b.push({ i: '🎞', t: anims + ' animation' + (anims > 1 ? 's' : '') });
    if (o.isLight) b.push({ i: '💡', t: 'light' });
    if (o.isCamera) b.push({ i: '🎥', t: 'camera' });
    // semantic userData badges — what this object is wired to be
    if (u.portal) b.push({ i: '🚪', t: 'portal → ' + (u.portal.to || u.portal.url || 'somewhere') });
    if (u.mediaKind === 'audio' || (u.audio && u.audio.message)) b.push({ i: '🔊', t: 'audio' });
    if (u.mediaKind === 'video' || u.video) b.push({ i: '🎬', t: 'video screen' });
    if (u.station) b.push({ i: '🛰', t: 'station: ' + u.station });
    if (u.bot || u.npc) b.push({ i: '🤖', t: 'bot / npc' });
    if (u.avatar || u.isAvatar) b.push({ i: '🧍', t: 'avatar' });
    if (u.ui || u.panel) b.push({ i: '🖥', t: 'ui panel' });
    if (u.keyRelic) b.push({ i: '🗝', t: 'key relic' });
    // structure
    var kidObjs = (o.children || []).filter(function (c) { return c && c.isObject3D; });
    if ((o.isGroup || kidObjs.length) && !o.isMesh) b.push({ i: '📁', t: kidObjs.length + ' child object' + (kidObjs.length !== 1 ? 's' : '') });
    if (o.parent && editRoot() && o.parent !== editRoot() && o.parent !== scene()) b.push({ i: '🔗', t: 'parented to ' + (o.parent.name || 'a group') });
    return b;
  }

  function enrichRow(row) {
    if (!row || row.__oxDone) return;
    var uid = row.dataset && row.dataset.uid; if (!uid) return;
    var o = findObj(uid); if (!o) return;
    row.__oxDone = true;
    row.draggable = true;                       // P2: rows are drag handles
    if (sel.has(uid)) row.classList.add('ox-msel');   // restore multi-select highlight after a rebuild
    var nm = row.querySelector('.nm'); if (!nm) return;
    // P2 colour tag — a small dot before the name, Blender-style. Persists in userData.tagColor
    // (the same per-object bag the badges read for portal/station/bot, so it survives scene save).
    var tc = o.userData && o.userData.tagColor;
    if (tc) {
      var dot = document.createElement('span'); dot.className = 'ox-tag'; dot.style.background = tc; dot.title = 'tag colour';
      row.insertBefore(dot, nm);
    }
    var wrap = document.createElement('span'); wrap.className = 'ox-badges';
    var bs = badgesFor(o);
    for (var i = 0; i < bs.length && i < 7; i++) {
      var s = document.createElement('span'); s.className = 'ox-b'; s.textContent = bs[i].i; s.title = bs[i].t;
      wrap.appendChild(s);
    }
    // insert badges right after the name (before the 👁 eye)
    if (bs.length) { if (nm.nextSibling) row.insertBefore(wrap, nm.nextSibling); else row.appendChild(wrap); }
  }

  function enrichAll() {
    var box = document.getElementById('outliner-rows'); if (!box) return;
    var rows = box.querySelectorAll('.row');
    for (var i = 0; i < rows.length; i++) enrichRow(rows[i]);
  }

  // ── the context menu ─────────────────────────────────────────────────────────
  var menuEl = null, isoSaved = null;
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }
  function menuItem(ico, label, fn, opts) {
    opts = opts || {};
    var d = document.createElement('div'); d.className = 'ox-item' + (opts.danger ? ' ox-danger' : '') + (opts.sep ? ' ox-sep' : '');
    d.innerHTML = '<span class="ox-ico">' + ico + '</span><span class="ox-lbl">' + label + '</span>';
    d.addEventListener('click', function (e) { e.stopPropagation(); closeMenu(); try { fn(); } catch (err) {} });
    return d;
  }
  // P2 colour tags — a row of preset swatches + clear, appended to the context menu. Tags live in
  // o.userData.tagColor (persists with the scene's per-object bag, like portal/station/bot do).
  var TAG_COLORS = ['#f85149', '#f0883e', '#e3b341', '#3fb950', '#58a6ff', '#a371f7', '#d2a8ff', '#8b949e'];
  function tagRow(o) {
    var frag = document.createDocumentFragment();
    var h = document.createElement('div'); h.className = 'ox-head'; h.textContent = 'Tag colour'; frag.appendChild(h);
    var wrap = document.createElement('div'); wrap.className = 'ox-tags';
    for (var i = 0; i < TAG_COLORS.length; i++) {
      (function (c) {
        var s = document.createElement('span'); s.className = 'ox-swatch'; s.style.background = c; s.title = 'tag ' + c;
        s.addEventListener('click', function (e) { e.stopPropagation(); closeMenu(); o.userData = o.userData || {}; o.userData.tagColor = c; refresh(); });
        wrap.appendChild(s);
      })(TAG_COLORS[i]);
    }
    var clr = document.createElement('span'); clr.className = 'ox-swatch ox-clear'; clr.textContent = '✕'; clr.title = 'clear tag';
    clr.addEventListener('click', function (e) { e.stopPropagation(); closeMenu(); if (o.userData) delete o.userData.tagColor; refresh(); });
    wrap.appendChild(clr);
    frag.appendChild(wrap);
    return frag;
  }
  function openMenu(x, y, row) {
    closeMenu();
    var uid = row.dataset.uid, o = findObj(uid);
    if (!o) return;
    var targets = targetsFor(uid), multi = targets.length > 1;   // act on the whole multi-selection if row is in it
    var er = editRoot(), f = F();
    var editable = er && targets.every(function (t) { return isUnder(t, er); });   // pinned presences → limited menu
    var eye = row.querySelector('.eye'), nm = row.querySelector('.nm');
    function selectEach(fn) { targets.forEach(function (t) { try { f && f.select(t); fn(); } catch (e) {} }); }
    var m = document.createElement('div'); m.className = 'ox-menu';
    if (multi) { var h = document.createElement('div'); h.className = 'ox-head'; h.textContent = targets.length + ' objects selected'; m.appendChild(h); }
    m.appendChild(menuItem('🎯', 'Focus (frame)', function () { f && f.select(o); root.frameSelected && root.frameSelected(); }));
    m.appendChild(menuItem('🚫', multi ? 'Hide all' : (o.visible ? 'Hide' : 'Show'), function () {
      if (multi) { targets.forEach(function (t) { t.visible = false; }); refresh(); }
      else if (eye) eye.click(); else { o.visible = !o.visible; refresh(); }
    }));
    if (multi) m.appendChild(menuItem('👁', 'Show selected', function () { targets.forEach(function (t) { t.visible = true; }); refresh(); }));
    m.appendChild(menuItem('🔦', 'Isolate', function () { isolate(o); }));
    if (isoSaved) m.appendChild(menuItem('🌐', 'Show all (un-isolate)', function () { unIsolate(); }));
    if (editable) {
      if (!multi) m.appendChild(menuItem('✏️', 'Rename', function () { if (nm) nm.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); }, { sep: true }));
      m.appendChild(menuItem('⧉', multi ? 'Duplicate all' : 'Duplicate', function () { selectEach(function () { root.duplicateSel && root.duplicateSel(); }); }, multi ? { sep: true } : {}));
      m.appendChild(menuItem('📁', multi ? 'Group ' + targets.length + ' into collection' : 'Group into collection', function () { groupInto(targets); sel.clear(); markSel(); }));
      if (targets.some(function (t) { return t.parent && t.parent !== er; })) m.appendChild(menuItem('⬆', 'Unparent to root', function () { targets.forEach(function (t) { unparent(t); }); sel.clear(); markSel(); }));
      if (!multi) { var kidObjs = (o.children || []).filter(function (c) { return c && c.isObject3D; }); if (kidObjs.length) m.appendChild(menuItem('🌿', 'Select first child', function () { f && f.select(kidObjs[0]); })); }
      m.appendChild(menuItem('🗑', multi ? 'Delete all' : 'Delete', function () { selectEach(function () { root.deleteSel && root.deleteSel(); }); sel.clear(); markSel(); }, { danger: true, sep: true }));
    }
    if (editable && !multi) m.appendChild(tagRow(o));   // P2 colour tag — single object only (tags name one thing)
    document.body.appendChild(m);
    // clamp to viewport
    var w = m.offsetWidth || 180, h = m.offsetHeight || 240;
    m.style.left = Math.min(x, innerWidth - w - 6) + 'px';
    m.style.top = Math.min(y, innerHeight - h - 6) + 'px';
    menuEl = m;
  }

  // ── scene-graph operations (constructor-based THREE, world-transform-safe) ──
  function groupInto(objs) {
    var er = editRoot(); if (!er || !objs.length) return;
    try {
      var G = er.constructor;                 // THREE.Group (module-private THREE reached via ctor)
      var g = new G(); g.name = 'Collection';
      if (g.userData) g.userData.kind = 'collection';
      er.add(g);
      var parents = objs.map(function (o) { return o.parent; });
      for (var i = 0; i < objs.length; i++) { if (g.attach) g.attach(objs[i]); else g.add(objs[i]); }   // attach keeps world transform
      push({
        label: 'group into collection',
        undo: function () { for (var i = 0; i < objs.length; i++) { if (parents[i]) parents[i].attach(objs[i]); } er.remove(g); refresh(); },
        redo: function () { er.add(g); for (var i = 0; i < objs.length; i++) { if (g.attach) g.attach(objs[i]); else g.add(objs[i]); } refresh(); }
      });
      var f = F(); if (f) f.select(g);
      refresh();
      root.__forgeToast && root.__forgeToast('📁 grouped into a collection — rename it in the outliner');
    } catch (e) {}
  }
  function unparent(o) {
    var er = editRoot(); if (!er) return;
    try {
      var oldParent = o.parent;
      if (er.attach) er.attach(o); else er.add(o);
      push({ label: 'unparent', undo: function () { if (oldParent) oldParent.attach(o); refresh(); }, redo: function () { if (er.attach) er.attach(o); else er.add(o); refresh(); } });
      refresh();
    } catch (e) {}
  }
  // P2 drag-reparent: move objects UNDER a target (any object — group, collection or mesh), keeping
  // world transform via attach(). Cycle-guarded by the caller (target must not be a descendant of a moved obj).
  function reparentInto(objs, target) {
    if (!target || !objs || !objs.length) return;
    try {
      var parents = objs.map(function (o) { return o.parent; });
      for (var i = 0; i < objs.length; i++) { if (objs[i] === target) continue; if (target.attach) target.attach(objs[i]); else target.add(objs[i]); }
      push({
        label: 'reparent',
        undo: function () { for (var i = 0; i < objs.length; i++) { if (parents[i]) parents[i].attach(objs[i]); } refresh(); },
        redo: function () { for (var i = 0; i < objs.length; i++) { if (target.attach) target.attach(objs[i]); else target.add(objs[i]); } refresh(); }
      });
      refresh();
      root.__forgeToast && root.__forgeToast('🔗 parented ' + objs.length + ' → ' + (target.name || 'target'));
    } catch (e) {}
  }
  function isolate(o) {
    var er = editRoot(); if (!er) return;
    try {
      if (!isoSaved) { isoSaved = []; er.children.forEach(function (c) { isoSaved.push([c, c.visible]); }); }
      er.children.forEach(function (c) { c.visible = (c === o || isUnder(o, c) || isUnder(c, o)); });
      var f = F(); if (f) f.select(o);
      refresh();
    } catch (e) {}
  }
  function unIsolate() {
    if (!isoSaved) return;
    try { isoSaved.forEach(function (p) { p[0].visible = p[1]; }); } catch (e) {}
    isoSaved = null; refresh();
  }

  // ── styles (scoped, forge dark theme) ──
  function injectCSS() {
    if (document.getElementById('ox-css')) return;
    var st = document.createElement('style'); st.id = 'ox-css';
    st.textContent =
      '.ox-badges{display:inline-flex;gap:2px;margin-left:5px;vertical-align:middle;opacity:.85}'
      + '.ox-b{font-size:9px;line-height:1;filter:saturate(.9)}'
      + '.ox-menu{position:fixed;z-index:100000;min-width:172px;background:#12171fF2;border:1px solid #2b3444;'
      + 'border-radius:9px;padding:5px;box-shadow:0 10px 34px #000b;backdrop-filter:blur(7px);font:12px/1.3 system-ui}'
      + '.ox-item{display:flex;align-items:center;gap:9px;padding:6px 9px;border-radius:6px;color:#d7dde6;cursor:pointer;white-space:nowrap}'
      + '.ox-item:hover{background:#1f6feb33;color:#fff}'
      + '.ox-item.ox-danger:hover{background:#f8514933}'
      + '.ox-item.ox-sep{margin-top:4px;border-top:1px solid #232c39;padding-top:8px}'
      + '.ox-ico{width:16px;text-align:center;font-size:13px}.ox-lbl{flex:1}'
      + '.ox-head{padding:4px 9px 6px;color:#8b949e;font-size:11px;border-bottom:1px solid #232c39;margin-bottom:3px}'
      + '#outliner-rows .row.ox-msel{background:#1f6feb2e !important;box-shadow:inset 2px 0 0 #58a6ff}'
      + '#outliner-rows .row.ox-drop{outline:1px dashed #58e6ff;outline-offset:-1px;background:#58e6ff1f}'
      + '#outliner-rows .row[draggable=true]{cursor:grab}'
      + '.ox-tag{display:inline-block;width:8px;height:8px;border-radius:50%;margin:0 6px 0 0;vertical-align:middle;flex:none}'
      + '.ox-tags{display:flex;align-items:center;gap:6px;padding:2px 9px 7px;flex-wrap:wrap}'
      + '.ox-swatch{width:18px;height:18px;border-radius:5px;cursor:pointer;border:1px solid #ffffff26;box-sizing:border-box}'
      + '.ox-swatch:hover{outline:2px solid #fff;outline-offset:1px}'
      + '.ox-swatch.ox-clear{background:#21262d;color:#8b949e;font-size:11px;line-height:16px;text-align:center;border:1px solid #2b3444}';
    document.head.appendChild(st);
  }

  var _mo = null, _ret = 0;
  function mount() {
    if (root.__outlinerX) return root.__outlinerX;
    injectCSS();
    var box = document.getElementById('outliner-rows');
    if (!box) { if (_ret++ < 60) return setTimeout(mount, 500) && null; return null; }   // forge not ready yet — retry
    // one delegated right-click for the whole (rebuilt-often) list
    box.addEventListener('contextmenu', function (e) {
      var row = e.target && e.target.closest ? e.target.closest('.row') : null;
      if (!row || !row.dataset.uid) return;
      e.preventDefault(); e.stopPropagation();
      openMenu(e.clientX, e.clientY, row);
    });
    // P2 MULTI-SELECT (capture, so it beats the Forge's own single-select row handler on modifiers)
    box.addEventListener('click', function (e) {
      var row = e.target && e.target.closest ? e.target.closest('.row') : null;
      if (!row || !row.dataset.uid) return;
      if ((e.target.closest && (e.target.closest('.eye') || e.target.closest('.caret'))) || e.target.tagName === 'INPUT') return;   // let eye/caret/rename pass through
      var uid = row.dataset.uid;
      if (e.shiftKey && lastUid) {                        // range
        e.preventDefault(); e.stopPropagation();
        var ids = rowUids(), a = ids.indexOf(lastUid), b = ids.indexOf(uid);
        if (a >= 0 && b >= 0) { sel.clear(); for (var i = Math.min(a, b); i <= Math.max(a, b); i++) sel.add(ids[i]); markSel(); }
      } else if (e.ctrlKey || e.metaKey) {                // toggle one
        e.preventDefault(); e.stopPropagation();
        if (sel.has(uid)) sel.delete(uid); else sel.add(uid);
        lastUid = uid; markSel();
      } else { sel.clear(); markSel(); lastUid = uid; }    // plain click → single (let the Forge select)
    }, true);
    // P2 DRAG-REPARENT — drag a row (or the whole multi-selection) onto another to parent; onto empty = unparent
    box.addEventListener('dragstart', function (e) {
      var row = e.target && e.target.closest ? e.target.closest('.row') : null; if (!row || !row.dataset.uid) return;
      var uid = row.dataset.uid;
      dragging = { uids: (sel.size && sel.has(uid)) ? Array.from(sel) : [uid] };
      try { e.dataTransfer.setData('text/plain', uid); e.dataTransfer.effectAllowed = 'move'; } catch (_) {}
    });
    var clearDrop = function () { [].forEach.call(box.querySelectorAll('.ox-drop'), function (r) { r.classList.remove('ox-drop'); }); };
    box.addEventListener('dragover', function (e) {
      if (!dragging) return; e.preventDefault(); try { e.dataTransfer.dropEffect = 'move'; } catch (_) {}
      clearDrop();
      var row = e.target && e.target.closest ? e.target.closest('.row') : null;
      if (row && row.dataset.uid && dragging.uids.indexOf(row.dataset.uid) < 0) row.classList.add('ox-drop');
    });
    box.addEventListener('drop', function (e) {
      if (!dragging) return; e.preventDefault(); e.stopPropagation(); clearDrop();
      var row = e.target && e.target.closest ? e.target.closest('.row') : null;
      var moved = dragging.uids.map(findObj).filter(Boolean); dragging = null;
      if (!moved.length) return;
      if (row && row.dataset.uid) {
        var tgt = findObj(row.dataset.uid);
        if (tgt && moved.indexOf(tgt) < 0 && !moved.some(function (m) { return isUnder(tgt, m); })) reparentInto(moved, tgt);   // no cycles
      } else { moved.forEach(function (m) { unparent(m); }); }   // dropped on empty → to root
      sel.clear(); markSel();
    });
    box.addEventListener('dragend', function () { dragging = null; clearDrop(); });
    // re-badge after every rebuildOutliner (it wipes innerHTML)
    _mo = new MutationObserver(function () { enrichAll(); });
    _mo.observe(box, { childList: true, subtree: true });
    // global dismiss
    document.addEventListener('click', closeMenu);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
    window.addEventListener('blur', closeMenu);
    enrichAll();
    var api = { rescan: enrichAll, enrich: enrichRow, groupInto: groupInto, isolate: isolate, unIsolate: unIsolate,
      reparentInto: reparentInto, unparent: unparent,
      select: function (uids) { sel.clear(); (uids || []).forEach(function (u) { sel.add(u); }); markSel(); },
      selection: function () { return Array.from(sel); },
      teardown: function () { try { _mo && _mo.disconnect(); } catch (e) {} closeMenu(); root.__outlinerX = null; } };
    root.__outlinerX = api;
    return api;
  }

  root.OutlinerX = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.OutlinerX;
  // self-mount (idempotent). Only does anything on a page that has #outliner-rows (the forge).
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 300); });
  else setTimeout(mount, 300);
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/lib/outliner-x.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
  assert.strictEqual(module.exports.mount(), null, 'headless (no document) → null, no throw');
  console.log('outliner-x self-test: 2/2 OK');
}
