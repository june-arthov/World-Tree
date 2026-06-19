// ═══ BATCH: CAMERA PATH + PRESETS + EXPORT + MARKERS + ANNOTATIONS ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// 1: CAMERA PATH RECORDER
var CamPath={_recording:false,_points:[],_iv:null,
  record:function(){this._recording=true;this._points=[];var self=this;this._iv=setInterval(function(){if(C)self._points.push(C.position.clone());},100);task('Recording path');},
  stop:function(){this._recording=false;clearInterval(this._iv);task('Path: '+this._points.length+' points');},
  play:function(speed,dur){speed=speed||1;var pts=this._points;if(pts.length<2)return;var i=0,s=Date.now();var iv=setInterval(function(){i+=speed;if(i>=pts.length-1){clearInterval(iv);return;}C.position.copy(pts[Math.floor(i)].clone().lerp(pts[Math.ceil(i)],i-Math.floor(i)));},16);}
};

// 2: VIEWPORT PRESETS
window.viewPresets={top:function(){if(C){C.position.set(0,15,0.1);C.lookAt(0,0,0);}},front:function(){if(C){C.position.set(0,2,10);C.lookAt(0,1,0);}},side:function(){if(C){C.position.set(10,2,0);C.lookAt(0,1,0);}},corner:function(){if(C){C.position.set(6,5,6);C.lookAt(0,1,0);}},reset:function(){if(C){C.position.set(0,3,8);C.lookAt(0,1,0);}}};

// 3: EXPORT VIEWPORT — render to image
window.exportViewport=function(){var c=typeof builderRenderer!=='undefined'?builderRenderer.domElement:document.querySelector('canvas:not([id*=gaussian])');if(!c)return;var a=document.createElement('a');a.download='viewport_'+Date.now()+'.png';a.href=c.toDataURL();a.click();task('Viewport exported');};

// 4: MARKER SYSTEM — place labels in 3D
var Markers={_markers:[],add:function(pos,text,color){if(!S||typeof THREE==='undefined')return;var cv=document.createElement('canvas');cv.width=256;cv.height=64;var ctx=cv.getContext('2d');ctx.fillStyle=color||'#d4af37';ctx.font='bold 14px monospace';ctx.fillText(text||'●',64,40);var t=new THREE.CanvasTexture(cv);var s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false}));s.position.copy(pos);s.scale.set(2,0.5,1);s.name='marker_'+text;S.add(s);this._markers.push(s);task('Marker: '+text);return s;},clear:function(){var self=this;this._markers.forEach(function(m){if(S)S.remove(m);});this._markers=[];}};

// 5: SCENE ANNOTATIONS — floating notes
var Annotations={_annos:[],add:function(pos,note){if(!S||typeof THREE==='undefined')return;var c=document.createElement('canvas');c.width=512;c.height=96;var ctx=c.getContext('2d');ctx.fillStyle='rgba(5,5,15,0.93)';ctx.fillRect(0,0,c.width,c.height);ctx.strokeStyle='#7170ff33';ctx.strokeRect(2,2,c.width-4,c.height-4);ctx.fillStyle='#ccc';ctx.font='12px monospace';ctx.fillText(note||'Note',20,40);var t=new THREE.CanvasTexture(c);var m=new THREE.Mesh(new THREE.PlaneGeometry(3,0.5),new THREE.MeshBasicMaterial({map:t,transparent:true}));m.position.copy(pos);m.name='note_'+Date.now();S.add(m);this._annos.push(m);task('Note added');}};

document.addEventListener('keydown',function(e){if(e.target.closest('input,textarea'))return;
  if(e.key==='1'&&e.altKey){e.preventDefault();if(window.viewPresets)viewPresets.top();}
  if(e.key==='2'&&e.altKey){e.preventDefault();if(window.viewPresets)viewPresets.front();}
  if(e.key==='3'&&e.altKey){e.preventDefault();if(window.viewPresets)viewPresets.side();}
  if(e.key==='0'&&e.altKey){e.preventDefault();if(window.viewPresets)viewPresets.reset();}
});

window.CamPath=CamPath;window.viewPresets=viewPresets;window.exportViewport=exportViewport;window.Markers=Markers;window.Annotations=Annotations;
console.log('[Batch] CamPath, viewPresets, exportViewport, Markers, Annotations loaded');
console.log('  Alt+1: top · Alt+2: front · Alt+3: side · Alt+0: reset');
})();
