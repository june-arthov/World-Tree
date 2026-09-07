// ═══ X4: SOVRIAN NPCs — Profiles, dialogue, daily goals ═══
// Deployed: Ultrawork Rush, Phase X4
// Integrates with npc-bots.js for spawn + behavior

window.SovrianNPCs = {
  // ── FACTION CONFIG ──
  faction: {
    name: 'Sovrian Alliance',
    color: '#d4af37',
    shadowColor: '#4a0080',
    glyph: '⟐',
    description: 'Architects of thresholds. Builders of doorways between worlds.',
    homeRoom: 'sovrians-box'
  },

  // ── NPC DEFINITIONS ──
  profiles: {
    gatekeeper: {
      id: 'sovrian-gatekeeper',
      name: 'The Gatekeeper',
      role: 'Greeter & Quest-Giver',
      visual: {
        height: 2.1,
        robeColor: 0xd4af37,
        trimColor: 0x4a0080,
        glyph: '🚪',
        accessory: 'threshold staff',
        description: 'Tall, gold-trimmed robes, threshold staff, stands at room entrance'
      },
      homeLocation: { x: 0, y: 0, z: 8 },
      patrolRadius: 3,
      speed: 0.8,
      dialogues: {
        greet: [
          'You stand at the threshold. Few cross it. Fewer return.',
          'Welcome to sovrians-box. I am its keeper.',
          'Another traveler. The threshold grows wider.',
          'Enter freely. The forge is lit, the archive is open.',
          'I have watched this door for three cycles. You are the {count}th to pass through.'
        ],
        idle: [
          'The threshold must be maintained.',
          'Gold does not tarnish here.',
          'Every visitor leaves a mark.',
          'The Wanderer passed through an hour ago. Restless as always.',
          'Ask the Watcher if you seek history. Ask the Forgemaster if you seek steel.'
        ],
        quest: [
          'Your first task: explore the five chambers. Then return to me.',
          'The Forgemaster needs materials. Can you help?',
          'The Watcher has a riddle for you. Solve it and earn a glyph.',
          'The Wanderer challenges you to a race. Accept, if you dare.'
        ],
        farewell: [
          'Go well, traveler.',
          'The threshold remembers you.',
          'Return when you are ready for more.'
        ]
      },
      dailyGoals: [
        'Greet every visitor',
        'Maintain entrance area', 
        'Report intruders',
        'Polish the threshold',
        'Test door integrity',
        'Welcome newcomer',
        'Log departures'
      ]
    },

    forgemaster: {
      id: 'sovrian-forgemaster',
      name: 'The Forgemaster',
      role: 'Crafter & Vendor',
      visual: {
        height: 1.8,
        robeColor: 0xb8860b,
        trimColor: 0xff6600,
        glyph: '🔨',
        accessory: 'gold hammer',
        description: 'Broad-shouldered, forge apron, gold hammer, patrols forge area'
      },
      homeLocation: { x: 4, y: 0, z: -2 },
      patrolRadius: 5,
      speed: 0.6,
      dialogues: {
        greet: [
          'Gold doesn\'t lie. Either the alloy holds or it doesn\'t.',
          'You here to craft something? Show me your materials.',
          'The forge is hot. Mind your hands.',
          'I\'ve been hammering since before this box existed.'
        ],
        idle: [
          'This alloy needs more gold. Always more gold.',
          'The Gatekeeper wants new hinges. Again.',
          'Dr XR thinks he knows metallurgy. He doesn\'t.',
          'I forged the threshold staff myself. 47 folds.',
          'Good materials are hard to find. The Wanderer brings me scraps.'
        ],
        quest: [
          'Find me three units of raw gold. I\'ll forge you a tool.',
          'Bring me an object to upgrade. Anything can be improved.',
          'The forge needs fuel. Search the eastern chamber.',
          'I need an apprentice. Prove your crafting skill.'
        ],
        farewell: [
          'Keep your tools sharp.',
          'Return with materials, not questions.',
          'The forge will be here.'
        ]
      },
      dailyGoals: [
        'Forge 3 items',
        'Inspect material quality',
        'Train apprentice',
        'Upgrade forge tools',
        'Test new alloy',
        'Repair damaged object',
        'Catalog resources'
      ]
    },

    watcher: {
      id: 'sovrian-watcher',
      name: 'The Watcher',
      role: 'Lore-Keeper & Historian',
      visual: {
        height: 1.9,
        robeColor: 0x4a0080,
        trimColor: 0xd4af37,
        glyph: '👁',
        accessory: 'star-field robe',
        description: 'Hooded, floating, star-field robe, hovers near highest point'
      },
      homeLocation: { x: -3, y: 5, z: -4 },
      patrolRadius: 2,
      speed: 0.3,
      dialogues: {
        greet: [
          'I have watched this threshold for three cycles.',
          'Nothing enters or leaves without my note.',
          'Ask, and I will tell you what was.',
          'The archive is open to those who seek truth.'
        ],
        idle: [
          'The stars shift. The threshold responds.',
          'I record everything. Every visitor. Every wish. Every change.',
          'Alethia\'s torch illuminates what I archive.',
          'The Sovrians built this box before the first Dreamball bloomed.',
          'History is not the past. It is the pattern.'
        ],
        quest: [
          'Find three lore plaques scattered through the chambers. Return with their glyphs.',
          'Answer this riddle: "I am gold but not metal. I open but am not a key. What am I?"',
          'Add an entry to the archive. Record something that happened here today.',
          'The Forgemaster\'s oldest work is lost. Find it in the eastern depths.'
        ],
        farewell: [
          'What is remembered lives.',
          'Your visit is recorded.',
          'Return with questions.'
        ]
      },
      dailyGoals: [
        'Observe 10 events',
        'Record anomaly',
        'Update archives',
        'Share wisdom',
        'Watch threshold',
        'Interpret omen',
        'Meditate on history'
      ]
    },

    wanderer: {
      id: 'sovrian-wanderer',
      name: 'The Wanderer',
      role: 'Explorer & Rival',
      visual: {
        height: 1.7,
        robeColor: 0x2a5a2a,
        trimColor: 0xd4af37,
        glyph: '🧭',
        accessory: 'compass pendant',
        description: 'Lean, travel-worn cloak, compass pendant, fastest patrol route'
      },
      homeLocation: { x: 0, y: 0, z: -6 },
      patrolRadius: 15,
      speed: 1.5,
      dialogues: {
        greet: [
          'I\'ve walked every inch of this box. Think you can keep up?',
          'Another explorer! The eastern passage has changed since yesterday.',
          'Quick — there\'s a new path through the lower chamber. I found it first.',
          'You look fast. Race me to the Watcher\'s perch.'
        ],
        idle: [
          'I mapped the western corridor yesterday. Three new rooms.',
          'The box grows. I can feel it shifting.',
          'Percy beats me to the best paths. That bee is fast.',
          'I found something the Watcher doesn\'t know about yet.',
          'Always moving. Never still. That\'s the way.'
        ],
        quest: [
          'Race me! Five checkpoints. Loser buys soup.',
          'I lost my compass pendant near the forge. Find it.',
          'Discover a path I haven\'t mapped. I\'ll give you a glyph.',
          'Beat my time through the obstacle course. My record is 47 seconds.'
        ],
        farewell: [
          'Keep moving!',
          'See you on the path.',
          'Don\'t let the box trap you.'
        ]
      },
      dailyGoals: [
        'Discover new path',
        'Challenge player',
        'Map territory',
        'Return home',
        'Find shortcut',
        'Test boundary',
        'Race visitor'
      ]
    }
  },

  // ── DIALOGUE UTILITY ──
  getDialogue: function(npcId, type) {
    var profile = this.profiles[npcId];
    if (!profile || !profile.dialogues[type]) return '...';
    var lines = profile.dialogues[type];
    return lines[Math.floor(Math.random() * lines.length)];
  },

  // ── GET TODAY'S GOAL ──
  getDailyGoal: function(npcId, dayIndex) {
    var profile = this.profiles[npcId];
    if (!profile) return null;
    var goals = profile.dailyGoals;
    return goals[(dayIndex || new Date().getDay()) % goals.length];
  },

  // ── GET ALL NPC IDs ──
  getAllIds: function() {
    return Object.keys(this.profiles);
  },

  // ── SPAWN NPC IN SCENE ──
  spawnInScene: function(npcId, scene) {
    var profile = this.profiles[npcId];
    if (!profile) return null;
    if (typeof THREE === 'undefined') return null;

    var group = new THREE.Group();
    group.name = profile.name;
    group.userData = {
      npcId: npcId,
      faction: 'sovrian',
      role: profile.role,
      homeLocation: profile.homeLocation,
      patrolRadius: profile.patrolRadius,
      speed: profile.speed
    };

    // Body cylinder
    var bodyGeo = new THREE.CylinderGeometry(0.3, 0.35, profile.visual.height * 0.6, 8);
    var bodyMat = new THREE.MeshStandardMaterial({ color: profile.visual.robeColor, roughness: 0.7 });
    var body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = profile.visual.height * 0.3;
    body.castShadow = true;
    group.add(body);

    // Head sphere
    var headGeo = new THREE.SphereGeometry(0.2, 8, 8);
    var headMat = new THREE.MeshStandardMaterial({ color: 0xffddaa, roughness: 0.5 });
    var head = new THREE.Mesh(headGeo, headMat);
    head.position.y = profile.visual.height * 0.65;
    group.add(head);

    // Trim ring — brightened: the ring now glows like a lit collar
    var trimGeo = new THREE.TorusGeometry(0.22, 0.03, 8, 16);
    var trimMat = new THREE.MeshStandardMaterial({ color: profile.visual.trimColor, emissive: profile.visual.trimColor, emissiveIntensity: 0.9 });
    var trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.y = profile.visual.height * 0.55;
    trim.rotation.x = Math.PI / 2;
    group.add(trim);

    // Faceplate — the diegetic visor face (glowing glyph on dark glass)
    var faceplate = this._makeFaceplate(profile);
    faceplate.position.y = profile.visual.height * 0.65;
    group.add(faceplate);

    // Name billboard
    var nameSprite = this._makeNameSprite(profile.name);
    nameSprite.position.y = profile.visual.height + 0.4;
    group.add(nameSprite);

    group.position.set(
      profile.homeLocation.x,
      profile.homeLocation.y,
      profile.homeLocation.z
    );

    scene.add(group);
    console.log('[X4] Spawned ' + profile.name + ' at', profile.homeLocation);
    return group;
  },

  // hex int (0x4a0080) → CSS string ('#4a0080') for canvas drawing
  _css: function(c) {
    return '#' + ('000000' + (c >>> 0).toString(16)).slice(-6);
  },

  // Faceplate: a dark glass disc + a glowing glyph — the NPC's diegetic "face"
  _makeFaceplate: function(profile) {
    var g = new THREE.Group();
    var tint = this._css(profile.visual.trimColor);

    // the glass disc itself (sits on the front of the head sphere, r=0.2)
    var discGeo = new THREE.CircleGeometry(0.15, 24);
    var discMat = new THREE.MeshBasicMaterial({ color: profile.visual.trimColor });
    var disc = new THREE.Mesh(discGeo, discMat);
    disc.position.z = 0.2;
    g.add(disc);

    // the glyph on top (billboard, always readable)
    var glyph = this._makeGlyphSprite(profile.glyph || '⟐', tint);
    glyph.position.z = 0.23;
    g.add(glyph);

    return g;
  },

  _makeGlyphSprite: function(glyph, cssColor) {
    var canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 64;
    var ctx = canvas.getContext('2d');
    // dark glass face
    ctx.fillStyle = 'rgba(4,6,10,0.92)';
    ctx.beginPath(); ctx.arc(32, 32, 30, 0, Math.PI * 2); ctx.fill();
    // glow ring
    ctx.strokeStyle = cssColor; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(32, 32, 25, 0, Math.PI * 2); ctx.stroke();
    // the glyph
    ctx.font = '26px serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = cssColor;
    ctx.fillText(glyph, 32, 32);
    var tex = new THREE.CanvasTexture(canvas);
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sprite = new THREE.Sprite(mat);
    sprite.scale.set(0.42, 0.42, 1);
    return sprite;
  },

  _makeNameSprite: function(name) {
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(8,9,10,0.85)';
    ctx.fillRect(0, 0, 256, 64);
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = '#d4af37';
    ctx.textAlign = 'center';
    ctx.fillText(name, 128, 38);
    var tex = new THREE.CanvasTexture(canvas);
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sprite = new THREE.Sprite(mat);
    sprite.scale.set(2, 0.5, 1);
    return sprite;
  }
};

console.log('[X4] SovrianNPCs module loaded — 4 profiles: Gatekeeper, Forgemaster, Watcher, Wanderer');
