
/* ==========================================
   VISIONVOICE — CORE APPLICATION
========================================== */

const startCameraBtn = document.getElementById("startCameraBtn");
const startCameraLabel = document.getElementById("startCameraLabel");
const cameraPreview = document.getElementById("cameraPreview");
const cameraStatus = document.getElementById("cameraStatus");
const describeBtn = document.getElementById("describeBtn");
const cancelAnalysisBtn = document.getElementById("cancelAnalysisBtn");

const description = document.getElementById("description");
const descriptionStatus = document.getElementById("descriptionStatus");

const playBtn = document.getElementById("playBtn");
const repeatBtn = document.getElementById("repeatBtn");
const stopBtn = document.getElementById("stopBtn");

let cameraStream = null;
let lastDescription = "";
let cameraStarting = null;
let analyzing = false;
let analysisController = null;
let cameraRequest = 0;


// Shared by every module. Writes only when something changed, because
// rewriting a live region makes screen readers repeat it.

function setText(element, text, isError = false) {

    if (element.textContent !== text) {
        element.textContent = text;
    }

    element.toggleAttribute("data-error", isError);

}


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

    const request = ++cameraRequest;

    startCameraBtn.disabled = true;

    setText(cameraStatus, "Starting camera");

    try {

        cameraStream = await navigator.mediaDevices.getUserMedia({

            video: {
                facingMode: {
                    ideal: "environment"
                },

                // Without this many cameras give 640 by 480, which is too
                // small for the writing on a label.

                width: { ideal: 1920 },
                height: { ideal: 1080 }
            },

            audio: false

        });

        // The page was left while the camera was starting.

        if (request !== cameraRequest) {

            cameraStream.getTracks().forEach(
                track => track.stop()
            );

            cameraStream = null;

            return false;

        }

        // Fires when the camera is unplugged or its permission is taken
        // away, but not when VisionVoice stops the camera itself.

        cameraStream.getVideoTracks().forEach(
            track => track.addEventListener("ended", () => {

                if (request === cameraRequest) {
                    cameraLost();
                }

            })
        );

        // accessibility.js works out which way the camera points before
        // the first picture appears.

        document.dispatchEvent(
            new CustomEvent("visionvoice:camera-started", {
                detail: {
                    facingMode: cameraStream.getVideoTracks()[0]
                        .getSettings().facingMode
                }
            })
        );

        const video = document.createElement("video");

        video.id = "cameraVideo";
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;

        video.srcObject = cameraStream;

        // Also fires when a phone is rotated.

        video.addEventListener("resize", () => updateStageRatio(video));

        cameraPreview.replaceChildren(video);

        await video.play();

        if (request !== cameraRequest) {
            return false;
        }

        updateStageRatio(video);

        setText(cameraStatus, "Camera active");

        setText(startCameraLabel, "Stop camera");

        describeBtn.disabled = analyzing;

        return true;

    } catch (error) {

        // Stopped on purpose while starting: nothing went wrong.

        if (request !== cameraRequest) {
            return false;
        }

        console.error("Camera error:", error);

        if (cameraStream) {

            cameraStream.getTracks().forEach(
                track => track.stop()
            );

        }

        cameraStream = null;

        restoreCameraPlaceholder();

        setText(cameraStatus, "Camera unavailable", true);

        speak(
            "Unable to access the camera. Please check camera permissions."
        );

        return false;

    } finally {

        startCameraBtn.disabled = false;

    }

}


// The stage takes the shape of the picture, so there are no black bars
// and the direction guide lines up with the real thirds of the image.

function updateStageRatio(video) {

    if (video.videoWidth && video.videoHeight) {

        document.documentElement.style.setProperty(
            "--stage-ratio",
            (video.videoWidth / video.videoHeight).toFixed(4)
        );

    }

}


function restoreCameraPlaceholder() {

    cameraPreview.innerHTML = `
        <svg class="icon" aria-hidden="true"><use href="#icon-camera"></use></svg>
        <h3>No camera feed</h3>
        <p>Start your camera to explore the scene.</p>
    `;

}


function stopCamera() {

    cameraRequest++;

    window.VisionAR?.stop();

    // "Camera stopped." is the only message needed here.

    analysisController?.abort();

    stopTasks();

    if (cameraStream) {

        cameraStream.getTracks().forEach(
            track => track.stop()
        );

        cameraStream = null;

    }

    restoreCameraPlaceholder();

    setText(cameraStatus, "Camera inactive");

    setText(startCameraLabel, "Start camera");

    describeBtn.disabled = true;

}


function cameraLost() {

    stopCamera();

    setText(cameraStatus, "Camera disconnected", true);

    speak(
        "The camera was disconnected. " +
        "Check the camera, then press Start camera."
    );

}


startCameraBtn.addEventListener("click", async () => {

    if (isCameraActive()) {

        stopCamera();

        speak("Camera stopped.");

    } else {

        const success = await startCamera();

        if (success) {
            await window.VisionCoach.report();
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

    // Never mirrored, even when the video on screen is, so that writing
    // in the picture stays readable.

    context.drawImage(video, 0, 0);

    return canvas.toDataURL("image/jpeg", 0.85);

}


// ======================================
// GEMINI SCENE DESCRIPTION
// ======================================

const DESCRIBE_ERRORS = {

    connection:
        "VisionVoice could not connect. Check your internet connection, " +
        "then press Describe again.",

    key:
        "Scene descriptions are not set up. Add a Gemini API key to the " +
        ".env file, then restart VisionVoice.",

    failed:
        "The description failed. Hold the camera steady, check your " +
        "internet connection, then press Describe again."

};


function describeErrorType(error) {

    // fetch() throws a TypeError when it cannot reach the server.

    if (!navigator.onLine || error.isNetworkError) {
        return "connection";
    }

    // Wording sent by /describe when no key is configured.

    if (/api key is missing/i.test(error.message)) {
        return "key";
    }

    return "failed";

}


// Describe and Cancel share one place in the button row. Focus moves
// with them so a keyboard user is never left on a missing button.

let cancelShownAt = 0;

function showCancelButton(show) {

    const from = show ? describeBtn : cancelAnalysisBtn;
    const to = show ? cancelAnalysisBtn : describeBtn;

    const hadFocus = document.activeElement === from;

    to.hidden = false;

    if (hadFocus) {
        to.focus();
    }

    from.hidden = true;

    cancelShownAt = Date.now();

}


async function describeScene() {

    if (analyzing) {

        speak("A scene description is already being generated.");

        return;

    }

    stopTasks();

    analyzing = true;

    const controller = new AbortController();

    analysisController = controller;

    showCancelButton(true);

    setText(descriptionStatus, "Looking");

    setText(description, "Looking at your surroundings.");

    speak("Looking now.");

    try {

        if (!isCameraActive()) {

            const ready = await startCamera();

            if (!ready) {

                setText(descriptionStatus, "Waiting");

                setText(
                    description,
                    "The camera is needed for a description."
                );

                return;

            }

        }

        await window.VisionCoach.waitForGoodPicture({
            task: "describe",
            signal: controller.signal
        });

        controller.signal.throwIfAborted();

        const image = captureScene();

        const mode = document.querySelector(
            ".verbosity-btn.active"
        )?.dataset.mode || "brief";

        const response = await fetch("/describe", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            signal: controller.signal,

            body: JSON.stringify({
                image: image,
                mode: mode,
                facing: document.documentElement.dataset.cameraFacing
            })

        }).catch(error => {

            error.isNetworkError = error.name !== "AbortError";

            throw error;

        });

        const result = await response.json();

        if (!response.ok || !result.description) {

            throw new Error(
                result.error || "Scene description failed."
            );

        }

        lastDescription = result.description;

        setText(description, lastDescription);

        setText(descriptionStatus, "Complete");

        updateAudioControls();

        speak(lastDescription);

    } catch (error) {

        if (controller.signal.aborted) {

            setText(descriptionStatus, "Cancelled");

            setText(description, "Scene analysis was cancelled.");

            return;

        }

        console.error("Description error:", error);

        const message = DESCRIBE_ERRORS[describeErrorType(error)];

        setText(descriptionStatus, "Failed");

        setText(description, message, true);

        speak(message);

    } finally {

        analyzing = false;

        analysisController = null;

        describeBtn.disabled = !isCameraActive();

        showCancelButton(false);

    }

}


function cancelAnalysis() {

    if (!analyzing) {

        speak("No description is in progress.");

        return;

    }

    analysisController?.abort();

    speak("Scene analysis cancelled.");

}


describeBtn.addEventListener("click", describeScene);


cancelAnalysisBtn.addEventListener("click", () => {

    // Cancel appears where Describe was, so ignore the second half
    // of a double press.

    if (Date.now() - cancelShownAt > 600) {
        cancelAnalysis();
    }

});


// ======================================
// AUDIO CONTROLS
// ======================================

function updateAudioControls() {

    const empty = !lastDescription;

    playBtn.disabled = empty;

    repeatBtn.disabled = empty;

    // Pause and Stop are controlled by voice.js because they follow
    // all speech.

}


function repeatDescription() {

    if (!lastDescription) {

        speak("There is no scene description to repeat.");

        return;

    }

    speak(lastDescription);

}


playBtn.addEventListener("click", () => {

    // Continue paused speech, or start the description again.

    if (!window.VisionVoice.resumeSpeaking()) {
        repeatDescription();
    }

});


repeatBtn.addEventListener(
    "click",
    repeatDescription
);


stopBtn.addEventListener("click", () => {

    window.VisionVoice?.stopSpeaking();

});


// ======================================
// FEATURES THAT WORK FOR A WHILE
// ======================================

// Each has isBusy(), cancel(), which says so, and dismiss(), which does not.

const TASKS = [
    "VisionLocate", "VisionReader", "VisionMatch", "VisionHand",
    "VisionAsk", "VisionMine", "VisionMoney"
];


function getActiveTask() {

    return TASKS.map(name => window[name]).find(task => task?.isBusy());

}


// Only one runs at a time.

function stopTasks() {

    getActiveTask()?.dismiss();

}


// ======================================
// PUBLIC APPLICATION INTERFACE
// ======================================

window.VisionApp = {

    startCamera,

    stopCamera,

    isCameraActive,

    describeScene,

    captureScene,

    setVerbosity,

    repeatDescription,

    cancelAnalysis,

    getActiveTask,

    stopTasks,

    isAnalyzing() {

        return analyzing;

    }

};


// Leaving the page turns the camera off and resets the controls. The
// browser may keep this page in memory and show it again on Back.

window.addEventListener("pagehide", stopCamera);

window.addEventListener("pageshow", event => {

    if (event.persisted && !isCameraActive()) {
        stopCamera();
    }

});
