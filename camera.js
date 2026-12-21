window.ZafSnapCamera=(()=>{
  let stream=null,video,edge,ctx,timer=null,facing='environment',auto=false,flash=false,last=null,stable=0,points=null;
  const $=id=>document.getElementById(id);
  const setModeUI=()=>{
    $('autoMode').classList.toggle('active',auto);
    $('manualMode').classList.toggle('active',!auto);
    $('autoMode').setAttribute('aria-pressed',String(auto));
    $('manualMode').setAttribute('aria-pressed',String(!auto));
    $('edgeCanvas').classList.toggle('manual-hidden',!auto);
    $('cameraHint').textContent=auto?'Looking for document edges…':'Manual mode: position your camera, then press Capture.';
  };
  async function open(){
    video=$('cameraVideo');edge=$('edgeCanvas');ctx=edge.getContext('2d');
    $('cameraModal').classList.remove('hidden');setModeUI();
    try{await startStream();if(auto)detectLoop();}catch(e){$('cameraMessage').textContent='Camera unavailable: '+e.message;}
  }
  async function startStream(){
    if(stream)stream.getTracks().forEach(t=>t.stop());
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:facing,width:{ideal:1920},height:{ideal:1080}},audio:false});
    video.srcObject=stream;await video.play();edge.width=video.videoWidth;edge.height=video.videoHeight;
    $('cameraVideo').parentElement.style.aspectRatio=`${video.videoWidth}/${video.videoHeight}`;
    if(!edge.dataset.dragReady){edge.dataset.dragReady='1';let drag=-1;
      edge.addEventListener('pointerdown',e=>{if(!auto||!points)return;const r=edge.getBoundingClientRect(),x=(e.clientX-r.left)*edge.width/r.width,y=(e.clientY-r.top)*edge.height/r.height;drag=points.reduce((best,q,i)=>Math.hypot(q.x-x,q.y-y)<Math.hypot(points[best].x-x,points[best].y-y)?i:best,0);edge.setPointerCapture(e.pointerId)});
      edge.addEventListener('pointermove',e=>{if(drag<0||!points)return;const r=edge.getBoundingClientRect();points[drag]={x:(e.clientX-r.left)*edge.width/r.width,y:(e.clientY-r.top)*edge.height/r.height};ctx.clearRect(0,0,edge.width,edge.height);draw(points)});
      edge.addEventListener('pointerup',()=>drag=-1);edge.addEventListener('pointercancel',()=>drag=-1);
    }
  }
  function stopDetection(){if(timer)clearTimeout(timer);timer=null;ctx?.clearRect(0,0,edge.width,edge.height);points=null;last=null;stable=0;}
  function close(){stopDetection();if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;$('cameraModal').classList.add('hidden');}
  function detect(){if(!auto||!video.videoWidth)return;const w=video.videoWidth,h=video.videoHeight;edge.width=w;edge.height=h;ctx.clearRect(0,0,w,h);let found=null;
    try{if(window.cv&&cv.Mat){const src=new cv.Mat(h,w,cv.CV_8UC4),gray=new cv.Mat(),blur=new cv.Mat(),edges=new cv.Mat(),contours=new cv.MatVector(),hier=new cv.Mat();ctx.drawImage(video,0,0,w,h);src.data.set(ctx.getImageData(0,0,w,h).data);cv.cvtColor(src,gray,cv.COLOR_RGBA2GRAY);cv.GaussianBlur(gray,blur,new cv.Size(5,5),0);cv.Canny(blur,edges,50,150);cv.findContours(edges,contours,hier,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE);let max=0;for(let i=0;i<contours.size();i++){const c=contours.get(i),peri=cv.arcLength(c,true),approx=new cv.Mat();cv.approxPolyDP(c,approx,.02*peri,true);const area=Math.abs(cv.contourArea(approx));if(approx.rows===4&&area>max&&area>w*h*.08){max=area;found=[];for(let j=0;j<4;j++)found.push({x:approx.data32S[j*2],y:approx.data32S[j*2+1]});}c.delete();approx.delete();}src.delete();gray.delete();blur.delete();edges.delete();contours.delete();hier.delete();}}
    catch(e){}
    if(found){points=order(found);draw(points);const sig=points.map(p=>`${Math.round(p.x/15)},${Math.round(p.y/15)}`).join('|');if(sig===last)stable++;else stable=0;last=sig;$('cameraHint').textContent='Document detected';if(auto&&stable>12){stable=0;capture();}}
    else{$('cameraHint').textContent='Looking for document edges…';points=null;last=null;stable=0;}
  }
  function order(p){const s=p.map(q=>q.x+q.y),d=p.map(q=>q.x-q.y);return[p[s.indexOf(Math.min(...s))],p[d.indexOf(Math.max(...d))],p[s.indexOf(Math.max(...s))],p[d.indexOf(Math.min(...d))]];}
  function draw(p){ctx.strokeStyle='#20e58a';ctx.lineWidth=Math.max(5,edge.width/300);ctx.fillStyle='#20e58a';ctx.beginPath();p.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();ctx.stroke();p.forEach(q=>{ctx.beginPath();ctx.arc(q.x,q.y,edge.width/75,0,Math.PI*2);ctx.fill();});}
  function detectLoop(){if(!auto||$('cameraModal').classList.contains('hidden'))return;detect();if(auto)timer=setTimeout(detectLoop,350);}
  function capture(){if(!video?.videoWidth)return;const c=document.createElement('canvas');c.width=video.videoWidth;c.height=video.videoHeight;c.getContext('2d').drawImage(video,0,0);c.toBlob(b=>{if(b)window.dispatchEvent(new CustomEvent('zafsnap-capture',{detail:b}));},'image/jpeg',.96);$('cameraHint').textContent='Captured';}
  async function switchCamera(){facing=facing==='environment'?'user':'environment';await startStream();if(auto){stopDetection();detectLoop();}}
  async function toggleFlash(){const t=stream?.getVideoTracks()[0],caps=t?.getCapabilities?.();if(!caps?.torch){$('cameraMessage').textContent='Flash is not supported by this camera.';return;}flash=!flash;await t.applyConstraints({advanced:[{torch:flash}]});$('flashToggle').textContent='Flash '+(flash?'on':'off');}
  function setAuto(value){auto=!!value;stopDetection();setModeUI();if(auto)detectLoop();}
  function toggleAuto(){setAuto(!auto);}
  return{open,close,capture,switchCamera,toggleFlash,toggleAuto,setAuto};
})();
