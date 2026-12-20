(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const uploadInput = $("uploadInput");
  const cameraInput = $("cameraInput");
  const previewImage = $("previewImage");
  const emptyState = $("emptyState");
  const workCanvas = $("workCanvas");
  const detectCanvas = $("detectCanvas");
  const statusEl = $("status");
  const imageInfo = $("imageInfo");
  const detectBtn = $("detectBtn");
  const cropBtn = $("cropBtn");
  const addPageBtn = $("addPageBtn");
  const prevPageBtn = $("prevPageBtn");
  const nextPageBtn = $("nextPageBtn");
  const removePageBtn = $("removePageBtn");
  const downloadPdfBtn = $("downloadPdfBtn");
  const pageCount = $("pageCount");

  let sourceImage = null;
  let detectedCorners = null;
  let currentCanvas = null;
  let baseCanvas = null;
  let pages = [];
  let pageIndex = -1;
  let activeFilter = "original";
  let cvReady = false;

  $("year").textContent = new Date().getFullYear();

  function status(message) { statusEl.textContent = message; }
  function showCanvas(canvas) {
    previewImage.hidden = true;
    emptyState.hidden = true;
    workCanvas.hidden = true;
    detectCanvas.hidden = true;
    canvas.hidden = false;
  }
  function fitCanvas(canvas, maxSide = 2200) {
    const scale = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
    if (scale < 1) {
      const out = document.createElement("canvas");
      out.width = Math.round(canvas.width * scale);
      out.height = Math.round(canvas.height * scale);
      out.getContext("2d").drawImage(canvas, 0, 0, out.width, out.height);
      return out;
    }
    return canvas;
  }
  function imageToCanvas(img) {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  function setCurrentCanvas(canvas, resetBase = true) {
    currentCanvas = fitCanvas(canvas);
    if (resetBase) {
      baseCanvas = document.createElement("canvas");
      baseCanvas.width = currentCanvas.width;
      baseCanvas.height = currentCanvas.height;
      baseCanvas.getContext("2d").drawImage(currentCanvas, 0, 0);
    }
    workCanvas.width = currentCanvas.width;
    workCanvas.height = currentCanvas.height;
    workCanvas.getContext("2d").drawImage(currentCanvas, 0, 0);
    showCanvas(workCanvas);
    imageInfo.textContent = `${currentCanvas.width} × ${currentCanvas.height}px`;
    updateControls();
  }
  function updateControls() {
    const hasImage = !!currentCanvas;
    detectBtn.disabled = !hasImage;
    cropBtn.disabled = !hasImage || !detectedCorners;
    addPageBtn.disabled = !hasImage;
    prevPageBtn.disabled = pageIndex <= 0;
    nextPageBtn.disabled = pageIndex < 0 || pageIndex >= pages.length - 1;
    removePageBtn.disabled = pageIndex < 0 || !pages.length;
    downloadPdfBtn.disabled = pages.length === 0;
    pageCount.textContent = `${pages.length} ${pages.length === 1 ? "page" : "pages"} added`;
  }

  function loadFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      status("Please select a valid image file.");
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      sourceImage = img;
      detectedCorners = null;
      activeFilter = "original";
      document.querySelectorAll(".filter-button").forEach(b => b.classList.toggle("active", b.dataset.filter === "original"));
      setCurrentCanvas(imageToCanvas(img));
      status("Image loaded. Detect document edges or apply a filter.");
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { URL.revokeObjectURL(url); status("Could not open this image."); };
    img.src = url;
  }
  uploadInput.addEventListener("change", e => loadFile(e.target.files[0]));
  cameraInput.addEventListener("change", e => loadFile(e.target.files[0]));

  function orderPoints(points) {
    const sums = points.map(p => p.x + p.y);
    const diffs = points.map(p => p.x - p.y);
    return [
      points[sums.indexOf(Math.min(...sums))],
      points[diffs.indexOf(Math.max(...diffs))],
      points[sums.indexOf(Math.max(...sums))],
      points[diffs.indexOf(Math.min(...diffs))]
    ];
  }
  function cvAvailable() { return window.cv && window.cv.Mat && typeof window.cv.findContours === "function"; }
  function detectDocument() {
    if (!cvAvailable()) {
      status("Edge detection library is still loading. Check your internet connection and try again.");
      return;
    }
    let src, gray, blurred, edges, contours, hierarchy, kernel;
    try {
      src = cv.imread(workCanvas);
      gray = new cv.Mat();
      blurred = new cv.Mat();
      edges = new cv.Mat();
      contours = new cv.MatVector();
      hierarchy = new cv.Mat();
      kernel = cv.Mat.ones(5, 5, cv.CV_8U);
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
      cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);
      cv.Canny(blurred, edges, 50, 150);
      cv.morphologyEx(edges, edges, cv.MORPH_CLOSE, kernel);
      cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

      let best = null, bestArea = 0;
      const imageArea = src.cols * src.rows;
      for (let i = 0; i < contours.size(); i++) {
        const contour = contours.get(i);
        const peri = cv.arcLength(contour, true);
        const approx = new cv.Mat();
        cv.approxPolyDP(contour, approx, 0.02 * peri, true);
        if (approx.rows === 4 && cv.isContourConvex(approx)) {
          const area = Math.abs(cv.contourArea(approx));
          if (area > bestArea && area > imageArea * 0.08 && area < imageArea * 0.995) {
            const pts = [];
            for (let j = 0; j < 4; j++) pts.push({x: approx.intPtr(j, 0)[0], y: approx.intPtr(j, 0)[1]});
            best = orderPoints(pts);
            bestArea = area;
          }
        }
        approx.delete();
        contour.delete();
      }
      if (!best) {
        detectedCorners = null;
        status("No clear four-sided document found. Try a sharper image with all four corners visible.");
      } else {
        detectedCorners = best;
        const overlay = document.createElement("canvas");
        overlay.width = workCanvas.width; overlay.height = workCanvas.height;
        const ctx = overlay.getContext("2d");
        ctx.drawImage(workCanvas, 0, 0);
        ctx.strokeStyle = "#ef4444"; ctx.lineWidth = Math.max(3, overlay.width / 450);
        ctx.fillStyle = "rgba(239,68,68,.10)";
        ctx.beginPath();
        best.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
        ctx.closePath(); ctx.fill(); ctx.stroke();
        detectCanvas.width = overlay.width; detectCanvas.height = overlay.height;
        detectCanvas.getContext("2d").drawImage(overlay, 0, 0);
        showCanvas(detectCanvas);
        status("Document boundary detected. Select Crop document to correct perspective.");
      }
      updateControls();
    } catch (err) {
      console.error(err);
      status("Edge detection failed. Try another image.");
    } finally {
      [src, gray, blurred, edges, contours, hierarchy, kernel].forEach(m => { if (m && m.delete) m.delete(); });
    }
  }
  detectBtn.addEventListener("click", detectDocument);

  function distance(a,b) { return Math.hypot(a.x-b.x,a.y-b.y); }
  function cropPerspective() {
    if (!detectedCorners) return;
    const [tl,tr,br,bl] = detectedCorners;
    const width = Math.round(Math.max(distance(tl,tr), distance(bl,br)));
    const height = Math.round(Math.max(distance(tl,bl), distance(tr,br)));
    if (width < 20 || height < 20) { status("Detected boundary is too small. Try another image."); return; }
    if (!cvAvailable()) { status("Image processing library is not ready."); return; }
    let src, dst, srcPts, dstPts, transform;
    try {
      src = cv.imread(workCanvas);
      dst = new cv.Mat();
      srcPts = cv.matFromArray(4, 1, cv.CV_32FC2, [tl.x,tl.y,tr.x,tr.y,br.x,br.y,bl.x,bl.y]);
      dstPts = cv.matFromArray(4, 1, cv.CV_32FC2, [0,0,width-1,0,width-1,height-1,0,height-1]);
      transform = cv.getPerspectiveTransform(srcPts, dstPts);
      cv.warpPerspective(src, dst, transform, new cv.Size(width,height), cv.INTER_CUBIC, cv.BORDER_REPLICATE);
      const out = document.createElement("canvas");
      out.width = width; out.height = height;
      cv.imshow(out, dst);
      detectedCorners = null;
      setCurrentCanvas(out);
      status("Document cropped and perspective corrected.");
    } catch (err) {
      console.error(err);
      status("Cropping failed. Please run edge detection again.");
    } finally {
      [src,dst,srcPts,dstPts,transform].forEach(m => { if (m && m.delete) m.delete(); });
    }
  }
  cropBtn.addEventListener("click", cropPerspective);

  function applyFilter(mode) {
    if (!currentCanvas) return;
    activeFilter = mode;
    const src = baseCanvas || currentCanvas;
    const out = document.createElement("canvas");
    out.width = src.width; out.height = src.height;
    const ctx = out.getContext("2d", {willReadFrequently:true});
    ctx.drawImage(src,0,0);
    if (mode !== "original") {
      const frame = ctx.getImageData(0,0,out.width,out.height);
      const d = frame.data;
      if (mode === "gray" || mode === "bw") {
        for (let i=0;i<d.length;i+=4) {
          const y = 0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2];
          const v = mode === "bw" ? (y > 165 ? 255 : y < 115 ? 0 : (y-115)*5.1) : y;
          d[i]=d[i+1]=d[i+2]=v;
        }
      } else if (mode === "color") {
        for (let i=0;i<d.length;i+=4) {
          const mean = (d[i]+d[i+1]+d[i+2])/3;
          d[i] = Math.min(255, Math.max(0, (d[i]-mean)*1.12+mean+7));
          d[i+1] = Math.min(255, Math.max(0, (d[i+1]-mean)*1.12+mean+7));
          d[i+2] = Math.min(255, Math.max(0, (d[i+2]-mean)*1.12+mean+7));
        }
      }
      ctx.putImageData(frame,0,0);
    }
    setCurrentCanvas(out, false);
    document.querySelectorAll(".filter-button").forEach(b => b.classList.toggle("active", b.dataset.filter === mode));
    status(mode === "original" ? "Original image restored." : `${mode === "bw" ? "Black and white" : mode === "gray" ? "Grayscale" : "Color enhancement"} applied.`);
  }
  document.querySelectorAll(".filter-button").forEach(btn => btn.addEventListener("click", () => applyFilter(btn.dataset.filter)));

  function addCurrentPage() {
    if (!currentCanvas) return;
    const snapshot = document.createElement("canvas");
    snapshot.width = currentCanvas.width; snapshot.height = currentCanvas.height;
    snapshot.getContext("2d").drawImage(currentCanvas,0,0);
    pages.push(snapshot);
    pageIndex = pages.length - 1;
    updateControls();
    status(`Page ${pages.length} added to your PDF.`);
  }
  function displaySavedPage(index) {
    if (index < 0 || index >= pages.length) return;
    pageIndex = index;
    setCurrentCanvas(pages[index]);
    detectedCorners = null;
    status(`Showing saved page ${index+1} of ${pages.length}.`);
    updateControls();
  }
  addPageBtn.addEventListener("click", addCurrentPage);
  prevPageBtn.addEventListener("click", () => displaySavedPage(pageIndex-1));
  nextPageBtn.addEventListener("click", () => displaySavedPage(pageIndex+1));
  removePageBtn.addEventListener("click", () => {
    if (pageIndex < 0) return;
    pages.splice(pageIndex,1);
    if (!pages.length) pageIndex = -1;
    else pageIndex = Math.min(pageIndex,pages.length-1);
    updateControls();
    if (pageIndex >= 0) displaySavedPage(pageIndex);
    else { currentCanvas = null; previewImage.hidden = true; workCanvas.hidden = true; detectCanvas.hidden = true; emptyState.hidden = false; imageInfo.textContent = "No image selected"; updateControls(); }
    status("Page removed.");
  });

  async function downloadPdf() {
    if (!pages.length) return;
    if (!window.PDFLib) { status("PDF library did not load. Connect to the internet and reload the page."); return; }
    downloadPdfBtn.disabled = true;
    downloadPdfBtn.textContent = "Creating PDF…";
    try {
      const pdf = await PDFLib.PDFDocument.create();
      for (let i=0;i<pages.length;i++) {
        const canvas = pages[i];
        const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",0.92));
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const image = await pdf.embedJpg(bytes);
        const landscape = image.width > image.height;
        const pageWidth = landscape ? 842 : 595;
        const pageHeight = landscape ? 595 : 842;
        const margin = 24;
        const fit = Math.min((pageWidth - margin * 2) / image.width, (pageHeight - margin * 2) / image.height);
        const drawWidth = image.width * fit;
        const drawHeight = image.height * fit;
        const page = pdf.addPage([pageWidth, pageHeight]);
        page.drawImage(image, {
          x: (pageWidth - drawWidth) / 2,
          y: (pageHeight - drawHeight) / 2,
          width: drawWidth,
          height: drawHeight
        });
      }
      const bytes = await pdf.save();
      const blob = new Blob([bytes],{type:"application/pdf"});
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href=url; a.download="ZafSnap_Document.pdf"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1500);
      status(`PDF created successfully with ${pages.length} page(s).`);
    } catch(err) {
      console.error(err); status("PDF creation failed. Please try again.");
    } finally {
      downloadPdfBtn.textContent = "Download PDF";
      downloadPdfBtn.disabled = pages.length === 0;
    }
  }
  downloadPdfBtn.addEventListener("click",downloadPdf);

  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js")
        .then(() => console.log("ZafSnap service worker registered."))
        .catch(err => console.error("Service worker registration failed:",err));
    });
  }

  if (window.cv) {
    const checkCv = () => {
      if (cvAvailable()) { cvReady = true; console.log("OpenCV.js ready."); }
      else setTimeout(checkCv,300);
    };
    checkCv();
  } else {
    window.addEventListener("load", () => {
      const checkCv = () => {
        if (cvAvailable()) { cvReady = true; console.log("OpenCV.js ready."); }
        else setTimeout(checkCv,500);
      };
      checkCv();
    });
  }

  updateControls();
})();