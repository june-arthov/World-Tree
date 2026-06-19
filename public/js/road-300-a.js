// ═══ ROAD TO 300 — BATCH 1: 25 tools ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// A1-A5: MORPH
window.morphTo=function(obj,target,prop,from,to,dur){if(!obj||!target)return;dur=dur||1000;var s=Date.now(),iv=setInterval(function(){var t=Math.min(1,(Date.now()-s)/dur);t=1-Math.pow(1-t,3);var v=from+(to-from)*t;if(prop==='x')obj.position.x=target.position.x+v;if(prop==='y')obj.position.y=target.position.y+v;if(t>=1)clearInterval(iv);},16);};
window.blendPosition=function(obj,targets,weights){if(!obj||!targets)return;var p=new THREE.Vector3();targets.forEach(function(t,i){p.add(t.position.clone().multiplyScalar(weights[i]||1));});obj.position.copy(p);};
window.smoothFollow=function(obj,target,speed){if(!obj||!target)return;obj.position.lerp(target.position,speed||0.1);obj.rotation.copy(target.rotation);};
window.lookAtCamera=function(obj){if(!obj||!C)return;obj.lookAt(C.position);};
window.faceCamera=function(obj){if(!obj||!C)return;obj.rotation.y=Math.atan2(C.position.x-obj.position.x,C.position.z-obj.position.z);};

// B1-B5: NOISE
window.perlin1D=function(x){var X=Math.floor(x)&255;x-=Math.floor(x);var u=x*x*x*(x*(x*6-15)+10);return u;};
window.fbm=function(x,y,oct){oct=oct||3;var v=0,a=1,f=1;for(var i=0;i<oct;i++){v+=a*Math.sin(x*f+y*f);a*=0.5;f*=2;}return v;};
window.displaceY=function(obj,fn,str){if(!obj||!obj.geometry||!obj.geometry.attributes||!obj.geometry.attributes.position)return;str=str||1;var p=obj.geometry.attributes.position;for(var i=0;i<p.count;i++){p.setY(i,p.getY(i)+fn(p.getX(i),p.getZ(i))*str);}p.needsUpdate=true;obj.geometry.computeVertexNormals();};
window.noiseField=function(){if(!S)return;S.traverse(function(o){if(o.isMesh&&o.geometry&&o.geometry.attributes&&o.geometry.attributes.position)window.displaceY(o,window.fbm,0.5);});task('Noise field applied');};

// C1-C5: CURVES
window.bezier3=function(p0,p1,p2,p3,t){var u=1-t;return p0.clone().multiplyScalar(u*u*u).add(p1.clone().multiplyScalar(3*u*u*t)).add(p2.clone().multiplyScalar(3*u*t*t)).add(p3.clone().multiplyScalar(t*t*t));};
window.catmullRom=function(p0,p1,p2,p3,t){var t2=t*t,t3=t2*t;var r=new THREE.Vector3();r.x=0.5*((2*p1.x)+(-p0.x+p2.x)*t+(2*p0.x-5*p1.x+4*p2.x-p3.x)*t2+(-p0.x+3*p1.x-3*p2.x+p3.x)*t3);r.y=0.5*((2*p1.y)+(-p0.y+p2.y)*t+(2*p0.y-5*p1.y+4*p2.y-p3.y)*t2+(-p0.y+3*p1.y-3*p2.y+p3.y)*t3);r.z=0.5*((2*p1.z)+(-p0.z+p2.z)*t+(2*p0.z-5*p1.z+4*p2.z-p3.z)*t2+(-p0.z+3*p1.z-3*p2.z+p3.z)*t3);return r;};
window.curveTo=function(obj,points,dur){if(!obj||!points||points.length<2)return;dur=dur||2000;var s=Date.now(),self=this;var iv=setInterval(function(){var t=Math.min(1,(Date.now()-s)/dur);var idx=Math.floor(t*(points.length-1));var next=Math.min(idx+1,points.length-1);var lt=(t*(points.length-1))-idx;obj.position.copy(points[idx].clone().lerp(points[next],lt));if(t>=1)clearInterval(iv);},16);};
window.spiralPath=function(obj,center,radius,height,turns,dur){if(!obj||!C)return;center=center||new THREE.Vector3();radius=radius||3;height=height||5;turns=turns||3;dur=dur||3000;var s=Date.now();var iv=setInterval(function(){var t=Math.min(1,(Date.now()-s)/dur);var a=t*Math.PI*2*turns;obj.position.set(center.x+Math.cos(a)*radius,center.y+t*height,center.z+Math.sin(a)*radius);if(t>=1)clearInterval(iv);},16);};

// D1-D5: CONSTRAINTS
window.constrainRadius=function(obj,center,maxR){if(!obj)return;center=center||new THREE.Vector3();maxR=maxR||5;var d=obj.position.clone().sub(center);if(d.length()>maxR){d.normalize().multiplyScalar(maxR);obj.position.copy(center).add(d);}};
window.constrainHeight=function(obj,minY,maxY){if(!obj)return;if(obj.position.y<minY)obj.position.y=minY;if(obj.position.y>maxY)obj.position.y=maxY;};
window.constrainBox=function(obj,min,max){if(!obj)return;obj.position.x=Math.max(min.x,Math.min(max.x,obj.position.x));obj.position.y=Math.max(min.y,Math.min(max.y,obj.position.y));obj.position.z=Math.max(min.z,Math.min(max.z,obj.position.z));};
window.springTo=function(obj,target,stiffness,damping){if(!obj||!target)return;stiffness=stiffness||0.1;damping=damping||0.8;if(!obj.userData._sv)obj.userData._sv=new THREE.Vector3();var f=target.clone().sub(obj.position).multiplyScalar(stiffness);obj.userData._sv.add(f).multiplyScalar(damping);obj.position.add(obj.userData._sv);};
window.dampAll=function(){if(!S)return;S.traverse(function(o){if(o.isMesh&&o.userData._sv)o.userData._sv.multiplyScalar(0.9);});};

// ═══════════════════════════════════════════ EXPORT ══════════════════════════════════════════════════════
window.morphTo=morphTo;window.blendPosition=blendPosition;window.smoothFollow=smoothFollow;window.lookAtCamera=lookAtCamera;window.faceCamera=faceCamera;
window.perlin1D=perlin1D;window.fbm=fbm;window.displaceY=displaceY;window.noiseField=noiseField;
window.bezier3=bezier3;window.catmullRom=catmullRom;window.curveTo=curveTo;window.spiralPath=spiralPath;
window.constrainRadius=constrainRadius;window.constrainHeight=constrainHeight;window.constrainBox=constrainBox;window.springTo=springTo;window.dampAll=dampAll;

console.log('[B1] Morph,Noise,Curves,Constraints — 20 tools loaded');
})();
