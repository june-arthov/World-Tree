// ═══ POLISH: HOTKEYS + SEARCH + FILTER + SORT + ZOOM ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// 1: OBJECT SEARCH — filter by name
window.searchObjects=function(query){if(!S||!query)return[];query=query.toLowerCase();var r=[];S.traverse(function(o){if(o.isMesh&&o.name&&o.name.toLowerCase().includes(query))r.push(o);});task('Found '+r.length+' matching "'+query+'"');return r;};

// 2: SORT OBJECTS — by name, size, distance
window.sortObjects=function(by){if(!S)return[];by=by||'name';var objs=[];S.traverse(function(o){if(o.isMesh)objs.push(o);});if(by==='name')objs.sort(function(a,b){return (a.name||'').localeCompare(b.name||'');});else if(by==='size')objs.sort(function(a,b){var sa=new THREE.Box3().setFromObject(a).getSize(new THREE.Vector3());var sb=new THREE.Box3().setFromObject(b).getSize(new THREE.Vector3());return (sa.x*sa.y*sa.z)-(sb.x*sb.y*sb.z);});else if(by==='dist'&&C)objs.sort(function(a,b){return C.position.distanceTo(a.position)-C.position.distanceTo(b.position);});task('Sorted by '+by);return objs;};

// 3: FILTER — show/hide by condition
window.filterObjects=function(fn){if(!S)return;if(!fn){S.traverse(function(o){if(o.isMesh)o.visible=true;});task('All visible');return;}S.traverse(function(o){if(o.isMesh)o.visible=fn(o);});task('Filtered');};

// 4: ZOOM LEVELS — preset zoom distances
window.zoomLevels=[1,3,5,8,12,20,35];window._zoomIdx=3;
window.zoomIn=function(){window._zoomIdx=Math.max(0,window._zoomIdx-1);var d=window.zoomLevels[window._zoomIdx];if(C){var dir=new THREE.Vector3();C.getWorldDirection(dir);C.position.copy(new THREE.Vector3(0,1,0)).add(dir.clone().multiplyScalar(-d));}task('Zoom: '+d+'m');};
window.zoomOut=function(){window._zoomIdx=Math.min(window.zoomLevels.length-1,window._zoomIdx+1);var d=window.zoomLevels[window._zoomIdx];if(C){var dir=new THREE.Vector3();C.getWorldDirection(dir);C.position.copy(new THREE.Vector3(0,1,0)).add(dir.clone().multiplyScalar(-d));}task('Zoom: '+d+'m');};

// 5: OVERLAY INFO — always-visible scene data
var InfoOverlay={_el:null,show:function(){if(this._el)return;this._el=document.createElement('div');this._el.id='info-overlay';this._el.style.cssText='position:fixed;top:40px;right:8px;z-index:99990;font-family:monospace;font-size:8px;color:#888;text-align:right;pointer-events:none;opacity:0.5;';document.body.appendChild(this._el);var self=this;setInterval(function(){if(!self._el)return;var m=self._el;var fps=window.HEVEN&&window.HEVEN._lastMetrics?window.HEVEN._lastMetrics().fps:'?';var obj=S?S.children.length:0;var mod=document.querySelectorAll('script[src*=js/]').length;m.innerHTML='FPS:'+fps+' | OBJ:'+obj+' | MOD:'+mod;},500);},hide:function(){if(this._el){this._el.remove();this._el=null;}}};

document.addEventListener('keydown',function(e){if(e.target.closest('input,textarea'))return;
  if(e.key==='='||e.key==='+'){e.preventDefault();if(window.zoomIn)zoomIn();}
  if(e.key==='-'){e.preventDefault();if(window.zoomOut)zoomOut();}
  if(e.ctrlKey&&e.key==='f'){e.preventDefault();var q=prompt('Search objects:');if(q)window.searchObjects(q);}
});

setTimeout(function(){InfoOverlay.show();},4000);

window.searchObjects=searchObjects;window.sortObjects=sortObjects;window.filterObjects=filterObjects;window.zoomIn=zoomIn;window.zoomOut=zoomOut;window.InfoOverlay=InfoOverlay;
console.log('[Polish] Search, Sort, Filter, Zoom, InfoOverlay loaded');
console.log('  Ctrl+F: search · +/-: zoom levels');
})();
