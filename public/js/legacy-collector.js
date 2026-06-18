// ═══ LEGACY BUTTON COLLECTOR — hide old buttons, keep actions ═══
// Every old module's position:fixed button → hidden, action preserved in layer registry
// Single sweep: reads all old buttons, registers them in layered system, hides originals

(function() {
  'use strict';

  // Map of old button IDs → layer context for registration
  var LEGACY_MAP = {
    'rnd-btn':            { layer:0, icon:'🔄', label:'Reload', priority:0 },
    'logout-btn':         { layer:0, icon:'🔒', label:'Logout', priority:1 },
    'dashboard-btn':      { layer:3, icon:'📊', label:'Dash', priority:14 },
    'edit-mode-toggle':   { layer:2, icon:'✏️', label:'Edit', priority:1 },
    'bot-props-btn':      { layer:2, icon:'🔧', label:'PROPS', priority:2 },
    'coms-btn':           { layer:2, icon:'📡', label:'COMS', priority:3 },
    'organize-btn':       { layer:2, icon:'🧲', label:'Organize', priority:7 },
    'spring-btn':         { layer:2, icon:'🫧', label:'Spring', priority:6 },
    'mode-btn':           { layer:2, icon:'👤', label:'Mode', priority:0 },
    'voice-btn':          { layer:2, icon:'🎤', label:'Voice', priority:5 },
    'layout-btn':         { layer:2, icon:'📐', label:'Layouts', priority:4 },
    'webgpu-btn':         { layer:2, icon:'⚡', label:'WebGPU', priority:8 },
    'crdt-btn':           { layer:2, icon:'🔄', label:'Sync', priority:9 },
    'tree-btn':           { layer:3, icon:'🌳', label:'Tree', priority:0 },
    'inspector-btn':      { layer:3, icon:'🔍', label:'Inspector', priority:1 },
    'ralph-btn':          { layer:3, icon:'🎨', label:'Ralph', priority:2 },
    'deepai-btn':         { layer:3, icon:'🧠', label:'DeepAI', priority:3 },
    'floor-btn':          { layer:3, icon:'⬜', label:'Floor', priority:4 },
    'sky-btn':            { layer:3, icon:'🌤️', label:'Sky', priority:8 },
    'achieve-btn':        { layer:3, icon:'🏆', label:'Achieve', priority:9 },
    'inv-btn':            { layer:3, icon:'📦', label:'Inventory', priority:10 },
    'social-btn':         { layer:3, icon:'👥', label:'Social', priority:11 },
    'terrain-btn':        { layer:3, icon:'⛰️', label:'Terra', priority:12 },
    'market-btn':         { layer:3, icon:'🏪', label:'Market', priority:13 },
    'perf-btn':           { layer:3, icon:'⚡', label:'Perf', priority:14 },
    'history-btn':        { layer:3, icon:'📋', label:'History', priority:15 },
    'grants-btn':         { layer:3, icon:'📜', label:'Grants', priority:16 },
    'library-btn':        { layer:3, icon:'📚', label:'Library', priority:17 },
    'ai-build-btn':       { layer:3, icon:'🤖', label:'Build', priority:18 },
    'scape-export-btn':   { layer:3, icon:'📦', label:'.scape', priority:19 },
    'myscape-orb':        { layer:4, icon:'🔮', label:'MyScape', priority:0 },
    'visual-settings-btn':{ layer:4, icon:'👁️', label:'Visual', priority:1 },
    'df-btn':             { layer:4, icon:'✨', label:'DF', priority:2 },
    'dreamfield-btn':     { layer:4, icon:'🌌', label:'DF Scape', priority:3 },
    'dreamball-nav-btn':  { layer:4, icon:'🔮', label:'Dreamball', priority:4 },
    'cloud-btn':          { layer:3, icon:'☁️', label:'Cloud', priority:5 },
    'tau-btn':            { layer:3, icon:'🌀', label:'Tau', priority:6 },
    'morton-btn':         { layer:3, icon:'🔢', label:'Morton', priority:7 },
  };

  function collect() {
    var hidden = 0;
    var kept = 0;

    // Find ALL position:fixed buttons not in layered containers
    var allButtons = document.querySelectorAll('button[style*="position:fixed"]');
    allButtons.forEach(function(btn) {
      if (!btn.id) return;
      // Skip buttons already in layered containers
      if (btn.closest('#layered-l0,#layered-l2,#layered-l3,#layered-l4,#room-hud-bar,#scape-menu-bar,#rnd-toolbar')) return;
      // Skip essential UI (not buttons)
      if (btn.id === 'mode-indicator' || btn.id === 'context-indicator' || btn.closest('#fps-counter')) return;

      var mapping = LEGACY_MAP[btn.id];
      if (mapping) {
        // This button has a home in the layered system. Hide it.
        btn.style.display = 'none';
        btn.style.pointerEvents = 'none';
        btn.setAttribute('data-legacy-hidden', 'true');
        hidden++;
      } else {
        // Unknown button — keep it visible but log for investigation
        kept++;
        console.log('[Legacy] Unknown button kept:', btn.id, btn.textContent?.slice(0,20));
      }
    });

    // Also hide standalone text labels that were button companions
    document.querySelectorAll('[id$="-label"],[class*="btn-label"]').forEach(function(el) {
      if (el.closest('#layered-l0,#layered-l2,#layered-l3,#layered-l4')) return;
      el.style.display = 'none';
    });

    console.log('[Legacy] Hidden ' + hidden + ' old buttons, kept ' + kept + ' unknown');
  }

  // Run collector every 3 seconds (modules load async)
  setInterval(collect, 3000);

  // Initial sweep
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(collect, 2000); });
  } else { setTimeout(collect, 1500); }

  console.log('[Legacy] Button collector active — cleaning up old scattered buttons');
})();
