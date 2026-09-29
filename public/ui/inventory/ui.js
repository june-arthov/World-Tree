// public/ui/inventory/ui.js – simple drag‑and‑drop modal
(function(){
  // create modal structure
  const modal=document.createElement('div'); modal.id='inv-modal'; modal.style.cssText='position:fixed; inset:10%; background:#111; border:1px solid #333; border-radius:10px; z-index:10000; display:none; flex-direction:column;';
  const header=document.createElement('div'); header.style.cssText='display:flex; align-items:center; padding:12px 16px; background:#222; border-bottom:1px solid #444;'; header.innerHTML='<h3 style="flex:1;margin:0;color:#fff">Share Your Media</h3><button id="inv-close" style="background:none;border:none;color:#bbb;font-size:18px">✕</button>';
  const body=document.createElement('div'); body.style.cssText='flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center;';
  const drag=document.createElement('div'); drag.id='inv-drag'; drag.style.cssText='width:80%;height:200px;border:2px dashed #666;border-radius:6px;color:#777;text-align:center;line-height:200px;font-size:18px;cursor:pointer;'; drag.textContent='Drag & drop Files or Click to Select';
  const fileInput=document.createElement('input'); fileInput.type='file'; fileInput.multiple=true; fileInput.style.display='none';
  const list=document.createElement('ul'); list.style.cssText='margin:10px;padding:0;list-style:none;width:80%;max-height:200px;overflow:auto;';
  body.appendChild(drag); body.appendChild(fileInput); body.appendChild(list);
  modal.appendChild(header); modal.appendChild(body); document.body.appendChild(modal);

  // actions
  function open(){ modal.style.display='flex'; }
  function close(){ modal.style.display='none'; list.innerHTML=''; }
  document.getElementById('inv-close').onclick=close;
  drag.onclick=()=>fileInput.click();

  function processFiles(files){
    const form=new FormData();
    Array.from(files).forEach((f,i)=>{ form.append(`file`,f); form.append('title',f.name); form.append('type',f.type); form.append('tags',`uploaded-${i}`); });
    fetch('/api/inventory', { method:'POST', body:form })
      .then(r=>r.json()).then(r=>{ console.log('uploaded',r); list.innerHTML+=`<li>${r.url}</li>`; });
  }

  drag.addEventListener('dragover',e=>{e.preventDefault(); drag.style.borderColor='#999';});
  drag.addEventListener('dragleave',e=>{e.preventDefault(); drag.style.borderColor='#666';});
  drag.addEventListener('drop', e=>{ e.preventDefault(); drag.style.borderColor='#666'; processFiles(e.dataTransfer.files); });
  fileInput.addEventListener('change',e=>{processFiles(e.target.files);} );

  // Expose open method
  window.showInventoryUpload = open;
})();
