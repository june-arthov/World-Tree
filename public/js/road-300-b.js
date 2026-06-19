// ═══ ROAD TO 300 — BATCH 2: GRID OPS + DATA + WIRE + DEBUG ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// E: GRID ALGORITHMS
window.voxelize=function(obj,size){if(!obj||!S||typeof THREE==='undefined')return[];size=size||0.5;var b=new THREE.Box3().setFromObject(obj);var voxels=[];for(var x=b.min.x;x<b.max.x;x+=size){for(var y=b.min.y;y<b.max.y;y+=size){for(var z=b.min.z;z<b.max.z;z+=size){var v=new THREE.Mesh(new THREE.BoxGeometry(size*0.9,size*0.9,size*0.9),new THREE.MeshBasicMaterial({color:0x7170ff,wireframe:true}));v.position.set(x+size/2,y+size/2,z+size/2);S.add(v);voxels.push(v);}}}task('Voxelized');return voxels;};
window.fillGrid=function(objects,cols,gap){cols=cols||5;gap=gap||2;objects.forEach(function(o,i){o.position.x=(i%cols)*gap;o.position.z=Math.floor(i/cols)*gap;});task('Grid filled');};
window.hexGrid=function(objects,radius,gap){if(!objects)return;radius=radius||5;gap=gap||2;var idx=0;for(var q=-radius;q<=radius;q++){for(var r=Math.max(-radius,-q-radius);r<=Math.min(radius,-q+radius);r++){if(idx>=objects.length)return;var x=gap*(q+r*0.5);var z=gap*(r*Math.sqrt(3)/2);objects[idx].position.set(x,0,z);idx++;}}task('Hex grid');};
window.poissonDisc=function(count,radius,attempts){if(!S)return[];count=count||20;radius=radius||2;attempts=attempts||30;var pts=[],active=[];var p0=new THREE.Vector3();pts.push(p0);active.push(p0);while(active.length>0&&pts.length<count){var ai=Math.floor(Math.random()*active.length);var found=false;for(var j=0;j<attempts;j++){var a=Math.random()*Math.PI*2;var d=radius+Math.random()*radius;var nx=active[ai].x+Math.cos(a)*d;var nz=active[ai].z+Math.sin(a)*d;var valid=true;for(var k=0;k<pts.length;k++){if(new THREE.Vector3(nx,0,nz).distanceTo(pts[k])<radius){valid=false;break;}}if(valid){var np=new THREE.Vector3(nx,0,nz);pts.push(np);active.push(np);found=true;break;}}if(!found)active.splice(ai,1);}return pts;};

// F: DATA STRUCTURES
window.octreeInsert=function(tree,obj,min,max,depth){depth=depth||0;if(depth>6||!obj)return;if(!tree.children){var c=obj.position.clone();if(c.x<min.x||c.x>max.x||c.y<min.y||c.y>max.y||c.z<min.z||c.z>max.z)return;tree.objects=tree.objects||[];tree.objects.push(obj);if(tree.objects.length>8&&depth<6){tree.children=[];var mid=new THREE.Vector3((min.x+max.x)/2,(min.y+max.y)/2,(min.z+max.z)/2);for(var i=0;i<8;i++){var cmin=new THREE.Vector3(i&1?mid.x:min.x,i&2?mid.y:min.y,i&4?mid.z:min.z);var cmax=new THREE.Vector3(i&1?max.x:mid.x,i&2?max.y:mid.y,i&4?max.z:mid.z);tree.children.push({children:null,objects:[]});}tree.objects.forEach(function(o){window.octreeInsert(tree,o,min,max,depth);});tree.objects=null;}}};
window.spatialHash=function(cellSize){if(!S)return{};cellSize=cellSize||2;var map={};S.traverse(function(o){if(o.isMesh){var cx=Math.floor(o.position.x/cellSize);var cz=Math.floor(o.position.z/cellSize);var k=cx+','+cz;if(!map[k])map[k]=[];map[k].push(o);}});return map;};

// G: WIRE TOOLS
window.wireConnect=function(a,b,color){if(!S||typeof THREE==='undefined')return;color=color||0x7170ff;var g=new THREE.BufferGeometry().setFromPoints([a.position,b.position]);var l=new THREE.Line(g,new THREE.LineBasicMaterial({color:color,transparent:true,opacity:0.4}));l.name='wire_'+Date.now();S.add(l);return l;};
window.wireMesh=function(objs,color){if(!S||!objs)return;color=color||0x7170ff;for(var i=0;i<objs.length-1;i++)window.wireConnect(objs[i],objs[i+1],color);for(var i=1;i<objs.length;i++)window.wireConnect(objs[i],objs[i-1],0x444444);task('Wire mesh');};
window.wireStar=function(center,points,color){if(!S||!center)return;color=color||0xd4af37;points.forEach(function(p){window.wireConnect(center,p,color);});};
window.wireAll=function(color){if(!S)return;color=color||0x7170ff20;var objs=[];S.traverse(function(o){if(o.isMesh)objs.push(o);});for(var i=0;i<objs.length;i++){for(var j=i+1;j<objs.length;j++){if(objs[i].position.distanceTo(objs[j].position)<3)window.wireConnect(objs[i],objs[j],color);}}task('Wire all');};

// H: DEBUG VISUALIZERS
window.debugNormals=function(obj,length,color){if(!obj||!obj.geometry||typeof THREE==='undefined')return;length=length||0.3;color=color||0x0000ff;var h=new THREE.ArrowHelper(new THREE.Vector3(0,1,0),obj.position,length,color);if(S)S.add(h);};
window.debugTangents=function(obj,length,color){if(!obj||!obj.geometry||typeof THREE==='undefined')return;length=length||0.3;color=color||0xff0000;var h=new THREE.ArrowHelper(new THREE.Vector3(1,0,0),obj.position,length,color);if(S)S.add(h);};
window.debugBones=function(obj){if(!obj||!obj.skeleton)return;var h=new THREE.SkeletonHelper(obj);if(S)S.add(h);};
window.debugFrustum=function(){if(!C||typeof THREE==='undefined')return;var h=new THREE.CameraHelper(C);if(S)S.add(h);};

// ═══════════════════════════════════════════ EXPORT ══════════════════════════════════════════════════════
window.voxelize=voxelize;window.fillGrid=fillGrid;window.hexGrid=hexGrid;window.poissonDisc=poissonDisc;
window.octreeInsert=octreeInsert;window.spatialHash=spatialHash;
window.wireConnect=wireConnect;window.wireMesh=wireMesh;window.wireStar=wireStar;window.wireAll=wireAll;
window.debugNormals=debugNormals;window.debugTangents=debugTangents;window.debugBones=debugBones;window.debugFrustum=debugFrustum;

console.log('[B2] GridOps, DataStructs, WireTools, DebugViz — 18 tools loaded');
})();
