// ═══ MODULE LOADER — single entry point for all active modules ═══
// Loads all modules that are on disk regardless of HTML state
(function() {
  'use strict';
  
  var MODULES = [
    // Core
    'app.js',
    // Bots
    'npc-bots.js','bot-swarm.js','bot-possession.js','scape-hover-props.js','sovrian-npcs.js','sovrian-spawner.js',
    // Dreamfield
    'morton-index.js','dm2-dm4.js','dm5-dm7.js','dm8-dm10.js','splat-loader.js',
    // UI
    'mode-system.js','room-hud-bar.js','task-status-bar.js','menu-bar-clean.js','panel-factory.js','composable-ui.js',
    // Camera
    'visual-settings.js','cam-switcher.js','the-one-camera.js',
    // Tools
    'scene-inspector.js','room-chat-v3.js','wishlist-pipeline.js','wishing-tree.js',
    'deep-ai.js','upload-tool.js','upload-super.js','terminal-panel.js',
    // Audio
    'pirate-radio.js',
    // Scape
    'control-room.js','myscape.js',
    // Perf
    'heven-optimizer.js',
  ];

  var loaded = 0;
  MODULES.forEach(function(mod) {
    var path = 'js/' + mod;
    if (document.querySelector('script[src="' + path + '"]')) {
      loaded++; return;
    }
    var s = document.createElement('script');
    s.src = path; s.async = false;
    s.onload = function() { loaded++; };
    s.onerror = function() { console.warn('[Loader] Failed:', mod); loaded++; };
    document.head.appendChild(s);
  });

  console.log('[Loader] Loading ' + MODULES.length + ' modules...');
  setTimeout(function() { console.log('[Loader] ' + loaded + '/' + MODULES.length + ' modules loaded'); }, 5000);
})();
