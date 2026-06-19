// ═══ EEE-III: FINAL 25 OF THE HOUR ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// EEE1: Zoom to fit
window.zoomToFit=function(margin){if(!S||!C)return;margin=margin||2;var box=new THREE.Box3().setFromObject(S);var size=box.getSize(new THREE.Vector3());var center=box.getCenter(new THREE.Vector3());var maxDim=Math.max(size.x,size.y,size.z);var fov=C.fov*(Math.PI/180);var dist=maxDim/(2*Math.tan(fov/2))*margin;C.position.copy(center).add(new THREE.Vector3(0,0,dist));if(typeof builderControls!=='undefined'&&builderControls.target)builderControls.target.copy(center);task('Zoom fit');};

// EEE2: Top-down view
window.topDown=function(h){if(!C)return;h=h||15;C.position.set(0,h,0.1);C.lookAt(0,0,0);task('Top-down');};

// EEE3: Fly to object
window.flyTo=function(obj,dur){if(!C||!obj)return;dur=dur||1000;var target=obj.position.clone().add(new THREE.Vector3(3,2,3));var lookAt=obj.position.clone();var startPos=C.position.clone();var startTarget=typeof builderControls!=='undefined'&&builderControls.target?builderControls.target.clone():new THREE.Vector3();var s=Date.now();var iv=setInterval(function(){var t=Math.min(1,(Date.now()-s)/dur);t=t<0.5?2*t*t:-1+(4-2*t)*t;C.position.lerpVectors(startPos,target,t);if(typeof builderControls!=='undefined'&&builderControls.target)builderControls.target.lerpVectors(startTarget,lookAt,t);if(t>=1)clearInterval(iv);},16);task('Flying to '+obj.name);};

// EEE4: Camera path
window.cameraPath=function(points,dur){if(!C||!points)return;dur=dur||5000;var i=0,s=Date.now();var iv=setInterval(function(){i++;if(i>=points.length){clearInterval(iv);return;}C.position.copy(points[i]);C.lookAt(points[Math.min(i+1,points.length-1)]);},dur/points.length);};

// EEE5: Snapshot to texture
window.snapshotTex=function(){if(!S||typeof builderRenderer==='undefined')return;var rt=new THREE.WebGLRenderTarget(512,512);builderRenderer.setRenderTarget(rt);builderRenderer.render(S,C);builderRenderer.setRenderTarget(null);task('Snapshot taken');return rt.texture;};

// FFF1: Instanced mesh helper
window.instanceFrom=function(obj,count,positions){if(!S||!obj||!obj.geometry||!obj.material||typeof THREE==='undefined')return;count=count||10;positions=positions||[];var geo=obj.geometry,mat=obj.material;var m=new THREE.InstancedMesh(geo,mat,count);var dummy=new THREE.Object3D();for(var i=0;i<count;i++){var p=positions[i]||[Math.random()*10,1,Math.random()*10];dummy.position.set(p[0],p[1],p[2]);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);}m.instanceMatrix.needsUpdate=true;S.add(m);task('Instanced x'+count);return m;};

// FFF2: LOD helper
window.createLOD=function(obj,distances){if(!S||!obj)return;distances=distances||[5,15,30];var lod=new THREE.LOD();lod.addLevel(obj.clone(),distances[0]||5);for(var i=1;i<distances.length;i++){var c=obj.clone();c.scale.multiplyScalar(0.5*i);lod.addLevel(c,distances[i]);}S.add(lod);task('LOD created');return lod;};

// FFF3: Billboard sprite from canvas
window.billboardFrom=function(text,color,pos){if(!S||typeof THREE==='undefined')return;var cv=document.createElement('canvas');cv.width=256;cv.height=64;var ctx=cv.getContext('2d');ctx.fillStyle=color||'#ffffff';ctx.font='bold 20px monospace';ctx.fillText(text||'LABEL',10,40);var tex=new THREE.CanvasTexture(cv);var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true}));sp.position.copy(pos||new THREE.Vector3(0,1,0));sp.scale.set(2,0.5,1);S.add(sp);task('Billboard: '+text);return sp;};

// FFF4: Decal projector
window.decalAt=function(pos,normal,size,color){if(!S||typeof THREE==='undefined')return;size=size||1;color=color||'#ff0000';var g=new THREE.PlaneGeometry(size,size);var m=new THREE.MeshBasicMaterial({color:color,side:THREE.DoubleSide,transparent:true,opacity:0.5,depthWrite:false});var d=new THREE.Mesh(g,m);d.position.copy(pos);d.lookAt(pos.clone().add(normal));S.add(d);return d;};

// FFF5: Ruler between points
window.rulerBetween=function(a,b,color){if(!S||typeof THREE==='undefined')return;color=color||'#ff8800';var g=new THREE.BufferGeometry().setFromPoints([a,b]);var l=new THREE.Line(g,new THREE.LineBasicMaterial({color:color}));S.add(l);var dist=a.distanceTo(b);var bill=window.billboardFrom(dist.toFixed(2)+'m',color,new THREE.Vector3().addVectors(a,b).multiplyScalar(0.5));return{line:l,billboard:bill,dist:dist};};

// GGG1: Profile data
window.profileRender=function(){var t0=performance.now();for(var i=0;i<100;i++){if(S&&C&&typeof builderRenderer!=='undefined')builderRenderer.render(S,C);}return performance.now()-t0;};

// GGG2: Memory report
window.memReport=function(){var m=performance.memory?{used:Math.round(performance.memory.usedJSHeapSize/1048576),total:Math.round(performance.memory.totalJSHeapSize/1048576),limit:Math.round(performance.memory.jsHeapSizeLimit/1048576)}:null;var scr=document.querySelectorAll('script[src*=js/]').length;return{memory:m,scripts:scr,objects:window.CountObjects?window.CountObjects():0};};

// GGG3: Auto-quality
window.autoQuality=function(){var fps=window.HEVEN&&window.HEVEN._lastMetrics?window.HEVEN._lastMetrics().fps:60;if(fps<30&&typeof builderRenderer!=='undefined'){builderRenderer.setPixelRatio(Math.max(0.5,(window.devicePixelRatio||1)*0.5));task('Quality: LOW');}else if(fps>55&&typeof builderRenderer!=='undefined'){builderRenderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));task('Quality: HIGH');}};

// GGG4: Texture memory
window.texMemory=function(){if(typeof builderRenderer==='undefined'||!builderRenderer.info)return 0;return builderRenderer.info.memory.textures||0;};

// GGG5: Draw calls
window.drawCalls=function(){if(typeof builderRenderer==='undefined'||!builderRenderer.info)return 0;return builderRenderer.info.render.calls||0;};

// HHH1-HHH5: Quick macros
window.qsave=function(){if(window.QuickState)window.QuickState.save('auto');};
window.qload=function(){if(window.QuickState)window.QuickState.load('auto');};
window.qwire=function(){if(window.wireToggle)window.wireToggle();};
window.qwire=function(){if(window.wireToggle)window.wireToggle();};
window.qreset=function(){if(window.resetCam)window.resetCam();};
window.qaudit=function(){if(window.sceneAudit)window.sceneAudit();};
window.qclean=function(){if(window.cleanupScene)window.cleanupScene();};

// III1: Export OBJ-like text
window.exportOBJ=function(){if(!S)return'';var v=[],f=[],vc=0;S.traverse(function(o){if(o.isMesh&&o.geometry&&o.geometry.attributes&&o.geometry.attributes.position){var pos=o.geometry.attributes.position;var m=o.matrixWorld;for(var i=0;i<pos.count;i++){var p=new THREE.Vector3(pos.getX(i),pos.getY(i),pos.getZ(i)).applyMatrix4(m);v.push('v '+p.x.toFixed(4)+' '+p.y.toFixed(4)+' '+p.z.toFixed(4));}if(o.geometry.index){var idx=o.geometry.index;for(var i=0;i<idx.count;i+=3){f.push('f '+(vc+idx.getX(i)+1)+' '+(vc+idx.getX(i+1)+1)+' '+(vc+idx.getX(i+2)+1));}}vc+=pos.count;}});return v.join('\n')+'\n'+f.join('\n');};

// III2: Export CSV
window.exportCSV=function(){if(!S)return'';var r='name,type,x,y,z,rx,ry,rz,sx,sy,sz\n';S.traverse(function(o){if(o.isMesh){r+=o.name+',mesh,'+o.position.x+','+o.position.y+','+o.position.z+','+o.rotation.x+','+o.rotation.y+','+o.rotation.z+','+o.scale.x+','+o.scale.y+','+o.scale.z+'\n';}});return r;};

// III3: Quick JSON
window.qjson=function(){if(!S){console.log('{}');return;}var d=[];S.traverse(function(o){if(o.isMesh)d.push({n:o.name,p:[o.position.x,o.position.y,o.position.z],r:[o.rotation.x,o.rotation.y,o.rotation.z],s:[o.scale.x,o.scale.y,o.scale.z]});});var t=JSON.stringify(d,null,2);var b=new Blob([t],{type:'application/json'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='scene_'+Date.now()+'.json';a.click();task('JSON exported');};

// III4: Generate README
window.genREADME=function(){var a=window.sceneAudit?window.sceneAudit():null;var t='# Scape Scene\n\n'+new Date().toISOString()+'\n\n';if(a)t+='Meshes: '+a.mesh+'\nLights: '+a.light+'\nTris: '+a.totalTris+'\n';var b=new Blob([t],{type:'text/markdown'});var l=document.createElement('a');l.href=URL.createObjectURL(b);l.download='README.md';l.click();task('README generated');};

// III5: Share clipboard
window.shareClip=function(){var d=window.qjson?window.qjson():'{}';navigator.clipboard&&navigator.clipboard.writeText(typeof d==='string'?d:JSON.stringify(d));task('Copied to clipboard');};

// ═══════════════════════════════════════════ KEYBOARD ════════════════════════════════════════════════════
document.addEventListener('keydown',function(e){if(e.target.closest('input,textarea'))return;
  if(e.ctrlKey&&e.key==='F'&&!e.shiftKey){e.preventDefault();if(window.zoomToFit)window.zoomToFit();}
  if(e.key==='F5'){e.preventDefault();if(window.qsave)window.qsave();}
  if(e.key==='F9'){e.preventDefault();if(window.qload)window.qload();}
  if(e.ctrlKey&&e.key==='j'){e.preventDefault();if(window.qjson)window.qjson();}
});

console.log('[EEE-III] 25 more: zoomToFit,topDown,flyTo,snapshotTex,instanceFrom,LOD,billboard,decal,ruler,profile,memReport,autoQuality,qsave/qload,exportOBJ/CSV/JSON,genREADME');
})();
