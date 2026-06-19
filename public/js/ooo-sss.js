// ═══ OOO-SSS: 25 MORE ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// OOO: NODE TREE — scene hierarchy browser
window.nodeTree=function(){if(!S)return[];var t=[];function walk(o,d){var n='';for(var i=0;i<d;i++)n+='  ';n+=o.isMesh?'◻':o.isLight?'💡':o.isGroup?'📁':o.isSprite?'🏷':'○';n+=' '+(o.name||'(unnamed)');if(o.isMesh&&o.material&&o.material.color)n+=' #'+o.material.color.getHexString();t.push(n);o.children.forEach(function(c){walk(c,d+1);});}S.children.forEach(function(c){walk(c,0);});console.log(t.join('\n'));task(t.length+' nodes');return t;};

// OOO2: FORCE DIRECTED LAYOUT (simple)
window.forceLayout=function(iter){iter=iter||50;if(!S)return;var o=[];S.traverse(function(m){if(m.isMesh&&!m.name.startsWith('_'))o.push(m);});for(var it=0;it<iter;it++){for(var i=0;i<o.length;i++){for(var j=i+1;j<o.length;j++){var d=o[i].position.distanceTo(o[j].position);if(d<2&&d>0.01){var f=o[j].position.clone().sub(o[i].position).normalize().multiplyScalar(0.1*d);o[i].position.add(f);o[j].position.sub(f);}}}}task('Force layout');};

// OOO3-5: MATRIX OPS
window.rotX=function(obj,a){if(obj)obj.rotateX(a||Math.PI/4);};
window.rotY=function(obj,a){if(obj)obj.rotateY(a||Math.PI/4);};
window.rotZ=function(obj,a){if(obj)obj.rotateZ(a||Math.PI/4);};

// PPP: SOUND FX — quick audio feedback
var _sfxCtx=null;
window.beep=function(freq,dur,type){try{var a=(_sfxCtx||new(window.AudioContext||window.webkitAudioContext)());_sfxCtx=a;var o=a.createOscillator();o.type=type||'square';o.frequency.value=freq||800;var g=a.createGain();g.gain.value=0.1;o.connect(g);g.connect(a.destination);o.start();setTimeout(function(){o.stop();},dur||100);}catch(e){}};
window.clickSound=function(){window.beep(1200,50,'sine');};
window.successSound=function(){window.beep(800,100,'sine');setTimeout(function(){window.beep(1200,100,'sine');},100);};
window.errorSound=function(){window.beep(200,200,'sawtooth');};
window.woosh=function(){window.beep(300,300,'sine');};

// QQQ: FOCUS PANEL — spotlight on selected
var _spotlight=null;
window.spotlightOn=function(obj,color,intensity){if(!S||!obj||typeof THREE==='undefined')return;if(_spotlight){S.remove(_spotlight);}_spotlight=new THREE.SpotLight(color||'#ffffff',intensity||2);_spotlight.position.copy(obj.position).add(new THREE.Vector3(0,5,0));_spotlight.target=obj;S.add(_spotlight);S.add(_spotlight.target);task('Spotlight ON');};
window.spotlightOff=function(){if(_spotlight&&S){S.remove(_spotlight);S.remove(_spotlight.target);_spotlight=null;}};

// QQQ3: PROJECTION MODE
window.perspectiveToggle=function(){if(!C)return;if(C.isPerspectiveCamera){var o=new THREE.OrthographicCamera(-5,5,5,-5,0.1,100);o.position.copy(C.position);o.lookAt(0,0,0);if(typeof builderControls!=='undefined'&&builderControls.object)builderControls.object=o;task('Orthographic');}else{var p=new THREE.PerspectiveCamera(60,window.innerWidth/window.innerHeight,0.1,100);p.position.copy(C.position);if(typeof builderControls!=='undefined'&&builderControls.object)builderControls.object=p;task('Perspective');}};

// QQQ4-5: DEPTH OF FIELD FAKE
window.dofFake=function(focusDist,blur){blur=blur||0.5;if(!S)return;S.traverse(function(o){if(o.material&&o.material.color){var d=Math.abs(C.position.distanceTo(o.position)-focusDist);var f=Math.min(1,d*blur*0.1);o.material.color.multiplyScalar(1-f*0.3);}});};
window.unblur=function(){if(!S)return;S.traverse(function(o){if(o.material&&o.material.color)o.material.color.set('#ffffff');});};

// RRR: MEASURE TOOLS
window.measureArea=function(objs){if(!objs||objs.length<3)return 0;var a=0;for(var i=1;i<objs.length-1;i++){var ab=objs[i].position.clone().sub(objs[0].position);var ac=objs[i+1].position.clone().sub(objs[0].position);a+=ab.clone().cross(ac).length()*0.5;}return a;};
window.measureVolume=function(obj){if(!obj)return 0;var b=new THREE.Box3().setFromObject(obj);var s=b.getSize(new THREE.Vector3());return s.x*s.y*s.z;};
window.measureAngle=function(a,b,c){var ba=a.position.clone().sub(b.position).normalize();var bc=c.position.clone().sub(b.position).normalize();return Math.acos(ba.dot(bc))*(180/Math.PI);};
window.boundingSphere=function(obj){if(!obj)return null;var b=new THREE.Sphere();new THREE.Box3().setFromObject(obj).getBoundingSphere(b);return b;};
window.centerOfMass=function(objs){if(!objs||objs.length===0)return new THREE.Vector3();var c=new THREE.Vector3();objs.forEach(function(o){c.add(o.position);});return c.divideScalar(objs.length);};

// SSS: SAVE STATES
window.saveAll=function(){if(window.QuickState)window.QuickState.save('full');if(window.MyScape)MyScape.saveSnapshot();if(window.SceneIO)SceneIO.save('Auto');task('All saved');};
window.loadAll=function(){if(window.QuickState)window.QuickState.load('full');task('All loaded');};
window.exportAll=function(){if(window.exportSceneJSON)exportSceneJSON();if(window.genREADME)genREADME();if(window.exportCSV)exportCSV();task('All exported');};
window.cleanAll=function(){if(window.cleanupScene)cleanupScene();if(window.optimizeMaterials)optimizeMaterials();task('All cleaned');};
window.auditAll=function(){var r=window.sceneAudit?sceneAudit():null;if(window.memReport)console.log(memReport());if(window.drawCalls)console.log('Draw calls:',drawCalls());return r;};

// Export
window.nodeTree=nodeTree;window.forceLayout=forceLayout;window.rotX=rotX;window.rotY=rotY;window.rotZ=rotZ;
window.beep=beep;window.clickSound=clickSound;window.successSound=successSound;window.errorSound=errorSound;window.woosh=woosh;
window.spotlightOn=spotlightOn;window.spotlightOff=spotlightOff;window.perspectiveToggle=perspectiveToggle;window.dofFake=dofFake;window.unblur=unblur;
window.measureArea=measureArea;window.measureVolume=measureVolume;window.measureAngle=measureAngle;window.boundingSphere=boundingSphere;window.centerOfMass=centerOfMass;
window.saveAll=saveAll;window.loadAll=loadAll;window.exportAll=exportAll;window.cleanAll=cleanAll;window.auditAll=auditAll;
console.log('[OOO-SSS] 25 more: nodeTree,force,rot,sound,spotlight,dof,measure,saveAll');
})();
