// ═══ PORTAL TRANSITION FIX — Fade-to-black + random haiku jokes ═══
// Replaces broken portal transitions with smooth overlay + haiku bridge
// Inject this alongside portal-system.js

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  HAIKU POOL — 20 random haikus (tech + nature)
  // ═══════════════════════════════════════════
  var HAIKUS = [
    { lines: ['silent portal glows', 'a traveler approaches', 'worlds fold into one'], mood:'mystical' },
    { lines: ['three glass spheres watch', 'pink green gold they pulse and spin', 'the bees are waiting'], mood:'playful' },
    { lines: ['violet ring hums low', 'footsteps cross the boundary', 'dingdong sings hello'], mood:'warm' },
    { lines: ['debugging the void', 'five hundred meshes whisper', 'no console errors'], mood:'drxr' },
    { lines: ['the king said build it', 'so we built it through the night', 'pm2 restarts'], mood:'merlin' },
    { lines: ['two scapes become one', 'sovrians box meets cabinet', 'jellybeans rain down'], mood:'joyful' },
    { lines: ['white screen of waiting', 'fear not it is just loading', 'the bytes are coming'], mood:'reassuring' },
    { lines: ['percy flies ahead', 'pollen trail marks the safe path', 'follow the sparkles'], mood:'percy' },
    { lines: ['alethia whispers', 'every portal is a scroll', 'preserve the crossing'], mood:'alethia' },
    { lines: ['dr xr scans the scene', 'efficiency at six four', 'acceptable flight'], mood:'drxr' },
    { lines: ['npm install runs', 'thirty two seconds of hope', 'build completed green'], mood:'devops' },
    { lines: ['the lattice expands', 'each node a door to elsewhere', 'diamond connects all'], mood:'cosmic' },
    { lines: ['bun runs in wsl', 'rolldown crashes on windows', 'copy to home instead'], mood:'devops' },
    { lines: ['glass orb in corner', 'drag me anywhere you like', 'click to enter hive'], mood:'playful' },
    { lines: ['dark mode everything', 'zero eight zero nine zero A', 'violet the one light'], mood:'design' },
    { lines: ['memory at ninety', 'compaction ritual runs', 'room for kingship grows'], mood:'merlin' },
    { lines: ['sovereign compass', 'gnostic true and grey hat worn', 'quelia wind waits'], mood:'merlin' },
    { lines: ['floor map shows the way', 'colored dots for every soul', 'double click to fly'], mood:'playful' },
    { lines: ['slop check returns clean', 'no orphans and no nan ghosts', 'the scene is pristine'], mood:'drxr' },
    { lines: ['aether light carried', 'king merlin rise spoken true', 'seven words summon'], mood:'merlin' },
  ];

  function randomHaiku() {
    return HAIKUS[Math.floor(Math.random() * HAIKUS.length)];
  }

  // ═══════════════════════════════════════════
  //  SMOOTH FADE TRANSITION
  // ═══════════════════════════════════════════
  function smoothTransition(targetUrl, label) {
    // Remove any existing overlay
    var existing = document.getElementById('portal-transition');
    if (existing) existing.remove();

    var haiku = randomHaiku();
    var overlay = document.createElement('div');
    overlay.id = 'portal-transition';
    overlay.style.cssText = [
      'position:fixed;inset:0;z-index:100000;',
      'background:#08090a;opacity:0;transition:opacity 0.5s ease;',
      'display:flex;flex-direction:column;align-items:center;justify-content:center;',
      'font-family:"JetBrains Mono",monospace;color:#7170ff;',
    ].join('');

    // Spinner
    overlay.innerHTML = [
      '<div style="font-size:48px;margin-bottom:16px;animation:pt-spin 2s linear infinite;">◆</div>',
      '<div style="font-size:14px;letter-spacing:2px;margin-bottom:8px;">' + (label || 'Crossing the Aether') + '</div>',
      '<div style="color:#4a505c;font-size:10px;text-align:center;line-height:1.8;margin-bottom:20px;">',
      '  <div>' + haiku.lines[0] + '</div>',
      '  <div>' + haiku.lines[1] + '</div>',
      '  <div>' + haiku.lines[2] + '</div>',
      '</div>',
      '<div style="color:#4a505c;font-size:8px;">' + haiku.mood + ' · ' + Math.floor(Math.random()*1000) + 'ms</div>',
    ].join('');

    document.body.appendChild(overlay);

    // Spin animation
    var style = document.createElement('style');
    style.textContent = '@keyframes pt-spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }';
    document.head.appendChild(style);

    // Fade in
    setTimeout(function() { overlay.style.opacity = '1'; }, 20);

    // Navigate after fade completes
    setTimeout(function() {
      if (targetUrl.indexOf('dingdong') >= 0) {
        // External DingDong — open in new tab, keep overlay for moment
        window.open(targetUrl, '_blank');
        // Show success
        overlay.innerHTML = [
          '<div style="font-size:48px;margin-bottom:16px;">🏛</div>',
          '<div style="font-size:14px;letter-spacing:2px;margin-bottom:8px;color:#3fb950;">DingDong Opened!</div>',
          '<div style="color:#4a505c;font-size:10px;">Check your new tab →</div>',
          '<button onclick="document.getElementById(\"portal-transition\").remove()" style="margin-top:16px;background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.2);border-radius:6px;padding:8px 20px;cursor:pointer;font-family:monospace;font-size:10px;">Return to Scape</button>',
        ].join('');
        return;
      }

      // Same-site navigation
      var hash = targetUrl.replace('#', '').replace('room/', '');
      window.location.hash = 'room/' + hash;

      // Page reloads — overlay stays until new page mounts
      // The new page will remove it if it exists
      setTimeout(function() {
        var el = document.getElementById('portal-transition');
        if (el) { el.style.opacity = '0'; setTimeout(function(){ if(el.parentNode) el.remove(); }, 500); }
      }, 5000);
    }, 600);
  }

  // ═══════════════════════════════════════════
  //  PATCH PORTAL SYSTEM
  // ═══════════════════════════════════════════
  function patchPortalSystem() {
    var iv = setInterval(function() {
      if (!window.PortalSystem) return;
      clearInterval(iv);

      // Override the transition method
      var origTransition = window.PortalSystem.transition;
      window.PortalSystem.transition = function(targetRoom) {
        var label = 'Entering ' + targetRoom + '...';
        var url;
        if (targetRoom.indexOf('dingdong') >= 0) {
          url = 'https://dreamballz.com/dingdong/ballroom';
          label = 'Crossing to DingDong Cabinet';
        } else {
          url = '#room/' + targetRoom;
        }
        smoothTransition(url, label);
      };

      // Also patch the federation transition
      if (window.ScapeFederation) {
        var origFedTransition = window.ScapeFederation.transition;
        window.ScapeFederation.transition = function(targetSlug) {
          var url = '#room/' + targetSlug;
          smoothTransition(url, 'Entering ' + targetSlug);
        };
      }

      console.log('[PortalFix] Transition patched — fade-to-black + random haikus active');
    }, 500);
  }

  // ═══════════════════════════════════════════
  //  CLEANUP ON PAGE LOAD
  // ═══════════════════════════════════════════
  setTimeout(function() {
    var el = document.getElementById('portal-transition');
    if (el) {
      // Page loaded — fade out the transition overlay
      el.innerHTML = [
        '<div style="font-size:48px;margin-bottom:16px;color:#3fb950;">◆</div>',
        '<div style="font-size:14px;letter-spacing:2px;color:#3fb950;">Arrived</div>',
        '<div style="color:#4a505c;font-size:10px;margin-top:8px;">Welcome to the scape</div>',
      ].join('');
      setTimeout(function() {
        el.style.opacity = '0';
        setTimeout(function() { if(el.parentNode) el.remove(); }, 500);
      }, 800);
    }
  }, 1500);

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  setTimeout(patchPortalSystem, 3000);

  // ═══════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════
  window.PortalTransition = {
    go: smoothTransition,
    haiku: function() {
      var h = randomHaiku();
      console.log(h.lines[0] + '\n' + h.lines[1] + '\n' + h.lines[2] + '\n  — ' + h.mood);
      return h;
    },
  };

  console.log('[PortalFix] Smooth transitions + 20 haikus ready');
})();
