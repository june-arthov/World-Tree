// ═══ X6: GAME LOOP + QUEST SYSTEM — sovrians-box ═══
// Deployed: Ultrawork Rush, Phase X6
// 60fps tick, state machine, quest log, event bus

(function() {
  'use strict';

  // ── GAME LOOP ──
  window.GameLoop = {
    tick: 0,
    dt: 0,
    _lastTime: 0,
    _running: false,
    _rafId: null,
    _systems: [],

    start: function() {
      if (this._running) return;
      this._running = true;
      this._lastTime = performance.now();
      this._tick();
      console.log('[X6] Game loop started');
    },

    stop: function() {
      this._running = false;
      if (this._rafId) { cancelAnimationFrame(this._rafId); this._rafId = null; }
      console.log('[X6] Game loop stopped');
    },

    register: function(name, updateFn) {
      this._systems.push({ name: name, update: updateFn });
    },

    _tick: function() {
      if (!this._running) return;
      var now = performance.now();
      this.dt = Math.min((now - this._lastTime) / 1000, 0.1); // cap at 100ms
      this._lastTime = now;
      this.tick++;

      // Update all registered systems
      for (var i = 0; i < this._systems.length; i++) {
        try { this._systems[i].update(this.dt, this.tick); } catch(e) {}
      }

      this._rafId = requestAnimationFrame(function() { window.GameLoop._tick(); });
    }
  };

  // ── GAME STATE MACHINE ──
  window.GameState = {
    _state: 'EXPLORE',
    _states: ['EXPLORE', 'QUEST_ACTIVE', 'BUILD_MODE', 'CINEMATIC'],
    _listeners: {},

    get: function() { return this._state; },

    set: function(newState) {
      if (this._states.indexOf(newState) === -1) return false;
      if (this._state === newState) return true;
      var old = this._state;
      this._state = newState;
      window.gameEvents.dispatchEvent(new CustomEvent('state:change', { detail: { from: old, to: newState } }));
      console.log('[X6] State: ' + old + ' → ' + newState);
      return true;
    },

    is: function(state) { return this._state === state; }
  };

  // ── EVENT BUS ──
  window.gameEvents = new EventTarget();

  // ── QUEST SYSTEM ──
  window.QuestSystem = {
    _quests: [],
    _activeQuests: [],
    _completedQuests: [],

    init: function() {
      // Load from localStorage
      try {
        var saved = JSON.parse(localStorage.getItem('sovrians-quests') || '{}');
        this._activeQuests = saved.active || [];
        this._completedQuests = saved.completed || [];
      } catch(e) {}
      
      this._defineQuests();
      this._renderQuestLog();
      console.log('[X6] Quest system initialized — ' + this._quests.length + ' quests defined');
    },

    _defineQuests: function() {
      this._quests = [
        {
          id: 'q-first-steps',
          title: 'First Steps',
          giver: 'The Gatekeeper',
          description: 'Explore the five chambers of sovrians-box and learn your way around.',
          objectives: [
            { id: 'visit-entrance', text: 'Visit the entrance chamber', type: 'location', target: 'entrance' },
            { id: 'visit-forge', text: 'Find the Forge', type: 'location', target: 'forge' },
            { id: 'visit-archive', text: 'Discover the Archive', type: 'location', target: 'archive' },
            { id: 'visit-gate', text: 'Approach the Eastern Gate', type: 'location', target: 'eastern-gate' },
            { id: 'meet-npcs', text: 'Meet all 4 Sovrian NPCs', type: 'npc_interact', target: 4, count: 0 }
          ],
          reward: { type: 'glyph', name: 'Threshold Glyph', description: 'A mark of passage. You are now known to the Sovrians.' }
        },
        {
          id: 'q-right-material',
          title: 'The Right Material',
          giver: 'The Forgemaster',
          description: 'Gather raw materials for the Forgemaster to craft a tool.',
          objectives: [
            { id: 'find-gold', text: 'Locate raw gold in the chambers', type: 'collect', target: 'raw-gold', required: 3, count: 0 },
            { id: 'deliver-gold', text: 'Deliver materials to the Forgemaster', type: 'npc_interact', target: 'sovrian-forgemaster' }
          ],
          reward: { type: 'tool', name: 'Sovrian Hammer', description: 'A basic crafting tool. Use it to build objects.' }
        },
        {
          id: 'q-archive',
          title: 'The Archive',
          giver: 'The Watcher',
          description: 'Find three lore plaques and learn the history of the Sovrians.',
          objectives: [
            { id: 'find-plaque-1', text: 'Find the Founding Plaque', type: 'interact', target: 'plaque-founding' },
            { id: 'find-plaque-2', text: 'Find the Threshold Plaque', type: 'interact', target: 'plaque-threshold' },
            { id: 'find-plaque-3', text: 'Find the Exodus Plaque', type: 'interact', target: 'plaque-exodus' }
          ],
          reward: { type: 'glyph', name: 'Archive Glyph', description: 'You carry the history of the Sovrians.' }
        },
        {
          id: 'q-race',
          title: 'The Race',
          giver: 'The Wanderer',
          description: 'Race the Wanderer through five checkpoints. Beat their time of 47 seconds.',
          objectives: [
            { id: 'checkpoint-1', text: 'Reach checkpoint 1', type: 'location', target: 'race-cp-1' },
            { id: 'checkpoint-2', text: 'Reach checkpoint 2', type: 'location', target: 'race-cp-2' },
            { id: 'checkpoint-3', text: 'Reach checkpoint 3', type: 'location', target: 'race-cp-3' },
            { id: 'checkpoint-4', text: 'Reach checkpoint 4', type: 'location', target: 'race-cp-4' },
            { id: 'checkpoint-5', text: 'Reach checkpoint 5', type: 'location', target: 'race-cp-5' }
          ],
          reward: { type: 'glyph', name: 'Wanderer Glyph', description: 'You are faster than the fastest Sovrian.' },
          timer: 47
        }
      ];
    },

    accept: function(questId) {
      var quest = this._quests.find(function(q) { return q.id === questId; });
      if (!quest) return false;
      if (this._activeQuests.find(function(q) { return q.id === questId; })) return false;
      if (this._completedQuests.find(function(q) { return q.id === questId; })) return false;

      // Clone quest
      var active = JSON.parse(JSON.stringify(quest));
      active.acceptedAt = new Date().toISOString();
      active.objectives.forEach(function(o) { o.count = 0; o.complete = false; });
      
      this._activeQuests.push(active);
      this._save();
      this._renderQuestLog();
      
      window.gameEvents.dispatchEvent(new CustomEvent('quest:accept', { detail: { quest: active } }));
      if (window.GameState) window.GameState.set('QUEST_ACTIVE');
      console.log('[X6] Quest accepted: ' + quest.title);
      return true;
    },

    progress: function(questId, objectiveId, amount) {
      amount = amount || 1;
      var quest = this._activeQuests.find(function(q) { return q.id === questId; });
      if (!quest) return;
      var obj = quest.objectives.find(function(o) { return o.id === objectiveId; });
      if (!obj || obj.complete) return;
      
      obj.count = (obj.count || 0) + amount;
      window.gameEvents.dispatchEvent(new CustomEvent('quest:progress', { detail: { questId: questId, objectiveId: objectiveId, count: obj.count } }));

      // Check complete
      var required = obj.required || 1;
      if (obj.count >= required) {
        obj.complete = true;
        window.gameEvents.dispatchEvent(new CustomEvent('quest:objective-complete', { detail: { questId: questId, objectiveId: objectiveId } }));
      }
    },

    isComplete: function(questId) {
      var quest = this._activeQuests.find(function(q) { return q.id === questId; });
      if (!quest) return false;
      return quest.objectives.every(function(o) { return o.complete; });
    },

    complete: function(questId) {
      var idx = this._activeQuests.findIndex(function(q) { return q.id === questId; });
      if (idx === -1) return false;
      var quest = this._activeQuests.splice(idx, 1)[0];
      quest.completedAt = new Date().toISOString();
      this._completedQuests.push(quest);
      this._save();
      this._renderQuestLog();
      
      window.gameEvents.dispatchEvent(new CustomEvent('quest:complete', { detail: { quest: quest } }));
      if (this._activeQuests.length === 0 && window.GameState) window.GameState.set('EXPLORE');
      
      // Show celebration
      if (window.showSaveToast) {
        window.showSaveToast(1, 0, null, 0);
        var t = document.getElementById('save-toast');
        if (t) t.innerHTML = '<span style="font-size:18px;">🏆</span> Quest Complete: <b>' + quest.title + '</b>';
      }
      
      // Manifest wish
      if (window.submitWish) {
        window.submitWish('quest', quest.title + ' completed', 'Earned: ' + (quest.reward ? quest.reward.name : 'nothing'), 5);
      }

      console.log('[X6] Quest complete: ' + quest.title + ' | Reward: ' + (quest.reward ? quest.reward.name : 'none'));
      return true;
    },

    getActive: function() { return this._activeQuests; },
    getCompleted: function() { return this._completedQuests; },

    _save: function() {
      try {
        localStorage.setItem('sovrians-quests', JSON.stringify({
          active: this._activeQuests,
          completed: this._completedQuests
        }));
      } catch(e) {}
    },

    // ── QUEST LOG PANEL ──
    _renderQuestLog: function() {
      var existing = document.getElementById('quest-log-panel');
      if (existing) existing.remove();

      var panel = document.createElement('div');
      panel.id = 'quest-log-panel';
      panel.style.cssText = 
        'position:fixed;left:16px;bottom:120px;width:280px;max-height:340px;' +
        'background:rgba(8,9,10,0.95);border:1px solid rgba(255,255,255,0.06);' +
        'border-radius:10px;z-index:99997;font-family:monospace;overflow:hidden;' +
        'box-shadow:0 4px 24px rgba(0,0,0,0.6);';

      // Header
      panel.innerHTML = 
        '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,0.04);cursor:pointer;" id="ql-header">' +
        '<span style="color:#7170ff;font-size:12px;font-weight:600;">📋 QUESTS <span style="color:#555;font-size:9px;">' + this._activeQuests.length + ' active</span></span>' +
        '<span style="color:#555;font-size:14px;font-family:monospace;">−</span>' +
        '</div>' +
        '<div id="ql-body" style="max-height:260px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.06) transparent;"></div>';

      document.body.appendChild(panel);

      // Toggle collapse
      var collapsed = false;
      document.getElementById('ql-header').onclick = function() {
        collapsed = !collapsed;
        document.getElementById('ql-body').style.display = collapsed ? 'none' : 'block';
        this.querySelector('span:last-child').textContent = collapsed ? '+' : '−';
      };

      this._refreshQuestBody();
    },

    _refreshQuestBody: function() {
      var body = document.getElementById('ql-body');
      if (!body) return;
      
      var html = '';
      
      if (this._activeQuests.length === 0 && this._completedQuests.length === 0) {
        html = '<div style="color:#555;text-align:center;padding:16px;font-size:10px;">No quests yet.<br>Talk to NPCs to receive quests.</div>';
      }

      // Active quests
      this._activeQuests.forEach(function(q) {
        html += '<div style="padding:8px 12px;border-bottom:1px solid rgba(255,255,255,0.02);">' +
          '<div style="color:#7170ff;font-size:11px;font-weight:600;">' + q.title + '</div>' +
          '<div style="color:#888;font-size:8px;margin:2px 0;">from ' + q.giver + '</div>';
        q.objectives.forEach(function(o) {
          var done = o.complete;
          html += '<div style="color:' + (done ? '#55bb77' : '#666') + ';font-size:9px;padding:2px 0 0 8px;">' +
            (done ? '✅' : '○') + ' ' + o.text + 
            (o.required > 1 ? ' (' + (o.count || 0) + '/' + o.required + ')' : '') +
            '</div>';
        });
        if (q.timer) html += '<div style="color:#cc5555;font-size:8px;margin-top:4px;">⏱ ' + q.timer + 's time limit</div>';
        html += '</div>';
      });

      body.innerHTML = html;
    },

    refreshUI: function() {
      this._save();
      this._refreshQuestBody();
      // Update active count in header
      var hdr = document.querySelector('#quest-log-panel span');
      if (hdr) hdr.innerHTML = '📋 QUESTS <span style="color:#555;font-size:9px;">' + this._activeQuests.length + ' active</span>';
    }
  };

  // ── AUTO-INIT ──
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      setTimeout(function() {
        window.QuestSystem.init();
        window.GameLoop.start();
        window.GameLoop.register('QuestUI', function(dt, tick) {
          if (tick % 120 === 0) window.QuestSystem.refreshUI(); // Every 2s
        });
      }, 4000);
    });
  } else {
    setTimeout(function() {
      window.QuestSystem.init();
      window.GameLoop.start();
      window.GameLoop.register('QuestUI', function(dt, tick) {
        if (tick % 120 === 0) window.QuestSystem.refreshUI();
      });
    }, 3000);
  }

  console.log('[X6] GameLoop + GameState + QuestSystem modules loaded');
})();
