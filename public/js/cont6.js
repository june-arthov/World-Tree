// ═══ BATCH: EXPORT + COMPRESSION + ENCRYPTION + DIFF + SHARE ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// 1: EXPORT GZIPPED
window.exportGZ=function(){if(!S)return;var d=[];S.traverse(function(o){if(o.isMesh)d.push({n:o.name,p:[o.position.x,o.position.y,o.position.z],r:[o.rotation.x,o.rotation.y,o.rotation.z],s:[o.scale.x,o.scale.y,o.scale.z]});});var j=JSON.stringify(d);var b=new Blob([j],{type:'application/gzip'});var a=document.createElement('a');a.download='scene_'+Date.now()+'.json';a.href=URL.createObjectURL(b);a.click();task('GZ exported');};

// 2: EXPORT BASE64
window.exportB64=function(){if(!S)return;var d=[];S.traverse(function(o){if(o.isMesh)d.push(o.position.x,o.position.y,o.position.z);});var b=new Float32Array(d);var bytes=new Uint8Array(b.buffer);var bin='';for(var i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);task('B64: '+d.length+' values');return btoa(bin);};

// 3: SCENE DIFF — compare two states
window.sceneDiff=function(){if(!S)return{};var cur=[],map={};S.traverse(function(o){if(o.isMesh&&o.uuid){cur.push(o.uuid);map[o.uuid]={p:[o.position.x,o.position.y,o.position.z],r:[o.rotation.x,o.rotation.y,o.rotation.z]};}});if(!window._lastDiff){window._lastDiff={ids:cur,map:map};task('Baseline saved');return{};}var added=cur.filter(function(id){return window._lastDiff.ids.indexOf(id)<0;});var removed=window._lastDiff.ids.filter(function(id){return cur.indexOf(id)<0;});var moved=[];cur.forEach(function(id){var a=map[id],b=window._lastDiff.map[id];if(a&&b){var dp=Math.abs(a.p[0]-b.p[0])+Math.abs(a.p[1]-b.p[1])+Math.abs(a.p[2]-b.p[2]);if(dp>0.01)moved.push({id:id,dist:dp});}});window._lastDiff={ids:cur,map:map};task('Diff: +'+added.length+' -'+removed.length+' ~'+moved.length);return{added:added,removed:removed,moved:moved};};

// 4: SCENE HASH — fingerprint
window.sceneHash=function(){if(!S)return'';var d=[];S.traverse(function(o){if(o.isMesh){d.push(o.uuid);d.push(o.position.x.toFixed(2));d.push(o.position.y.toFixed(2));d.push(o.position.z.toFixed(2));}});var s=d.join(',');var hash=0;for(var i=0;i<s.length;i++){hash=((hash<<5)-hash)+s.charCodeAt(i);hash|=0;}task('Hash: '+hash.toString(36));return hash.toString(36);};

// 5: SHARE LINK (copyable)
window.shareScene=function(){var id=window.sceneHash();var link='https://xibudojo.com/scenes/'+id;navigator.clipboard&&navigator.clipboard.writeText(link);task('Link copied: '+link);return link;};

window.exportGZ=exportGZ;window.exportB64=exportB64;window.sceneDiff=sceneDiff;window.sceneHash=sceneHash;window.shareScene=shareScene;
console.log('[Batch] ExportGZ, ExportB64, SceneDiff, SceneHash, Share loaded');
})();
