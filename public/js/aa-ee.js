// ═══ AA-EE: ANOTHER 25 PHASE BURST ═══
(function() {
  'use strict';
  var S = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
  var C = typeof window.activeCamera !== 'undefined' ? window.activeCamera : (typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);
  var task = function(m) { if (window.TaskBar) window.TaskBar.done(m); };

  // AA1: RANDOM MATERIAL
  function randomMat(obj) { if (obj && obj.material) { obj.material.color.setHSL(Math.random(), 0.6+Math.random()*0.4, 0.3+Math.random()*0.5); obj.material.roughness = Math.random(); obj.material.metalness = Math.random(); } }

  // AA2: FLATTEN — set all Y to 0
  function flatten() { if (!S) return; var c=0; S.traverse(function(o){if(o.isMesh){o.position.y=0;c++;}}); task('Flattened '+c+' objects'); }

  // AA3: STACK — stack objects vertically
  function stackObjects(objects, gap) { if (!objects) return; gap = gap||1.5; var y=0; objects.forEach(function(o,i){o.position.y=y;var b=new THREE.Box3().setFromObject(o);var h=b.max.y-b.min.y;y+=h+gap;}); task('Stacked '+objects.length); }

  // AA4: CIRCLE ARRAY
  function circleArray(obj, count, radius) { if (!S||!obj) return; count=count||8; radius=radius||3; for(var i=0;i<count;i++){var a=(i/count)*Math.PI*2;var c=obj.clone();c.position.x=Math.cos(a)*radius;c.position.z=Math.sin(a)*radius;c.rotation.y=a;c.name='circle_'+i;S.add(c);} task('Circle x'+count); }

  // AA5: GLOW ALL — emissive boost
  function glowAll(intensity) { if(!S)return; intensity=intensity||0.8;var c=0;S.traverse(function(o){if(o.material&&o.material.emissive){o.material.emissiveIntensity=intensity;c++;}});task('Glow x'+c+' at '+intensity); }

  // BB1: WIRE ON/OFF
  function wireToggle() { if(!S)return; if(S.overrideMaterial){S.overrideMaterial=null;task('Wire OFF');}else{S.overrideMaterial=new THREE.MeshBasicMaterial({wireframe:true,color:0x00ff88});task('Wire ON');}}

  // BB2: BOUNDING BOX — show box around object
  function boundingBox(obj, color) { if(!S||!obj)return;var box=new THREE.BoxHelper(obj,color||0x7170ff);box.name='_bbox';S.add(box);task('BBox added');return box;}

  // BB3: CENTER ALL
  function centerAll() { if(!S)return; S.traverse(function(o){if(o.isMesh)o.position.set(0,o.position.y,0);}); task('All centered');}

  // BB4: SCATTER — random in radius
  function scatter(radius) { if(!S)return; radius=radius||10;var c=0;S.traverse(function(o){if(o.isMesh){o.position.x=(Math.random()-0.5)*radius*2;o.position.z=(Math.random()-0.5)*radius*2;o.rotation.y=Math.random()*Math.PI*2;c++;}});task('Scattered '+c+' in '+radius+'m');}

  // BB5: SORT BY NAME
  function sortByName() { if(!S)return;var objs=[];S.traverse(function(o){if(o.isMesh&&o.name)objs.push(o);});objs.sort(function(a,b){return a.name.localeCompare(b.name);});objs.forEach(function(o,i){o.position.x=i*1.5;});task('Sorted '+objs.length+' by name');}

  // CC1: HIDE SELECTED
  function hideSelected() { var s=(typeof builderTransformControls!=='undefined'&&builderTransformControls.object)?builderTransformControls.object:null; if(s){s.visible=false;task('Hidden');}}

  // CC2: SHOW ALL
  function showAll() { if(!S)return;var c=0;S.traverse(function(o){if(!o.visible){o.visible=true;c++;}});task('Shown '+c);}

  // CC3: MAKE UNIQUE — ensure all names unique
  function makeUnique() { if(!S)return;var seen={},c=0;S.traverse(function(o){if(o.isMesh&&o.name){var base=o.name,n=1;while(seen[o.name]){o.name=base+'_'+n;n++;}seen[o.name]=true;c++;}});task('Unique names: '+c);}

  // CC4: CLEAR USERDATA
  function clearUserData() { if(!S)return;var c=0;S.traverse(function(o){if(o.userData){var keys=Object.keys(o.userData);if(keys.length>0){o.userData={};c++;}}});task('Cleared userData on '+c);}

  // CC5: SCENE SIZE — total bounding box
  function sceneSize() { if(!S)return;var box=new THREE.Box3().setFromObject(S);var size=box.getSize(new THREE.Vector3());var info='Size: '+size.x.toFixed(1)+' x '+size.y.toFixed(1)+' x '+size.z.toFixed(1)+'m';console.log(info);task(info);return size;}

  // DD1: CLONE SELECTED
  function cloneSelected() { var s=(typeof builderTransformControls!=='undefined'&&builderTransformControls.object)?builderTransformControls.object:null;if(s&&S){var c=s.clone();c.position.x+=1;c.name=(s.name||'obj')+'_clone';S.add(c);task('Cloned');return c;}}

  // DD2: MOVE UP/DOWN
  function moveUp(obj,d){if(obj)obj.position.y+=d||0.5;}
  function moveDown(obj,d){if(obj)obj.position.y-=d||0.5;}

  // DD3: RANDOM ROTATION
  function randomRot(obj){if(obj){obj.rotation.set(Math.random()*Math.PI*2,Math.random()*Math.PI*2,Math.random()*Math.PI*2);}}

  // DD4: RESET POSITION
  function resetPos(obj){if(obj)obj.position.set(0,1,0);}

  // DD5: HIGHLIGHT ALL — brief flash all objects
  function highlightAll(){if(!S)return;var b=[];S.traverse(function(o){if(o.isMesh&&o.material&&o.material.emissive){b.push({obj:o,hex:o.material.emissive.getHex(),i:o.material.emissiveIntensity});o.material.emissive.setHex(0xffffff);o.material.emissiveIntensity=1;}});setTimeout(function(){b.forEach(function(x){x.obj.material.emissive.setHex(x.hex);x.obj.material.emissiveIntensity=x.i;});},800);task('Highlight flash');}

  // EE1: OBJECT COUNT
  function objCount(){if(!S)return 0;var c=0;S.traverse(function(o){if(o.isMesh)c++;});return c;}

  // EE2: LARGEST OBJECT
  function largestObj(){if(!S)return null;var max=null,maxVol=0;S.traverse(function(o){if(o.isMesh){var b=new THREE.Box3().setFromObject(o);var s=b.getSize(new THREE.Vector3());var v=s.x*s.y*s.z;if(v>maxVol){max=o;maxVol=v;}}});return max;}

  // EE3: SMALLEST OBJECT
  function smallestObj(){if(!S)return null;var min=null,minVol=Infinity;S.traverse(function(o){if(o.isMesh){var b=new THREE.Box3().setFromObject(o);var s=b.getSize(new THREE.Vector3());var v=s.x*s.y*s.z;if(v<minVol&&v>0){min=o;minVol=v;}}});return min;}

  // EE4: AVG HEIGHT
  function avgHeight(){if(!S)return 0;var sum=0,c=0;S.traverse(function(o){if(o.isMesh){sum+=o.position.y;c++;}});return c>0?sum/c:0;}

  // EE5: AUDIT — full scene report
  function sceneAudit(){if(!S)return;var r={mesh:0,light:0,group:0,sprite:0,unnamed:0,totalTris:0};S.traverse(function(o){if(o.isMesh){r.mesh++;if(!o.name)r.unnamed++;if(o.geometry&&o.geometry.index)r.totalTris+=o.geometry.index.count/3;}if(o.isLight)r.light++;if(o.isGroup)r.group++;if(o.isSprite)r.sprite++;});r.totalTris=Math.round(r.totalTris);console.log('AUDIT:',JSON.stringify(r));task('Audit: '+r.mesh+'m '+r.light+'l '+Math.round(r.totalTris)+'tris');return r;}

  // ═══════════════════════════════════════════ EXPORT ══════════════════════════════════════════════════════
  window.randomMat=randomMat; window.flatten=flatten; window.stackObjects=stackObjects;
  window.circleArray=circleArray; window.glowAll=glowAll; window.wireToggle=wireToggle;
  window.boundingBox=boundingBox; window.centerAll=centerAll; window.scatter=scatter;
  window.sortByName=sortByName; window.hideSelected=hideSelected; window.showAll=showAll;
  window.makeUnique=makeUnique; window.clearUserData=clearUserData; window.sceneSize=sceneSize;
  window.cloneSelected=cloneSelected; window.moveUp=moveUp; window.moveDown=moveDown;
  window.randomRot=randomRot; window.resetPos=resetPos; window.highlightAll=highlightAll;
  window.objCount=objCount; window.largestObj=largestObj; window.smallestObj=smallestObj;
  window.avgHeight=avgHeight; window.sceneAudit=sceneAudit;

  console.log('[AA-EE] 25 more phases loaded');
  console.log('  sceneAudit() · scatter() · flatten() · glowAll() · wireToggle() · circleArray() · stackObjects()');
})();
