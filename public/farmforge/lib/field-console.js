/* field-console.js — the Dreamfield settings console: a collapsible ⚙ panel of player PARAMETERS
 * for communication + rendering/visuals + identity. Generic + reusable: each page passes a list of
 * control descriptors wired to its own scene vars; the console renders them, persists to localStorage,
 * and re-applies on load. No engine assumptions — pure DOM + your get/set callbacks.
 *
 *   FieldConsole.mount({
 *     title, storageKey,
 *     sections: [ { label, controls: [
 *        { id, type:'slider', label, min, max, step, get, set, fmt },
 *        { id, type:'toggle', label, get, set },
 *        { id, type:'select', label, options:[{v,label}], get, set },
 *        { id, type:'text',   label, placeholder, get, set, maxlen },
 *        { id, type:'button', label, onClick },
 *     ] } ]
 *   })  ->  { open, close, dispose }
 *
 * Persisted controls (slider/toggle/select/text with an id) restore + fire set() on mount.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.FieldConsole = { mount: function () { return { open: function () {}, close: function () {}, dispose: function () {} }; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldConsole;
    return;
  }

  function mount(opts) {
    opts = opts || {};
    var KEY = opts.storageKey || 'dreamfield_prefs';
    var saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    function persist() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} }
    function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }

    if (document.getElementById('field-console-css')) { /* css once */ } else {
      var st = document.createElement('style'); st.id = 'field-console-css';
      st.textContent = '#fcon-gear{position:fixed;left:12px;bottom:12px;z-index:41;width:38px;height:38px;border-radius:10px;border:1px solid #2b3444;background:rgba(10,14,22,.9);color:#cfe6f2;cursor:pointer;font-size:17px;box-shadow:0 6px 18px #0008}'
        + '#fcon{position:fixed;left:12px;bottom:58px;z-index:41;width:248px;max-height:76vh;overflow:auto;background:rgba(8,12,20,.94);border:1px solid #2b3444;border-radius:13px;padding:11px 12px;font:12px system-ui;color:#cfe6f2;box-shadow:0 14px 40px #000b;backdrop-filter:blur(8px);display:none}'
        + '#fcon h4{margin:9px 0 5px;font-size:9.5px;letter-spacing:.7px;color:#5a8a9a;text-transform:uppercase}'
        + '#fcon .row{display:flex;align-items:center;gap:8px;margin:5px 0}'
        + '#fcon .row label{flex:1;font-size:11px;color:#bcd6e2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
        + '#fcon .val{font-size:10px;color:#7fb8cc;min-width:38px;text-align:right}'
        + '#fcon input[type=range]{flex:1.4;accent-color:#58a6ff;height:3px}'
        + '#fcon input[type=text]{flex:1.4;background:#0b0f18;border:1px solid #2b3444;border-radius:6px;color:#e6edf3;padding:5px 7px;font:11px system-ui}'
        + '#fcon select{flex:1.4;background:#0b0f18;border:1px solid #2b3444;border-radius:6px;color:#e6edf3;padding:4px;font:11px system-ui}'
        + '#fcon .sw{width:38px;height:20px;border-radius:11px;background:#2b3444;position:relative;cursor:pointer;flex:none;transition:background .15s}'
        + '#fcon .sw.on{background:#1f6feb}#fcon .sw::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#cfe6f2;transition:left .15s}#fcon .sw.on::after{left:20px}'
        + '#fcon .btn{width:100%;background:#0b0f18;border:1px solid #2b3444;border-radius:7px;color:#cfe6f2;padding:7px;cursor:pointer;font:11px system-ui;margin-top:4px}#fcon .btn:hover{border-color:#58a6ff}'
        + '#fcon .hd{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}#fcon .hd b{color:#8fd7e8;font-size:12px;letter-spacing:.5px}#fcon .x{cursor:pointer;color:#6e7681;padding:0 4px}';
      document.head.appendChild(st);
    }

    var panel = document.createElement('div'); panel.id = 'fcon'; panel.className = 'scape-ui hudl-panel'; panel.dataset.hudlTech = '1'; panel.style.display = 'none';   // explicit inline so the gear toggle is never inverted
    var gear = document.createElement('button'); gear.id = 'fcon-gear'; gear.textContent = '⚙'; gear.title = 'Field settings'; gear.className = 'scape-ui hudl-panel'; gear.dataset.hudlTech = '1';
    document.body.appendChild(gear); document.body.appendChild(panel);

    var html = '<div class="hd"><b>' + esc(opts.title || 'Field Console') + '</b><span class="x" id="fcon-x">✕</span></div>';
    (opts.sections || []).forEach(function (sec) {
      html += '<h4>' + esc(sec.label) + '</h4>';
      (sec.controls || []).forEach(function (c) {
        if (c.type === 'slider') html += '<div class="row"><label>' + esc(c.label) + '</label><input type="range" data-id="' + c.id + '" min="' + c.min + '" max="' + c.max + '" step="' + (c.step || 1) + '"><span class="val" id="v_' + c.id + '"></span></div>';
        else if (c.type === 'toggle') html += '<div class="row"><label>' + esc(c.label) + '</label><div class="sw" data-id="' + c.id + '"></div></div>';
        else if (c.type === 'select') html += '<div class="row"><label>' + esc(c.label) + '</label><select data-id="' + c.id + '">' + (c.options || []).map(function (o) { return '<option value="' + esc(o.v) + '">' + esc(o.label) + '</option>'; }).join('') + '</select></div>';
        else if (c.type === 'text') html += '<div class="row"><label>' + esc(c.label) + '</label><input type="text" data-id="' + c.id + '"' + (c.maxlen ? ' maxlength="' + (c.maxlen | 0) + '"' : '') + ' placeholder="' + esc(c.placeholder || '') + '"></div>';
        else if (c.type === 'button') html += '<button class="btn" data-id="' + c.id + '">' + esc(c.label) + '</button>';
      });
    });
    panel.innerHTML = html;

    // index the controls, restore saved, wire events
    var byId = {};
    (opts.sections || []).forEach(function (sec) { (sec.controls || []).forEach(function (c) { if (c.id) byId[c.id] = c; }); });

    function applySlider(c, v, fire) { var el = panel.querySelector('input[data-id="' + c.id + '"]'), vv = panel.querySelector('#v_' + c.id); if (el) el.value = v; if (vv) vv.textContent = c.fmt ? c.fmt(v) : v; if (fire && c.set) try { c.set(+v); } catch (e) {} }
    function applyToggle(c, on, fire) { var el = panel.querySelector('.sw[data-id="' + c.id + '"]'); if (el) el.classList.toggle('on', !!on); if (fire && c.set) try { c.set(!!on); } catch (e) {} }

    Object.keys(byId).forEach(function (id) {
      var c = byId[id];
      if (c.type === 'slider') { var v = (id in saved) ? saved[id] : (c.get ? c.get() : c.min); applySlider(c, v, (id in saved)); }
      else if (c.type === 'toggle') { var on = (id in saved) ? saved[id] : (c.get ? c.get() : false); applyToggle(c, on, (id in saved)); }
      else if (c.type === 'select') { var sv = (id in saved) ? saved[id] : (c.get ? c.get() : ''); var el = panel.querySelector('select[data-id="' + id + '"]'); if (el) el.value = sv; if ((id in saved) && c.set) try { c.set(sv); } catch (e) {} }
      else if (c.type === 'text') { var tv = (id in saved) ? saved[id] : (c.get ? c.get() : ''); var te = panel.querySelector('input[data-id="' + id + '"]'); if (te) te.value = tv; }
    });

    panel.addEventListener('input', function (e) {
      var id = e.target.getAttribute && e.target.getAttribute('data-id'); if (!id || !byId[id]) return; var c = byId[id];
      if (c.type === 'slider') { var v = +e.target.value; var vv = panel.querySelector('#v_' + id); if (vv) vv.textContent = c.fmt ? c.fmt(v) : v; saved[id] = v; persist(); if (c.set) try { c.set(v); } catch (x) {} }
      else if (c.type === 'select') { saved[id] = e.target.value; persist(); if (c.set) try { c.set(e.target.value); } catch (x) {} }
      else if (c.type === 'text') { saved[id] = e.target.value; persist(); if (c.set) try { c.set(e.target.value); } catch (x) {} }
    });
    panel.addEventListener('click', function (e) {
      var t = e.target, id = t.getAttribute && t.getAttribute('data-id');
      if (t.id === 'fcon-x') { panel.style.display = 'none'; return; }
      if (!id || !byId[id]) return; var c = byId[id];
      if (c.type === 'toggle') { var on = !t.classList.contains('on'); applyToggle(c, on, true); saved[id] = on; persist(); }
      else if (c.type === 'button' && c.onClick) try { c.onClick(); } catch (x) {}
    });

    gear.onclick = function () { panel.style.display = panel.style.display === 'none' ? '' : 'none'; };
    var api = { open: function () { panel.style.display = ''; }, close: function () { panel.style.display = 'none'; }, dispose: function () { try { panel.remove(); gear.remove(); } catch (e) {} } };
    root.__fieldConsole = api; return api;
  }

  root.FieldConsole = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldConsole;
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/field-console.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
  assert.ok(module.exports.mount({}).dispose, 'headless stub');
  console.log('field-console self-test: 2/2 OK');
}
