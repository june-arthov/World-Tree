/* field-lens.js — ⚙ THE FIELD LENS (plan 05/19).
 * An organ registry + observing outliner for the dreamfield: modules register
 * themselves as "organs" (subsystems the user can inspect and command).
 * Minimal, additive, and mounted bottom-left like a ship's lens.
 *
 *   FieldLens.register({ id, icon, name, stat: () => string, verbs: [{label, run}] })
 *   FieldLens.organs() -> ['ink','notes',...]
 *   FieldLens.get(id) -> organ object
 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  var organs = [];
  var panel = null, btn = null, list = null;

  function get(id) { return organs.find(function (o) { return o.id === id; }); }
  function organsList() { return organs.map(function (o) { return o.id; }); }

  function render() {
    if (!btn) {
      btn = document.createElement('div');
      btn.id = 'field-lens-btn';
      btn.textContent = '⚙';
      btn.title = 'Field Lens — organs of the scape';
      btn.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9600;width:34px;height:34px;border-radius:50%;' +
        'background:rgba(10,16,32,.85);border:1px solid rgba(111,216,255,.45);color:#6fd8ff;font-size:16px;' +
        'display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;backdrop-filter:blur(6px);';
      btn.onclick = function () { if (panel) panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; };
      document.body.appendChild(btn);
    }
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'field-lens-panel';
      panel.style.cssText = 'position:fixed;left:54px;bottom:12px;z-index:9600;min-width:180px;max-width:260px;' +
        'background:rgba(8,12,24,.94);border:1px solid rgba(111,216,255,.45);border-radius:12px;padding:10px 12px;' +
        'font:11px ui-monospace,monospace;color:#c9d6ee;backdrop-filter:blur(8px);display:none';
      document.body.appendChild(panel);
      list = document.createElement('div');
      panel.appendChild(list);
    }
    list.innerHTML = '';
    if (!organs.length) {
      list.innerHTML = '<div style="color:#7286a8;font-size:10px">no organs registered yet</div>';
      return;
    }
    organs.forEach(function (o) {
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 0;border-top:1px solid rgba(111,216,255,.08)';
      var stat = '';
      try { stat = o.stat ? o.stat() : ''; } catch (e) { stat = ''; }
      row.innerHTML = '<span style="font-size:12px">' + (o.icon || '◆') + '</span>' +
        '<div style="flex:1"><div style="color:#eaf3ff">' + (o.name || o.id) + '</div>' +
        (stat ? '<div style="color:#7286a8;font-size:9px">' + stat + '</div>' : '') + '</div>';
      if (o.verbs) o.verbs.forEach(function (v) {
        var b = document.createElement('button');
        b.textContent = v.label || '•';
        b.title = v.label || '';
        b.style.cssText = 'background:rgba(111,216,255,.12);border:1px solid rgba(111,216,255,.4);border-radius:5px;color:#9fe8ff;font:10px ui-monospace,monospace;padding:2px 6px;cursor:pointer';
        b.onclick = function () { try { v.run(); } catch (e) {} };
        row.appendChild(b);
      });
      list.appendChild(row);
    });
  }

  function register(o) {
    if (!o || !o.id) return;
    var idx = organs.findIndex(function (x) { return x.id === o.id; });
    if (idx >= 0) organs[idx] = o; else organs.push(o);
    render();
  }

  root.FieldLens = { register: register, organs: organsList, get: get };
})(window);
