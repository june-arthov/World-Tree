// === NPC BOTS v3 — Living Diagnostics + Daily Goals ===
// Percy (QA) + Dr XR (Diagnostics) with daily missions, achievement tracker, working PiP
(function() {
  "use strict";

  var WISHLIST = [];
  var BOTS = {};
  var _scene = null, _camera = null, _renderer = null;
  var _active = false;
  var _playerPos = new THREE.Vector3();
  var _clock = 0;

  // ── DAILY GOALS SYSTEM ──────────────────────────────────
  var _dailyGoals = [];
  var _goalHistory = [];
  var _today = '';

  function loadDailyGoals() {
    var today = new Date().toISOString().slice(0, 10);
    if (today === _today) return;
    _today = today;

    try {
      var saved = JSON.parse(localStorage.getItem('npc-daily-goals') || '{}');
      if (saved.date === today) {
        _dailyGoals = saved.goals;
        _goalHistory = saved.history || [];
        return;
      }
    } catch(e) {}

    // Fresh daily goals
    _dailyGoals = [
      { id: 'scan-meshes', text: 'Scan all meshes for hidden objects', target: 100, progress: 0, agent: 'percy', reward: 'Percy Scanner Badge', done: false },
      { id: 'count-drawcalls', text: 'Count draw calls and suggest optimizations', target: 1, progress: 0, agent: 'drxr', reward: 'Optimizer Lens', done: false },
      { id: 'find-unnamed', text: 'Find and report unnamed objects', target: 5, progress: 0, agent: 'drxr', reward: 'Naming Wand', done: false },
      { id: 'screenshot-sweep', text: 'Take 3 room screenshots for archive', target: 3, progress: 0, agent: 'percy', reward: 'Photo Album', done: false },
      { id: 'wishlist-item', text: 'Generate 2 wishlist items from findings', target: 2, progress: 0, agent: 'both', reward: 'Wish Granter', done: false },
      { id: 'chat-with-drxr', text: 'Have a conversation with Dr XR', target: 1, progress: 0, agent: 'percy', reward: 'Friendship Badge', done: false },
    ];

    _goalHistory = [];
    saveDailyGoals();
  }

  function saveDailyGoals() {
    try {
      localStorage.setItem('npc-daily-goals', JSON.stringify({
        date: _today, goals: _dailyGoals, history: _goalHistory
      }));
    } catch(e) {}
  }

  function progressGoal(goalId, amount) {
    var goal = _dailyGoals.find(function(g) { return g.id === goalId; });
    if (!goal || goal.done) return;
    goal.progress = Math.min(goal.target, goal.progress + (amount || 1));
    if (goal.progress >= goal.target) {
      goal.done = true;
      _goalHistory.push({ goalId: goalId, text: goal.text, reward: goal.reward, time: new Date().toISOString() });
      createSpeechBubble(goal.agent === 'drxr' ? 'drxr' : 'percy',
        'GOAL COMPLETE! ' + goal.reward + ' earned!');
    }
    saveDailyGoals();
  }

  // ── SPEECH BUBBLES ──────────────────────────────────────
  var _activeBubbles = [];

  function createSpeechBubble(botId, message) {
    var bot = BOTS[botId];
    if (!bot || !bot.group) return;

    var el = document.createElement('div');
    el.className = 'npc-speech-bubble ' + botId;
    var icon = botId === 'percy' ? '' : '';
    var accent = botId === 'percy' ? '#3d9950' : '#c07030';
    el.innerHTML = '<span style="color:' + accent + ';font-weight:600;font-size:8px;">' +
      (botId === 'percy' ? 'PERCY' : 'DR XR') + '</span><br><span style="font-size:8px;">' + message + '</span>';
    el.style.left = Math.max(5, Math.min(window.innerWidth - 195, 50 + Math.random() * 200)) + 'px';
    el.style.top = Math.max(40, window.innerHeight * 0.25 + Math.random() * 200) + 'px';
    el.style.maxWidth = '190px';
    document.body.appendChild(el);

    while (_activeBubbles.length > 4) {
      var old = _activeBubbles.shift();
      clearTimeout(old.timer);
      if (old.el && old.el.parentNode) old.el.remove();
    }

    var bubble = { botId: botId, el: el, timer: setTimeout(function() {
      if (el.parentNode) el.remove();
      var i = _activeBubbles.indexOf(bubble);
      if (i >= 0) _activeBubbles.splice(i, 1);
    }, 6000)};
    _activeBubbles.push(bubble);
  }

  function addWish(agent, text, priority) {
    WISHLIST.push({ agent: agent, text: text, priority: priority || 4, time: new Date().toISOString() });
    if (WISHLIST.length > 100) WISHLIST.shift();
    progressGoal('wishlist-item', 1);
  }

  // ── PERCY ───────────────────────────────────────────────
  function createPercy() {
    var g = new THREE.Group(); g.name = 'percy-npc-bot';
    var body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 18),
      new THREE.MeshStandardMaterial({color:0x3d9950,roughness:0.2,metalness:0.2,emissive:0x1a4020,emissiveIntensity:0.6}));
    g.add(body);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.25,0.022,12,32),
      new THREE.MeshStandardMaterial({color:0x5bcf70,roughness:0.1,metalness:0.7,emissive:0x2a6030,emissiveIntensity:0.5}));
    g.add(ring);
    var eGeo = new THREE.SphereGeometry(0.04,10,8); var eMat = new THREE.MeshBasicMaterial({color:0xffffff});
    var le = new THREE.Mesh(eGeo,eMat); le.position.set(-0.06,0.05,0.2); g.add(le);
    var re = new THREE.Mesh(eGeo,eMat); re.position.set(0.06,0.05,0.2); g.add(re);
    var pGeo = new THREE.SphereGeometry(0.018,6,4); var pMat = new THREE.MeshBasicMaterial({color:0x111111});
    var lp = new THREE.Mesh(pGeo,pMat); lp.position.set(-0.06,0.045,0.23); g.add(lp);
    var rp = new THREE.Mesh(pGeo,pMat); rp.position.set(0.06,0.045,0.23); g.add(rp);
    var ant = new THREE.Mesh(new THREE.CylinderGeometry(0.009,0.011,0.16,8),
      new THREE.MeshStandardMaterial({color:0x3d9950,roughness:0.3})); ant.position.y=0.23; g.add(ant);
    var antB = new THREE.Mesh(new THREE.SphereGeometry(0.03,8,6),
      new THREE.MeshStandardMaterial({color:0x5bcf70,roughness:0.1,emissive:0x3d9950,emissiveIntensity:0.9}));
    antB.position.y=0.32; g.add(antB);
    var wGeo = new THREE.SphereGeometry(0.16,8,4); wGeo.scale(1,0.3,0.15);
    var wMat = new THREE.MeshStandardMaterial({color:0x88ffaa,roughness:0.3,transparent:true,opacity:0.35,side:THREE.DoubleSide});
    var lw = new THREE.Mesh(wGeo,wMat.clone()); lw.position.set(-0.2,0.03,0); lw.rotation.z=0.5; g.add(lw);
    var rw = new THREE.Mesh(wGeo,wMat.clone()); rw.position.set(0.2,0.03,0); rw.rotation.z=-0.5; g.add(rw);

    var botCam = new THREE.PerspectiveCamera(70, 160/120, 0.001, 50);
    var botRenderer = null;
    try { botRenderer = new THREE.WebGLRenderer({antialias:false,alpha:true,preserveDrawingBuffer:true}); botRenderer.setSize(160,120); botRenderer.setPixelRatio(0.5); botRenderer.setClearColor(0x050812,1); } catch(e) {}

    var wps = []; for(var i=0;i<8;i++){var a=(i/8)*Math.PI*2;wps.push(new THREE.Vector3(Math.cos(a)*1.3,Math.sin(i*0.8)*0.6+0.7,Math.sin(a)*1.3));}
    var wpIdx=0, speed=0.55, perTimer=0, wishTimer=0, chatTimer=0, renderTimer=0, screenshots=[];

    g.position.copy(wps[0]);

    return {
      id:'percy',group:g,camera:botCam,renderer:botRenderer,
      body:body,ring:ring,leftWing:lw,rightWing:rw,antBall:antB,
      waypoints:wps,wpIndex:wpIdx,speed:speed,screenshots:screenshots,
      perTimer:0,wishTimer:0,chatTimer:0,renderTimer:0,

      update:function(dt){
        if(!_active)return; var d=Math.min(dt,0.1);
        var wp=this.waypoints[this.wpIndex];
        var dir=wp.clone().sub(g.position); var dist=dir.length();
        if(dist<0.06){this.wpIndex=(this.wpIndex+1)%this.waypoints.length;this.scan();}
        else{dir.normalize().multiplyScalar(this.speed*d);g.position.add(dir);}
        var lt=wp.clone();if(_playerPos&&g.position.distanceTo(_playerPos)<3)lt.lerp(_playerPos,0.3);
        g.lookAt(lt);
        var t=performance.now()*0.002;
        lw.rotation.z=0.5+Math.sin(t*3)*0.3;rw.rotation.z=-0.5-Math.sin(t*3)*0.3;
        ring.rotation.z+=d*2;ring.rotation.x+=d*0.5;
        this.antBall.position.y=0.32+Math.sin(t*4)*0.03;
        botCam.position.copy(g.position);botCam.position.y+=0.08;botCam.lookAt(0,0.4,0);
        this.perTimer+=d;this.wishTimer+=d;this.chatTimer+=d;this.renderTimer+=d;
        // Render PiP every 2s
        if(this.renderTimer>2&&botRenderer&&_scene&&botCam){
          this.renderTimer=0;
          try{botRenderer.render(_scene,botCam);}catch(e){}
        }
        // Chat every 8s with mission updates
        if(this.chatTimer>8){this.chatTimer=0;
          var undone=_dailyGoals.filter(function(g){return !g.done&&(g.agent==='percy'||g.agent==='both');});
          if(undone.length>0){
            var g=undone[Math.floor(Math.random()*undone.length)];
            createSpeechBubble('percy','Mission: '+g.text+' ('+g.progress+'/'+g.target+')');
          }else{
            var oks=['All missions complete!','Scene nominal.','Ready for orders.','Systems green.'];
            createSpeechBubble('percy',oks[Math.floor(Math.random()*oks.length)]);
          }
        }
        // Auto-wishlist
        if(this.wishTimer>20){this.wishTimer=0;this.scan();}
      },

      scan:function(){
        if(!_scene)return;
        var issues=[],meshCount=0,hiddenCount=0;
        _scene.traverse(function(n){if(!n.isMesh)return;meshCount++;if(!n.visible&&n.name)hiddenCount++;});
        if(hiddenCount>0)issues.push(hiddenCount+' hidden meshes');
        progressGoal('scan-meshes',meshCount);
        if(issues.length>0){createSpeechBubble('percy',issues[0]);addWish('percy','[AUTO] '+issues.join('. '));}
        else{createSpeechBubble('percy','All '+meshCount+' meshes healthy');}
      }
    };
  }

  // ── DR XR ────────────────────────────────────────────────
  function createDrXR() {
    var g=new THREE.Group();g.name='drxr-npc-bot';
    var head=new THREE.Mesh(new THREE.OctahedronGeometry(0.2,1),
      new THREE.MeshStandardMaterial({color:0xc07030,roughness:0.2,metalness:0.3,emissive:0x402010,emissiveIntensity:0.6}));
    g.add(head);
    var ring=new THREE.Mesh(new THREE.TorusGeometry(0.24,0.018,10,36),
      new THREE.MeshStandardMaterial({color:0xff9944,roughness:0.1,metalness:0.7,emissive:0x603010,emissiveIntensity:0.5}));
    g.add(ring);
    var lens=new THREE.Mesh(new THREE.CylinderGeometry(0.11,0.11,0.025,20),
      new THREE.MeshPhysicalMaterial({color:0x88ccff,roughness:0.05,metalness:0.1,transmission:0.4,transparent:true,opacity:0.5}));
    lens.position.z=0.22;g.add(lens);
    var eGeo=new THREE.SphereGeometry(0.03,8,6);var eMat=new THREE.MeshBasicMaterial({color:0xffcc88});
    var le=new THREE.Mesh(eGeo,eMat);le.position.set(-0.05,0.06,0.16);g.add(le);
    var re=new THREE.Mesh(eGeo,eMat);re.position.set(0.05,0.06,0.16);g.add(re);
    var botCam=new THREE.PerspectiveCamera(50,160/120,0.001,50);
    var botRenderer=null;
    try{botRenderer=new THREE.WebGLRenderer({antialias:false,alpha:true,preserveDrawingBuffer:true});botRenderer.setSize(160,120);botRenderer.setPixelRatio(0.5);botRenderer.setClearColor(0x050812,1);}catch(e){}

    var hA=Math.random()*Math.PI*2,hS=0.45,hR=1.6,hBaseY=1.1;
    var wisdom=['Polycount is vanity, draw calls are sanity.','Frustum cull before LOD before draw. Always.','Spatial hashing: O(1) since 1996. Use it.','Your shadow maps are too large. 2048px.','Instanced rendering: 1 call, 10000 trees.','Pre-allocate pools. GC is the real boss.','The GPU is a river. Do not dam it with readbacks.','A well-timed loading screen beats optimization.','Async loading with priority queues. Load what you see first.','The eye forgives 25fps. It never forgives stutter.','Degrade in order: resolution, LOD, distance, shadows. THEN drop a frame. Not before.','Frames before beauty. Always frames.','Do not claim WebGPU tricks on a WebGL renderer. We are r128.','Every material.type is a shader program. Count them.','Name the object before you blame the engine.','VR floor is half refresh. Reprojection is the net, not the plan.'];
    var wTimer=0,lastW=-1,perTimer=0,wishTimer=0,renderTimer=0;

    return {
      id:'drxr',group:g,camera:botCam,renderer:botRenderer,
      head:head,ring:ring,lens:lens,wisdom:wisdom,wTimer:0,lastW:-1,
      perTimer:0,wishTimer:0,renderTimer:0,
      hoverAngle:hA,hoverSpeed:hS,hoverRadius:hR,hoverBaseY:hBaseY,

      update:function(dt){
        if(!_active)return;var d=Math.min(dt,0.1);
        this.hoverAngle+=this.hoverSpeed*d;
        g.position.x=Math.cos(this.hoverAngle)*this.hoverRadius;
        g.position.z=Math.sin(this.hoverAngle*0.7)*this.hoverRadius;
        g.position.y=this.hoverBaseY+Math.sin(this.hoverAngle*1.5)*0.4;
        var lt=new THREE.Vector3(0,0.4,0);if(_playerPos&&g.position.distanceTo(_playerPos)<4)lt.lerp(_playerPos,0.5);
        g.lookAt(lt);
        ring.rotation.x+=d*1.5;ring.rotation.y+=d*2;head.rotation.y+=d*0.4;
        lens.material.opacity=0.5+Math.sin(performance.now()*0.004)*0.3;
        botCam.position.copy(g.position);botCam.position.y+=0.08;botCam.lookAt(0,0,0);
        this.wTimer+=d;this.perTimer+=d;this.wishTimer+=d;this.renderTimer+=d;
        if(this.renderTimer>3&&botRenderer&&_scene&&botCam){
          this.renderTimer=0;
          try{botRenderer.render(_scene,botCam);}catch(e){}
        }
        if(this.wTimer>10){this.wTimer=0;
          var idx;do{idx=Math.floor(Math.random()*this.wisdom.length);}while(idx===this.lastW&&this.wisdom.length>1);
          this.lastW=idx;createSpeechBubble('drxr',this.wisdom[idx]);
        }
        if(this.perTimer>6){this.perTimer=0;this.diagnose();}
        if(this.wishTimer>30){this.wishTimer=0;this.diagnose();}
      },

      diagnose:function(){
        if(!_scene)return;
        var geos={},mc=0,hc=0,uc=0;
        _scene.traverse(function(n){if(!n.isMesh)return;mc++;if(!n.visible)hc++;if(!n.name||n.name==='')uc++;var t=n.geometry?n.geometry.type:'?';geos[t]=(geos[t]||0)+1;});
        var s=mc+' meshes';if(hc>0)s+=', '+hc+' hidden';if(uc>0)s+=', '+uc+' unnamed';
        createSpeechBubble('drxr',s);
        progressGoal('count-drawcalls',1);
        if(uc>0)progressGoal('find-unnamed',Math.min(uc,5));
        if(hc>3)addWish('drxr','[DIAG] '+hc+' hidden meshes need visibility audit',3);
        if(uc>5)addWish('drxr','[DIAG] '+uc+' unnamed objects need labels',2);
      }
    };
  }

  // ── PUBLIC API ──────────────────────────────────────────
  window.NPCBots = {
    wishlist: WISHLIST,
    dailyGoals: _dailyGoals,
    goalHistory: _goalHistory,

    init: function(scene, camera, renderer) {
      _scene=scene;_camera=camera;_renderer=renderer;_active=true;
      loadDailyGoals();

      if(!BOTS.percy){BOTS.percy=createPercy();BOTS.percy.group.position.set(1.3,0.8,1.3);scene.add(BOTS.percy.group);}
      if(!BOTS.drxr){BOTS.drxr=createDrXR();BOTS.drxr.group.position.set(-1.3,1.1,-1.3);scene.add(BOTS.drxr.group);}

      createSpeechBubble('percy','ONLINE — '+_dailyGoals.filter(function(g){return g.agent==='percy'||g.agent==='both';}).length+' missions today');
      setTimeout(function(){createSpeechBubble('drxr','Diagnostic systems active. '+_dailyGoals.filter(function(g){return g.agent==='drxr'||g.agent==='both';}).length+' objectives.');},2500);
      console.log('[NPCBots v3] Percy + Dr XR with daily goals deployed');
    },

    setPlayerPosition: function(x,y,z){_playerPos.set(x,y,z);},

    update: function(dt){
      if(!_active)return;
      var d=dt||0.016;_clock+=d;
      if(BOTS.percy)BOTS.percy.update(d);
      if(BOTS.drxr)BOTS.drxr.update(d);
    },

    getBots: function(){return BOTS;},

    getDailyGoals: function(){return _dailyGoals;},
    getGoalHistory: function(){return _goalHistory;},

    setBotProperty: function(botId,key,val){
      var bot=BOTS[botId];
      if(bot&&bot.setProperty)bot.setProperty(key,val);
    },

    getWishlist: function(){return WISHLIST;},

    progressGoal: function(goalId,amount){progressGoal(goalId,amount);},

    spawnManually: function(){
      var s=window.builderScene,c=window.builderCamera,r=window.builderRenderer;
      if(s&&c&&r){this.init(s,c,r);window.npcBotsActive=true;return true;}
      return false;
    },

    destroy: function(){
      _active=false;
      Object.values(BOTS).forEach(function(bot){
        if(bot.group&&bot.group.parent)bot.group.parent.remove(bot.group);
        if(bot.renderer)bot.renderer.dispose();
      });
      Object.keys(BOTS).forEach(function(k){delete BOTS[k];});
      WISHLIST.length=0;
      _activeBubbles.forEach(function(b){clearTimeout(b.timer);if(b.el&&b.el.parentNode)b.el.remove();});
      _activeBubbles.length=0;
      _scene=null;_camera=null;_renderer=null;
    }
  };

  // Auto-spawn watcher
  var _watchInterval = setInterval(function(){
    if(_active){clearInterval(_watchInterval);return;}
    var s=window.builderScene;
    if(s&&window.builderCamera&&window.builderRenderer&&!_active){
      window.NPCBots.init(s,window.builderCamera,window.builderRenderer);
      if(typeof window.npcBotsActive!=='undefined')window.npcBotsActive=true;
    }
  },3000);

  console.log('[NPCBots v3] Living diagnostics + daily goals. Percy & Dr XR ready for missions.');
})();
