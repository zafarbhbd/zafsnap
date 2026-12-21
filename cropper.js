/* ZafSnap manual document cropper. Requires OpenCV.js for perspective correction. */
window.ZafSnapCropper = (() => {
  const $ = id => document.getElementById(id);
  const canvas = $('cropCanvas');
  const ctx = canvas.getContext('2d');
  let image = null, points = [], resolveCrop = null, rejectCrop = null, dragging = -1;
  let sourceBlob = null, viewScale = 1;

  function orderPoints(input) {
    const sums = input.map(p => p.x + p.y);
    const diffs = input.map(p => p.x - p.y);
    return [input[sums.indexOf(Math.min(...sums))], input[diffs.indexOf(Math.max(...diffs))], input[sums.indexOf(Math.max(...sums))], input[diffs.indexOf(Math.min(...diffs))]];
  }
  function draw() {
    if (!image) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);
    ctx.save();
    ctx.fillStyle = 'rgba(8,18,30,.38)';
    ctx.beginPath(); ctx.rect(0, 0, canvas.width, canvas.height);
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath(); ctx.fill('evenodd');
    ctx.strokeStyle = '#00ff9d'; ctx.lineWidth = Math.max(7, image.width / 220); ctx.shadowColor = '#071a12'; ctx.shadowBlur = Math.max(5, image.width / 300);
    ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.stroke();
    points.forEach((p, i) => {
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(22, image.width / 42), 0, Math.PI * 2);
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = Math.max(6, image.width / 260); ctx.strokeStyle = '#006b45'; ctx.stroke();
      ctx.fillStyle = '#006b45'; ctx.font = `bold ${Math.max(19, image.width / 48)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), p.x, p.y);
    });
    ctx.restore();
  }
  async function waitForCV(timeout = 12000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (window.cv && cv.Mat && cv.getPerspectiveTransform) {
        if (cv.Mat) return true;
      }
      await new Promise(r => setTimeout(r, 150));
    }
    return false;
  }
  async function detectEdges() {
    if (!(await waitForCV())) return null;
    let src, gray, blur, edges, contours, hierarchy;
    try {
      const inputCanvas = document.createElement('canvas'); inputCanvas.width = image.width; inputCanvas.height = image.height; inputCanvas.getContext('2d').drawImage(image, 0, 0);
      src = cv.imread(inputCanvas); gray = new cv.Mat(); blur = new cv.Mat(); edges = new cv.Mat();
      contours = new cv.MatVector(); hierarchy = new cv.Mat();
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
      cv.GaussianBlur(gray, blur, new cv.Size(5, 5), 0);
      cv.Canny(blur, edges, 45, 135);
      cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
      let best = null, bestArea = image.width * image.height * .08;
      for (let i = 0; i < contours.size(); i++) {
        const contour = contours.get(i), approx = new cv.Mat();
        const perimeter = cv.arcLength(contour, true);
        cv.approxPolyDP(contour, approx, .02 * perimeter, true);
        const area = Math.abs(cv.contourArea(approx));
        if (approx.rows === 4 && area > bestArea) {
          bestArea = area; const raw = [];
          for (let j = 0; j < 4; j++) raw.push({ x: approx.data32S[j * 2], y: approx.data32S[j * 2 + 1] });
          best = orderPoints(raw);
        }
        contour.delete(); approx.delete();
      }
      return best;
    } catch (e) { console.warn('ZafSnap edge detection:', e); return null; }
    finally { [src, gray, blur, edges, contours, hierarchy].forEach(x => { if (x) { try { x.delete(); } catch (_) {} } }); }
  }
  function fitCanvas() {
    const maxW = Math.max(260, Math.min(window.innerWidth - 44, 1000));
    const maxH = Math.max(260, Math.min(window.innerHeight * .58, 720));
    viewScale = Math.min(maxW / image.width, maxH / image.height, 1);
    canvas.style.width = `${Math.round(image.width * viewScale)}px`;
    canvas.style.height = `${Math.round(image.height * viewScale)}px`;
  }
  function open(blob) {
    return new Promise(async (resolve, reject) => {
      sourceBlob = blob; resolveCrop = resolve; rejectCrop = reject;
      try {
        image = await createImageBitmap(blob);
        canvas.width = image.width; canvas.height = image.height; fitCanvas();
        points = [{x:0,y:0},{x:image.width,y:0},{x:image.width,y:image.height},{x:0,y:image.height}];
        $('cropStatus').textContent = 'Detecting document edges… You can adjust all four corners.';
        $('cropModal').classList.remove('hidden'); draw();
        const detected = await detectEdges();
        if (image && detected) { points = detected; $('cropStatus').textContent = 'Document edges detected. Drag the four handles to refine the crop.'; draw(); }
        else if (image) $('cropStatus').textContent = 'Automatic detection was unavailable. Drag the four corners around your document.';
      } catch (e) { reject(e); }
    });
  }
  function pointerPosition(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
  }
  canvas.addEventListener('pointerdown', e => {
    if (!image) return;
    const p = pointerPosition(e), radius = Math.max(28, image.width / 35);
    let nearest = radius;
    points.forEach((q, i) => { const d = Math.hypot(q.x-p.x, q.y-p.y); if (d < nearest) { nearest=d; dragging=i; } });
    if (dragging >= 0) { canvas.setPointerCapture(e.pointerId); e.preventDefault(); }
  });
  canvas.addEventListener('pointermove', e => {
    if (dragging < 0 || !image) return;
    const p = pointerPosition(e); points[dragging] = { x: Math.max(0, Math.min(image.width, p.x)), y: Math.max(0, Math.min(image.height, p.y)) }; draw();
  });
  ['pointerup','pointercancel','lostpointercapture'].forEach(type => canvas.addEventListener(type, () => { dragging = -1; }));
  $('cropReset').onclick = () => { if (!image) return; points = [{x:0,y:0},{x:image.width,y:0},{x:image.width,y:image.height},{x:0,y:image.height}]; draw(); $('cropStatus').textContent='Crop reset to the full image.'; };
  $('cropCancel').onclick = () => { if (rejectCrop) rejectCrop(new Error('Crop cancelled')); finish(); };
  $('cropApply').onclick = async () => {
    if (!image || !sourceBlob) return;
    $('cropApply').disabled = true; $('cropStatus').textContent = 'Correcting perspective…';
    try {
      const ok = await waitForCV();
      if (!ok) throw new Error('OpenCV is not available. Please check your internet connection and try again.');
      const inputCanvas = document.createElement('canvas'); inputCanvas.width = image.width; inputCanvas.height = image.height; inputCanvas.getContext('2d').drawImage(image, 0, 0);
      const src = cv.imread(inputCanvas), dst = new cv.Mat();
      const width = Math.max(1, Math.round(Math.max(Math.hypot(points[1].x-points[0].x, points[1].y-points[0].y), Math.hypot(points[2].x-points[3].x, points[2].y-points[3].y))));
      const height = Math.max(1, Math.round(Math.max(Math.hypot(points[3].x-points[0].x, points[3].y-points[0].y), Math.hypot(points[2].x-points[1].x, points[2].y-points[1].y))));
      const srcPts = cv.matFromArray(4,1,cv.CV_32FC2,points.flatMap(p=>[p.x,p.y]));
      const dstPts = cv.matFromArray(4,1,cv.CV_32FC2,[0,0,width,0,width,height,0,height]);
      const matrix = cv.getPerspectiveTransform(srcPts,dstPts);
      cv.warpPerspective(src,dst,matrix,new cv.Size(width,height),cv.INTER_CUBIC,cv.BORDER_REPLICATE,new cv.Scalar());
      const out = document.createElement('canvas'); cv.imshow(out,dst);
      const result = await new Promise((res,rej)=>out.toBlob(b=>b?res(b):rej(new Error('Could not create cropped image.')),'image/jpeg',.96));
      [src,dst,srcPts,dstPts,matrix].forEach(x=>x.delete());
      resolveCrop(result); finish();
    } catch (e) { $('cropStatus').textContent = e.message; }
    finally { $('cropApply').disabled = false; }
  };
  function finish() {
    $('cropModal').classList.add('hidden');
    if (image) image.close(); image=null; points=[]; sourceBlob=null; resolveCrop=null; rejectCrop=null; dragging=-1;
  }
  window.addEventListener('resize', () => { if (image) fitCanvas(); });
  return { open };
})();
