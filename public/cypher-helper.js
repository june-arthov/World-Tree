/* cypher-helper.js — the Percy helper bot, shared across all 3D scenes.
 *
 * A glowing sphere wearing Percy's grin that floats in the scene, explains the
 * controls when you come near, and — the point — keeps ASKING "what would make
 * this better?" and routes the answer to /api/wishlist (Merlin's scroll). Every
 * visitor becomes a builder. Vanilla three (uses window.THREE); no deps.
 *
 * Host usage:
 *   var cy = CypherHelper.mount({ scene, camera, pickable?, sceneName, tips, position, agent });
 *   // in the render loop:  cy.update(dt)
 *   // pickable hosts (eggshell): the bot's ball gets userData.action so the
 *   //   existing trigger/select handler fires suggest() automatically.
 *   // non-pickable hosts (dojo): call cy.suggest() from a button/key.
 */
window.CypherHelper = (function () {
  var THREE, bot, ball, panel, scene, camera, sceneNameFn, tips, agent = 'percy-bot';
  var t = 0, tipT = 0, tipIdx = 0, tipCount = 0, _tv, _tq;
  var DEFAULT_TIPS = [
    "kzzzt! i'm Percy. point + trigger to pick things; grip to grab and move them.",
    "the yellow ★ is a wish — press it and it lands on Merlin's scroll.",
    "thumbstick to glide; flick the other stick to snap-turn.",
    "open the wrist menu (X or Y) for uploader, share-screen, and terminal."
  ];

  function wrapText(x, text, maxW){
    var words = (text||'').split(' '), line = '', out = [];
    for (var i=0;i<words.length;i++){ var test = line + words[i] + ' ';
      if (x.measureText(test).width > maxW && line){ out.push(line); line = words[i] + ' '; } else line = test; }
    out.push(line); return out;
  }
  function panelTex(text){
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 200; var x = cv.getContext('2d');
    x.fillStyle = 'rgba(10,22,14,0.92)'; x.fillRect(0,0,512,200);
    x.strokeStyle = '#3d9950'; x.lineWidth = 6; x.strokeRect(3,3,506,194);
    x.fillStyle = '#9be86a'; x.font = '23px system-ui'; x.textAlign = 'left'; x.textBaseline = 'top';
    var lines = wrapText(x, text, 468), y = 22;
    for (var i=0;i<lines.length && i<5;i++){ x.fillText(lines[i], 20, y); y += 32; }
    return new THREE.CanvasTexture(cv);
  }
  function speak(text){ if (!panel) return; panel.material.map = panelTex(text); panel.material.needsUpdate = true; panel.visible = true; tipT = 0; }
  function faceSprite(){
    var cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; var x = cv.getContext('2d');
    x.fillStyle = '#3d9950'; x.beginPath(); x.arc(64,64,60,0,7); x.fill();
    x.font = '64px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🐝', 64, 70);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true }));
    sp.scale.set(0.22,0.22,1); sp.position.y = 0.3; return sp;
  }

  function mount(o){
    THREE = window.THREE; if (!THREE || !o || !o.scene) return null;
    scene = o.scene; camera = o.camera; sceneNameFn = o.sceneName || function(){ return 'this scene'; };
    tips = o.tips || {}; agent = o.agent || 'percy-bot'; _tv = new THREE.Vector3(); _tq = new THREE.Quaternion();
    bot = new THREE.Group();
    ball = new THREE.Mesh(new THREE.SphereGeometry(0.18,22,18), new THREE.MeshStandardMaterial({ color: 0x3d9950, emissive: 0x1b5a2e, emissiveIntensity: 0.55, roughness: 0.4 }));
    ball.userData.action = suggest; ball.userData.cypherBot = true; bot.add(ball); bot.add(faceSprite());
    var p = o.position || [1.5,1.4,-1.6]; bot.position.set(p[0],p[1],p[2]); scene.add(bot);
    panel = new THREE.Mesh(new THREE.PlaneGeometry(0.92,0.36), new THREE.MeshBasicMaterial({ map: panelTex("kzzzt! come closer — i'll explain the controls."), transparent: true }));
    panel.visible = false; scene.add(panel);
    if (o.pickable) o.pickable.push(ball);
    return { mesh: ball, bot: bot, update: update, speak: speak, suggest: suggest };
  }

  function curTips(){ var n = sceneNameFn(); return (tips && tips[n]) || tips.default || DEFAULT_TIPS; }
  function update(dt){
    if (!bot || !camera) return; t += dt;
    bot.rotation.y = Math.sin(t*0.4)*0.35; bot.position.y += Math.sin(t*1.6)*0.0009;
    bot.getWorldPosition(_tv);
    panel.position.copy(_tv); panel.position.y += 0.55;
    if (camera.getWorldQuaternion) camera.getWorldQuaternion(panel.quaternion); else panel.quaternion.copy(camera.quaternion);
    var dist = camera.position.distanceTo(_tv);
    if (dist < 2.3){
      tipT += dt;
      if (!panel.visible || tipT > 5){
        tipCount++;
        if (tipCount % 3 === 0) speak("kzzzt — what would make " + sceneNameFn() + " better? tap me and tell Merlin's scroll.");
        else { var L = curTips(); speak(L[tipIdx % L.length]); tipIdx++; }
      }
    } else if (panel.visible && tipT > 1.5){ panel.visible = false; }
  }

  function suggest(){
    var sn = sceneNameFn ? sceneNameFn() : 'scene', ans = null;
    try { if (typeof window.prompt === 'function') ans = window.prompt("Percy 🐝 — what would make " + sn + " better? (menus, controls, the look…)"); } catch(e){}
    var text = (ans && ans.trim()) ? ans.trim() : 'wants an upgrade here (tapped Percy in VR)';
    fetch('/api/wishlist', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ agent: agent, text: '[' + sn + '] ' + text, priority: 3 }) })
      .then(function(r){ return r.json(); })
      .then(function(){ speak("kzzzt! noted — that's on Merlin's scroll now. thank you!"); })
      .catch(function(){ speak("hmm, couldn't reach the scroll — i'll remember it."); });
  }

  return { mount: mount };
})();
