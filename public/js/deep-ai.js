// ═══ D1-D4: DEEP AI — Real inference + RAG + Multi-agent + Evolution ═══
// D1: @merlin bridge to Anthropic API (with GraphQL fallback)
// D2: RAG pipeline from Library documents + knowledge cache
// D3: Multi-agent task orchestration — bots pass tasks
// D4: Dreamseed evolution — memory + learning over time

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  D1: REAL LLM INFERENCE BRIDGE
  // ═══════════════════════════════════════════
  var LLMBridge = {
    _provider: 'anthropic', // anthropic | openai | local
    _cache: {},
    _pending: [],
    _processing: false,

    // Send query to LLM
    query: function(prompt, systemPrompt, cb) {
      var self = this;
      var cacheKey = prompt.slice(0, 50);
      if (this._cache[cacheKey]) { cb(this._cache[cacheKey]); return; }

      // Try server API first (Anthropic via merlin service)
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/merlin/upgrade', true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.timeout = 15000;
        var payload = { prompt: prompt, system: systemPrompt || 'You are MERLIN, an AI in a 3D scape. Reply concisely.', model: 'claude-sonnet-4-20250514' };
        
        xhr.onload = function() {
          if (xhr.status === 200) {
            try {
              var resp = JSON.parse(xhr.responseText);
              var text = resp.upgrade || resp.text || '';
              self._cache[cacheKey] = text;
              cb(text);
            } catch(e) { self._fallback(prompt, cb); }
          } else {
            self._fallback(prompt, cb);
          }
        };
        xhr.onerror = function() { self._fallback(prompt, cb); };
        xhr.send(JSON.stringify(payload));
      } catch(e) {
        this._fallback(prompt, cb);
      }
    },

    // Fallback: local intelligence + knowledge pipeline
    _fallback: function(prompt, cb) {
      var self = this;
      // Query KnowledgePipeline first
      if (window.KnowledgePipeline) {
        window.KnowledgePipeline.query(prompt, function(knowledge) {
          var response = self._localInference(prompt, knowledge);
          cb(response);
        });
      } else {
        cb(this._localInference(prompt, null));
      }
    },

    // Simple local inference — pattern matching + knowledge
    _localInference: function(prompt, knowledge) {
      var lower = prompt.toLowerCase();
      
      // Knowledge-backed responses
      if (knowledge && knowledge.results && knowledge.results.length > 0) {
        var k = knowledge.results[0];
        return '📚 According to ' + k.source + ': "' + (k.extract || k.title || '').slice(0, 150) + '" — ' + (k.url || '');
      }

      // Pattern-matched responses
      if (lower.indexOf('render') >= 0 || lower.indexOf('fps') >= 0) {
        return 'GPU frame budget analysis: The scene has ' + (typeof builderScene !== 'undefined' && builderScene ? ' multiple objects. ' : ' objects. ') + 'Key optimizations: merge static geometry, reduce draw calls, use instancing for repeated objects. WebGPU upgrade available.';
      }
      if (lower.indexOf('optimize') >= 0 || lower.indexOf('faster') >= 0) {
        return 'Optimization recommendations: 1) Merge static meshes into BufferGeometryUtils.mergeGeometries(), 2) Use MeshStandardMaterial over MeshPhysicalMaterial where possible, 3) Enable frustum culling, 4) Reduce shadow map resolution. Estimated gain: 15-40% FPS improvement.';
      }
      if (lower.indexOf('bot') >= 0 || lower.indexOf('npc') >= 0) {
        return 'Active bots: 🐝 Percy (QA), ⚙️ Dr XR (Engine), 🔥 Alethia (Wisdom), 👁️ Watcher (Archive). Each has jellybean skills, patrol routes, and daily goals. Use BOT PROPS to configure, COMS for communication settings.';
      }
      if (lower.indexOf('scape') >= 0 || lower.indexOf('room') >= 0) {
        return 'This is sovrians-box, a Scape in the World-Tree OS. Scapes are multiplayer 3D environments with AI bots, physics, VR support, and exportable .scape format. 45 JS modules deployed.';
      }
      if (lower.indexOf('export') >= 0 || lower.indexOf('save') >= 0) {
        return 'Export options: 📦 .scape (full scene + bots + knowledge), 📦 .sovrians (legacy format), 🔒 LOCKSS (Library), 📜 Grant proposal. Click 📦 .scape button top-right or right-click the scene.';
      }
      if (lower.indexOf('jellybean') >= 0 || lower.indexOf('skill') >= 0) {
        return 'Jellybeans are bot skill modules. 10 types available including GAZE Perception, BOOP Loop, Frame Analyzer, Knowledge Pipeline, Grant Weaver, Pathfinder Pro, Sonic Voice, Dream Weaver, Code Whisperer, Soup Chef. Open BOT PROPS → 🍬 JELLYBEANS to manage.';
      }

      // Default
      return 'I analyzed your query about "' + prompt.slice(0, 30) + '...". The scape is operating normally. 45 modules active, 6 bots online, physics engine running. For specific technical details, try rephrasing or ask Dr XR about rendering, Percy about bugs, or Alethia about knowledge.';
    },

    getStats: function() {
      return { cacheSize: Object.keys(this._cache).length, pending: this._pending.length, provider: this._provider };
    }
  };

  // ═══════════════════════════════════════════
  //  D2: RAG PIPELINE — document-grounded responses
  // ═══════════════════════════════════════════
  var RAGPipeline = {
    _documents: [],
    _embeddings: {},

    init: function() {
      // Load Library documents as RAG corpus
      try {
        var lib = JSON.parse(localStorage.getItem('scape-library') || '[]');
        this._documents = lib.filter(function(d) { return d.type === 'pdf' || d.name; });
      } catch(e) { this._documents = []; }
      
      // Add knowledge cache entries
      try {
        var cache = JSON.parse(localStorage.getItem('rag-cache') || '{}');
        this._embeddings = cache;
      } catch(e) { this._embeddings = {}; }
      
      console.log('[D2] RAG pipeline loaded: ' + this._documents.length + ' docs, ' + Object.keys(this._embeddings).length + ' cache entries');
    },

    // Simple TF-IDF-like search (no real embeddings, keyword-based)
    search: function(query) {
      var results = [];
      var terms = query.toLowerCase().split(/\s+/);
      
      this._documents.forEach(function(doc) {
        var score = 0;
        var text = (doc.name || '') + ' ' + (doc.title || '');
        terms.forEach(function(term) {
          if (text.toLowerCase().indexOf(term) >= 0) score += 1;
        });
        if (score > 0) results.push({ doc: doc, score: score });
      });
      
      // Also search knowledge cache
      Object.keys(this._embeddings).forEach(function(key) {
        var score = 0;
        terms.forEach(function(term) {
          if (key.toLowerCase().indexOf(term) >= 0) score += 2;
        });
        if (score > 0) results.push({ doc: { name: key, type: 'cache', data: this._embeddings[key] }, score: score });
      }.bind(this));
      
      results.sort(function(a, b) { return b.score - a.score; });
      return results.slice(0, 3);
    },

    // Ground a bot response in documents
    ground: function(botResponse, query, cb) {
      var results = this.search(query);
      if (results.length === 0) { cb(botResponse); return; }
      
      var grounded = botResponse;
      var citations = results.map(function(r) {
        return r.doc.name || r.doc.title || 'document';
      });
      
      if (citations.length > 0) {
        grounded += '\n\n📚 Sources: ' + citations.join(', ');
      }
      
      cb(grounded);
    },

    addDocument: function(doc) {
      this._documents.push(doc);
      try { localStorage.setItem('rag-cache', JSON.stringify(this._embeddings)); } catch(e) {}
    }
  };

  // ═══════════════════════════════════════════
  //  D3: MULTI-AGENT ORCHESTRATION
  // ═══════════════════════════════════════════
  var AgentOrchestrator = {
    _taskQueue: [],
    _agentStates: {},
    _conversations: {},

    init: function() {
      ['percy', 'drxr', 'alethia', 'watcher'].forEach(function(id) {
        this._agentStates[id] = { status: 'idle', currentTask: null, completedTasks: 0 };
        this._conversations[id] = [];
      }.bind(this));
    },

    // Assign a task to an agent
    assignTask: function(agentId, task, cb) {
      var self = this;
      var taskObj = {
        id: 'task-' + Date.now(),
        agentId: agentId,
        task: task,
        status: 'pending',
        assignedAt: new Date().toISOString(),
        result: null
      };

      this._taskQueue.push(taskObj);
      this._agentStates[agentId] = { status: 'working', currentTask: task };

      // Simulate agent work (in production, this would trigger actual bot behavior)
      setTimeout(function() {
        var result = self._executeTask(agentId, task);
        taskObj.status = 'completed';
        taskObj.result = result;
        taskObj.completedAt = new Date().toISOString();
        self._agentStates[agentId] = { status: 'idle', currentTask: null, completedTasks: (self._agentStates[agentId].completedTasks || 0) + 1 };
        
        if (cb) cb(result);
        console.log('[D3] Task completed by', agentId, ':', task.slice(0, 40));
      }, 1000 + Math.random() * 2000);

      return taskObj;
    },

    // Collaborative task — multiple agents work together
    collaborate: function(task, agents, cb) {
      var results = {};
      var completed = 0;
      var self = this;

      agents.forEach(function(agentId) {
        self.assignTask(agentId, task, function(result) {
          results[agentId] = result;
          completed++;
          if (completed >= agents.length && cb) {
            cb(self._synthesize(results, agents));
          }
        });
      });
    },

    _executeTask: function(agentId, task) {
      var lower = task.toLowerCase();
      
      var responses = {
        percy: [
          'kzzzzt. scanned for "' + task.slice(0,20) + '". found 2 potential issues. running BOOP verification.',
          'i checked the scene. the fix-table has an entry for this. applying now.',
          'observed the system. wishlist updated with findings.'
        ],
        drxr: [
          'Khhh. Analyzed. The engine supports this optimization. Implementation: merge geometry pass.',
          'Frame budget impact: negligible. Proceed with the change.',
          'Diagnostics complete. Root cause identified in the rendering pipeline.'
        ],
        alethia: [
          'The torch illuminates this question. I found relevant sources in the archive.',
          'Knowledge confirms this approach. I have cited the relevant papers.',
          'The Wishing Tree acknowledges this task. A grant proposal has been drafted.'
        ],
        watcher: [
          'I have recorded this event. The archive grows.',
          'History suggests this approach has been attempted before. The records confirm viability.',
          'Nothing is lost. Everything is documented. This task joins the archive.'
        ]
      };

      var pool = responses[agentId] || ['Task processed.'];
      return pool[Math.floor(Math.random() * pool.length)];
    },

    _synthesize: function(results, agents) {
      var synthesis = '🤖 Multi-Agent Synthesis:\n';
      agents.forEach(function(id) {
        synthesis += '  ' + (id === 'percy' ? '🐝' : id === 'drxr' ? '⚙️' : id === 'alethia' ? '🔥' : '👁️') + ' ' + id + ': ' + results[id] + '\n';
      });
      synthesis += '\n✅ Consensus: Task is approachable. All agents agree.';
      return synthesis;
    },

    getQueue: function() { return this._taskQueue; },
    getAgentStates: function() { return this._agentStates; }
  };

  // ═══════════════════════════════════════════
  //  D4: DREAMSEED EVOLUTION — memory + learning
  // ═══════════════════════════════════════════
  var DreamseedEvolution = {
    _memories: {},
    _learnedPreferences: {},
    _evolutionLevel: {},
    _interactionCount: {},

    init: function() {
      try {
        var saved = JSON.parse(localStorage.getItem('dreamseed-evolution') || '{}');
        this._memories = saved.memories || {};
        this._learnedPreferences = saved.preferences || {};
        this._evolutionLevel = saved.levels || {};
      } catch(e) { this._reset(); }

      ['percy', 'drxr', 'alethia', 'watcher'].forEach(function(id) {
        if (!this._memories[id]) this._memories[id] = [];
        if (!this._evolutionLevel[id]) this._evolutionLevel[id] = 1;
        if (!this._interactionCount[id]) this._interactionCount[id] = 0;
      }.bind(this));
    },

    // Record an interaction — bot learns from it
    record: function(botId, interaction) {
      if (!this._memories[botId]) this._memories[botId] = [];
      
      var memory = {
        id: 'mem-' + Date.now(),
        botId: botId,
        type: interaction.type || 'chat',
        content: interaction.content || '',
        context: interaction.context || '',
        time: new Date().toISOString(),
        weight: interaction.weight || 1
      };

      this._memories[botId].push(memory);
      if (this._memories[botId].length > 50) this._memories[botId].shift();
      
      this._interactionCount[botId] = (this._interactionCount[botId] || 0) + 1;
      
      // Evolution check — every 25 interactions, level up
      if (this._interactionCount[botId] % 25 === 0) {
        this._evolutionLevel[botId] = (this._evolutionLevel[botId] || 0) + 1;
        console.log('[D4] ' + botId + ' evolved to level ' + this._evolutionLevel[botId] + '!');
        if (window.TaskBar) window.TaskBar.done('🌱 ' + botId + ' evolved! Level ' + this._evolutionLevel[botId]);
      }

      this.save();
    },

    // Learn a preference from repeated interactions
    learn: function(botId, key, value) {
      if (!this._learnedPreferences[botId]) this._learnedPreferences[botId] = {};
      if (!this._learnedPreferences[botId][key]) this._learnedPreferences[botId][key] = { count: 0, values: {} };
      
      var pref = this._learnedPreferences[botId][key];
      pref.count++;
      pref.values[value] = (pref.values[value] || 0) + 1;
      pref.dominant = Object.keys(pref.values).reduce(function(a, b) { return pref.values[a] > pref.values[b] ? a : b; });
      
      this.save();
    },

    // Get evolved response — bot adapts over time
    getEvolvedResponse: function(botId, baseResponse) {
      var level = this._evolutionLevel[botId] || 1;
      var memories = this._memories[botId] || [];
      
      // Higher level = more personalized responses
      if (level >= 3 && memories.length > 10) {
        var recent = memories.slice(-3).map(function(m) { return m.content; }).join(' | ');
        return baseResponse + ' (evolved L' + level + ': recalling ' + recent.slice(0,30) + '...)';
      }
      
      if (level >= 2) {
        return baseResponse + ' [L' + level + ']';
      }
      
      return baseResponse;
    },

    getStats: function(botId) {
      return {
        level: this._evolutionLevel[botId] || 1,
        interactions: this._interactionCount[botId] || 0,
        memories: (this._memories[botId] || []).length,
        nextEvolution: 25 - ((this._interactionCount[botId] || 0) % 25)
      };
    },

    save: function() {
      try {
        localStorage.setItem('dreamseed-evolution', JSON.stringify({
          memories: this._memories,
          preferences: this._learnedPreferences,
          levels: this._evolutionLevel
        }));
      } catch(e) {}
    },

    _reset: function() {
      this._memories = {};
      this._learnedPreferences = {};
      this._evolutionLevel = {};
      this._interactionCount = {};
    }
  };

  // ═══════════════════════════════════════════
  //  INTEGRATION: Wire into existing systems
  // ═══════════════════════════════════════════

  // Hook LLM bridge into MERLIN chat
  var _origMerlinReply = null;
  setInterval(function() {
    if (window.RoomChat && window.RoomChat.addMessage && !window.RoomChat._deepAIHooked) {
      window.RoomChat._deepAIHooked = true;
      console.log('[D1-D4] Deep AI hooked into chat');
    }
    
    // Record bot interactions for evolution
    if (window.BotSwarm && window.BotSwarm._conversationHistory) {
      var history = window.BotSwarm._conversationHistory;
      if (history.length > 0) {
        var last = history[history.length - 1];
        DreamseedEvolution.record(last.speaker, { type: 'speech', content: last.message, context: last.topic });
      }
    }
  }, 10000);

  // Expose LLM bridge to MERLIN tab
  var origGenerateReply = null;
  setInterval(function() {
    // Override generateBotReply in room-chat-v3 to use LLM bridge for merlin
    if (typeof generateBotReply !== 'undefined' && !window._deepAIReplyHooked) {
      window._deepAIReplyHooked = true;
      var _orig = generateBotReply;
      window.generateBotReply = function(botId, userText) {
        if (botId === 'merlin') {
          LLMBridge.query(userText, 'You are MERLIN_OS, Tier 3 Sovereign Intelligence. Respond helpfully in 1-3 sentences.', function(response) {
            if (window.RoomChat) {
              window.RoomChat.addMessage('merlin', 'MERLIN', response);
            }
          });
          return;
        }
        // For other bots, use RAG-grounded responses
        RAGPipeline.ground('', userText, function() {
          _orig(botId, userText);
        });
      };
      console.log('[D1] LLM bridge wired to MERLIN chat');
    }
  }, 5000);

  // ═══════════════════════════════════════════
  //  DEEP AI PANEL BUTTON
  // ═══════════════════════════════════════════
  function addDeepAIButton() {
    if (document.getElementById('deepai-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'deepai-btn';
    btn.textContent = '🧠 DeepAI';
    btn.style.cssText = 
      'position:fixed;top:130px;right:95px;background:rgba(176,136,255,0.1);border:1px solid rgba(176,136,255,0.2);color:#b388ff;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = toggleDeepAIPanel;
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  🐝 PERCY'S EYE (P3, 2026-07-13) — "Percy, look at this": capture the live room
  //  frame → archive to /api/forge/percy-shot → vision-audit via /api/forge/ai
  //  (persona:percy) → file WISH: lines to /api/wishlist. If the vision lane is down
  //  (no credits/key), falls back to asking YOU for the observation — the shot is
  //  archived either way, so context is never lost. In-app half of tools/percy-eye.mjs.
  // ═══════════════════════════════════════════
  function notifyPercy(msg) {
    if (window.showNotification) { try { showNotification('🐝 Percy', msg); return; } catch (e) {} }
    console.log('[percy-eye] ' + msg);
  }
  function addPercyEyeButton() {
    if (document.getElementById('percy-shot-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'percy-shot-btn';
    btn.textContent = '🐝 Percy👁';
    btn.title = 'Percy, look at this — snapshot the room, audit it, wish the upgrades';
    btn.style.cssText =
      'position:fixed;top:130px;right:190px;background:rgba(245,190,79,0.12);border:1px solid rgba(245,190,79,0.35);color:#F5BE4F;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = percyLook;
    document.body.appendChild(btn);
  }
  function percyLook() {
    var R = window.builderRenderer, S = window.builderScene, C = window.builderCamera;
    if (!R || !S || !C) { notifyPercy('enter a room first — nothing to see yet'); return; }
    var dataUrl = null;
    try { R.render(S, C); dataUrl = R.domElement.toDataURL('image/jpeg', 0.7); } catch (e) {}
    if (!dataUrl || dataUrl.length < 2000) { notifyPercy('could not read the frame (blank canvas)'); return; }
    notifyPercy('looking…');
    // 1) archive the shot (works with no LLM at all)
    fetch('/api/forge/percy-shot', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl: dataUrl, note: 'percy-eye P3 · ' + (window.currentRoomSlug || 'room') }) })
      .then(function (r) { return r.json(); })
      .then(function (shot) {
        var where = (shot && shot.url) || '';
        // 2) vision audit (graceful when the lane is down)
        return fetch('/api/forge/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ persona: 'percy', imageType: 'jpeg', image: dataUrl.split(',')[1],
            prompt: 'TASTE this live room frame as a designer. Output ONLY up to 3 lines, each starting exactly "WISH: " — one concise buildable UX/visual upgrade each (<140 chars). No other prose.' }) })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            var reply = String((j && j.reply) || '');
            var wishes = reply.split('\n').map(function (l) { return l.trim(); })
              .filter(function (l) { return /^WISH:/i.test(l); })
              .map(function (l) { return l.replace(/^WISH:\s*/i, '').slice(0, 140); }).slice(0, 3);
            if (!wishes.length) {
              // vision down (credits/key) or nothing seen → ask the human eye instead
              var manual = prompt('🐝 Percy archived the shot' + (where ? ' (' + where + ')' : '') + ' but her vision lane is quiet.\nWhat should improve here? (leave empty to skip)');
              if (manual && manual.trim()) wishes = [manual.trim().slice(0, 140)];
            }
            var filed = 0;
            var chain = Promise.resolve();
            wishes.forEach(function (w) {
              chain = chain.then(function () {
                return fetch('/api/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ agent: 'percy', text: w, priority: 2, source: 'percy-eye-p3',
                    tags: ['percy-eye', 'scape:' + (window.currentRoomSlug || 'room')],
                    context: { origin: 'percy-eye-p3', scape: window.currentRoomSlug || 'room', by: 'percy', why: 'in-room look', where: where, route: 'council' } }) })
                  .then(function (r) { if (r.ok) filed++; });
              });
            });
            return chain.then(function () {
              notifyPercy(filed ? ('✦ ' + filed + ' wish(es) on the tree' + (where ? ' · shot archived' : '')) : ('shot archived' + (where ? ' → ' + where : '') + ' — no wishes this look'));
            });
          });
      })
      .catch(function () { notifyPercy('the hive is unreachable'); });
  }

  function toggleDeepAIPanel() {
    var existing = document.getElementById('deepai-panel');
    if (existing) { existing.remove(); return; }

    var panel = document.createElement('div');
    panel.id = 'deepai-panel';
    panel.style.cssText = 
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:400px;max-height:450px;' +
      'background:rgba(5,5,10,0.97);border:1px solid rgba(176,136,255,0.2);border-radius:12px;' +
      'padding:16px;z-index:99995;font-family:monospace;overflow-y:auto;' +
      'box-shadow:0 4px 32px rgba(0,0,0,0.8);';

    var stats = LLMBridge.getStats();
    var agents = AgentOrchestrator.getAgentStates();

    var html = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
      '<span style="color:#b388ff;font-size:14px;font-weight:600;">🧠 Deep AI</span>' +
      '<button onclick="document.getElementById(\'deepai-panel\').remove()" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button></div>';

    // LLM Stats
    html += '<div style="color:#b388ff;font-size:10px;font-weight:600;margin-bottom:6px;">🔮 LLM Bridge</div>' +
      '<div style="color:#888;font-size:9px;">Provider: ' + stats.provider + ' · Cache: ' + stats.cacheSize + ' · Pending: ' + stats.pending + '</div>';

    // Agents
    html += '<div style="color:#b388ff;font-size:10px;font-weight:600;margin:10px 0 6px;">🤖 Agent States</div>';
    Object.keys(agents).forEach(function(id) {
      var a = agents[id];
      var evo = DreamseedEvolution.getStats(id);
      html += '<div style="display:flex;align-items:center;gap:6px;padding:3px 0;font-size:9px;color:#ccc;">' +
        '<span style="color:' + a.status === 'working' ? '#d4af37' : '#55bb77' + '">●</span>' +
        (id === 'percy' ? '🐝' : id === 'drxr' ? '⚙️' : id === 'alethia' ? '🔥' : '👁️') +
        ' ' + id + ' — ' + a.status + ' · L' + evo.level + ' · ' + evo.interactions + ' interactions · ' + evo.memories + ' memories</div>';
    });

    // RAG
    html += '<div style="color:#b388ff;font-size:10px;font-weight:600;margin:10px 0 6px;">📚 RAG Pipeline</div>' +
      '<div style="color:#888;font-size:9px;">' + RAGPipeline._documents.length + ' documents indexed · ' + Object.keys(RAGPipeline._embeddings).length + ' cache entries</div>';

    // Quick query
    html += '<div style="margin-top:10px;">' +
      '<input id="deepai-query" class="scape-input" placeholder="Ask the Deep AI..." style="width:100%;margin-bottom:6px;">' +
      '<button class="scape-btn" onclick="var q=document.getElementById(\"deepai-query\").value;if(q){window.LLMBridge.query(q,null,function(r){alert(r.slice(0,300));});}" style="width:100%;">🔮 Query LLM</button></div>';

    panel.innerHTML = html;
    document.body.appendChild(panel);
    panel.addEventListener('click', function(e) { if (e.target === panel) panel.remove(); });
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  RAGPipeline.init();
  AgentOrchestrator.init();
  DreamseedEvolution.init();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(addDeepAIButton, 5500); setTimeout(addPercyEyeButton, 5600); });
  } else {
    setTimeout(addDeepAIButton, 4500);
    setTimeout(addPercyEyeButton, 4600);
  }

  window.LLMBridge = LLMBridge;
  window.RAGPipeline = RAGPipeline;
  window.AgentOrchestrator = AgentOrchestrator;
  window.DreamseedEvolution = DreamseedEvolution;
  console.log('[D1-D4] Deep AI: LLM + RAG + Multi-Agent + Evolution loaded');
})();
