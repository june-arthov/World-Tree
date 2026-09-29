// This file only used when running a quick test in a browser console to locate the helm panel
// It will search the DOM for elements containing the Helm's unique marker and log a readable path.
(function(){
  function describe(el){
    var path=[];
    while(el && el.nodeType===1){
      var tag=el.nodeName.toLowerCase();
      var s=el.id?('#'+el.id):'';
      var cl=el.className?('.'+el.className.replace(/\s+/g,'.')):'';
      path.unshift(tag+s+cl);
      el=el.parentNode;
    }
    return path.join(' > ');
  }
  var search=Array.from(document.querySelectorAll('*')).find(e=>{return e.innerText.includes('🜨')} );
  console.log(search?describe(search):'Helm panel not found');
})();