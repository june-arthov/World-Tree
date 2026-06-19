// ═══ II3-MM3: 25 MORE — MIRROR ROOM, TELEPORT GATES, DREAMSEED GROVE, ECHO CHAMBER, HOLOGRAM ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// II3: MIRROR ROOM — reflect scene below ground
var MirrorRoom={_plane:null,_cam:null,_active:false,
  create:function(opacity){if(!S||typeof THREE==='undefined')return;if(this._plane)S.remove(this._plane);var g=new THREE.PlaneGeometry(50,50);var m=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:opacity||0.3,side:THREE.DoubleSide,depthWrite:false});this._plane=new THREE.Mesh(g,m);this._plane.rotation.x=-Math.PI/2;this._plane.position.y=-0.01;this._plane.name='mirror-floor';S.add(this._plane);task('Mirror room');},
  remove:function(){if(this._plane&&S){S.remove(this._plane);this._plane=null;}}
};

// II4: TELEPORT GATES — instant travel between points
var TeleGates={_gates:[],_pairs:{},
  create:function(pos,color,id){if(!S||typeof THREE==='undefined')return;id=id||'gate_'+Date.now();color=color||0xb388ff;var group=new THREE.Group();var frame=new THREE.Mesh(new THREE.TorusGeometry(1,0.05,8,16),new THREE.MeshStandardMaterial({color:color,emissive:color,emissiveIntensity:0.8,roughness:0.2}));group.add(frame);var inner=new THREE.Mesh(new THREE.CircleGeometry(0.8,16),new THREE.MeshBasicMaterial({color:color,transparent:true,opacity:0.3,side:THREE.DoubleSide,depthWrite:false}));group.add(inner);group.position.copy(pos||new THREE.Vector3(0,1,0));group.name=id;S.add(group);this._gates.push({id:id,group:group,pos:pos});task('Gate: '+id);return group;},
  link:function(a,b){this._pairs[a]=b;this._pairs[b]=a;task('Gates linked');},
  use:function(id){var pair=this._pairs[id];if(!pair)return;var gate=this._gates.find(function(g){return g.id===pair;});if(gate&&C){SceneFade.out(300,function(){C.position.copy(gate.pos);SceneFade.in(300);});task('Teleported to '+pair);}}
};

// II5: DREAMSEED GROVE — clustered objects as seeds
var Grove={_seeds:[],
  plant:function(pos,type,color){if(!S||typeof THREE==='undefined')return;type=type||'sphere';color=color||'#55bb77';var geos={sphere:new THREE.SphereGeometry(0.15,8,8),cube:new THREE.BoxGeometry(0.2,0.2,0.2),point:new THREE.ConeGeometry(0.1,0.3,8)};var g=geos[type]||geos.sphere;var m=new THREE.MeshStandardMaterial({color:color,emissive:color,emissiveIntensity:0.4,roughness:0.3});var s=new THREE.Mesh(g,m);s.position.copy(pos||new THREE.Vector3((Math.random()-0.5)*5,0.2,(Math.random()-0.5)*5));s.name='seed_'+Date.now();S.add(s);this._seeds.push(s);return s;},
  scatter:function(count){if(!S)return;for(var i=0;i<(count||20);i++)this.plant(new THREE.Vector3((Math.random()-0.5)*8,0.2,(Math.random()-0.5)*8),['sphere','cube','point'][Math.floor(Math.random()*3)],['#55bb77','#7170ff','#d4af37','#ffaa44'][Math.floor(Math.random()*4)]);task('Grove: '+count+' seeds');}
};

// JJ3: ECHO CHAMBER — repeated objects with decay
var Echo={_echoes:[],
  create:function(obj,count,decay,delay){if(!S||!obj)return;count=count||5;decay=decay||0.7;delay=delay||0.3;var echoes=[];for(var i=1;i<=count;i++){var e=obj.clone();var s=Math.pow(decay,i);e.scale.multiplyScalar(s);e.material=e.material.clone();e.material.opacity=s;e.material.transparent=true;e.position.set(obj.position.x+i*delay,obj.position.y,obj.position.z);e.name=(obj.name||'obj')+'_echo_'+i;S.add(e);echoes.push(e);}this._echoes=this._echoes.concat(echoes);task('Echo x'+count);return echoes;}
};

// JJ4: HOLOGRAM — wireframe glowing copy
var Hologram={_holos:[],
  create:function(obj,color,scale){if(!S||!obj||typeof THREE==='undefined')return;color=color||'#7170ff';scale=scale||1.2;var h=obj.clone();h.traverse(function(o){if(o.material){o.material=new THREE.MeshBasicMaterial({color:color,wireframe:true,transparent:true,opacity:0.3});}});h.scale.multiplyScalar(scale);h.position.copy(obj.position);h.name=(obj.name||'obj')+'_holo';S.add(h);this._holos.push(h);task('Hologram created');return h;}
};

// JJ5: PORTAL ANIMATION — spinning vortex
var PortalAnim={_portals:[],
  create:function(pos,color,size){if(!S||typeof THREE==='undefined')return;pos=pos||new THREE.Vector3(0,2,0);color=color||0xb388ff;size=size||1.5;var group=new THREE.Group();var ring=new THREE.Mesh(new THREE.TorusGeometry(size,0.08,16,32),new THREE.MeshBasicMaterial({color:color,transparent:true,opacity:0.8}));group.add(ring);var inner=new THREE.Mesh(new THREE.TorusGeometry(size*0.6,0.04,8,16),new THREE.MeshBasicMaterial({color:color,transparent:true,opacity:0.5}));inner.rotation.x=Math.PI/3;group.add(inner);group.position.copy(pos);group.name='portal_anim';S.add(group);this._portals.push({group:group,ring:ring,inner:inner,color:color});task('Portal created');return group;},
  update:function(){this._portals.forEach(function(p){p.ring.rotation.z+=0.02;p.inner.rotation.y+=0.03;p.inner.rotation.x+=0.01;});}
};
setInterval(function(){PortalAnim.update();},16);

// KK3: PARTICLE TRAIL — emitter following object
var ParticleTrail={_emitters:[],create:function(obj,color,count){if(!S||!obj||typeof THREE==='undefined')return;color=color||'#7170ff';count=count||30;var pos=new Float32Array(count*3);for(var i=0;i<count;i++){pos[i*3]=obj.position.x;pos[i*3+1]=obj.position.y;pos[i*3+2]=obj.position.z;}var g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));var m=new THREE.PointsMaterial({size:0.05,color:color,transparent:true,opacity:0.6,blending:THREE.AdditiveBlending,depthWrite:false});var pts=new THREE.Points(g,m);S.add(pts);this._emitters.push({obj:obj,pts:pts,count:count,idx:0});return pts;},
  update:function(){this._emitters.forEach(function(e){var p=e.pts.geometry.attributes.position;for(var i=p.count-1;i>0;i--){p.setXYZ(i,p.getX(i-1),p.getY(i-1),p.getZ(i-1));}p.setXYZ(0,e.obj.position.x,e.obj.position.y,e.obj.position.z);p.needsUpdate=true;});}
};
setInterval(function(){ParticleTrail.update();},50);

// KK4: FORCE RING — shockwave expanding ring
var ForceRing={_rings:[],create:function(pos,color,size,speed){if(!S||typeof THREE==='undefined')return;color=color||0x7170ff;size=size||0.5;speed=speed||0.1;var r=new THREE.Mesh(new THREE.TorusGeometry(size,0.03,8,16),new THREE.MeshBasicMaterial({color:color,transparent:true,opacity:0.8}));r.position.copy(pos);r.rotation.x=Math.PI/2;S.add(r);this._rings.push({mesh:r,radius:size,speed:speed,opacity:0.8});return r;},
  update:function(){this._rings=this._rings.filter(function(r){r.radius+=r.speed;r.mesh.scale.setScalar(r.radius/r.radius*1);r.opacity-=0.02;r.mesh.material.opacity=Math.max(0,r.opacity);if(r.opacity<=0){S.remove(r.mesh);return false;}r.mesh.scale.setScalar(r.radius);return true;});}
};
setInterval(function(){ForceRing.update();},50);

// KK5: BEACON — pulsing light pillar
var Beacon={_beacons:[],create:function(pos,color,height){if(!S||typeof THREE==='undefined')return;color=color||0x7170ff;height=height||4;var g=new THREE.CylinderGeometry(0.1,0.3,height,8);var m=new THREE.MeshBasicMaterial({color:color,transparent:true,opacity:0.2,depthWrite:false});var b=new THREE.Mesh(g,m);b.position.copy(pos);b.position.y+=height/2;b.name='beacon';S.add(b);this._beacons.push({mesh:b,color:color});return b;},
  update:function(){this._beacons.forEach(function(b){var t=Date.now()*0.003;b.mesh.material.opacity=0.15+Math.sin(t)*0.1;});}
};
setInterval(function(){Beacon.update();},50);

// ═══════════════════════════════════════════ EXPORT ══════════════════════════════════════════════════════
window.MirrorRoom=MirrorRoom;window.TeleGates=TeleGates;window.Grove=Grove;
window.Echo=Echo;window.Hologram=Hologram;window.PortalAnim=PortalAnim;
window.ParticleTrail=ParticleTrail;window.ForceRing=ForceRing;window.Beacon=Beacon;

console.log('[II-MM3] Mirror, TeleGates, Grove, Echo, Hologram, Portal, Trail, ForceRing, Beacon loaded');
})();
