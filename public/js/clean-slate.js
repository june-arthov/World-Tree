// ═══ CLEAN SLATE — Strip to functional core, hide broken fluff ═══
// Audit: which buttons actually work? Keep only those.
// "Back in time" — roll to minimal useful state. The gones return.

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  MODULE HEALTH AUDIT
  // ═══════════════════════════════════════════
  function auditAll() {
    var results = {};
    // Test each global that modules expose
    var checks = {
      'Mode System':     function(){ return !!(window.ModeController && window.ModeController.toggleMode); },
      'Chat':            function(){ return !!(window.RoomChat && window.RoomChat.toggle); },
      'Visual Settings': function(){ return !!(window.VisualSettings && window.VisualSettings.toggle); },
      'Wishing Tree':    function(){ return !!(window.WishingTree && window.WishingTree.plant); },
      'Scene Inspector': function(){ return !!(window.SceneInspector && window.SceneInspector.toggle); },
      'Floor System':    function(){ return !!(window.FloorSystem && window.FloorSystem.showPanel); },
      'Sky System':      function(){ return !!(window.SkySystem && window.SkySystem.setTime); },
      'Ralph Painter':   function(){ return !!(window.RalphPainter && window.RalphPainter.activate); },
      'Deep AI':         function(){ return !!(window.LLMBridge && window.LLMBridge.query); },
      'BOT PROPS':       function(){ return !!(window.BotProps && window.BotProps.toggle); },
      'COMS':            function(){ return !!(window.COMS && window.COMS.toggle); },
      'Morton Index':    function(){ return !!(window.MortonIndex && window.MortonIndex._ready); },
      'Tau Timeline':    function(){ return !!(window.TauTimeline && window.TauTimeline._active); },
      'Cloud Awareness': function(){ return !!(window.CloudAwareness && window.CloudAwareness.updateFrustum); },
      'WebGPU':          function(){ return !!(window.WebGPUPipeline && window.WebGPUPipeline.isAvailable()); },
      'CRDT Sync':       function(){ return !!(window.CRDTSync && window.CRDTSync._synced !== undefined); },
      'Spring Engine':   function(){ return !!(window.SpringEngine && window.SpringEngine.animateTo); },
      'Focus Mode':      function(){ return !!(window.FocusMode && window.FocusMode.enter); },
      'Smart Layouts':   function(){ return !!(window.SmartLayouts && window.SmartLayouts.load); },
      'Gestures':        function(){ return !!(window.GestureSystem && window.GestureSystem.init); },
      'Voice':           function(){ return !!(window.VoiceCommands && window.VoiceCommands.start); },
      'Sound':           function(){ return !!(window.UISound && window.UISound.click); },
      'Haptics':         function(){ return !!(window.Haptics && window.Haptics.vibrate); },
      'Achievements':    function(){ return !!(window.Achievements && window.Achievements.unlock); },
      'Inventory':       function(){ return !!(window.Inventory && window.Inventory.add); },
      'Social':          function(){ return !!(window.Social && window.Social.addFriend); },
      'AutoDocs':        function(){ return !!(window.AutoDocs && window.AutoDocs.generate); },
      'Terrain Gen':     function(){ return !!(window.TerrainGen && window.TerrainGen.generate); },
      'Scene Builder':   function(){ return !!(window.SceneBuilder && window.SceneBuilder.build); },
      'Portal Conduction': function(){ return !!(window.PortalConduction && window.PortalConduction.createLink); },
      'MyScape':         function(){ return !!(window.MyScape && window.MyScape.open); },
      'Context Router':  function(){ return !!(window.ContextRouter && window.ContextRouter.getContext); },
      'Layered UI':      function(){ return !!(window.LayeredUI && window.LayeredUI.build); },
      'Mind Map':        function(){ return !!(window.MindMap && window.MindMap.toggle); },
      'Analytics':       function(){ return !!(window.Analytics && window.Analytics.getCurrent); },
      'Audio DJ':        function(){ return !!(window.AudioDJ && window.AudioDJ.playTrack); },
      'Error Recovery':  function(){ return !!(window.ErrorRecovery && window.ErrorRecovery._wsReconnectAttempts !== undefined); },
      'Triforce Lobes':  function(){ return !!(window.TriforceLobes && window.TriforceLobes.get); },
      'Mirror Law':      function(){ return !!(window.MirrorLaw && window.MirrorLaw._active); },
      'Dreamfield Scape': function(){ return !!(window.DreamfieldScape && window.DreamfieldScape._initialized); },
      'Marketplace':     function(){ return !!(window.Marketplace && window.Marketplace.publish); },
      'Bot Swarm':       function(){ return !!(window.BotSwarm && window.BotSwarm._bots); },
      'Physics':         function(){ return !!(window.PhysicsEngine && window.PhysicsEngine._world); },
      'NavMesh':         function(){ return !!(window.NavmeshBaker && window.NavmeshBaker._walkable); },
      'P2P Network':     function(){ return !!(window.P2PNetwork && window.P2PNetwork._peers); },
      'VR System':       function(){ return !!(window.VRSystem && window.VRSystem._session !== undefined); },
      'Timeline':        function(){ return !!(window.SceneTimeline && window.SceneTimeline._history); },
      'Agent Terminal':  function(){ return !!(window.AgentTerminal && window.AgentTerminal.toggle); },
      'Wishlist Pipeline': function(){ return !!(window.WishlistPipeline && window.WishlistPipeline.submit); },
    };

    var working = 0, broken = 0;
    Object.keys(checks).forEach(function(name) {
      try {
        results[name] = checks[name]();
        if (results[name]) working++; else broken++;
      } catch(e) { results[name] = false; broken++; }
    });

    console.log('[CleanSlate] Audit: ' + working + ' working, ' + broken + ' broken/missing');
    return { results: results, working: working, broken: broken, total: Object.keys(checks).length };
  }

  // ═══════════════════════════════════════════
  //  CLEAN SLATE — hide non-functional, keep gems
  // ═══════════════════════════════════════════
  function applyCleanSlate() {
    var audit = auditAll();

    // Hide ALL scattered UI first
    document.querySelectorAll('button[style*="position:fixed"]').forEach(function(btn) {
      if (btn.closest('#layered-l0, #layered-l2, #layered-l3, #layered-l4, #room-hud-bar, #clean-slate-hud')) return;
      if (btn.id === 'mindmap-btn' || btn.id === 'clean-slate-btn') return;
      btn.style.display = 'none';
    });

    // Show the Clean Slate HUD
    buildCleanSlateHUD(audit);

    // Hide sci-fi scanlines if too heavy
    var scifi = document.getElementById('scifi-theme');
    if (scifi) scifi.disabled = true;

    console.log('[CleanSlate] Applied — ' + audit.working + ' features active');
  }

  // ═══════════════════════════════════════════
  //  CLEAN SLATE HUD — minimal, functional
  // ═══════════════════════════════════════════
  function buildCleanSlateHUD(audit) {
    var existing = document.getElementById('clean-slate-hud');
    if (existing) existing.remove();

    var hud = document.createElement('div');
    hud.id = 'clean-slate-hud';
    hud.style.cssText = 
      'position:fixed;bottom:40px;left:50%;transform:translateX(-50%);z-index:99998;' +
      'display:flex;gap:8px;padding:8px 16px;border-radius:20px;' +
      'background:rgba(5,5,10,0.92);border:1px solid rgba(255,255,255,0.08);' +
      'font-family:monospace;backdrop-filter:blur(8px);';

    // Only show PROVEN working modules
    var proven = [];
    if (audit.results['Mode System'])     proven.push({icon:'👤',label:'Mode',fn:function(){window.ModeController.toggleMode();}});
    if (audit.results['Chat'])            proven.push({icon:'💬',label:'Chat',fn:function(){window.RoomChat.toggle();}});
    if (audit.results['Visual Settings']) proven.push({icon:'👁️',label:'View',fn:function(){window.VisualSettings.toggle();}});
    if (audit.results['Scene Inspector']) proven.push({icon:'🔍',label:'Inspect',fn:function(){window.SceneInspector.toggle();}});
    if (audit.results['BOT PROPS'])       proven.push({icon:'🔧',label:'Bots',fn:function(){window.BotProps.toggle();}});
    if (audit.results['Agent Terminal'])  proven.push({icon:'⚡',label:'Term',fn:function(){window.AgentTerminal.toggle();}});
    if (audit.results['Ralph Painter'])   proven.push({icon:'🎨',label:'Paint',fn:function(){window.RalphPainter.activate();}});
    if (audit.results['Wishing Tree'])    proven.push({icon:'🌳',label:'Wishes',fn:function(){window._treeToggle ? window._treeToggle() : null;}});
    if (audit.results['MyScape'])         proven.push({icon:'🔮',label:'MyScape',fn:function(){window.MyScape.open('player');}});
    proven.push({icon:'🧠',label:'All',fn:function(){ if(window.MindMap)window.MindMap.toggle(); }, accent:true});

    proven.forEach(function(item) {
      var btn = document.createElement('button');
      btn.textContent = item.icon + ' ' + item.label;
      btn.title = item.label;
      btn.style.cssText = 
        'background:'+(item.accent?'rgba(113,112,255,0.15)':'rgba(255,255,255,0.03)')+';' +
        'border:1px solid '+(item.accent?'rgba(113,112,255,0.3)':'rgba(255,255,255,0.06)')+';' +
        'color:'+(item.accent?'#7170ff':'#ccc')+';border-radius:14px;padding:5px 14px;' +
        'cursor:pointer;font-size:9px;font-family:monospace;transition:all 0.15s;white-space:nowrap;';
      btn.onmouseenter = function() { btn.style.background='rgba(113,112,255,0.15)'; btn.style.color='#7170ff'; };
      btn.onmouseleave = function() { btn.style.background=item.accent?'rgba(113,112,255,0.15)':'rgba(255,255,255,0.03)'; btn.style.color=item.accent?'#7170ff':'#ccc'; };
      btn.onclick = function() { if(item.fn)item.fn(); };
      hud.appendChild(btn);
    });

    // Status dot
    var status = document.createElement('span');
    status.textContent = '●';
    status.style.cssText = 'color:#55bb77;font-size:8px;align-self:center;margin:0 4px;animation:scifiPulse 2s infinite;';
    status.title = audit.working + '/' + audit.total + ' modules active';
    hud.appendChild(status);

    document.body.appendChild(hud);
  }

  // ═══════════════════════════════════════════
  //  TOGGLE BUTTON
  // ═══════════════════════════════════════════
  function addButton() {
    if (document.getElementById('clean-slate-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'clean-slate-btn';
    btn.textContent = '🧹';
    btn.title = 'Clean Slate — strip to functional core';
    btn.style.cssText = 'position:fixed;bottom:40px;right:16px;width:32px;height:32px;border-radius:50%;padding:0;font-size:14px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);color:#ccc;cursor:pointer;z-index:99999;';
    btn.onclick = function() {
      var hud = document.getElementById('clean-slate-hud');
      if (hud) {
        hud.remove();
        // Restore sci-fi theme
        var scifi = document.getElementById('scifi-theme');
        if (scifi) scifi.disabled = false;
        // Restore layered UI
        ['layered-l2','layered-l3','layered-l4'].forEach(function(id) {
          var el = document.getElementById(id);
          if (el) el.style.display = '';
        });
        console.log('[CleanSlate] Restored full UI');
      } else {
        applyCleanSlate();
      }
    };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  INIT — auto-apply after 5 seconds
  // ═══════════════════════════════════════════
  addButton();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      setTimeout(function() {
        var audit = auditAll();
        if (audit.broken > 20) {
          console.log('[CleanSlate] ' + audit.broken + ' modules broken — auto-applying clean slate');
          applyCleanSlate();
        }
      }, 6000);
    });
  } else {
    setTimeout(function() {
      var audit = auditAll();
      if (audit.broken > 20) {
        applyCleanSlate();
      }
    }, 5000);
  }

  window.CleanSlate = { audit: auditAll, apply: applyCleanSlate };
  console.log('[CleanSlate] Ready — 🧹 button bottom-right');
})();
