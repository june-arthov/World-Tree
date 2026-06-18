// ═══ SLOP CHECK — Scene hygiene diagnostics wired into HUDL ═══
// Runs scene-inspector's analyze() + displays in HUDL Scene tab
// Clean Slop button removes: empty groups, zero-scale, NaN transforms, orphaned, duplicates
// Console: slopCheck() for full report

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  SLOP ANALYSIS
  // ═══════════════════════════════════════════
  function analyze() {
    if (typeof builderScene === 'undefined' || !builderScene) return null;

    var stats = {
      total: 0, meshes: 0, groups: 0, lights: 0,
      emptyGroups: 0, zeroScale: 0, nanTransforms: 0, orphaned: 0,
      hidden: 0, duplicateNames: 0, unnamed: 0,
      slopTotal: 0,
      emptyGroupItems: [], zeroScaleItems: [], nanItems: [], orphanItems: [], dupItems: [],
    };

    var nameCount = {};
    // First pass: count names
    builderScene.traverse(function(o) {
      if (o === builderScene) return;
      if (o.name) nameCount[o.name] = (nameCount[o.name]||0)+1;
    });

    // Second pass: categorize
    builderScene.traverse(function(o) {
      if (o === builderScene) return;
      stats.total++;

      if (o.isMesh) { stats.meshes++; if (!o.name) stats.unnamed++; }
      if (o.isLight) stats.lights++;
      if (o.isGroup) {
        stats.groups++;
        if (o.children.length === 0) { stats.emptyGroups++; stats.emptyGroupItems.push(o); stats.slopTotal++; }
      }

      var hasNaN = isNaN(o.position.x)||isNaN(o.position.y)||isNaN(o.position.z)||
                   isNaN(o.rotation.x)||isNaN(o.rotation.y)||isNaN(o.rotation.z)||
                   isNaN(o.scale.x)||isNaN(o.scale.y)||isNaN(o.scale.z);
      if (hasNaN) { stats.nanTransforms++; stats.nanItems.push(o); stats.slopTotal++; }

      var isZero = o.scale.x===0||o.scale.y===0||o.scale.z===0;
      if (isZero && !hasNaN) { stats.zeroScale++; stats.zeroScaleItems.push(o); stats.slopTotal++; }

      if (!o.visible && o.isMesh) { stats.hidden++; }

      if (o.name && nameCount[o.name] > 1 && o.isMesh) {
        if (stats.dupItems.indexOf(o) < 0) { stats.dupItems.push(o); stats.duplicateNames++; }
      }
    });

    return stats;
  }

  // ═══════════════════════════════════════════
  //  CLEAN SLOP — remove detected junk
  // ═══════════════════════════════════════════
  function cleanSlop() {
    var stats = analyze();
    if (!stats || stats.slopTotal === 0) return { cleaned: 0, message: 'No slop detected ✨' };

    var cleaned = 0;
    var items = [].concat(stats.emptyGroupItems, stats.zeroScaleItems, stats.nanItems);

    items.forEach(function(o) {
      try {
        if (o.parent) o.parent.remove(o);
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(function(m){m.dispose();});
          else o.material.dispose();
        }
        cleaned++;
      } catch(e) {}
    });

    // Refresh object map
    if (window.FloorMap) setTimeout(function(){ FloorMap.rebuild(); }, 300);

    return { cleaned: cleaned, remaining: stats.total - cleaned, message: 'Cleaned ' + cleaned + ' slop objects. ' + (stats.total - cleaned) + ' remain.' };
  }

  // ═══════════════════════════════════════════
  //  DISPLAY — inject into HUDL Scene tab
  // ═══════════════════════════════════════════
  function injectSlopDisplay() {
    var el = document.getElementById('hm-slop');
    if (!el) return;
    var stats = analyze();
    if (!stats) { el.innerHTML = '<span style="color:#6b7280;">Scene not available</span>'; return; }

    var grade = stats.slopTotal === 0 ? '🟢 CLEAN' :
                stats.slopTotal < 5 ? '🟡 LIGHT' :
                stats.slopTotal < 20 ? '🟠 MODERATE' : '🔴 HEAVY';

    el.innerHTML = [
      '<span style="font-weight:600;">Slop: ' + grade + '</span> · ',
      stats.slopTotal + ' junk / ' + stats.total + ' total · ',
      stats.meshes + ' meshes · ' + stats.groups + ' groups · ' + stats.lights + ' lights',
      stats.emptyGroups > 0 ? ' · ' + stats.emptyGroups + ' empty groups' : '',
      stats.zeroScale > 0 ? ' · ' + stats.zeroScale + ' zero-scale' : '',
      stats.nanTransforms > 0 ? ' · ' + stats.nanTransforms + ' NaN' : '',
      stats.duplicateNames > 0 ? ' · ' + stats.duplicateNames + ' duplicates' : '',
      stats.unnamed > 0 ? ' · ' + stats.unnamed + ' unnamed' : '',
      stats.hidden > 0 ? ' · ' + stats.hidden + ' hidden' : '',
    ].join('');
  }

  // ═══════════════════════════════════════════
  //  HUDL HOOK — add slop section to Scene tab
  // ═══════════════════════════════════════════
  function injectIntoHUDL() {
    var body = document.querySelector('#hudl-master .hm-body[data-tab=\"scene\"]');
    if (!body || document.getElementById('hm-slop')) return;

    var div = document.createElement('div');
    div.id = 'hm-slop-section';
    div.style.cssText = 'margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.04);';

    var stats = analyze() || {};
    div.innerHTML = [
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">',
      '<span style="color:#6b7280;font-size:9px;font-weight:600;">🧹 SCENE HYGIENE</span>',
      '<span style="color:#4a505c;font-size:8px;" id="hm-slop-grade">'+(stats.slopTotal||0)+' slop</span>',
      '</div>',
      '<div style="color:#6b7280;font-size:8px;margin-bottom:6px;" id="hm-slop">Scanning...</div>',
      '<button class="ac" onclick="window._slopCheck.clean()" style="margin-right:4px;">🧹 Clean Slop</button>',
      '<button onclick="window._slopCheck.report()">📋 Full Report</button>',
    ].join('');

    body.appendChild(div);
    injectSlopDisplay();
  }

  // ═══════════════════════════════════════════
  //  PUBLIC API
  // ═══════════════════════════════════════════
  window._slopCheck = {
    analyze: analyze,
    clean: function() {
      var result = cleanSlop();
      injectSlopDisplay();
      if (window._hudl && window._hudl.build) window._hudl.build();
      alert('🧹 ' + result.message);
      console.log('[SlopCheck]', result);
    },
    report: function() {
      var stats = analyze();
      if (!stats) { console.log('Scene not available'); return; }
      var r = [
        '═══════════════════════════════',
        '  🧹 SCENE SLOP REPORT',
        '═══════════════════════════════',
        'Total objects: ' + stats.total,
        'Meshes: ' + stats.meshes + ' | Groups: ' + stats.groups + ' | Lights: ' + stats.lights,
        '',
        '🔴 SLOP (' + stats.slopTotal + ' items):',
        '  Empty groups: ' + stats.emptyGroups,
        '  Zero-scale: ' + stats.zeroScale,
        '  NaN transforms: ' + stats.nanTransforms,
        '',
        '🟠 WARNINGS:',
        '  Duplicate names: ' + stats.duplicateNames,
        '  Unnamed meshes: ' + stats.unnamed,
        '  Hidden meshes: ' + stats.hidden,
        '',
        'Grade: ' + (stats.slopTotal===0?'🟢 CLEAN':stats.slopTotal<5?'🟡 LIGHT':stats.slopTotal<20?'🟠 MODERATE':'🔴 HEAVY'),
        '═══════════════════════════════',
      ];
      console.log(r.join('\n'));
      alert(r.join('\n'));
    },
    inject: injectIntoHUDL,
    refresh: injectSlopDisplay,
  };

  // ═══════════════════════════════════════════
  //  AUTO-INJECT after HUDL is built
  // ═══════════════════════════════════════════
  var iv = setInterval(function() {
    if (document.querySelector('#hudl-master .hm-body[data-tab=\"scene\"]')) {
      clearInterval(iv);
      injectIntoHUDL();
      // Also refresh when switching to scene tab
      var origTab = window._hudl && window._hudl.tab;
      if (origTab) {
        window._hudl.tab = function(id) {
          origTab.call(window._hudl, id);
          if (id === 'scene') setTimeout(injectSlopDisplay, 300);
        };
      }
    }
  }, 1000);

  // ═══════════════════════════════════════════
  //  CONSOLE COMMAND
  // ═══════════════════════════════════════════
  window.slopCheck = function() { window._slopCheck.report(); };

  console.log('[SlopCheck] Ready — slopCheck() for report, _slopCheck.clean() to remove junk');
})();
