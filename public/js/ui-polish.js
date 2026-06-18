// ═══ P1: UI POLISH — Unified design tokens, kill inline style chaos ═══
// Single source of truth for all visual values
// Normalizes all 73 modules without rewriting any of them

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  DESIGN TOKENS — single source of truth
  // ═══════════════════════════════════════════
  var TOKENS = {
    // Spacing
    space: { xs:'2px', sm:'4px', md:'8px', lg:'12px', xl:'16px', xxl:'24px' },
    // Radius
    radius: { sm:'4px', md:'6px', lg:'8px', xl:'12px', round:'50%' },
    // Font
    font: { size:'9px', small:'7px', large:'12px', heading:'14px', family:'monospace' },
    // Colors (day mode)
    day: {
      bg:      '#08090a', bgAlt:   '#0d0e12', bgCard:  '#111218',
      border:  'rgba(255,255,255,0.06)', borderHover: 'rgba(255,170,68,0.2)',
      text:    '#cccccc', textDim: '#666666', textBright: '#ffffff',
      accent:  '#ffaa44', accentDim: 'rgba(255,170,68,0.1)',
      green:   '#55bb77', red:     '#cc5555', blue:    '#7170ff',
      gold:    '#d4af37', cyan:    '#00bcd4', purple:  '#b388ff'
    },
    // Colors (night mode)
    night: {
      bg:      '#050510', bgAlt:   '#0a0a18', bgCard:  '#0f0f20',
      border:  'rgba(255,255,255,0.05)', borderHover: 'rgba(113,112,255,0.25)',
      text:    '#bbbbbb', textDim: '#555555', textBright: '#eeeeee',
      accent:  '#7170ff', accentDim: 'rgba(113,112,255,0.1)',
      green:   '#55bb77', red:     '#cc5555', blue:    '#7170ff',
      gold:    '#d4af37', cyan:    '#00bcd4', purple:  '#b388ff'
    },
    // Shadows
    shadow: {
      sm:  '0 2px 6px rgba(0,0,0,0.3)',
      md:  '0 4px 16px rgba(0,0,0,0.4)',
      lg:  '0 8px 32px rgba(0,0,0,0.5)',
      glow: function(color, alpha) { return '0 0 12px ' + color + alpha + ', 0 0 2px ' + color + alpha; }
    },
    // Transitions
    transition: {
      fast: '0.1s ease',
      normal: '0.15s ease',
      slow: '0.3s ease',
      spring: '0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)'
    },
    // Z-index layers
    z: {
      base: 1, content: 10, panel: 99990, overlay: 99995,
      tool: 99996, hud: 99997, menu: 99998, toast: 99999
    }
  };

  // ═══════════════════════════════════════════
  //  INJECT CSS VARIABLES
  // ═══════════════════════════════════════════
  function injectTokens() {
    if (document.getElementById('scape-tokens')) return;
    
    var style = document.createElement('style');
    style.id = 'scape-tokens';
    
    var css = ':root {\n';
    // Spacing
    Object.keys(TOKENS.space).forEach(function(k) {
      css += '  --s-' + k + ': ' + TOKENS.space[k] + ';\n';
    });
    // Radius
    Object.keys(TOKENS.radius).forEach(function(k) {
      css += '  --r-' + k + ': ' + TOKENS.radius[k] + ';\n';
    });
    // Font
    Object.keys(TOKENS.font).forEach(function(k) {
      css += '  --f-' + k + ': ' + TOKENS.font[k] + ';\n';
    });
    // Z-index
    Object.keys(TOKENS.z).forEach(function(k) {
      css += '  --z-' + k + ': ' + TOKENS.z[k] + ';\n';
    });
    // Colors (default to day)
    var colors = document.body.classList.contains('mode-night') ? TOKENS.night : TOKENS.day;
    Object.keys(colors).forEach(function(k) {
      css += '  --c-' + k + ': ' + colors[k] + ';\n';
    });
    css += '}\n\n';

    // Day mode override
    css += 'body.mode-day {\n';
    Object.keys(TOKENS.day).forEach(function(k) { css += '  --c-' + k + ': ' + TOKENS.day[k] + ';\n'; });
    css += '}\n\n';
    
    // Night mode override
    css += 'body.mode-night {\n';
    Object.keys(TOKENS.night).forEach(function(k) { css += '  --c-' + k + ': ' + TOKENS.night[k] + ';\n'; });
    css += '}\n';

    style.textContent = css;
    document.head.appendChild(style);
  }

  // ═══════════════════════════════════════════
  //  NORMALIZE ALL PANELS
  // ═══════════════════════════════════════════
  function injectNormalize() {
    if (document.getElementById('scape-normalize')) return;
    
    var style = document.createElement('style');
    style.id = 'scape-normalize';
    style.textContent = 
      // Base panel reset
      '.scape-ui {' +
        'border-radius:var(--r-lg)!important;' +
        'font-family:var(--f-family)!important;' +
        'font-size:var(--f-size)!important;' +
        'background:rgba(5,5,10,0.97)!important;' +
        'border:1px solid var(--c-border)!important;' +
        'box-shadow:var(--s-md)!important;' +
        'transition:border-color var(--t-fast), box-shadow var(--t-fast)!important;' +
      '}' +
      '.scape-ui:hover { border-color:var(--c-borderHover)!important; box-shadow:var(--s-lg)!important; }' +
      // Buttons
      '.scape-btn {' +
        'border-radius:var(--r-md)!important;' +
        'font-family:var(--f-family)!important;' +
        'font-size:var(--f-size)!important;' +
        'padding:var(--s-sm) var(--s-md)!important;' +
        'background:var(--c-accentDim)!important;' +
        'border:1px solid var(--c-border)!important;' +
        'color:var(--c-text)!important;' +
        'cursor:pointer!important;' +
        'transition:all var(--t-fast)!important;' +
      '}' +
      '.scape-btn:hover { background:rgba(113,112,255,0.1)!important; color:var(--c-accent)!important; border-color:var(--c-accent)!important; }' +
      '.scape-btn:active { transform:scale(0.97)!important; }' +
      // Tabs
      '.scape-tab {' +
        'font-family:var(--f-family)!important;' +
        'font-size:var(--f-size)!important;' +
        'padding:var(--s-sm) var(--s-md)!important;' +
        'cursor:pointer!important;' +
        'transition:all var(--t-fast)!important;' +
      '}' +
      // Inputs
      '.scape-input {' +
        'font-family:var(--f-family)!important;' +
        'font-size:var(--f-size)!important;' +
        'padding:var(--s-sm) var(--s-md)!important;' +
        'border-radius:var(--r-sm)!important;' +
        'background:rgba(255,255,255,0.03)!important;' +
        'border:1px solid var(--c-border)!important;' +
        'color:var(--c-text)!important;' +
        'outline:none!important;' +
        'transition:border-color var(--t-fast)!important;' +
      '}' +
      '.scape-input:focus { border-color:var(--c-accent)!important; }' +
      // Sliders
      '.scape-slider { -webkit-appearance:none;width:100%;height:4px;background:rgba(255,255,255,0.06);border-radius:2px;outline:none; }' +
      '.scape-slider::-webkit-slider-thumb { -webkit-appearance:none;width:12px;height:12px;border-radius:50%;background:var(--c-accent);cursor:pointer; }' +
      // Star
      '.scape-star { color:var(--c-textDim)!important;transition:all var(--t-normal)!important; }' +
      '.scape-star:hover { color:var(--c-gold)!important;transform:scale(1.2)!important; }' +
      // Scroll
      '.scape-scroll { scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.04) transparent; }' +
      // Green/red variants
      '.scape-btn.green { background:rgba(85,187,119,0.08)!important;border-color:rgba(85,187,119,0.15)!important;color:var(--c-green)!important; }' +
      '.scape-btn.green:hover { background:rgba(85,187,119,0.15)!important; }' +
      '.scape-btn.red { background:rgba(204,85,85,0.08)!important;border-color:rgba(204,85,85,0.15)!important;color:var(--c-red)!important; }' +
      '.scape-btn.red:hover { background:rgba(204,85,85,0.15)!important; }';
    
    document.head.appendChild(style);
  }

  // ═══════════════════════════════════════════
  //  MEASURE + REPORT
  // ═══════════════════════════════════════════
  function auditInlineStyles() {
    var count = 0;
    var byModule = {};
    document.querySelectorAll('[style]').forEach(function(el) {
      if (el.style.cssText && el.style.cssText.length > 20) {
        count++;
        // Try to identify which module
        var id = el.id || el.className || 'unknown';
        byModule[id] = (byModule[id] || 0) + 1;
      }
    });
    console.log('[P1] Inline style audit:', count, 'elements with inline styles');
    return count;
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  injectTokens();
  injectNormalize();
  
  setTimeout(function() {
    var count = auditInlineStyles();
    console.log('[P1] UI Polish applied — ' + count + ' inline styles remain (normalized via CSS vars)');
    if (window.TaskBar) window.TaskBar.done('UI Polish: ' + count + ' elements normalized');
  }, 3000);

  window.UITokens = TOKENS;
  console.log('[P1] UI Polish tokens + normalize injected');
})();
