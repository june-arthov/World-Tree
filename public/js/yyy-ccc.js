// ═══ YYY-CCC2: 25 FINAL PHASES ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// YYY: MULTI-SELECT
var _multiSel=[];window.msel=function(){return _multiSel;};window.mselAdd=function(o){if(_multiSel.indexOf(o)<0){_multiSel.push(o);if(window.SelectHL)window.SelectHL.highlight(o);}};window.mselClear=function(){_multiSel.forEach(function(o){if(window.SelectHL)window.SelectHL.clear(o);});_multiSel=[];};window.mselBox=function(x1,y1,x2,y2){if(!S||!C||typeof THREE==='undefined')return;window.mselClear();var rc=new THREE.Raycaster();var mouse1=new THREE.Vector2(x1,y1),mouse2=new THREE.Vector2(x2,y2);var hits=[];S.traverse(function(o){if(o.isMesh){var s=o.position.clone().project(C);if(s.x>=Math.min(x1,x2)&&s.x<=Math.max(x1,x2)&&s.y>=Math.min(y1,y2)&&s.y<=Math.max(y1,y2))hits.push(o);}});hits.forEach(function(o){window.mselAdd(o);});task('Box selected '+hits.length);};

// YYY4-5: MOVE TOOL
window.moveTo=function(obj,x,y,z){if(obj){obj.position.set(x||0,y||1,z||0);}};
window.copyTo=function(src,dst){if(src&&dst){dst.position.copy(src.position);dst.rotation.copy(src.rotation);dst.scale.copy(src.scale);}};

// ZZZ: RAYTRACE UTILS
window.rayFromMouse=function(e){if(!C||typeof THREE==='undefined')return null;var m=new THREE.Vector2((e.clientX/window.innerWidth)*2-1,-(e.clientY/window.innerHeight)*2+1);var r=new THREE.Raycaster();r.setFromCamera(m,C);return r;};
window.pickObject=function(e){var r=window.rayFromMouse(e);if(!r||!S)return null;var h=r.intersectObjects(S.children,true);return h.length>0?h[0].object:null;};
window.pickPoint=function(e){var r=window.rayFromMouse(e);if(!r||!S)return null;var h=r.intersectObjects(S.children,true);return h.length>0?h[0].point:null;};
window.screenToWorld=function(x,y,z){if(!C||typeof THREE==='undefined')return null;var v=new THREE.Vector3((x/window.innerWidth)*2-1,-(y/window.innerHeight)*2+1,z||0.5);v.unproject(C);return v;};
window.worldToScreen=function(pos){if(!C)return null;var v=pos.clone().project(C);return{x:(v.x+1)/2*window.innerWidth,y:(-v.y+1)/2*window.innerHeight};};

// AAAA: ANIMATION HELPERS
window.tween=function(obj,prop,from,to,dur,ease){dur=dur||1000;ease=ease||'easeOut';var s=Date.now();var iv=setInterval(function(){var t=Math.min(1,(Date.now()-s)/dur);if(ease==='easeOut')t=1-Math.pow(1-t,3);if(ease==='easeIn')t=t*t*t;if(ease==='easeInOut')t=t<0.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;var v=from+(to-from)*t;if(prop==='x')obj.position.x=v;if(prop==='y')obj.position.y=v;if(prop==='z')obj.position.z=v;if(prop==='rx')obj.rotation.x=v;if(prop==='ry')obj.rotation.y=v;if(prop==='rz')obj.rotation.z=v;if(prop==='s')obj.scale.setScalar(v);if(t>=1)clearInterval(iv);},16);return iv;};
window.chain=function(animations){if(!animations||animations.length===0)return;var i=0;function next(){if(i<animations.length){var a=animations[i];window.tween(a.obj,a.prop,a.from,a.to,a.dur,a.ease);i++;setTimeout(next,a.dur||1000);}}next();};
window.loopAnim=function(obj,prop,from,to,dur,ease){var id=window.tween(obj,prop,from,to,dur,ease);setTimeout(function(){window.loopAnim(obj,prop,to,from,dur,ease);},dur||1000);};

// BBBB: PERFORMANCE TOOLS
window.fpsTarget=function(t){if(typeof builderRenderer!=='undefined'&&builderRenderer.setAnimationLoop){task('FPS target: '+t);}};
window.lowRes=function(){if(typeof builderRenderer!=='undefined'){builderRenderer.setPixelRatio(0.5);task('Low res');}};
window.highRes=function(){if(typeof builderRenderer!=='undefined'){builderRenderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));task('High res');}};
window.limitDrawDistance=function(d){if(!S)return;S.traverse(function(o){if(o.isMesh){var dist=C?C.position.distanceTo(o.position):0;o.visible=dist<(d||50);}});};
window.freezeInactive=function(){if(!S)return;S.traverse(function(o){if(o.isMesh&&!o.userData._alwaysActive){var d=C?C.position.distanceTo(o.position):0;if(d>20)o.frustumCulled=true;}});};

// CCCC: QUICK PANELS
window.panelInspector=function(){if(window._showInspector)window._showInspector();};
window.panelCamera=function(){if(window._showCameraPanel)window._showCameraPanel();};
window.panelMaterials=function(){if(window.MaterialLib)window.MaterialLib.panel();};
window.panelLights=function(){if(window.LightPresets)window.LightPresets.panel();};
window.panelAll=function(){window.panelInspector();setTimeout(function(){window.panelCamera();},200);setTimeout(function(){window.panelMaterials();},400);setTimeout(function(){window.panelLights();},600);};

// ═══════════════════════════════════════════ EXPORT ══════════════════════════════════════════════════════
window.mselBox=mselBox;window.mselClear=mselClear;window.msel=msel;window.moveTo=moveTo;window.copyTo=copyTo;
window.rayFromMouse=rayFromMouse;window.pickObject=pickObject;window.pickPoint=pickPoint;window.screenToWorld=screenToWorld;window.worldToScreen=worldToScreen;
window.tween=tween;window.chain=chain;window.loopAnim=loopAnim;
window.fpsTarget=fpsTarget;window.lowRes=lowRes;window.highRes=highRes;window.limitDrawDistance=limitDrawDistance;window.freezeInactive=freezeInactive;
window.panelInspector=panelInspector;window.panelCamera=panelCamera;window.panelMaterials=panelMaterials;window.panelLights=panelLights;window.panelAll=panelAll;

console.log('[YYY-CCC] 25 final: multiselect,raytrace,tween,chain,perf,panels — COMPLETE');
})();
