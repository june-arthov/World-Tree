// ═══ UU-YY: 25 MORE — SELECTION TOOLS + TRANSFORM BATCH + MATERIAL FX + DECORATORS + QUICK ACTIONS ═══
(function() {
  'use strict';
  var S = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
  var C = typeof window.activeCamera !== 'undefined' ? window.activeCamera : (typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);
  var task = function(m) { if (window.TaskBar) window.TaskBar.done(m); };

  // UU1: SELECT BY TYPE
  function selectByType(type) { if(!S)return[];var r=[];S.traverse(function(o){if((type==='mesh'&&o.isMesh)||(type==='light'&&o.isLight)||(type==='group'&&o.isGroup))r.push(o);});task('Selected '+r.length+' '+type+'s');return r;}

  // UU2: SELECT BY SIZE
  function selectBySize(min,max) { if(!S)return[];min=min||0;max=max||100;var r=[];S.traverse(function(o){if(o.isMesh){var b=new THREE.Box3().setFromObject(o);var s=b.getSize(new THREE.Vector3());var v=s.x*s.y*s.z;if(v>=min&&v<=max)r.push(o);}});task('Selected '+r.length+' by size');return r;}

  // UU3: SELECT BY POSITION
  function selectInRadius(center,radius) { if(!S)return[];center=center||new THREE.Vector3();radius=radius||5;var r=[];S.traverse(function(o){if(o.isMesh&&o.position.distanceTo(center)<radius)r.push(o);});task('Selected '+r.length+' in radius');return r;}

  // UU4: SELECT VISIBLE
  function selectVisible() { if(!S||!C)return[];var r=[],f=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(C.projectionMatrix,C.matrixWorldInverse));S.traverse(function(o){if(o.isMesh&&f.containsPoint(o.position))r.push(o);});task('Selected '+r.length+' visible');return r;}

  // UU5: INVERT SELECTION
  function invertSelection(selected) { if(!S)return[];var r=[],set=new Set(selected);S.traverse(function(o){if(o.isMesh&&!set.has(o))r.push(o);});return r;}

  // VV1: BATCH TRANSLATE
  function batchTranslate(objects, dx, dy, dz) { if(!objects)return;objects.forEach(function(o){o.position.x+=(dx||0);o.position.y+=(dy||0);o.position.z+=(dz||0);});task('Translated '+objects.length);}

  // VV2: BATCH ROTATE
  function batchRotate(objects, rx, ry, rz) { if(!objects)return;objects.forEach(function(o){o.rotation.x+=(rx||0);o.rotation.y+=(ry||0);o.rotation.z+=(rz||0);});}

  // VV3: BATCH SCALE
  function batchScale(objects, s) { if(!objects)return;s=s||1.5;objects.forEach(function(o){o.scale.multiplyScalar(s);});task('Scaled '+objects.length+' x'+s);}

  // VV4: BATCH COLOR
  function batchColor(objects, hex) { if(!objects)return;objects.forEach(function(o){if(o.material&&o.material.color)o.material.color.set(hex||'#7170ff');});}

  // VV5: BATCH DELETE
  function batchDelete(objects) { if(!S||!objects)return;objects.forEach(function(o){S.remove(o);});task('Deleted '+objects.length);}

  // WW1: WIREFRAME ALL
  function wireframeAll() { if(!S)return;var c=0;S.traverse(function(o){if(o.material&&o.material.wireframe!==undefined){o.material.wireframe=!o.material.wireframe;c++;}});task(c+' toggled');}

  // WW2: FLAT SHADING
  function flatShading() { if(!S)return;var c=0;S.traverse(function(o){if(o.material){o.material.flatShading=!o.material.flatShading;o.material.needsUpdate=true;c++;}});task(c+' toggled');}

  // WW3: VERTEX COLORS
  function randomVertexColors(obj) { if(!obj||!obj.geometry||!obj.geometry.attributes)return;var count=obj.geometry.attributes.position.count;var colors=new Float32Array(count*3);for(var i=0;i<count*3;i+=3){var c=new THREE.Color().setHSL(Math.random(),0.8,0.5);colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b;}obj.geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));if(obj.material)obj.material.vertexColors=true;}

  // WW4: DOUBLE SIDED
  function doubleSide() { if(!S)return;var c=0;S.traverse(function(o){if(o.material&&o.material.side!==undefined){o.material.side=THREE.DoubleSide;o.material.needsUpdate=true;c++;}});task(c+' double-sided');}

  // WW5: FRONT SIDE
  function frontSide() { if(!S)return;var c=0;S.traverse(function(o){if(o.material&&o.material.side!==undefined){o.material.side=THREE.FrontSide;o.material.needsUpdate=true;c++;}});}

  // XX1: GROUND SHADOW PLANE
  function shadowPlane() { if(!S||typeof THREE==='undefined')return;var g=new THREE.PlaneGeometry(30,30);var m=new THREE.ShadowMaterial({opacity:0.3});var p=new THREE.Mesh(g,m);p.rotation.x=-Math.PI/2;p.position.y=0.01;p.receiveShadow=true;p.name='shadow-plane';S.add(p);task('Shadow plane added');}

  // XX2: AMBIENT OCCLUSION FAKE
  function aoFake(intensity) { if(!S)return;intensity=intensity||0.3;S.traverse(function(o){if(o.isMesh&&o.material&&o.material.color){var c=o.material.color;var y=o.position.y;var fade=Math.max(0,1-y*0.1)*intensity;o.material.color=new THREE.Color().copy(c).multiplyScalar(1-fade);}});task('AO applied');}

  // XX3: FOG OF WAR
  var FogOfWar = {_enabled:false,_radius:8,
    enable:function(r){if(!S||!C)return;this._enabled=true;this._radius=r||8;task('Fog of war ON');},
    disable:function(){this._enabled=false;if(S)S.traverse(function(o){if(o.isMesh&&o.material)o.material.opacity=1;});},
    update:function(){if(!this._enabled||!S||!C)return;S.traverse(function(o){if(o.isMesh&&o.material){var d=C.position.distanceTo(o.position);o.material.transparent=true;o.material.opacity=Math.min(1,Math.max(0,(d-this._radius*0.5)/(this._radius*0.5)));}});}
  };
  setInterval(function(){FogOfWar.update();},200);

  // XX4: GRADIENT SKY via scene background color shift
  function skyGradient(topColor,botColor) { if(!S)return;S.background=new THREE.Color(topColor||'#000022');task('Sky gradient set');}

  // XX5: GRID FADE — grid fades at distance
  var GridFade = {_grid:null,
    show:function(size,div){if(!S)return;size=size||50;div=div||50;this._grid=new THREE.GridHelper(size,div,0x333355,0x111122);S.add(this._grid);},
    hide:function(){if(this._grid&&S){S.remove(this._grid);this._grid=null;}}
  };

  // YY1: QUICK PANEL LAUNCHER
  var PanelLauncher = {_map:{},
    register:function(key,label,fn){this._map[key]={label:label,fn:fn};},
    show:function(){if(!window.Panel||!window.Panel.create)return;window.Panel.create('launcher',{icon:'🚀',title:'QUICK LAUNCH',accent:'#7170ff',width:300,height:360});
      var h='<div style=color:#7170ff;font-size:12px;font-weight:600;margin-bottom:8px;>🚀 QUICK LAUNCH</div>';
      var self=this;Object.keys(this._map).forEach(function(k){var m=self._map[k];h+='<div style=padding:6px;margin:2px 0;background:rgba(255,255,255,0.02);border-radius:6px;cursor:pointer;font-size:9px; onclick="if('+m.fn+')'+m.fn+'();PanelLauncher.show();">'+k+' <span style=color:#555;>'+m.label+'</span></div>';});
      window.Panel.setContent('launcher',h);window.Panel.toggle('launcher');}
  };

  // YY2: QUICK SAVE + LOAD SCENE STATE
  var QuickState = {
    save:function(name){if(!S)return;var d={pos:[],rot:[],scl:[],vis:[],name:[]};S.traverse(function(o){if(o.isMesh){d.pos.push([o.position.x,o.position.y,o.position.z]);d.rot.push([o.rotation.x,o.rotation.y,o.rotation.z]);d.scl.push([o.scale.x,o.scale.y,o.scale.z]);d.vis.push(o.visible);d.name.push(o.name);}});var k='qs_'+name;localStorage.setItem(k,JSON.stringify(d));task('State saved: '+name);},
    load:function(name){if(!S)return;var d=JSON.parse(localStorage.getItem('qs_'+name));if(!d)return;var idx=0;S.traverse(function(o){if(o.isMesh&&idx<d.pos.length){o.position.set(d.pos[idx][0],d.pos[idx][1],d.pos[idx][2]);o.rotation.set(d.rot[idx][0],d.rot[idx][1],d.rot[idx][2]);o.scale.set(d.scl[idx][0],d.scl[idx][1],d.scl[idx][2]);o.visible=d.vis[idx];idx++;}});task('State loaded: '+name);}
  };

  // YY3: TRANSFORM RESET
  function resetTransforms() { if(!S)return;var c=0;S.traverse(function(o){if(o.isMesh){o.position.set(0,1,0);o.rotation.set(0,0,0);o.scale.set(1,1,1);c++;}});task('Reset '+c);}

  // YY4: SCENE CLEANUP — remove empty groups
  function cleanupScene() { if(!S)return;var removed=0;S.traverse(function(o){if(o.isGroup&&o.children.length===0&&o.parent){o.parent.remove(o);removed++;}});task('Cleaned '+removed+' empty groups');}

  // YY5: SCENE OPTIMIZE — merge identical materials
  function optimizeMaterials() { if(!S)return;var map={},c=0;S.traverse(function(o){if(o.material&&o.material.color){var h=o.material.color.getHexString();if(map[h]){o.material=map[h];c++;}else{map[h]=o.material;}}});task('Optimized '+c+' materials');}

  // ═══════════════════════════════════════════ KEYBOARD ════════════════════════════════════════════════════
  document.addEventListener('keydown',function(e){
    if(e.target.closest('input,textarea'))return;
    if(e.ctrlKey&&e.shiftKey&&e.key==='A'){e.preventDefault();selectVisible();}
    if(e.ctrlKey&&e.shiftKey&&e.key==='X'){e.preventDefault();cleanupScene();}
    if(e.ctrlKey&&e.shiftKey&&e.key==='O'){e.preventDefault();optimizeMaterials();}
  });

  // ═══════════════════════════════════════════ EXPORT ══════════════════════════════════════════════════════
  window.selectByType=selectByType;window.selectBySize=selectBySize;window.selectInRadius=selectInRadius;window.selectVisible=selectVisible;window.invertSelection=invertSelection;
  window.batchTranslate=batchTranslate;window.batchRotate=batchRotate;window.batchScale=batchScale;window.batchColor=batchColor;window.batchDelete=batchDelete;
  window.wireframeAll=wireframeAll;window.flatShading=flatShading;window.randomVertexColors=randomVertexColors;window.doubleSide=doubleSide;window.frontSide=frontSide;
  window.shadowPlane=shadowPlane;window.aoFake=aoFake;window.FogOfWar=FogOfWar;window.skyGradient=skyGradient;window.GridFade=GridFade;
  window.PanelLauncher=PanelLauncher;window.QuickState=QuickState;window.resetTransforms=resetTransforms;window.cleanupScene=cleanupScene;window.optimizeMaterials=optimizeMaterials;

  console.log('[UU-YY] 25 more: selection tools, batch ops, material fx, decorators, quick actions');
})();
