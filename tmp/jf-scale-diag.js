const C = require('/root/dashboard_v3/public/jellyforge/jellyforge-core.js');
const S = require('/root/dashboard_v3/public/jellyforge/jellyforge-steer.js');
const H = require('/root/dashboard_v3/public/jellyforge/jellyforge-hud.js');
const SP = require('/root/dashboard_v3/public/jellyforge/jellyforge-spawn.js');
const SIM = require('/root/dashboard_v3/public/jellyforge/jellyforge-sim.js');

function dist(a,b){return Math.sqrt((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2);}
function makeRand(seed){var a=seed>>>0;return function(){a|=0;a=(a+0x6D2B79F5)|0;var t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
var rand = makeRand(42);
var world={wisps:[]};
function spawn(cx,cz){var f=SIM.WEIGHTS[(rand()*SIM.WEIGHTS.length)|0];var rng=SP.wispRange(f,player.radius);var r=rng[0]+rand()*(rng[1]-rng[0]);var w=C.makeWisp(f,r);var a=rand()*Math.PI*2,d=player.radius*25+6+rand()*16;w.pos={x:(cx||0)+Math.cos(a)*d,y:0,z:(cz||0)+Math.sin(a)*d};world.wisps.push(w);}
var player=C.makeJelly({radius:0.02});
for(var i=0;i<60;i++)spawn(0,0);
var ps={pos:{x:0,y:0,z:0},vel:{x:0,y:0,z:0}};
var dt=1/60, meals=0, hits=0, lastReport=0;
for(var t=0;t<180;t+=dt){
  var eatPos=null,eatD=Infinity,dodgeX=0,dodgeZ=0;
  for(var k=0;k<world.wisps.length;k++){var w=world.wisps[k];var d=dist(ps.pos,w.pos);var kind=H.edibility(player,w);
    if(kind==='eat'&&d<eatD){eatD=d;eatPos=w.pos;}
    else if(kind==='danger'&&d<3){var inv=1-d/3;dodgeX+=(ps.pos.x-w.pos.x)/Math.max(0.01,d)*inv*4;dodgeZ+=(ps.pos.z-w.pos.z)/Math.max(0.01,d)*inv*4;}}
  var pointer=eatPos?{x:eatPos.x+dodgeX,y:0,z:eatPos.z+dodgeZ}:null;
  S.steerTick(ps,pointer,dt,{maxSpeed:6});
  for(var j=world.wisps.length-1;j>=0;j--){var w2=world.wisps[j];var d=dist(ps.pos,w2.pos);var ov=(player.radius+w2.radius)*25;
    if(d<ov+1.5){if(C.canAbsorb(player,w2)){C.absorb(player,w2);if(w2.frequency==='black')hits++;world.wisps.splice(j,1);spawn(ps.pos.x,ps.pos.z);meals++;}
      else if(d<ov){C.knockback(player);ps.vel.x*=0.3;ps.vel.z*=0.3;}}}
  if(world.wisps.length<60)spawn(ps.pos.x,ps.pos.z);
  if(t-lastReport>=60){lastReport=t;
    var near=Infinity,edible=0,thorns=0,silver=0,minEdibleR=Infinity;
    for(var m=0;m<world.wisps.length;m++){var w3=world.wisps[m];var d3=dist(ps.pos,w3.pos);var k3=H.edibility(player,w3);
      if(k3==='eat'){edible++;if(d3<near)near=d3;if(w3.radius<minEdibleR)minEdibleR=w3.radius;}
      if(w3.frequency==='black')thorns++; if(w3.frequency==='silver')silver++;}
    console.log('t='+Math.round(t)+'s meals='+meals+' hits='+hits+' radius='+player.radius.toFixed(4)+' edible='+edible+' nearestEdible='+(near===Infinity?'none':near.toFixed(1))+' minEdibleR='+minEdibleR.toFixed(4)+' thorns='+thorns+' silver='+silver+' pointer='+(pointer?'set':'NULL')+' speed='+Math.sqrt(ps.vel.x**2+ps.vel.z**2).toFixed(1));
  }
}
