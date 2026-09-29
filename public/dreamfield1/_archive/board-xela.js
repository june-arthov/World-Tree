(function(){
  let xelaShip=null;
  function findXELA(){
    return new Promise((resolve,reject)=>{
      const t=setInterval(()=>{if(window.__xelaShip){clearInterval(t);resolve(window.__xelaShip);}},250);
    });
  }
  async function boardIntoXELA(){
    try{const ship=await findXELA(); if(!ship) throw'XELA not found';xelaShip=ship;const intro=ship.interiors&&ship.interiors[0];const target=intro?intro.objects[0].position:ship.position;if(window.camera){camera.position.copy(target).add(new THREE.Vector3(0,2,-5));camera.lookAt(ship.position);}let btn=document.getElementById('btn-board-xela');if(!btn){btn=document.createElement('button');btn.id='btn-board-xela';btn.className='big';btn.textContent='🛸 Board XELA';btn.style.position='fixed';btn.style.bottom='64px';btn.style.right='32px';btn.style.zIndex='99999';btn.style.background='#ff45b1';btn.style.color='#fff';btn.style.borderRadius='8px';btn.style.padding='8px 12px';btn.style.fontSize='14px';btn.onclick=()=>boardIntoXELA();document.body.appendChild(btn);}document.body.dataset.insideXELA='true';document.querySelector('#hud').classList.add('inside-xela');}
    catch(e){console.warn('Board XELA failed',e);}
  }
  if(window.location.search.includes('board=1')){boardIntoXELA();}
  window.boardIntoXELA=boardIntoXELA;
})();