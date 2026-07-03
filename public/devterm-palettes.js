/* devterm-palettes.js — WS1 of the Wizard Scroll (plan 43): the PALETTE SHELL for the /devterm HUD.
 * The satchel every tool plugs into: a named, draggable, collapsible cluster of mini-buttons, each of
 * which can reveal a HOVER-PULLDOWN of sub-tools/properties. Modules register with
 *   DevtermPalettes.add(paletteName, { id, icon, label, title, onClick, pulldown:[{icon,label,onClick}] })
 * instead of bolting lone buttons to the corner. Layout persists via Draggable (dbl-click a palette to
 * reset it). Injected HUD only — touches nothing of the ttyd root shell.
 *
 * Ships a starter "🪄 Scroll" palette with real, endpoint-backed tools (wishlist→wishing-tree, bridge,
 * papyrus notes) so the pattern is live + useful on day one. Hardware-agnostic hover: mouse hover on
 * desktop, tap-to-reveal on touch.
 *
 * Pure helpers slug / paletteKey are node-testable: `node devterm-palettes.js`.
 */
(function (root) {
  'use strict';

  function slug(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'x'; }
  function paletteKey(name) { return 'devterm-pal-' + slug(name); }

  if (typeof document === 'undefined') {
    var API0 = { slug: slug, paletteKey: paletteKey };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(slug('Scroll'), 'scroll');
      assert.strictEqual(slug('Voice / Audio'), 'voice-audio');
      assert.strictEqual(slug(''), 'x');
      assert.strictEqual(paletteKey('Crew'), 'devterm-pal-crew');
      assert.strictEqual(paletteKey('Team Chat'), 'devterm-pal-team-chat');
      console.log('devterm-palettes self-test: 5/5 OK');
    }
    return;
  }

  var palettes = {};   // slug -> { el, body, order }
  var touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  var styled = false, count = 0;

  function ensureStyle() {
    if (styled) return; styled = true;
    var css = document.createElement('style');
    css.textContent = [
      '.wt-pal{position:fixed;right:8px;z-index:999990;width:auto;min-width:52px;',
        'background:linear-gradient(160deg,rgba(30,22,10,.97),rgba(18,12,5,.97));border:1px solid #b9863c;border-radius:12px;',
        'padding:8px;box-shadow:0 12px 34px rgba(0,0,0,.6),0 0 16px rgba(185,134,60,.15) inset;font-family:system-ui,sans-serif;}',
      '.wt-pal .hd{display:flex;align-items:center;gap:6px;font:800 11px system-ui;color:#e8c98c;letter-spacing:1px;margin-bottom:7px;white-space:nowrap;}',
      '.wt-pal .row{display:flex;flex-wrap:wrap;gap:6px;max-width:210px;}',
      '.wt-pal .pb{position:relative;cursor:pointer;width:40px;height:40px;display:flex;align-items:center;justify-content:center;',
        'background:linear-gradient(#2a1d0d,#1a1207);border:1px solid #5a3f1c;border-radius:9px;color:#ffdcae;font-size:19px;transition:transform .08s,box-shadow .12s,border-color .12s;}',
      '.wt-pal .pb:hover{transform:translateY(-2px);border-color:#ffb84d;box-shadow:0 0 12px rgba(255,184,77,.45);}',
      '.wt-pal .pb:active{transform:translateY(1px);}',
      '.wt-pal .pb .car{position:absolute;bottom:1px;right:3px;font-size:8px;color:#b9863c;}',
      '.wt-pull{position:fixed;z-index:999991;display:none;min-width:150px;background:rgba(18,12,5,.99);border:1px solid #ffb84d;border-radius:10px;',
        'padding:6px;box-shadow:0 14px 40px rgba(0,0,0,.7);font-family:system-ui,sans-serif;}',
      '.wt-pull.show{display:block;}',
      '.wt-pull .pi{display:flex;align-items:center;gap:8px;cursor:pointer;color:#ffe8d2;font:700 12px system-ui;padding:7px 8px;border-radius:7px;}',
      '.wt-pull .pi:hover{background:rgba(255,184,77,.16);}'
    ].join('');
    document.head.appendChild(css);
  }

  function wireDraggable(el, key) {
    function go() { if (root.Draggable) root.Draggable.make(el, { key: key, collapse: true }); }
    if (root.Draggable) go();
    else { var s = document.createElement('script'); s.src = '/farmforge/lib/draggable.js?v=2'; s.onload = go; s.onerror = function () {}; document.head.appendChild(s); }
  }

  function palette(name, opts) {
    opts = opts || {}; ensureStyle();
    var sl = slug(name); if (palettes[sl]) return palettes[sl];
    var el = document.createElement('div'); el.className = 'wt-pal'; el.id = 'wt-pal-' + sl;
    el.style.top = (100 + count * 118) + 'px'; count++;
    el.innerHTML = '<div class="hd">' + (opts.icon || '🪄') + ' ' + String(name).replace(/[<>]/g, '') + '</div><div class="row"></div>';
    document.body.appendChild(el);
    var rec = { el: el, body: el.querySelector('.row') };
    palettes[sl] = rec;
    wireDraggable(el, paletteKey(name));
    return rec;
  }

  var pull = null, hideT = null;
  function ensurePull() { if (pull) return pull; ensureStyle(); pull = document.createElement('div'); pull.className = 'wt-pull'; document.body.appendChild(pull); return pull; }
  function showPull(btn, items) {
    var p = ensurePull(); clearTimeout(hideT);
    p.innerHTML = '';
    items.forEach(function (it) {
      var row = document.createElement('div'); row.className = 'pi'; row.innerHTML = '<span>' + (it.icon || '•') + '</span><span>' + String(it.label || '').replace(/[<>]/g, '') + '</span>';
      row.addEventListener('click', function (e) { e.stopPropagation(); hidePull(); if (it.onClick) try { it.onClick(); } catch (x) {} });
      p.appendChild(row);
    });
    var r = btn.getBoundingClientRect();
    p.style.top = r.bottom + 'px'; p.style.left = Math.max(4, Math.min(r.left, innerWidth - 170)) + 'px';
    p.classList.add('show');
    p.onmouseenter = function () { clearTimeout(hideT); }; p.onmouseleave = scheduleHide;
  }
  function hidePull() { if (pull) pull.classList.remove('show'); }
  function scheduleHide() { clearTimeout(hideT); hideT = setTimeout(hidePull, 320); }

  function add(name, tool) {
    tool = tool || {}; var rec = palette(name, { icon: tool.paletteIcon });
    var b = document.createElement('div'); b.className = 'pb'; b.title = tool.title || tool.label || '';
    b.innerHTML = (tool.icon || '•') + (tool.pulldown ? '<span class="car">▾</span>' : '');
    if (tool.pulldown) {
      if (touch) b.addEventListener('click', function () { pull && pull.classList.contains('show') ? hidePull() : showPull(b, tool.pulldown); });
      else { b.addEventListener('mouseenter', function () { showPull(b, tool.pulldown); }); b.addEventListener('mouseleave', scheduleHide); b.addEventListener('click', function () { showPull(b, tool.pulldown); }); }
    } else if (tool.onClick) {
      b.addEventListener('click', function () { try { tool.onClick(); } catch (x) {} });
    }
    rec.body.appendChild(b);
    return b;
  }

  // ── starter "🪄 Scroll" palette — real, endpoint-backed tools so WS1 is live on day one ──
  function starter() {
    // ⭐ Wish -> the wishing tree (POST /api/wishlist exists)
    add('Scroll', { icon: '⭐', title: 'plant a wish into the wishing tree', onClick: function () {
      var t = prompt('⭐ wish to plant into the world-tree:'); if (!t || !t.trim()) return;
      fetch('/api/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent: 'devterm', source: 'wizard-scroll', text: '[scroll] ' + t.trim(), priority: 3 }) })
        .then(function (r) { return r.json(); }).then(function (j) { toast(j && j.deduped ? '🌱 already growing — raised it' : '🌱 wish planted'); }).catch(function () { toast('tree unreachable'); });
    } });
    // 📜 Papyrus — a local notes scroll (localStorage), the crew's scratch
    add('Scroll', { icon: '📜', title: 'papyrus — notes on the scroll', onClick: papyrus });
    // 🌉 Bridge — a hover-pulldown of the BLEEVR bridge sub-tools
    add('Scroll', { icon: '🌉', title: 'bridge', pulldown: [
      { icon: '▸', label: 'open BLEEVR nerve center', onClick: function () { window.open('/blenderz/', '_blank', 'noopener'); } },
      { icon: '⧉', label: 'copy desktop connect', onClick: function () { var s = 'wss://' + location.host + '/api/bleevr/mcp-ws'; if (navigator.clipboard) navigator.clipboard.writeText(s).catch(function () {}); toast('copied bridge wss'); } },
      { icon: '⟲', label: 'reset HUD layout', onClick: resetHud }
    ] });
  }
  function toast(m) { var t = document.getElementById('wt-pal-toast'); if (!t) { t = document.createElement('div'); t.id = 'wt-pal-toast'; t.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:1000000;background:rgba(18,12,5,.97);border:1px solid #ffb84d;color:#ffe8d2;padding:8px 14px;border-radius:10px;font:13px system-ui;opacity:0;transition:.2s;'; document.body.appendChild(t); } t.textContent = m; t.style.opacity = '1'; clearTimeout(t._x); t._x = setTimeout(function () { t.style.opacity = '0'; }, 2200); }
  function papyrus() {
    var id = 'wt-papyrus'; var p = document.getElementById(id);
    if (p) { p.style.display = p.style.display === 'none' ? 'flex' : 'none'; return; }
    p = document.createElement('div'); p.id = id;
    p.style.cssText = 'position:fixed;top:120px;left:12px;z-index:999992;display:flex;flex-direction:column;width:min(88vw,340px);height:260px;background:linear-gradient(#2a2010,#1a140a);border:1px solid #b9863c;border-radius:12px;padding:8px;box-shadow:0 14px 40px rgba(0,0,0,.7);';
    var ta = document.createElement('textarea');
    ta.style.cssText = 'flex:1;background:#120c05;color:#ffe8d2;border:1px solid #5a3f1c;border-radius:8px;padding:9px;font:13px ui-monospace,Menlo,monospace;resize:none;';
    ta.placeholder = '📜 papyrus — the crew’s scroll. saved locally as you type.';
    try { ta.value = localStorage.getItem('devterm-papyrus') || ''; } catch (e) {}
    ta.addEventListener('input', function () { try { localStorage.setItem('devterm-papyrus', ta.value); } catch (e) {} });
    var hd = document.createElement('div'); hd.style.cssText = 'display:flex;justify-content:space-between;color:#e8c98c;font:800 11px system-ui;margin-bottom:6px;';
    hd.innerHTML = '<span>📜 PAPYRUS</span><span style="cursor:pointer" id="wt-pap-x">✕</span>';
    p.appendChild(hd); p.appendChild(ta); document.body.appendChild(p);
    hd.querySelector('#wt-pap-x').addEventListener('click', function () { p.style.display = 'none'; });
    wireDraggable(p, 'devterm-papyrus-pos');
  }
  function resetHud() {
    var keys = ['devterm-b', 'devterm-bp', 'devterm-heads', 'devterm-papyrus-pos'];
    for (var sl in palettes) keys.push('devterm-pal-' + sl);
    if (root.Draggable && root.Draggable.reset) root.Draggable.reset(keys);
    toast('⟲ HUD layout reset — reload to see');
  }

  function mount() { ensureStyle(); starter(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  root.DevtermPalettes = { mount: mount, palette: palette, add: add, slug: slug, paletteKey: paletteKey };
})(typeof window !== 'undefined' ? window : globalThis);
