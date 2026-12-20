
const cameraBtn = document.getElementById("cameraBtn");
const uploadBtn = document.getElementById("uploadBtn");
const detectBtn = document.getElementById("detectBtn");

const cameraInput = document.getElementById("cameraInput");
const uploadInput = document.getElementById("uploadInput");

const previewImage = document.getElementById("previewImage");
const previewMessage = document.getElementById("previewMessage");
const detectCanvas = document.getElementById("detectCanvas");
const detectionStatus = document.getElementById("detectionStatus");

let currentImageURL = null;

// Open camera
cameraBtn.addEventListener("click", function () {
    cameraInput.click();
});

// Open image upload
uploadBtn.addEventListener("click", function () {
    uploadInput.click();
});

// Display selected image
function displayImage(file) {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
        alert("Please select a valid image.");
        return;
    }

    if (currentImageURL) {
        URL.revokeObjectURL(currentImageURL);
    }

    currentImageURL = URL.createObjectURL(file);

    previewImage.onload = function () {
        previewImage.style.display = "block";
        detectCanvas.style.display = "none";
        previewMessage.style.display = "none";

        detectionStatus.textContent = "";
        detectBtn.disabled = false;
    };

    previewImage.src = currentImageURL;
}

// Handle camera image
cameraInput.addEventListener("change", function () {
    displayImage(this.files[0]);
});

// Handle uploaded image
uploadInput.addEventListener("change", function () {
    displayImage(this.files[0]);
});

// Wait until OpenCV.js is ready
function waitForOpenCV() {
    return new Promise((resolve, reject) => {
        let attempts = 0;

        const timer = setInterval(() => {
            attempts++;

            if (window.cv && cv.Mat) {
                clearInterval(timer);
                resolve();
            }

            if (attempts > 300) {
                clearInterval(timer);
                reject(new Error("OpenCV failed to load."));
            }
        }, 100);
    });
}

// Detect document boundaries
detectBtn.addEventListener("click", async function () {

    if (!previewImage.src || !previewImage.complete) {
        return;
    }

    detectBtn.disabled = true;
    detectionStatus.textContent = "Loading document detection...";

    let source, gray, blurred, edges;
    let contours, hierarchy, kernel;

    try {
        await waitForOpenCV();

        source = cv.imread(previewImage);

        gray = new cv.Mat();
        blurred = new cv.Mat();
        edges = new cv.Mat();

        contours = new cv.MatVector();
        hierarchy = new cv.Mat();
        kernel = cv.Mat.ones(3, 3, cv.CV_8U);

        // Convert image to grayscale
        cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);

        // Reduce image noise
        cv.GaussianBlur(
            gray,
            blurred,
            new cv.Size(5, 5),
            0
        );

        // Detect edges
        cv.Canny(blurred, edges, 75, 200);

        // Connect nearby edges
        cv.dilate(edges, edges, kernel);

        // Find contours
        cv.findContours(
            edges,
            contours,
            hierarchy,
            cv.RETR_LIST,
            cv.CHAIN_APPROX_SIMPLE
        );

        let bestPolygon = null;
        let largestArea = 0;

        // Find the largest four-corner contour
        for (let i = 0; i < contours.size(); i++) {

            const contour = contours.get(i);
            const perimeter = cv.arcLength(contour, true);
            const approx = new cv.Mat();

            cv.approxPolyDP(
                contour,
                approx,
                0.02 * perimeter,
                true
            );

            if (
                approx.rows === 4 &&
                cv.isContourConvex(approx)
            ) {
                const area = Math.abs(
                    cv.contourArea(approx)
                );

                if (area > largestArea) {
                    largestArea = area;

                    if (bestPolygon) {
                        bestPolygon.delete();
                    }

                    bestPolygon = approx;
                    approx = null;
                }
            }

            if (approx) {
                approx.delete();
            }

            contour.delete();
        }

        if (!bestPolygon || largestArea < source.rows * source.cols * 0.02) {
            detectionStatus.textContent =
                "No suitable document boundary found. Try another photo.";

            if (bestPolygon) bestPolygon.delete();

            return;
        }

        // Draw original image on preview canvas
        detectCanvas.width = source.cols;
        detectCanvas.height = source.rows;

        const ctx = detectCanvas.getContext("2d");

        ctx.drawImage(
            previewImage,
            0,
            0,
            detectCanvas.width,
            detectCanvas.height
        );

        // Draw detected four corners
        ctx.beginPath();

        for (let i = 0; i < 4; i++) {
            const x = bestPolygon.data32S[i * 2];
            const y = bestPolygon.data32S[i * 2 + 1];

            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }

        ctx.closePath();
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = Math.max(4, source.cols / 500);
        ctx.stroke();

        previewImage.style.display = "none";
        detectCanvas.style.display = "block";

        detectionStatus.textContent =
            "Document boundary detected successfully.";

        bestPolygon.delete();

    } catch (error) {
        console.error(error);

        detectionStatus.textContent =
            "Detection failed. Check your internet connection and try again.";

    } finally {

        if (source) source.delete();
        if (gray) gray.delete();
        if (blurred) blurred.delete();
        if (edges) edges.delete();
        if (contours) contours.delete();
        if (hierarchy) hierarchy.delete();
        if (kernel) kernel.delete();

        detectBtn.disabled = false;
    }
});
