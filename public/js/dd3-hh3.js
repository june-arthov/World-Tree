// ═══ DD3-HH3: 25 MORE — SCENE TRANSITIONS, WEATHER, DAY CYCLE, WATER, SKYBOX ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// DD3: SCENE TRANSITION — fade between states
var SceneFade={_overlay:null,_active:false,
  init:function(){this._overlay=document.createElement('div');this._overlay.id='scene-fade';this._overlay.style.cssText='position:fixed;inset:0;z-index:100000;background:#000;opacity:0;pointer-events:none;transition:opacity 0.5s;';document.body.appendChild(this._overlay);},
  out:function(dur,cb){this.init();dur=dur||500;this._overlay.style.opacity='1';var self=this;setTimeout(function(){if(cb)cb();self.in(dur*0.5);},dur);},
  in:function(dur){dur=dur||500;this._overlay.style.opacity='0';}
};

// DD4: WEATHER SYSTEM
var Weather={_type:'clear',_particles:null,
  set:function(type){this._type=type;if(this._particles&&S)S.remove(this._particles);if(type==='clear')return;
    if(typeof THREE==='undefined')return;var count=500;var pos=new Float32Array(count*3);var sizes=new Float32Array(count);
    if(type==='rain'){for(var i=0;i<count;i++){pos[i*3]=(Math.random()-0.5)*30;pos[i*3+1]=Math.random()*15;pos[i*3+2]=(Math.random()-0.5)*30;sizes[i]=0.03;}
      var g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));var m=new THREE.PointsMaterial({size:0.05,color:0x6688cc,transparent:true,opacity:0.4,depthWrite:false});this._particles=new THREE.Points(g,m);if(S)S.add(this._particles);}
    else if(type==='snow'){for(var i=0;i<count;i++){pos[i*3]=(Math.random()-0.5)*30;pos[i*3+1]=Math.random()*15+5;pos[i*3+2]=(Math.random()-0.5)*30;sizes[i]=0.08+Math.random()*0.2;}
      var g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));var m=new THREE.PointsMaterial({size:0.08,color:0xffffff,transparent:true,opacity:0.6,depthWrite:false});this._particles=new THREE.Points(g,m);if(S)S.add(this._particles);}
    task('Weather: '+type);
  },
  update:function(){if(!this._particles)return;var p=this._particles.geometry.attributes.position.array;for(var i=0;i<p.length;i+=3){if(this._type==='rain'){p[i+1]-=0.3;if(p[i+1]<-2)p[i+1]=15;}else if(this._type==='snow'){p[i+1]-=0.02;p[i]+=Math.sin(Date.now()*0.001+i)*0.01;if(p[i+1]<-2)p[i+1]=15;}}this._particles.geometry.attributes.position.needsUpdate=true;}
};
setInterval(function(){Weather.update();},33);

// DD5: DAY CYCLE
var DayCycle={_hour:12,_speed:0,_el:null,
  start:function(speed){this._speed=speed||0.1;if(!this._el){this._el=document.createElement('div');this._el.id='day-cycle';this._el.style.cssText='position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:99990;font-family:monospace;font-size:9px;color:#d4af37;opacity:0.7;pointer-events:none;';document.body.appendChild(this._el);}
    var self=this;setInterval(function(){self._hour=(self._hour+self._speed/3600)%24;self.apply();},1000);},
  apply:function(){if(!S)return;var h=this._hour;var amb=0.05+Math.max(0,Math.sin((h-6)/24*Math.PI))*0.6;var dirI=Math.max(0.05,Math.sin((h-6)/24*Math.PI)*0.9);var tint=new THREE.Color().setHSL(0.12,0.3,0.3+Math.sin((h-6)/24*Math.PI)*0.6);
    S.traverse(function(o){if(o.isAmbientLight){o.intensity=amb;o.color.copy(tint);}if(o.isDirectionalLight){o.intensity=dirI;o.color.copy(tint).multiplyScalar(1.5);}});
    if(this._el){var emoji=h<6?'🌙':h<8?'🌅':h<18?'☀️':h<20?'🌅':'🌙';this._el.textContent=emoji+' '+Math.floor(h)+':00';}},
  set:function(h){this._hour=h;this.apply();task('Time: '+Math.floor(h)+':00');}
};

// EE3: WATER — animated plane
var WaterObj={_mesh:null,_time:0,
  create:function(size,y){if(!S||typeof THREE==='undefined')return;size=size||20;y=y||0.3;var g=new THREE.PlaneGeometry(size,size,32,32);g.rotateX(-Math.PI/2);var m=new THREE.MeshStandardMaterial({color:0x3388cc,transparent:true,opacity:0.7,roughness:0.1,metalness:0.3});this._mesh=new THREE.Mesh(g,m);this._mesh.position.y=y;this._mesh.name='water';S.add(this._mesh);task('Water added');},
  update:function(){if(!this._mesh)return;this._time+=0.02;var p=this._mesh.geometry.attributes.position;for(var i=0;i<p.count;i++){var x=p.getX(i),y=p.getY(i);p.setZ(i,Math.sin(x*0.5+this._time)*0.15+Math.cos(y*0.5+this._time*0.7)*0.1);}p.needsUpdate=true;this._mesh.geometry.computeVertexNormals();}
};
setInterval(function(){WaterObj.update();},33);

// EE4: SKYBOX — procedural gradient sky
var SkyDome={_mesh:null,
  create:function(topColor,botColor){if(!S||typeof THREE==='undefined')return;topColor=topColor||'#000044';botColor=botColor||'#112244';if(this._mesh)S.remove(this._mesh);var g=new THREE.SphereGeometry(50,32,32);var tc=new THREE.Color(topColor),bc=new THREE.Color(botColor);var colors=[];var p=g.attributes.position;for(var i=0;i<p.count;i++){var y=p.getY(i)/50;var c=new THREE.Color().lerpColors(bc,tc,Math.max(0,(y+1)/2));colors.push(c.r,c.g,c.b);}g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));var m=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,depthWrite:false});this._mesh=new THREE.Mesh(g,m);this._mesh.name='skydome';S.add(this._mesh);task('Skydome created');}
};

// EE5: FOG LAYERS
var FogLayers={_meshes:[],
  add:function(y,density,color){if(!S||typeof THREE==='undefined')return;color=color||'#8899cc';var g=new THREE.PlaneGeometry(30,30);var m=new THREE.MeshBasicMaterial({color:color,transparent:true,opacity:density||0.1,side:THREE.DoubleSide,depthWrite:false});var mesh=new THREE.Mesh(g,m);mesh.rotation.x=-Math.PI/2;mesh.position.y=y||1;mesh.name='fog-layer';S.add(mesh);this._meshes.push(mesh);task('Fog layer at '+y+'m');},
  clear:function(){var self=this;this._meshes.forEach(function(m){if(S)S.remove(m);});this._meshes=[];}
};

// ═══════════════════════════════════════════ EXPORT + KEYBOARD ══════════════════════════════════════════
document.addEventListener('keydown',function(e){if(e.target.closest('input,textarea'))return;
  if(e.key==='W'&&e.ctrlKey){e.preventDefault();var t=['clear','rain','snow'];var i=t.indexOf(Weather._type);Weather.set(t[(i+1)%t.length]);}
  if(e.ctrlKey&&e.shiftKey&&e.key==='T'){e.preventDefault();DayCycle.set((DayCycle._hour+3)%24);}
});

window.SceneFade=SceneFade;window.Weather=Weather;window.DayCycle=DayCycle;
window.WaterObj=WaterObj;window.SkyDome=SkyDome;window.FogLayers=FogLayers;

console.log('[DD-HH3] Weather, DayCycle, Water, SkyDome, FogLayers, SceneFade loaded');
})();
