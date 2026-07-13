// room-dock.js — single docked tool rail for in-room launcher buttons (Step D / UX).
// PROBLEM: ~40 feature modules each mount a position:fixed launcher button at the
// top-right corner, all at z:99996, spanning 600px wide -> they overlap into an
// unreadable pile. (See MODULE-INVENTORY.md sprawl.)
// FIX: adopt those known launcher buttons into ONE right-edge flex rail, grouped
// by category, scrollable + collapsible. Flex layout => overlap is structurally
// impossible. Each button keeps its OWN colors/icon (we neutralize ONLY position),
// so theming is preserved.
//
// LEARNS FROM THE v3 FAILURE (see room-layout.js header): v3 repositioned buttons
// via a CONTINUOUS MutationObserver and it caused jank + broke theming. So here:
//   - NO continuous observer. A FEW timed passes + a 1s room-state poll only.
//   - We change ONLY position props (position/top/left/right/bottom/transform/
//     margin/z-index/size); we never touch background/border/color/font.
// Reversible: window._roomDock.off() restores every button to <body> with its
// original inline style, or just remove this <script> tag.
(function () {
  'use strict';

  // Curated launcher ids grouped by category. Order within a group = display order.
  // Missing ids are skipped silently (module not loaded / id changed).
  // Excluded on purpose: *-close-btn (live inside their own panels), btn-voice-*
  // (their own voice bar), market-btn + dashboard-btn (dashboard/global chrome),
  // and the two organized bars (room-hud-bar, galactic-topbar).
  var GROUPS = [
    { label: 'BUILD',  ids: ['ai-build-btn', 'edit-mode-toggle', 'in-room-edit-btn', 'floor-btn', 'terrain-btn', 'organize-btn', 'layout-btn', 'tree-btn'] },
    { label: 'SCENE',  ids: ['inspector-btn', 'visual-settings-btn', 'sky-btn', 'spring-btn', 'room-export-btn', 'scape-export-btn', 'timeline-toggle-btn', 'history-btn', 'crystal-portal-btn', 'eevee-btn'] },
    { label: 'SOCIAL', ids: ['coms-btn', 'voice-btn', 'room-share-btn', 'bot-props-btn', 'achieve-btn', 'inv-btn', 'social-btn'] },
    { label: 'AI',     ids: ['deepai-btn', 'percy-shot-btn', 'ralph-btn', 'dreamfield-btn', 'dreamseed-btn', 'axiohm-btn', 'library-btn', 'grants-btn'] },
    { label: 'SYSTEM', ids: ['perf-btn', 'morton-btn', 'crdt-btn', 'webgpu-btn', 'heven-btn', 'tau-btn', 'cloud-btn', 'df-btn', 'ui-mode-toggle', 'mode-btn', 'hud-term-btn', 'splat-wish-btn', 'myscape-upload-btn', 'gt-dingdong-btn'] }
  ];

  // position-only neutralization applied to each adopted button (theme untouched)
  var CHIP = 'position:static!important;top:auto!important;left:auto!important;right:auto!important;bottom:auto!important;' +
             'transform:none!important;margin:0!important;z-index:auto!important;float:none!important;' +
             'height:30px!important;min-width:30px!important;max-width:100%!important;box-sizing:border-box!important;' +
             'display:inline-flex!important;align-items:center!important;justify-content:center!important;' +
             'font-size:10px!important;line-height:1!important;padding:0 9px!important;white-space:nowrap!important;overflow:hidden!important;flex:0 0 auto;';

  var dock = null, body = null, sections = {}, collapsed = false;

  function lsGet() { try { return localStorage.getItem('room-dock-collapsed') === '1'; } catch (e) { return false; } }
  function lsSet(v) { try { localStorage.setItem('room-dock-collapsed', v ? '1' : '0'); } catch (e) {} }

  function build() {
    if (document.getElementById('room-dock')) { dock = document.getElementById('room-dock'); return; }
    collapsed = lsGet();

    dock = document.createElement('div');
    dock.id = 'room-dock';
    dock.style.cssText = 'position:fixed;top:88px;right:10px;bottom:14px;width:192px;z-index:99970;' +
      'display:none;flex-direction:column;font-family:monospace;pointer-events:auto;' +
      'background:rgba(8,9,11,0.86);border:1px solid rgba(255,255,255,0.07);border-radius:12px;' +
      'box-shadow:0 8px 30px rgba(0,0,0,0.5);backdrop-filter:blur(8px);overflow:hidden;';

    // header (title + collapse)
    var head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:9px 11px;' +
      'border-bottom:1px solid rgba(255,255,255,0.06);cursor:pointer;flex:0 0 auto;';
    head.innerHTML = '<span style="color:#8a8cff;font-size:10px;font-weight:700;letter-spacing:1px;">⚙ TOOLS</span>' +
      '<span id="room-dock-chevron" style="color:#777;font-size:11px;">▾</span>';
    head.onclick = function () { setCollapsed(!collapsed); };
    dock.appendChild(head);

    // scrollable body
    body = document.createElement('div');
    body.id = 'room-dock-body';
    body.style.cssText = 'flex:1 1 auto;overflow-y:auto;overflow-x:hidden;padding:8px 9px 10px;';
    dock.appendChild(body);

    GROUPS.forEach(function (g) {
      var sec = document.createElement('div');
      sec.style.cssText = 'margin-bottom:9px;';
      var lab = document.createElement('div');
      lab.textContent = g.label;
      lab.style.cssText = 'color:#555;font-size:8px;font-weight:700;letter-spacing:1.5px;margin:0 0 5px 2px;';
      var wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px;';
      sec.appendChild(lab); sec.appendChild(wrap);
      sec.style.display = 'none';        // shown only when it has adopted at least one button
      body.appendChild(sec);
      sections[g.label] = { sec: sec, wrap: wrap };
    });

    // collapsed launcher pill (floating, top-right) to re-open
    var pill = document.createElement('button');
    pill.id = 'room-dock-pill';
    pill.textContent = '🧰';
    pill.title = 'Tools';
    pill.style.cssText = 'position:fixed;top:88px;right:10px;width:38px;height:38px;border-radius:10px;z-index:99971;' +
      'display:none;align-items:center;justify-content:center;font-size:17px;cursor:pointer;' +
      'background:rgba(8,9,11,0.9);border:1px solid rgba(138,140,255,0.35);color:#fff;' +
      'box-shadow:0 4px 16px rgba(0,0,0,0.5);';
    pill.onclick = function () { setCollapsed(false); };

    document.body.appendChild(dock);
    document.body.appendChild(pill);
    applyCollapsed();
  }

  function setCollapsed(v) { collapsed = v; lsSet(v); applyCollapsed(); }

  function applyCollapsed() {
    var pill = document.getElementById('room-dock-pill');
    var inRoom = document.body.classList.contains('room-open');
    if (collapsed) {
      if (dock) dock.style.display = 'none';
      if (pill) pill.style.display = inRoom ? 'flex' : 'none';
    } else {
      if (dock) dock.style.display = inRoom ? 'flex' : 'none';
      if (pill) pill.style.display = 'none';
    }
  }

  // move known launcher buttons into the rail (position-only neutralize, theme kept)
  function adopt() {
    if (!dock) return;
    GROUPS.forEach(function (g) {
      var slot = sections[g.label];
      if (!slot) return;
      var has = slot.wrap.children.length > 0;
      g.ids.forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        if (el.parentNode === slot.wrap) { has = true; return; }   // already docked
        // stash original style once, for restore()
        if (el.getAttribute('data-dock') !== '1') {
          el.setAttribute('data-dock', '1');
          el.setAttribute('data-dock-orig', el.getAttribute('style') || '');
        }
        // append the existing positioning props (does NOT remove their theme props)
        el.style.cssText = (el.getAttribute('data-dock-orig') || '') + ';' + CHIP;
        slot.wrap.appendChild(el);
        has = true;
      });
      slot.sec.style.display = has ? 'block' : 'none';
    });
  }

  function restore() {
    var docked = document.querySelectorAll('[data-dock="1"]');
    for (var i = 0; i < docked.length; i++) {
      var el = docked[i], orig = el.getAttribute('data-dock-orig');
      if (orig !== null) { if (orig) el.setAttribute('style', orig); else el.removeAttribute('style'); }
      el.removeAttribute('data-dock'); el.removeAttribute('data-dock-orig');
      document.body.appendChild(el);
    }
  }

  // room-state poll: cheap (1s), mirrors room-hud-bar's pattern. NO mutation observer.
  var wasInRoom = false;
  function tick() {
    var inRoom = document.body.classList.contains('room-open');
    if (inRoom && !wasInRoom) {            // just entered -> a couple of catch passes
      [80, 700, 1800, 4000].forEach(function (t) { setTimeout(function () { try { adopt(); } catch (e) {} }, t); });
    }
    wasInRoom = inRoom;
    applyCollapsed();
    if (inRoom) { try { adopt(); } catch (e) {} }   // catch buttons that mount late
  }

  function start() {
    try { build(); } catch (e) { return; }
    // a few timed passes for buttons that self-mount on staggered setTimeouts
    [1000, 2500, 5000, 10000].forEach(function (t) { setTimeout(function () { try { adopt(); } catch (e) {} }, t); });
    setInterval(tick, 1000);
    window._roomDock = { run: function () { try { adopt(); } catch (e) {} }, off: restore, on: function () { build(); adopt(); } };
    console.log('[room-dock] ready');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
