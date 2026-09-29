// public/devterm4/devterm4.js
// Revised to import the gauss-splat helper and compute a demo 4‑D kernel.
(function(){
  var SCAPE='devterm4';
  function ready(fn){ if(document.readyState!='loading') fn(); else document.addEventListener('DOMContentLoaded',fn); }
  ready(function(){
    var term=document.getElementById('term-if');
    if(term) term.src='/devterm/'; // use existing devterm3 session
    var tools=document.getElementById('tools');
    if(tools){
      // demo button
      var btn=document.createElement('button');
      btn.id='demo-gauss';btn.className='big';btn.textContent='🚀 4‑D Gaussian Demo';
      tools.insertBefore(btn,tools.firstChild);
      btn.onclick=function(){
        var wt=Identikey.hasKey();
        if(!wt){alert('forge a key first');return;}
        var {generateGaussianKernel}=window.GaussSplat||{};
        if(!generateGaussianKernel){alert('demo not loaded');return;}
        var k=generateGaussianKernel(5,[30,30,1,1],[15,15,0,0]);
        var sum=0;for(var i=0;i<k.length;i++) sum+=k[i];
        alert('gaussian sum='+sum.toFixed(2));
      };

      // Merlin sign‑in button
      var mBtn=document.createElement('button');
      mBtn.id='merlin-signin';mBtn.className='big';mBtn.textContent='🔑 Merlin Sign‑in';
      tools.insertBefore(mBtn, tools.firstChild);
      mBtn.onclick=function(){
        window.open('/merlin/auth','merlin-oauth','width=480,height=640,scrollbars=yes');
      };
    }
  });
})();