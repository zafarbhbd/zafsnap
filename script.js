const cameraBtn = document.getElementById("cameraBtn");
const uploadBtn = document.getElementById("uploadBtn");

const cameraInput = document.getElementById("cameraInput");
const uploadInput = document.getElementById("uploadInput");

const previewImage = document.getElementById("previewImage");
const previewMessage = document.getElementById("previewMessage");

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

    const imageURL = URL.createObjectURL(file);

    previewImage.src = imageURL;
    previewImage.style.display = "block";

    previewMessage.style.display = "none";
}

// Camera image selection
cameraInput.addEventListener("change", function () {
    displayImage(this.files[0]);
});

// Uploaded image selection
uploadInput.addEventListener("change", function () {
    displayImage(this.files[0]);
});
