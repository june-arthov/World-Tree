// ═══ JJJ-NNN: 25 MORE ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// JJJ: Color harmony
window.analogous=function(hue){if(!S)return;hue=hue||0.6;var i=0;S.traverse(function(o){if(o.material&&o.material.color){o.material.color.setHSL((hue+(i%3)*0.05)%1,0.7,0.5);i++;}});task('Analogous');};
window.complementary=function(){if(!S)return;var i=0;S.traverse(function(o){if(o.material&&o.material.color){var h;o.material.color.getHSL({h:h});o.material.color.setHSL((h+0.5)%1,0.7,0.5);i++;}});task('Complementary');};
window.triadic=function(){if(!S)return;var i=0;S.traverse(function(o){if(o.material&&o.material.color){o.material.color.setHSL(((i%3)/3),0.7,0.5);i++;}});task('Triadic');};
window.greyscale=function(){if(!S)return;S.traverse(function(o){if(o.material&&o.material.color){var g=(o.material.color.r+o.material.color.g+o.material.color.b)/3;o.material.color.setRGB(g,g,g);}});task('Grey');};
window.heatmap=function(){if(!S)return;S.traverse(function(o){if(o.material&&o.material.color){var t=(o.position.y+5)/10;t=Math.max(0,Math.min(1,t));o.material.color.setHSL(0.66-t*0.66,1,0.5);}});task('Heatmap');};

// KKK: Terrain tools
window.raiseTerrain=function(amount){if(!S)return;amount=amount||0.5;S.traverse(function(o){if(o.isMesh&&o.name.includes('terrain')){o.geometry.attributes.position.array.forEach(function(v,i){if(i%3===1)o.geometry.attributes.position.array[i]+=(Math.random()-0.5)*amount;});o.geometry.attributes.position.needsUpdate=true;o.geometry.computeVertexNormals();}});task('Terrain raised');};
window.flattenTerrain=function(){if(!S)return;S.traverse(function(o){if(o.isMesh&&o.geometry&&o.geometry.attributes&&o.geometry.attributes.position){var p=o.geometry.attributes.position;for(var i=1;i<p.count*3;i+=3)p.array[i]=0;p.needsUpdate=true;o.geometry.computeVertexNormals();}});};
window.createTerrain=function(size,segments,height){if(!S||typeof THREE==='undefined')return;size=size||20;segments=segments||64;height=height||3;var g=new THREE.PlaneGeometry(size,size,segments,segments);g.rotateX(-Math.PI/2);var p=g.attributes.position;for(var i=0;i<p.count;i++){var x=p.getX(i),y=p.getY(i);p.setZ(i,(Math.sin(x*0.5)*Math.cos(y*0.5)+Math.sin(x*0.2+y*0.3))*height);}g.computeVertexNormals();var m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:'#55bb77',roughness:1,flatShading:true}));m.name='terrain_'+Date.now();S.add(m);task('Terrain created');return m;};
window.waterPlane=function(size,y){if(!S||typeof THREE==='undefined')return;size=size||30;y=y||0.5;var g=new THREE.PlaneGeometry(size,size);var m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:'#4488ff',transparent:true,opacity:0.6,roughness:0.1,metalness:0.3}));m.rotation.x=-Math.PI/2;m.position.y=y;m.name='water_'+Date.now();S.add(m);task('Water added');return m;};
window.scatterOnTerrain=function(obj,count){if(!S||!obj)return;count=count||20;for(var i=0;i<count;i++){var c=obj.clone();c.position.set((Math.random()-0.5)*20,0.5,(Math.random()-0.5)*20);c.rotation.y=Math.random()*Math.PI*2;c.name=(obj.name||'obj')+'_scatter_'+i;S.add(c);}task('Scattered x'+count);};

// LLL: Timeline snapshot
window.timelineSnap=function(){if(!S)return[];var s=[];S.traverse(function(o){if(o.isMesh)s.push({n:o.name,p:[o.position.x,o.position.y,o.position.z],r:[o.rotation.x,o.rotation.y,o.rotation.z],s:[o.scale.x,o.scale.y,o.scale.z]});});return s;};
window.timelineRestore=function(snap){if(!S||!snap)return;var i=0;S.traverse(function(o){if(o.isMesh&&i<snap.length){var t=snap[i];o.position.set(t.p[0],t.p[1],t.p[2]);o.rotation.set(t.r[0],t.r[1],t.r[2]);o.scale.set(t.s[0],t.s[1],t.s[2]);i++;}});task('Restored');};
var _history=[];window.timelinePush=function(){_history.push(window.timelineSnap());if(_history.length>30)_history.shift();task('Frame '+_history.length);};
window.timelinePop=function(){if(_history.length>0){window.timelineRestore(_history.pop());task('Undid');}};
window.timelineLength=function(){return _history.length;};

// MMM: Selection management
var _sel=[];
window.sel=function(){return _sel;};
window.selAdd=function(o){if(_sel.indexOf(o)<0){_sel.push(o);if(window.SelectHL)window.SelectHL.highlight(o);}};
window.selClear=function(){_sel.forEach(function(o){if(window.SelectHL)window.SelectHL.clear(o);});_sel=[];};
window.selAll=function(){if(!S)return;window.selClear();S.traverse(function(o){if(o.isMesh)window.selAdd(o);});task('Selected all');};
window.selNone=function(){window.selClear();};

// NNN: Physics presets
window.physicsOn=function(){if(window.Gravity)window.Gravity.start();if(window.Bounce)window.Bounce.start();task('Physics ON');};
window.physicsOff=function(){if(window.Gravity)window.Gravity.stop();if(window.Bounce)window.Bounce.stop();task('Physics OFF');};
window.physicsExplode=function(){if(window.explodeForce)window.explodeForce(new THREE.Vector3(0,5,0),5);if(window.Gravity)window.Gravity.start();};
window.physicsImplode=function(){if(window.Vortex)window.Vortex.start(0,5,0);};
window.physicsReset=function(){if(window.Gravity)window.Gravity.stop();if(window.Vortex)window.Vortex.stop();if(window.Bounce)window.Bounce.stop();if(window.Repeller)window.Repeller.stop();task('Physics reset');};

// Export
console.log('[JJJ-NNN] 25 more: colors, terrain, timeline, selection, physics presets');
})();
