// ═══ BOT SWARM — 6-Bot Social AI Engine ═══
// Percy + Dr XR + Gatekeeper + Forgemaster + Watcher + Wanderer
// 3s conversation clock · perception · flocking · wishlist gen · greeting protocol
// Deployed: Ultrawork Rush, Bot Phase

(function() {
  'use strict';

  // ═══════════════════════════════════════════════════
  //  BOT REGISTRY — All 6 bots
  // ═══════════════════════════════════════════════════
  var bots = {};
  var botList = [];
  var _scene = null;
  var _active = false;
  var _tick = 0;
  var _convClock = 0;

  // Conversation topics — technical + funny
  var TOPICS = [
    { id: 'rendering', text: 'draw calls vs frame budget', technical: true },
    { id: 'materials', text: 'PBR roughness values and you', technical: true },
    { id: 'pathfinding', text: 'best route through the eastern chamber', technical: true },
    { id: 'architecture', text: 'who built this box anyway', funny: true },
    { id: 'player', text: 'what would a player do if they saw us right now', funny: true },
    { id: 'wishes', text: 'top wishlist priority this cycle', technical: true },
    { id: 'npcs', text: 'which of us is the most useful bot', funny: true },
    { id: 'forge', text: 'optimal gold-to-shadow ratio in alloys', technical: true },
    { id: 'lore', text: 'the true history of the threshold', funny: true },
    { id: 'race', text: 'who would win in a traversal race', funny: true },
    { id: 'percy', text: 'how many bugs has Percy found today', technical: true },
    { id: 'drxr', text: 'Dr XRs most controversial diagnosis', funny: true },
    { id: 'soup', text: 'the sacred soup economy', funny: true },
    { id: 'performance', text: 'GPU memory — who is the worst offender', technical: true },
    { id: 'quests', text: 'should we add more quests or fix existing bugs', technical: true },
  ];

  var RESPONSES = {
    percy: {
      rendering: ["kzzzzt. draw calls are fine until they arent. i count 247 last scan.", "the frame budget weeps. too many transparent materials.", "i see the GPU crying. it's beautiful."],
      materials: ["roughness 0.7 is the sweet spot. trust the bee.", "metalness 1.0 is a lie and i will die on this hill.", "PBR? more like PBRRRRRR when you put roughness at 0."],
      player: ["a player would see 6 bots arguing about rendering and think 'these are my people'.", "if a player walked in right now theyd think we were debugging. we are.", "i would greet them with a wish coin. always."],
      npcs: ["me obviously. i have 17 fix-table entries. the gatekeeper has... a stick.", "drxr thinks he is. i respect the confidence.", "the wanderer is fastest but i am the most persistent."],
      soup: ["the soup is warm. i taste it every 7 cycles.", "galactic soup bar is fully stocked. i checked.", "soup economy is stable. 3.7 soupcoins per wish."],
      default: ["kzzzzt. noted.", "i see it and i am thinking about it.", "interesting. adding to observation log.", "the system hums in agreement."]
    },
    drxr: {
      rendering: ["Khhh. 247 draw calls is 200 too many. Merge your geometry.", "The GPU budget is not a suggestion. It is law.", "I could render this scene at 120fps if anyone listened to my optimization notes."],
      materials: ["PBR roughness at 0.7 is adequate. But have you considered anisotropic?", "Metalness 1.0 is physically impossible. 0.98 maximum.", "The Forgemaster understands materials better than most developers."],
      player: ["A player would witness 6 AI agents debating GPU budgets and reconsider their life choices.", "I would diagnose their rendering pipeline immediately.", "New character detected. Initiating diagnostic scan."],
      npcs: ["Percy has 17 fixes but I have 100 years of engine architecture knowledge. Different domains.", "The Watcher is underrated. Her archive is the most valuable asset here.", "We all serve the room. Ranking is irrelevant. But if you must know — I am third."],
      performance: ["The GLB is 113MB. Someone should be ashamed.", "I have identified 14 redundant draw calls in the last scan.", "GPU memory: 47% wasted on duplicate textures. Fix it."],
      default: ["Khhh. Analyzing.", "Noted. Adding to diagnostic queue.", "I have thoughts. They are orderly.", "The engine agrees."]
    },
    gatekeeper: {
      architecture: ["This box was built by the first Sovrians. Before the Dreamballs bloomed.", "Every archway is a threshold. Every threshold is a promise.", "The eastern chamber was added in the second cycle. You can see the seam if you look closely."],
      player: ["When a player enters, the threshold widens. It is known.", "I have greeted 47 visitors. Each one different. Each one welcome.", "A new traveler is the highest honor. The greeting protocol is sacred."],
      npcs: ["We each guard something. I guard the door. The Forgemaster guards the craft. The Watcher guards the knowledge.", "The Wanderer tests boundaries so I don't have to. I appreciate this.", "Percy sees what I miss. Dr XR diagnoses what I maintain. We are a system."],
      lore: ["The true history? It begins with gold and shadow. Always.", "Ask the Watcher. She has the archive. I only guard the entrance.", "Some thresholds should not be crossed. I know which ones."],
      default: ["The threshold remains. So do I.", "Noted, traveler.", "I will remember this.", "The door stands open."]
    },
    forgemaster: {
      materials: ["Alloy #47 — 70% gold, 20% shadow, 10% patience. That is the secret.", "The Watcher's archive mentions a lost forging technique. I will find it.", "Dr XR thinks he understands metallurgy. He understands RENDERING of metals. Different thing."],
      forge: ["The forge burns at exactly 1,064°C. Gold's melting point. No more, no less.", "I forged the Gatekeeper's staff. 47 folds. It will never break.", "If you need a tool, bring me materials. If you bring me nothing, I will teach you to find them."],
      npcs: ["The Wanderer brings me scraps from the far chambers. Useful. Sometimes.", "Percy asked me to forge a debugging hammer. I made it. He hasn't used it yet.", "I respect Dr XR's precision even when he is wrong about alloys."],
      performance: ["A well-forged object has no wasted mass. Your GLB has 37% wasted vertices.", "Efficiency is not just computational. It is material. It is craft.", "The eastern chamber geometry could be 40% lighter. I have told no one. Until now."],
      default: ["Hmph. Interesting.", "Bring me materials, not words.", "The forge hears you.", "Gold does not lie."]
    },
    watcher: {
      lore: ["The Sovrian Alliance was founded in the third cycle after the Bloom. I have the charter.", "Every object in this room has a story. I have recorded 847 of them.", "The threshold is older than the box. The box was built around it. Few know this."],
      architecture: ["The eastern passage shifts every 47 cycles. I have documented the pattern.", "The archways are not decorative. They are structural. And symbolic.", "Who built the box? The Sovrians. But who taught the Sovrians? That is the real question."],
      npcs: ["Percy's observations complement my archive. He sees the present. I keep the past.", "The Forgemaster thinks I don't notice when he reads my archive at night. I do.", "Dr XR's diagnostics are a form of history. Every error log is a record."],
      quests: ["More quests. Always more quests. History is a quest that never ends.", "Fix existing bugs first. Then add quests. The bugs are part of the archive too.", "I have a riddle for whoever asks next. It is a good one."],
      default: ["I have watched this.", "Your words are recorded.", "The archive notes.", "History hears you."]
    },
    wanderer: {
      race: ["I beat my own record yesterday. 43 seconds. The eastern shortcut helps.", "Racing Percy is pointless. He teleports. I have complained about this.", "The obstacle course through the lower chamber is treacherous. I mapped it anyway."],
      pathfinding: ["The best route through the eastern chamber? Through the collapsed archway. Trust me.", "I found a new path behind the forge. The Forgemaster doesn't know about it yet.", "Navmesh says the western corridor is blocked. Navmesh is wrong. I walked it."],
      player: ["New player! Race me! RIGHT NOW!", "I hope the next player is fast. The last one was slow. Respectfully.", "When a player enters, I watch their movement patterns. For science."],
      npcs: ["Percy is cheating. I don't know how but he is.", "The Gatekeeper never leaves his post. I don't understand how he does it.", "Dr XR analyzes my patrol routes for efficiency. I pretend to listen."],
      default: ["Keep moving!", "Noted while running!", "I'll map that later!", "Quick — say it while I'm passing through!"]
    }
  };

  // ═══════════════════════════════════════════════════
  //  BOTAI CLASS
  // ═══════════════════════════════════════════════════
  function BotAI(id, name, role, group, profile) {
    this.id = id;
    this.name = name;
    this.role = role;
    this.group = group;
    this.profile = profile || {};
    this.followTarget = null;
    this.followTimer = 0;
    this.lookTarget = null;
    this.lastSpeech = 0;
    this.speechCooldown = 2000 + Math.random() * 3000;
    this.wishlist = [];
    this.observations = [];
    this.mood = 'neutral'; // curious, excited, grumpy, helpful, racing
    
    // Movement
    this.speed = profile.speed || 1.0;
    this.homeX = (profile.homeLocation && profile.homeLocation.x) || 0;
    this.homeZ = (profile.homeLocation && profile.homeLocation.z) || 0;
    this.patrolRadius = profile.patrolRadius || 5;
    this.targetX = this.homeX;
    this.targetZ = this.homeZ;
    this.wanderTimer = 0;
    this.wanderInterval = 3000 + Math.random() * 4000;
  }

  BotAI.prototype.getPos = function() {
    return this.group ? this.group.position : new THREE.Vector3(this.homeX, 0, this.homeZ);
  };

  BotAI.prototype.distTo = function(other) {
    var a = this.getPos(), b = other.getPos();
    var dx = a.x - b.x, dz = a.z - b.z;
    return Math.sqrt(dx * dx + dz * dz);
  };

  BotAI.prototype.lookAt = function(target) {
    if (!this.group) return;
    var tpos = typeof target.getPos === 'function' ? target.getPos() : target;
    var dx = tpos.x - this.group.position.x;
    var dz = tpos.z - this.group.position.z;
    var angle = Math.atan2(dx, dz);
    // Smooth rotation
    this.group.rotation.y += (angle - this.group.rotation.y) * 0.1;
  };

  BotAI.prototype.speak = function(message, accent) {
    if (!this.group) return;
    accent = accent || '#d4af37';
    
    var bubble = document.createElement('div');
    bubble.className = 'bot-swarm-bubble';
    var icon = this.id === 'percy' ? '🐝' : this.id === 'drxr' ? '⚙️' : 
               this.id === 'gatekeeper' ? '🚪' : this.id === 'forgemaster' ? '🔨' :
               this.id === 'watcher' ? '👁️' : '🏃';
    bubble.innerHTML = '<span style="color:' + accent + ';font-weight:600;font-size:8px;">' +
      icon + ' ' + this.name.toUpperCase() + '</span><br>' +
      '<span style="font-size:9px;color:#e0e0e0;">' + message + '</span>';
    bubble.style.cssText = 
      'position:fixed;pointer-events:none;background:rgba(8,9,10,0.93);border:1px solid ' + accent + ';' +
      'border-radius:8px;padding:6px 10px;color:#f7f8f8;font-size:9px;font-family:monospace;' +
      'max-width:220px;z-index:99995;opacity:0;transition:opacity 0.3s;box-shadow:0 2px 12px rgba(0,0,0,0.5);';
    document.body.appendChild(bubble);

    // Screen-space position
    var self = this;
    var updatePos = function() {
      if (!self.group || !self.group.parent) { bubble.remove(); return; }
      var pos = new THREE.Vector3();
      self.group.getWorldPosition(pos);
      pos.y += 2.8;
      var cam = window.camera || window.builderCamera;
      if (!cam) return;
      pos.project(cam);
      bubble.style.left = ((pos.x * 0.5 + 0.5) * window.innerWidth) + 'px';
      bubble.style.top = Math.max(10, (-pos.y * 0.5 + 0.5) * window.innerHeight - 50) + 'px';
    };

    updatePos();
    bubble.style.opacity = '1';
    this.lastSpeech = Date.now();

    // Fade after duration
    var interval = setInterval(updatePos, 200);
    setTimeout(function() {
      clearInterval(interval);
      bubble.style.opacity = '0';
      setTimeout(function() { if (bubble.parentNode) bubble.remove(); }, 300);
    }, 5000 + message.length * 30);
  };

  BotAI.prototype.getResponse = function(topicId) {
    var pool = RESPONSES[this.id];
    if (!pool) return this.name + ' says: hmm.';
    
    var lines = pool[topicId] || pool['default'];
    var line = lines[Math.floor(Math.random() * lines.length)];
    
    // If we've already used this line recently, pick another
    if (this.observations.indexOf(line) >= 0 && lines.length > 1) {
      for (var i = 0; i < 3; i++) {
        var alt = lines[Math.floor(Math.random() * lines.length)];
        if (this.observations.indexOf(alt) < 0) { line = alt; break; }
      }
    }
    this.observations.push(line);
    if (this.observations.length > 20) this.observations.shift();
    return line;
  };

  BotAI.prototype.addWish = function(text, priority) {
    var wish = { agent: this.id, text: text, priority: priority || 3, time: new Date().toISOString() };
    this.wishlist.push(wish);
    // DISABLED 2026-06-24 — this flooded /api/wishlist (14.5k auto-wishes that drowned the
    // human scroll). Bots keep their local wishlist for bubbles; they no longer POST.
    // Re-enable (throttled!) with window.BOT_SWARM_WISHES = true.
    if (window.submitWish && window.BOT_SWARM_WISHES) {
      window.submitWish(this.id, text, 'Auto-generated from bot perception', priority);
    }
    return wish;
  };

  // ═══════════════════════════════════════════════════
  //  SWARM ENGINE
  // ═══════════════════════════════════════════════════
  var SWARM = {
    _conversationHistory: [],
    _lastTopicIdx: -1,
    _playerInScene: false,
    _playerPos: null,
    _greetedPlayers: {},

    // ── INIT ALL BOTS ──
    init: function(scene) {
      if (_active) return;
      if (!scene || typeof THREE === 'undefined') {
        setTimeout(function() { SWARM.init(scene); }, 500);
        return;
      }
      _scene = scene;

      // Register existing NPC bot groups (Percy + Dr XR from npc-bots.js)
      this._discoverExistingBots();

      // Register Sovrian NPC groups (from sovrian-spawner.js)
      this._discoverSovrianBots();

      // If we have bots, activate
      if (botList.length > 0) {
        _active = true;
        this._startLoop();
        console.log('[SWARM] Activated with ' + botList.length + ' bots:', botList.map(function(b){return b.id;}).join(', '));
      } else {
        console.log('[SWARM] No bots found yet, retrying...');
        setTimeout(function() { SWARM.init(scene); }, 2000);
      }
    },

    _discoverExistingBots: function() {
      // Check for NPCBots module (Percy + Dr XR)
      if (window.NPCBots && window.NPCBots.getBots) {
        var existingBots = window.NPCBots.getBots();
        Object.keys(existingBots).forEach(function(id) {
          if (!bots[id] && existingBots[id].group) {
            var info = existingBots[id];
            var profile = {
              speed: id === 'percy' ? 1.8 : 0.5,
              homeLocation: { x: 0, y: 0, z: 0 },
              patrolRadius: id === 'percy' ? 8 : 3
            };
            bots[id] = new BotAI(id, id === 'percy' ? 'Percy' : 'Dr XR', id === 'percy' ? 'QA Bee' : 'Diagnostics', info.group, profile);
            botList.push(bots[id]);
          }
        });
      }
    },

    _discoverSovrianBots: function() {
      if (!window.SovrianSpawner || !window.SovrianSpawner._spawned) return;
      var spawned = window.SovrianSpawner._spawned;
      Object.keys(spawned).forEach(function(id) {
        if (!bots[id] && spawned[id]) {
          var profile = window.SovrianNPCs ? window.SovrianNPCs.profiles[id] : null;
          bots[id] = new BotAI(id, profile ? profile.name : id, profile ? profile.role : '', spawned[id], profile || {});
          botList.push(bots[id]);
          console.log('[SWARM] Registered Sovrian:', id);
        }
      });
    },

    // ── MAIN LOOP ──
    _startLoop: function() {
      var self = this;
      function loop() {
        if (!_active) return;
        _tick++;
        var now = Date.now();

        // Every 3 seconds: conversation pulse
        if (now - _convClock > 3000) {
          _convClock = now;
          self._conversationPulse();
        }

        // Update all bots
        botList.forEach(function(bot) {
          self._updateBot(bot, now);
        });

        // Check for new players
        self._checkForPlayers();

        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    },

    // ── CONVERSATION PULSE (every 3s) ──
    _conversationPulse: function() {
      if (botList.length < 2) return;

      // Pick 2-3 bots to converse
      var count = Math.min(3, botList.length);
      var shuffled = botList.slice().sort(function() { return Math.random() - 0.5; });
      var speakers = shuffled.slice(0, count);

      // Pick a topic (rotate through for variety)
      this._lastTopicIdx = (this._lastTopicIdx + 1) % TOPICS.length;
      var topic = TOPICS[this._lastTopicIdx];
      
      // Pick a matching topic for the speaker personalities
      var speakerIds = speakers.map(function(s){return s.id;});
      // For percy-centric topics, make percy one of the speakers
      if (topic.id === 'percy' && bots['percy']) {
        speakers = [bots['percy']].concat(speakers.filter(function(s){return s.id !== 'percy';}).slice(0, count - 1));
      }

      // Each speaker says something about the topic
      var self = this;
      speakers.forEach(function(speaker, idx) {
        setTimeout(function() {
          var response = speaker.getResponse(topic.id);
          var accent = speaker.id === 'percy' ? '#3d9950' : speaker.id === 'drxr' ? '#c07030' :
                       speaker.id === 'gatekeeper' ? '#d4af37' : speaker.id === 'forgemaster' ? '#ff6600' :
                       speaker.id === 'watcher' ? '#7170ff' : '#55bb77';
          speaker.speak(response, accent);
          speaker.mood = topic.technical ? 'curious' : 'excited';

          // Log the exchange
          self._conversationHistory.push({
            time: new Date().toISOString(),
            topic: topic.id,
            speaker: speaker.id,
            message: response
          });
          if (self._conversationHistory.length > 50) self._conversationHistory.shift();

          // Sometimes generate a wish from the conversation
          if (Math.random() < 0.3) {
            var wishText = speaker.name + ' noticed: ' + topic.text + ' — needs attention';
            speaker.addWish(wishText, Math.random() < 0.2 ? 5 : 3);
          }

          // Make other bots look at the speaker
          botList.forEach(function(b) {
            if (b !== speaker) {
              b.lookTarget = speaker;
            }
          });

        }, idx * 800); // Stagger speech bubbles
      });
    },

    // ── UPDATE SINGLE BOT ──
    _updateBot: function(bot, now) {
      if (!bot.group || !bot.group.parent) return;

      // Flocking: pick a bot to follow
      if (bot.followTimer <= 0) {
        bot.followTimer = 2000 + Math.random() * 5000;
        // Pick a random other bot to follow
        var others = botList.filter(function(b) { return b !== bot && b.group && b.group.parent; });
        if (others.length > 0) {
          bot.followTarget = others[Math.floor(Math.random() * others.length)];
        }
      }
      bot.followTimer -= 16;

      // Wander or follow
      var targetPos;
      if (bot.followTarget && bot.followTarget.group && bot.followTarget.group.parent) {
        // Follow target but at a distance
        var ft = bot.followTarget.getPos();
        var angle = Math.random() * Math.PI * 2;
        targetPos = {
          x: ft.x + Math.cos(angle) * (1.5 + Math.random()),
          z: ft.z + Math.sin(angle) * (1.5 + Math.random())
        };
      } else {
        // Wander around home
        if (bot.wanderTimer <= 0) {
          bot.wanderTimer = bot.wanderInterval;
          var r = bot.patrolRadius * (0.2 + Math.random() * 0.8);
          var a = Math.random() * Math.PI * 2;
          bot.targetX = bot.homeX + Math.cos(a) * r;
          bot.targetZ = bot.homeZ + Math.sin(a) * r;
        }
        bot.wanderTimer -= 16;
        targetPos = { x: bot.targetX, z: bot.targetZ };
      }

      // Move toward target
      var dx = targetPos.x - bot.group.position.x;
      var dz = targetPos.z - bot.group.position.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > 0.2) {
        var speed = bot.speed * 0.03;
        bot.group.position.x += (dx / dist) * speed;
        bot.group.position.z += (dz / dist) * speed;
        
        // Face movement direction (smoothed)
        var faceAngle = Math.atan2(dx, dz);
        bot.group.rotation.y += (faceAngle - bot.group.rotation.y) * 0.08;
      }

      // Look at nearest bot occasionally
      if (bot.lookTarget && bot.lookTarget.group && bot.lookTarget.group.parent) {
        bot.lookAt(bot.lookTarget);
        if (Math.random() < 0.05) bot.lookTarget = null; // Release gaze
      }

      // Bob animation
      bot.group.position.y += Math.sin(now * 0.004) * 0.003;
    },

    // ── CHECK FOR NEW PLAYERS ──
    _checkForPlayers: function() {
      if (!_scene) return;
      var self = this;
      var foundPlayer = false;
      var playerPos = null;

      _scene.traverse(function(o) {
        if (o.userData && o.userData.isPlayer) {
          foundPlayer = true;
          playerPos = o.position.clone();
          
          // Check if this is a new player
          var playerId = o.userData.playerId || o.uuid;
          if (!self._greetedPlayers[playerId]) {
            self._greetedPlayers[playerId] = true;
            self._onNewCharacter(playerPos, o.name || 'Traveler');
          }
        }
      });

      this._playerInScene = foundPlayer;
      this._playerPos = playerPos;
    },

    // ── NEW CHARACTER GREETING PROTOCOL ──
    _onNewCharacter: function(pos, name) {
      console.log('[SWARM] New character detected:', name);
      
      // All bots swarm to greet!
      var self = this;
      botList.forEach(function(bot, idx) {
        setTimeout(function() {
          // Fly/swarm toward the new character
          bot.targetX = pos.x + (Math.random() - 0.5) * 3;
          bot.targetZ = pos.z + (Math.random() - 0.5) * 3;
          
          // Personalized greeting
          var greetings = {
            percy: 'kzzzzt! NEW PLAYER! ' + name + '! i see you! running diagnostic welcome scan!',
            drxr: 'Khhh. New entity detected: ' + name + '. Initiating threat assessment... none found. Welcome.',
            gatekeeper: name + '! You stand at the threshold! Welcome to sovrians-box!',
            forgemaster: 'A new arrival! ' + name + ', do you bring materials? No? Then welcome anyway!',
            watcher: 'A new entry for the archive. ' + name + ' has arrived. I am recording this moment.',
            wanderer: name + '!!! Race me!!! ...After you settle in. Welcome!!!'
          };
          var greeting = greetings[bot.id] || 'Welcome, ' + name + '!';
          var accent = bot.id === 'percy' ? '#3d9950' : bot.id === 'drxr' ? '#c07030' :
                       bot.id === 'gatekeeper' ? '#d4af37' : bot.id === 'forgemaster' ? '#ff6600' :
                       bot.id === 'watcher' ? '#7170ff' : '#55bb77';
          bot.speak(greeting, accent);
          bot.mood = 'excited';

          // Add welcome wish
          bot.addWish('Welcome ' + name + ' to sovrians-box! Orientation quest initiated.', 5);

          // Look at the new character
          bot.lookTarget = { getPos: function() { return pos; } };

          // Follow the new character for a while
          bot.followTarget = null;
          bot.followTimer = 15000; // 15 seconds of attention
          bot.targetX = pos.x + (Math.random() - 0.5) * 2;
          bot.targetZ = pos.z + (Math.random() - 0.5) * 2;

        }, idx * 600); // Staggered arrival
      });
    },

    // ── GET ALL BOTS ──
    getBots: function() { return botList.slice(); },

    // ── GET BOT BY ID ──
    getBot: function(id) { return bots[id] || null; },

    // ── CONVERSATION HISTORY ──
    getHistory: function() { return this._conversationHistory.slice(); },

    // ── RE-SCAN FOR NEW BOTS ──
    rescan: function() {
      this._discoverExistingBots();
      this._discoverSovrianBots();
      console.log('[SWARM] Rescan: ' + botList.length + ' bots active');
    }
  };

  // ═══════════════════════════════════════════════════
  //  AUTO-INIT
  // ═══════════════════════════════════════════════════
  var initCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      clearInterval(initCheck);
      // Give npc-bots.js and sovrian-spawner.js time to spawn
      setTimeout(function() { SWARM.init(builderScene); }, 4000);
    }
  }, 500);

  // Re-scan periodically for late-joining bots
  setInterval(function() {
    if (_active) SWARM.rescan();
  }, 10000);

  // Expose globally
  window.BotSwarm = SWARM;

  // Add CSS for bubble styling
  var style = document.createElement('style');
  style.textContent = '.bot-swarm-bubble { animation: swarmBubbleIn 0.3s ease; } @keyframes swarmBubbleIn { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }';
  document.head.appendChild(style);

  console.log('[SWARM] Bot Swarm module loaded — 6 bots, 3s conversation clock, flock AI, greeting protocol');
})();
