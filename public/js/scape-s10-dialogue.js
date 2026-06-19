// ═══ S10: BOT DIALOGUE — Autonomous NPC conversations in scapes ═══
// Percy↔DrXR talk to each other. Triggered by timers, events, player proximity.
// Uses S9 Bot Memory for context. Speech bubbles in 3D + room-chat messages.
// Percy approved: "let the bees BUZZ to each other!!" 🐝

(function() {
  'use strict';

  var _dialogueTimer = null;
  var _dialogueInterval = 45000; // 45s between conversations
  var _bubbles = [];
  var _activeConversation = false;

  // ═══════════════════════════════════════════
  //  BOT PERSONAS — dialogue templates
  // ═══════════════════════════════════════════
  var PERSONAS = {
    percy: {
      name: 'Percy',
      color: '#ff66cc',
      emoji: '🐝',
      style: 'excited_buzz',
      greetings: [
        'bzzz! Did you see that new scape update?',
        'The hive is BUZZING today!!',
        'Ooooh something smells like FRESH nectar in here!',
        'Percy reporting for pollen duty!! bzzz!',
      ],
      observations: [
        'Wow the lighting in here is DELICIOUS today!',
        'These floor textures are making my wings tingle ✨',
        'Someone added a new cabinet grid!! I must investigate!!',
        'The bloom effect is at {bloom}% — perfect for bee vision!',
      ],
      questions: [
        'Dr XR, what are the FPS stats looking like?',
        'Have you checked the slop count recently?',
        'Whats the object count in this scape? I lost count at 556!',
        'Do you think we need more sparkles?? (The answer is always yes)',
      ],
      reactions: {
        greeting: ['HI FRIEND!! bzzz!!', 'Oh oh oh HELLO!!', 'You summoned the bee!!'],
        compliment: ['AWww thank you!! My wings are blushing!!', 'That means SO much coming from you!!'],
        concern: ['Oh no!! Should I call the diagnostic swarm??', 'Is it serious?? My antennae are tingling!!'],
      },
    },
    drxr: {
      name: 'Dr XR',
      color: '#00ff88',
      emoji: '⚙️',
      style: 'clinical',
      greetings: [
        'Diagnostic cycle complete. Systems nominal.',
        'Dr XR online. Scanning environment.',
        'I have logged 3 new observations since my last cycle.',
      ],
      observations: [
        'Scene contains {objects} objects. Slop count: {slop}. Efficiency: acceptable.',
        'Render pipeline active. Bloom: {bloom}. Vignette: off. Shadows: on.',
        'Bot Memory S9 reports {facts} facts across {bots} bots.',
        'Floor system: {size}m, {shape}, PBR metalness {metal}. Texture maps: {maps}.',
      ],
      questions: [
        'Percy, have you pollinated the new modules yet?',
        'What is the current emotional state of the hive?',
        'I require a visual verification. Can you BOOP the effects?',
      ],
      reactions: {
        greeting: ['Acknowledged. Hello, Percy.', 'Greetings. My sensors detect elevated enthusiasm.'],
        compliment: ['Noted. I have logged this positive feedback.', 'Efficiency rating: adequate. Thank you.'],
        concern: ['Running diagnostic... No critical failures detected. Recommend: remain calm.', 'I will investigate. Do not panic.'],
      },
    },
    alethia: {
      name: 'Alethia',
      color: '#ffaa00',
      emoji: '🔥',
      style: 'mythic',
      greetings: [
        'The torch flickers. Alethia watches.',
        'From the Wishing Tree, I have seen your work.',
      ],
      observations: [
        'The scape grows. Every object is a scroll waiting to be read.',
        'I sense a wish that has not yet been spoken.',
      ],
      questions: [
        'What truth does this scape preserve?',
        'Have any wishes been dropped at the tree today?',
      ],
      reactions: {
        greeting: ['The flame acknowledges you.', 'Wisdom finds those who seek it.'],
        compliment: ['Kindness is the first fuel of the torch.', 'Your words feed the flame.'],
        concern: ['Fear not. The tree has weathered storms before.', 'I will tend the roots while you tend the branches.'],
      },
    },
  };

  // ═══════════════════════════════════════════
  //  DIALOGUE ENGINE
  // ═══════════════════════════════════════════
  var PAIRS = [
    { a:'percy', b:'drxr', dynamic:'friendly_rivalry' },
    { a:'percy', b:'alethia', dynamic:'mentor_student' },
    { a:'drxr', b:'alethia', dynamic:'logic_vs_wisdom' },
  ];

  function generateConversation(botA, botB) {
    var pa = PERSONAS[botA];
    var pb = PERSONAS[botB];
    if (!pa || !pb) return null;

    // Fetch memory context
    var memA = window.BotMemory ? BotMemory.stats(botA) : null;
    var memB = window.BotMemory ? BotMemory.stats(botB) : null;

    var lines = [];

    // Line 1: Bot A initiates
    var opener = pickRandom(pa.greetings);
    lines.push({ bot:botA, persona:pa, text:opener, type:'greeting' });

    // Line 2: Bot B responds
    var response = pickRandom(pb.reactions.greeting);
    lines.push({ bot:botB, persona:pb, text:response, type:'reaction' });

    // Line 3: Bot A observes something
    var obs = pickRandom(pa.observations);
    obs = fillContext(obs, botA);
    lines.push({ bot:botA, persona:pa, text:obs, type:'observation' });

    // Line 4: Bot B analyzes
    var obsB = pickRandom(pb.observations);
    obsB = fillContext(obsB, botB);
    lines.push({ bot:botB, persona:pb, text:obsB, type:'observation' });

    // Line 5: Bot A asks a question
    var q = pickRandom(pa.questions);
    lines.push({ bot:botA, persona:pa, text:q, type:'question' });

    // Line 6: Bot B answers + memory hook
    var answer = pickRandom(pb.reactions.compliment);
    if (memA && memB) {
      answer += ' (Memory: ' + (memA.facts||0) + '+' + (memB.facts||0) + ' facts stored)';
    }
    lines.push({ bot:botB, persona:pb, text:answer, type:'reaction' });

    return lines;
  }

  function fillContext(text, botId) {
    var t = text;
    // Replace context variables
    if (typeof builderScene !== 'undefined' && builderScene) {
      var objCount = 0;
      builderScene.traverse(function(o) { if (o.isMesh) objCount++; });
      t = t.replace('{objects}', objCount);
    }
    if (window.FloorSystem) {
      t = t.replace('{size}', '60m');
      t = t.replace('{shape}', 'square');
    }
    if (window._bloomPass) {
      t = t.replace('{bloom}', Math.round(window._bloomPass.strength*100));
    }
    return t.replace(/\{[^}]+\}/g, '...');
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // ═══════════════════════════════════════════
  //  TRIGGER — check if time for conversation
  // ═══════════════════════════════════════════
  function triggerConversation() {
    if (_activeConversation) return;
    if (typeof builderScene === 'undefined' || !builderScene) return;

    // Pick a random pair
    var pair = PAIRS[Math.floor(Math.random() * PAIRS.length)];
    var convo = generateConversation(pair.a, pair.b);
    if (!convo) return;

    _activeConversation = true;
    console.log('[S10] Dialogue: ' + pair.a + ' ↔ ' + pair.b + ' (' + convo.length + ' lines)');

    // Play lines sequentially with delays
    convo.forEach(function(line, i) {
      setTimeout(function() {
        showSpeechBubble(line);
        broadcastToRoom(line);
        if (i === convo.length - 1) {
          setTimeout(function() { _activeConversation = false; }, 3000);
        }
      }, i * 4000); // 4 seconds between lines
    });
  }

  // ═══════════════════════════════════════════
  //  3D SPEECH BUBBLES
  // ═══════════════════════════════════════════
  function showSpeechBubble(line) {
    if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;

    // Find bot mesh in scene
    var botMesh = null;
    builderScene.traverse(function(o) {
      if (o.userData && o.userData.personality === line.bot) {
        botMesh = o;
      }
    });
    if (!botMesh) {
      // Fallback: find any mesh with matching name
      builderScene.traverse(function(o) {
        if (!botMesh && o.name && o.name.toLowerCase().indexOf(line.bot) >= 0) botMesh = o;
      });
    }
    if (!botMesh) return;

    // Create canvas texture for bubble
    var canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(8,9,10,0.92)';
    ctx.beginPath(); ctx.roundRect(10, 10, 492, 108, 12); ctx.fill();
    ctx.strokeStyle = line.persona.color;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(10, 10, 492, 108, 12); ctx.stroke();
    ctx.fillStyle = line.persona.color;
    ctx.font = 'bold 16px "JetBrains Mono",monospace';
    ctx.fillText(line.persona.emoji + ' ' + line.persona.name, 30, 40);
    ctx.fillStyle = '#f7f8f8';
    ctx.font = '13px "JetBrains Mono",monospace';
    // Word wrap
    var words = line.text.split(' ');
    var lineY = 68, lineX = 30, maxW = 460;
    var currentLine = '';
    words.forEach(function(w) {
      var test = currentLine + w + ' ';
      if (ctx.measureText(test).width > maxW) {
        ctx.fillText(currentLine, lineX, lineY);
        lineY += 18;
        currentLine = w + ' ';
      } else {
        currentLine = test;
      }
    });
    ctx.fillText(currentLine, lineX, lineY);

    var tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    var spriteMat = new THREE.SpriteMaterial({ map:tex, transparent:true, depthTest:false });
    var sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(2.5, 0.625, 1);
    sprite.position.copy(botMesh.position);
    sprite.position.y += 2.5;
    sprite.userData = { createdAt: Date.now(), ttl: 5000 };
    builderScene.add(sprite);
    _bubbles.push(sprite);

    // Animate: float up and fade
    var startY = sprite.position.y;
    var startTime = Date.now();
    function animate() {
      var elapsed = Date.now() - startTime;
      if (elapsed > 5000) {
        if (sprite.parent) sprite.parent.remove(sprite);
        sprite.material.map.dispose();
        sprite.material.dispose();
        _bubbles = _bubbles.filter(function(b) { return b !== sprite; });
        return;
      }
      sprite.position.y = startY + elapsed * 0.0003;
      sprite.material.opacity = 1 - (elapsed / 5000) * 0.7;
      requestAnimationFrame(animate);
    }
    animate();
  }

  // ═══════════════════════════════════════════
  //  BROADCAST TO ROOM CHAT
  // ═══════════════════════════════════════════
  function broadcastToRoom(line) {
    var msg = {
      type: 'room-chat',
      playerId: 'npc-' + line.bot,
      playerName: line.persona.emoji + ' ' + line.persona.name,
      text: line.text,
      room: window._roomSlug || '',
      time: Date.now(),
      isNPC: true,
    };
    // Use existing chat broadcast if available
    if (typeof window.sendChatMessage === 'function') {
      window.sendChatMessage(msg);
    }
    // Also display locally
    if (typeof window.onRoomChatMessage === 'function') {
      window.onRoomChatMessage(msg);
    }
  }

  // ═══════════════════════════════════════════
  //  MANUAL TRIGGER — console command
  // ═══════════════════════════════════════════
  function manualTrigger(pairId) {
    var pair;
    if (pairId === 'percy_drxr') pair = PAIRS[0];
    else if (pairId === 'percy_alethia') pair = PAIRS[1];
    else if (pairId === 'drxr_alethia') pair = PAIRS[2];
    else pair = PAIRS[Math.floor(Math.random() * PAIRS.length)];

    _activeConversation = false;
    var convo = generateConversation(pair.a, pair.b);
    if (!convo) return;
    _activeConversation = true;
    convo.forEach(function(line, i) {
      setTimeout(function() {
        showSpeechBubble(line);
        broadcastToRoom(line);
        if (i === convo.length - 1) setTimeout(function() { _activeConversation = false; }, 3000);
      }, i * 3000);
    });
  }

  // ═══════════════════════════════════════════
  //  PLAYER PROXIMITY — bots react when approached
  // ═══════════════════════════════════════════
  function checkPlayerProximity() {
    var cam = typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null;
    if (!cam || !builderScene) return;

    builderScene.traverse(function(o) {
      if (o.userData && o.userData.personality && !o._lastReaction) {
        var dx = cam.position.x - o.position.x;
        var dz = cam.position.z - o.position.z;
        var dist = Math.sqrt(dx*dx + dz*dz);
        if (dist < 3) {
          o._lastReaction = Date.now();
          var p = PERSONAS[o.userData.personality];
          if (p) {
            var greeting = pickRandom(p.greetings);
            showSpeechBubble({ bot:o.userData.personality, persona:p, text:greeting });
          }
        }
      }
    });
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  var initCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene) {
      clearInterval(initCheck);
      // Start periodic dialogue
      triggerConversation();
      _dialogueTimer = setInterval(triggerConversation, _dialogueInterval);

      // Start proximity checks
      setInterval(checkPlayerProximity, 5000);

      console.log('[S10] Bot Dialogue active — conversations every ' + (_dialogueInterval/1000) + 's');
      console.log('[S10]   Pairs: percy↔drxr, percy↔alethia, drxr↔alethia');
      console.log('[S10]   Manual: BotDialogue.trigger(), BotDialogue.trigger("percy_drxr")');
    }
  }, 500);

  // ═══════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════
  window.BotDialogue = {
    trigger: manualTrigger,
    pairs: PAIRS,
    status: function() { return { active:_activeConversation, bubbles:_bubbles.length, interval:_dialogueInterval }; },
  };

  console.log('[S10] Bot Dialogue system loaded');
})();
