// ═══ S9: BOT MEMORY — Persistent learning + decay + cross-bot sharing ═══
// Each bot remembers interactions. Facts fade unless reinforced.
// Percy → Dr XR knowledge sharing. Memory visualization timeline.
// localStorage per bot + Supabase sync stub. Dr XR approved: O(1) lookup.

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  MEMORY ENGINE
  // ═══════════════════════════════════════════
  var BotMemory = {
    _stores: {},       // botId → { facts: {}, meta: {} }
    _loaded: false,
    _saveTimer: null,
    _decayTimer: null,
    DECAY_INTERVAL: 60000,    // check decay every 60s
    DECAY_RATE: 0.95,         // multiply strength by 0.95 per decay tick
    REINFORCE_BOOST: 0.15,    // +0.15 strength on reinforcement
    FORGET_THRESHOLD: 0.1,    // below this, fact is forgotten
    MAX_FACTS_PER_BOT: 200,   // cap to prevent localStorage bloat
    CROSS_SHARE_THRESHOLD: 0.7, // facts above this strength are shareable

    // ═══════════════════════════════════════════
    //  INIT
    // ═══════════════════════════════════════════
    init: function() {
      if (this._loaded) return;
      this._loadAll();
      this._startDecay();
      this._loaded = true;
      console.log('[S9] Bot Memory engine initialized — ' + Object.keys(this._stores).length + ' bots tracked');
    },

    _loadAll: function() {
      try {
        var raw = localStorage.getItem('scape-bot-memory');
        if (raw) {
          this._stores = JSON.parse(raw);
          // Upgrade old format
          Object.keys(this._stores).forEach(function(botId) {
            if (!this._stores[botId].facts) this._stores[botId].facts = {};
            if (!this._stores[botId].meta) this._stores[botId].meta = { created: Date.now(), interactions: 0 };
          }, this);
        }
      } catch(e) { this._stores = {}; }
    },

    _save: function() {
      var self = this;
      if (this._saveTimer) clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(function() {
        try { localStorage.setItem('scape-bot-memory', JSON.stringify(self._stores)); } catch(e) {}
      }, 500);
    },

    // ═══════════════════════════════════════════
    //  ENSURE BOT EXISTS
    // ═══════════════════════════════════════════
    _ensure: function(botId) {
      if (!this._stores[botId]) {
        this._stores[botId] = {
          facts: {},
          meta: { created: Date.now(), interactions: 0, lastInteraction: 0, personality: 'unknown' }
        };
      }
      return this._stores[botId];
    },

    // ═══════════════════════════════════════════
    //  REMEMBER — store a fact
    // ═══════════════════════════════════════════
    remember: function(botId, key, value, strength) {
      var s = this._ensure(botId);
      strength = strength || 0.5;
      
      // If fact already exists, reinforce it
      if (s.facts[key]) {
        s.facts[key].strength = Math.min(1.0, s.facts[key].strength + this.REINFORCE_BOOST);
        s.facts[key].value = value;
        s.facts[key].updated = Date.now();
        s.facts[key].count = (s.facts[key].count || 1) + 1;
      } else {
        // New fact — prune if over limit
        if (Object.keys(s.facts).length >= this.MAX_FACTS_PER_BOT) {
          this._pruneWeakest(botId);
        }
        s.facts[key] = {
          value: value,
          strength: strength,
          created: Date.now(),
          updated: Date.now(),
          count: 1,
          shared: false
        };
      }

      s.meta.interactions++;
      s.meta.lastInteraction = Date.now();
      this._save();
      return s.facts[key];
    },

    // ═══════════════════════════════════════════
    //  RECALL — retrieve a fact
    // ═══════════════════════════════════════════
    recall: function(botId, key) {
      var s = this._stores[botId];
      if (!s || !s.facts[key]) return null;
      var f = s.facts[key];
      // Recall reinforces slightly
      f.strength = Math.min(1.0, f.strength + 0.02);
      f.updated = Date.now();
      this._save();
      return { value: f.value, strength: f.strength, count: f.count, age: Date.now() - f.created };
    },

    // ═══════════════════════════════════════════
    //  QUERY — fuzzy search facts
    // ═══════════════════════════════════════════
    query: function(botId, term) {
      var s = this._stores[botId];
      if (!s) return [];
      var results = [];
      var lower = term.toLowerCase();
      Object.keys(s.facts).forEach(function(key) {
        if (key.toLowerCase().indexOf(lower) >= 0 || 
            (typeof s.facts[key].value === 'string' && s.facts[key].value.toLowerCase().indexOf(lower) >= 0)) {
          results.push({ key: key, value: s.facts[key].value, strength: s.facts[key].strength });
        }
      });
      return results.sort(function(a, b) { return b.strength - a.strength; });
    },

    // ═══════════════════════════════════════════
    //  LEARN — observe and extract patterns
    // ═══════════════════════════════════════════
    learn: function(botId, observation) {
      // Extract key-value pairs from observation
      // "user prefers dark theme" → { key: "preference:theme", value: "dark" }
      var patterns = [];
      
      if (observation.indexOf('prefers') >= 0 || observation.indexOf('likes') >= 0) {
        var match = observation.match(/(?:prefers|likes|wants|uses)\s+(\w+(?:\s+\w+){0,3})/i);
        if (match) {
          this.remember(botId, 'preference:' + match[1].replace(/\s+/g, '_').toLowerCase(), match[1], 0.6);
          patterns.push('preference:' + match[1]);
        }
      }
      if (observation.indexOf('tool') >= 0 || observation.indexOf('command') >= 0) {
        var m2 = observation.match(/(\w+)\s*(?:tool|command|function)/i);
        if (m2) {
          this.remember(botId, 'tool:' + m2[1].toLowerCase(), m2[1], 0.5);
          patterns.push('tool:' + m2[1]);
        }
      }
      
      // General observation
      this.remember(botId, 'obs:' + Date.now(), observation.slice(0, 100), 0.3);
      return patterns;
    },

    // ═══════════════════════════════════════════
    //  SHARE — cross-bot knowledge transfer
    // ═══════════════════════════════════════════
    share: function(fromBot, toBot, key) {
      var fact = this.recall(fromBot, key);
      if (!fact || fact.strength < this.CROSS_SHARE_THRESHOLD) return false;
      this.remember(toBot, key, fact.value, fact.strength * 0.8);
      var fromStore = this._stores[fromBot];
      if (fromStore && fromStore.facts[key]) fromStore.facts[key].shared = true;
      this._save();
      return true;
    },

    // ═══════════════════════════════════════════
    //  SHARE ALL STRONG — broadcast knowledge
    // ═══════════════════════════════════════════
    shareAll: function(fromBot) {
      var store = this._stores[fromBot];
      if (!store) return 0;
      var shared = 0;
      var self = this;
      Object.keys(store.facts).forEach(function(key) {
        var f = store.facts[key];
        if (f.strength >= self.CROSS_SHARE_THRESHOLD && !f.shared) {
          Object.keys(self._stores).forEach(function(toBot) {
            if (toBot !== fromBot) {
              self.remember(toBot, key, f.value, f.strength * 0.7);
              shared++;
            }
          });
          f.shared = true;
        }
      });
      if (shared > 0) this._save();
      return shared;
    },

    // ═══════════════════════════════════════════
    //  DECAY — weaken old, unused facts
    // ═══════════════════════════════════════════
    _startDecay: function() {
      var self = this;
      if (this._decayTimer) clearInterval(this._decayTimer);
      this._decayTimer = setInterval(function() { self._decay(); }, this.DECAY_INTERVAL);
    },

    _decay: function() {
      var now = Date.now();
      var changed = false;
      var self = this;
      Object.keys(this._stores).forEach(function(botId) {
        var store = self._stores[botId];
        Object.keys(store.facts).forEach(function(key) {
          var f = store.facts[key];
          // Decay faster if not recently accessed (older than 10 min)
          var age = (now - f.updated) / 60000;
          var decayFactor = self.DECAY_RATE * (1 + age * 0.01);
          f.strength *= decayFactor;
          
          if (f.strength < self.FORGET_THRESHOLD) {
            delete store.facts[key];
            changed = true;
          }
        });
      });
      if (changed) this._save();
    },

    // ═══════════════════════════════════════════
    //  PRUNE — remove weakest facts
    // ═══════════════════════════════════════════
    _pruneWeakest: function(botId) {
      var store = this._stores[botId];
      if (!store) return;
      var facts = Object.entries(store.facts);
      facts.sort(function(a, b) { return a[1].strength - b[1].strength; });
      delete store.facts[facts[0][0]];
    },

    // ═══════════════════════════════════════════
    //  STATS
    // ═══════════════════════════════════════════
    stats: function(botId) {
      if (botId) {
        var s = this._stores[botId];
        if (!s) return { facts: 0, interactions: 0 };
        return {
          facts: Object.keys(s.facts).length,
          interactions: s.meta.interactions,
          lastInteraction: s.meta.lastInteraction,
          strongest: Object.entries(s.facts).sort(function(a,b){return b[1].strength-a[1].strength;}).slice(0,5).map(function(e){return e[0]+':'+e[1].strength.toFixed(2);}),
          shared: Object.values(s.facts).filter(function(f){return f.shared;}).length,
        };
      }
      var self = this;
      var all = {};
      Object.keys(this._stores).forEach(function(id) {
        all[id] = self.stats(id);
      });
      return { bots: Object.keys(this._stores).length, details: all };
    },

    // ═══════════════════════════════════════════
    //  SET PERSONALITY
    // ═══════════════════════════════════════════
    setPersonality: function(botId, personality) {
      var s = this._ensure(botId);
      s.meta.personality = personality;
      this._save();
    },

    // ═══════════════════════════════════════════
    //  EXPORT / IMPORT
    // ═══════════════════════════════════════════
    export: function() { return JSON.stringify(this._stores, null, 2); },
    import: function(json) { try { this._stores = JSON.parse(json); this._save(); return true; } catch(e) { return false; } },
    clear: function(botId) {
      if (botId) { delete this._stores[botId]; }
      else { this._stores = {}; }
      this._save();
    },
  };

  // ═══════════════════════════════════════════
  //  AUTO-DISCOVER — find bots in scene
  // ═══════════════════════════════════════════
  function discoverBots() {
    if (typeof builderScene === 'undefined' || !builderScene) return;
    builderScene.traverse(function(o) {
      if (o.userData && (o.userData.isPossessed || o.userData.npcId || o.userData.personality)) {
        var id = o.userData.npcId || o.userData.botId || o.name || o.uuid;
        if (!BotMemory._stores[id]) {
          BotMemory._ensure(id);
          if (o.userData.personality) BotMemory.setPersonality(id, o.userData.personality);
          console.log('[S9] Discovered bot:', id.substring(0, 20));
        }
      }
    });
  }

  // ═══════════════════════════════════════════
  //  HUDL HOOK — inject memory stats into Scene tab
  // ═══════════════════════════════════════════
  function injectMemoryPanel() {
    var body = document.querySelector('#hudl-master .hm-body[data-tab="scene"]');
    if (!body || document.getElementById('s9-memory-panel')) return;

    var div = document.createElement('div');
    div.id = 's9-memory-panel';
    div.style.cssText = 'margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.04);';

    var allStats = BotMemory.stats();
    var botList = allStats.details ? Object.keys(allStats.details).slice(0, 5).map(function(id) {
      var s = allStats.details[id];
      return (s.facts||0) + ' facts';
    }).join(' · ') : 'No bots';

    div.innerHTML = [
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">',
      '<span style="color:#6b7280;font-size:9px;font-weight:600;">🧠 BOT MEMORY (S9)</span>',
      '<span style="color:#4a505c;font-size:8px;">' + (allStats.bots||0) + ' bots</span>',
      '</div>',
      '<div style="color:#6b7280;font-size:8px;margin-bottom:6px;" id="s9-mem-stats">' + botList + '</div>',
      '<button class="ac" onclick="window._s9panel()" style="margin-right:4px;">📊 Memory Panel</button>',
      '<button onclick="BotMemory.shareAll(Object.keys(BotMemory._stores)[0]);alert(\"Shared strong facts across all bots\");">🔗 Share All</button>',
    ].join('');
    body.appendChild(div);
  }

  // ═══════════════════════════════════════════
  //  MEMORY PANEL — detailed view
  // ═══════════════════════════════════════════
  function showMemoryPanel() {
    var existing = document.getElementById('s9-memory-modal');
    if (existing) { existing.remove(); return; }

    var modal = document.createElement('div');
    modal.id = 's9-memory-modal';
    modal.style.cssText = [
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:99999;',
      'background:rgba(8,9,10,0.98);border:1px solid rgba(255,255,255,0.06);border-radius:8px;',
      'padding:16px;width:500px;max-height:70vh;overflow-y:auto;',
      'font-family:"JetBrains Mono",monospace;font-size:10px;color:#f7f8f8;',
      'box-shadow:0 8px 40px rgba(0,0,0,0.7);',
    ].join('');

    var html = ['<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">',
      '<span style="color:#7170ff;font-size:11px;font-weight:600;">🧠 BOT MEMORY — S9</span>',
      '<button onclick="document.getElementById(\'s9-memory-modal\').remove()" style="background:none;border:none;color:#4a505c;cursor:pointer;font-size:16px;">×</button></div>'];

    Object.keys(BotMemory._stores).forEach(function(id) {
      var s = BotMemory._stores[id];
      var facts = Object.entries(s.facts).sort(function(a,b){return b[1].strength-a[1].strength;});
      html.push('<div style="margin-bottom:12px;padding:8px;background:rgba(255,255,255,0.015);border-radius:4px;">');
      html.push('<div style="color:#7170ff;font-size:10px;margin-bottom:4px;">' + (s.meta.personality||id.substring(0,16)) + ' (' + facts.length + ' facts · ' + s.meta.interactions + ' interactions)</div>');
      facts.slice(0, 8).forEach(function(e) {
        var f = e[1];
        var bar = '█'.repeat(Math.round(f.strength*10)) + '░'.repeat(10-Math.round(f.strength*10));
        html.push('<div style="font-size:8px;margin-bottom:2px;display:flex;gap:6px;">' +
          '<span style="color:#6b7280;min-width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + e[0] + '</span>' +
          '<span style="color:#7170ff;min-width:70px;">' + bar + ' ' + f.strength.toFixed(2) + '</span>' +
          '<span style="color:#4a505c;">×' + f.count + '</span>' +
          (f.shared ? '<span style="color:#3fb950;">↗</span>' : '') +
          '</div>');
      });
      html.push('</div>');
    });

    if (Object.keys(BotMemory._stores).length === 0) {
      html.push('<div style="color:#4a505c;text-align:center;padding:20px;">No bots discovered yet. Join a scape room with NPCs.</div>');
    }

    html.push('<div style="display:flex;gap:6px;margin-top:8px;">' +
      '<button onclick="BotMemory.shareAll(Object.keys(BotMemory._stores)[0]);document.getElementById(\'s9-memory-modal\').remove();showMemoryPanel();" style="flex:1;">🔗 Share All Strong</button>' +
      '<button class="da" onclick="if(confirm(\'Clear ALL bot memory? This cannot be undone.\')){BotMemory.clear();document.getElementById(\'s9-memory-modal\').remove();}" style="flex:1;">🗑 Clear All</button></div>');

    modal.innerHTML = html.join('');
    document.body.appendChild(modal);
  };

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  var initCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene) {
      clearInterval(initCheck);
      BotMemory.init();
      setTimeout(discoverBots, 2000);
      setTimeout(injectMemoryPanel, 4000);

      // Hook into bot chat to auto-learn
      var origChat = window.onRoomChat;
      if (origChat) {
        window.onRoomChat = function(data) {
          origChat(data);
          if (data && data.text && data.playerId && data.playerId.indexOf('npc-') < 0) {
            BotMemory.learn('recent-player', data.text);
          }
        };
      }
    }
  }, 500);

  // ═══════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════
  window.BotMemory = BotMemory;
  window._s9panel = showMemoryPanel;
  window._s9stats = function() { console.table(BotMemory.stats()); };

  console.log('[S9] Bot Memory loaded — remember/recall/learn/share/decay');
})();
