/* ui-edit-mode.js — the ★ R&D edit layer (drop-in, no dependencies).
 *
 * Add to any page with:
 *   <link rel="stylesheet" href="/css/ui-edit-mode.css">
 *   <script src="/js/ui-edit-mode.js"></script>
 *
 * A small ☆ button (top-right) toggles EDIT MODE. When on, every label-like
 * element (buttons, headings, labels, panel titles, nav links, [data-ui-edit])
 * grows a small ★ badge; click the ★ to edit that element's text inline.
 * Edits persist BOTH to localStorage (per browser) and to the team-shared
 * /api/ui-edits store (per page), so the whole crew iterates the UI together
 * and it survives reload. Ctrl+Shift+E toggles too.
 *
 * Stable identity: put data-ui-edit="a-name" on an element you edit often;
 * otherwise identity falls back to #id then tag:nth-child.
 */
(function () {
  if (window.__UI_EDIT_MODE__) return;
  window.__UI_EDIT_MODE__ = true;

  var KEY = 'ui-edit:' + location.pathname;
  var PAGE = (location.pathname.length > 1 ? location.pathname.replace(/\/+$/, '') : location.pathname);
  var SELECTOR = '[data-ui-edit],button,h1,h2,h3,h4,h5,h6,label,.panel-title,.card-title,.nav-link,[data-label],legend,th';

  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }

  // ── team-shared store sync (graceful: local works even if the API is absent) ──
  function syncToShared(k, v) {
    try {
      var edits = {}; edits[k] = v;
      fetch('/api/ui-edits', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page: PAGE, edits: edits }) }).catch(function () {});
    } catch (e) {}
  }
  function applyShared() {
    try {
      fetch('/api/ui-edits' + PAGE).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.edits) return;
        var local = load();
        var changed = false;
        for (var k in j.edits) { if (local[k] == null) { local[k] = j.edits[k]; changed = true; } }
        if (changed) save(local);
        applySaved();
      }).catch(function () { applySaved(); });
    } catch (e) { applySaved(); }
  }

  function candidates() {
    return Array.prototype.slice.call(document.querySelectorAll(SELECTOR)).filter(function (el) {
      var t = (el.textContent || '').trim();
      if (!t) return false;
      if (el.closest('.ui-edit-star')) return false;
      if (el.tagName === 'BUTTON' && el.querySelector('input,textarea,select')) return false;
      return true;
    });
  }

  function pathOf(el) {
    if (el.getAttribute('data-ui-edit')) return el.getAttribute('data-ui-edit');
    if (el.id) return '#' + el.id;
    var parent = el.parentElement;
    var idx = parent ? Array.prototype.indexOf.call(parent.children, el) : 0;
    return el.tagName.toLowerCase() + ':' + (idx + 1);
  }

  function badge(el) {
    if (el.__uiStar) return;
    var star = document.createElement('span');
    star.className = 'ui-edit-star';
    star.setAttribute('data-ui-star', '1');
    star.title = 'edit this text';
    star.textContent = '★';
    star.addEventListener('mousedown', function (ev) { ev.stopPropagation(); ev.preventDefault(); });
    star.addEventListener('click', function (ev) { ev.stopPropagation(); ev.preventDefault(); edit(el); });
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.appendChild(star);
    el.__uiStar = star;
  }

  function edit(el) {
    if (el.__uiEditing) return;
    el.__uiEditing = true;
    el.contentEditable = 'true';
    el.classList.add('ui-editing');
    el.focus();
    try {
      var r = document.createRange(); r.selectNodeContents(el);
      var s = getSelection(); s.removeAllRanges(); s.addRange(r);
    } catch (e) {}
    function done(commit) {
      el.contentEditable = 'false';
      el.classList.remove('ui-editing');
      el.__uiEditing = false;
      if (commit) {
        var txt = el.textContent.replace(/\s+/g, ' ').trim();
        var d = load();
        d[pathOf(el)] = txt;
        save(d);
        syncToShared(pathOf(el), txt);
      }
    }
    el.addEventListener('blur', function () { done(true); }, { once: true });
    el.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); el.blur(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); done(false); el.blur(); }
    });
  }

  function applySaved() {
    var d = load();
    candidates().forEach(function (el) {
      var p = pathOf(el);
      if (d[p] != null) el.textContent = d[p];
    });
  }

  var ON = false;
  var tgl = document.createElement('button');
  tgl.type = 'button';
  tgl.className = 'ui-edit-toggle';
  tgl.title = 'toggle UI edit mode (Ctrl+Shift+E)';
  tgl.textContent = '☆';
  function toggle() {
    ON = !ON;
    document.body.classList.toggle('ui-edit-on', ON);
    tgl.textContent = ON ? '★' : '☆';
    tgl.classList.toggle('ui-edit-active', ON);
    if (ON) candidates().forEach(badge);
  }
  tgl.addEventListener('click', toggle);
  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey && ev.shiftKey && (ev.key === 'E' || ev.key === 'e')) { ev.preventDefault(); toggle(); }
  });

  function boot() {
    if (!document.body) { setTimeout(boot, 50); return; }
    document.body.appendChild(tgl);
    applyShared();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
