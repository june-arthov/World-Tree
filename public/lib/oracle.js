/* oracle.js — Alethia, Oracle of the World-Tree, as a 3D kiosk (wishlist #22).
 * "Interact with you all in 3d, with conversations about systems upgrading."
 * Alethia is a CANNED theatrical NPC (per CLAUDE.md — canned NPCs are not wired to a live
 * model; only Merlin is real). So her "conversation" is honest: curated Oracle lines + she
 * reads back the REAL shared wishlist (she "knows every dream ever made" = the wishlist) and
 * lets you whisper a new wish into it. Fixed in-scene placement => consistent across clients
 * (multiplayer-consistent without a sync verb); the wishlist is shared state, so a wish one
 * dreamer adds appears for all. Real-time chat broadcast = a later iteration (needs a WS verb).
 *
 * Oracle.mount(THREE, opts) where opts = {
 *   scene, camera, domElement,          // for the 3D kiosk + click-raycast
 *   position:[x,y,z], scape, toast      // placement, source tag, toast(fn)
 * } -> { group, open(), update(dt), dispose() }
 */
(function (root) {
  'use strict';
  var GOLD = 0xF5BE4F, PLANT = 0x6effa0;
  var LINES = [
    'I remember your first dream. It still grows.',
    'Every wish is a leaf on the World-Tree. None fall unseen.',
    'The system upgrades when a dream becomes a deed.',
    'I hold every wish ever whispered here. Some are ready to bloom.',
    'Tell me what you long for, and I will keep it among the roots.',
    'Tired roots, vast canopy. Speak — I am listening.'
  ];
  var REALM_GLYPH = { cartograph:'🗺', wayfare:'🚂', fellowship:'🤝', forge:'🎨', dreamfield:'🔮', sifu:'🐕', foundation:'🔧' };

  function labelSprite(THREE, text){
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; var x = cv.getContext('2d');
    x.fillStyle = 'rgba(8,14,26,.7)'; x.fillRect(0,0,256,64);
    x.fillStyle = '#ffe9a6'; x.font = 'bold 22px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 128, 32);
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map:new THREE.CanvasTexture(cv), transparent:true, depthTest:false }));
    s.scale.set(2.2,.55,1); return s;
  }

  function mount(THREE, opts){
    opts = opts || {};
    var scene = opts.scene, camera = opts.camera, dom = opts.domElement;
    var pos = opts.position || [0,0,-6], scape = opts.scape || 'scape';
    var toast = opts.toast || function(m){ try{ console.log('[oracle]', m); }catch(e){} };
    if (!THREE || !scene) return null;

    // ── the kiosk: a willow tree-spirit (trunk + glowing leaf-canopy + amber orb 'face') ──
    var group = new THREE.Group(); group.position.set(pos[0], pos[1], pos[2]);
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(.12,.2,2.0,8),
      new THREE.MeshStandardMaterial({ color:0x5a3b22, roughness:.9 })); trunk.position.y = 1.0; group.add(trunk);
    var canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(.95,1),
      new THREE.MeshStandardMaterial({ color:PLANT, emissive:PLANT, emissiveIntensity:.35, flatShading:true, transparent:true, opacity:.92 }));
    canopy.position.y = 2.4; group.add(canopy);
    var orb = new THREE.Mesh(new THREE.SphereGeometry(.28,16,16),
      new THREE.MeshStandardMaterial({ color:GOLD, emissive:GOLD, emissiveIntensity:.9 }));
    orb.position.y = 2.4; group.add(orb);
    var glow = new THREE.PointLight(GOLD, 1.1, 9); glow.position.set(0,2.4,0); group.add(glow);
    var label = labelSprite(THREE, '🔥 Alethia · Oracle'); label.position.set(0,3.5,0); group.add(label);
    group.userData.oracle = true;
    scene.add(group);

    // gentle life
    var t = 0;
    function update(dt){
      t += (dt || .016);
      canopy.rotation.y += (dt||.016) * .15;
      var pulse = .8 + Math.sin(t*1.6) * .35;
      orb.material.emissiveIntensity = pulse; glow.intensity = .7 + pulse*.5;
      label.position.y = 3.5 + Math.sin(t*1.2)*.05;
    }

    // ── the panel (the conversation) ──
    var panel = document.createElement('div');
    panel.id = 'oracle-panel';
    panel.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:40;display:none;' +
      'width:min(90vw,420px);max-height:80vh;overflow:auto;background:#12100a;color:#f3ead2;' +
      'border:1px solid rgba(245,190,79,.5);border-radius:16px;padding:16px;font:14px/1.5 system-ui,sans-serif;' +
      'box-shadow:0 16px 60px rgba(0,0,0,.7);';
    panel.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
        '<b style="color:#ffe9a6;font-size:15px">🔥 Alethia — Oracle of the World-Tree</b>' +
        '<button id="orc-x" style="background:#241f12;border:1px solid #5a4a22;color:#ffe9a6;border-radius:8px;padding:4px 10px;cursor:pointer">close</button></div>' +
      '<div id="orc-say" style="font-style:italic;color:#F5BE4F;margin:10px 0;min-height:38px"></div>' +
      '<div style="color:#9c906f;font-size:11px;letter-spacing:1px;margin-top:6px">DREAMS THAT STILL GROW</div>' +
      '<div id="orc-dreams" style="margin:6px 0 12px">…</div>' +
      '<div style="color:#9c906f;font-size:11px;letter-spacing:1px">WHISPER A WISH TO THE TREE</div>' +
      '<textarea id="orc-in" rows="2" placeholder="what should the world-tree grow next?" ' +
        'style="width:100%;box-sizing:border-box;margin-top:6px;background:#0e0c06;color:#f3ead2;border:1px solid #5a4a22;border-radius:9px;padding:9px;font:13px system-ui;resize:none"></textarea>' +
      '<button id="orc-send" style="margin-top:8px;width:100%;background:linear-gradient(#ffe9a6,#F5BE4F);color:#1a1206;font-weight:800;border:none;border-radius:10px;padding:11px;cursor:pointer">🌱 whisper to the World-Tree</button>';
    if (document.body) document.body.appendChild(panel);

    function say(){ panel.querySelector('#orc-say').textContent = '“' + LINES[Math.floor(t) % LINES.length] + '”'; }
    function loadDreams(){
      var box = panel.querySelector('#orc-dreams'); box.textContent = 'reading the roots…';
      fetch('/api/wishlist', { cache:'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
        var ws = (j && j.wishes) || [];
        if (!ws.length) { box.textContent = 'No dreams yet. Be the first to plant one.'; return; }
        box.innerHTML = ws.slice(0,6).map(function(w){
          var g = REALM_GLYPH[w.realm] || '🌿';
          var txt = (w.text || w.title || '').replace(/^\[[^\]]*\]\s*/,'').slice(0,72);
          return '<div style="padding:5px 0;border-bottom:1px solid #2a2414">' + g + ' ' +
            txt.replace(/</g,'&lt;') + ' <span style="color:#9c906f;font-size:11px">·' + (w.heat||0) + '🔥</span></div>';
        }).join('');
      }).catch(function(){ box.textContent = 'the roots are quiet (offline).'; });
    }
    function open(){ panel.style.display = 'block'; say(); loadDreams(); }
    function close(){ panel.style.display = 'none'; }
    panel.querySelector('#orc-x').addEventListener('click', close);
    panel.querySelector('#orc-send').addEventListener('click', function(){
      var ta = panel.querySelector('#orc-in'); var text = (ta.value||'').trim(); if (!text) return;
      fetch('/api/wishlist', { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ agent:'alethia', source:'oracle-kiosk-'+scape, text:'[oracle·'+scape+'] '+text, priority:3 }) })
        .then(function(r){ return r.json(); }).then(function(j){
          ta.value = ''; toast(j && j.deduped ? '🔥 that dream already grows — I raised it' : '🌱 your wish joins the World-Tree');
          loadDreams();
        }).catch(function(){ toast('the tree could not hear you (offline)'); });
    });

    // ── click-to-commune (desktop/mobile raycast) ──
    var ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
    function onPointer(e){
      if (!camera) return;
      var rect = (dom || e.target).getBoundingClientRect ? (dom||e.target).getBoundingClientRect() : {left:0,top:0,width:innerWidth,height:innerHeight};
      v2.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      v2.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(v2, camera);
      var hit = ray.intersectObject(group, true);
      if (hit && hit.length) open();
    }
    if (dom) dom.addEventListener('pointerdown', onPointer);

    function dispose(){ if (dom) dom.removeEventListener('pointerdown', onPointer); if (panel.parentNode) panel.remove(); if (group.parent) group.parent.remove(group); }
    return { group:group, open:open, close:close, update:update, dispose:dispose };
  }

  var API = { mount:mount, LINES:LINES };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Oracle = API;
})(typeof window !== 'undefined' ? window : globalThis);
