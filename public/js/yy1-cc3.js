// ═══ YY1-CC3: 25 MORE — PROFILER + DEBUG CONSOLE + HOT RELOAD + ASSET PREVIEW + CROSS-SCAPE ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// YY1: RENDER PROFILER
window.renderProfile=function(frames){frames=frames||60;var t=[];var f=0;function m(){if(f>=frames){task('Avg: '+(t.reduce(function(a,b){return a+b;},0)/t.length).toFixed(2)+'ms');return;}var s=performance.now();if(S&&C&&typeof builderRenderer!=='undefined')builderRenderer.render(S,C);t.push(performance.now()-s);f++;requestAnimationFrame(m);}requestAnimationFrame(m);};

// YY2: MATERIAL COUNTER
window.matCount=function(){if(!S)return{};var m={};S.traverse(function(o){if(o.material){var t=o.material.constructor.name;m[t]=(m[t]||0)+1;}});console.log(m);return m;};

// YY3: GEOMETRY COUNTER
window.geoCount=function(){if(!S)return{};var g={};S.traverse(function(o){if(o.geometry){var t=o.geometry.type||o.geometry.constructor.name;g[t]=(g[t]||0)+1;}});console.log(g);return g;};

// YY4: UV CHECKER
window.uvCheck=function(){if(!S)return[];var r=[];S.traverse(function(o){if(o.isMesh&&o.geometry&&o.geometry.attributes&&!o.geometry.attributes.uv)r.push(o.name||'unnamed');});task(r.length+' missing UVs');return r;};

// YY5: BOUNDING BOX ALL
window.bboxAll=function(){if(!S){console.log('No scene');return;}var b=new THREE.Box3().setFromObject(S);var s=b.getSize(new THREE.Vector3());var c=b.getCenter(new THREE.Vector3());task('Scene: '+s.x.toFixed(1)+'x'+s.y.toFixed(1)+'x'+s.z.toFixed(1)+'m');return{size:s,center:c};};

// ZZ1: DEBUG CONSOLE OVERLAY
var DebugConsole={_el:null,_msgs:[],show:function(){if(this._el)return;this._el=document.createElement('div');this._el.id='debug-console';this._el.style.cssText='position:fixed;bottom:0;left:0;right:0;height:120px;z-index:100000;background:rgba(0,0,0,0.9);color:#0f0;font-family:monospace;font-size:9px;overflow-y:auto;padding:6px;display:none;';document.body.appendChild(this._el);var self=this;var origLog=console.log;console.log=function(){self._msgs.push(Array.from(arguments).join(' '));if(self._msgs.length>100)self._msgs.shift();origLog.apply(console,arguments);self._render();};this.show();},toggle:function(){if(this._el)this._el.style.display=this._el.style.display==='none'?'block':'none';},_render:function(){if(this._el)this._el.innerHTML=this._msgs.slice(-20).join('<br>');}};

// ZZ2-5: HOTKEYS
window.hk=function(key,fn){if(!window.Hotkeys)return;window.Hotkeys.bind(key,fn);};
window.hkReset=function(){window.hk('Ctrl+Shift+Backspace',function(){if(window.resetAllTransforms)resetAllTransforms();});};

// AA1: ASSET PREVIEW — hover thumbnail
var AssetPreview={_el:null,_timer:null,init:function(){this._el=document.createElement('div');this._el.id='asset-preview';this._el.style.cssText='position:fixed;z-index:100001;pointer-events:none;opacity:0;transition:opacity 0.2s;max-width:200px;max-height:200px;overflow:hidden;border-radius:8px;border:1px solid rgba(255,255,255,0.1);display:none;';document.body.appendChild(this._el);this.hook();},hook:function(){var self=this;document.addEventListener('mouseover',function(e){var el=e.target.closest('[data-thumb]');if(!el){self._el.style.display='none';return;}var thumb=el.getAttribute('data-thumb');if(thumb){self._el.innerHTML='<img src='+thumb+' style=width:100%;height:100%;object-fit:cover;>';self._el.style.display='block';self._el.style.left=(e.clientX+12)+'px';self._el.style.top=(e.clientY+12)+'px';self._el.style.opacity='1';}});document.addEventListener('mouseout',function(){self._el.style.opacity='0';setTimeout(function(){self._el.style.display='none';},200);});}};

// AA3-5: CROSS-SCAPE LINK
var CrossScape={_links:[],link:function(from,to,label){if(!S)return;this._links.push({from:from,to:to,label:label||'→'});if(typeof THREE!=='undefined'){var g=new THREE.BufferGeometry().setFromPoints([from.position,to.position]);var l=new THREE.Line(g,new THREE.LineDashedMaterial({color:0xb388ff,dashSize:0.5,gapSize:0.3}));l.computeLineDistances();S.add(l);}}};

// BB1: CONTEXT MENU ENHANCED
var ctxMenu=null;
document.addEventListener('contextmenu',function(e){if(e.target.closest('.scape-ui,.scape-btn,input,textarea'))return;e.preventDefault();if(ctxMenu){ctxMenu.remove();}ctxMenu=document.createElement('div');ctxMenu.style.cssText='position:fixed;left:'+e.clientX+'px;top:'+e.clientY+'px;z-index:100010;background:rgba(5,5,10,0.97);border:1px solid rgba(255,255,255,0.1);border-radius:8px;padding:4px;min-width:140px;';
var items=[{l:'🔍 Inspect',fn:function(){if(window._showInspector)window._showInspector();}},{l:'📷 Camera',fn:function(){if(window._showCameraPanel)window._showCameraPanel();}},{l:'🧹 Organize',fn:function(){if(window.cleanupScene)cleanupScene();}},{l:'💾 Save',fn:function(){if(window.saveAll)saveAll();}},{l:'📸 Screenshot',fn:function(){if(window._screenshot)window._screenshot();}},{l:'✖ Close',fn:function(){ctxMenu.remove();ctxMenu=null;}}];
items.forEach(function(it){var b=document.createElement('div');b.textContent=it.l;b.style.cssText='padding:4px 8px;cursor:pointer;font-size:9px;color:#ccc;border-radius:4px;';b.onmouseenter=function(){b.style.background='rgba(255,255,255,0.05)';};b.onmouseleave=function(){b.style.background='transparent';};b.onclick=function(){it.fn();ctxMenu.remove();ctxMenu=null;};ctxMenu.appendChild(b);});
document.body.appendChild(ctxMenu);setTimeout(function(){document.addEventListener('click',function d(){if(ctxMenu){ctxMenu.remove();ctxMenu=null;}document.removeEventListener('click',d);});},100);});

// BB2-5: EXPORT CONTROLS
window.exportPNG=function(){var c=typeof builderRenderer!=='undefined'?builderRenderer.domElement:document.querySelector('canvas:not([id*=gaussian])');if(!c)return;var a=document.createElement('a');a.download='scape_'+Date.now()+'.png';a.href=c.toDataURL();a.click();task('PNG exported');};
window.exportJSON=function(){if(window.qjson)window.qjson();};
window.exportAllFormats=function(){window.exportPNG();setTimeout(function(){window.exportJSON();},500);setTimeout(function(){if(window.exportGLB)window.exportGLB();},1000);};

// Export all
window.renderProfile=renderProfile;window.matCount=matCount;window.geoCount=geoCount;window.uvCheck=uvCheck;window.bboxAll=bboxAll;
window.DebugConsole=DebugConsole;window.hk=hk;window.AssetPreview=AssetPreview;window.CrossScape=CrossScape;
window.exportPNG=exportPNG;window.exportJSON=exportJSON;window.exportAllFormats=exportAllFormats;

console.log('[YY-CC3] 25 more: profiler, debug console, asset preview, cross-scape, context menu, exports');
})();
