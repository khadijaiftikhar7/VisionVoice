
/* ==========================================
   VISIONVOICE — CORE APPLICATION
========================================== */

const startCameraBtn = document.getElementById("startCameraBtn");
const cameraPreview = document.getElementById("cameraPreview");
const cameraStatus = document.getElementById("cameraStatus");
const describeBtn = document.getElementById("describeBtn");

const description = document.getElementById("description");
const descriptionStatus = document.getElementById("descriptionStatus");

const playBtn = document.getElementById("playBtn");
const pauseBtn = document.getElementById("pauseBtn");
const repeatBtn = document.getElementById("repeatBtn");
const stopBtn = document.getElementById("stopBtn");

let cameraStream = null;
let lastDescription = "";
let cameraStarting = null;
let analyzing = false;
let analysisController = null;


// ======================================
// CAMERA MANAGEMENT
// ======================================

function isCameraActive() {

    return !!cameraStream &&
        cameraStream.getVideoTracks().some(
            track => track.readyState === "live"
        );

}


async function startCamera() {

    if (isCameraActive()) {
        return true;
    }

    if (cameraStarting) {
        return cameraStarting;
    }

    cameraStarting = initializeCamera();

    try {
        return await cameraStarting;
    } finally {
        cameraStarting = null;
    }

}


async function initializeCamera() {

    startCameraBtn.disabled = true;

    cameraStatus.textContent = "Starting camera";

    try {

        cameraStream = await navigator.mediaDevices.getUserMedia({

            video: {
                facingMode: {
                    ideal: "environment"
                }
            },

            audio: false

        });

        const video = document.createElement("video");

        video.id = "cameraVideo";
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;

        video.srcObject = cameraStream;

        cameraPreview.replaceChildren(video);

        await video.play();

        cameraStatus.textContent = "Camera active";

        startCameraBtn.textContent = "Stop Camera";

        describeBtn.disabled = false;

        return true;

    } catch (error) {

        console.error("Camera error:", error);

        if (cameraStream) {

            cameraStream.getTracks().forEach(
                track => track.stop()
            );

        }

        cameraStream = null;

        restoreCameraPlaceholder();

        cameraStatus.textContent = "Camera unavailable";

        speak(
            "Unable to access the camera. Please check camera permissions."
        );

        return false;

    } finally {

        startCameraBtn.disabled = false;

    }

}


function restoreCameraPlaceholder() {

    cameraPreview.innerHTML = `
        <span class="camera-icon" aria-hidden="true">
            <svg class="icon">
                <use href="#icon-camera"></use>
            </svg>
        </span>
        <h3>No camera feed</h3>
        <p>Start your camera to explore the scene.</p>
    `;

}


function stopCamera() {

    window.VisionAR?.stop();

    if (analysisController) {
        analysisController.abort();
    }

    if (cameraStream) {

        cameraStream.getTracks().forEach(
            track => track.stop()
        );

        cameraStream = null;

    }

    restoreCameraPlaceholder();

    cameraStatus.textContent = "Camera inactive";

    startCameraBtn.textContent = "Start Camera";

    describeBtn.disabled = true;

}


startCameraBtn.addEventListener("click", async () => {

    if (isCameraActive()) {

        stopCamera();

        speak("Camera stopped.");

    } else {

        const success = await startCamera();

        if (success) {
            speak("Camera started.");
        }

    }

});


// ======================================
// DESCRIPTION PREFERENCES
// ======================================

function setVerbosity(mode, announce = true) {

    document.querySelectorAll(".verbosity-btn")
        .forEach(button => {

            const selected =
                button.dataset.mode === mode;

            button.classList.toggle(
                "active",
                selected
            );

            button.setAttribute(
                "aria-pressed",
                String(selected)
            );

        });

    if (announce) {

        speak(
            `Description detail set to ${mode}.`
        );

    }

}


document.querySelectorAll(".verbosity-btn")
    .forEach(button => {

        button.addEventListener("click", () => {

            setVerbosity(button.dataset.mode);

        });

    });


// ======================================
// CAPTURE CAMERA FRAME
// ======================================

function captureScene() {

    const video =
        document.getElementById("cameraVideo");

    if (
        !video ||
        !video.videoWidth ||
        !video.videoHeight
    ) {

        throw new Error("The camera is not ready.");

    }

    const canvas = document.createElement("canvas");

    canvas.width = video.videoWidth;

    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");

    context.drawImage(video, 0, 0);

    return canvas.toDataURL("image/jpeg", 0.85);

}


// ======================================
// GEMINI SCENE DESCRIPTION
// ======================================

async function describeScene() {

    if (analyzing) {

        speak("A scene description is already being generated.");

        return;

    }

    analyzing = true;

    describeBtn.disabled = true;

    try {

        if (!isCameraActive()) {

            const ready = await startCamera();

            if (!ready) {
                return;
            }

        }

        const image = captureScene();

        const mode = document.querySelector(
            ".verbosity-btn.active"
        )?.dataset.mode || "brief";

        descriptionStatus.textContent = "Analyzing";

        description.textContent =
            "Generating a description of your surroundings.";

        analysisController = new AbortController();

        const response = await fetch("/describe", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            signal: analysisController.signal,

            body: JSON.stringify({
                image: image,
                mode: mode
            })

        });

        const result = await response.json();

        if (!response.ok || !result.description) {

            throw new Error(
                result.error || "Scene description failed."
            );

        }

        lastDescription = result.description;

        description.textContent = lastDescription;

        descriptionStatus.textContent = "Complete";

        enableAudioControls();

        speak(lastDescription);

    } catch (error) {

        if (error.name === "AbortError") {

            descriptionStatus.textContent = "Cancelled";

            description.textContent =
                "Scene analysis was cancelled.";

            return;

        }

        console.error("Description error:", error);

        descriptionStatus.textContent = "Failed";

        description.textContent =
            "Unable to describe the scene. Please try again.";

        speak(
            "Sorry, I could not describe your surroundings."
        );

    } finally {

        analyzing = false;

        analysisController = null;

        describeBtn.disabled = !isCameraActive();

    }

}


describeBtn.addEventListener("click", describeScene);


// ======================================
// AUDIO CONTROLS
// ======================================

function enableAudioControls() {

    [playBtn, pauseBtn, repeatBtn, stopBtn]
        .forEach(button => {

            button.disabled = false;

        });

}


function repeatDescription() {

    if (!lastDescription) {

        speak("There is no scene description to repeat.");

        return;

    }

    speak(lastDescription);

}


playBtn.addEventListener("click", () => {

    if (window.speechSynthesis.paused) {

        window.speechSynthesis.resume();

    } else {

        repeatDescription();

    }

});


pauseBtn.addEventListener("click", () => {

    window.speechSynthesis.pause();

});


repeatBtn.addEventListener(
    "click",
    repeatDescription
);


stopBtn.addEventListener("click", () => {

    window.VisionVoice?.stopSpeaking();

});


// ======================================
// PUBLIC APPLICATION INTERFACE
// ======================================

window.VisionApp = {

    startCamera,

    stopCamera,

    isCameraActive,

    describeScene,

    setVerbosity,

    repeatDescription,

    cancelAnalysis() {

        analysisController?.abort();

    }

};


window.addEventListener("pagehide", () => {

    if (cameraStream) {

        cameraStream.getTracks().forEach(
            track => track.stop()
        );

    }

});
