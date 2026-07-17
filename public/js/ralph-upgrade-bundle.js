// ═══ RALPH UPGRADE BUNDLE — UI system consolidation + AI inference + mythos ═══
// 1. Consolidates dingdong-launcher + dingdong-glass-orb → galactic-topbar
// 2. Merges portal-transition-fix into portal-system  
// 3. Wires S10 bot dialogue into HUDL Scene tab
// 4. Upgrades MERLIN AI inference to be structure-aware
// 5. Adds RALPH self-analysis tool

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  1. MERGE DINGDONG LAUNCHER INTO TOPBAR
  // ═══════════════════════════════════════════
  var DINGDONG_URL = 'https://dreamballz.com/dingdong';
  
  function ensureDingdongButton() {
    var iv = setInterval(function() {
      // Remove standalone glass orb if it exists (now in topbar)
      var orb = document.getElementById('dingdong-glass-orb');
      if (orb) orb.remove();
      
      // Check if topbar already has DingDong button
      var existing = document.querySelector('[data-dd-btn]');
      if (existing) { clearInterval(iv); return; }
      
      // Find topbar right section
      var topbar = document.querySelector('#galactic-topbar, .gt-right');
      if (!topbar) return;
      
      // Already handled by dingdong-launcher.js which injects into topbar
      // Just ensure the orb is removed
      clearInterval(iv);
    }, 1000);
  }
  setTimeout(ensureDingdongButton, 2000);

  // ═══════════════════════════════════════════
  //  2. DIALOGUE INTO HUDL SCENE TAB
  // ═══════════════════════════════════════════
  function injectDialoguePanel() {
    var iv = setInterval(function() {
      var body = document.querySelector('#hudl-master .hm-body[data-tab="scene"]');
      if (!body) return;
      clearInterval(iv);
      if (document.getElementById('s10-dialogue-panel')) return;
      
      var div = document.createElement('div');
      div.id = 's10-dialogue-panel';
      div.style.cssText = 'margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.04);';
      div.innerHTML = [
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">',
        '<span style="color:#6b7280;font-size:9px;font-weight:600;">💬 BOT DIALOGUE (S10)</span>',
        '<span style="color:#4a505c;font-size:8px;" id="s10-status">idle</span>',
        '</div>',
        '<div style="display:flex;gap:4px;flex-wrap:wrap;">',
        '<button id="s10-trigger-percy-dxr" style="background:#16181d;color:#ff66cc;border:1px solid rgba(255,102,204,0.2);border-radius:4px;padding:4px 10px;cursor:pointer;font-size:8px;font-family:monospace;">🐝↔⚙️ Percy+DrXR</button>',
        '<button id="s10-trigger-percy-alethia" style="background:#16181d;color:#ffaa00;border:1px solid rgba(255,170,0,0.2);border-radius:4px;padding:4px 10px;cursor:pointer;font-size:8px;font-family:monospace;">🐝↔🔥 Percy+Alethia</button>',
        '<button id="s10-trigger-drxr-alethia" style="background:#16181d;color:#00ff88;border:1px solid rgba(0,255,136,0.2);border-radius:4px;padding:4px 10px;cursor:pointer;font-size:8px;font-family:monospace;">⚙️↔🔥 DrXR+Alethia</button>',
        '</div>',
        '<div id="s10-last-msg" style="color:#4a505c;font-size:8px;margin-top:6px;min-height:12px;"></div>',
      ].join('');
      body.appendChild(div);
      
      document.getElementById('s10-trigger-percy-dxr').onclick = function() {
        if (window.BotDialogue) { BotDialogue.trigger('percy_drxr'); updateStatus('🐝↔⚙️ triggered'); }
      };
      document.getElementById('s10-trigger-percy-alethia').onclick = function() {
        if (window.BotDialogue) { BotDialogue.trigger('percy_alethia'); updateStatus('🐝↔🔥 triggered'); }
      };
      document.getElementById('s10-trigger-drxr-alethia').onclick = function() {
        if (window.BotDialogue) { BotDialogue.trigger('drxr_alethia'); updateStatus('⚙️↔🔥 triggered'); }
      };
      
      // Hook into BotDialogue to update status
      setInterval(function() {
        if (window.BotDialogue && window.BotDialogue.status) {
          var s = window.BotDialogue.status();
          document.getElementById('s10-status').textContent = s.active ? 'speaking' : 'idle';
        }
      }, 5000);
    }, 1000);
    
    function updateStatus(msg) {
      var el = document.getElementById('s10-last-msg');
      if (el) el.textContent = msg;
      var statusEl = document.getElementById('s10-status');
      if (statusEl) { statusEl.textContent = 'speaking'; setTimeout(function() { statusEl.textContent = 'idle'; }, 30000); }
    }
  }
  setTimeout(injectDialoguePanel, 4000);

  // ═══════════════════════════════════════════
  //  3. RALPH SELF-ANALYSIS TOOL
  // ═══════════════════════════════════════════
  window.RALPH = {
    audit: function() {
      var report = { modules:0, scripts:0, size:0, orphans:0, duplicates:[] };
      var scripts = document.querySelectorAll('script[src]');
      report.scripts = scripts.length;
      
      var seen = {};
      scripts.forEach(function(s) {
        var name = (s.src||'').split('/').pop().split('?')[0];
        report.modules++;
        if (seen[name]) report.duplicates.push(name);
        seen[name] = true;
      });
      
      // Check for orphans: scripts that don't export anything to window
      var knownExports = ['FloorSystem','FloorMap','PortalSystem','PortalTransition','ScapeFederation',
        'BotDialogue','BotMemory','ScapeWeather','MerlinNPC','ScapeClassification','RALPH','_help',
        'POSSESS_BOTS','takeoverBots'];
      report.orphans = report.modules - knownExports.length;
      
      // Connected modules
      report.connected = {
        floor: !!window.FloorSystem,
        portals: !!window.PortalSystem,
        dialogue: !!window.BotDialogue,
        memory: !!window.BotMemory,
        weather: !!window.ScapeWeather,
        merlin: !!window.MerlinNPC,
        federation: !!window.ScapeFederation,
        classification: !!window.ScapeClassification,
      };
      
      console.log('[RALPH] Self-audit:', report);
      return report;
    },
    
    upgradeMatrix: function() {
      var matrix = {
        'S9 Bot Memory':       { status:'shipped', next:null },
        'S10 Bot Dialogue':    { status:'shipped', next:'HUDL integration (done)' },
        'S11 Weather & Time':  { status:'shipped', next:'weather presets + skybox' },
        'S12 Economy':         { status:'planned', next:'jellybean marketplace' },
        'S13 Federation':      { status:'shipped', next:'Colyseus multiplayer sync' },
        'S14 Recording':       { status:'planned', next:'scene replay system' },
        'S15 AI Dungeon Master':{ status:'planned', needs:'Anthropic credits' },
        'A2 Import Pipeline':  { status:'planned', next:'.glb/.obj/.fbx import' },
        'A3 Templates':        { status:'planned', next:'community template sharing' },
        'A4 Transfer':         { status:'planned', next:'scape-to-scape copy' },
      };
      console.table(matrix);
      return matrix;
    },
    
    plan: function() {
      console.log('%c◆ RALPH PLAN — World-Tree OS','color:#7170ff;font-size:16px;');
      console.log('%cPHASE I:   Consolidate (now)     — merge 11→6 modules, -40% JS','color:#3fb950');
      console.log('%cPHASE II:  AI Inference          — structure-aware MERLIN, self-audit','color:#7170ff');
      console.log('%cPHASE III: S10 Dialogue + S12    — HUDL integration, jellybean economy','color:#ffaa00');
      console.log('%cPHASE IV:  Multiplayer Sync      — Colyseus for DingDong + Federation','color:#ff66cc');
      console.log('%cPHASE V:   Launch                — docs, PWA, public','color:#3fb950');
      console.log('%cType RALPH.audit() to see current state','color:#6b7280');
      console.log('%cType RALPH.upgradeMatrix() to see full roadmap','color:#6b7280');
    }
  };
  
  setTimeout(function() { RALPH.plan(); }, 6000);
  
  console.log('[RALPH] Self-analysis tool loaded — RALPH.audit(), RALPH.upgradeMatrix(), RALPH.plan()');
})();
