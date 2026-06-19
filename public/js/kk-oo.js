// ═══ KK-OO: 25 MORE — MAGNETIC SNAP + AUTO-GROUND + FLIP + SHRINK + GROW + WAVE + PULSE + EXPLODE + FADE ═══
(function() {
  'use strict';
  var S = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
  var C = typeof window.activeCamera !== 'undefined' ? window.activeCamera : (typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);
  var task = function(m) { if (window.TaskBar) window.TaskBar.done(m); };

  // KK1: MAGNETIC GRID — snap to nearest grid point
  function magSnap(obj,size) { if(!obj)return; size=size||1; obj.position.x=Math.round(obj.position.x/size)*size; obj.position.z=Math.round(obj.position.z/size)*size; }

  // KK2: AUTO-GROUND — drop to floor
  function autoGround(obj) { if(!obj)return; var box=new THREE.Box3().setFromObject(obj); obj.position.y-=box.min.y; obj.position.y+=0.01; task('Grounded'); }

  // KK3: FLIP — invert across Y
  function flipY(obj) { if(obj){obj.rotation.x+=Math.PI;obj.position.y*=-1;} task('Flipped'); }

  // KK4: SHRINK — reduce scale
  function shrink(obj,factor) { if(obj){factor=factor||0.5;obj.scale.multiplyScalar(factor);} }

  // KK5: GROW — increase scale
  function grow(obj,factor) { if(obj){factor=factor||1.5;obj.scale.multiplyScalar(factor);} }

  // LL1: WAVE MOTION — sinusoidal Y animation
  var _waves=[];
  function addWave(obj,amp,speed) { amp=amp||0.5;speed=speed||2;obj.userData._wave={base:obj.position.y,amp:amp,speed:speed,phase:Math.random()*Math.PI*2};_waves.push(obj); }
  setInterval(function(){var t=Date.now()*0.001;_waves.forEach(function(o){if(o.userData&&o.userData._wave){var w=o.userData._wave;o.position.y=w.base+Math.sin(t*w.speed+w.phase)*w.amp;}});},16);

  // LL2: PULSE — scale oscillation
  var _pulses=[];
  function addPulse(obj,amp,speed) { amp=amp||0.2;speed=speed||3; obj.userData._pulse={orig:obj.scale.x,amp:amp,speed:speed,phase:Math.random()*Math.PI*2};_pulses.push(obj); }
  setInterval(function(){var t=Date.now()*0.001;_pulses.forEach(function(o){if(o.userData&&o.userData._pulse){var p=o.userData._pulse;var s=p.orig+Math.sin(t*p.speed+p.phase)*p.amp;o.scale.setScalar(Math.max(0.1,s));}});},16);

  // LL3: ORBIT — make object orbit around point
  var _orbits=[];
  function addOrbit(obj,center,radius,speed) { center=center||new THREE.Vector3(0,1,0);radius=radius||3;speed=speed||1; obj.userData._orbit={center:center.clone(),radius:radius,speed:speed,phase:Math.random()*Math.PI*2};_orbits.push(obj); }
  setInterval(function(){var t=Date.now()*0.001;_orbits.forEach(function(o){if(o.userData&&o.userData._orbit){var orb=o.userData._orbit;o.position.x=orb.center.x+Math.cos(t*orb.speed+orb.phase)*orb.radius;o.position.z=orb.center.z+Math.sin(t*orb.speed+orb.phase)*orb.radius;}});},16);

  // LL4: WOBBLE — random micro-movement
  function addWobble(obj,amount) { amount=amount||0.05; obj.userData._wobble={orig:obj.position.clone(),amount:amount}; }
  setInterval(function(){ if(!S)return; S.traverse(function(o){if(o.userData&&o.userData._wobble){var w=o.userData._wobble;o.position.x=w.orig.x+(Math.random()-0.5)*w.amount;o.position.z=w.orig.z+(Math.random()-0.5)*w.amount;}});},50);

  // LL5: DRIFT — slow directional movement
  function addDrift(obj,dir,spd) { dir=dir||new THREE.Vector3(0.01,0,0.005);spd=spd||0.3;obj.userData._drift={dir:dir.clone().multiplyScalar(spd)};}
  setInterval(function(){ if(!S)return; S.traverse(function(o){if(o.userData&&o.userData._drift){o.position.add(o.userData._drift.dir);}});},30);

  // MM1: EXPLODE BUILDER — arrange objects in explosion pattern
  function explodeBuilder(objects,radius) { if(!objects)return; radius=radius||10;objects.forEach(function(o,i){var a=(i/objects.length)*Math.PI*2;var e=Math.random()*Math.PI;o.position.set(Math.cos(a)*Math.sin(e)*radius,Math.cos(e)*radius,Math.sin(a)*Math.sin(e)*radius);});task('Explosion layout');}

  // MM2: SPIRAL — Fibonacci spiral
  function spiralBuild(objects,spacing) { if(!objects)return; spacing=spacing||2;objects.forEach(function(o,i){var a=i*2.4;var r=spacing*Math.sqrt(i);o.position.set(Math.cos(a)*r,0,Math.sin(a)*r);});task('Spiral layout');}

  // MM3: HELIX — double helix
  function helixBuild(objects,height,radius) { if(!objects)return; height=height||8;radius=radius||3;objects.forEach(function(o,i){var a=i*0.6;var h=(i/objects.length)*height;if(i%2===0){o.position.set(Math.cos(a)*radius,h,Math.sin(a)*radius);}else{o.position.set(Math.cos(a+Math.PI)*radius,h,Math.sin(a+Math.PI)*radius);}});task('Helix layout');}

  // MM4: PYRAMID
  function pyramidBuild(objects,base) { if(!objects)return; base=base||6;var idx=0; for(var y=0;y<5;y++){var s=base-y*0.8;for(var x=-s;x<=s;x+=1.5){for(var z=-s;z<=s;z+=1.5){if(idx<objects.length){objects[idx].position.set(x,y*1.5,z);idx++;}}}} task('Pyramid: '+idx+' objects');}

  // MM5: FRACTAL TREE
  function fractalTree(objects,pos,dir,len,branch) { if(!objects||objects.length===0)return; if(branch===undefined){branch=0;dir=new THREE.Vector3(0,1,0);len=5;pos=pos||new THREE.Vector3(0,0,0);} if(branch>=objects.length||len<0.5)return;objects[branch].position.copy(pos).add(dir.clone().multiplyScalar(len*0.5));objects[branch].scale.setScalar(len*0.15);var right=dir.clone().applyAxisAngle(new THREE.Vector3(0,0,1),0.6).normalize();var left=dir.clone().applyAxisAngle(new THREE.Vector3(0,0,1),-0.6).normalize();var end=pos.clone().add(dir.clone().multiplyScalar(len));fractalTree(objects,end,right,len*0.7,branch*2+1);fractalTree(objects,end,left,len*0.7,branch*2+2);}

  // NN1: FADE IN — opacity ramp
  function fadeIn(obj,duration) { 
    if(!obj||!obj.material)return; duration=duration||1000; obj.material.transparent=true;obj.material.opacity=0;
    var start=Date.now();var iv=setInterval(function(){var t=(Date.now()-start)/duration;if(t>=1){obj.material.opacity=1;clearInterval(iv);}else{obj.material.opacity=t;}},16);
  }

  // NN2: FADE OUT
  function fadeOut(obj,duration) { if(!obj||!obj.material)return; duration=duration||1000;var start=Date.now();var orig=obj.material.opacity;obj.material.transparent=true;var iv=setInterval(function(){var t=(Date.now()-start)/duration;if(t>=1){obj.material.opacity=0;obj.visible=false;clearInterval(iv);}else{obj.material.opacity=orig*(1-t);}},16);}

  // NN3: SLIDE IN — move from offscreen
  function slideIn(obj,dir,duration) { if(!obj)return; dir=dir||new THREE.Vector3(0,5,0);duration=duration||800;var target=obj.position.clone();obj.position.add(dir);var start=Date.now();var iv=setInterval(function(){var t=Math.min(1,(Date.now()-start)/duration);t=t<0.5?2*t*t:-1+(4-2*t)*t;obj.position.lerpVectors(target.clone().add(dir),target,t);if(t>=1)clearInterval(iv);},16);}

  // NN4: SCALE IN
  function scaleIn(obj,duration) { if(!obj)return; duration=duration||600;var target=obj.scale.clone();obj.scale.set(0.01,0.01,0.01);var start=Date.now();var iv=setInterval(function(){var t=Math.min(1,(Date.now()-start)/duration);t=t<0.5?2*t*t:-1+(4-2*t)*t;obj.scale.lerpVectors(new THREE.Vector3(0.01,0.01,0.01),target,t);if(t>=1)clearInterval(iv);},16);}

  // NN5: ROTATE IN
  function rotateIn(obj,duration) { if(!obj)return; duration=duration||800;var target=obj.rotation.clone();obj.rotation.y+=Math.PI*2;var start=Date.now();var startRot=obj.rotation.clone();var iv=setInterval(function(){var t=Math.min(1,(Date.now()-start)/duration);t=t<0.5?2*t*t:-1+(4-2*t)*t;obj.rotation.copy(startRot).lerp(target,t);if(t>=1)clearInterval(iv);},16);}

  // OO1: UNDO MANAGER — simple undo stack
  var UndoManager = {_stack:[],_idx:-1,
    push:function(state){this._stack=this._stack.slice(0,this._idx+1);this._stack.push(JSON.stringify(state));this._idx++;if(this._stack.length>50)this._stack.shift();},
    undo:function(){if(this._idx>0){this._idx--;return JSON.parse(this._stack[this._idx]);}return null;},
    redo:function(){if(this._idx<this._stack.length-1){this._idx++;return JSON.parse(this._stack[this._idx]);}return null;}
  };

  // OO2: COMMAND HISTORY
  var CmdHistory = {_cmds:[],_idx:0,
    add:function(c){this._cmds.push(c);this._idx=this._cmds.length;if(this._cmds.length>100)this._cmds.shift();},
    prev:function(){if(this._idx>0){this._idx--;return this._cmds[this._idx];}return null;},
    next:function(){if(this._idx<this._cmds.length-1){this._idx++;return this._cmds[this._idx];}return null;}
  };

  // OO3: QUICK PREFERENCES
  var QuickPrefs = {_data:{autosave:true,autoground:true,gridsnap:true,showStats:false},
    get:function(k){return this._data[k];},
    set:function(k,v){this._data[k]=v;try{localStorage.setItem('scape-prefs',JSON.stringify(this._data));}catch(e){}},
    load:function(){try{Object.assign(this._data,JSON.parse(localStorage.getItem('scape-prefs')||'{}'));}catch(e){}}
  };QuickPrefs.load();

  // OO4: HOTKEY EDITOR — custom key bindings
  var Hotkeys = {_map:{},
    bind:function(key,fn,desc){this._map[key]={fn:fn,desc:desc||''};},
    unbind:function(key){delete this._map[key];},
    trigger:function(key){var h=this._map[key];if(h&&h.fn)h.fn();}
  };
  document.addEventListener('keydown',function(e){var k=(e.ctrlKey?'Ctrl+':'')+(e.shiftKey?'Shift+':'')+e.key;if(Hotkeys._map[k]&&!e.target.closest('input,textarea')){e.preventDefault();Hotkeys._map[k].fn();}});

  // OO5: STATUS BAR CUSTOM
  function statusBar(msg,duration) { duration=duration||2000;var el=document.createElement('div');el.textContent=msg;el.style.cssText='position:fixed;bottom:50%;left:50%;transform:translate(-50%,50%);z-index:100005;padding:8px 20px;background:rgba(0,0,0,0.9);color:#fff;border-radius:20px;font-family:monospace;font-size:10px;opacity:1;transition:opacity 0.3s;pointer-events:none;';document.body.appendChild(el);setTimeout(function(){el.style.opacity='0';setTimeout(function(){el.remove();},300);},duration);}

  // ═══════════════════════════════════════════ EXPORT ══════════════════════════════════════════════════════
  window.magSnap=magSnap;window.autoGround=autoGround;window.flipY=flipY;window.shrink=shrink;window.grow=grow;
  window.addWave=addWave;window.addPulse=addPulse;window.addOrbit=addOrbit;window.addWobble=addWobble;window.addDrift=addDrift;
  window.explodeBuilder=explodeBuilder;window.spiralBuild=spiralBuild;window.helixBuild=helixBuild;window.pyramidBuild=pyramidBuild;window.fractalTree=fractalTree;
  window.fadeIn=fadeIn;window.fadeOut=fadeOut;window.slideIn=slideIn;window.scaleIn=scaleIn;window.rotateIn=rotateIn;
  window.UndoManager=UndoManager;window.CmdHistory=CmdHistory;window.QuickPrefs=QuickPrefs;window.Hotkeys=Hotkeys;window.statusBar=statusBar;

  console.log('[KK-OO] 25 more phases: snap,ground,flip,shrink,grow,wave,pulse,orbit,wobble,drift,explode,spiral,helix,pyramid,fracal,fades,slides,undo,history,prefs,hotkeys,status');
})();
