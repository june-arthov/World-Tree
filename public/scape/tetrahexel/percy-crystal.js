// ═══ PERCY FOR CRYSTAL DIODE MATRIX — Function checker + BOOP verification ═══
(function() {
  if (window._percyCrystal) return; window._percyCrystal = true;

  var P = {
    mesh: null, billboard: null, ring: null, particles: null,
    active: false, wandering: false, wanderTarget: null,
    lastBoop: 0, boopResults: [],
    speechBubble: null, speechTimeout: null,
  };

  // ═══ SPAWN PERCY IN THE MATRIX ═══
  function spawn() {
    if (typeof THREE === 'undefined' || !window.scene) { setTimeout(spawn, 500); return; }

    // Pink glass bee-body
    var geo = new THREE.SphereGeometry(0.25, 16, 16);
    var mat = new THREE.MeshStandardMaterial({ color:'#ff66cc', roughness:0.1, metalness:0, transparent:true, opacity:0.88, emissive:'#ff66cc', emissiveIntensity:0.3 });
    P.mesh = new THREE.Mesh(geo, mat);
    P.mesh.position.set(5, 2, 5); P.mesh.name = 'percy-crystal';
    window.scene.add(P.mesh);

    // Glow ring
    var rGeo = new THREE.TorusGeometry(0.28, 0.025, 8, 24);
    P.ring = new THREE.Mesh(rGeo, new THREE.MeshBasicMaterial({ color:'#ff66cc', transparent:true, opacity:0.5 }));
    P.mesh.add(P.ring);

    // Golden particles
    var pGeo = new THREE.BufferGeometry(), pCount = 16, pPos = new Float32Array(pCount*3);
    for (var i=0;i<pCount;i++) { pPos[i*3]=(Math.random()-0.5)*0.5; pPos[i*3+1]=(Math.random()-0.5)*0.5; pPos[i*3+2]=(Math.random()-0.5)*0.5; }
    pGeo.setAttribute('position',new THREE.BufferAttribute(pPos,3));
    P.particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ color:'#ffcc00', size:0.025, blending:THREE.AdditiveBlending, depthWrite:false }));
    P.mesh.add(P.particles);

    // Billboard
    _bil('🐝 Percy', '#ff66cc', 'Click to BOOP');
    P.active = true;
    _wander();
    console.log('[🐝 Percy] Crystal Matrix deployed — click me to BOOP! Type percy.boop() for diagnostics');
  }

  function _bil(title, color, status) {
    if (P.billboard) P.billboard.parent.remove(P.billboard);
    var c=document.createElement('canvas');c.width=256;c.height=64;
    var ctx=c.getContext('2d');
    ctx.fillStyle='rgba(8,9,10,0.92)';ctx.beginPath();ctx.roundRect(4,4,248,56,6);ctx.fill();
    ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect(4,4,248,56,6);ctx.stroke();
    ctx.fillStyle=color;ctx.font='bold 14px monospace';ctx.textAlign='center';ctx.fillText(title,128,26);
    ctx.fillStyle='#d4d4d8';ctx.font='10px monospace';ctx.fillText(status,128,46);
    var t=new THREE.CanvasTexture(c);t.minFilter=THREE.LinearFilter;
    P.billboard=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false}));
    P.billboard.scale.set(1.2,0.3,1);P.billboard.position.y=0.45;
    P.mesh.add(P.billboard);
  }

  P.say = function(text, dur) {
    if (P.speechBubble) P.speechBubble.parent.remove(P.speechBubble);
    if (P.speechTimeout) clearTimeout(P.speechTimeout);
    var c=document.createElement('canvas');c.width=320;c.height=44;
    var ctx=c.getContext('2d');
    ctx.fillStyle='rgba(8,9,10,0.95)';ctx.beginPath();ctx.roundRect(2,2,316,40,8);ctx.fill();
    ctx.strokeStyle='#ff66cc';ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect(2,2,316,40,8);ctx.stroke();
    ctx.fillStyle='#d4d4d8';ctx.font='10px monospace';ctx.textAlign='center';ctx.fillText(text.substring(0,44),160,26);
    var t=new THREE.CanvasTexture(c);t.minFilter=THREE.LinearFilter;
    P.speechBubble=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false}));
    P.speechBubble.scale.set(1.8,0.25,1);P.speechBubble.position.y=0.7;
    P.mesh.add(P.speechBubble);
    P.speechTimeout=setTimeout(function(){if(P.speechBubble&&P.speechBubble.parent)P.speechBubble.parent.remove(P.speechBubble);P.speechBubble=null;},dur||4000);
  };

  function _wander() { P.wandering=true; _pick(); }
  function _pick() { P.wanderTarget=[(Math.random()-0.5)*12,(Math.random()-0.5)*8+2,(Math.random()-0.5)*12]; }

  // ═══ BOOP — Function checking ═══
  P.boop = function() {
    var now=Date.now(); if(now-P.lastBoop<2000) { P.say('bzzz! Slow down!',1500); return; }
    P.lastBoop=now; P.say('🔍 Checking matrix...',2500);

    setTimeout(function() {
      var R=[], D=window.diodes||[], M=window.mesh, S=window.scene, C=window.camera;

      R.push({t:'Diodes', v:D.length+' nodes', r:D.length>=512?'✅':'❌'});
      R.push({t:'Active', v:D.filter(function(d){return d.active}).length, r:'✅'});
      R.push({t:'Mesh', v:M?'instanced':'missing', r:M?'✅':'❌'});
      R.push({t:'Scene', v:S?'active':'missing', r:S?'✅':'❌'});
      R.push({t:'Camera', v:C?'active':'missing', r:C?'✅':'❌'});
      R.push({t:'Renderer', v:window.renderer?'active':'missing', r:window.renderer?'✅':'❌'});
      R.push({t:'Controls', v:window.controls?'orbit':'missing', r:window.controls?'✅':'❌'});

      var avgE=D.reduce(function(s,d){return s+d.emission},0)/D.length;
      var maxE=D.reduce(function(m,d){return d.emission>m.emission?d:m},D[0]);
      R.push({t:'Avg Emission', v:avgE.toFixed(3), r:avgE>0.1?'✅':'⚠️'});
      R.push({t:'Peak', v:maxE.emission.toFixed(2)+' @ ['+maxE.ix+','+maxE.iy+','+maxE.iz+']', r:maxE.emission>0.5?'✅':'⚠️'});

      var cavCount=D.reduce(function(s,d){return s+d.cavs.length},0);
      R.push({t:'Cavities', v:cavCount+' links', r:cavCount>500?'✅':'⚠️'});

      P.boopResults=R;
      var pass=R.filter(function(r){return r.r==='✅'}).length;

      console.log('%c🐝 PERCY BOOP — Crystal Diode Matrix %c', 'color:#ff66cc;font-size:14px;', '');
      R.forEach(function(r){ console.log('%c  '+r.r+' '+r.t+': %c'+r.v, 'color:'+(r.r==='✅'?'#3fb950':'#ffaa00'), 'color:#6b7280'); });
      console.log('%c  🐝 '+pass+'/'+R.length+' — '+('█'.repeat(pass)+'░'.repeat(R.length-pass)), 'color:#ff66cc');

      P.say(pass+'/'+R.length+' checks PASSED! Matrix is '+(pass>=8?'HEALTHY!! bzzz!! ✨':'functional 🌸'),5000);
      _bil('🐝 Percy', '#ff66cc', pass+'/'+R.length+' BOOP passed');

      // Update Spectral Editor if open
      var se=document.getElementById('spectral-editor');
      if(se) { var wb=se.querySelector('[data-tab="Wishlist"]'); if(wb) wb.style.borderColor='#ff66cc'; }
    },800);
  };

  // ═══ CLICK TO BOOP ═══
  function wireClick() {
    if(!window.renderer){setTimeout(wireClick,500);return;}
    var rc=new THREE.Raycaster(),ms=new THREE.Vector2();
    window.renderer.domElement.addEventListener('click',function(e){
      if(!P.mesh)return;
      ms.x=(e.clientX/window.innerWidth)*2-1;ms.y=-(e.clientY/window.innerHeight)*2+1;
      rc.setFromCamera(ms,window.camera||null);
      if(!window.camera)return;
      var is=rc.intersectObject(P.mesh,true);
      if(is.length>0){P.boop();e.stopPropagation();}
    });
  }

  // ═══ TICK ═══
  function tick() {
    if(!P.active||!P.mesh)return;
    if(P.wandering&&P.wanderTarget){
      var dx=P.wanderTarget[0]-P.mesh.position.x,dy=P.wanderTarget[1]-P.mesh.position.y,dz=P.wanderTarget[2]-P.mesh.position.z;
      var d=Math.sqrt(dx*dx+dy*dy+dz*dz);
      if(d<0.3)_pick();
      P.mesh.position.x+=(dx/d)*0.04;P.mesh.position.y+=(dy/d)*0.02;P.mesh.position.z+=(dz/d)*0.04;
      P.ring.rotation.x+=0.04;P.ring.rotation.z+=0.03;
    }
    requestAnimationFrame(tick);
  }

  // ═══ INIT ═══
  setTimeout(function(){spawn();wireClick();tick();window.percy=P;},2000);
  console.log('[🐝 Percy] Loaded for Crystal Matrix — type percy.boop() or click the pink sphere');
})();
