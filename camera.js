
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const openBtn = $("openLiveCamera");
  const closeBtn = $("closeCamera");
  const modal = $("cameraModal");
  const video = $("cameraVideo");
  const captureBtn = $("capturePhoto");
  const switchBtn = $("switchCamera");
  const flashBtn = $("flashCamera");
  const cameraStatus = $("cameraStatus");
  const cameraInput = $("cameraInput");

  let stream = null;
  let facingMode = "environment";
  let flashOn = false;

  async function startCamera() {
    stopCamera();

    cameraStatus.textContent = "Requesting camera permission...";
    flashOn = false;
    flashBtn.textContent = "Flash off";

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      });

      video.srcObject = stream;
      await video.play();

      cameraStatus.textContent = "Camera ready. Position your document inside the guide.";
    } catch (error) {
      console.error(error);
      cameraStatus.textContent =
        error.name === "NotAllowedError"
          ? "Camera permission denied. Allow camera access in your browser settings."
          : "Could not start the camera. Check camera availability and permissions.";
    }
  }

  function stopCamera() {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      stream = null;
    }
    video.srcObject = null;
    flashOn = false;
  }

  function openCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraStatus.textContent = "Live camera is not supported by this browser.";
      modal.hidden = false;
      return;
    }

    modal.hidden = false;
    startCamera();
  }

  function closeCamera() {
    stopCamera();
    modal.hidden = true;
  }

  function capturePhoto() {
    if (!stream || !video.videoWidth || !video.videoHeight) {
      cameraStatus.textContent = "Camera is not ready yet.";
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(blob => {
      if (!blob) {
        cameraStatus.textContent = "Could not capture image.";
        return;
      }

      const file = new File([blob], "ZafSnap_Capture.jpg", {
        type: "image/jpeg"
      });

      const transfer = new DataTransfer();
      transfer.items.add(file);
      cameraInput.files = transfer.files;
      cameraInput.dispatchEvent(new Event("change", { bubbles: true }));

      closeCamera();
    }, "image/jpeg", 0.95);
  }

  async function switchCamera() {
    facingMode = facingMode === "environment" ? "user" : "environment";
    await startCamera();
  }

  async function toggleFlash() {
    if (!stream) return;

    const track = stream.getVideoTracks()[0];
    const capabilities = track.getCapabilities
      ? track.getCapabilities()
      : {};

    if (!capabilities.torch) {
      cameraStatus.textContent = "Flashlight control is not supported by this camera.";
      return;
    }

    try {
      flashOn = !flashOn;
      await track.applyConstraints({
        advanced: [{ torch: flashOn }]
      });
      flashBtn.textContent = flashOn ? "Flash on" : "Flash off";
    } catch (error) {
      flashOn = false;
      flashBtn.textContent = "Flash off";
      cameraStatus.textContent = "Could not change flashlight setting.";
    }
  }

  openBtn.addEventListener("click", openCamera);
  closeBtn.addEventListener("click", closeCamera);
  captureBtn.addEventListener("click", capturePhoto);
  switchBtn.addEventListener("click", switchCamera);
  flashBtn.addEventListener("click", toggleFlash);

  modal.addEventListener("click", event => {
    if (event.target === modal) closeCamera();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !modal.hidden) closeCamera();
  });

  window.addEventListener("pagehide", stopCamera);
})();
