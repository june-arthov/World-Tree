/* jellyforge-forge.js — the FORGE bridge (pure + render).
 *
 * Bridges the forge's Blender-style editor into Jellyforge:
 *   - an OUTLINER (scene tree) — searchable, selectable (click focuses the camera), visibility eyes
 *   - a PROPERTIES panel — the selected jelly's fields, editable (radius, frequency)
 *   - a COMPOSITION bridge — save / load / export / import the whole world as one JSON
 *
 * A composition is a list of {kind, frequency, radius, pos} — the same shape the forge's kinded
 * objects use — so a saved jellyforge composition is a seed that could later drop into the dreamfield
 * and back. The pure parts (compose/validate/summary) are node-testable.
 */
(function (root) {
  'use strict';

  function pos(p) {
    p = p || {};
    return { x: +(+p.x || 0).toFixed(3), y: +(+p.y || 0).toFixed(3), z: +(+p.z || 0).toFixed(3) };
  }

  // world -> a shareable composition (pure). world = { player, ally, friends[], wisps[], thorns[] }
  function compose(world) {
    world = world || {};
    var items = [];
    if (world.player) items.push({ kind: 'player', frequency: world.player.frequency || 'violet', radius: +world.player.radius || 0, pos: pos(world.player.pos) });
    if (world.ally) items.push({ kind: 'ally', frequency: 'azure', radius: +world.ally.radius || 0, pos: pos(world.ally.pos) });
    (world.friends || []).forEach(function (f) { items.push({ kind: 'friend', frequency: f.kind || 'azure', radius: +f.radius || 0, pos: pos(f.pos) }); });
    (world.thorns || []).forEach(function (t) { items.push({ kind: 'thorn', radius: +t.radius || 0, pos: pos(t.pos) }); });
    (world.wisps || []).forEach(function (w) { items.push({ kind: 'wisp', frequency: w.frequency || 'gold', radius: +w.radius || 0, pos: pos(w.pos) }); });
    return { version: 1, items: items, savedAt: Date.now() };
  }

  function validate(comp) {
    return !!(comp && comp.version === 1 && Array.isArray(comp.items) && comp.items.length > 0);
  }

  function summary(comp) {
    var c = { player: 0, ally: 0, friend: 0, thorn: 0, wisp: 0 };
    (comp && comp.items || []).forEach(function (i) { if (c[i.kind] != null) c[i.kind]++; });
    return c;
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (ch) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]; }); }

  var FREQS = ['violet', 'gold', 'silver', 'black', 'azure', 'green', 'white', 'gray'];
  var ICONS = { player: '🪼', ally: '💚', friend: '🫧', thorn: '🌑', wisp: '✨' };
  var COLORS = { player: '#ffd700', ally: '#33cc99', friend: '#8ab4d8', thorn: '#ff6666', wisp: '#cfe6f2' };

  function mount(opts) {
    opts = opts || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : null);
    if (!doc || !win) return null;
    var getEntities = opts.getEntities || function () { return []; };
    var onSelect = opts.onSelect || function () {};
    var onEdit = opts.onEdit || function () {};
    var onToggle = opts.onToggle || function () {};
    var applyWorld = opts.applyWorld || function () {};
    var toast = opts.toast || function () {};
    var KEY = 'jellyforge_composition_v1';
    var storage = null; try { storage = win.localStorage || null; } catch (e) {}
    var selected = null;
    var filter = '';

    var el = doc.createElement('div');
    el.id = 'jf-forge';
    el.style.cssText = 'position:absolute;right:12px;top:44px;width:230px;background:rgba(13,17,23,.9);border:1px solid #21262d;border-radius:10px;padding:8px;color:#c9d1d9;font:11px ui-monospace,monospace;z-index:10;display:none;pointer-events:auto;backdrop-filter:blur(8px)';
    el.innerHTML =
      '<div style="font-size:10px;letter-spacing:.6px;color:#f5792a;text-transform:uppercase;display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
        '<span>⛁ Outliner</span><span id="jf-close" style="cursor:pointer;color:#6e7681">✕</span></div>' +
      '<input id="jf-search" placeholder="filter objects…" style="width:100%;box-sizing:border-box;background:#0d1117;border:1px solid #30363d;border-radius:5px;color:#c9d1d9;padding:4px 6px;font:11px monospace;margin-bottom:6px">' +
      '<div id="jf-rows" style="max-height:34vh;overflow:auto"></div>' +
      '<div id="jf-props" style="margin-top:8px;padding-top:8px;border-top:1px solid #21262d;min-height:40px"></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:8px">' +
        '<button data-jf="save" style="padding:6px;border:1px solid #30363d;border-radius:7px;background:rgba(255,255,255,.04);color:#c9d1d9;cursor:pointer;font:11px monospace">💾 save</button>' +
        '<button data-jf="load" style="padding:6px;border:1px solid #30363d;border-radius:7px;background:rgba(255,255,255,.04);color:#c9d1d9;cursor:pointer;font:11px monospace">📂 load</button>' +
        '<button data-jf="export" style="padding:6px;border:1px solid #30363d;border-radius:7px;background:rgba(255,255,255,.04);color:#c9d1d9;cursor:pointer;font:11px monospace">📋 export</button>' +
        '<button data-jf="import" style="padding:6px;border:1px solid #30363d;border-radius:7px;background:rgba(255,255,255,.04);color:#c9d1d9;cursor:pointer;font:11px monospace">⬇ import</button>' +
      '</div>';
    doc.body.appendChild(el);

    var rowsEl = el.querySelector('#jf-rows');
    var propsEl = el.querySelector('#jf-props');
    el.querySelector('#jf-close').addEventListener('click', function () { el.style.display = 'none'; });
    el.querySelector('#jf-search').addEventListener('input', function (e) { filter = (e.target.value || '').toLowerCase(); renderRows(); });

    function renderRows() {
      var ents = getEntities().filter(function (e) { return !filter || (e.label || e.id || '').toLowerCase().indexOf(filter) >= 0 || (e.kind || '').indexOf(filter) >= 0; });
      if (!ents.length) { rowsEl.innerHTML = '<div style="color:#484f58;padding:8px 4px;font-style:italic">empty field</div>'; return; }
      rowsEl.innerHTML = ents.map(function (e) {
        var icon = ICONS[e.kind] || '•', col = COLORS[e.kind] || '#c9d1d9';
        var sel = selected && selected.id === e.id ? 'background:#1f6feb33' : '';
        return '<div data-id="' + esc(e.id) + '" style="display:flex;align-items:center;gap:6px;padding:3px 6px;border-radius:5px;cursor:pointer;' + sel + '">' +
          '<span class="eye" data-eye="' + esc(e.id) + '" style="cursor:pointer;opacity:' + (e.visible === false ? '.4' : '.85') + '">' + (e.visible === false ? '◌' : '👁') + '</span>' +
          '<span>' + icon + '</span>' +
          '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;color:' + col + '">' + esc(e.label || e.kind) + '</span>' +
          '<span style="color:#5a6a7a;font-size:9px">' + (+e.radius || 0).toFixed(3) + '</span></div>';
      }).join('');
      // click to select, eye to toggle
      rowsEl.querySelectorAll('[data-id]').forEach(function (r) {
        r.addEventListener('click', function () { selectById(r.getAttribute('data-id')); });
      });
      rowsEl.querySelectorAll('[data-eye]').forEach(function (eye) {
        eye.addEventListener('click', function (ev) { ev.stopPropagation(); var e = findEntity(eye.getAttribute('data-eye')); if (e) { e.visible = e.visible === false; onToggle(e, e.visible !== false); renderRows(); } });
      });
    }

    function findEntity(id) { for (var i = 0, ents = getEntities(); i < ents.length; i++) if (ents[i].id === id) return ents[i]; return null; }
    function selectById(id) { selected = findEntity(id); if (selected) onSelect(selected); renderRows(); renderProps(); }

    function renderProps() {
      if (!selected) { propsEl.innerHTML = '<div style="color:#484f58;font-style:italic">select an object</div>'; return; }
      var e = selected;
      var h = '<div style="font-size:10px;letter-spacing:.6px;color:#6e7681;text-transform:uppercase;margin-bottom:6px">' + esc(e.label || e.kind) + '</div>';
      h += '<div style="display:flex;align-items:center;gap:6px;margin-bottom:5px"><span style="color:#8b949e;width:52px">radius</span>' +
        '<input type="number" step="0.01" min="0.01" value="' + (+e.radius || 0) + '" data-prop="radius" style="flex:1;background:#0d1117;border:1px solid #30363d;border-radius:5px;color:#e6edf3;padding:4px 6px;font:11px monospace;width:60px"></div>';
      if (e.frequency != null) {
        h += '<div style="display:flex;align-items:center;gap:6px;margin-bottom:5px"><span style="color:#8b949e;width:52px">freq</span>' +
          '<select data-prop="frequency" style="flex:1;background:#0d1117;border:1px solid #30363d;border-radius:5px;color:#e6edf3;padding:4px 6px;font:11px monospace">' +
          FREQS.map(function (f) { return '<option' + (f === e.frequency ? ' selected' : '') + '>' + f + '</option>'; }).join('') + '</select></div>';
      }
      h += '<div style="color:#5a6a7a;font-size:10px">pos ' + (+e.pos.x).toFixed(1) + ', ' + (+e.pos.y).toFixed(1) + ', ' + (+e.pos.z).toFixed(1) + '</div>';
      propsEl.innerHTML = h;
      propsEl.querySelectorAll('[data-prop]').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var k = inp.getAttribute('data-prop');
          var v = k === 'radius' ? +inp.value : inp.value;
          if (k === 'radius' && !(v > 0)) return;
          onEdit(selected, k, v); selected[k] = v; renderRows();
        });
      });
    }

    function save() {
      var w = collectWorld();
      var c = compose(w); if (!validate(c)) { toast('nothing to save'); return false; }
      try { storage.setItem(KEY, JSON.stringify(c)); toast('💾 composition saved (' + c.items.length + ' items)'); return true; } catch (e) { toast('save failed'); return false; }
    }
    function load() {
      var raw = null; try { raw = storage.getItem(KEY); } catch (e) {}
      if (!raw) { toast('no saved composition'); return; }
      var c = null; try { c = JSON.parse(raw); } catch (e) {}
      if (!validate(c)) { toast('saved composition is corrupt'); return; }
      applyWorld(c); renderRows(); renderProps(); toast('📂 composition loaded (' + c.items.length + ' items)');
    }
    function exportJson() {
      var c = compose(collectWorld()); if (!validate(c)) { toast('nothing to export'); return; }
      var txt = JSON.stringify(c);
      try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(function () { toast('📋 copied ' + c.items.length + ' items'); }); return; } } catch (e) {}
      try { win.prompt('copy this composition (Ctrl/Cmd-C):', txt); } catch (e) {}
    }
    function importJson() {
      var txt = null; try { txt = win.prompt('paste a jellyforge composition JSON:'); } catch (e) {}
      if (!txt) return;
      var c = null; try { c = JSON.parse(txt); } catch (e) {}
      if (!validate(c)) { toast('not a valid composition'); return; }
      applyWorld(c); renderRows(); renderProps(); toast('⬇ composition imported (' + c.items.length + ' items)');
    }
    // collect the world from the live entities (for compose)
    function collectWorld() {
      var ents = getEntities(), world = { player: null, ally: null, friends: [], thorns: [], wisps: [] };
      ents.forEach(function (e) {
        var rec = { kind: e.kind, frequency: e.frequency || 'violet', radius: +e.radius || 0, pos: e.pos };
        if (e.kind === 'player') world.player = { frequency: rec.frequency, radius: rec.radius, pos: rec.pos };
        else if (e.kind === 'ally') world.ally = { radius: rec.radius, pos: rec.pos };
        else if (e.kind === 'friend') world.friends.push({ kind: rec.frequency, radius: rec.radius, pos: rec.pos });
        else if (e.kind === 'thorn') world.thorns.push({ radius: rec.radius, pos: rec.pos });
        else if (e.kind === 'wisp') world.wisps.push({ frequency: rec.frequency, radius: rec.radius, pos: rec.pos });
      });
      return world;
    }

    el.querySelector('[data-jf="save"]').addEventListener('click', save);
    el.querySelector('[data-jf="load"]').addEventListener('click', load);
    el.querySelector('[data-jf="export"]').addEventListener('click', exportJson);
    el.querySelector('[data-jf="import"]').addEventListener('click', importJson);

    renderRows(); renderProps();
    return { show: function () { el.style.display = 'block'; renderRows(); renderProps(); }, hide: function () { el.style.display = 'none'; }, toggle: function () { el.style.display = el.style.display === 'none' ? 'block' : 'none'; if (el.style.display === 'block') { renderRows(); renderProps(); } }, render: function () { renderRows(); renderProps(); } };
  }

  var API = { compose: compose, validate: validate, summary: summary, mount: mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');
      var world = {
        player: { frequency: 'violet', radius: 0.5, pos: { x: 0, y: 0, z: 0 } },
        ally: { radius: 0.08, pos: { x: 6, y: 0.5, z: 3 } },
        friends: [{ kind: 'crimson', radius: 0.06, pos: { x: -6, z: 3 } }, { kind: 'viridian', radius: 0.06, pos: { x: 6, z: 3 } }],
        thorns: [{ radius: 0.1, pos: { x: 2, z: 2 } }],
        wisps: [{ frequency: 'gold', radius: 0.01, pos: { x: 1, z: 1 } }, { frequency: 'silver', radius: 0.02, pos: { x: 2, z: 1 } }]
      };
      var c = compose(world);
      assert.strictEqual(c.version, 1, 'composition is version 1');
      assert.strictEqual(c.items.length, 7, 'player + ally + 2 friends + 1 thorn + 2 wisps = 7 items');
      assert.ok(validate(c), 'a real composition validates');
      assert.strictEqual(validate({}), false, 'empty is refused');
      assert.strictEqual(validate({ version: 9, items: [] }), false, 'wrong version refused');
      assert.deepStrictEqual(summary(c), { player: 1, ally: 1, friend: 2, thorn: 1, wisp: 2 }, 'the outliner counts each kind');
      console.log('🟢 jellyforge-forge PASS — the forge bridge: outliner + properties + composition save/load/export/import');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeForge = API;
})(typeof window !== 'undefined' ? window : globalThis);
