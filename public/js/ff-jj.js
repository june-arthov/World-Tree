// ═══ FF-JJ: 25 MORE — TRANSFORM + MATERIAL + SCENE UTILS ═══
(function() {
  'use strict';
  var S = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
  var C = typeof window.activeCamera !== 'undefined' ? window.activeCamera : (typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);
  var task = function(m) { if (window.TaskBar) window.TaskBar.done(m); };

  // FF1: STRETCH X/Y/Z
  function stretch(obj, axis, factor) { if(obj){ axis=axis||'y'; factor=factor||2; if(axis==='x')obj.scale.x*=factor;if(axis==='y')obj.scale.y*=factor;if(axis==='z')obj.scale.z*=factor; } task('Stretched '+axis+' x'+factor); }
  
  // FF2: SQUASH — make flat
  function squash(obj) { if(obj){ obj.scale.y=0.2; obj.scale.x=1.8; obj.scale.z=1.8; } task('Squashed'); }

  // FF3: TAPER — scale decreases with height
  function taper(obj) { if(obj){ var b=new THREE.Box3().setFromObject(obj); var h=b.max.y-b.min.y; if(h>0){ var s=Math.max(0.1,(b.max.y-obj.position.y)/h); obj.scale.x=s; obj.scale.z=s; } } }

  // FF4: SHEAR — skew
  function shearX(obj, amount) { if(obj){ obj.rotation.z=amount||0.3; } }

  // FF5: NOISE DISPLACE — random vertex displacement
  function noiseDisplace(obj, strength) {
    if(!obj||!obj.geometry||!obj.geometry.attributes||!obj.geometry.attributes.position) return;
    strength=strength||0.2; var pos=obj.geometry.attributes.position;
    for(var i=0;i<pos.count;i++){ pos.setX(i,pos.getX(i)+(Math.random()-0.5)*strength); pos.setY(i,pos.getY(i)+(Math.random()-0.5)*strength); pos.setZ(i,pos.getZ(i)+(Math.random()-0.5)*strength); }
    pos.needsUpdate=true; obj.geometry.computeVertexNormals(); task('Noise displaced');
  }

  // GG1: METALIZE — set metallic
  function metalize(obj, amount) { if(obj&&obj.material){obj.material.metalness=amount||0.8;obj.material.roughness=0.2;} }

  // GG2: ROUGHEN — increase roughness
  function roughen(obj) { if(obj&&obj.material){obj.material.roughness=0.9;obj.material.metalness=0;} }

  // GG3: OPACIFY — set opacity
  function opacify(obj, val) { if(obj&&obj.material){obj.material.transparent=true;obj.material.opacity=val||0.5;} }

  // GG4: EMISSIFY — make glow
  function emissify(obj, color, intensity) { if(obj&&obj.material){obj.material.emissive=new THREE.Color(color||'#7170ff');obj.material.emissiveIntensity=intensity||0.8;} }

  // GG5: RESET MATERIAL
  function resetMaterial(obj) { if(obj&&obj.material){obj.material.color.set('#ffffff');obj.material.roughness=0.5;obj.material.metalness=0;obj.material.emissive&&obj.material.emissive.set('#000000');obj.material.emissiveIntensity=0;obj.material.opacity=1;obj.material.transparent=false;}task('Material reset');}

  // HH1: GROUP BY COLOR
  function groupByColor() { if(!S)return; var groups={}; S.traverse(function(o){if(o.isMesh&&o.material&&o.material.color){var h='#'+o.material.color.getHexString();if(!groups[h])groups[h]=[];groups[h].push(o);}});task('Groups: '+Object.keys(groups).length+' colors');return groups;}

  // HH2: SELECT BY COLOR
  function selectByColor(hex) { if(!S)return[]; var r=[]; S.traverse(function(o){if(o.isMesh&&o.material&&o.material.color&&o.material.color.getHexString()===hex.replace('#',''))r.push(o);});task('Found '+r.length+' matching #'+hex);return r;}

  // HH3: INVERT COLORS
  function invertColors() { if(!S)return;var c=0;S.traverse(function(o){if(o.material&&o.material.color){o.material.color.setRGB(1-o.material.color.r,1-o.material.color.g,1-o.material.color.b);c++;}});task('Inverted '+c);}

  // HH4: SATURATE
  function saturate(amount) { if(!S)return;amount=amount||1.5;var c=0;S.traverse(function(o){if(o.material&&o.material.color){var hsl={};o.material.color.getHSL(hsl);o.material.color.setHSL(hsl.h,Math.min(1,hsl.s*amount),hsl.l);c++;}});task('Saturated '+c);}

  // HH5: DESATURATE
  function desaturate() { if(!S)return;var c=0;S.traverse(function(o){if(o.material&&o.material.color){var hsl={};o.material.color.getHSL(hsl);o.material.color.setHSL(hsl.h,0,hsl.l);c++;}});task('Desaturated '+c);}

  // II1: EXPORT SCENE JSON
  function exportSceneJSON() {
    if(!S)return; var data={objects:[]};
    S.traverse(function(o){if(o.isMesh){data.objects.push({name:o.name,type:'mesh',pos:[o.position.x,o.position.y,o.position.z],rot:[o.rotation.x,o.rotation.y,o.rotation.z],scl:[o.scale.x,o.scale.y,o.scale.z],color:o.material&&o.material.color?'#'+o.material.color.getHexString():''});}});
    var blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='scene_'+Date.now()+'.json';a.click();
    task('Exported JSON');
  }

  // II2: IMPORT SCENE JSON
  function importSceneJSON(json) {
    if(!S)return; var data=typeof json==='string'?JSON.parse(json):json;
    data.objects.forEach(function(d){
      var geo=new THREE.BoxGeometry(1,1,1); var mat=new THREE.MeshStandardMaterial({color:d.color||'#ffffff'});
      var m=new THREE.Mesh(geo,mat); m.name=d.name||'imported'; m.position.set(d.pos[0],d.pos[1],d.pos[2]);
      m.rotation.set(d.rot[0],d.rot[1],d.rot[2]); m.scale.set(d.scl[0],d.scl[1],d.scl[2]); S.add(m);
    });
    task('Imported '+data.objects.length+' objects');
  }

  // II3: COPY TO CLIPBOARD
  function copySceneData() { var d=exportSceneJSON(); navigator.clipboard&&navigator.clipboard.writeText(JSON.stringify(d)); task('Copied'); }

  // II4: MERGE MESHES — combine all into one
  function mergeAll() {
    if(!S||typeof THREE==='undefined'||!THREE.BufferGeometryUtils)return;
    var geos=[]; S.traverse(function(o){if(o.isMesh&&o.geometry){var g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);geos.push(g);}});
    if(geos.length===0)return; var merged=THREE.BufferGeometryUtils.mergeBufferGeometries(geos);
    var m=new THREE.Mesh(merged,new THREE.MeshStandardMaterial({color:'#ffffff'})); m.name='Merged';
    // Clear and add
    while(S.children.length>0)S.remove(S.children[0]); S.add(m); task('Merged '+geos.length+' meshes');
  }

  // II5: SEPARATE — split merged mesh (placeholder)
  function separate() { task('Separation needs per-face grouping — use undo instead'); }

  // JJ1: TIME OF DAY — set scene lighting for time
  function timeOfDay(hour) {
    if(!S)return; hour=hour||12;
    var sunrise={ambient:0.2,dir:0.4,color:'#ff8844',pos:[5,8,5]};
    var noon={ambient:0.5,dir:0.9,color:'#ffffff',pos:[0,20,0]};
    var sunset={ambient:0.2,dir:0.5,color:'#ff4400',pos:[-5,5,5]};
    var night={ambient:0.05,dir:0.1,color:'#2244ff',pos:[0,5,0]};
    var cfg=hour<7?night:hour<10?sunrise:hour<17?noon:hour<20?sunset:night;
    var al=null,dl=null;S.traverse(function(o){if(o.isAmbientLight&&!al)al=o;if(o.isDirectionalLight&&!dl)dl=o;});
    if(al){al.intensity=cfg.ambient;} else{al=new THREE.AmbientLight('#ffffff',cfg.ambient);S.add(al);}
    if(dl){dl.intensity=cfg.dir;dl.color.set(cfg.color);dl.position.set(cfg.pos[0],cfg.pos[1],cfg.pos[2]);} else{dl=new THREE.DirectionalLight(cfg.color,cfg.dir);dl.position.set(cfg.pos[0],cfg.pos[1],cfg.pos[2]);S.add(dl);}
    task('Time: '+hour+':00');
  }

  // JJ2: SHADOW MAP SIZE
  function shadowMapSize(size) { if(typeof builderRenderer!=='undefined'&&builderRenderer.shadowMap){builderRenderer.shadowMap.mapSize.set(size||1024,size||1024);task('Shadow map: '+size);}}

  // JJ3: PIXEL RATIO
  function pixelRatio(r) { if(typeof builderRenderer!=='undefined'){builderRenderer.setPixelRatio(r||1);task('Pixel ratio: '+r);}}

  // JJ4: OUTPUT ENCODING
  function outputEncoding(e) { if(typeof builderRenderer!=='undefined'){builderRenderer.outputEncoding=e||THREE.sRGBEncoding;}}

  // JJ5: SCENE BACKGROUND
  function setBG(hex) { if(S){S.background=new THREE.Color(hex||'#000000');task('BG: '+hex);}}

  // ═══════════════════════════════════════════ EXPORT ══════════════════════════════════════════════════════
  window.stretch=stretch; window.squash=squash; window.taper=taper; window.shearX=shearX; window.noiseDisplace=noiseDisplace;
  window.metalize=metalize; window.roughen=roughen; window.opacify=opacify; window.emissify=emissify; window.resetMaterial=resetMaterial;
  window.groupByColor=groupByColor; window.selectByColor=selectByColor; window.invertColors=invertColors; window.saturate=saturate; window.desaturate=desaturate;
  window.exportSceneJSON=exportSceneJSON; window.importSceneJSON=importSceneJSON; window.copySceneData=copySceneData; window.mergeAll=mergeAll; window.separate=separate;
  window.timeOfDay=timeOfDay; window.shadowMapSize=shadowMapSize; window.pixelRatio=pixelRatio; window.outputEncoding=outputEncoding; window.setBG=setBG;

  console.log('[FF-JJ] 25 more phases loaded — transform, material, scene, renderer utils');
  console.log('  stretch/squash/taper · metalize/emissify · invertColors · timeOfDay() · setBG() · exportSceneJSON()');
})();
