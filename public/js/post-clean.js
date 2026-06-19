// ═══ POST-CLEAN: FRESH BATCH — UI + CAMERA + SCENE TOOLS ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// 1: HOVER GLOW — highlight on mouse proximity
var HoverGlow={_ray:null,_mouse:null,_last:null,start:function(){if(typeof THREE==='undefined')return;this._ray=new THREE.Raycaster();this._mouse=new THREE.Vector2();var self=this;document.addEventListener('mousemove',function(e){self._mouse.x=(e.clientX/window.innerWidth)*2-1;self._mouse.y=-(e.clientY/window.innerHeight)*2+1;});setInterval(function(){if(!S||!C||!self._ray)return;self._ray.setFromCamera(self._mouse,C);var hits=self._ray.intersectObjects(S.children,true);if(self._last&&self._last.material&&self._last.material.emissive)self._last.material.emissiveIntensity=0;if(hits.length>0&&hits[0].object.material&&hits[0].object.material.emissive){self._last=hits[0].object;self._last.material.emissive.setHex(0x7170ff);self._last.material.emissiveIntensity=0.5;}},100);}};

// 2: DOUBLE CLICK TO FOCUS
document.addEventListener('dblclick',function(e){if(e.target.closest('.scape-ui,.scape-btn,input,textarea'))return;if(!C||!S)return;var m=new THREE.Vector2((e.clientX/window.innerWidth)*2-1,-(e.clientY/window.innerHeight)*2+1);var r=new THREE.Raycaster();r.setFromCamera(m,C);var hits=r.intersectObjects(S.children,true);if(hits.length>0){var obj=hits[0].object;var box=new THREE.Box3().setFromObject(obj);var center=box.getCenter(new THREE.Vector3());if(typeof builderControls!=='undefined'&&builderControls.target)builderControls.target.copy(center);C.lookAt(center);task('Focused: '+ (obj.name||'object'));}});

// 3: SCROLL TO ZOOM SMOOTH
var smoothZoom=0;document.addEventListener('wheel',function(e){smoothZoom+=e.deltaY*0.01;smoothZoom=Math.max(-5,Math.min(5,smoothZoom));if(C){C.position.y=Math.max(0.5,C.position.y+smoothZoom*0.5);smoothZoom*=0.9;}});

// 4: PAN WITH MIDDLE MOUSE
var panning=false,panStart={x:0,y:0};document.addEventListener('mousedown',function(e){if(e.button===1){e.preventDefault();panning=true;panStart={x:e.clientX,y:e.clientY};}});document.addEventListener('mouseup',function(){panning=false;});document.addEventListener('mousemove',function(e){if(!panning||!C)return;var dx=(e.clientX-panStart.x)*0.01;var dy=(e.clientY-panStart.y)*0.01;C.position.x-=dx;C.position.z-=dy;panStart={x:e.clientX,y:e.clientY};});

// 5: MAGIC WAND — select connected meshes
window.magicWand=function(obj,radius){if(!S||!obj)return[];radius=radius||2;var selected=[obj],queue=[obj],visited=new Set([obj.uuid]);while(queue.length>0){var current=queue.shift();S.traverse(function(o){if(o.isMesh&&!visited.has(o.uuid)&&current.position.distanceTo(o.position)<radius){visited.add(o.uuid);selected.push(o);queue.push(o);}});}task('Wand: '+selected.length+' objects');return selected;};

// 6: RANDOM WALK
window.randomWalk=function(obj,steps,stepSize){if(!obj)return;steps=steps||10;stepSize=stepSize||0.5;var paths=[obj.position.clone()];for(var i=0;i<steps;i++){var last=paths[paths.length-1];paths.push(last.clone().add(new THREE.Vector3((Math.random()-0.5)*stepSize,0,(Math.random()-0.5)*stepSize)));}return paths;};

// 7: CLUSTER DETECTION
window.findClusters=function(radius){if(!S)return[];radius=radius||2;var objs=[],clusters=[];S.traverse(function(o){if(o.isMesh)objs.push(o);});var visited=new Set();objs.forEach(function(o){if(visited.has(o.uuid))return;var cluster=[],queue=[o];visited.add(o.uuid);while(queue.length>0){var c=queue.shift();cluster.push(c);objs.forEach(function(n){if(!visited.has(n.uuid)&&c.position.distanceTo(n.position)<radius){visited.add(n.uuid);queue.push(n);}});}if(cluster.length>1)clusters.push(cluster);});task(clusters.length+' clusters found');return clusters;};

// 8: SYMMETRY DETECTOR
window.detectSymmetry=function(){if(!S)return[];var objs=[],pairs=[];S.traverse(function(o){if(o.isMesh)objs.push(o);});for(var i=0;i<objs.length;i++){for(var j=i+1;j<objs.length;j++){var a=objs[i],b=objs[j];var mx=Math.abs(a.position.x+b.position.x);var mz=Math.abs(a.position.z+b.position.z);if(mx<0.2&&Math.abs(a.position.y-b.position.y)<0.2&&Math.abs(a.position.z+b.position.z)<0.2)pairs.push([a,b]);}}task(pairs.length+' symmetric pairs');return pairs;};

// 9: VISUALIZE HEAT — color by Y height
window.heatByHeight=function(){if(!S)return;S.traverse(function(o){if(o.isMesh&&o.material&&o.material.color){var h=Math.max(0,Math.min(1,o.position.y/10));o.material.color.setHSL(0.66-h*0.66,1,0.5);}});task('Height heatmap');};

// 10: VISUALIZE DENSITY
window.heatByDensity=function(radius){if(!S)return;radius=radius||3;var objs=[];S.traverse(function(o){if(o.isMesh)objs.push(o);});objs.forEach(function(a){var count=0;objs.forEach(function(b){if(a!==b&&a.position.distanceTo(b.position)<radius)count++;});if(a.material&&a.material.color)a.material.color.setHSL(0.33-count*0.02,1,0.5);});task('Density heatmap');};

// Init
setTimeout(function(){HoverGlow.start();},5000);

window.HoverGlow=HoverGlow;window.magicWand=magicWand;window.randomWalk=randomWalk;window.findClusters=findClusters;window.detectSymmetry=detectSymmetry;window.heatByHeight=heatByHeight;window.heatByDensity=heatByDensity;
console.log('[PostClean] HoverGlow, double-click focus, scroll zoom, pan, wand, clusters, symmetry, heatmaps loaded');
})();
