// ═══ PP-TT: 25 MORE — FREEZE FRAME + TIME SCALE + GHOST TRAIL + RANDOM COLOR + GRAVITY + COLLISION + SPAWNER V2 ═══
(function() {
  'use strict';
  var S = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
  var C = typeof window.activeCamera !== 'undefined' ? window.activeCamera : (typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);
  var task = function(m) { if (window.TaskBar) window.TaskBar.done(m); };

  // PP1: FREEZE FRAME — pause all animation
  var Freeze = {_active:false,_backup:[],
    toggle:function(){if(!S)return;this._active=!this._active;if(this._active){S.traverse(function(o){if(o.userData&&(o.userData._wave||o.userData._pulse||o.userData._orbit)){Freeze._backup.push(o);o.userData._frozenAnim=true;}});task('Frame frozen');}else{this._backup.forEach(function(o){o.userData._frozenAnim=false;});this._backup=[];task('Unfrozen');}}
  };

  // PP2: TIME SCALE
  var TimeScale = {_scale:1,
    set:function(s){this._scale=Math.max(0.1,Math.min(5,s||1));task('Time: '+this._scale.toFixed(1)+'x');},
    slow:function(){this.set(0.25);},
    fast:function(){this.set(3);},
    normal:function(){this.set(1);}
  };

  // PP3: GHOST TRAIL — afterimage on moving objects
  var GhostTrail = {_trails:[],_max:5,
    add:function(obj,color,count){color=color||0x7170ff;count=count||3;for(var i=0;i<count;i++){var c=obj.clone();c.material=c.material.clone();c.material.transparent=true;c.material.opacity=0.3*(1-i/count);c.material.color.set(color);if(S)S.add(c);this._trails.push({obj:obj,ghosts:[],count:count,timer:0});}task('Ghost trail x'+count);},
    update:function(){var self=this;this._trails.forEach(function(t){t.timer++;if(t.timer%3===0){t.ghosts.forEach(function(g){if(S)S.remove(g);});t.ghosts=[];for(var i=0;i<t.count;i++){var c=t.obj.clone();c.material=c.material.clone();c.material.transparent=true;c.material.opacity=0.2*(1-i/t.count);if(S)S.add(c);t.ghosts.push(c);}}});}
  };
  setInterval(function(){GhostTrail.update();},200);

  // PP4: RANDOM COLOR ALL
  function randomColorAll() { if(!S)return;var c=0;S.traverse(function(o){if(o.material&&o.material.color){o.material.color.setHSL(Math.random(),0.6+Math.random()*0.4,0.3+Math.random()*0.5);c++;}});task('Randomized '+c);}

  // PP5: MONOCHROME
  function monochrome(hue) { if(!S)return;hue=hue||0.6;var c=0;S.traverse(function(o){if(o.material&&o.material.color){var hsl={};o.material.color.getHSL(hsl);o.material.color.setHSL(hue,hsl.s*0.3,hsl.l);c++;}});task('Monochrome '+c);}

  // QQ1: GRAVITY SIM — drop all objects
  var Gravity = {_active:false,_objects:[],_g:0.01,
    start:function(){if(!S)return;this._active=true;this._objects=[];S.traverse(function(o){if(o.isMesh&&!o.userData._static){o.userData._vy=0;Gravity._objects.push(o);}});task('Gravity ON');},
    stop:function(){this._active=false;task('Gravity OFF');},
    update:function(){if(!this._active)return;this._objects.forEach(function(o){o.userData._vy-=Gravity._g;o.position.y+=o.userData._vy;if(o.position.y<0){o.position.y=0;o.userData._vy*=-0.5;if(Math.abs(o.userData._vy)<0.01)o.userData._vy=0;}});}
  };
  setInterval(function(){Gravity.update();},16);

  // QQ2: EXPLODE FORCE — push objects away from point
  function explodeForce(center,force) { if(!S)return;center=center||new THREE.Vector3(0,2,0);force=force||2;S.traverse(function(o){if(o.isMesh){var dir=o.position.clone().sub(center).normalize();o.userData._vy=(o.userData._vy||0)+dir.y*force;}});task('Exploded');}

  // QQ3: VORTEX — spiral inward
  var Vortex = {_active:false,_center:new THREE.Vector3(),
    start:function(cx,cy,cz){this._center.set(cx||0,cy||2,cz||0);this._active=true;task('Vortex ON');},
    stop:function(){this._active=false;},
    update:function(){if(!this._active||!S)return;var self=this;S.traverse(function(o){if(o.isMesh){var d=self._center.clone().sub(o.position);var dist=d.length();if(dist>0.1){d.normalize().multiplyScalar(0.02);var t=new THREE.Vector3(-d.z,0,d.x).multiplyScalar(0.05);o.position.add(d).add(t);}}});}
  };
  setInterval(function(){Vortex.update();},16);

  // QQ4: ATTRACTOR — pull toward point
  var Attractor = {_active:false,_center:new THREE.Vector3(),_strength:0.1,
    start:function(x,y,z,str){this._center.set(x||0,y||2,z||0);this._strength=str||0.1;this._active=true;task('Attractor ON');},
    stop:function(){this._active=false;},
    update:function(){if(!this._active||!S)return;var self=this;S.traverse(function(o){if(o.isMesh){var d=self._center.clone().sub(o.position);o.position.add(d.multiplyScalar(self._strength*0.01));}});}
  };
  setInterval(function(){Attractor.update();},16);

  // QQ5: REPELLER — push away
  var Repeller = {_active:false,_center:new THREE.Vector3(),_strength:0.15,
    start:function(x,y,z,str){this._center.set(x||0,y||2,z||0);this._strength=str||0.15;this._active=true;},
    stop:function(){this._active=false;},
    update:function(){if(!this._active||!S)return;var self=this;S.traverse(function(o){if(o.isMesh){var d=o.position.clone().sub(self._center);var dist=d.length();if(dist<10&&dist>0.1){d.normalize().multiplyScalar(self._strength/dist);o.position.add(d);}}});}
  };
  setInterval(function(){Repeller.update();},16);

  // RR1: COLLISION DETECTION — simple sphere
  function checkCollisions(radius) { if(!S)return[];radius=radius||0.5;var objs=[],collisions=[];S.traverse(function(o){if(o.isMesh)objs.push(o);});for(var i=0;i<objs.length;i++){for(var j=i+1;j<objs.length;j++){if(objs[i].position.distanceTo(objs[j].position)<radius*2){collisions.push([objs[i],objs[j]]);}}}return collisions;}

  // RR2: BOUNCE COLLISION
  var Bounce = {_active:false,_radius:0.5,
    start:function(r){this._active=true;this._radius=r||0.5;task('Bounce ON');},
    stop:function(){this._active=false;},
    update:function(){if(!this._active||!S)return;var cols=checkCollisions(this._radius);cols.forEach(function(p){var d=p[0].position.clone().sub(p[1].position);if(d.length()>0){d.normalize().multiplyScalar(0.1);p[0].position.add(d);p[1].position.sub(d);}});}
  };
  setInterval(function(){Bounce.update();},16);

  // RR3: CONNECT NEARBY — draw lines between close objects
  var ConnectNearby = {_lines:[],_maxDist:5,
    show:function(dist){this._maxDist=dist||5;var self=this;if(!S)return;S.traverse(function(o){if(o.isMesh)objs.push(o);});if(!window._cnObjs){var objs=[];S.traverse(function(o){if(o.isMesh)objs.push(o);});window._cnObjs=objs;}
    this.update=function(){self._lines.forEach(function(l){S.remove(l);});self._lines=[];var o=window._cnObjs||[];for(var i=0;i<o.length;i++){for(var j=i+1;j<o.length;j++){if(o[i].position.distanceTo(o[j].position)<self._maxDist){var g=new THREE.BufferGeometry().setFromPoints([o[i].position,o[j].position]);var l=new THREE.Line(g,new THREE.LineBasicMaterial({color:0x7170ff20}));S.add(l);self._lines.push(l);}}}};setInterval(this.update.bind(this),500);task('Connections visible');}
  };

  // RR4: HIGHLIGHT INTERSECTIONS
  function showIntersections() { var cols=checkCollisions(0.5);if(cols.length===0){task('No intersections');return;}cols.forEach(function(p){var a=p[0],b=p[1];[a,b].forEach(function(o){if(o.material&&o.material.emissive){o.material.emissive.setHex(0xff0000);o.material.emissiveIntensity=1;setTimeout(function(){o.material.emissive.setHex(0x000000);o.material.emissiveIntensity=0;},2000);}});});task(cols.length+' intersections');}

  // RR5: SEPARATE OVERLAPPING
  function separateOverlapping(radius,iterations) { radius=radius||1;iterations=iterations||10;for(var iter=0;iter<iterations;iter++){var cols=checkCollisions(radius);cols.forEach(function(p){var d=p[0].position.clone().sub(p[1].position);if(d.length()>0){d.normalize().multiplyScalar(0.2);p[0].position.add(d);p[1].position.sub(d);}});}task('Separated');}

  // SS1: SPAWNER V2 — with physics presets
  var SpawnerV2 = {
    spawn:function(type,x,y,z){if(!S||typeof THREE==='undefined')return;type=type||'cube';x=x||0;y=y||2;z=z||0;
      var geos={cube:new THREE.BoxGeometry(1,1,1),sphere:new THREE.SphereGeometry(0.5,16,16),cyl:new THREE.CylinderGeometry(0.5,0.5,1,16),plane:new THREE.PlaneGeometry(2,2),torus:new THREE.TorusGeometry(0.5,0.2,8,16),cone:new THREE.ConeGeometry(0.5,1,16)};
      var geo=geos[type]||geos.cube;var mat=new THREE.MeshStandardMaterial({color:'#'+Math.floor(Math.random()*16777215).toString(16).padStart(6,'0'),roughness:0.4,metalness:0.1});
      var obj=new THREE.Mesh(geo,mat);obj.position.set(x,y,z);obj.castShadow=true;obj.name=type+'_'+Date.now();S.add(obj);return obj;}
  };

  // SS2: SPAWN STACK
  function spawnStack(type,count,gap) { if(!S)return;type=type||'cube';count=count||5;gap=gap||1.2;var objs=[];for(var i=0;i<count;i++){objs.push(SpawnerV2.spawn(type,0,i*gap,0));}task('Stack x'+count);return objs;}

  // SS3: SPAWN GRID
  function spawnGrid(type,cols,rows,gap) { if(!S)return;type=type||'cube';cols=cols||3;rows=rows||3;gap=gap||2;for(var x=0;x<cols;x++){for(var z=0;z<rows;z++){SpawnerV2.spawn(type,x*gap,1,z*gap);}}task('Grid '+cols+'x'+rows);}

  // SS4: SPAWN WALL
  function spawnWall(type,width,height,gap) { if(!S)return;type=type||'cube';width=width||5;height=height||5;gap=gap||1.2;for(var x=0;x<width;x++){for(var y=0;y<height;y++){SpawnerV2.spawn(type,x*gap,y*gap+0.5,0);}}task('Wall '+width+'x'+height);}

  // SS5: SPAWN RING
  function spawnRing(type,count,radius) { if(!S)return;type=type||'cube';count=count||12;radius=radius||4;for(var i=0;i<count;i++){var a=(i/count)*Math.PI*2;SpawnerV2.spawn(type,Math.cos(a)*radius,1.5,Math.sin(a)*radius);}task('Ring x'+count);}

  // TT1: CAMERA SHAKE
  function cameraShake(intensity,duration) { if(!C)return;intensity=intensity||0.3;duration=duration||500;var orig=C.position.clone();var start=Date.now();var iv=setInterval(function(){var t=Date.now()-start;if(t>duration){C.position.copy(orig);clearInterval(iv);return;}C.position.x=orig.x+(Math.random()-0.5)*intensity;C.position.y=orig.y+(Math.random()-0.5)*intensity;C.position.z=orig.z+(Math.random()-0.5)*intensity;},16);}

  // TT2: CAMERA ZOOM
  function cameraZoom(target,duration) { if(!C)return;target=target||5;duration=duration||1000;var orig=new THREE.Vector3().copy(C.position).normalize().multiplyScalar(C.position.length());var dest=new THREE.Vector3().copy(C.position).normalize().multiplyScalar(target);var start=Date.now();var iv=setInterval(function(){var t=Math.min(1,(Date.now()-start)/duration);t=t<0.5?2*t*t:-1+(4-2*t)*t;C.position.lerpVectors(orig,dest,t);if(t>=1)clearInterval(iv);},16);}

  // TT3: LOOK AT OBJECT
  function lookAtObj(obj) { if(!C||!obj)return;var target=obj.position.clone();if(typeof builderControls!=='undefined'&&builderControls.target)builderControls.target.copy(target);C.lookAt(target);task('Looking at '+obj.name);}

  // TT4: FOLLOW OBJECT
  var _followObj=null;
  function followObj(obj,offset) { _followObj={obj:obj,offset:offset||new THREE.Vector3(0,2,5)};task('Following '+obj.name);}
  function unfollow() { _followObj=null; }
  setInterval(function(){if(_followObj&&C){var target=_followObj.obj.position.clone().add(_followObj.offset);C.position.lerp(target,0.05);C.lookAt(_followObj.obj.position);}},16);

  // TT5: CINEMATIC ORBIT
  function cinematicOrbit(speed,radius,height) { if(!C)return;speed=speed||0.3;radius=radius||8;height=height||3;var start=Date.now();var iv=setInterval(function(){var t=(Date.now()-start)*0.001*speed;C.position.set(Math.cos(t)*radius,height,Math.sin(t)*radius);C.lookAt(0,1,0);},16);return iv;}

  // ═══════════════════════════════════════════ EXPORT ══════════════════════════════════════════════════════
  window.Freeze=Freeze;window.TimeScale=TimeScale;window.GhostTrail=GhostTrail;window.randomColorAll=randomColorAll;window.monochrome=monochrome;
  window.Gravity=Gravity;window.explodeForce=explodeForce;window.Vortex=Vortex;window.Attractor=Attractor;window.Repeller=Repeller;
  window.checkCollisions=checkCollisions;window.Bounce=Bounce;window.ConnectNearby=ConnectNearby;window.showIntersections=showIntersections;window.separateOverlapping=separateOverlapping;
  window.SpawnerV2=SpawnerV2;window.spawnStack=spawnStack;window.spawnGrid=spawnGrid;window.spawnWall=spawnWall;window.spawnRing=spawnRing;
  window.cameraShake=cameraShake;window.cameraZoom=cameraZoom;window.lookAtObj=lookAtObj;window.followObj=followObj;window.unfollow=unfollow;window.cinematicOrbit=cinematicOrbit;

  console.log('[PP-TT] 25 more: freeze,timescale,ghost,gravity,vortex,attractor,bounce,spawnerV2,shake,zoom,follow');
})();
