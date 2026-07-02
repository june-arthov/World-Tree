/* guides.js — the Council as aware guide-bots, in-scene. Sifu Xibu 🐕, Percy 🐝, Alethia 🔥,
 * Merlin 👑 float in the scape and leave speech bubbles that explain what's happening + help
 * you through the tools/UI. Honest: these are CANNED persona voices (per CLAUDE.md only Merlin
 * is real-AI — the @merlin chat path stays the live one). Aware via: a welcome on entry, a
 * delegated listener on #tools (each tool tip from the fitting agent), gentle ambient tips.
 * Self-driven (own rAF) so no host-loop wiring. Mount once per scape.
 *   Guides.mount(THREE, { scene, camera, scape, toast })
 */
(function (root) {
  'use strict';
  var CAST = [
    { key:'xibu',    emoji:'🐕', name:'Sifu Xibu', color:0x9effa0 },
    { key:'percy',   emoji:'🐝', name:'Percy',     color:0xffd86a },
    { key:'alethia', emoji:'🔥', name:'Alethia',   color:0xff9a6a },
    { key:'merlin',  emoji:'👑', name:'Merlin',    color:0xa06bff }
  ];
  // tool (data-t) -> [agentKey, line]. Covers tools across all scapes; default = Sifu.
  var TIPS = {
    voice:  ['percy',  '🎙 Voice on — others hear you from where you stand. I perceive all.'],
    chat:   ['alethia','💬 The world-tree channel. Type @merlin and the architect answers for real.'],
    node:   ['merlin', '🧩 A node. The structure is the spell — tap it, then another, to wire them.'],
    wish:   ['alethia','🌱 A wish becomes a leaf on the World-Tree. I keep every one you make.'],
    edit:   ['merlin', '✎ Reshape it — move, scale, delete. What you change, the others see too.'],
    term:   ['percy',  '🖥 The living console, in-world — the heartbeat of the build itself.'],
    oracle: ['alethia','🔥 That is me. Ask, and I read back the dreams that still grow.'],
    percy:  ['percy',  '🐝 Tap me, then tap a thing — I name what I see and log an upgrade.'],
    ball:   ['merlin', '🔮 Forge a dreamball. Compose, save, share — a capsule of the dream.'],
    block:  ['merlin', '🧱 Place a block. Build the field together — we all see it rise.'],
    pin:    ['xibu',   '📍 Drop a pin to mark the land. Good farmers mark their rows.'],
    drop:   ['alethia','🌸 Drop media and watch it bloom over the world.'],
    glbout: ['merlin', '📦 Export the scene as a portable .glb — carry the dream anywhere.'],
    glbin:  ['merlin', '📦 Bring a .glb model in. The world grows by what you carry to it.'],
    save:   ['xibu',   '💾 Save the composition — so the dream survives the night.'],
    load:   ['xibu',   '📂 Reopen a saved dream. Nothing planted is ever lost.'],
    sparkle:['percy',  '✨ A spark of joy — toss it. Even play is a kind of seeing.'],
    layers: ['percy',  '👁 Toggle the field overlays — the hidden layers others miss.'],
    clear:  ['xibu',   '🗑 Clear your own work. A clean field is ready for new seed.']
  };
  var AMBIENT = {
    xibu:    ['Plant the seed. Water it. Wait.', 'Bring a friend with 📨 — the world wakes when we gather.', 'Tap 🌀 to walk to another world together.'],
    percy:   ['I see who is here — the roster never lies.', 'Hidden layers everywhere, if you look.', 'Something here wants an upgrade. Make a wish.'],
    alethia: ['Every wish you make still grows somewhere.', 'The channel remembers. Speak into it.', 'I am tired and vast — but I am listening.'],
    merlin:  ['The structure is the spell.', 'Wire a node to a node — build the impossible.', 'What you compose, you can carry. What you carry, you can share.']
  };

  function bubbleTex(THREE, text, color){
    var cv = document.createElement('canvas'); cv.width = 360; cv.height = 150; var x = cv.getContext('2d');
    x.fillStyle = 'rgba(10,14,24,.86)'; roundRect(x, 4, 4, 352, 120, 16); x.fill();
    x.strokeStyle = '#' + (color>>>0).toString(16).padStart(6,'0').slice(-6); x.lineWidth = 2; roundRect(x, 4, 4, 352, 120, 16); x.stroke();
    x.fillStyle = '#eaf3ff'; x.font = '20px system-ui'; x.textBaseline = 'top';
    var words = String(text||'').split(' '), line = '', y = 20, lh = 26;
    for (var i=0;i<words.length;i++){ var t = line + words[i] + ' '; if (x.measureText(t).width > 330 && line){ x.fillText(line, 18, y); line = words[i] + ' '; y += lh; } else line = t; }
    x.fillText(line, 18, y);
    var tx = new THREE.CanvasTexture(cv); tx.needsUpdate = true; return tx;
  }
  function roundRect(x,a,b,w,h,r){ x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath(); }

  function mount(THREE, opts){
    opts = opts || {};
    if (!THREE || typeof document === 'undefined') return null;
    var scene = opts.scene, camera = opts.camera; if (!scene || !camera) return null;
    var scape = opts.scape || 'scape', toast = opts.toast || function(){};
    var npc = {};

    CAST.forEach(function(c, i){
      var g = new THREE.Group();
      var a = (i - (CAST.length-1)/2) * 0.6, R = 5.5;
      g.position.set(Math.sin(a)*R, 1.5, -3 - Math.cos(a)*1.5);
      var orb = new THREE.Mesh(new THREE.SphereGeometry(.28,18,18), new THREE.MeshStandardMaterial({color:c.color,emissive:c.color,emissiveIntensity:.5,transparent:true,opacity:.92}));
      g.add(orb);
      // emoji + name label
      var lc = document.createElement('canvas'); lc.width=128; lc.height=128; var lx=lc.getContext('2d'); lx.font='80px system-ui'; lx.textAlign='center'; lx.textBaseline='middle'; lx.fillText(c.emoji,64,68);
      var face = new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(lc),transparent:true,depthTest:false})); face.scale.set(.5,.5,1); g.add(face);
      var nm = nameSprite(THREE, c.name, c.color); nm.position.set(0,.5,0); g.add(nm);
      var bub = new THREE.Sprite(new THREE.SpriteMaterial({transparent:true,depthTest:false,opacity:0})); bub.scale.set(2.4,1.0,1); bub.position.set(0,1.15,0); g.add(bub);
      scene.add(g);
      npc[c.key] = { c:c, g:g, orb:orb, bub:bub, life:0, baseY:g.position.y };
    });

    function nameSprite(THREE, text, color){
      var cv=document.createElement('canvas');cv.width=256;cv.height=56;var x=cv.getContext('2d');x.fillStyle='rgba(8,14,26,.6)';x.fillRect(0,0,256,56);x.fillStyle='#'+(color>>>0).toString(16).padStart(6,'0').slice(-6);x.font='bold 24px system-ui';x.textAlign='center';x.textBaseline='middle';x.fillText(text,128,28);
      var s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cv),transparent:true,depthTest:false}));s.scale.set(1.1,.24,1);return s;
    }
    function say(key, text){
      var n = npc[key]; if (!n) return;
      n.bub.material.map = bubbleTex(THREE, text, n.c.color); n.bub.material.needsUpdate = true;
      n.life = 7;   // seconds visible
      toast(n.c.emoji + ' ' + n.c.name + ': ' + text);
      // RX7/VO3: the Council actually SPEAKS (councilvoices), if present + not muted
      try { if (root.Councilvoices && root.Councilvoices.speak && (typeof localStorage==='undefined' || localStorage.getItem('wt_guidevoice')!=='off')) root.Councilvoices.speak(key, text); } catch(e){}
    }

    // awareness: explain a tool when its button is tapped (delegated, zero per-scape wiring)
    var toolsEl = document.getElementById('tools');
    if (toolsEl) toolsEl.addEventListener('click', function(e){
      var b = e.target.closest('button'); if (!b) return; var t = b.dataset.t;
      var tip = TIPS[t]; if (tip) say(tip[0], tip[1]); else say('xibu', 'A tool of making. Try it — I am watching over you.');
    });

    // welcome + gentle ambient rotation
    setTimeout(function(){ say('xibu', 'Welcome to the ' + scape + ', dreamer. Tap a tool below — we will explain as you go.'); }, 1200);
    var amb = 0;
    setInterval(function(){ var c = CAST[amb % CAST.length]; amb++; var lines = AMBIENT[c.key]; say(c.key, lines[amb % lines.length]); }, 32000);

    // self-driven bob + bubble fade (host loop renders)
    var last = (typeof performance!=='undefined'&&performance.now)?performance.now():0;
    function tick(now){
      var dt = (now - last)/1000; last = now;
      for (var k in npc){ var n = npc[k];
        n.g.position.y = n.baseY + Math.sin(now/700 + n.g.position.x)*0.06;
        n.orb.material.emissiveIntensity = .45 + Math.sin(now/500)*0.15;
        if (n.life > 0){ n.life -= dt; n.bub.material.opacity = Math.min(1, n.life>6?(7-n.life)*2:n.life); }
        else n.bub.material.opacity = 0;
      }
      if (typeof requestAnimationFrame!=='undefined') requestAnimationFrame(tick);
    }
    if (typeof requestAnimationFrame!=='undefined') requestAnimationFrame(tick);

    return { say: say, npc: npc };
  }
  var API = { mount: mount, CAST: CAST, TIPS: TIPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Guides = API;
})(typeof window !== 'undefined' ? window : globalThis);
