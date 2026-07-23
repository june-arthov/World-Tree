/* forge-commands.js — P0 COMMAND REGISTRY v2 (bd rd2, rnd/FORGE-UI-2031.md §3/§8). The keystone:
 * ONE registry of command objects that the palette, hotkeys, undo history and the AGENT API all
 * share. 2031 thesis: the editor is a shared command graph with three clients (GUI, VR, agents).
 *
 * Stage A (this file, lib-first per FORGE-RULES — no chrome surgery): WRAP the forge's existing
 * global verbs/modes/panels into 4-axis-classified commands {kind, target, tier} and expose:
 *   window.__forgeCmd = { register, get, list, query, execute, history }
 *   - execute(id, params, {source}) → attribution-logged (who ran what: 'user' | 'palette' |
 *     'agent:merlin' …) — the seam P5 agent-as-peer plugs into.
 *   - when() predicates grey out selection-verbs with nothing selected (taxonomy axis 2).
 *   - a minimal ⇧C / Ctrl+P PALETTE — the registry's verification surface (P1/bd 3l3 adds NL
 *     fallback + polish; this proves the keystone works).
 * Stage B (bd rd2 remainder, coordinated with Fable): menubar/toolbar render FROM this registry
 * and the hand-coded onclicks retire surface by surface. NO 5th menubar — ever.
 *
 * Self-contained: waits for the forge globals (script order independent), degrades to no-op off
 * the forge page, node-safe stub + pure fuzzy-scorer self-test.
 */
(function (root) {
  'use strict';

  // pure: subsequence fuzzy score — higher = better; -1 = no match. Exported for the self-test.
  function fuzzyScore(needle, hay) {
    needle = String(needle || '').toLowerCase(); hay = String(hay || '').toLowerCase();
    if (!needle) return 0;
    var score = 0, hi = 0, streak = 0;
    for (var ni = 0; ni < needle.length; ni++) {
      var idx = hay.indexOf(needle[ni], hi);
      if (idx < 0) return -1;
      streak = (idx === hi) ? streak + 1 : 1;          // consecutive hits are worth more
      score += streak + (idx === 0 ? 3 : 0);           // start-of-string bonus
      hi = idx + 1;
    }
    return score - hay.length * 0.01;                  // gently prefer shorter labels
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.ForgeCommands = { _fuzzyScore: fuzzyScore };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.ForgeCommands;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.ok(fuzzyScore('dup', 'Duplicate selection') > 0, 'subsequence matches');
      assert.strictEqual(fuzzyScore('zzz', 'Duplicate'), -1, 'no match → -1');
      assert.ok(fuzzyScore('dup', 'Duplicate') > fuzzyScore('dup', 'Delete duplicates in project'), 'shorter+earlier wins');
      assert.strictEqual(fuzzyScore('', 'anything'), 0, 'empty needle → 0');
      console.log('forge-commands self-test: 4/4 OK');
    }
    return;
  }

  var CMDS = {}, HISTORY = [];
  function g(name) { return typeof window[name] === 'function' ? window[name] : null; }
  function hasSel() { try { return !!(window.__forge && window.__forge.selected); } catch (e) { return false; } }

  var api = {
    register: function (c) { if (c && c.id && typeof c.exec === 'function') CMDS[c.id] = c; return c; },
    get: function (id) { return CMDS[id] || null; },
    list: function (f) { var out = Object.values(CMDS); if (f) { if (f.kind) out = out.filter(function (c) { return c.kind === f.kind; }); if (f.target) out = out.filter(function (c) { return c.target === f.target; }); } return out; },
    // palette/agent query: fuzzy over id+label, ready-flag from when()
    query: function (text) {
      return Object.values(CMDS).map(function (c) {
        var s = Math.max(fuzzyScore(text, c.label), fuzzyScore(text, c.id));
        return { cmd: c, score: s, ready: c.when ? !!safeWhen(c) : true };
      }).filter(function (r) { return r.score >= 0; }).sort(function (a, b) { return b.score - a.score; });
    },
    execute: function (id, params, opts) {
      var c = CMDS[id]; opts = opts || {};
      if (!c) return { ok: false, error: 'unknown command: ' + id };
      if (c.when && !safeWhen(c)) return { ok: false, error: 'not available: ' + (c.whenHint || id) };
      try {
        var r = c.exec(params || {});
        HISTORY.push({ t: Date.now(), id: id, source: opts.source || 'user' });
        if (HISTORY.length > 400) HISTORY.shift();
        return { ok: true, result: r };
      } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    },
    history: function (n) { return HISTORY.slice(-(n || 40)); },
    _cmds: CMDS
  };
  function safeWhen(c) { try { return !!c.when(); } catch (e) { return false; } }

  // ── seed: wrap the forge's existing globals into classified commands (guarded — only what exists) ──
  function seed() {
    var F = window.__forge || {};
    var defs = [
      // modes (radio group: transform)
      { id: 'mode.translate', label: '⤢ Move (translate mode)', kind: 'mode', target: 'selection', tier: 'toolbar', fn: 'setMode', args: ['translate'] },
      { id: 'mode.rotate',    label: '↻ Rotate mode',           kind: 'mode', target: 'selection', tier: 'toolbar', fn: 'setMode', args: ['rotate'] },
      { id: 'mode.scale',     label: '⤡ Scale mode',            kind: 'mode', target: 'selection', tier: 'toolbar', fn: 'setMode', args: ['scale'] },
      // views
      { id: 'view.top',   label: '⬒ View: top',   kind: 'verb', target: 'ui', tier: 'toolbar', fn: 'setView', args: ['top'] },
      { id: 'view.front', label: '⬓ View: front', kind: 'verb', target: 'ui', tier: 'toolbar', fn: 'setView', args: ['front'] },
      { id: 'view.right', label: '◨ View: right', kind: 'verb', target: 'ui', tier: 'toolbar', fn: 'setView', args: ['right'] },
      // edit verbs (selection-gated)
      { id: 'edit.undo',      label: '↶ Undo', kind: 'verb', target: 'scene', tier: 'toolbar', fn: 'undo' },
      { id: 'edit.redo',      label: '↷ Redo', kind: 'verb', target: 'scene', tier: 'toolbar', fn: 'redo' },
      { id: 'edit.duplicate', label: '⧉ Duplicate selection', kind: 'verb', target: 'selection', tier: 'toolbar', fn: 'duplicateSel', when: hasSel, whenHint: 'select something first' },
      { id: 'edit.delete',    label: '🗑 Delete selection',    kind: 'verb', target: 'selection', tier: 'toolbar', fn: 'deleteSel',    when: hasSel, whenHint: 'select something first' },
      // file/scene verbs
      { id: 'file.new',        label: '✨ New scene',            kind: 'verb', target: 'scene', tier: 'menu', fn: 'drxrNewScene' },
      { id: 'file.save',       label: '💾 Save to Forge',        kind: 'verb', target: 'scene', tier: 'menu', fn: 'saveToForge' },
      { id: 'file.saveBall',   label: '🔮 Seal as DreamBall',    kind: 'verb', target: 'scene', tier: 'menu', fn: 'saveBall' },
      { id: 'file.export',     label: '📦 Export GLB',           kind: 'verb', target: 'scene', tier: 'menu', fn: 'exportGLB' },
      { id: 'file.openScenes', label: '📂 Open scenes…',         kind: 'verb', target: 'ui',    tier: 'menu', fn: 'forgeOpenScenes' },
      { id: 'scene.placeInField', label: '🌍 Place in the dreamfield', kind: 'verb', target: 'scene', tier: 'menu', fn: 'forgePlaceInField' },
      // ui verbs/toggles
      { id: 'ui.catalogue', label: '🧰 Toggle catalogue',      kind: 'toggle', target: 'ui', tier: 'menu',    fn: 'toggleInventory' },
      { id: 'ui.composer',  label: '🪟 Toggle panel composer', kind: 'toggle', target: 'ui', tier: 'toolbar', fn: 'toggleComposer' },
      { id: 'ui.arrange',   label: '🌀 Auto-arrange panels',   kind: 'verb',   target: 'ui', tier: 'toolbar', fn: 'forgeAutoArrange' },
      { id: 'ui.ear',       label: '👂 Toggle the Ear',        kind: 'toggle', target: 'ui', tier: 'toolbar', fn: 'forgeToggleEar' }
    ];
    var n = 0;
    defs.forEach(function (d) {
      var fn = g(d.fn); if (!fn) return;
      api.register({ id: d.id, label: d.label, kind: d.kind, target: d.target, tier: d.tier, when: d.when, whenHint: d.whenHint,
        exec: function () { return fn.apply(null, d.args || []); } });
      n++;
    });
    // panels from FORGE_UI (type panel/modal with a real DOM node): generic show/hide toggles
    (window.FORGE_UI || []).forEach(function (u) {
      if (u.type !== 'panel' && u.type !== 'modal') return;
      var el = document.getElementById(u.id); if (!el) return;
      if (CMDS['panel.' + u.id]) return;
      api.register({ id: 'panel.' + u.id, label: '🗔 ' + (u.label || u.id), kind: 'panel', target: 'ui', tier: 'palette',
        exec: function () { var e2 = document.getElementById(u.id); if (!e2) return false; var off = e2.style.display === 'none' || !e2.style.display && getComputedStyle(e2).display === 'none'; e2.style.display = off ? 'block' : 'none'; return off; } });
      n++;
    });
    return n;
  }

  // ── minimal palette (⇧C / Ctrl+P) — the registry's verification surface ──
  function mountPalette() {
    var wrap = document.createElement('div'); wrap.id = 'forge-palette';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:70;display:none;background:rgba(2,6,12,.55);backdrop-filter:blur(3px)';
    wrap.innerHTML = '<div style="max-width:520px;margin:12vh auto 0;background:rgba(10,16,26,.97);border:1px solid #3a5a74;border-radius:13px;box-shadow:0 22px 60px #000d;overflow:hidden">'
      + '<input id="fp-in" placeholder="⌘ forge command… (↑↓ move · Enter run · Esc close)" style="width:100%;background:#0b1220;border:0;border-bottom:1px solid #24405a;color:#dff1ff;padding:13px 15px;font:14px system-ui;outline:none">'
      + '<div id="fp-rows" style="max-height:46vh;overflow:auto"></div></div>';
    document.body.appendChild(wrap);
    var inp = wrap.querySelector('#fp-in'), rows = wrap.querySelector('#fp-rows'), sel = 0, cur = [];
    function paint() {
      rows.innerHTML = cur.slice(0, 12).map(function (r, i) {
        return '<div data-i="' + i + '" style="display:flex;justify-content:space-between;padding:9px 15px;font:12.5px system-ui;cursor:pointer;'
          + (i === sel ? 'background:#1a3350;' : '') + (r.ready ? 'color:#cfe6f7' : 'color:#5a708a') + '">'
          + '<span>' + r.cmd.label + '</span><span style="font-size:10px;color:#4a678a">' + r.cmd.kind + ' · ' + r.cmd.target + (r.ready ? '' : ' · unavailable') + '</span></div>';
      }).join('') || '<div style="padding:12px 15px;color:#5a708a;font:12px system-ui">no matching command</div>';
    }
    function refresh() { cur = api.query(inp.value); sel = 0; paint(); }
    function open() { wrap.style.display = 'block'; inp.value = ''; refresh(); setTimeout(function () { inp.focus(); }, 30); }
    function close() { wrap.style.display = 'none'; }
    function run(i) { var r = cur[i]; if (!r) return; close(); var res = api.execute(r.cmd.id, {}, { source: 'palette' }); if (!res.ok) toast(res.error); }
    inp.addEventListener('input', refresh);
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, Math.min(cur.length, 12) - 1); paint(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); paint(); e.preventDefault(); }
      else if (e.key === 'Enter') { run(sel); }
      else if (e.key === 'Escape') { close(); }
    });
    rows.addEventListener('click', function (e) { var r = e.target.closest('[data-i]'); if (r) run(+r.getAttribute('data-i')); });
    wrap.addEventListener('pointerdown', function (e) { if (e.target === wrap) close(); });
    window.addEventListener('keydown', function (e) {
      var typing = /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName) && document.activeElement.id !== 'fp-in';
      if (typing) return;
      if ((e.shiftKey && (e.key === 'C' || e.key === 'c') && !e.ctrlKey && !e.metaKey && !e.altKey && wrap.style.display === 'none' && !/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName))
        || ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P'))) { e.preventDefault(); open(); }
    });
    function toast(m) { try { var t = document.createElement('div'); t.textContent = '⌘ ' + m; t.style.cssText = 'position:fixed;bottom:60px;left:50%;transform:translateX(-50%);z-index:75;background:#2a1418;color:#ff9a9a;border:1px solid #7a3a44;border-radius:8px;padding:7px 14px;font:12px system-ui'; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2400); } catch (e) {} }
    api.palette = { open: open, close: close };
  }

  // boot: only on a page that grows the forge globals. The forge sits behind a LANDING GATE — the
  // editor (and FORGE_UI) doesn't exist until the user clicks ENTER, which can be minutes. Poll
  // fast for the first ~24s, then patiently forever at 1.5s (near-zero cost, never gives up).
  var tries = 0;
  (function boot() {
    if (window.FORGE_UI || window.__forge) {
      var n = seed(); mountPalette();
      // late globals (lazy panels) — one more seed pass after the page settles
      setTimeout(function () { var m = seed(); if (m > n) console.log('[forge-commands] late seed +' + (m - n)); }, 4000);
      window.__forgeCmd = api;
      console.log('[forge-commands] P0 registry live — ' + Object.keys(CMDS).length + ' commands, palette ⇧C / Ctrl+P');
      return;
    }
    setTimeout(boot, tries++ < 60 ? 400 : 1500);
  })();

  root.ForgeCommands = api; root.ForgeCommands._fuzzyScore = fuzzyScore;
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ForgeCommands;
})(typeof window !== 'undefined' ? window : this);
