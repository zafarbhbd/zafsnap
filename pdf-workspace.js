/* ZafSnap PDF & Image workspace. All file processing stays in the browser. */
(() => {
  const $ = id => document.getElementById(id);
  const modal = $('pdfWorkspace');
  if (!modal) return;
  let mergeItems = [], imageItems = [], splitPageCount = 0, dragState = null;
  const status = message => { $('pdfWorkspaceStatus').textContent = message || ''; };
  const show = (panel, title, subtitle) => {
    document.querySelectorAll('.pdf-tool-panel').forEach(x => x.classList.add('hidden'));
    $(panel).classList.remove('hidden'); $('pdfWorkspaceTitle').textContent = title;
    $('pdfWorkspaceSubtitle').textContent = subtitle; status(''); modal.classList.remove('hidden');
  };
  const download = (blob, name) => {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  };
  const safeName = name => name.replace(/[\\/:*?"<>|]+/g, '_').replace(/\.pdf$/i, '');
  const formatSize = n => n < 1024*1024 ? `${(n/1024).toFixed(0)} KB` : `${(n/1024/1024).toFixed(1)} MB`;
  function setupQueue(listId, items, onChange) {
    const list = $(listId); list.innerHTML = '';
    items.forEach((item, index) => {
      const li = document.createElement('li'); li.draggable = true; li.dataset.index = index;
      const grip = document.createElement('span'); grip.className = 'drag-grip'; grip.textContent = '⠿'; grip.title = 'Drag to reorder';
      const name = document.createElement('span'); name.className = 'queue-name'; name.textContent = item.name;
      const meta = document.createElement('span'); meta.className = 'queue-meta'; meta.textContent = formatSize(item.size);
      name.append(meta);
      const up = document.createElement('button'); up.className = 'ghost'; up.textContent = '↑'; up.title = 'Move up'; up.disabled = index === 0;
      const down = document.createElement('button'); down.className = 'ghost'; down.textContent = '↓'; down.title = 'Move down'; down.disabled = index === items.length-1;
      const remove = document.createElement('button'); remove.className = 'danger'; remove.textContent = '×'; remove.title = 'Remove';
      up.onclick = () => move(index, index-1); down.onclick = () => move(index, index+1);
      remove.onclick = () => { items.splice(index,1); onChange(); };
      li.append(grip,name,up,down,remove);
      li.addEventListener('dragstart', e => { dragState = {listId, from:index}; li.classList.add('dragging'); e.dataTransfer.effectAllowed='move'; });
      li.addEventListener('dragend', () => { li.classList.remove('dragging'); dragState=null; });
      li.addEventListener('dragover', e => { if (dragState?.listId === listId) e.preventDefault(); });
      li.addEventListener('drop', e => { e.preventDefault(); if (dragState?.listId === listId) { move(dragState.from,index); dragState=null; } });
      list.append(li);
    });
    function move(from,to) { if(to<0||to>=items.length||from===to)return; const [v]=items.splice(from,1);items.splice(to,0,v);onChange(); }
  }
  function renderMerge(){ setupQueue('mergeQueue',mergeItems,renderMerge); $('mergeRun').disabled=mergeItems.length<2; }
  function renderImages(){ setupQueue('imageQueue',imageItems,renderImages); $('imagesMakePdf').disabled=!imageItems.length; $('imagesDownloadZip').disabled=!imageItems.length; $('imagesDownloadEach').disabled=!imageItems.length; }
  $('closePdfWorkspace').onclick=()=>modal.classList.add('hidden');
  modal.addEventListener('click',e=>{if(e.target===modal)modal.classList.add('hidden');});

  $('mergePdf').onclick=()=>show('pdfMergePanel','Merge PDF files','Add PDFs, arrange their order, then combine them.');
  $('mergeFiles').onchange=e=>{const incoming=[...e.target.files].filter(f=>f.type==='application/pdf'||f.name.toLowerCase().endsWith('.pdf'));mergeItems.push(...incoming);renderMerge();e.target.value='';status(`${mergeItems.length} PDF file(s) in the merge list.`);};
  $('mergeRun').onclick=async()=>{if(mergeItems.length<2)return;try{$('mergeRun').disabled=true;status('Combining PDFs…');const merged=await ZafSnapPDF.merge(mergeItems);download(merged,'zafsnap-merged.pdf');status('PDFs merged in the displayed order.');}catch(e){status(`Could not merge PDFs: ${e.message}`);}finally{$('mergeRun').disabled=mergeItems.length<2;}};

  $('splitPdf').onclick=()=>show('pdfSplitPanel','Split PDF','Enter one or more page ranges. Each range becomes a separate PDF.');
  $('splitFile').onchange=async e=>{const f=e.target.files[0];splitPageCount=0;$('splitRun').disabled=true;$('splitPageCount').textContent='Reading PDF…';if(!f)return;try{const doc=await PDFLib.PDFDocument.load(await f.arrayBuffer());splitPageCount=doc.getPageCount();$('splitPageCount').textContent=`This PDF contains ${splitPageCount} pages.`;$('splitRun').disabled=false;status('');}catch(err){$('splitPageCount').textContent='Could not read this PDF. It may be encrypted or damaged.';status(err.message);}};
  function parseRanges(input,count){const parts=input.split(',').map(x=>x.trim()).filter(Boolean);if(!parts.length)throw Error('Enter at least one page range.');const ranges=[],used=new Set();for(const part of parts){const m=part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);if(!m)throw Error(`Invalid range: ${part}`);const start=Number(m[1]),end=Number(m[2]||m[1]);if(start<1||end<start||end>count)throw Error(`Range ${part} is outside the valid page range 1-${count}.`);for(let p=start;p<=end;p++){if(used.has(p))throw Error(`Page ${p} appears in more than one range.`);used.add(p);}ranges.push({start,end});}return {ranges,used};}
  $('splitRun').onclick=async()=>{const file=$('splitFile').files[0];if(!file)return;try{$('splitRun').disabled=true;const {PDFDocument}=PDFLib,src=await PDFDocument.load(await file.arrayBuffer()),{ranges,used}=parseRanges($('splitRanges').value,src.getPageCount()),zip=new JSZip();status('Creating split PDF files…');for(let i=0;i<ranges.length;i++){const r=ranges[i],out=await PDFDocument.create(),indices=Array.from({length:r.end-r.start+1},(_,k)=>r.start-1+k),copied=await out.copyPages(src,indices);copied.forEach(p=>out.addPage(p));zip.file(`${safeName(file.name)}_pages_${r.start}-${r.end}.pdf`,await out.save());}if($('splitCombineRanges').checked){const combined=await PDFDocument.create();for(const r of ranges){const copied=await combined.copyPages(src,Array.from({length:r.end-r.start+1},(_,k)=>r.start-1+k));copied.forEach(p=>combined.addPage(p));}zip.file(`${safeName(file.name)}_combined_selected_ranges.pdf`,await combined.save());}if($('splitKeepRest').checked){const rest=Array.from({length:src.getPageCount()},(_,i)=>i).filter(i=>!used.has(i+1));if(rest.length){const out=await PDFDocument.create(),copied=await out.copyPages(src,rest);copied.forEach(p=>out.addPage(p));zip.file(`${safeName(file.name)}_remaining_pages.pdf`,await out.save());}}const blob=await zip.generateAsync({type:'blob'});download(blob,`${safeName(file.name)}_split.zip`);status(`${ranges.length} range(s) exported in a ZIP file${$('splitCombineRanges').checked?' with a combined PDF':''}.`);}catch(e){status(`Split failed: ${e.message}`);}finally{$('splitRun').disabled=!splitPageCount;}};

  $('imagesToPdf').onclick=()=>show('imagesPanel','Images to PDF','Add images and arrange the order before creating your PDF.');
  $('imagesToGallery').onclick=()=>show('imagesPanel','Save images','Add images, arrange them, then download separately or as a ZIP.');
  $('imageFiles').onchange=e=>{const incoming=[...e.target.files].filter(f=>f.type.startsWith('image/'));imageItems.push(...incoming);renderImages();e.target.value='';status(`${imageItems.length} image(s) selected.`);};
  $('imagesMakePdf').onclick=async()=>{if(!imageItems.length)return;try{$('imagesMakePdf').disabled=true;status('Creating PDF…');const data=[];for(const f of imageItems){const type=f.type==='image/png'?'image/png':'image/jpeg';let blob=f;if(type==='image/jpeg'&&f.type!=='image/jpeg'){const bmp=await createImageBitmap(f),c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;c.getContext('2d').drawImage(bmp,0,0);bmp.close();blob=await new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('Image conversion failed')),'image/jpeg',.94));}data.push({blob,type});}const pdf=await ZafSnapPDF.createFromImages(data,{size:'A4'});download(pdf,'zafsnap-images.pdf');status('PDF created in the selected image order.');}catch(e){status(`Could not create PDF: ${e.message}`);}finally{$('imagesMakePdf').disabled=!imageItems.length;}};
  $('imagesDownloadEach').onclick=()=>{imageItems.forEach((f,i)=>setTimeout(()=>download(f,`${String(i+1).padStart(3,'0')}_${f.name}`),i*350));status('Starting individual image downloads. Your browser may ask permission for multiple downloads.');};
  $('imagesDownloadZip').onclick=async()=>{if(!imageItems.length)return;try{$('imagesDownloadZip').disabled=true;const zip=new JSZip();imageItems.forEach((f,i)=>zip.file(`${String(i+1).padStart(3,'0')}_${f.name}`,f));const blob=await zip.generateAsync({type:'blob'});download(blob,'zafsnap-images.zip');status('Image ZIP downloaded.');}catch(e){status(e.message);}finally{$('imagesDownloadZip').disabled=!imageItems.length; $('imagesDownloadEach').disabled=!imageItems.length;}};

  $('pdfToImages').onclick=()=>show('pdfImagesPanel','PDF to images','Render each PDF page as an image and download them in a ZIP.');
  $('pdfToImageFile').onchange=e=>{$('pdfToImageRun').disabled=!e.target.files.length;};
  $('pdfToImageRun').onclick=async()=>{const f=$('pdfToImageFile').files[0];if(!f)return;try{$('pdfToImageRun').disabled=true;status('Rendering PDF pages…');if(!window.pdfjsLib)throw Error('PDF image converter did not load. Check your internet connection.');pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';const pdf=await pdfjsLib.getDocument({data:await f.arrayBuffer()}).promise,zip=new JSZip(),fmt=$('pdfImageFormat').value;for(let n=1;n<=pdf.numPages;n++){status(`Rendering page ${n} of ${pdf.numPages}…`);const page=await pdf.getPage(n),viewport=page.getViewport({scale:2}),c=document.createElement('canvas');c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);await page.render({canvasContext:c.getContext('2d'),viewport}).promise;const blob=await new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('Could not render page image')),fmt==='png'?'image/png':'image/jpeg',.94));zip.file(`${safeName(f.name)}_page_${String(n).padStart(3,'0')}.${fmt==='png'?'png':'jpg'}`,blob);page.cleanup();}const out=await zip.generateAsync({type:'blob'});download(out,`${safeName(f.name)}_images.zip`);status(`${pdf.numPages} page image(s) exported.`);}catch(e){status(`Conversion failed: ${e.message}`);}finally{$('pdfToImageRun').disabled=!$('pdfToImageFile').files.length;}};
})();
