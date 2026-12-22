
/* ==========================================
   VISIONVOICE — LIVE AR DETECTION ENGINE
========================================== */

(() => {

    const cameraPreview =
        document.getElementById("cameraPreview");

    const arToggleBtn =
        document.getElementById("arToggleBtn");

    const arToggleText =
        document.getElementById("arToggleText");

    const arStatus =
        document.getElementById("arStatus");

    const objectCount =
        document.getElementById("objectCount");

    const detectedObjects =
        document.getElementById("detectedObjects");

    let model = null;
    let arEnabled = false;
    let overlay = null;
    let context = null;
    let currentVideo = null;
    let session = 0;

    let latestObjects = [];

    const detectionInterval = 300;


    // ======================================
    // INITIALIZE OBJECT DETECTION
    // ======================================

    async function initializeObjectDetection() {

        console.log("Initializing VisionVoice AR...");

        try {

            if (typeof tf === "undefined") {
                throw new Error("TensorFlow.js failed to load.");
            }

            if (typeof cocoSsd === "undefined") {
                throw new Error("COCO-SSD failed to load.");
            }

            await tf.ready();

            console.log("Backend:", tf.getBackend());

            model = await cocoSsd.load({
                base: "lite_mobilenet_v2"
            });

            window.visionObjectModel = model;

            arStatus.textContent = "Start camera to enable AR";

            console.log("VisionVoice AR engine ready.");

        } catch (error) {

            console.error("AR initialization error:", error);

            arStatus.textContent =
                "Detection model unavailable. Refresh to retry.";

        }

    }


    // ======================================
    // GET ACTIVE CAMERA
    // ======================================

    function getCameraVideo() {

        const video =
            document.getElementById("cameraVideo");

        if (
            !video ||
            !video.srcObject ||
            video.readyState < 2 ||
            !video.videoWidth ||
            !video.videoHeight
        ) {
            return null;
        }

        const tracks = video.srcObject.getVideoTracks();

        if (!tracks.some(track => track.readyState === "live")) {
            return null;
        }

        return video;

    }


    // ======================================
    // CREATE AR CANVAS
    // ======================================

    function createOverlay() {

        if (overlay && overlay.isConnected) {
            return;
        }

        overlay = document.createElement("canvas");

        overlay.id = "arOverlay";

        overlay.setAttribute("aria-hidden", "true");

        cameraPreview.appendChild(overlay);

        context = overlay.getContext("2d");

    }


    // ======================================
    // ALIGN OVERLAY WITH CAMERA VIDEO
    // ======================================

    function alignOverlay(video) {

        const videoRect = video.getBoundingClientRect();

        const previewRect =
            cameraPreview.getBoundingClientRect();

        const width = videoRect.width;
        const height = videoRect.height;

        if (!width || !height) {
            return null;
        }

        const scale = Math.min(
            width / video.videoWidth,
            height / video.videoHeight
        );

        const contentWidth = video.videoWidth * scale;
        const contentHeight = video.videoHeight * scale;

        const offsetX = (width - contentWidth) / 2;
        const offsetY = (height - contentHeight) / 2;

        overlay.style.left =
            `${videoRect.left - previewRect.left - cameraPreview.clientLeft}px`;

        overlay.style.top =
            `${videoRect.top - previewRect.top - cameraPreview.clientTop}px`;

        overlay.style.width = `${width}px`;
        overlay.style.height = `${height}px`;

        const ratio = window.devicePixelRatio || 1;

        overlay.width = Math.round(width * ratio);
        overlay.height = Math.round(height * ratio);

        context.setTransform(ratio, 0, 0, ratio, 0, 0);

        return {
            scale,
            offsetX,
            offsetY,
            width,
            height
        };

    }


    // ======================================
    // DRAW OBJECT BOUNDING BOXES
    // ======================================

    function drawDetections(objects, video) {

        createOverlay();

        const layout = alignOverlay(video);

        if (!layout) {
            return;
        }

        const {
            scale,
            offsetX,
            offsetY,
            width,
            height
        } = layout;

        context.clearRect(0, 0, width, height);

        objects.forEach(object => {

            const [x, y, boxWidth, boxHeight] =
                object.bbox;

            const drawX = x * scale + offsetX;
            const drawY = y * scale + offsetY;

            const drawWidth = boxWidth * scale;
            const drawHeight = boxHeight * scale;

            // Bounding box
            const target = window.VisionFinder?.getTarget();

const isTarget =
    window.VisionFinder?.matches(object);

context.globalAlpha =
    target && !isTarget ? 0.20 : 1;

context.strokeStyle =
    target && isTarget ? "#FFD166" : "#B9F5C8";
            context.lineWidth = 2.5;

            context.strokeRect(
                drawX,
                drawY,
                drawWidth,
                drawHeight
            );

            // Object label
            const label =
                `${object.label} ${object.confidence}%`;

            context.font = "600 13px Arial";

            const labelWidth =
                context.measureText(label).width + 16;

            const labelHeight = 24;

            const labelX = Math.max(
                0,
                Math.min(drawX, width - labelWidth)
            );

            const labelY = Math.max(
                0,
                drawY - labelHeight
            );

            // Label background
            context.fillStyle =
    target && isTarget ? "#FFD166" : "#B9F5C8";

            context.fillRect(
                labelX,
                labelY,
                labelWidth,
                labelHeight
            );

            // Label text
            context.fillStyle = "#142319";

            context.fillText(
                label,
                labelX + 8,
                labelY + 16
            );
            context.globalAlpha = 1;

        });

    }


    // ======================================
    // UPDATE DETECTED OBJECT LIST
    // ======================================

    function updateObjectList(objects) {

        const count = objects.length;

        objectCount.textContent =
            `${count} ${count === 1 ? "object" : "objects"}`;

        const fragment = document.createDocumentFragment();

        if (count === 0) {

            const empty = document.createElement("p");

            empty.className = "ar-empty";

            empty.textContent = arEnabled
                ? "No recognizable objects detected."
                : "Enable AR to detect objects.";

            fragment.appendChild(empty);

        }

        objects.forEach(object => {

            const row = document.createElement("div");

            row.className = "detected-object";

            const name = document.createElement("span");

            name.className = "object-name";
            name.textContent = object.label;

            const direction = document.createElement("span");

            direction.className = "object-direction";
            direction.textContent = object.direction;

            const confidence = document.createElement("span");

            confidence.className = "object-confidence";
            confidence.textContent = `${object.confidence}%`;

            row.append(name, direction, confidence);

            fragment.appendChild(row);

        });

        detectedObjects.replaceChildren(fragment);

    }


    // ======================================
    // START AR MODE
    // ======================================

    function startAR() {

        const video = getCameraVideo();

        if (!model || !video) {
            return;
        }

        currentVideo = video;

        arEnabled = true;

        session++;

        arToggleBtn.setAttribute("aria-pressed", "true");

        arToggleText.textContent = "Disable AR";

        arStatus.textContent = "Live detection active";

        createOverlay();

    }


    // ======================================
    // STOP AR MODE
    // ======================================

    function stopAR() {

        arEnabled = false;

        session++;

        latestObjects = [];

        currentVideo = null;

        arToggleBtn.setAttribute("aria-pressed", "false");

        arToggleText.textContent = "Enable AR";

        if (overlay) {

            overlay.remove();

            overlay = null;
            context = null;

        }

        updateObjectList([]);
        document.dispatchEvent(
    new Event("visionvoice:ar-stopped")
);

        arStatus.textContent = getCameraVideo()
            ? "AR inactive"
            : "Start camera to enable AR";

    }


    // ======================================
    // REAL-TIME DETECTION LOOP
    // ======================================

    async function detectionLoop() {

        try {

            const video = getCameraVideo();

            arToggleBtn.disabled = !model || !video;

            // Stop AR automatically when camera stops
            if (
                arEnabled &&
                (!video || video !== currentVideo)
            ) {
                stopAR();
            }

            if (model && video && !arEnabled) {

                arStatus.textContent = "AR inactive";

            }

            if (model && !video && !arEnabled) {

                arStatus.textContent =
                    "Start camera to enable AR";

            }

            if (!arEnabled || !model || !video) {
                return;
            }

            const activeSession = session;

            // Run local object detection
            const predictions = await model.detect(
                video,
                15,
                0.60
            );

            // Ignore stale results if AR was stopped
            if (
                !arEnabled ||
                activeSession !== session ||
                getCameraVideo() !== video
            ) {
                return;
            }

            // Apply our custom spatial awareness algorithm
            latestObjects =
                window.VisionSpatial.processDetections(
                    predictions,
                    video.videoWidth,
                    video.videoHeight
                );

            drawDetections(latestObjects, video);

            updateObjectList(latestObjects);
            document.dispatchEvent(
    new CustomEvent("visionvoice:detections", {
        detail: {
            objects: latestObjects
        }
    })
);

        } catch (error) {

            console.error("AR detection error:", error);

            stopAR();

            arStatus.textContent = "Detection failed. Retry AR.";

        } finally {

            // Schedule the next detection after the current one
            // finishes to avoid overlapping model predictions.
            setTimeout(detectionLoop, detectionInterval);

        }

    }


    // ======================================
    // AR BUTTON
    // ======================================

    arToggleBtn.addEventListener("click", () => {

        if (arEnabled) {
            stopAR();
        } else {
            startAR();
        }

    });


    // Allow future modules to access current detections
    window.VisionAR = {

        getObjects() {
            return latestObjects.map(object => ({
                ...object,
                bbox: [...object.bbox]
            }));
        },

        isActive() {
            return arEnabled;
        },

        start: startAR,

        stop: stopAR

    };


    // INITIALIZE

    initializeObjectDetection();

    detectionLoop();

})();
