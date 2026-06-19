// ═══ CONTINUE: L-SYSTEM + SWARM + FLOCK + FIELD + WIND ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// 1: L-SYSTEM GENERATOR
window.lSystem=function(axiom,rules,iter,length,angle){axiom=axiom||'F';rules=rules||{F:'FF+[+F-F-F]-[-F+F+F]'};iter=iter||3;var s=axiom;for(var i=0;i<iter;i++){var ns='';for(var j=0;j<s.length;j++){ns+=rules[s[j]]||s[j];}s=ns;}var pos=new THREE.Vector3(0,0,0),dir=new THREE.Vector3(0,1,0),stack=[],pts=[pos.clone()];for(var j=0;j<s.length;j++){var c=s[j];if(c==='F'){pos.add(dir.clone().multiplyScalar(length||0.5));pts.push(pos.clone());}else if(c==='+'){dir.applyAxisAngle(new THREE.Vector3(0,0,1),(angle||25)*Math.PI/180);}else if(c==='-'){dir.applyAxisAngle(new THREE.Vector3(0,0,1),-(angle||25)*Math.PI/180);}else if(c==='['){stack.push({pos:pos.clone(),dir:dir.clone()});}else if(c===']'){var r=stack.pop();if(r){pos=r.pos;dir=r.dir;}pts.push(pos.clone());}}if(S&&typeof THREE!=='undefined'){var g=new THREE.BufferGeometry().setFromPoints(pts);var l=new THREE.Line(g,new THREE.LineBasicMaterial({color:0x55bb77}));S.add(l);}task('L-system: '+pts.length+' segments');return pts;};

// 2: FLOCK — boids simulation
var Flock={_boids:[],_targets:[],init:function(count){if(!S||typeof THREE==='undefined')return;count=count||10;for(var i=0;i<count;i++){var g=new THREE.BufferGeometry();var v=new Float32Array([0,0.15,0,-0.1,-0.1,0,0.1,-0.1,0]);g.setAttribute('position',new THREE.BufferAttribute(v,3));var b=new THREE.Mesh(new THREE.ConeGeometry(0.08,0.3,4),new THREE.MeshStandardMaterial({color:'#'+Math.floor(Math.random()*16777215).toString(16).padStart(6,'0')}));b.position.set((Math.random()-0.5)*10,2+Math.random()*5,(Math.random()-0.5)*10);b.userData.velocity=new THREE.Vector3((Math.random()-0.5)*0.1,(Math.random()-0.5)*0.05,(Math.random()-0.5)*0.1);S.add(b);this._boids.push(b);}task('Flock: '+count+' boids');},update:function(){var self=this;this._boids.forEach(function(b){var v=b.userData.velocity;var avg=new THREE.Vector3(),sep=new THREE.Vector3(),cnt=0;self._boids.forEach(function(o){if(o===b)return;var d=b.position.distanceTo(o.position);avg.add(o.userData.velocity);if(d<1)sep.add(b.position.clone().sub(o.position).normalize().multiplyScalar(1/d));cnt++;});if(cnt>0){avg.divideScalar(cnt);v.add(avg.clone().sub(v).multiplyScalar(0.01));v.add(sep.multiplyScalar(0.02));}var center=new THREE.Vector3();v.add(center.clone().sub(b.position).multiplyScalar(0.001));v.clampLength(0.05,0.3);b.position.add(v);b.lookAt(b.position.clone().add(v));if(b.position.y<0){b.position.y=5;v.y=0.05;}if(Math.abs(b.position.x)>10){b.position.x*=-0.9;v.x*=-1;}if(Math.abs(b.position.z)>10){b.position.z*=-0.9;v.z*=-1;}});}};
setInterval(function(){Flock.update();},33);

// 3: FIELD — vector field visualization
window.vectorField=function(fn,size,step){if(!S||typeof THREE==='undefined')return;size=size||10;step=step||1;var arrows=[];for(var x=-size/2;x<=size/2;x+=step){for(var z=-size/2;z<=size/2;z+=step){var p=new THREE.Vector3(x,0.1,z);var d=fn(x,z).normalize().multiplyScalar(step*0.6);var a=new THREE.ArrowHelper(d,p,step*0.6,0x7170ff);S.add(a);arrows.push(a);}}task('Vector field: '+arrows.length+' arrows');return arrows;};

// 4: WIND
var Wind={_dir:new THREE.Vector3(1,0,0.3),_strength:0.5,_objects:[],register:function(obj){this._objects.push(obj);},update:function(){var self=this;for(var i=0;i<this._objects.length;i++){var o=self._objects[i];if(!o.isMesh)continue;var noise=Math.sin(Date.now()*0.001+o.position.x*0.5)*0.3;var f=new THREE.Vector3().copy(self._dir).multiplyScalar(self._strength+noise);o.position.add(f);}}};
setInterval(function(){Wind.update();},33);

// 5: GRAVITY WELL — attract objects
var GravityWell={_wells:[],add:function(pos,strength,radius){this._wells.push({pos:pos||new THREE.Vector3(),strength:strength||0.5,radius:radius||5});if(S&&typeof THREE!=='undefined'){var r=new THREE.Mesh(new THREE.SphereGeometry(0.2,8,8),new THREE.MeshBasicMaterial({color:0xffaa44,transparent:true,opacity:0.5}));r.position.copy(pos);S.add(r);}task('Gravity well added');},
update:function(){if(!S)return;this._wells.forEach(function(w){S.traverse(function(o){if(o.isMesh&&o.name&&!o.name.startsWith('_')){var d=o.position.distanceTo(w.pos);if(d<w.radius&&d>0.1){o.position.add(w.pos.clone().sub(o.position).normalize().multiplyScalar(w.strength*0.01));}}});});}};
setInterval(function(){GravityWell.update();},33);

window.lSystem=lSystem;window.Flock=Flock;window.vectorField=vectorField;window.Wind=Wind;window.GravityWell=GravityWell;
console.log('[Continue2] LSystem, Flock, VectorField, Wind, GravityWell loaded');
})();
