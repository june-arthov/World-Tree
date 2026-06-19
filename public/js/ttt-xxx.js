// ═══ TTT-XXX: 25 MORE — FINAL BURST ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// TTT: QUICK TRANSFORM PRESETS
window.resetAllTransforms=function(){if(!S)return;var c=0;S.traverse(function(o){if(o.isMesh){o.position.set(0,1,0);o.rotation.set(0,0,0);o.scale.set(1,1,1);c++;}});task('Reset '+c);};
window.jitterAll=function(s){s=s||0.3;if(!S)return;S.traverse(function(o){if(o.isMesh){o.position.x+=(Math.random()-0.5)*s;o.position.z+=(Math.random()-0.5)*s;}});};
window.alignYAll=function(y){y=y||0;if(!S)return;S.traverse(function(o){if(o.isMesh)o.position.y=y;});};
window.rotateAllY=function(a){a=a||Math.PI/4;if(!S)return;S.traverse(function(o){if(o.isMesh)o.rotation.y+=a;});};
window.zeroRotation=function(){if(!S)return;S.traverse(function(o){if(o.isMesh)o.rotation.set(0,0,0);});};

// UUU: ID GENERATOR + LABELS
var _idCounter=0;
window.genId=function(p){return(p||'obj')+'_'+(_idCounter++);};
window.labelObj=function(obj,text,color){if(!S||typeof THREE==='undefined'||!obj)return;var c=document.createElement('canvas');c.width=256;c.height=64;var ctx=c.getContext('2d');ctx.fillStyle=color||'#ffffff';ctx.font='bold 18px monospace';ctx.fillText(text||obj.name||'?',10,40);var t=new THREE.CanvasTexture(c);var s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true}));s.position.copy(obj.position).add(new THREE.Vector3(0,0.5,0));s.scale.set(1.5,0.375,1);S.add(s);return s;};
window.labelAll=function(){if(!S)return;S.traverse(function(o){if(o.isMesh&&o.name&&!o.name.startsWith('_'))window.labelObj(o,o.name,'#7170ff');});task('Labeled all');};

// UUU4-5: PATH TOOLS
window.pathDistance=function(points){if(!points||points.length<2)return 0;var d=0;for(var i=1;i<points.length;i++)d+=points[i].distanceTo(points[i-1]);return d;};
window.pathSmooth=function(points,smooth){smooth=smooth||3;var r=[];for(var i=0;i<points.length;i++){var p=new THREE.Vector3();var c=0;for(var j=Math.max(0,i-smooth);j<=Math.min(points.length-1,i+smooth);j++){p.add(points[j]);c++;}p.divideScalar(c);r.push(p);}return r;};

// VVV: RENDER SETTINGS
window.setExposure=function(e){if(typeof builderRenderer!=='undefined'&&builderRenderer.toneMappingExposure!==undefined){builderRenderer.toneMappingExposure=e||1;task('Exposure: '+e);}};
window.setToneMapping=function(m){if(typeof builderRenderer!=='undefined'&&builderRenderer.toneMapping!==undefined){var maps={'none':0,'linear':1,'reinhard':2,'cineon':3,'aces':4};builderRenderer.toneMapping=maps[m]||0;task('Tone: '+m);}};
window.setGamma=function(g){if(typeof builderRenderer!=='undefined'&&builderRenderer.gammaFactor!==undefined){builderRenderer.gammaFactor=g||2.2;}};
window.setAntialias=function(on){if(typeof builderRenderer!=='undefined'){if(builderRenderer.setPixelRatio){var pr=on?Math.min(2,window.devicePixelRatio||1):1;builderRenderer.setPixelRatio(pr);task('AA: '+pr+'x');}}};

// VVV5: VSYNC
window.setVSync=function(on){if(typeof builderRenderer!=='undefined'&&builderRenderer.setAnimationLoop){/* handled by rAF */}};

// WWW: EXPORT FORMATS
window.exportGLB=function(){if(!S||typeof THREE==='undefined'||!THREE.GLTFExporter){task('GLTFExporter needed');return;}new THREE.GLTFExporter().parse(S,function(g){var b=new Blob([g],{type:'application/octet-stream'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='scene_'+Date.now()+'.glb';a.click();task('GLB exported');});};
window.exportPLY=function(){if(!S)return'';var h='ply\nformat ascii 1.0\n';var mc=0;S.traverse(function(o){if(o.isMesh)mc++;});h+='element vertex '+mc+'\nproperty float x\nproperty float y\nproperty float z\nend_header\n';S.traverse(function(o){if(o.isMesh)h+=o.position.x+' '+o.position.y+' '+o.position.z+'\n';});var b=new Blob([h],{type:'text/plain'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='scene_'+Date.now()+'.ply';a.click();task('PLY exported');};
window.exportSTL=function(){task('STL needs solid geometry — use GLB instead');};
window.exportHTML=function(){var s=typeof builderRenderer!=='undefined'?builderRenderer.domElement:document.querySelector('canvas');if(!s)return;var d=s.toDataURL('image/png');var h='<!DOCTYPE html><html><head><title>Scape</title><style>body{margin:0;background:#000;display:flex;align-items:center;justify-content:center;min-height:100vh;}img{max-width:100%;max-height:100vh;}</style></head><body><img src="'+d+'"><p style=color:#555;font-family:monospace;text-align:center>Snapshot</p></body></html>';var b=new Blob([h],{type:'text/html'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='scape_'+Date.now()+'.html';a.click();task('HTML exported');};

// XXX: FINAL CLEANUP UTILITIES
window.removeAll=function(){if(!S)return;var toRemove=[];S.traverse(function(o){if(o.isMesh&&o.name)toRemove.push(o);});toRemove.forEach(function(o){S.remove(o);});task('Removed '+toRemove.length);};
window.keepBots=function(){if(!S)return;var toRemove=[];S.traverse(function(o){if(o.isMesh&&!o.name.includes('sphere')&&!o.name.includes('percy')&&!o.name.includes('drxr')&&!o.name.includes('alethia')&&!o.name.includes('watcher'))toRemove.push(o);});toRemove.forEach(function(o){S.remove(o);});task('Kept bots only');};
window.keepSelected=function(sel){if(!S||!sel)return;var set=new Set(sel),toRemove=[];S.traverse(function(o){if(o.isMesh&&!set.has(o)&&o.name)toRemove.push(o);});toRemove.forEach(function(o){S.remove(o);});task('Kept '+sel.length);};
window.undoLastRemove=function(){if(window.UndoManager&&window.UndoManager.undo){var s=window.UndoManager.undo();if(s&&window.timelineRestore)window.timelineRestore(s);task('Undo');}};

// ═══════════════════════════════════════════ KEYBOARD ════════════════════════════════════════════════════
document.addEventListener('keydown',function(e){if(e.target.closest('input,textarea'))return;
  if(e.ctrlKey&&e.shiftKey&&e.key==='Z'){e.preventDefault();if(window.resetAllTransforms)resetAllTransforms();}
  if(e.ctrlKey&&e.key==='L'){e.preventDefault();if(window.labelAll)labelAll();}
  if(e.ctrlKey&&e.shiftKey&&e.key==='G'){e.preventDefault();if(window.exportGLB)exportGLB();}
});

// ═══════════════════════════════════════════ EXPORT ══════════════════════════════════════════════════════
window.resetAllTransforms=resetAllTransforms;window.jitterAll=jitterAll;window.alignYAll=alignYAll;window.rotateAllY=rotateAllY;window.zeroRotation=zeroRotation;
window.genId=genId;window.labelObj=labelObj;window.labelAll=labelAll;window.pathDistance=pathDistance;window.pathSmooth=pathSmooth;
window.setExposure=setExposure;window.setToneMapping=setToneMapping;window.setGamma=setGamma;window.setAntialias=setAntialias;window.setVSync=setVSync;
window.exportGLB=exportGLB;window.exportPLY=exportPLY;window.exportSTL=exportSTL;window.exportHTML=exportHTML;window.removeAll=removeAll;
window.keepBots=keepBots;window.keepSelected=keepSelected;window.undoLastRemove=undoLastRemove;

console.log('[TTT-XXX] 25 final: transform presets, labels, paths, render settings, export formats, cleanup');
})();
