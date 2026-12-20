
const cameraBtn = document.getElementById("cameraBtn");
const uploadBtn = document.getElementById("uploadBtn");

const cameraInput = document.getElementById("cameraInput");
const uploadInput = document.getElementById("uploadInput");

const previewImage = document.getElementById("previewImage");
const previewMessage = document.getElementById("previewMessage");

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
    if (!file) {
        return;
    }

    if (!file.type.startsWith("image/")) {
        alert("Please select a valid image.");
        return;
    }

    // Release the previous image URL
    if (currentImageURL) {
        URL.revokeObjectURL(currentImageURL);
    }

    currentImageURL = URL.createObjectURL(file);

    previewImage.src = currentImageURL;
    previewImage.style.display = "block";
    previewMessage.style.display = "none";
}

// Handle camera image
cameraInput.addEventListener("change", function () {
    displayImage(this.files[0]);
});

// Handle uploaded image
uploadInput.addEventListener("change", function () {
    displayImage(this.files[0]);
});
