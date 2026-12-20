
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
    detectionStatus.textContent = "Analyzing document edges...";

    let source, gray, blurred, edges, adaptive;
    let contours, hierarchy, kernel, closed;
    let bestPolygon = null;

    try {
        await waitForOpenCV();

        source = cv.imread(previewImage);

        gray = new cv.Mat();
        blurred = new cv.Mat();
        edges = new cv.Mat();
        adaptive = new cv.Mat();
        closed = new cv.Mat();

        contours = new cv.MatVector();
        hierarchy = new cv.Mat();

        kernel = cv.getStructuringElement(
            cv.MORPH_RECT,
            new cv.Size(5, 5)
        );

        // Convert image to grayscale
        cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);

        // Reduce noise
        cv.GaussianBlur(
            gray,
            blurred,
            new cv.Size(5, 5),
            0
        );

        // First edge detection method
        cv.Canny(blurred, edges, 50, 150);

        // Second edge detection method
        cv.adaptiveThreshold(
            blurred,
            adaptive,
            255,
            cv.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv.THRESH_BINARY,
            21,
            10
        );

        // Close small gaps in document edges
        cv.morphologyEx(
            edges,
            closed,
            cv.MORPH_CLOSE,
            kernel
        );

        // Try both edge maps
        const maps = [closed, adaptive];

        let largestArea = 0;

        for (const edgeMap of maps) {

            cv.findContours(
                edgeMap,
                contours,
                hierarchy,
                cv.RETR_LIST,
                cv.CHAIN_APPROX_SIMPLE
            );

            for (let i = 0; i < contours.size(); i++) {

                const contour = contours.get(i);
                const perimeter = cv.arcLength(contour, true);

                // Try different approximation levels
                const epsilonValues = [0.015, 0.02, 0.03, 0.04];

                for (const epsilon of epsilonValues) {

                    const approx = new cv.Mat();

                    cv.approxPolyDP(
                        contour,
                        approx,
                        epsilon * perimeter,
                        true
                    );

                    if (
                        approx.rows === 4 &&
                        cv.isContourConvex(approx)
                    ) {

                        const area = Math.abs(
                            cv.contourArea(approx)
                        );

                        const areaRatio =
                            area / (source.rows * source.cols);

                        // Reject very small or nearly full-frame shapes
                        if (
                            areaRatio > 0.08 &&
                            areaRatio < 0.98 &&
                            area > largestArea
                        ) {

                            largestArea = area;

                            if (bestPolygon) {
                                bestPolygon.delete();
                            }

                            bestPolygon = approx;
                        } else {
                            approx.delete();
                        }

                    } else {
                        approx.delete();
                    }
                }

                contour.delete();
            }
        }

        if (!bestPolygon) {

            detectionStatus.textContent =
                "Document boundary not found. Make sure the entire document is visible and try again.";
        
            return;
        }
        
        // Check whether detected corners are too close to image edges
        const marginX = source.cols * 0.015;
        const marginY = source.rows * 0.015;
        
        let touchesImageEdge = false;
        
        for (let i = 0; i < 4; i++) {
        
            const x = bestPolygon.data32S[i * 2];
            const y = bestPolygon.data32S[i * 2 + 1];
        
            if (
                x < marginX ||
                x > source.cols - marginX ||
                y < marginY ||
                y > source.rows - marginY
            ) {
                touchesImageEdge = true;
                break;
            }
        }
        
        if (touchesImageEdge) {
        
            detectionStatus.textContent =
                "Document may be cut off. Please retake the photo with all four corners visible.";
        
            return;
        }

        // Prepare preview canvas
        detectCanvas.width = source.cols;
        detectCanvas.height = source.rows;

        const ctx = detectCanvas.getContext("2d");

        ctx.drawImage(
            previewImage,
            0,
            0,
            source.cols,
            source.rows
        );

        // Draw detected document boundary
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

        // Show result
        previewImage.style.display = "none";
        detectCanvas.style.display = "block";

        detectionStatus.textContent =
            "Document boundary detected. Check whether all four corners are correct.";

    } catch (error) {

        console.error(error);

        detectionStatus.textContent =
            "Detection failed. Please try another image.";

    } finally {

        if (bestPolygon) bestPolygon.delete();

        if (source) source.delete();
        if (gray) gray.delete();
        if (blurred) blurred.delete();
        if (edges) edges.delete();
        if (adaptive) adaptive.delete();
        if (closed) closed.delete();
        if (contours) contours.delete();
        if (hierarchy) hierarchy.delete();
        if (kernel) kernel.delete();

        detectBtn.disabled = false;
    }
});

