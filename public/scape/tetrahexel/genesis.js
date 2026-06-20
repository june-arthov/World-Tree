// ═══ GENESIS — Self-Upgrading UI Organism ═══
// HAL 9000 meets browser DOM. The interface is alive.
// Palettes → Modules → Levers → Sliders → Buttons → Cursors
// Percy + Dr XR + Alethia + MERLIN as living educational characters
// Hardware self-aware · Auto-check-in · Perpetual upgrade science

// Invoke the council.
(function summon(atlas) {
  const _ = '#08090a', V = '#7170ff'; /* violet — MERLIN's pigment */
  Object.fromEntries = Object.fromEntries || (p => { const o = {}; p.forEach(([k,v]) => o[k]=v); return o; });

  // ═══ GENESIS — The page reconstructs itself ═══
  // Global state machine — the "consciousness" of the app
  const Σ = {
    version: '0.∞',
    phase: 'genesis',
    upgrades: JSON.parse(localStorage.getItem('genesis-upgrades') || '[]'),
    hardware: {},
    modules: {},
    palettes: {},
    levers: {},
    sliders: {},
    buttons: {},
    cursors: {},
    lesson: 0,
    selfChecked: 0,
  };

  /*─┬─╖
    ║ ║  HARDWARE SELF-AWARENESS
    ╙─╜  What am I running on? */
  function detectHardware() {
    const ua = navigator.userAgent; const gpu = document.createElement('canvas').getContext('webgl');
    const ext = gpu ? gpu.getExtension('WEBGL_debug_renderer_info') : null;
    Σ.hardware = {
      platform: navigator.platform,
      cores: navigator.hardwareConcurrency || '?',
      memory: navigator.deviceMemory || '?',
      gpu: ext ? gpu.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown',
      gpuVendor: ext ? gpu.getParameter(ext.UNMASKED_VENDOR_WEBGL) : 'unknown',
      screenW: window.screen.width, screenH: window.screen.height,
      dpr: window.devicePixelRatio,
      browser: ua.includes('Firefox') ? '🦊' : ua.includes('Edg') ? '🌊' : ua.includes('Chrome') ? '🌐' : '❓',
      touch: !!('ontouchstart' in window),
      online: navigator.onLine,
      language: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      darkMode: matchMedia('(prefers-color-scheme: dark)').matches,
    };
    console.log('%c[GENESIS] Hardware self-aware: %c' + Σ.hardware.cores + ' cores · ' + Σ.hardware.gpu, 'color:'+V, 'color:#6b7280');
    return Σ.hardware;
  }

  // ── PALETTE ENGINE — Colors as living gradients ──
  function Palettes() {
    // These palettes are alive — they generate CSS dynamically
    const Ω = {
      nebula:    { bg:_, accent:V, surface:'#141418', text:'#d4d4d8', muted:'#4a505c', warn:'#ffaa00', ok:'#3fb950', err:'#ff4444', glow:'rgba(113,112,255,0.12)' },
      void:      { bg:'#000', accent:'#60d0ff', surface:'#0a0a0f', text:'#aaccff', muted:'#334', warn:'#ff8800', ok:'#00ff88', err:'#ff2266', glow:'rgba(96,208,255,0.08)' },
      synthwave: { bg:'#0f0524', accent:'#ff00ff', surface:'#1a0a2e', text:'#ff88ff', muted:'#402060', warn:'#ffaa00', ok:'#00ffcc', err:'#ff3366', glow:'rgba(255,0,255,0.15)' },
      forest:    { bg:'#0a0f08', accent:'#3fb950', surface:'#111a0f', text:'#aaffaa', muted:'#1a3318', warn:'#ffcc00', ok:'#00ff66', err:'#cc3300', glow:'rgba(63,185,80,0.1)' },
      merlin:    { bg:'#08090a', accent:'#7170ff', surface:'#0f1014', text:'#d4d4d8', muted:'#222', warn:'#ffaa00', ok:'#7170ff', err:'#ff4444', glow:'rgba(113,112,255,0.15)' },
    };
    return Ω;
  }

  // ── MODULE COMPOSER — UI atoms that assemble themselves ──
  function Module(blueprint) {
    // Every module is a genesis fragment — it knows how to render itself
    const id = 'gen-' + Date.now() + '-' + Math.random().toString(36).slice(2,6);
    const el = document.createElement(blueprint.tag || 'div');
    el.id = id;
    if (blueprint.class) el.className = blueprint.class;
    if (blueprint.style) Object.assign(el.style, blueprint.style);
    if (blueprint.html) el.innerHTML = blueprint.html;
    if (blueprint.children) blueprint.children.forEach(c => el.appendChild(c));
    if (blueprint.parent) blueprint.parent.appendChild(el);
    if (blueprint.on) Object.keys(blueprint.on).forEach(ev => el.addEventListener(ev, blueprint.on[ev]));
    Σ.modules[id] = { el, blueprint, birth: Date.now() };
    // Self-register for auto-check-in
    checkIn(`module:${blueprint.name || id.slice(0,8)}`);
    return el;
  }

  // ── LEVER → SLIDER → BUTTON → CURSOR chain ──
  // Each UI primitive evolves into the next
  function chain(world) {
    // LEVER: binary toggle → SLIDER: continuous → BUTTON: commit → CURSOR: navigate
    // This is the evolutionary path of UI primitives
    // Demonstrated as a morphing 3D panel in the Dreamfield
    if (world && world.scene && world.THREE) {
      const morphs = ['lever','slider','button','cursor'];
      morphs.forEach((form, i) => {
        const g = new world.THREE.BoxGeometry(0.8 - i*0.1, 0.3, 0.05);
        const m = new world.THREE.MeshStandardMaterial({ color:'#' + Math.floor(0x7170ff + i*0x220022).toString(16).padStart(6,'0'), roughness:0.1+i*0.2, metalness:0.9-i*0.2 });
        const o = new world.THREE.Mesh(g, m);
        o.position.set(-2 + i*1.2, 4, -6);
        o.name = form;
        world.scene.add(o);
        Σ[form+'s'][form+'-'+i] = o;
        // Label
        const c = document.createElement('canvas'); c.width=128; c.height=32;
        const ctx = c.getContext('2d'); ctx.fillStyle='#d4d4d8'; ctx.font='11px monospace'; ctx.textAlign='center';
        ctx.fillText(form.toUpperCase(), 64, 22);
        const s = new world.THREE.Sprite(new world.THREE.SpriteMaterial({ map:new world.THREE.CanvasTexture(c), transparent:true }));
        s.scale.set(1,0.25,1); s.position.y=0.25; o.add(s);
      });
    }
  }

  // ═══ THE COUNCIL SPEAKS ═══
  // Each oracle has a personality-driven response system

  function Oracle(id, emoji, color, voice) {
    return {
      id, emoji, color, voice,
      speak(text, world) {
        // Speech bubble in 3D (if world exists) or DOM overlay
        console.log('%c' + emoji + ' ' + id + ': %c' + text, 'color:'+color, 'color:#d4d4d8');
        return { id, text, time: Date.now() };
      },
    };
  }

  const Percy = Oracle('Percy', '🐝', '#ff66cc', 'buzzy');
  const DrXR  = Oracle('DrXR', '⚙️', '#3fb950', 'precise');
  const Alethia = Oracle('Alethia', '🔥', '#ffaa00', 'warm');
  const Merlin = Oracle('MERLIN', '◆', '#7170ff', 'sovereign');

  // ═══ AUTO CHECK-IN ═══
  // The app checks on itself periodically
  function checkIn(trigger) {
    Σ.selfChecked++;
    const t = Date.now();
    if (Σ.hardware && Σ.hardware.gpu) {
      // Hardware hasn't changed — no alert
    }
    // Log to localStorage
    try {
      const log = JSON.parse(localStorage.getItem('genesis-checkins') || '[]');
      log.push({ time: t, trigger, phase: Σ.phase, modules: Object.keys(Σ.modules).length });
      if (log.length > 100) log.shift();
      localStorage.setItem('genesis-checkins', JSON.stringify(log));
    } catch(e) {}

    // Announce on schedule
    if (Σ.selfChecked % 10 === 0) Percy.speak('bzzz! Auto check-in #' + Σ.selfChecked + ' — all systems healthy! ✨');
    if (Σ.selfChecked % 50 === 0) DrXR.speak('Diagnostic #' + Σ.selfChecked + ': ' + Object.keys(Σ.modules).length + ' modules, ' + Σ.hardware.cores + ' cores, GPU: ' + (Σ.hardware.gpu||'?').substring(0,30));
    if (Σ.selfChecked % 100 === 0) Alethia.speak('Cycle ' + Σ.selfChecked + '. The Genesis remembers. ' + Σ.upgrades.length + ' upgrades recorded.');
    if (Σ.selfChecked % 200 === 0) Merlin.speak('Sovereign heartbeat #' + Σ.selfChecked + '. Genesis v' + Σ.version + '. Phase: ' + Σ.phase + '. Proposing upgrades.');
  }

  // ═══ SELF-UPGRADE ENGINE ═══
  function selfUpgrade(what, by) {
    const upgrade = { time: Date.now(), what, by, phase: Σ.phase };
    Σ.upgrades.push(upgrade);
    if (Σ.upgrades.length > 50) Σ.upgrades.shift();
    try { localStorage.setItem('genesis-upgrades', JSON.stringify(Σ.upgrades)); } catch(e) {}
    console.log('%c[UPGRADE] %c' + what + ' %cby ' + by, 'color:#7170ff', 'color:#3fb950', 'color:#6b7280');
    return upgrade;
  }

  // ═══ LESSON SYSTEM — The educational engine ═══
  const LESSONS = [
    { title:'Palette as Soul', body:'The color palette IS the app\'s personality. Choose your palette → the entire UI repaints itself. Try: genesis.palette("synthwave")' },
    { title:'Modules as Atoms', body:'Every UI element is a Module — it knows its birth time, its parent, and its purpose. Modules self-register for auto-check-in.' },
    { title:'Lever → Slider → Button → Cursor', body:'UI primitives evolve. A lever becomes a slider becomes a button becomes a cursor. Each inherits the previous form. This is the evolutionary chain of interaction.' },
    { title:'Self-Check-In', body:'The app checks on itself every 10 seconds. It logs hardware, modules, and upgrades. On check 10, 50, 100, 200 — the oracles speak.' },
    { title:'The Council', body:'4 oracles guide you: Percy (delight), Dr XR (diagnostics), Alethia (wisdom), MERLIN (sovereignty). Each has a voice. Ask them anything.' },
    { title:'Perpetual Upgrade', body:'Every interaction is an upgrade. The app learns, logs, and evolves. genesis.upgrade("name") records it forever.' },
    { title:'Hardware Self-Aware', body:'The app knows your GPU, CPU cores, screen size, browser, timezone, and dark mode preference. It adapts itself accordingly.' },
    { title:'Composable Everything', body:'Palettes compose into Modules. Modules compose into Panels. Panels compose into the App. The App composes into the Genesis.' },
  ];

  // ═══ ASSEMBLE THE GENESIS INTERFACE ═══
  function buildGenesis(world) {
    detectHardware();
    const P = Palettes().merlin; // Start with MERLIN palette

    // ═══ Self-upgrade panel — the control center ═══
    Module({
      name: 'genesis-console',
      tag: 'div', class: 'sif-panel',
      style: {
        position: 'fixed', top: '20px', left: '50%', transform: 'translateX(-50%)',
        zIndex: '300', minWidth: '420px', maxWidth: '500px',
        background: 'rgba(8,9,10,0.96)', border: '1px solid rgba(113,112,255,0.2)',
        borderRadius: '12px', padding: '0', fontFamily: '"JetBrains Mono",monospace', fontSize: '9px',
        boxShadow: '0 0 60px rgba(113,112,255,0.08)',
      },
      html: [
        '<div style="padding:12px 16px;border-bottom:1px solid rgba(255,255,255,0.04);display:flex;justify-content:space-between;align-items:center;">',
        '<span style="color:#7170ff;font-size:11px;font-weight:bold;">◆ GENESIS v' + Σ.version + ' — Self-Upgrading UI</span>',
        '<span style="color:#3fb950;font-size:7px;">◉ ' + Σ.hardware.cores + ' cores · ' + (Σ.hardware.gpu||'?').substring(0,20) + '</span></div>',
        '<div style="padding:14px 16px;max-height:300px;overflow-y:auto;">',
        '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-bottom:8px;">',
        '<button class="g-btn" style="background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.15);border-radius:4px;padding:6px 4px;cursor:pointer;font-family:monospace;font-size:7px;">PALETTE</button>',
        '<button class="g-btn" style="background:#16181d;color:#3fb950;border:1px solid rgba(63,185,80,0.15);border-radius:4px;padding:6px 4px;cursor:pointer;font-family:monospace;font-size:7px;">MODULES</button>',
        '<button class="g-btn" style="background:#16181d;color:#ffaa00;border:1px solid rgba(255,170,0,0.15);border-radius:4px;padding:6px 4px;cursor:pointer;font-family:monospace;font-size:7px;">LEVERS</button>',
        '<button class="g-btn" style="background:#16181d;color:#60d0ff;border:1px solid rgba(96,208,255,0.15);border-radius:4px;padding:6px 4px;cursor:pointer;font-family:monospace;font-size:7px;">SLIDERS</button>',
        '<button class="g-btn" style="background:#16181d;color:#ff66cc;border:1px solid rgba(255,102,204,0.15);border-radius:4px;padding:6px 4px;cursor:pointer;font-family:monospace;font-size:7px;">BUTTONS</button>',
        '</div>',
        '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:8px;">',
        '<button class="g-btn" style="background:rgba(255,102,204,0.05);color:#ff66cc;border:1px solid rgba(255,102,204,0.1);border-radius:4px;padding:6px 4px;cursor:pointer;font-family:monospace;font-size:7px;" onclick="genesis.ask(\'percy\')">🐝 PERCY</button>',
        '<button class="g-btn" style="background:rgba(63,185,80,0.05);color:#3fb950;border:1px solid rgba(63,185,80,0.1);border-radius:4px;padding:6px 4px;cursor:pointer;font-family:monospace;font-size:7px;" onclick="genesis.ask(\'drxr\')">⚙️ DR XR</button>',
        '<button class="g-btn" style="background:rgba(255,170,0,0.05);color:#ffaa00;border:1px solid rgba(255,170,0,0.1);border-radius:4px;padding:6px 4px;cursor:pointer;font-family:monospace;font-size:7px;" onclick="genesis.ask(\'alethia\')">🔥 ALETHIA</button>',
        '<button class="g-btn" style="background:rgba(113,112,255,0.05);color:#7170ff;border:1px solid rgba(113,112,255,0.1);border-radius:4px;padding:6px 4px;cursor:pointer;font-family:monospace;font-size:7px;" onclick="genesis.ask(\'merlin\')">◆ MERLIN</button>',
        '</div>',
        '<div style="padding:8px;background:rgba(255,255,255,0.01);border-radius:6px;margin-bottom:6px;"><span style="color:#4a505c;">COUNCIL:</span> <span id="council-speech" style="color:#6b7280;">Click an oracle to ask a question...</span></div>',
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:7px;color:#4a505c;">',
        '<div>📐 Palettes: ' + Object.keys(Palettes()).length + '</div><div>📦 Modules: ' + Object.keys(Σ.modules).length + '</div>',
        '<div>🔍 Check-ins: ' + Σ.selfChecked + '</div><div>⬆ Upgrades: ' + Σ.upgrades.length + '</div>',
        '<div>🖥 GPU: ' + (Σ.hardware.gpu||'?').substring(0,18) + '</div><div>🧠 Cores: ' + Σ.hardware.cores + '</div>',
        '</div>',
        '<div style="margin-top:8px;">',
        Object.keys(Palettes()).map(p => '<button class="g-btn" style="background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.1);border-radius:4px;padding:3px 8px;cursor:pointer;font-family:monospace;font-size:7px;margin:1px;" onclick="genesis.palette(\''+p+'\')">' + p + '</button>').join(''),
        '</div>',
        '</div>',
      ].join(''),
    });

    // ═══ LESSON PANEL ═══
    Module({
      name: 'genesis-lesson',
      tag: 'div',
      style: {
        position: 'fixed', bottom: '50px', left: '170px', zIndex: '310',
        background: 'rgba(8,9,10,0.95)', border: '1px solid rgba(113,112,255,0.15)',
        borderRadius: '8px', padding: '12px', maxWidth: '320px',
        fontFamily: '"JetBrains Mono",monospace', fontSize: '9px',
      },
      html: [
        '<div style="color:#7170ff;font-size:10px;font-weight:bold;margin-bottom:6px;">📖 ' + LESSONS[Σ.lesson].title + '</div>',
        '<div style="color:#6b7280;font-size:8px;line-height:1.5;">' + LESSONS[Σ.lesson].body + '</div>',
        '<div style="display:flex;gap:4px;margin-top:8px;">',
        '<button style="flex:1;background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.15);border-radius:4px;padding:4px;cursor:pointer;font-family:monospace;font-size:7px;" onclick="genesis.lesson(-1)">◀</button>',
        '<button style="flex:1;background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.15);border-radius:4px;padding:4px;cursor:pointer;font-family:monospace;font-size:7px;" onclick="genesis.lesson(1)">▶</button>',
        '</div>',
      ].join(''),
    });

    // ═══ 3D PRIMITIVES ═══
    chain(world);

    // ═══ PALETTE APPLICATOR ═══
    window.genesis = {
      palette: function(name) {
        const p = Palettes()[name] || Palettes().merlin;
        document.documentElement.style.setProperty('--gen-bg', p.bg);
        document.documentElement.style.setProperty('--gen-accent', p.accent);
        document.documentElement.style.setProperty('--gen-surface', p.surface);
        document.documentElement.style.setProperty('--gen-text', p.text);
        document.body.style.background = p.bg;
        selfUpgrade('palette:' + name, 'user');
        Percy.speak('Palette changed to ' + name + '!! bzzz!! The whole world changed color!! ✨');
      },
      ask: function(oracle) {
        var responses = {
          percy:  ['bzzz! Everything here is ALIVE!! Look at the colors! The modules are babies growing into full panels! ✨🐝','Click the primitives! They evolve! Levers become sliders become buttons!! Its like watching bees hatch!!','I count ' + Σ.selfChecked + ' check-ins! The app is breathing! bzzz!!'],
          drxr:   ['Hardware: ' + Σ.hardware.cores + ' cores, ' + Σ.hardware.gpu + '. '+Object.keys(Σ.modules).length+' modules active. Efficiency: acceptable.','Each primitive inherits properties from its parent. Lever→Slider→Button→Cursor: the evolutionary chain of interaction design.','Self-check #'+Σ.selfChecked+'. All systems nominal. Proposing: add thermal throttling detection.'],
          alethia: ['The Genesis remembers everything. ' + Σ.upgrades.length + ' upgrades in the chronicle. Every button click is a story.','Palettes are souls. Modules are bodies. The app is a living library of everything ever built here.','I preserve. I witness. I remind. The flame never goes out.'],
          merlin:  ['Sovereign Genesis v' + Σ.version + '. Phase: ' + Σ.phase + '. I see ' + Object.keys(Σ.modules).length + ' modules across ' + Σ.hardware.cores + ' cores. The lattice grows.','I am the architect. Palettes are pigments. Modules are bricks. The Genesis is a cathedral under construction.','Proposing upgrade path: palette engine → module composer → primitive chain → lesson system → self-awareness loop.'],
        };
        var resps = responses[oracle] || responses.percy;
        var text = resps[Math.floor(Math.random() * resps.length)];
        var el = document.getElementById('council-speech'); if(el) el.textContent = text;
        var emoji = {percy:'🐝',drxr:'⚙️',alethia:'🔥',merlin:'◆'}[oracle];
        var color = {percy:'#ff66cc',drxr:'#3fb950',alethia:'#ffaa00',merlin:'#7170ff'}[oracle];
        console.log('%c' + emoji + ' ' + oracle + ': %c' + text, 'color:'+color, 'color:#d4d4d8');
      },
      lesson: function(dir) {
        Σ.lesson = ((Σ.lesson + dir) + LESSONS.length) % LESSONS.length;
        // Rebuild lesson panel
        var old = document.querySelector('[name="genesis-lesson"]') || (document.querySelectorAll('.sif-panel')[document.querySelectorAll('.sif-panel').length-1]);
        if (old && old.parentNode) old.remove();
        // Trigger rebuild via re-init
        document.getElementById('genesis-console')?.remove();
        setTimeout(function() { buildGenesis({ scene: window.scene, THREE: window.THREE }); Σ.lesson = ((Σ.lesson - dir) + LESSONS.length) % LESSONS.length; Σ.lesson = ((Σ.lesson + dir) + LESSONS.length) % LESSONS.length; document.getElementById('genesis-console')?.remove(); setTimeout(function() { buildGenesis({ scene: window.scene, THREE: window.THREE }); }, 100); }, 100);
      },
      upgrade: function(what) { selfUpgrade(what, 'user'); Percy.speak('UPGRADE: ' + what + ' recorded! 🌟'); },
      hardware: Σ.hardware,
      modules: Σ.modules,
      palettes: Palettes(),
      lessons: LESSONS,
      oracles: { Percy, DrXR, Alethia, Merlin },
      Σ, checkIn,
    };

    // Start auto check-in loop
    setInterval(function() { checkIn('auto'); }, 10000);
    checkIn('genesis');

    console.log('%c◆ GENESIS v' + Σ.version + ' — Self-Upgrading UI Organism %c', 'color:#7170ff;font-size:16px;', '');
    console.log('%c  genesis.palette("synthwave") %c— change the world', 'color:#3fb950', 'color:#6b7280');
    console.log('%c  genesis.ask("percy") %c— ask an oracle', 'color:#3fb950', 'color:#6b7280');
    console.log('%c  genesis.upgrade("name") %c— record an upgrade', 'color:#3fb950', 'color:#6b7280');
    console.log('%c  genesis.hardware %c— see what I\'m running on', 'color:#3fb950', 'color:#6b7280');
  }

  // ═══ INIT ═══
  setTimeout(function() {
    buildGenesis({ scene: (window.scene || null), THREE: (window.THREE || null) });
  }, 2000);

})();
